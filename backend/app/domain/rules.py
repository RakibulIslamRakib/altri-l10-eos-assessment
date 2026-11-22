from decimal import Decimal, ROUND_HALF_UP
from datetime import datetime, date, timedelta
from zoneinfo import ZoneInfo
from typing import Any
from ..time_provider import TimeProvider, CHICAGO_TZ

def round_half_up(val: float | Decimal, decimals: int = 0) -> int | float:
    d = Decimal(str(val))
    target = Decimal("1") if decimals == 0 else Decimal("0." + "0" * decimals)
    res = d.quantize(target, rounding=ROUND_HALF_UP)
    return int(res) if decimals == 0 else float(res)

def compute_measurable_status(
    goal: dict[str, Any],
    score_value: float | None,
    week_start_str: str,
    current_week_str: str
) -> str:
    if score_value is None:
        if week_start_str == current_week_str:
            return "pending"
        return "off_track"

    gtype = goal.get("type")
    if gtype == "at_least":
        return "on_track" if score_value >= goal["value"] else "off_track"
    elif gtype == "at_most":
        return "on_track" if score_value <= goal["value"] else "off_track"
    elif gtype == "between":
        return "on_track" if (goal["min"] <= score_value <= goal["max"]) else "off_track"
    elif gtype == "exactly":
        return "on_track" if score_value == goal["value"] else "off_track"
    return "off_track"

def compute_todo_completion_for_week(
    todos_due: list[dict[str, Any]],
    week_start_str: str
) -> dict[str, Any] | None:
    if not todos_due:
        return None

    due_count = len(todos_due)
    cutoff_utc = TimeProvider.get_week_cutoff_utc(week_start_str)

    done_count = 0
    for t in todos_due:
        done_at = t.get("done_at")
        if done_at:
            if isinstance(done_at, str):
                done_dt = datetime.fromisoformat(done_at.replace("Z", "+00:00"))
            else:
                done_dt = done_at
            if done_dt.tzinfo is None:
                done_dt = done_dt.replace(tzinfo=ZoneInfo("UTC"))
            if done_dt <= cutoff_utc:
                done_count += 1

    exact_ratio = done_count / due_count
    rate_percent = round_half_up(exact_ratio * 100, 0)
    meets_target = bool(exact_ratio >= 0.90)

    return {
        "due": due_count,
        "done": done_count,
        "rate_percent": rate_percent,
        "meets_target": meets_target
    }

def is_todo_overdue(todo: dict[str, Any], today_company: date) -> bool:
    if todo.get("done_at") is not None:
        return False
    due_date = todo.get("due_date")
    if isinstance(due_date, str):
        due_d = date.fromisoformat(due_date)
    else:
        due_d = due_date
    return due_d < today_company

def compute_rock_status_and_progress(
    rock: dict[str, Any],
    milestones: list[dict[str, Any]],
    today_company: date
) -> tuple[str, int]:
    seeded_status = rock.get("status", "on_track")
    if seeded_status == "complete":
        status = "complete"
    elif seeded_status == "off_track":
        status = "off_track"
    else:
        has_past_due = False
        for ms in milestones:
            if not ms.get("done", False):
                ms_due = ms.get("due_date")
                if isinstance(ms_due, str):
                    ms_d = date.fromisoformat(ms_due)
                else:
                    ms_d = ms_due
                if ms_d < today_company:
                    has_past_due = True
                    break
        status = "off_track" if has_past_due else "on_track"

    if not milestones:
        progress = 100 if status == "complete" else 0
    else:
        done_count = sum(1 for ms in milestones if ms.get("done", False))
        progress = round_half_up((done_count / len(milestones)) * 100, 0)

    return status, progress

def sort_issues(issues: list[dict[str, Any]]) -> list[dict[str, Any]]:
    unsolved = [i for i in issues if not i.get("solved_at")]
    def key_fn(i):
        p = i.get("priority")
        p_rank = 0 if p is None else -p
        c_at = i.get("created_at")
        if isinstance(c_at, datetime):
            c_at_str = c_at.isoformat()
        else:
            c_at_str = str(c_at)
        return (1 if p is None else 0, p_rank, c_at_str)
    return sorted(unsolved, key=key_fn)

def compute_meeting_rating(ratings: list[dict[str, Any]]) -> float | None:
    valid_ratings = [r["rating"] for r in ratings if r.get("rating") is not None]
    if not valid_ratings:
        return None
    avg = sum(valid_ratings) / len(valid_ratings)
    return round_half_up(avg, 1)
