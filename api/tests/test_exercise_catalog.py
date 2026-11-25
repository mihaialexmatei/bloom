from pathlib import Path

import pytest

from bloom.errors import CatalogError
from bloom.exercise_catalog import (
    CATEGORIES,
    EXERCISE_COUNT,
    MUSCLES,
    load_exercises,
    region_for,
)

HEADER = (
    "id,name,category,force,mechanic,equipment,level,primary_muscles,secondary_muscles,region\n"
)


def test_catalog_loads_with_the_pinned_count() -> None:
    exercises = load_exercises()
    assert len(exercises) == EXERCISE_COUNT
    assert 800 <= EXERCISE_COUNT <= 950


def test_every_row_uses_known_muscles_and_categories() -> None:
    for exercise in load_exercises():
        assert exercise.category in CATEGORIES
        assert exercise.primary_muscles
        assert set(exercise.primary_muscles) <= set(MUSCLES)
        assert set(exercise.secondary_muscles) <= set(MUSCLES)
        assert exercise.region == region_for(exercise.primary_muscles)


@pytest.mark.parametrize(
    ("primary", "region"),
    [
        (["chest", "triceps"], "upper"),
        (["quadriceps"], "lower"),
        (["abdominals"], "core"),
        (["quadriceps", "shoulders"], "full"),
        (["abdominals", "glutes"], "lower"),
        (["lower back", "lats"], "upper"),
    ],
)
def test_region_for(primary: list[str], region: str) -> None:
    assert region_for(primary) == region


def test_bodyweight_is_not_weighted(tmp_path: Path) -> None:
    path = tmp_path / "catalog.csv"
    path.write_text(
        HEADER
        + "push_up,Push-Up,strength,push,compound,body only,beginner,chest,triceps,upper\n"
        + "bench,Bench,strength,push,compound,barbell,beginner,chest,,upper\n"
        + "stretch,Stretch,stretching,,,,beginner,hamstrings,,lower\n",
        encoding="utf-8",
    )
    weighted = {exercise.id: exercise.weighted for exercise in load_exercises(path)}
    assert weighted == {"push_up": False, "bench": True, "stretch": False}


def test_bad_rows_are_all_reported(tmp_path: Path) -> None:
    path = tmp_path / "catalog.csv"
    path.write_text(
        HEADER
        + "bench,Bench,strength,push,compound,barbell,beginner,pecs,,upper\n"
        + "squat,Squat,strength,push,compound,barbell,beginner,quadriceps,,lower\n"
        + "squat,Squat again,strength,push,compound,barbell,beginner,quadriceps,,lower\n",
        encoding="utf-8",
    )
    with pytest.raises(CatalogError) as error:
        load_exercises(path)
    assert "pecs" in str(error.value)
    assert "duplicate id: squat" in str(error.value)


def test_a_wrong_region_is_reported(tmp_path: Path) -> None:
    path = tmp_path / "catalog.csv"
    path.write_text(
        HEADER + "squat,Squat,strength,push,compound,barbell,beginner,quadriceps,,upper\n",
        encoding="utf-8",
    )
    with pytest.raises(CatalogError, match="region"):
        load_exercises(path)
