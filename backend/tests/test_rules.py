import pytest
from datetime import date, datetime
from decimal import Decimal
from zoneinfo import ZoneInfo
from app.domain.rules import (
    round_half_up,
    compute_measurable_status,
    compute_todo_completion_for_week,
    is_todo_overdue,
    compute_rock_status_and_progress,
    sort_issues,
    compute_meeting_rating
)
from app.time_provider import CHICAGO_TZ

# 1. Round Half Up
def test_round_half_up_boundaries():
    assert round_half_up(12.5, 0) == 13
    assert round_half_up(12.4, 0) == 12
    assert round_half_up(8.25, 1) == 8.3
    assert round_half_up(8.24, 1) == 8.2
    assert round_half_up(0.5, 0) == 1
    assert round_half_up(0.49, 0) == 0

# 2. Measurable Status Rules & Boundary Cases
def test_measurable_at_least_boundaries():
    goal = {"type": "at_least", "value": 10.0}
    # Exact boundary is on track
    assert compute_measurable_status(goal, 10.0, "2026-10-19", "2026-11-09") == "on_track"
    # Just above
    assert compute_measurable_status(goal, 10.01, "2026-10-19", "2026-11-09") == "on_track"
    # Just below
    assert compute_measurable_status(goal, 9.99, "2026-10-19", "2026-11-09") == "off_track"

def test_measurable_at_most_boundaries():
    goal = {"type": "at_most", "value": 5.0}
    # Exact boundary is on track
    assert compute_measurable_status(goal, 5.0, "2026-10-19", "2026-11-09") == "on_track"
    # Just below
    assert compute_measurable_status(goal, 4.99, "2026-10-19", "2026-11-09") == "on_track"
    # Just above
    assert compute_measurable_status(goal, 5.01, "2026-10-19", "2026-11-09") == "off_track"

def test_measurable_between_boundaries():
    goal = {"type": "between", "min": 10.0, "max": 20.0}
    # Min boundary
    assert compute_measurable_status(goal, 10.0, "2026-10-19", "2026-11-09") == "on_track"
    # Max boundary
    assert compute_measurable_status(goal, 20.0, "2026-10-19", "2026-11-09") == "on_track"
    # Mid
    assert compute_measurable_status(goal, 15.0, "2026-10-19", "2026-11-09") == "on_track"
    # Below min
    assert compute_measurable_status(goal, 9.99, "2026-10-19", "2026-11-09") == "off_track"
    # Above max
    assert compute_measurable_status(goal, 20.01, "2026-10-19", "2026-11-09") == "off_track"

def test_measurable_exactly_boundaries():
    goal = {"type": "exactly", "value": 100.0}
    assert compute_measurable_status(goal, 100.0, "2026-10-19", "2026-11-09") == "on_track"
    assert compute_measurable_status(goal, 99.9, "2026-10-19", "2026-11-09") == "off_track"
    assert compute_measurable_status(goal, 100.1, "2026-10-19", "2026-11-09") == "off_track"

def test_measurable_missing_scores():
    goal = {"type": "at_least", "value": 10.0}
    # Closed week with no score is off_track
    assert compute_measurable_status(goal, None, "2026-10-19", "2026-11-09") == "off_track"
    # Current week with no score is pending
    assert compute_measurable_status(goal, None, "2026-11-09", "2026-11-09") == "pending"

# 3. To-Do Completion Rate Rules & Boundary Cases
def test_todo_completion_rate():
    # 0 due means no rate (None)
    assert compute_todo_completion_for_week([], "2026-11-02") is None

    # Exactly 90% meets target
    todos_90 = [{"due_date": "2026-11-05", "done_at": "2026-11-05T10:00:00Z"}] * 9 + [
        {"due_date": "2026-11-05", "done_at": None}
    ]
    res_90 = compute_todo_completion_for_week(todos_90, "2026-11-02")
    assert res_90["due"] == 10
    assert res_90["done"] == 9
    assert res_90["rate_percent"] == 90
    assert res_90["meets_target"] is True

    # 89% does not meet target (e.g. 8 out of 9 is 88.88% -> 89%, but exact ratio < 0.90)
    todos_8_of_9 = [{"due_date": "2026-11-05", "done_at": "2026-11-05T10:00:00Z"}] * 8 + [
        {"due_date": "2026-11-05", "done_at": None}
    ]
    res_89 = compute_todo_completion_for_week(todos_8_of_9, "2026-11-02")
    assert res_89["due"] == 9
    assert res_89["done"] == 8
    assert res_89["rate_percent"] == 89
    assert res_89["meets_target"] is False # Exact ratio 8/9 = 0.8888 < 0.90!

    # Done after its due week counts as not done
    # Week 2026-11-02 ends Sunday 2026-11-08 23:59:59 Chicago time (2026-11-09 05:59:59 UTC)
    # Done on Monday 2026-11-09 06:00:01 UTC counts as not done!
    todos_late = [
        {"due_date": "2026-11-05", "done_at": "2026-11-09T06:00:01Z"}
    ]
    res_late = compute_todo_completion_for_week(todos_late, "2026-11-02")
    assert res_late["due"] == 1
    assert res_late["done"] == 0
    assert res_late["rate_percent"] == 0
    assert res_late["meets_target"] is False

    # Done before cutoff on Sunday 23:59:50 Chicago (05:59:50 UTC)
    todos_ontime = [
        {"due_date": "2026-11-05", "done_at": "2026-11-09T05:59:50Z"}
    ]
    res_ontime = compute_todo_completion_for_week(todos_ontime, "2026-11-02")
    assert res_ontime["done"] == 1

# 4. Overdue To-Dos
def test_todo_overdue():
    today = date(2026, 11, 11)
    # Due yesterday, not done -> overdue
    assert is_todo_overdue({"due_date": "2026-11-10", "done_at": None}, today) is True
    # Due today, not done -> NOT overdue
    assert is_todo_overdue({"due_date": "2026-11-11", "done_at": None}, today) is False
    # Due tomorrow, not done -> NOT overdue
    assert is_todo_overdue({"due_date": "2026-11-12", "done_at": None}, today) is False
    # Due yesterday, but done -> NOT overdue
    assert is_todo_overdue({"due_date": "2026-11-10", "done_at": "2026-11-10T10:00:00Z"}, today) is False

# 5. Rock Status & Progress
def test_rock_rules():
    today = date(2026, 11, 11)

    # Seeded complete is complete
    status, prog = compute_rock_status_and_progress({"status": "complete"}, [], today)
    assert status == "complete"
    assert prog == 100

    # Seeded off_track is off_track
    status, prog = compute_rock_status_and_progress({"status": "off_track"}, [], today)
    assert status == "off_track"
    assert prog == 0

    # Milestone due today is not past due
    ms_today = [{"done": False, "due_date": "2026-11-11"}]
    status, prog = compute_rock_status_and_progress({"status": "on_track"}, ms_today, today)
    assert status == "on_track"
    assert prog == 0

    # Milestone due yesterday and not done makes it off_track
    ms_yesterday = [{"done": False, "due_date": "2026-11-10"}]
    status, prog = compute_rock_status_and_progress({"status": "on_track"}, ms_yesterday, today)
    assert status == "off_track"
    assert prog == 0

    # Progress rounding: 1 done out of 8 total = 12.5% -> 13%
    ms_round = [{"done": True, "due_date": "2026-12-01"}] + [{"done": False, "due_date": "2026-12-01"}] * 7
    status, prog = compute_rock_status_and_progress({"status": "on_track"}, ms_round, today)
    assert prog == 13

# 6. Issue Order
def test_issue_ordering():
    issues = [
        {"id": "i_nopriority_old", "priority": None, "created_at": "2026-10-01T10:00:00Z"},
        {"id": "i_p3_new", "priority": 3, "created_at": "2026-10-05T10:00:00Z"},
        {"id": "i_p5_new", "priority": 5, "created_at": "2026-10-05T10:00:00Z"},
        {"id": "i_p5_old", "priority": 5, "created_at": "2026-10-01T10:00:00Z"},
        {"id": "i_p3_old", "priority": 3, "created_at": "2026-10-01T10:00:00Z"},
        {"id": "i_nopriority_new", "priority": None, "created_at": "2026-10-05T10:00:00Z"},
    ]
    sorted_res = sort_issues(issues)
    ids = [x["id"] for x in sorted_res]
    assert ids == [
        "i_p5_old",        # Priority 5 oldest
        "i_p5_new",        # Priority 5 newer
        "i_p3_old",        # Priority 3 oldest
        "i_p3_new",        # Priority 3 newer
        "i_nopriority_old",# No priority oldest
        "i_nopriority_new" # No priority newer
    ]

# 7. Meeting Rating
def test_meeting_rating():
    # Empty ratings -> None
    assert compute_meeting_rating([]) is None
    # All ratings excluded/None -> None
    assert compute_meeting_rating([{"rating": None}]) is None
    # Round half up to one decimal: 8.25 -> 8.3
    ratings = [{"rating": 8}, {"rating": 9}, {"rating": 8}, {"rating": 8}] # 33 / 4 = 8.25
    assert compute_meeting_rating(ratings) == 8.3
    # 8.24 -> 8.2
    assert compute_meeting_rating([{"rating": 8.24}]) == 8.2
