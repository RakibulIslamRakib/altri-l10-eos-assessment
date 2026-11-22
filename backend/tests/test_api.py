import pytest
from fastapi.testclient import TestClient

def test_scorecard_inline_edit(client: TestClient):
    # Edit score inline
    res = client.put(
        "/api/teams/team_lead/scorecard/m1/2026-11-02",
        headers={"X-User-Id": "u2"},
        json={"value": 15.0}
    )
    assert res.status_code == 200
    data = res.json()
    assert data["value"] == 15.0
    assert data["status"] == "on_track"

def test_issues_lifecycle_and_todo_creation(client: TestClient):
    # 1. Create issue
    res = client.post(
        "/api/teams/team_lead/issues",
        headers={"X-User-Id": "u2"},
        json={"title": "Custom Test Issue", "priority": 3}
    )
    assert res.status_code == 200
    issue = res.json()
    issue_id = issue["id"]
    assert issue["title"] == "Custom Test Issue"
    assert issue["priority"] == 3
    assert issue["owner_id"] == "u2"

    # 2. Update priority to 5
    res_prio = client.patch(
        f"/api/teams/team_lead/issues/{issue_id}/priority",
        headers={"X-User-Id": "u2"},
        json={"priority": 5}
    )
    assert res_prio.status_code == 200
    assert res_prio.json()["priority"] == 5

    # 3. Add a To-Do from this issue (due in 7 days)
    res_todo = client.post(
        f"/api/teams/team_lead/issues/{issue_id}/todos",
        headers={"X-User-Id": "u2"},
        json={"title": "Follow up on custom issue", "owner_id": "u3"}
    )
    assert res_todo.status_code == 200
    todo_data = res_todo.json()
    assert todo_data["title"] == "Follow up on custom issue"
    assert todo_data["owner_id"] == "u3"
    assert todo_data["source_issue_id"] == issue_id
    assert todo_data["due_date"] == "2026-11-18" # 2026-11-11 + 7 days!

    # 4. Solve issue with required note
    res_solve = client.post(
        f"/api/teams/team_lead/issues/{issue_id}/solve",
        headers={"X-User-Id": "u2"},
        json={"resolution_note": "Resolved during testing"}
    )
    assert res_solve.status_code == 200
    solved_data = res_solve.json()
    assert solved_data["solved_at"] is not None
    assert solved_data["resolution_note"] == "Resolved during testing"

def test_todo_toggle(client: TestClient):
    # Toggle done/undo
    res1 = client.post("/api/teams/team_lead/todos/t12/toggle", headers={"X-User-Id": "u2"})
    assert res1.status_code == 200
    assert res1.json()["done_at"] is not None

    res2 = client.post("/api/teams/team_lead/todos/t12/toggle", headers={"X-User-Id": "u2"})
    assert res2.status_code == 200
    assert res2.json()["done_at"] is None

def test_rocks_endpoint(client: TestClient):
    res = client.get("/api/teams/team_lead/rocks", headers={"X-User-Id": "u2"})
    assert res.status_code == 200
    rocks = res.json()
    assert len(rocks) == 5
    r1 = next(r for r in rocks if r["id"] == "r1")
    assert r1["title"] == "Launch partner portal"
    assert len(r1["milestones"]) == 3

def test_meeting_lifecycle(client: TestClient):
    # 1. Start meeting in team_sales (u6 is a team member of team_sales)
    res_start = client.post("/api/teams/team_sales/meetings/start", headers={"X-User-Id": "u6"})
    assert res_start.status_code == 200
    meeting = res_start.json()
    meeting_id = meeting["id"]
    assert meeting["facilitator_id"] == "u6"
    assert meeting["current_section"] == "scorecard"
    assert "u6" in meeting["attendee_ids"]

    # 2. Join meeting from another browser (u2, also in team_sales)
    res_join = client.post(f"/api/teams/team_sales/meetings/{meeting_id}/join", headers={"X-User-Id": "u2"})
    assert res_join.status_code == 200
    assert "u2" in res_join.json()["attendee_ids"]

    # 3. Advance to IDS (non-facilitator u2 rejected)
    res_adv_fail = client.post(
        f"/api/teams/team_sales/meetings/{meeting_id}/advance",
        headers={"X-User-Id": "u2"},
        json={"next_section": "ids"}
    )
    assert res_adv_fail.status_code == 403

    # 4. Advance to IDS by facilitator (u6)
    res_adv1 = client.post(
        f"/api/teams/team_sales/meetings/{meeting_id}/advance",
        headers={"X-User-Id": "u6"},
        json={"next_section": "ids"}
    )
    assert res_adv1.status_code == 200
    assert res_adv1.json()["current_section"] == "ids"

    # 5. Advance to Conclude
    res_adv2 = client.post(
        f"/api/teams/team_sales/meetings/{meeting_id}/advance",
        headers={"X-User-Id": "u6"},
        json={"next_section": "conclude"}
    )
    assert res_adv2.status_code == 200
    assert res_adv2.json()["current_section"] == "conclude"

    # 6. Rate meeting
    res_rate1 = client.post(
        f"/api/teams/team_sales/meetings/{meeting_id}/rate",
        headers={"X-User-Id": "u6"},
        json={"rating": 9}
    )
    assert res_rate1.status_code == 200

    res_rate2 = client.post(
        f"/api/teams/team_sales/meetings/{meeting_id}/rate",
        headers={"X-User-Id": "u2"},
        json={"rating": 10}
    )
    assert res_rate2.status_code == 200
    assert res_rate2.json()["average_rating"] == 9.5

    # 7. End meeting
    res_end = client.post(f"/api/teams/team_sales/meetings/{meeting_id}/end", headers={"X-User-Id": "u6"})
    assert res_end.status_code == 200
    summary = res_end.json()
    assert summary["rating"] == 9.5
    assert set(summary["attendee_ids"]) == {"u6", "u2"}

def test_ended_seed_meetings_summary(client: TestClient):
    # mt1 in seed.json
    res_mt1 = client.get("/api/meetings/mt1/summary")
    assert res_mt1.status_code == 200
    s1 = res_mt1.json()
    assert s1["scorecard_week"] == "2026-10-19"
    assert s1["rating"] == 8.0
    assert s1["issues_solved"] == ["i7"]
    assert s1["todos_created"] == ["t20"]

    # mt2 in seed.json
    res_mt2 = client.get("/api/meetings/mt2/summary")
    assert res_mt2.status_code == 200
    s2 = res_mt2.json()
    assert s2["scorecard_week"] == "2026-10-26"
    assert s2["rating"] == 8.3 # 8.25 rounded half-up
    assert s2["issues_solved"] == ["i6"]
    assert s2["todos_created"] == ["t30"]
