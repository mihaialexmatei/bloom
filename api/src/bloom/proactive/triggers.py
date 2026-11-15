"""The trigger table: plain rules that decide *when* Bloom has something worth saying.

Rules, not a model, decide when to reach out (decision D09): they are testable, explainable
('this rule fired because...') and cannot nag. Each firing has an occurrence key, so the same
card is created at most once per occurrence.
"""

from datetime import date, datetime
from typing import Any
from zoneinfo import ZoneInfo

TRIGGERS_VERSION = "triggers/1"
TIMEZONES = {"kortrijk": ZoneInfo("Europe/Brussels"), "valencia": ZoneInfo("Europe/Madrid")}
SEASON_STARTS = {3: "spring", 6: "summer", 9: "autumn", 12: "winter"}  # meteorological


def season_start(day: date) -> date:
    month = max((m for m in SEASON_STARTS if m <= day.month), default=12)
    year = day.year - 1 if month == 12 and day.month < 12 else day.year
    return date(year, month, 1)


def season_of(day: date) -> str:
    return SEASON_STARTS[season_start(day).month]


def part_of_day(moment: datetime) -> str:
    if 5 <= moment.hour < 12:
        return "morning"
    if 12 <= moment.hour < 17:
        return "afternoon"
    if 17 <= moment.hour < 22:
        return "evening"
    return "night"


def make_context(now: datetime, region: str, events: list[str]) -> dict[str, Any]:
    """Everything the triggers and the gate look at, computed once in the person's local time."""
    return {
        "now": now,
        "today": now.date(),
        "season": season_of(now.date()),
        "part_of_day": part_of_day(now),
        "region": region,
        "events": events,
    }


# Each check returns (fired, reason, occurrence key).
def weekly_food_ideas(ctx: dict[str, Any]) -> tuple[bool, str, str | None]:
    if ctx["now"].weekday() == 6:
        year, week, _ = ctx["today"].isocalendar()
        return True, "It's Sunday, when weekly food ideas are prepared.", f"{year}-W{week:02d}"
    return False, f"It's {ctx['now']:%A}; weekly ideas come on Sundays.", None


def seasonal_switch(ctx: dict[str, Any]) -> tuple[bool, str, str | None]:
    start = season_start(ctx["today"])
    days = (ctx["today"] - start).days
    season = ctx["season"]
    if days < 7:
        return (
            True,
            f"It's day {days + 1} of {season}: a good moment for new produce.",
            f"{start:%Y}-{season}",
        )
    return (
        False,
        f"{season.capitalize()} started {days} days ago; this card is for its first week.",
        None,
    )


def low_energy_swap(ctx: dict[str, Any]) -> tuple[bool, str, str | None]:
    if "low_energy_checkin" in ctx["events"]:
        return True, "You checked in with low energy today.", ctx["today"].isoformat()
    return False, "No low-energy check-in today.", None


# Evaluated in this order; the daily cap goes to the earliest that pass the gate.
TRIGGERS: list[dict[str, Any]] = [
    {
        "id": "low_energy_swap",
        "kind": "movement_swap",
        "opt_in": "low_energy",
        "cooldown_days": 1,
        "rule": "A low-energy check-in today",
        "check": low_energy_swap,
    },
    {
        "id": "weekly_food_ideas",
        "kind": "food_ideas",
        "opt_in": "weekly_ideas",
        "cooldown_days": 6,
        "rule": "Sundays, in your local time",
        "check": weekly_food_ideas,
    },
    {
        "id": "seasonal_switch",
        "kind": "food_ideas",
        "opt_in": "seasonal",
        "cooldown_days": 30,
        "rule": "The first 7 days of a new season",
        "check": seasonal_switch,
    },
]
