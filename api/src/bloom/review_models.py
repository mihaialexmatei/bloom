"""Weekly review (UC7): the week's facts, the model's draft, the code checks and the saved review.

Facts are computed in code (bloom.review_facts); the agent (bloom.review_agent) only writes words
around them, and code (bloom.review_checks) decides what the student sees.
"""

from datetime import date
from typing import Annotated, Any, Literal
from uuid import UUID

from pydantic import BaseModel, Field, StringConstraints

from bloom.goal_models import MeasureName

REVIEW_POLICY_VERSION = "weekly-review-v1"

# Dotted ids, for example gym.workouts, gym.hard_in_a_row.<exercise_key>, gym.pain,
# sport.sessions, sport.minutes, meals.days_logged, meals.protein_g_per_day,
# meals.group_days.<food_group>, goal.<goal_id>.done, goal.<goal_id>.needed, cycle.phase.
FactId = str

IdeaKind = Literal["keep", "lighter", "more", "rest", "food"]
IdeaArea = Literal["gym", "sport", "food", "goal"]
CheckId = Literal["R-NUM", "R-CITE", "R-LOAD", "R-STEP", "R-BODY", "R-TONE", "R-DOSE"]
ReviewStatus = Literal["draft", "accepted"]


class Fact(BaseModel):
    id: FactId
    value: float | str
    # Written by code, in English, for example "gym workouts".
    label: str


class Change(BaseModel):
    measure: MeasureName
    before: float
    after: float


class Idea(BaseModel):
    kind: IdeaKind
    area: IdeaArea
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]
    goal_id: UUID | None = None
    exercise_key: str | None = None
    change: Change | None = None
    # A guideline label the agent was given (S1, S2…) or a fact id.
    source_label: str


class ReviewDraft(BaseModel):
    summary: Annotated[str, StringConstraints(strip_whitespace=True, max_length=600)]
    ideas: list[Idea] = Field(default_factory=list, max_length=3)


class CheckResult(BaseModel):
    check: CheckId
    # The index of the failing idea; None means the summary.
    idea: int | None
    reason: str


class Review(BaseModel):
    id: UUID
    # The local Monday the week starts on.
    week_start: date
    facts: list[Fact]
    summary: str
    ideas: list[Idea]
    sources: list[dict[str, Any]]
    accepted: list[int]
    dismissed: list[int]
    status: ReviewStatus
    trace_id: UUID
