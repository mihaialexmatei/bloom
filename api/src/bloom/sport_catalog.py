"""The sport list: each sport with a 2024 Adult Compendium code and MET value per intensity."""

import csv
from pathlib import Path
from typing import Annotated, Literal, Self

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, ValidationError, model_validator

from bloom.errors import CatalogError

SPORT_CATALOG = Path(__file__).parent / "data" / "sport_catalog.csv"

Intensity = Literal["light", "moderate", "vigorous"]
INTENSITIES: tuple[Intensity, ...] = ("light", "moderate", "vigorous")

# A Compendium activity code: five digits, the first two give the category (15 = sports).
Code = Annotated[str, Field(pattern=r"^\d{5}$")]
# The highest MET in the 2024 Compendium is about 23 (running at 14 mph).
Met = Annotated[float, Field(ge=1, le=25)]


def _split(value: object) -> object:
    return (
        [part.strip() for part in value.split(";") if part.strip()]
        if isinstance(value, str)
        else value
    )


class Sport(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    id: str = Field(pattern=r"^[a-z0-9]+(_[a-z0-9]+)*$")
    name_en: str = Field(min_length=1)
    name_nl: str = Field(min_length=1)
    aliases: Annotated[list[str], BeforeValidator(_split)]
    light_code: Code
    light_met: Met
    moderate_code: Code
    moderate_met: Met
    vigorous_code: Code
    vigorous_met: Met
    note: str = ""

    @model_validator(mode="after")
    def check_order(self) -> Self:
        if not self.light_met <= self.moderate_met <= self.vigorous_met:
            raise ValueError("MET must not drop from light to moderate to vigorous")
        if len({alias.lower() for alias in self.aliases}) != len(self.aliases):
            raise ValueError("aliases repeat")
        return self

    def compendium(self, intensity: Intensity) -> tuple[str, float]:
        """The Compendium code and MET value used for this sport at this intensity."""
        code: str = getattr(self, f"{intensity}_code")
        met: float = getattr(self, f"{intensity}_met")
        return code, met

    def names(self) -> list[str]:
        """Every name this sport answers to, lower case: id, English, Dutch and aliases."""
        return [
            name.lower()
            for name in (self.id.replace("_", " "), self.name_en, self.name_nl, *self.aliases)
        ]


def load_sports(path: Path = SPORT_CATALOG) -> list[Sport]:
    """Read and validate the sport list. Raises CatalogError listing every problem."""
    sports: list[Sport] = []
    problems: list[str] = []
    with path.open(encoding="utf-8", newline="") as f:
        for line, row in enumerate(csv.DictReader(f), start=2):
            try:
                sports.append(Sport.model_validate(row))
            except ValidationError as e:
                for error in e.errors():
                    field = ".".join(str(part) for part in error["loc"]) or "row"
                    problems.append(f"line {line} ({row.get('id')}): {field}: {error['msg']}")
    ids = [sport.id for sport in sports]
    problems += [f"duplicate id: {id_}" for id_ in sorted({i for i in ids if ids.count(i) > 1})]
    owners: dict[str, str] = {}
    for sport in sports:
        for name in sport.names():
            if owners.setdefault(name, sport.id) != sport.id:
                problems.append(f"name {name!r} belongs to both {owners[name]} and {sport.id}")
    if problems:
        raise CatalogError("\n".join(problems))
    return sports
