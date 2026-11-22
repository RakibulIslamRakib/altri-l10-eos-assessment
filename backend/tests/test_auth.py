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
