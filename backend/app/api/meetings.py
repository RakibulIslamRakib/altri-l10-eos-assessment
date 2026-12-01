from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect, Query, status
from sqlalchemy.orm import Session
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
import uuid

from ..database import get_db, SessionLocal
from ..models import Team, Meeting, MeetingAttendee, MeetingRating, User, Measurable, Score, Issue, Todo
from ..schemas import (
    MeetingStateResponse, MeetingRatingResponse, MeetingSummaryResponse,
    MeetingAdvanceRequest, MeetingRateRequest
)
from ..time_provider import TimeProvider, CHICAGO_TZ
from ..domain.rules import compute_measurable_status, compute_meeting_rating
from .deps import require_team_access, require_write_access, get_current_user
from .websockets import ws_manager

router = APIRouter(tags=["Meetings"])

SECTION_DURATIONS = {
    "scorecard": 300, # 5 min
    "ids": 3600,      # 60 min
    "conclude": 600,  # 10 min
    "ended": 0
}

def build_meeting_state(m: Meeting, db: Session) -> MeetingStateResponse:
    now_utc = TimeProvider.now_utc().replace(tzinfo=None)
    allocated = SECTION_DURATIONS.get(m.current_section, 0)

    elapsed = 0
    if m.section_started_at:
        elapsed = int((now_utc - m.section_started_at).total_seconds())
        if elapsed < 0:
            elapsed = 0

    is_overrun = bool(m.current_section != "ended" and elapsed > allocated)

    facilitator = db.query(User).filter_by(id=m.facilitator_id).first()
    attendees = db.query(MeetingAttendee).filter_by(meeting_id=m.id).all()
    attendee_ids = sorted([a.user_id for a in attendees])

    ratings = db.query(MeetingRating).filter_by(meeting_id=m.id).all()
    users = {u.id: u.name for u in db.query(User).all()}

    rating_responses = [
        MeetingRatingResponse(
            user_id=r.user_id,
            user_name=users.get(r.user_id, r.user_id),
            rating=r.rating
        )
        for r in ratings
    ]
    avg_rating = compute_meeting_rating([{"rating": r.rating} for r in ratings])

    return MeetingStateResponse(
        id=m.id,
        team_id=m.team_id,
        facilitator_id=m.facilitator_id,
        facilitator_name=facilitator.name if facilitator else m.facilitator_id,
        current_section=m.current_section,
        started_at=m.started_at,
        section_started_at=m.section_started_at,
        elapsed_seconds=elapsed,
        section_allocated_seconds=allocated,
        is_overrun=is_overrun,
        attendee_ids=attendee_ids,
        ratings=rating_responses,
        average_rating=avg_rating
    )

@router.get("/api/teams/{team_id}/meetings/current", response_model=MeetingStateResponse | None)
def get_current_meeting(
    team_id: str,
    team: Team = Depends(require_team_access),
    db: Session = Depends(get_db)
):
    meeting = db.query(Meeting).filter_by(team_id=team_id).filter(Meeting.ended_at.is_(None)).first()
    if not meeting:
        return None
    return build_meeting_state(meeting, db)

@router.post("/api/teams/{team_id}/meetings/start", response_model=MeetingStateResponse)
async def start_meeting(
    team_id: str,
    team: Team = Depends(require_write_access), # Admin or Team Member
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    existing = db.query(Meeting).filter_by(team_id=team_id).filter(Meeting.ended_at.is_(None)).first()
    if existing:
        return build_meeting_state(existing, db)

    now_utc = TimeProvider.now_utc().replace(tzinfo=None)
    new_id = f"mt_{uuid.uuid4().hex[:8]}"

    meeting = Meeting(
        id=new_id,
        team_id=team_id,
        facilitator_id=user.id,
        current_section="scorecard",
        started_at=now_utc,
        section_started_at=now_utc,
        ended_at=None
    )
    db.add(meeting)
    db.flush()

    # Add facilitator as first attendee
    attendee = MeetingAttendee(meeting_id=meeting.id, user_id=user.id)
    db.add(attendee)
    db.commit()
    db.refresh(meeting)

    state = build_meeting_state(meeting, db)
    await ws_manager.broadcast(team_id, {
        "type": "meeting_started",
        "data": state.model_dump(mode="json")
    })
    return state

@router.post("/api/teams/{team_id}/meetings/{meeting_id}/join", response_model=MeetingStateResponse)
async def join_meeting(
    team_id: str,
    meeting_id: str,
    team: Team = Depends(require_team_access), # Anyone who can read team can join
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    meeting = db.query(Meeting).filter_by(id=meeting_id, team_id=team_id).first()
    if not meeting or meeting.ended_at:
        raise HTTPException(status_code=404, detail="Active meeting not found")

    existing_att = db.query(MeetingAttendee).filter_by(meeting_id=meeting.id, user_id=user.id).first()
    if not existing_att:
        db.add(MeetingAttendee(meeting_id=meeting.id, user_id=user.id))
        db.commit()

    state = build_meeting_state(meeting, db)
    await ws_manager.broadcast(team_id, {
        "type": "attendee_joined",
        "data": state.model_dump(mode="json")
    })
    return state

@router.post("/api/teams/{team_id}/meetings/{meeting_id}/advance", response_model=MeetingStateResponse)
async def advance_meeting(
    team_id: str,
    meeting_id: str,
    body: MeetingAdvanceRequest,
    team: Team = Depends(require_write_access),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    meeting = db.query(Meeting).filter_by(id=meeting_id, team_id=team_id).first()
    if not meeting or meeting.ended_at:
        raise HTTPException(status_code=404, detail="Active meeting not found")

    if meeting.facilitator_id != user.id:
        raise HTTPException(status_code=403, detail="Only the facilitator can advance the meeting")

    valid_transitions = {
        "scorecard": "ids",
        "ids": "conclude",
    }
    if valid_transitions.get(meeting.current_section) != body.next_section:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid transition from '{meeting.current_section}' to '{body.next_section}'"
        )

    now_utc = TimeProvider.now_utc().replace(tzinfo=None)
    meeting.current_section = body.next_section
    meeting.section_started_at = now_utc
    db.commit()
    db.refresh(meeting)

    state = build_meeting_state(meeting, db)
    await ws_manager.broadcast(team_id, {
        "type": "section_advanced",
        "data": state.model_dump(mode="json")
    })
    return state

@router.post("/api/teams/{team_id}/meetings/{meeting_id}/rate", response_model=MeetingStateResponse)
async def rate_meeting(
    team_id: str,
    meeting_id: str,
    body: MeetingRateRequest,
    team: Team = Depends(require_write_access), # Observers cannot rate
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    meeting = db.query(Meeting).filter_by(id=meeting_id, team_id=team_id).first()
    if not meeting or meeting.ended_at:
        raise HTTPException(status_code=404, detail="Active meeting not found")

    if meeting.current_section != "conclude":
        raise HTTPException(status_code=400, detail="Ratings are only accepted in the Conclude phase")

    if body.rating < 1 or body.rating > 10:
        raise HTTPException(status_code=400, detail="Rating must be between 1 and 10")

    rating_obj = db.query(MeetingRating).filter_by(meeting_id=meeting.id, user_id=user.id).first()
    if not rating_obj:
        rating_obj = MeetingRating(meeting_id=meeting.id, user_id=user.id, rating=body.rating)
        db.add(rating_obj)
    else:
        rating_obj.rating = body.rating

    db.commit()

    state = build_meeting_state(meeting, db)
    await ws_manager.broadcast(team_id, {
        "type": "rating_updated",
        "data": state.model_dump(mode="json")
    })
    return state

@router.post("/api/teams/{team_id}/meetings/{meeting_id}/end", response_model=MeetingSummaryResponse)
async def end_meeting(
    team_id: str,
    meeting_id: str,
    team: Team = Depends(require_write_access),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    meeting = db.query(Meeting).filter_by(id=meeting_id, team_id=team_id).first()
    if not meeting or meeting.ended_at:
        raise HTTPException(status_code=404, detail="Active meeting not found")

    if meeting.facilitator_id != user.id:
        raise HTTPException(status_code=403, detail="Only the facilitator can end the meeting")

    now_utc = TimeProvider.now_utc().replace(tzinfo=None)
    meeting.ended_at = now_utc
    meeting.current_section = "ended"
    db.commit()
    db.refresh(meeting)

    summary = _build_meeting_summary(meeting, db)
    await ws_manager.broadcast(team_id, {
        "type": "meeting_ended",
        "data": summary.model_dump(mode="json")
    })
    return summary

def _build_meeting_summary(meeting: Meeting, db: Session) -> MeetingSummaryResponse:

    m_start_utc = meeting.started_at.replace(tzinfo=ZoneInfo("UTC"))
    m_start_chi = m_start_utc.astimezone(CHICAGO_TZ)
    m_start_mon = m_start_chi.date() - timedelta(days=m_start_chi.weekday())
    scorecard_week = (m_start_mon - timedelta(weeks=1)).isoformat()
    current_week_str = TimeProvider.get_current_week_start().isoformat()

    measurables = db.query(Measurable).filter_by(team_id=meeting.team_id).order_by(Measurable.id).all()
    m_status = {}
    for mes in measurables:
        scores = db.query(Score).filter_by(measurable_id=mes.id).all()
        score_dict = {s.week_start.isoformat(): s.value for s in scores}
        score_val = score_dict.get(scorecard_week)
        m_status[mes.id] = compute_measurable_status(
            goal=mes.goal,
            score_value=score_val,
            week_start_str=scorecard_week,
            current_week_str=current_week_str
        )

    all_team_issues = db.query(Issue).filter_by(team_id=meeting.team_id).all()
    solved = [
        i.id for i in all_team_issues
        if i.solved_at and (meeting.started_at <= i.solved_at <= meeting.ended_at)
    ]
    solved.sort()

    all_team_todos = db.query(Todo).filter_by(team_id=meeting.team_id).all()
    created_todos = [
        t.id for t in all_team_todos
        if meeting.started_at <= t.created_at <= meeting.ended_at
    ]
    created_todos.sort()

    attendees = db.query(MeetingAttendee).filter_by(meeting_id=meeting.id).all()
    attendee_ids = sorted([a.user_id for a in attendees])

    ratings = db.query(MeetingRating).filter_by(meeting_id=meeting.id).all()
    rating_dicts = [{"rating": r.rating} for r in ratings]
    avg_rating = compute_meeting_rating(rating_dicts)

    return MeetingSummaryResponse(
        id=meeting.id,
        team_id=meeting.team_id,
        scorecard_week=scorecard_week,
        measurable_status=m_status,
        issues_solved=solved,
        todos_created=created_todos,
        attendee_ids=attendee_ids,
        rating=avg_rating
    )

@router.get("/api/meetings/{meeting_id}/summary", response_model=MeetingSummaryResponse)
def get_meeting_summary(
    meeting_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    meeting = db.query(Meeting).filter_by(id=meeting_id).first()
    if not meeting or not meeting.ended_at:
        raise HTTPException(status_code=404, detail="Ended meeting not found")
    require_team_access(team_id=meeting.team_id, user=user, db=db)
    return _build_meeting_summary(meeting, db)

@router.websocket("/ws/meetings/{team_id}")
async def meeting_websocket_endpoint(
    websocket: WebSocket,
    team_id: str,
    user_id: str | None = Query(default=None),
):
    if user_id:
        db = SessionLocal()
        try:
            user = db.query(User).filter_by(id=user_id).first()
            if not user:
                await websocket.close(code=1008)
                return
            try:
                require_team_access(team_id=team_id, user=user, db=db)
            except HTTPException:
                await websocket.close(code=1008)
                return
        finally:
            db.close()

    await ws_manager.connect(team_id, websocket)
    try:
        while True:
            # Keep connection alive; incoming client pings or heartbeats
            data = await websocket.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect(team_id, websocket)
    except Exception:
        ws_manager.disconnect(team_id, websocket)
