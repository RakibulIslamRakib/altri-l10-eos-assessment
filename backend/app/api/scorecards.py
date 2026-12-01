from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from datetime import datetime, date
import uuid
from ..database import get_db
from ..models import Team, Measurable, Score, Issue, User
from ..schemas import (
    ScorecardResponse, MeasurableRow, ScoreCell, ScoreUpdate, MakeIssueRequest, IssueResponse
)
from ..time_provider import TimeProvider
from ..domain.rules import compute_measurable_status
from .deps import require_team_access, require_write_access, get_current_user

router = APIRouter(prefix="/api/teams/{team_id}/scorecard", tags=["Scorecard"])

@router.get("", response_model=ScorecardResponse)
def get_team_scorecard(
    team_id: str,
    week_offset: int = 0,
    team: Team = Depends(require_team_access),
    db: Session = Depends(get_db)
):
    weeks_13 = TimeProvider.get_rolling_13_weeks(week_offset=week_offset)
    current_week_str = TimeProvider.get_current_week_start().isoformat()
    last_closed_week_str = TimeProvider.get_last_closed_week_start().isoformat()

    measurables = db.query(Measurable).filter_by(team_id=team_id).order_by(Measurable.id).all()
    rows = []

    for m in measurables:
        scores = db.query(Score).filter_by(measurable_id=m.id).all()
        score_map = {s.week_start.isoformat(): s for s in scores}

        cell_map = {}
        for w in weeks_13:
            s_obj = score_map.get(w)
            val = s_obj.value if s_obj else None
            stat = compute_measurable_status(
                goal=m.goal,
                score_value=val,
                week_start_str=w,
                current_week_str=current_week_str
            )
            cell_map[w] = ScoreCell(
                week_start=w,
                value=val,
                status=stat
            )

        owner = db.query(User).filter_by(id=m.owner_id).first()
        rows.append(MeasurableRow(
            id=m.id,
            team_id=m.team_id,
            name=m.name,
            owner_id=m.owner_id,
            owner_name=owner.name if owner else m.owner_id,
            unit=m.unit,
            goal=m.goal,
            scores=cell_map
        ))

    return ScorecardResponse(
        weeks=weeks_13,
        current_week=current_week_str,
        last_closed_week=last_closed_week_str,
        measurables=rows
    )

@router.put("/{measurable_id}/{week_start}", response_model=ScoreCell)
def update_score(
    team_id: str,
    measurable_id: str,
    week_start: str,
    body: ScoreUpdate,
    team: Team = Depends(require_write_access),
    db: Session = Depends(get_db)
):
    m = db.query(Measurable).filter_by(id=measurable_id, team_id=team_id).first()
    if not m:
        raise HTTPException(status_code=404, detail="Measurable not found")

    w_date = date.fromisoformat(week_start)
    score_obj = db.query(Score).filter_by(measurable_id=measurable_id, week_start=w_date).first()

    now_utc = TimeProvider.now_utc().replace(tzinfo=None)
    if not score_obj:
        score_obj = Score(
            measurable_id=measurable_id,
            week_start=w_date,
            value=body.value,
            updated_at=now_utc
        )
        db.add(score_obj)
    else:
        score_obj.value = body.value
        score_obj.updated_at = now_utc

    db.commit()
    db.refresh(score_obj)

    current_week_str = TimeProvider.get_current_week_start().isoformat()
    stat = compute_measurable_status(
        goal=m.goal,
        score_value=score_obj.value,
        week_start_str=week_start,
        current_week_str=current_week_str
    )

    return ScoreCell(
        week_start=week_start,
        value=score_obj.value,
        status=stat
    )

@router.post("/make-issue", response_model=IssueResponse)
def make_it_an_issue(
    team_id: str,
    body: MakeIssueRequest,
    team: Team = Depends(require_write_access),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    m = db.query(Measurable).filter_by(id=body.measurable_id, team_id=team_id).first()
    if not m:
        raise HTTPException(status_code=404, detail="Measurable not found")

    w_date = date.fromisoformat(body.week_start)

    # 1. First check if an unsolved issue already exists
    existing = db.query(Issue).filter_by(
        measurable_id=body.measurable_id,
        week_start=w_date,
        solved_at=None
    ).first()
    if existing:
        owner = db.query(User).filter_by(id=existing.owner_id).first()
        return IssueResponse(
            id=existing.id,
            team_id=existing.team_id,
            title=existing.title,
            owner_id=existing.owner_id,
            owner_name=owner.name if owner else existing.owner_id,
            priority=existing.priority,
            created_at=existing.created_at,
            solved_at=existing.solved_at,
            resolution_note=existing.resolution_note,
            measurable_id=existing.measurable_id,
            measurable_name=m.name,
            week_start=existing.week_start
        )

    # 2. Check that the cell is actually off_track
    score_obj = db.query(Score).filter_by(measurable_id=body.measurable_id, week_start=w_date).first()
    current_week_str = TimeProvider.get_current_week_start().isoformat()
    stat = compute_measurable_status(
        goal=m.goal,
        score_value=score_obj.value if score_obj else None,
        week_start_str=body.week_start,
        current_week_str=current_week_str
    )
    if stat != "off_track":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot make issue: score is '{stat}', only off-track scores can become an issue"
        )

    # 3. Create issue atomically, catching concurrency conflicts
    now_utc = TimeProvider.now_utc().replace(tzinfo=None)
    new_issue_id = f"i_{uuid.uuid4().hex[:8]}"
    title = f"{m.name} ({body.week_start})"

    new_issue = Issue(
        id=new_issue_id,
        team_id=team_id,
        title=title,
        owner_id=user.id,
        priority=None,
        created_at=now_utc,
        measurable_id=body.measurable_id,
        week_start=w_date
    )

    try:
        db.add(new_issue)
        db.commit()
        db.refresh(new_issue)
        return IssueResponse(
            id=new_issue.id,
            team_id=new_issue.team_id,
            title=new_issue.title,
            owner_id=new_issue.owner_id,
            owner_name=user.name,
            priority=new_issue.priority,
            created_at=new_issue.created_at,
            solved_at=new_issue.solved_at,
            resolution_note=new_issue.resolution_note,
            measurable_id=new_issue.measurable_id,
            measurable_name=m.name,
            week_start=new_issue.week_start
        )
    except IntegrityError:
        db.rollback()
        # Concurrent request inserted the issue; return the existing one
        existing = db.query(Issue).filter_by(
            measurable_id=body.measurable_id,
            week_start=w_date,
            solved_at=None
        ).first()
        if existing:
            owner = db.query(User).filter_by(id=existing.owner_id).first()
            return IssueResponse(
                id=existing.id,
                team_id=existing.team_id,
                title=existing.title,
                owner_id=existing.owner_id,
                owner_name=owner.name if owner else existing.owner_id,
                priority=existing.priority,
                created_at=existing.created_at,
                solved_at=existing.solved_at,
                resolution_note=existing.resolution_note,
                measurable_id=existing.measurable_id,
                measurable_name=m.name,
                week_start=existing.week_start
            )
        raise HTTPException(status_code=500, detail="Database concurrency error")
