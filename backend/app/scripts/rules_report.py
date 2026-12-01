import json
import sys
from datetime import datetime, date, timedelta
from zoneinfo import ZoneInfo
from sqlalchemy.orm import Session
from ..database import SessionLocal
from ..config import settings
from ..time_provider import TimeProvider, CHICAGO_TZ
from ..domain.rules import (
    compute_measurable_status,
    compute_todo_completion_for_week,
    is_todo_overdue,
    compute_rock_status_and_progress,
    sort_issues,
    compute_meeting_rating
)
from ..models import (
    Team, Measurable, Score, Rock, Milestone, Issue, Todo, Meeting, MeetingAttendee, MeetingRating
)

def generate_rules_report(db: Session | None = None) -> dict:
    close_session = False
    if db is None:
        db = SessionLocal()
        close_session = True

    try:
        app_now_dt = TimeProvider.now_utc()
        now_str = app_now_dt.strftime("%Y-%m-%dT%H:%M:%SZ")
        today_chi = TimeProvider.today_company()
        current_week_str = TimeProvider.get_current_week_start().isoformat()
        weeks_13 = TimeProvider.get_rolling_13_weeks()

        teams = db.query(Team).order_by(Team.id).all()
        teams_data = {}

        for team in teams:
            team_id = team.id

            # 1. Measurable Status
            measurables = db.query(Measurable).filter_by(team_id=team_id).order_by(Measurable.id).all()
            m_status_map = {}
            for m in measurables:
                m_status_map[m.id] = {}
                scores = db.query(Score).filter_by(measurable_id=m.id).all()
                score_dict = {s.week_start.isoformat(): s.value for s in scores}

                for w in weeks_13:
                    score_val = score_dict.get(w)
                    m_status_map[m.id][w] = compute_measurable_status(
                        goal=m.goal,
                        score_value=score_val,
                        week_start_str=w,
                        current_week_str=current_week_str
                    )

            # 2. Todo Completion for all 13 weeks
            todos = db.query(Todo).filter_by(team_id=team_id).all()
            todo_completion_map = {}
            for w in weeks_13:
                w_mon = date.fromisoformat(w)
                w_sun = w_mon + timedelta(days=6)
                due_todos = [
                    {"done_at": t.done_at, "due_date": t.due_date}
                    for t in todos if w_mon <= t.due_date <= w_sun
                ]
                todo_completion_map[w] = compute_todo_completion_for_week(due_todos, w)

            # 3. Overdue Todos
            overdue_ids = [
                t.id for t in todos
                if is_todo_overdue({"done_at": t.done_at, "due_date": t.due_date}, today_chi)
            ]
            overdue_ids.sort()

            # 4. Rocks
            rocks = db.query(Rock).filter_by(team_id=team_id).order_by(Rock.id).all()
            rocks_map = {}
            for r in rocks:
                milestones = db.query(Milestone).filter_by(rock_id=r.id).order_by(Milestone.id).all()
                ms_dicts = [{"done": ms.done, "due_date": ms.due_date} for ms in milestones]
                status, progress = compute_rock_status_and_progress(
                    rock={"status": r.status},
                    milestones=ms_dicts,
                    today_company=today_chi
                )
                rocks_map[r.id] = {
                    "status": status,
                    "progress_percent": progress
                }

            # 5. Issue Order (Unsolved issues only)
            issues = db.query(Issue).filter_by(team_id=team_id).filter(Issue.solved_at.is_(None)).all()
            issue_dicts = [
                {
                    "id": i.id,
                    "priority": i.priority,
                    "created_at": i.created_at,
                    "solved_at": i.solved_at
                }
                for i in issues
            ]
            sorted_iss = sort_issues(issue_dicts)
            issue_order = [i["id"] for i in sorted_iss]

            # 6. Meetings (Ended meetings only)
            meetings = db.query(Meeting).filter_by(team_id=team_id).filter(Meeting.ended_at.isnot(None)).order_by(Meeting.id).all()
            meetings_map = {}
            for m in meetings:
                # scorecard_week: last closed week at meeting started_at
                m_start_utc = m.started_at.replace(tzinfo=ZoneInfo("UTC"))
                m_start_chi = m_start_utc.astimezone(CHICAGO_TZ)
                m_start_mon = m_start_chi.date() - timedelta(days=m_start_chi.weekday())
                sc_week = (m_start_mon - timedelta(weeks=1)).isoformat()

                m_status = {}
                for mes in measurables:
                    scores = db.query(Score).filter_by(measurable_id=mes.id).all()
                    score_dict = {s.week_start.isoformat(): s.value for s in scores}
                    score_val = score_dict.get(sc_week)
                    m_status[mes.id] = compute_measurable_status(
                        goal=mes.goal,
                        score_value=score_val,
                        week_start_str=sc_week,
                        current_week_str=current_week_str
                    )

                # Solved issues between started_at and ended_at
                all_team_issues = db.query(Issue).filter_by(team_id=team_id).all()
                solved = [
                    i.id for i in all_team_issues
                    if i.solved_at and (m.started_at <= i.solved_at <= m.ended_at)
                ]
                solved.sort()

                # Todos created between started_at and ended_at
                all_team_todos = db.query(Todo).filter_by(team_id=team_id).all()
                created_todos = [
                    t.id for t in all_team_todos
                    if m.started_at <= t.created_at <= m.ended_at
                ]
                created_todos.sort()

                # Attendees
                attendees = db.query(MeetingAttendee).filter_by(meeting_id=m.id).all()
                attendee_ids = sorted([a.user_id for a in attendees])

                # Ratings
                ratings = db.query(MeetingRating).filter_by(meeting_id=m.id).all()
                rating_dicts = [{"rating": r.rating} for r in ratings]
                avg_rating = compute_meeting_rating(rating_dicts)

                meetings_map[m.id] = {
                    "scorecard_week": sc_week,
                    "measurable_status": m_status,
                    "issues_solved": solved,
                    "todos_created": created_todos,
                    "attendee_ids": attendee_ids,
                    "rating": avg_rating
                }

            teams_data[team_id] = {
                "measurable_status": m_status_map,
                "todo_completion": todo_completion_map,
                "overdue_todos": overdue_ids,
                "rocks": rocks_map,
                "issue_order": issue_order,
                "meetings": meetings_map
            }

        return {
            "now": now_str,
            "teams": teams_data
        }
    finally:
        if close_session:
            db.close()

def main():
    try:
        report = generate_rules_report()
    except Exception as e:
        # Fallback to local SQLite engine seeded with seed.json if default Postgres is unreachable
        from sqlalchemy import create_engine
        from sqlalchemy.orm import sessionmaker
        from ..database import Base
        from .seed import seed_database
        
        fallback_engine = create_engine("sqlite:///:memory:")
        Base.metadata.create_all(bind=fallback_engine)
        FallbackSession = sessionmaker(bind=fallback_engine)
        session = FallbackSession()
        seed_database(db=session, verbose=False)
        report = generate_rules_report(db=session)
        session.close()

    print(json.dumps(report, indent=2))

if __name__ == "__main__":
    main()
