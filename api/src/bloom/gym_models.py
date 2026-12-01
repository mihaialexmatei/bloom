"""What the gym routes accept, store and answer. The stored payload is log_entry kind 'gym'."""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StrictBool, field_validator

from bloom.exercise_match import ExerciseHit
from bloom.gym_stats import Record, RecordKind, Split
from bloom.progression import Rating, RuleId, SetLog, Suggestion
from bloom.sport_routes import clean_note

NAME_MAX = 60
NOTE_MAX = 500
MAX_EXERCISES = 20
MAX_SETS = 20

GymSet = SetLog


class ExerciseIn(BaseModel):
    """One exercise as the user logged it: a catalog id, or a name (matched on save)."""

    model_config = ConfigDict(extra="forbid")

    exercise_id: str | None = None
    name: str | None = Field(default=None, max_length=200)
    # The stored key sent back when a saved own exercise comes round again: it stays own.
    key: str | None = Field(default=None, max_length=100)
    sets: list[SetLog] = Field(min_length=1, max_length=MAX_SETS)
    rating: Rating | None = None
    pain: bool = False


class WorkoutBody(BaseModel):
    model_config = ConfigDict(extra="forbid")

    note: str | None = Field(default=None, max_length=NOTE_MAX)
    duration_min: int | None = Field(default=None, ge=1, le=600)
    routine_id: UUID | None = None
    # From the phone's cycle tracking (rule R); null when it is off or the day is unknown.
    expected_dip: StrictBool | None = None
    exercises: list[ExerciseIn] = Field(min_length=1, max_length=MAX_EXERCISES)

    _clean_note = field_validator("note")(clean_note)


class ConfirmWorkout(WorkoutBody):
    occurred_at: datetime | None = None
    trace_id: UUID | None = None


class UpdateWorkout(WorkoutBody):
    """A saved workout's new exercises. Its parse trace stays; occurred_at moves it."""

    occurred_at: datetime | None = None


class StoredExercise(BaseModel):
    # A catalog id, or own_key(name) for the user's own exercise.
    key: str
    exercise_id: str | None
    name: str | None
    sets: list[SetLog]
    rating: Rating | None
    pain: bool
    # Computed by the server on save, never taken from the request.
    suggestion: Suggestion


class GymPayload(BaseModel):
    note: str | None
    duration_min: int | None
    routine_id: UUID | None
    # Kept only when rule R fired; None otherwise (also when cycle tracking is off).
    expected_dip: bool | None
    rule_trace_id: UUID
    exercises: list[StoredExercise]


class ListedExercise(StoredExercise):
    display_name: str


class ListedWorkout(BaseModel):
    id: UUID
    occurred_at: datetime
    note: str | None
    duration_min: int | None
    routine_id: UUID | None
    exercises: list[ListedExercise]


class WorkoutList(BaseModel):
    workouts: list[ListedWorkout]


class NewRecord(BaseModel):
    key: str
    display_name: str
    kind: RecordKind


class WorkoutSaved(BaseModel):
    id: UUID
    rule_trace_id: UUID
    exercises: list[ListedExercise]
    new_records: list[NewRecord]


class StartExercise(BaseModel):
    """One exercise to start a workout with, filled in from its newest suggestion."""

    key: str
    exercise_id: str | None
    name: str
    sets: list[SetLog]
    last_time: str | None
    rule_id: RuleId | None


class StartList(BaseModel):
    exercises: list[StartExercise]


class HitList(BaseModel):
    hits: list[ExerciseHit]


class HistoryPoint(BaseModel):
    occurred_at: datetime
    top_kg: float | None
    top_reps: int


class History(BaseModel):
    points: list[HistoryPoint]


class ListedRecord(Record):
    display_name: str


class RecordList(BaseModel):
    records: list[ListedRecord]


class Summary(BaseModel):
    sets_per_muscle: dict[str, float]
    left_out: int
    split: Split
    split_text: str
    workouts_counted: int
