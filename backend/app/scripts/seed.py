import json
import os
from datetime import datetime, date
from pathlib import Path
from sqlalchemy.orm import Session
from ..database import SessionLocal, engine, Base
from ..time_provider import TimeProvider
from ..models import (
    Company, Team, User, TeamMembership,
    Measurable, Score, Rock, Milestone,
    Issue, Todo, Meeting, MeetingAttendee, MeetingRating
)

def find_seed_file() -> Path:
    candidates = [
        Path("seed.json"),
        Path("../seed.json"),
        Path(__file__).resolve().parent.parent.parent.parent / "seed.json",
        Path(__file__).resolve().parent.parent.parent / "seed.json",
    ]
    for p in candidates:
        if p.exists():
            return p
    raise FileNotFoundError("Could not find seed.json")

def seed_database(db: Session | None = None, verbose: bool = True):
    close_session = False
    if db is None:
        db = SessionLocal()
        close_session = True

    # Ensure tables exist on the bound engine
    Base.metadata.create_all(bind=db.get_bind())

    try:
        seed_path = find_seed_file()
        with open(seed_path, "r", encoding="utf-8") as f:
            data = json.load(f)

        # 1. Company
        comp = data["company"]
        company = db.query(Company).filter_by(id=comp["id"]).first()
        if not company:
            company = Company(id=comp["id"], name=comp["name"], timezone=comp.get("timezone", "America/Chicago"))
            db.add(company)
        else:
            company.name = comp["name"]
            company.timezone = comp.get("timezone", "America/Chicago")
        db.flush()

        # 2. Teams
        for t in data["teams"]:
            team = db.query(Team).filter_by(id=t["id"]).first()
            if not team:
                team = Team(id=t["id"], company_id=comp["id"], name=t["name"])
                db.add(team)
            else:
                team.name = t["name"]
        db.flush()

        # 3. Users
        for u in data["users"]:
            user = db.query(User).filter_by(id=u["id"]).first()
            if not user:
                user = User(id=u["id"], name=u["name"], email=u["email"], role=u["role"])
                db.add(user)
            else:
                user.name = u["name"]
                user.email = u["email"]
                user.role = u["role"]
        db.flush()

        # 4. Memberships
        for m in data["memberships"]:
            mem = db.query(TeamMembership).filter_by(user_id=m["user_id"], team_id=m["team_id"]).first()
            if not mem:
                mem = TeamMembership(user_id=m["user_id"], team_id=m["team_id"])
                db.add(mem)
        db.flush()

        # 5. Measurables
        for mes in data["measurables"]:
            m_obj = db.query(Measurable).filter_by(id=mes["id"]).first()
            if not m_obj:
                m_obj = Measurable(
                    id=mes["id"],
                    team_id=mes["team_id"],
                    name=mes["name"],
                    owner_id=mes["owner_id"],
                    unit=mes.get("unit", "count"),
                    goal=mes["goal"]
                )
                db.add(m_obj)
            else:
                m_obj.name = mes["name"]
                m_obj.owner_id = mes["owner_id"]
                m_obj.unit = mes.get("unit", "count")
                m_obj.goal = mes["goal"]
        db.flush()

        # 6. Scores
        for sc in data["scores"]:
            w_date = date.fromisoformat(sc["week_start"])
            score_obj = db.query(Score).filter_by(measurable_id=sc["measurable_id"], week_start=w_date).first()
            if not score_obj:
                score_obj = Score(
                    measurable_id=sc["measurable_id"],
                    week_start=w_date,
                    value=float(sc["value"]),
                    updated_at=TimeProvider.now_utc().replace(tzinfo=None)
                )
                db.add(score_obj)
            else:
                score_obj.value = float(sc["value"])
        db.flush()

        # 7. Rocks
        for r in data["rocks"]:
            rock = db.query(Rock).filter_by(id=r["id"]).first()
            if not rock:
                rock = Rock(
                    id=r["id"],
                    team_id=r["team_id"],
                    title=r["title"],
                    owner_id=r["owner_id"],
                    quarter=r["quarter"],
                    status=r["status"]
                )
                db.add(rock)
            else:
                rock.title = r["title"]
                rock.owner_id = r["owner_id"]
                rock.quarter = r["quarter"]
                rock.status = r["status"]
        db.flush()

        # 8. Milestones
        for ms in data["milestones"]:
            m_date = date.fromisoformat(ms["due_date"])
            milestone = db.query(Milestone).filter_by(id=ms["id"]).first()
            if not milestone:
                milestone = Milestone(
                    id=ms["id"],
                    rock_id=ms["rock_id"],
                    title=ms["title"],
                    due_date=m_date,
                    done=bool(ms["done"])
                )
                db.add(milestone)
            else:
                milestone.title = ms["title"]
                milestone.due_date = m_date
                milestone.done = bool(ms["done"])
        db.flush()

        # 9. Issues
        for iss in data["issues"]:
            c_at = datetime.fromisoformat(iss["created_at"].replace("Z", "+00:00"))
            s_at = datetime.fromisoformat(iss["solved_at"].replace("Z", "+00:00")) if iss.get("solved_at") else None
            
            src_m_id = None
            src_w_date = None
            if iss.get("source"):
                src_m_id = iss["source"].get("measurable_id")
                if iss["source"].get("week_start"):
                    src_w_date = date.fromisoformat(iss["source"]["week_start"])

            issue = db.query(Issue).filter_by(id=iss["id"]).first()
            if not issue:
                issue = Issue(
                    id=iss["id"],
                    team_id=iss["team_id"],
                    title=iss["title"],
                    owner_id=iss["owner_id"],
                    priority=iss.get("priority"),
                    created_at=c_at,
                    solved_at=s_at,
                    resolution_note=iss.get("resolution_note"),
                    measurable_id=src_m_id,
                    week_start=src_w_date
                )
                db.add(issue)
            else:
                issue.title = iss["title"]
                issue.owner_id = iss["owner_id"]
                issue.priority = iss.get("priority")
                issue.created_at = c_at
                issue.solved_at = s_at
                issue.resolution_note = iss.get("resolution_note")
                issue.measurable_id = src_m_id
                issue.week_start = src_w_date
        db.flush()

        # 10. Todos
        for td in data["todos"]:
            c_at = datetime.fromisoformat(td["created_at"].replace("Z", "+00:00"))
            d_at = datetime.fromisoformat(td["done_at"].replace("Z", "+00:00")) if td.get("done_at") else None
            due_d = date.fromisoformat(td["due_date"])

            todo = db.query(Todo).filter_by(id=td["id"]).first()
            if not todo:
                todo = Todo(
                    id=td["id"],
                    team_id=td["team_id"],
                    title=td["title"],
                    owner_id=td["owner_id"],
                    due_date=due_d,
                    done_at=d_at,
                    source_issue_id=td.get("source_issue_id"),
                    created_at=c_at
                )
                db.add(todo)
            else:
                todo.title = td["title"]
                todo.owner_id = td["owner_id"]
                todo.due_date = due_d
                todo.done_at = d_at
                todo.source_issue_id = td.get("source_issue_id")
                todo.created_at = c_at
        db.flush()

        # 11. Meetings
        for mt in data["meetings"]:
            st_at = datetime.fromisoformat(mt["started_at"].replace("Z", "+00:00"))
            end_at = datetime.fromisoformat(mt["ended_at"].replace("Z", "+00:00")) if mt.get("ended_at") else None

            meeting = db.query(Meeting).filter_by(id=mt["id"]).first()
            if not meeting:
                meeting = Meeting(
                    id=mt["id"],
                    team_id=mt["team_id"],
                    facilitator_id=mt["facilitator_id"],
                    current_section="ended" if end_at else "scorecard",
                    started_at=st_at,
                    section_started_at=st_at,
                    ended_at=end_at
                )
                db.add(meeting)
            else:
                meeting.facilitator_id = mt["facilitator_id"]
                meeting.started_at = st_at
                meeting.ended_at = end_at
                meeting.current_section = "ended" if end_at else "scorecard"
            db.flush()

            # Attendees
            for att_id in mt.get("attendee_ids", []):
                att = db.query(MeetingAttendee).filter_by(meeting_id=mt["id"], user_id=att_id).first()
                if not att:
                    att = MeetingAttendee(meeting_id=mt["id"], user_id=att_id)
                    db.add(att)

            # Ratings
            for rat in mt.get("ratings", []):
                mr = db.query(MeetingRating).filter_by(meeting_id=mt["id"], user_id=rat["user_id"]).first()
                if not mr:
                    mr = MeetingRating(meeting_id=mt["id"], user_id=rat["user_id"], rating=int(rat["rating"]))
                    db.add(mr)
                else:
                    mr.rating = int(rat["rating"])
        db.flush()

        db.commit()
        if verbose:
            print("Database seeded successfully from seed.json!")
    except Exception as e:
        db.rollback()
        raise e
    finally:
        if close_session:
            db.close()

if __name__ == "__main__":
    seed_database()
