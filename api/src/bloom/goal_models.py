"""Goals (UC5): a goal in the student's own words becomes a ladder of small, cited steps.

Logs tick the current step (bloom.goal_count), a weekly check-in moves it (bloom.goal_ladder) and
code keeps every ladder within safe caps (bloom.goal_rules).
"""

from typing import Any, Literal, Self

from pydantic import BaseModel, ConfigDict, Field, model_validator

GoalKind = Literal["habit", "food", "skill", "performance"]
MeasureName = Literal[
    "sport_minutes", "sport_distance", "gym_sets", "gym_reps", "gym_kg", "food_group"
]
Feeling = Literal["easy", "ok", "hard"]
GoalStatus = Literal["active", "reached", "archived"]

MAX_ACTIVE_GOALS = 5
MIN_STEPS = 3
MAX_STEPS = 5

# The field each measure needs; every other target field must stay empty.
REQUIRED: dict[MeasureName, set[str]] = {
    "sport_minutes": {"sport_id"},
    "sport_distance": {"sport_id"},
    "gym_sets": {"exercise_key", "min_reps"},
    "gym_reps": {"exercise_key"},
    "gym_kg": {"exercise_key", "min_reps"},
    "food_group": {"food_group"},
}
TARGET_FIELDS = ("sport_id", "exercise_key", "min_reps", "food_group")


class Measure(BaseModel):
    """What a log has to show for a day to count, for example walking minutes."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    name: MeasureName
    # A sport catalog id, or "any" for minutes of any sport.
    sport_id: str | None = None
    # A gym exercise key: a catalog id or own:<name>.
    exercise_key: str | None = None
    min_reps: int | None = Field(default=None, ge=1, le=100)
    food_group: str | None = None

    @model_validator(mode="after")
    def fields_fit_the_measure(self) -> Self:
        needed = REQUIRED[self.name]
        for field in TARGET_FIELDS:
            present = getattr(self, field) is not None
            if field in needed and not present:
                raise ValueError(f"{self.name} needs {field}")
            if field not in needed and present:
                raise ValueError(f"{self.name} takes no {field}")
        if self.name == "sport_distance" and self.sport_id == "any":
            raise ValueError("distance needs one sport")
        return self


class GoalStep(BaseModel):
    model_config = ConfigDict(extra="forbid")

    label: str = Field(min_length=1, max_length=80)
    measure: Measure
    amount: float = Field(gt=0, le=1000)
    times_per_week: int = Field(ge=1, le=7)
    # The document label the model cited (S1, S2…) and the source it points to.
    source_label: str | None = None
    source: dict[str, Any] | None = None


class GoalSpec(BaseModel):
    """The goal as Bloom understood it: what to count and where the student wants to get."""

    model_config = ConfigDict(extra="forbid")

    kind: GoalKind
    title: str = Field(min_length=1, max_length=60)
    measure: Measure
    target_amount: float = Field(gt=0, le=1000)
    target_times_per_week: int = Field(ge=1, le=7)
