"""What the proactive API accepts. Pydantic only checks the input; the engine works with dicts."""

from datetime import date, datetime, time
from typing import Any, Literal

from pydantic import BaseModel, Field

Region = Literal["kortrijk", "valencia"]


class NudgeSettings(BaseModel):
    """What the person agreed to in onboarding. 'quiet' means Bloom only answers when asked."""

    pace: Literal["gentle", "weekly", "quiet"] = "gentle"
    quiet_from: time = time(21, 0)
    quiet_until: time = time(8, 0)
    muted: list[str] = []


class PastCard(BaseModel):
    trigger_id: str
    occurrence: str
    created_at: datetime
    status: Literal["shown", "tried", "later", "dismissed"] = "shown"


class RecentMeal(BaseModel):
    recipe_id: str
    date: date


class TodayRequest(BaseModel):
    """One person's state, as the scheduled job (or the app) would load it."""

    now: datetime | None = Field(default=None, description="Local time; defaults to now.")
    region: Region = "kortrijk"
    settings: NudgeSettings = NudgeSettings()
    history: list[PastCard] = []
    recent_meals: list[RecentMeal] = []
    events: list[Literal["low_energy_checkin"]] = []
    vegetarian: bool = True
    dislikes: list[str] = []


def rule(rule_id: str, problems: list[str], ok_detail: str) -> dict[str, Any]:
    """One checkpoint rule: passed when nothing is wrong, else the problems as its detail."""
    return {"id": rule_id, "passed": not problems, "detail": "; ".join(problems) or ok_detail}
