from pydantic import BaseModel, ConfigDict, PlainSerializer
from datetime import datetime, date, timezone
from typing import Optional, Any, Annotated

def serialize_utc_dt(dt: datetime) -> str:
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    else:
        dt = dt.astimezone(timezone.utc)
    return dt.isoformat().replace("+00:00", "Z")

UTCDateTime = Annotated[datetime, PlainSerializer(serialize_utc_dt, return_type=str)]

# User
class UserBase(BaseModel):
    id: str
    name: str
    email: str
    role: str

    model_config = ConfigDict(from_attributes=True)

# Team
class TeamBase(BaseModel):
    id: str
    company_id: str
    name: str

    model_config = ConfigDict(from_attributes=True)

class TeamDetail(TeamBase):
    members: list[UserBase] = []

# Scorecard & Measurable
class GoalSchema(BaseModel):
    type: str # at_least, at_most, between, exactly
    value: Optional[float] = None
    min: Optional[float] = None
    max: Optional[float] = None

class ScoreUpdate(BaseModel):
    value: float

class ScoreCell(BaseModel):
    week_start: str
    value: Optional[float] = None
    status: str # on_track, off_track, pending

class MeasurableRow(BaseModel):
    id: str
    team_id: str
    name: str
    owner_id: str
    owner_name: str
    unit: str
    goal: dict[str, Any]
    scores: dict[str, ScoreCell] # keyed by week_start

class ScorecardResponse(BaseModel):
    weeks: list[str] # 13 weeks in ascending order
    current_week: str
    last_closed_week: str
    measurables: list[MeasurableRow]

# Make it an Issue
class MakeIssueRequest(BaseModel):
    measurable_id: str
    week_start: str

# Issue
class IssueCreate(BaseModel):
    title: str
    priority: Optional[int] = None

class IssuePriorityUpdate(BaseModel):
    priority: Optional[int] = None

class IssueSolveRequest(BaseModel):
    resolution_note: str

class IssueResponse(BaseModel):
    id: str
    team_id: str
    title: str
    owner_id: str
    owner_name: str
    priority: Optional[int] = None
    created_at: UTCDateTime
    solved_at: Optional[UTCDateTime] = None
    resolution_note: Optional[str] = None
    measurable_id: Optional[str] = None
    measurable_name: Optional[str] = None
    week_start: Optional[date] = None

    model_config = ConfigDict(from_attributes=True)

# Todo
class TodoCreate(BaseModel):
    title: str
    owner_id: str
    source_issue_id: Optional[str] = None

class TodoResponse(BaseModel):
    id: str
    team_id: str
    title: str
    owner_id: str
    owner_name: str
    due_date: date
    done_at: Optional[UTCDateTime] = None
    source_issue_id: Optional[str] = None
    source_issue_title: Optional[str] = None
    created_at: UTCDateTime
    is_overdue: bool = False

    model_config = ConfigDict(from_attributes=True)

class TodoCompletionRateResponse(BaseModel):
    week_start: str
    due: int
    done: int
    rate_percent: int
    meets_target: bool

# Rock & Milestone
class MilestoneResponse(BaseModel):
    id: str
    rock_id: str
    title: str
    due_date: date
    done: bool

    model_config = ConfigDict(from_attributes=True)

class RockResponse(BaseModel):
    id: str
    team_id: str
    title: str
    owner_id: str
    owner_name: str
    quarter: str
    status: str
    progress_percent: int
    milestones: list[MilestoneResponse]

    model_config = ConfigDict(from_attributes=True)

# Meeting
class MeetingStartRequest(BaseModel):
    pass

class MeetingAdvanceRequest(BaseModel):
    next_section: str # ids, conclude

class MeetingRateRequest(BaseModel):
    rating: int

class MeetingRatingResponse(BaseModel):
    user_id: str
    user_name: str
    rating: int

class MeetingStateResponse(BaseModel):
    id: str
    team_id: str
    facilitator_id: str
    facilitator_name: str
    current_section: str # scorecard, ids, conclude, ended
    started_at: UTCDateTime
    section_started_at: Optional[UTCDateTime] = None
    elapsed_seconds: int
    section_allocated_seconds: int
    is_overrun: bool
    attendee_ids: list[str]
    ratings: list[MeetingRatingResponse]
    average_rating: Optional[float] = None

class MeetingSummaryResponse(BaseModel):
    id: str
    team_id: str
    scorecard_week: str
    measurable_status: dict[str, str]
    issues_solved: list[str]
    todos_created: list[str]
    attendee_ids: list[str]
    rating: Optional[float] = None
