import concurrent.futures
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from app.models import Issue, Score

def test_concurrent_make_it_an_issue(client: TestClient, db_session: Session):
    # m5 on week 2026-10-19 has value 3, goal is at_least 5 -> it is off_track!
    # Ensure no unsolved issue exists for (m5, 2026-10-19)
    existing = db_session.query(Issue).filter_by(
        measurable_id="m5",
        week_start="2026-10-19",
        solved_at=None
    ).first()
    if existing:
        db_session.delete(existing)
        db_session.commit()

    results = []
    # Send 15 concurrent requests from different users (u2, u3, u4)
    users = ["u2", "u3", "u4"] * 5

    def request_make_issue(user_id):
        res = client.post(
            "/api/teams/team_lead/scorecard/make-issue",
            headers={"X-User-Id": user_id},
            json={"measurable_id": "m5", "week_start": "2026-10-19"}
        )
        return res.status_code, res.json()

    with concurrent.futures.ThreadPoolExecutor(max_workers=10) as executor:
        futures = [executor.submit(request_make_issue, u) for u in users]
        for f in concurrent.futures.as_completed(futures):
            results.append(f.result())

    # Every single request must return 200
    for status_code, data in results:
        assert status_code == 200, f"Failed with {status_code}: {data}"

    # Extract all returned issue IDs
    issue_ids = set(data["id"] for _, data in results)
    assert len(issue_ids) == 1, f"Expected exactly 1 issue ID, got multiple: {issue_ids}"

    # In database, verify only 1 unsolved issue exists
    count = db_session.query(Issue).filter_by(
        measurable_id="m5",
        week_start="2026-10-19",
        solved_at=None
    ).count()
    assert count == 1, f"Expected 1 issue in database, found {count}"
