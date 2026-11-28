"""Records, sets per muscle and the training split, from logged workouts. Plain code, no model.

Only ticked (done) sets count. Own exercises (not in the catalog) have no muscles or region, so they
get records but are left out of the muscle and split counts.
"""

from collections.abc import Mapping, Sequence
from datetime import datetime
from typing import Literal

from pydantic import BaseModel

from bloom.exercise_catalog import Exercise
from bloom.progression import SetLog

SessionType = Literal["push", "pull", "legs", "upper", "full", "none"]
Split = Literal["push_pull_legs", "upper_lower", "full_body", "mixed", "not_enough"]
RecordKind = Literal["heaviest", "reps", "volume"]

SPLIT_TEXT: dict[Split, str] = {
    "push_pull_legs": "Push/Pull/Legs",
    "upper_lower": "Upper/Lower",
    "full_body": "Full body",
    "mixed": "Mixed",
    "not_enough": "Not enough workouts yet",
}
# "Mostly": at least two thirds. Our own threshold, unit-tested.
MOSTLY = 2 / 3
MIN_SESSIONS = 3
SECONDARY_WEIGHT = 0.5


class LoggedExercise(BaseModel):
    key: str
    exercise: Exercise | None
    sets: list[SetLog]


class Workout(BaseModel):
    occurred_at: datetime
    exercises: list[LoggedExercise]


class Record(BaseModel):
    key: str
    heaviest_kg: float | None
    heaviest_reps: int | None
    most_reps: int
    best_volume: float | None


class MuscleWeek(BaseModel):
    sets: dict[str, float]
    left_out: int


def _done(exercise: LoggedExercise) -> list[SetLog]:
    return [s for s in exercise.sets if s.done]


def records(workouts: Sequence[Workout]) -> dict[str, Record]:
    """Per exercise key: the heaviest set, the most reps in one set, the most kg × reps in a day."""
    found: dict[str, Record] = {}
    for workout in workouts:
        volume: dict[str, float] = {}
        for exercise in workout.exercises:
            for s in _done(exercise):
                old = found.get(exercise.key)
                heaviest_kg = old.heaviest_kg if old else None
                heaviest_reps = old.heaviest_reps if old else None
                if s.kg is not None and (
                    heaviest_kg is None or (s.kg, s.reps) > (heaviest_kg, heaviest_reps or 0)
                ):
                    heaviest_kg, heaviest_reps = s.kg, s.reps
                found[exercise.key] = Record(
                    key=exercise.key,
                    heaviest_kg=heaviest_kg,
                    heaviest_reps=heaviest_reps,
                    most_reps=max(s.reps, old.most_reps if old else 0),
                    best_volume=old.best_volume if old else None,
                )
                if s.kg is not None:
                    volume[exercise.key] = volume.get(exercise.key, 0.0) + s.kg * s.reps
        for key, total in volume.items():
            best = found[key].best_volume
            if best is None or total > best:
                found[key] = found[key].model_copy(update={"best_volume": total})
    return found


def new_records(
    before: Mapping[str, Record], after: Mapping[str, Record]
) -> list[tuple[str, RecordKind]]:
    """Records beaten. An exercise logged for the first time has nothing to beat yet."""
    beaten: list[tuple[str, RecordKind]] = []
    for key, new in after.items():
        old = before.get(key)
        if old is None:
            continue
        if old.heaviest_kg is not None and new.heaviest_kg is not None:
            if new.heaviest_kg > old.heaviest_kg:
                beaten.append((key, "heaviest"))
        if new.most_reps > old.most_reps:
            beaten.append((key, "reps"))
        if old.best_volume is not None and new.best_volume is not None:
            if new.best_volume > old.best_volume:
                beaten.append((key, "volume"))
    return beaten


def sets_per_muscle(workouts: Sequence[Workout]) -> MuscleWeek:
    """Done sets: 1 for each primary muscle, 0.5 for each secondary one."""
    counts: dict[str, float] = {}
    left_out = 0
    for workout in workouts:
        for exercise in workout.exercises:
            done = len(_done(exercise))
            if not done:
                continue
            if exercise.exercise is None:
                left_out += done
                continue
            for muscle in exercise.exercise.primary_muscles:
                counts[muscle] = counts.get(muscle, 0) + done
            for muscle in exercise.exercise.secondary_muscles:
                counts[muscle] = counts.get(muscle, 0) + done * SECONDARY_WEIGHT
    return MuscleWeek(sets=counts, left_out=left_out)


def session_type(workout: Workout) -> SessionType:
    """What one workout trained, from its done sets of catalog exercises. Core sets don't count."""
    upper = lower = full = 0
    force = {"push": 0, "pull": 0}
    for exercise in workout.exercises:
        if exercise.exercise is None:
            continue
        done = len(_done(exercise))
        region = exercise.exercise.region
        if region == "upper":
            upper += done
            if exercise.exercise.force in force:
                force[exercise.exercise.force] += done
        elif region == "lower":
            lower += done
        elif region == "full":
            full += done
    total = upper + lower + full
    if total == 0:
        return "none"
    if lower >= MOSTLY * total:
        return "legs"
    if upper >= MOSTLY * total:
        if force["push"] >= MOSTLY * upper:
            return "push"
        if force["pull"] >= MOSTLY * upper:
            return "pull"
        return "upper"
    if upper + full > 0 and lower + full > 0:
        return "full"
    return "none"


def detect_split(workouts: Sequence[Workout]) -> Split:
    """The split these workouts follow. The route passes the last 4 weeks."""
    types = [kind for kind in map(session_type, workouts) if kind != "none"]
    if len(types) < MIN_SESSIONS:
        return "not_enough"

    def share(*kinds: SessionType) -> float:
        return sum(kind in kinds for kind in types) / len(types)

    present = set(types)
    if share("push", "pull", "legs") >= MOSTLY and {"push", "pull", "legs"} <= present:
        return "push_pull_legs"
    if share("upper", "legs") >= MOSTLY and {"upper", "legs"} <= present:
        return "upper_lower"
    if share("full") >= MOSTLY:
        return "full_body"
    return "mixed"
