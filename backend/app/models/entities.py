from sqlalchemy import (
    Column, String, Integer, Float, Boolean, Date, DateTime, Text, JSON, ForeignKey, Index, CheckConstraint
)
from sqlalchemy.orm import relationship
from ..database import Base

class Company(Base):
    __tablename__ = "companies"
    id = Column(String(50), primary_key=True)
    name = Column(String(255), nullable=False)
    timezone = Column(String(100), nullable=False, default="America/Chicago")

    teams = relationship("Team", back_populates="company")

class Team(Base):
    __tablename__ = "teams"
    id = Column(String(50), primary_key=True)
    company_id = Column(String(50), ForeignKey("companies.id"), nullable=False)
    name = Column(String(255), nullable=False)

    company = relationship("Company", back_populates="teams")
    memberships = relationship("TeamMembership", back_populates="team", cascade="all, delete-orphan")
    measurables = relationship("Measurable", back_populates="team")
    rocks = relationship("Rock", back_populates="team")
    issues = relationship("Issue", back_populates="team")
    todos = relationship("Todo", back_populates="team")
    meetings = relationship("Meeting", back_populates="team")

class User(Base):
    __tablename__ = "users"
    id = Column(String(50), primary_key=True)
    name = Column(String(255), nullable=False)
    email = Column(String(255), unique=True, nullable=False)
    role = Column(String(50), nullable=False) # admin, team_member, observer

    memberships = relationship("TeamMembership", back_populates="user", cascade="all, delete-orphan")

    __table_args__ = (
        CheckConstraint("role IN ('admin', 'team_member', 'observer')", name="ck_users_role"),
    )

class TeamMembership(Base):
    __tablename__ = "team_memberships"
    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(String(50), ForeignKey("users.id"), nullable=False)
    team_id = Column(String(50), ForeignKey("teams.id"), nullable=False)

    user = relationship("User", back_populates="memberships")
    team = relationship("Team", back_populates="memberships")

    __table_args__ = (
        Index("idx_user_team", "user_id", "team_id", unique=True),
    )

class Measurable(Base):
    __tablename__ = "measurables"
    id = Column(String(50), primary_key=True)
    team_id = Column(String(50), ForeignKey("teams.id"), nullable=False)
    name = Column(String(255), nullable=False)
    owner_id = Column(String(50), ForeignKey("users.id"), nullable=False)
    unit = Column(String(50), nullable=False, default="count")
    goal = Column(JSON, nullable=False)

    team = relationship("Team", back_populates="measurables")
    owner = relationship("User")
    scores = relationship("Score", back_populates="measurable", cascade="all, delete-orphan")

class Score(Base):
    __tablename__ = "scores"
    id = Column(Integer, primary_key=True, autoincrement=True)
    measurable_id = Column(String(50), ForeignKey("measurables.id"), nullable=False)
    week_start = Column(Date, nullable=False)
    value = Column(Float, nullable=False)
    updated_at = Column(DateTime, nullable=True)

    measurable = relationship("Measurable", back_populates="scores")

    __table_args__ = (
        Index("idx_measurable_week", "measurable_id", "week_start", unique=True),
    )

class Rock(Base):
    __tablename__ = "rocks"
    id = Column(String(50), primary_key=True)
    team_id = Column(String(50), ForeignKey("teams.id"), nullable=False)
    title = Column(String(255), nullable=False)
    owner_id = Column(String(50), ForeignKey("users.id"), nullable=False)
    quarter = Column(String(20), nullable=False)
    status = Column(String(50), nullable=False, default="on_track")

    team = relationship("Team", back_populates="rocks")
    owner = relationship("User")
    milestones = relationship("Milestone", back_populates="rock", cascade="all, delete-orphan")

    __table_args__ = (
        CheckConstraint("status IN ('on_track', 'off_track', 'complete')", name="ck_rocks_status"),
    )

class Milestone(Base):
    __tablename__ = "milestones"
    id = Column(String(50), primary_key=True)
    rock_id = Column(String(50), ForeignKey("rocks.id"), nullable=False)
    title = Column(String(255), nullable=False)
    due_date = Column(Date, nullable=False)
    done = Column(Boolean, nullable=False, default=False)

    rock = relationship("Rock", back_populates="milestones")

class Issue(Base):
    __tablename__ = "issues"
    id = Column(String(50), primary_key=True)
    team_id = Column(String(50), ForeignKey("teams.id"), nullable=False)
    title = Column(String(255), nullable=False)
    owner_id = Column(String(50), ForeignKey("users.id"), nullable=False)
    priority = Column(Integer, nullable=True) # 1 to 5
    created_at = Column(DateTime, nullable=False)
    solved_at = Column(DateTime, nullable=True)
    resolution_note = Column(Text, nullable=True)
    measurable_id = Column(String(50), ForeignKey("measurables.id"), nullable=True)
    week_start = Column(Date, nullable=True)

    team = relationship("Team", back_populates="issues")
    owner = relationship("User")
    measurable = relationship("Measurable")
    todos = relationship("Todo", back_populates="source_issue")

    __table_args__ = (
        CheckConstraint("priority IS NULL OR (priority >= 1 AND priority <= 5)", name="ck_issues_priority"),
        CheckConstraint(
            "solved_at IS NULL OR (resolution_note IS NOT NULL AND length(trim(resolution_note)) > 0)",
            name="ck_issues_resolution_note"
        ),
        # Partial unique index: only 1 unsolved issue per (measurable_id, week_start)
        Index(
            "idx_unsolved_measurable_issue",
            "measurable_id",
            "week_start",
            unique=True,
            postgresql_where=(solved_at.is_(None) & measurable_id.isnot(None)),
            sqlite_where=(solved_at.is_(None) & measurable_id.isnot(None))
        ),
    )

class Todo(Base):
    __tablename__ = "todos"
    id = Column(String(50), primary_key=True)
    team_id = Column(String(50), ForeignKey("teams.id"), nullable=False)
    title = Column(String(255), nullable=False)
    owner_id = Column(String(50), ForeignKey("users.id"), nullable=False)
    due_date = Column(Date, nullable=False)
    done_at = Column(DateTime, nullable=True)
    source_issue_id = Column(String(50), ForeignKey("issues.id"), nullable=True)
    created_at = Column(DateTime, nullable=False)

    team = relationship("Team", back_populates="todos")
    owner = relationship("User")
    source_issue = relationship("Issue", back_populates="todos")

class Meeting(Base):
    __tablename__ = "meetings"
    id = Column(String(50), primary_key=True)
    team_id = Column(String(50), ForeignKey("teams.id"), nullable=False)
    facilitator_id = Column(String(50), ForeignKey("users.id"), nullable=False)
    current_section = Column(String(50), nullable=False, default="scorecard") # scorecard, ids, conclude, ended
    started_at = Column(DateTime, nullable=False)
    section_started_at = Column(DateTime, nullable=True)
    ended_at = Column(DateTime, nullable=True)

    team = relationship("Team", back_populates="meetings")
    facilitator = relationship("User")
    attendees = relationship("MeetingAttendee", back_populates="meeting", cascade="all, delete-orphan")
    ratings = relationship("MeetingRating", back_populates="meeting", cascade="all, delete-orphan")

    __table_args__ = (
        CheckConstraint(
            "current_section IN ('scorecard', 'ids', 'conclude', 'ended')",
            name="ck_meetings_section"
        ),
        Index(
            "idx_one_active_meeting_per_team",
            "team_id",
            unique=True,
            postgresql_where=(ended_at.is_(None)),
            sqlite_where=(ended_at.is_(None))
        ),
    )

class MeetingAttendee(Base):
    __tablename__ = "meeting_attendees"
    id = Column(Integer, primary_key=True, autoincrement=True)
    meeting_id = Column(String(50), ForeignKey("meetings.id"), nullable=False)
    user_id = Column(String(50), ForeignKey("users.id"), nullable=False)

    meeting = relationship("Meeting", back_populates="attendees")
    user = relationship("User")

    __table_args__ = (
        Index("idx_meeting_user", "meeting_id", "user_id", unique=True),
    )

class MeetingRating(Base):
    __tablename__ = "meeting_ratings"
    id = Column(Integer, primary_key=True, autoincrement=True)
    meeting_id = Column(String(50), ForeignKey("meetings.id"), nullable=False)
    user_id = Column(String(50), ForeignKey("users.id"), nullable=False)
    rating = Column(Integer, nullable=False)

    meeting = relationship("Meeting", back_populates="ratings")
    user = relationship("User")

    __table_args__ = (
        CheckConstraint("rating >= 1 AND rating <= 10", name="ck_meeting_ratings_rating"),
        Index("idx_meeting_rating_user", "meeting_id", "user_id", unique=True),
    )
