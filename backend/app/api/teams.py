from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from ..database import get_db
from ..models import Team, TeamMembership, User
from ..schemas import TeamBase, TeamDetail, UserBase
from .deps import get_current_user, require_team_access

router = APIRouter(prefix="/api/teams", tags=["Teams"])

@router.get("", response_model=list[TeamBase])
def get_accessible_teams(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if user.role == "admin":
        return db.query(Team).order_by(Team.id).all()
    return db.query(Team).join(TeamMembership).filter(TeamMembership.user_id == user.id).order_by(Team.id).all()

@router.get("/{team_id}", response_model=TeamDetail)
def get_team_detail(
    team_id: str,
    team: Team = Depends(require_team_access),
    db: Session = Depends(get_db)
):
    memberships = db.query(TeamMembership).filter_by(team_id=team_id).all()
    user_ids = [m.user_id for m in memberships]
    members = db.query(User).filter(User.id.in_(user_ids)).order_by(User.name).all()

    return TeamDetail(
        id=team.id,
        company_id=team.company_id,
        name=team.name,
        members=[UserBase.model_validate(m) for m in members]
    )
