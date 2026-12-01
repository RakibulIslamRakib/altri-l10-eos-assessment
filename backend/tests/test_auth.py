import pytest
from fastapi.testclient import TestClient

def test_team_member_reading_foreign_team_refused(client: TestClient):
    # u3 is only a member of team_lead, NOT team_sales
    response = client.get(
        "/api/teams/team_sales/scorecard",
        headers={"X-User-Id": "u3"}
    )
    assert response.status_code == 403
    assert "Forbidden" in response.json()["detail"]

def test_observer_write_actions_refused(client: TestClient):
    # u5 is an observer in team_lead
    # 1. Update score should be refused
    res_score = client.put(
        "/api/teams/team_lead/scorecard/m1/2026-11-02",
        headers={"X-User-Id": "u5"},
        json={"value": 20.0}
    )
    assert res_score.status_code == 403
    assert "Observers have read-only access" in res_score.json()["detail"]

    # 2. Make it an Issue should be refused
    res_make_issue = client.post(
        "/api/teams/team_lead/scorecard/make-issue",
        headers={"X-User-Id": "u5"},
        json={"measurable_id": "m5", "week_start": "2026-10-19"}
    )
    assert res_make_issue.status_code == 403

    # 3. Create issue should be refused
    res_create_issue = client.post(
        "/api/teams/team_lead/issues",
        headers={"X-User-Id": "u5"},
        json={"title": "Test Observer Issue"}
    )
    assert res_create_issue.status_code == 403

    # 4. Toggle todo should be refused
    res_toggle_todo = client.post(
        "/api/teams/team_lead/todos/t1/toggle",
        headers={"X-User-Id": "u5"}
    )
    assert res_toggle_todo.status_code == 403

def test_admin_can_access_any_team(client: TestClient):
    # u1 is an admin
    res1 = client.get("/api/teams/team_lead/scorecard", headers={"X-User-Id": "u1"})
    assert res1.status_code == 200

    res2 = client.get("/api/teams/team_sales/scorecard", headers={"X-User-Id": "u1"})
    assert res2.status_code == 200

    res3 = client.get("/api/teams/team_ops/scorecard", headers={"X-User-Id": "u1"})
    assert res3.status_code == 200

def test_observer_can_read_own_team(client: TestClient):
    # u5 is an observer in team_lead
    res = client.get("/api/teams/team_lead/scorecard", headers={"X-User-Id": "u5"})
    assert res.status_code == 200
    assert "measurables" in res.json()

def test_meeting_summary_requires_team_access(client: TestClient):
    # mt1 belongs to team_lead; u6 is only in team_sales
    res = client.get("/api/meetings/mt1/summary", headers={"X-User-Id": "u6"})
    assert res.status_code == 403

    # u5 is observer in team_lead and CAN read mt1 summary
    res_ok = client.get("/api/meetings/mt1/summary", headers={"X-User-Id": "u5"})
    assert res_ok.status_code == 200

def test_observer_cannot_start_meeting(client: TestClient):
    res = client.post("/api/teams/team_lead/meetings/start", headers={"X-User-Id": "u5"})
    assert res.status_code == 403

def test_db_constraints_reject_invalid_data(db_session):
    from sqlalchemy.exc import IntegrityError
    from app.models import Issue, MeetingRating, User
    from datetime import datetime

    # 1. Invalid issue priority
    bad_issue = Issue(
        id="i_bad_prio",
        team_id="team_lead",
        title="Bad prio",
        owner_id="u2",
        priority=99,
        created_at=datetime(2026, 11, 11, 15, 0, 0)
    )
    db_session.add(bad_issue)
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()

    # 2. Invalid meeting rating (>10)
    bad_rating = MeetingRating(meeting_id="mt1", user_id="u5", rating=11)
    db_session.add(bad_rating)
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()

    # 3. Invalid user role
    bad_user = User(id="u_bad", name="Bad", email="bad@acme.test", role="superuser")
    db_session.add(bad_user)
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()
