"""The exercise catalog: about 870 exercises from free-exercise-db, with muscles and a region."""

import csv
from collections.abc import Sequence
from pathlib import Path
from typing import Annotated, Literal, Self

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, ValidationError, model_validator

from bloom.errors import CatalogError

EXERCISE_CATALOG = Path(__file__).parent / "data" / "exercise_catalog.csv"
# The row count data/exercise_catalog/build_catalog.py wrote from the pinned commit.
EXERCISE_COUNT = 876

Region = Literal["upper", "lower", "core", "full"]
Force = Literal["push", "pull", "static"]

MUSCLES: tuple[str, ...] = (
    "abdominals",
    "abductors",
    "adductors",
    "biceps",
    "calves",
    "chest",
    "forearms",
    "glutes",
    "hamstrings",
    "lats",
    "lower back",
    "middle back",
    "neck",
    "quadriceps",
    "shoulders",
    "traps",
    "triceps",
)
CATEGORIES: tuple[str, ...] = (
    "strength",
    "stretching",
    "plyometrics",
    "strongman",
    "powerlifting",
    "cardio",
    "olympic weightlifting",
)
UPPER = frozenset(
    {"chest", "shoulders", "triceps", "biceps", "forearms", "lats", "middle back", "traps", "neck"}
)
LOWER = frozenset({"quadriceps", "hamstrings", "glutes", "calves", "adductors", "abductors"})
# Equipment that means the exercise is done without added weight.
NO_WEIGHT = frozenset({"body only"})


def region_for(primary: Sequence[str]) -> Region:
    """Upper or lower body from the primary muscles; both is full, only core muscles is core."""
    upper = any(muscle in UPPER for muscle in primary)
    lower = any(muscle in LOWER for muscle in primary)
    if upper and lower:
        return "full"
    if upper:
        return "upper"
    if lower:
        return "lower"
    return "core"


def _split(value: object) -> object:
    return (
        [part.strip() for part in value.split(";") if part.strip()]
        if isinstance(value, str)
        else value
    )


def _blank_to_none(value: object) -> object:
    return None if value == "" else value


Muscles = Annotated[list[str], BeforeValidator(_split)]


class Exercise(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    id: str = Field(pattern=r"^[a-z0-9]+(_[a-z0-9]+)*$")
    name: str = Field(min_length=1)
    category: str
    force: Annotated[Force | None, BeforeValidator(_blank_to_none)]
    mechanic: Annotated[str | None, BeforeValidator(_blank_to_none)]
    equipment: Annotated[str | None, BeforeValidator(_blank_to_none)]
    level: str = Field(min_length=1)
    primary_muscles: Muscles = Field(min_length=1)
    secondary_muscles: Muscles
    region: Region

    @model_validator(mode="after")
    def check(self) -> Self:
        if self.category not in CATEGORIES:
            raise ValueError(f"unknown category {self.category!r}")
        unknown = [
            muscle
            for muscle in (*self.primary_muscles, *self.secondary_muscles)
            if muscle not in MUSCLES
        ]
        if unknown:
            raise ValueError(f"unknown muscles {unknown}")
        if self.region != region_for(self.primary_muscles):
            raise ValueError(f"region {self.region} does not match the primary muscles")
        return self

    @property
    def weighted(self) -> bool:
        """False when the exercise uses no added weight (body only, or no equipment listed)."""
        return self.equipment is not None and self.equipment not in NO_WEIGHT


def load_exercises(path: Path = EXERCISE_CATALOG) -> list[Exercise]:
    """Read and validate the exercise catalog. Raises CatalogError listing every problem."""
    exercises: list[Exercise] = []
    problems: list[str] = []
    with path.open(encoding="utf-8", newline="") as f:
        for line, row in enumerate(csv.DictReader(f), start=2):
            try:
                exercises.append(Exercise.model_validate(row))
            except ValidationError as e:
                for error in e.errors():
                    field = ".".join(str(part) for part in error["loc"]) or "row"
                    problems.append(f"line {line} ({row.get('id')}): {field}: {error['msg']}")
    ids = [exercise.id for exercise in exercises]
    problems += [f"duplicate id: {id_}" for id_ in sorted({i for i in ids if ids.count(i) > 1})]
    if problems:
        raise CatalogError("\n".join(problems))
    return exercises
