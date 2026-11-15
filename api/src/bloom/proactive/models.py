"""What the proactive API accepts. Pydantic only checks the input; the engine works with dicts."""

from datetime import date, datetime, time
from typing import Literal

from pydantic import BaseModel, Field

from bloom.coach.models import Region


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
