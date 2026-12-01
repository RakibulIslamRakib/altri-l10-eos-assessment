import os
from datetime import datetime, date, timedelta
from zoneinfo import ZoneInfo
from .config import settings

CHICAGO_TZ = ZoneInfo(settings.COMPANY_TIMEZONE)

class TimeProvider:
    @classmethod
    def now_utc(cls) -> datetime:
        now_str = os.getenv("APP_NOW", settings.APP_NOW).strip()
        dt = datetime.fromisoformat(now_str.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=ZoneInfo("UTC"))
        return dt.astimezone(ZoneInfo("UTC"))

    @classmethod
    def now_company(cls) -> datetime:
        return cls.now_utc().astimezone(CHICAGO_TZ)

    @classmethod
    def today_company(cls) -> date:
        return cls.now_company().date()

    @classmethod
    def get_week_start(cls, d: date) -> date:
        return d - timedelta(days=d.weekday())

    @classmethod
    def get_current_week_start(cls) -> date:
        return cls.get_week_start(cls.today_company())

    @classmethod
    def get_rolling_13_weeks(cls, week_offset: int = 0) -> list[str]:
        curr = cls.get_current_week_start() + timedelta(weeks=week_offset)
        return [(curr - timedelta(weeks=12 - i)).isoformat() for i in range(13)]

    @classmethod
    def get_last_closed_week_start(cls) -> date:
        return cls.get_current_week_start() - timedelta(weeks=1)

    @classmethod
    def get_current_quarter(cls) -> str:
        today = cls.today_company()
        q = (today.month - 1) // 3 + 1
        return f"{today.year}-Q{q}"

    @classmethod
    def get_week_cutoff_utc(cls, week_start_str: str) -> datetime:
        w_mon = date.fromisoformat(week_start_str)
        w_sun = w_mon + timedelta(days=6)
        cutoff_chi = datetime(w_sun.year, w_sun.month, w_sun.day, 23, 59, 59, 999999, tzinfo=CHICAGO_TZ)
        return cutoff_chi.astimezone(ZoneInfo("UTC"))
