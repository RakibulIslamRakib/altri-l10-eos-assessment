from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from datetime import datetime, timedelta
import uuid
from ..database import get_db
from ..models import Team, Issue, Todo, User, TeamMembership, Measurable
from ..schemas import (
    IssueCreate, IssuePriorityUpdate, IssueSolveRequest, IssueResponse, TodoCreate, TodoResponse
)
from ..time_provider import TimeProvider
from ..domain.rules import sort_issues, is_todo_overdue
from .deps import require_team_access, require_write_access, get_current_user

router = APIRouter(prefix="/api/teams/{team_id}/issues", tags=["Issues"])

@router.get("")
def list_issues(
    team_id: str,
    team: Team = Depends(require_team_access),
    db: Session = Depends(get_db)
):
    all_issues = db.query(Issue).filter_by(team_id=team_id).all()
    unsolved = [i for i in all_issues if not i.solved_at]
    solved = [i for i in all_issues if i.solved_at]

    # Sort unsolved using domain rules: Priority 5..1, oldest first, no priority last
    unsolved_dicts = [
        {
            "id": i.id,
            "priority": i.priority,
            "created_at": i.created_at,
            "obj": i
        }
        for i in unsolved
    ]
    sorted_unsolved = sort_issues(unsolved_dicts)
    sorted_unsolved_objs = [d["obj"] for d in sorted_unsolved]

    # Solved sorted by solved_at descending
    solved.sort(key=lambda x: x.solved_at, reverse=True)

    users = {u.id: u.name for u in db.query(User).all()}
    measurables = {m.id: m.name for m in db.query(Measurable).filter_by(team_id=team_id).all()}

    def to_res(iss: Issue) -> IssueResponse:
        return IssueResponse(
            id=iss.id,
            team_id=iss.team_id,
            title=iss.title,
            owner_id=iss.owner_id,
            owner_name=users.get(iss.owner_id, iss.owner_id),
            priority=iss.priority,
            created_at=iss.created_at,
            solved_at=iss.solved_at,
            resolution_note=iss.resolution_note,
            measurable_id=iss.measurable_id,
            measurable_name=measurables.get(iss.measurable_id) if iss.measurable_id else None,
            week_start=iss.week_start
        )

    return {
        "unsolved": [to_res(i) for i in sorted_unsolved_objs],
        "solved": [to_res(i) for i in solved]
    }

@router.post("", response_model=IssueResponse)
def create_issue(
    team_id: str,
    body: IssueCreate,
    team: Team = Depends(require_write_access),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if not body.title or not body.title.strip():
        raise HTTPException(status_code=400, detail="Title is required")

    if body.priority is not None and body.priority not in [1, 2, 3, 4, 5]:
        raise HTTPException(status_code=400, detail="Priority must be between 1 and 5")

    now_utc = TimeProvider.now_utc().replace(tzinfo=None)
    new_id = f"i_{uuid.uuid4().hex[:8]}"
    issue = Issue(
        id=new_id,
        team_id=team_id,
        title=body.title.strip(),
        owner_id=user.id,
        priority=body.priority,
        created_at=now_utc
    )
    db.add(issue)
    db.commit()
    db.refresh(issue)

    return IssueResponse(
        id=issue.id,
        team_id=issue.team_id,
        title=issue.title,
        owner_id=issue.owner_id,
        owner_name=user.name,
        priority=issue.priority,
        created_at=issue.created_at,
        solved_at=issue.solved_at,
        resolution_note=issue.resolution_note,
        measurable_id=issue.measurable_id,
        week_start=issue.week_start
    )

@router.patch("/{issue_id}/priority", response_model=IssueResponse)
def set_priority(
    team_id: str,
    issue_id: str,
    body: IssuePriorityUpdate,
    team: Team = Depends(require_write_access),
    db: Session = Depends(get_db)
):
    issue = db.query(Issue).filter_by(id=issue_id, team_id=team_id).first()
    if not issue:
        raise HTTPException(status_code=404, detail="Issue not found")

    if body.priority is not None and body.priority not in [1, 2, 3, 4, 5]:
        raise HTTPException(status_code=400, detail="Priority must be between 1 and 5 or null")

    issue.priority = body.priority
    db.commit()
    db.refresh(issue)

    owner = db.query(User).filter_by(id=issue.owner_id).first()
    return IssueResponse(
        id=issue.id,
        team_id=issue.team_id,
        title=issue.title,
        owner_id=issue.owner_id,
        owner_name=owner.name if owner else issue.owner_id,
        priority=issue.priority,
        created_at=issue.created_at,
        solved_at=issue.solved_at,
        resolution_note=issue.resolution_note,
        measurable_id=issue.measurable_id,
        week_start=issue.week_start
    )

@router.post("/{issue_id}/solve", response_model=IssueResponse)
def solve_issue(
    team_id: str,
    issue_id: str,
    body: IssueSolveRequest,
    team: Team = Depends(require_write_access),
    db: Session = Depends(get_db)
):
    issue = db.query(Issue).filter_by(id=issue_id, team_id=team_id).first()
    if not issue:
        raise HTTPException(status_code=404, detail="Issue not found")

    if not body.resolution_note or not body.resolution_note.strip():
        raise HTTPException(status_code=400, detail="Resolution note is required to solve an issue")

    now_utc = TimeProvider.now_utc().replace(tzinfo=None)
    issue.solved_at = now_utc
    issue.resolution_note = body.resolution_note.strip()
    db.commit()
    db.refresh(issue)

    owner = db.query(User).filter_by(id=issue.owner_id).first()
    return IssueResponse(
        id=issue.id,
        team_id=issue.team_id,
        title=issue.title,
        owner_id=issue.owner_id,
        owner_name=owner.name if owner else issue.owner_id,
        priority=issue.priority,
        created_at=issue.created_at,
        solved_at=issue.solved_at,
        resolution_note=issue.resolution_note,
        measurable_id=issue.measurable_id,
        week_start=issue.week_start
    )

@router.post("/{issue_id}/todos", response_model=TodoResponse)
def create_todo_from_issue(
    team_id: str,
    issue_id: str,
    body: TodoCreate,
    team: Team = Depends(require_write_access),
    db: Session = Depends(get_db)
):
    issue = db.query(Issue).filter_by(id=issue_id, team_id=team_id).first()
    if not issue:
        raise HTTPException(status_code=404, detail="Issue not found")

    if not body.title or not body.title.strip():
        raise HTTPException(status_code=400, detail="Title is required")

    # Verify owner: must be an Admin or Team Member in this team (not an observer)
    owner = db.query(User).filter_by(id=body.owner_id).first()
    if not owner:
        raise HTTPException(status_code=400, detail="Owner not found")
    if owner.role == "observer":
        raise HTTPException(status_code=400, detail="Observers cannot own To-Dos")
    if owner.role != "admin":
        membership = db.query(TeamMembership).filter_by(user_id=owner.id, team_id=team_id).first()
        if not membership:
            raise HTTPException(status_code=400, detail="Owner must be a member of this team")

    today_chi = TimeProvider.today_company()
    due_date = today_chi + timedelta(days=7) # due in 7 days
    now_utc = TimeProvider.now_utc().replace(tzinfo=None)
    new_todo_id = f"t_{uuid.uuid4().hex[:8]}"

    todo = Todo(
        id=new_todo_id,
        team_id=team_id,
        title=body.title.strip(),
        owner_id=owner.id,
        due_date=due_date,
        source_issue_id=issue.id,
        created_at=now_utc
    )
    db.add(todo)
    db.commit()
    db.refresh(todo)

    return TodoResponse(
        id=todo.id,
        team_id=todo.team_id,
        title=todo.title,
        owner_id=todo.owner_id,
        owner_name=owner.name,
        due_date=todo.due_date,
        done_at=todo.done_at,
        source_issue_id=todo.source_issue_id,
        created_at=todo.created_at,
        is_overdue=False
    )
