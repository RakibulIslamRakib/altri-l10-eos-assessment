from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from ..database import get_db
from ..models import User, TeamMembership, Team
from ..schemas import UserBase
from .deps import get_current_user

router = APIRouter(prefix="/api/users", tags=["Users"])

@router.get("", response_model=list[UserBase])
def list_users(db: Session = Depends(get_db)):
    return db.query(User).order_by(User.id).all()

@router.get("/me")
def get_me(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.role == "admin":
        teams = db.query(Team).order_by(Team.id).all()
    else:
        teams = db.query(Team).join(TeamMembership).filter(TeamMembership.user_id == user.id).order_by(Team.id).all()

    return {
        "user": UserBase.model_validate(user),
        "teams": [{"id": t.id, "name": t.name} for t in teams]
    }
