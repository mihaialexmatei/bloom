from datetime import UTC, datetime, timedelta

import pytest

from bloom.exercise_catalog import Exercise, Force, Region
from bloom.gym_stats import (
    SPLIT_TEXT,
    LoggedExercise,
    Record,
    Workout,
    detect_split,
    new_records,
    records,
    session_type,
    sets_per_muscle,
)
from bloom.progression import SetLog

DAY = datetime(2026, 11, 2, 18, tzinfo=UTC)


def catalog(
    id_: str, region: Region, force: Force | None, primary: list[str], secondary: list[str]
) -> Exercise:
    return Exercise(
        id=id_,
        name=id_.replace("_", " ").title(),
        category="strength",
        force=force,
        mechanic=None,
        equipment="barbell",
        level="beginner",
        primary_muscles=primary,
        secondary_muscles=secondary,
        region=region,
    )


BENCH = catalog("bench", "upper", "push", ["chest"], ["triceps", "shoulders"])
OHP = catalog("ohp", "upper", "push", ["shoulders"], ["triceps"])
ROW = catalog("row", "upper", "pull", ["middle back"], ["biceps"])
CURL = catalog("curl", "upper", "pull", ["biceps"], [])
SQUAT = catalog("squat", "lower", "push", ["quadriceps"], ["glutes"])
LEG_CURL = catalog("leg_curl", "lower", "pull", ["hamstrings"], [])
PLANK = catalog("plank", "core", "static", ["abdominals"], [])
CLEAN = catalog("clean", "full", "pull", ["hamstrings", "shoulders"], [])


def logged(exercise: Exercise | None, *sets: SetLog, key: str | None = None) -> LoggedExercise:
    return LoggedExercise(
        key=key or (exercise.id if exercise else "own:thing"), exercise=exercise, sets=list(sets)
    )


def sets(n: int, reps: int = 8, kg: float | None = 40, done: bool = True) -> list[SetLog]:
    return [SetLog(reps=reps, kg=kg, done=done)] * n


def workout(*exercises: LoggedExercise, day: int = 0) -> Workout:
    return Workout(occurred_at=DAY + timedelta(days=day), exercises=list(exercises))


PUSH = workout(logged(BENCH, *sets(3)), logged(OHP, *sets(3)))
PULL = workout(logged(ROW, *sets(3)), logged(CURL, *sets(3)))
LEGS = workout(logged(SQUAT, *sets(3)), logged(LEG_CURL, *sets(3)))
UPPER = workout(logged(BENCH, *sets(3)), logged(ROW, *sets(3)))
FULL = workout(logged(BENCH, *sets(2)), logged(SQUAT, *sets(2)))


@pytest.mark.parametrize(
    ("session", "kind"),
    [
        (PUSH, "push"),
        (PULL, "pull"),
        (LEGS, "legs"),
        (UPPER, "upper"),
        (FULL, "full"),
        (workout(logged(CLEAN, *sets(3))), "full"),
        (workout(logged(BENCH, *sets(5)), logged(SQUAT, *sets(1))), "push"),
        (workout(logged(None, *sets(3))), "none"),
        (workout(logged(PLANK, *sets(3))), "none"),
        (workout(logged(BENCH, *sets(3, done=False))), "none"),
    ],
)
def test_session_type(session: Workout, kind: str) -> None:
    assert session_type(session) == kind


def test_core_sets_dont_tip_the_balance() -> None:
    assert session_type(workout(logged(SQUAT, *sets(3)), logged(PLANK, *sets(3)))) == "legs"


@pytest.mark.parametrize(
    ("sessions", "split"),
    [
        ([PUSH, PULL, LEGS, PUSH, PULL, LEGS], "push_pull_legs"),
        ([UPPER, LEGS, UPPER, LEGS], "upper_lower"),
        ([FULL, FULL, FULL], "full_body"),
        ([FULL, FULL, FULL, UPPER], "full_body"),
        ([PUSH, PULL, FULL, FULL], "mixed"),
        ([PUSH, PULL], "not_enough"),
        ([PUSH, PULL, workout(logged(None, *sets(3)))], "not_enough"),
        ([PUSH, PUSH, PUSH], "mixed"),
    ],
)
def test_detect_split(sessions: list[Workout], split: str) -> None:
    assert detect_split(sessions) == split


def test_split_text() -> None:
    assert SPLIT_TEXT["push_pull_legs"] == "Push/Pull/Legs"
    assert SPLIT_TEXT["not_enough"] == "Not enough workouts yet"


def test_records_take_done_sets_only() -> None:
    found = records(
        [
            workout(logged(BENCH, SetLog(reps=8, kg=40), SetLog(reps=5, kg=45))),
            workout(logged(BENCH, SetLog(reps=12, kg=30), SetLog(reps=1, kg=90, done=False))),
        ]
    )
    assert found["bench"] == Record(
        key="bench", heaviest_kg=45, heaviest_reps=5, most_reps=12, best_volume=545
    )


def test_records_for_bodyweight() -> None:
    found = records([workout(logged(None, *sets(3, reps=15, kg=None), key="own:push up"))])
    assert found["own:push up"] == Record(
        key="own:push up", heaviest_kg=None, heaviest_reps=None, most_reps=15, best_volume=None
    )


def test_catalog_and_own_keys_stay_apart() -> None:
    found = records(
        [workout(logged(BENCH, *sets(1, kg=40)), logged(None, *sets(1, kg=60), key="own:bench"))]
    )
    assert found["bench"].heaviest_kg == 40
    assert found["own:bench"].heaviest_kg == 60


def test_new_records_name_only_improvements() -> None:
    before = records([workout(logged(BENCH, *sets(3, reps=8, kg=40)))])
    after = records(
        [
            workout(logged(BENCH, *sets(3, reps=8, kg=40))),
            workout(logged(BENCH, *sets(1, reps=8, kg=42.5)), logged(SQUAT, *sets(1))),
        ]
    )
    assert new_records(before, after) == [("bench", "heaviest")]


def test_new_records_for_more_reps_and_volume() -> None:
    before = records([workout(logged(BENCH, *sets(3, reps=8, kg=40)))])
    after = records([workout(logged(BENCH, *sets(4, reps=9, kg=40)))])
    assert new_records(before, after) == [("bench", "reps"), ("bench", "volume")]


def test_sets_per_muscle_counts_half_for_secondary() -> None:
    week = sets_per_muscle(
        [
            workout(logged(BENCH, *sets(3)), logged(None, *sets(2), key="own:thing")),
            workout(logged(OHP, *sets(2), SetLog(reps=8, kg=40, done=False))),
        ]
    )
    assert week.sets == {"chest": 3, "triceps": 2.5, "shoulders": 3.5}
    assert week.left_out == 2


def test_a_workout_with_nothing_ticked_counts_zero() -> None:
    week = sets_per_muscle([workout(logged(BENCH, *sets(3, done=False)))])
    assert (week.sets, week.left_out) == ({}, 0)
