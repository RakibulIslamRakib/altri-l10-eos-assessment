from fastapi import Header, HTTPException, Depends, status
from sqlalchemy.orm import Session
from ..database import get_db
from ..models import User, Team, TeamMembership

def get_current_user(
    x_user_id: str | None = Header(default="u1"),
    db: Session = Depends(get_db)
) -> User:
    if not x_user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing X-User-Id header"
        )
    user = db.query(User).filter_by(id=x_user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"User {x_user_id} not found"
        )
    return user

def require_team_access(
    team_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
) -> Team:
    team = db.query(Team).filter_by(id=team_id).first()
    if not team:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Team {team_id} not found"
        )

    if user.role == "admin":
        return team

    membership = db.query(TeamMembership).filter_by(user_id=user.id, team_id=team_id).first()
    if not membership:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: You do not have access to this team"
        )
    return team

def require_write_access(
    team_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
) -> Team:
    team = require_team_access(team_id=team_id, user=user, db=db)
    if user.role == "observer":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: Observers have read-only access"
        )
    return team
