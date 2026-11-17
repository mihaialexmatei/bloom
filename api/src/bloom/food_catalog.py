import csv
from pathlib import Path
from typing import Annotated, Literal, Self

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, ValidationError, model_validator

from bloom.errors import CatalogError

CATALOG = Path(__file__).parent / "data" / "food_catalog.csv"

FoodGroup = Literal[
    "vegetables",
    "fruit",
    "grains_potatoes",
    "legumes",
    "nuts_seeds",
    "milk_alternatives",
    "cheese",
    "eggs",
    "meat",
    "fish",
    "fats_oils",
    "rest_group",
]
TriangleZone = Literal["dark_green", "light_green", "orange", "grey", "red"]
StoreType = Literal["discounter", "supermarket", "market", "organic_shop"]
DietTag = Literal["vegetarian", "vegan"]
# The 14 allergens EU law requires on labels.
Allergen = Literal[
    "gluten",
    "crustaceans",
    "eggs",
    "fish",
    "peanuts",
    "soy",
    "milk",
    "nuts",
    "celery",
    "mustard",
    "sesame",
    "sulphites",
    "lupin",
    "molluscs",
]
ANIMAL_ALLERGENS = {"milk", "eggs", "fish", "crustaceans", "molluscs"}


def _split(value: object) -> object:
    # Lists are stored in one cell, separated by semicolons: "discounter;supermarket".
    return [part for part in value.split(";") if part] if isinstance(value, str) else value


def _unique[T](values: list[T]) -> list[T]:
    if len(set(values)) != len(values):
        raise ValueError("values repeat")
    return values


type CellList[T] = Annotated[list[T], BeforeValidator(_split)]
Grams = Annotated[float, Field(ge=0, le=100)]
Milligrams = Annotated[float, Field(ge=0)]


class FoodItem(BaseModel):
    """One row of the food catalog: nutrients per 100 g of the food as bought."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    id: str = Field(pattern=r"^[a-z0-9]+(_[a-z0-9]+)*$")
    name_en: str = Field(min_length=1)
    name_nl: str = Field(min_length=1)
    food_group: FoodGroup
    triangle_zone: TriangleZone
    nova_group: int = Field(ge=1, le=4)
    season_months: Annotated[CellList[Annotated[int, Field(ge=1, le=12)]], Field(min_length=1)]
    store_types: Annotated[CellList[StoreType], Field(min_length=1)]
    price_tier: int = Field(ge=1, le=3)
    kcal_100g: float = Field(ge=0, le=900)
    protein_g_100g: Grams
    carbs_g_100g: Grams
    fat_g_100g: Grams
    fibre_g_100g: Grams
    iron_mg_100g: Milligrams
    calcium_mg_100g: Milligrams
    vitamin_c_mg_100g: Milligrams
    portion_g: int = Field(gt=0)
    diet_tags: CellList[DietTag]
    allergens: CellList[Allergen]
    storage: Literal["fresh", "frozen", "pantry"]
    nutrient_source: str = Field(pattern=r"^NEVO 2025 code \d+$")

    @model_validator(mode="after")
    def check_consistency(self) -> Self:
        for name in ("season_months", "store_types", "diet_tags", "allergens"):
            _unique(getattr(self, name))
        if "vegan" in self.diet_tags:
            if "vegetarian" not in self.diet_tags:
                raise ValueError("vegan food must also be tagged vegetarian")
            if ANIMAL_ALLERGENS & set(self.allergens):
                raise ValueError("vegan food can't contain milk, eggs, fish or shellfish")
        macros = self.protein_g_100g + self.carbs_g_100g + self.fat_g_100g + self.fibre_g_100g
        if macros > 100.5:
            raise ValueError(f"protein, carbs, fat and fibre add up to {macros:g} g per 100 g")
        return self


def load_catalog(path: Path = CATALOG) -> list[FoodItem]:
    """Read and validate the catalog. Raises CatalogError listing every problem."""
    items: list[FoodItem] = []
    problems: list[str] = []
    with path.open(encoding="utf-8", newline="") as f:
        for line, row in enumerate(csv.DictReader(f), start=2):
            try:
                items.append(FoodItem.model_validate(row))
            except ValidationError as e:
                for error in e.errors():
                    field = ".".join(str(part) for part in error["loc"]) or "row"
                    problems.append(f"line {line} ({row.get('id')}): {field}: {error['msg']}")
    for label, values in (
        ("id", [item.id for item in items]),
        ("NEVO code", [item.nutrient_source for item in items]),
    ):
        repeated = sorted({value for value in values if values.count(value) > 1})
        problems += [f"duplicate {label}: {value}" for value in repeated]
    if problems:
        raise CatalogError("\n".join(problems))
    return items
