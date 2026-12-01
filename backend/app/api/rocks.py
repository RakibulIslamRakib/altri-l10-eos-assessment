from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from ..database import get_db
from ..models import Team, Rock, Milestone, User
from ..schemas import RockResponse, MilestoneResponse
from ..time_provider import TimeProvider
from ..domain.rules import compute_rock_status_and_progress
from .deps import require_team_access

router = APIRouter(prefix="/api/teams/{team_id}/rocks", tags=["Rocks"])

@router.get("", response_model=list[RockResponse])
def get_team_rocks(
    team_id: str,
    team: Team = Depends(require_team_access),
    db: Session = Depends(get_db)
):
    today_chi = TimeProvider.today_company()
    current_quarter = TimeProvider.get_current_quarter()
    rocks = db.query(Rock).filter_by(team_id=team_id, quarter=current_quarter).order_by(Rock.id).all()
    users = {u.id: u.name for u in db.query(User).all()}

    res = []
    for r in rocks:
        milestones = db.query(Milestone).filter_by(rock_id=r.id).order_by(Milestone.due_date.asc(), Milestone.id.asc()).all()
        ms_dicts = [{"done": ms.done, "due_date": ms.due_date} for ms in milestones]
        status, progress = compute_rock_status_and_progress(
            rock={"status": r.status},
            milestones=ms_dicts,
            today_company=today_chi
        )

        res.append(RockResponse(
            id=r.id,
            team_id=r.team_id,
            title=r.title,
            owner_id=r.owner_id,
            owner_name=users.get(r.owner_id, r.owner_id),
            quarter=r.quarter,
            status=status,
            progress_percent=progress,
            milestones=[MilestoneResponse.model_validate(ms) for ms in milestones]
        ))

    return res
