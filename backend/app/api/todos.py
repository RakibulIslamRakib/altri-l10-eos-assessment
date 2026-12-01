from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from datetime import datetime, date, timedelta
from ..database import get_db
from ..models import Team, Todo, User, Issue
from ..schemas import TodoResponse, TodoCompletionRateResponse
from ..time_provider import TimeProvider
from ..domain.rules import is_todo_overdue, compute_todo_completion_for_week
from .deps import require_team_access, require_write_access

router = APIRouter(prefix="/api/teams/{team_id}/todos", tags=["To-Dos"])

@router.get("")
def list_todos(
    team_id: str,
    team: Team = Depends(require_team_access),
    db: Session = Depends(get_db)
):
    today_chi = TimeProvider.today_company()
    last_closed_week_str = TimeProvider.get_last_closed_week_start().isoformat()
    todos = db.query(Todo).filter_by(team_id=team_id).order_by(Todo.due_date.asc(), Todo.created_at.asc()).all()

    users = {u.id: u.name for u in db.query(User).all()}
    issues_map = {i.id: i.title for i in db.query(Issue).filter_by(team_id=team_id).all()}

    todo_responses = []
    for t in todos:
        is_od = is_todo_overdue({"done_at": t.done_at, "due_date": t.due_date}, today_chi)
        todo_responses.append(TodoResponse(
            id=t.id,
            team_id=t.team_id,
            title=t.title,
            owner_id=t.owner_id,
            owner_name=users.get(t.owner_id, t.owner_id),
            due_date=t.due_date,
            done_at=t.done_at,
            source_issue_id=t.source_issue_id,
            source_issue_title=issues_map.get(t.source_issue_id) if t.source_issue_id else None,
            created_at=t.created_at,
            is_overdue=is_od
        ))

    # Calculate last closed week completion rate
    w_mon = date.fromisoformat(last_closed_week_str)
    w_sun = w_mon + timedelta(days=6)
    due_todos = [
        {"done_at": t.done_at, "due_date": t.due_date}
        for t in todos if w_mon <= t.due_date <= w_sun
    ]
    comp_stat = compute_todo_completion_for_week(due_todos, last_closed_week_str)

    rate_res = None
    if comp_stat:
        rate_res = TodoCompletionRateResponse(
            week_start=last_closed_week_str,
            due=comp_stat["due"],
            done=comp_stat["done"],
            rate_percent=comp_stat["rate_percent"],
            meets_target=comp_stat["meets_target"]
        )

    return {
        "todos": todo_responses,
        "last_closed_week_completion": rate_res
    }

@router.post("/{todo_id}/toggle", response_model=TodoResponse)
def toggle_todo(
    team_id: str,
    todo_id: str,
    team: Team = Depends(require_write_access),
    db: Session = Depends(get_db)
):
    todo = db.query(Todo).filter_by(id=todo_id, team_id=team_id).first()
    if not todo:
        raise HTTPException(status_code=404, detail="To-Do not found")

    if todo.done_at is None:
        todo.done_at = TimeProvider.now_utc().replace(tzinfo=None)
    else:
        todo.done_at = None

    db.commit()
    db.refresh(todo)

    today_chi = TimeProvider.today_company()
    is_od = is_todo_overdue({"done_at": todo.done_at, "due_date": todo.due_date}, today_chi)
    owner = db.query(User).filter_by(id=todo.owner_id).first()

    return TodoResponse(
        id=todo.id,
        team_id=todo.team_id,
        title=todo.title,
        owner_id=todo.owner_id,
        owner_name=owner.name if owner else todo.owner_id,
        due_date=todo.due_date,
        done_at=todo.done_at,
        source_issue_id=todo.source_issue_id,
        created_at=todo.created_at,
        is_overdue=is_od
    )
