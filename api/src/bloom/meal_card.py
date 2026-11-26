"""Turn a parsed meal into the card the user confirms. Every number comes from the catalog."""

from collections.abc import Mapping, Sequence
from difflib import SequenceMatcher
from typing import Literal

from pydantic import BaseModel, Field

from bloom.food_catalog import FoodItem

Lang = Literal["en", "nl"]
SizeWord = Literal["small", "normal", "big"]
AmountSource = Literal["said", "assumed", "edited", "estimated"]

SIZE_FACTORS: dict[SizeWord, float] = {"small": 0.5, "normal": 1.0, "big": 1.5}
PROTEIN_LINE_G = 25
# What POST /meals accepts: a card never offers more, or Save could never succeed.
MAX_GRAMS = 5000
MAX_ITEMS = 30

# Rule id → copy per language. Kind lines only, never about eating less.
LINES: dict[str, dict[Lang, str]] = {
    "protein": {"en": "Good protein in there", "nl": "Lekker veel eiwit"},
    "plants": {"en": "Nice, some veg or fruit in there", "nl": "Fijn, er zit groente of fruit bij"},
}


class ParsedFood(BaseModel):
    """One food as the parser read it. The parser gives no nutrition, only words and amounts."""

    words: str
    catalog_id: str | None = None
    grams: float | None = Field(default=None, gt=0)
    size: SizeWord | None = None
    count: int | None = Field(default=None, ge=1)


class ParsedMeal(BaseModel):
    foods: list[ParsedFood]


class Suggestion(BaseModel):
    catalog_id: str
    name: str
    portion_g: int


class CardItem(BaseModel):
    catalog_id: str | None
    name: str
    grams: float | None
    amount_source: AmountSource
    kcal: float | None
    protein_g: float | None
    # The normal portion lets a screen offer small, normal and big.
    portion_g: int | None = None
    suggestions: list[Suggestion] = []
    # A scanned product: its barcode, and where its numbers come from.
    barcode: str | None = None
    source: str | None = None


class MealCard(BaseModel):
    title: str
    line: str | None
    line_rule: str | None
    items: list[CardItem]


def resolve_amount(
    food: ParsedFood, item: FoodItem, grams_source: AmountSource = "said"
) -> tuple[float, AmountSource]:
    if food.grams is not None:
        return min(food.grams, MAX_GRAMS), grams_source
    if food.size is not None or food.count is not None:
        factor = SIZE_FACTORS[food.size or "normal"]
        return min(item.portion_g * factor * (food.count or 1), MAX_GRAMS), "said"
    return float(item.portion_g), "assumed"


def nutrition(item: FoodItem, grams: float) -> tuple[float, float]:
    """kcal and protein for an amount of a catalog food."""
    return round(item.kcal_100g * grams / 100), round(item.protein_g_100g * grams / 100, 1)


def spelling_score(words: str, item: FoodItem) -> float:
    """How much the words look like the food's id, English or Dutch name (0 to 1)."""
    target = words.strip().lower()
    names = (item.id.replace("_", " "), item.name_en, item.name_nl)
    return max(SequenceMatcher(None, target, name.lower()).ratio() for name in names)


def closest(words: str, catalog: Sequence[FoodItem], n: int = 3) -> list[FoodItem]:
    """The n catalog foods whose English, Dutch or id name looks most like the words."""
    return sorted(catalog, key=lambda item: spelling_score(words, item), reverse=True)[:n]


def gentle_line(foods: Sequence[tuple[FoodItem, float]], lang: Lang) -> tuple[str, str] | None:
    """The first rule that fits gives the card's one kind line; none fits, no line."""
    protein = sum(nutrition(item, grams)[1] for item, grams in foods)
    if protein >= PROTEIN_LINE_G:
        return "protein", LINES["protein"][lang]
    if any(item.food_group in ("vegetables", "fruit") for item, _ in foods):
        return "plants", LINES["plants"][lang]
    return None


def build_card(
    parsed: ParsedMeal,
    catalog: Mapping[str, FoodItem],
    lang: Lang,
    suggestions: Mapping[str, Sequence[FoodItem]] | None = None,
    grams_source: AmountSource = "said",
) -> MealCard:
    items: list[CardItem] = []
    known: list[tuple[FoodItem, float]] = []
    # A blank unknown food could not be saved by name; the card keeps what can be saved.
    foods = [food for food in parsed.foods if food.words.strip() or food.catalog_id in catalog]
    for food in foods[:MAX_ITEMS]:
        item = catalog.get(food.catalog_id) if food.catalog_id else None
        if item is None:
            offered = (suggestions or {}).get(food.words) or closest(
                food.words, list(catalog.values())
            )
            options = [
                Suggestion(
                    catalog_id=match.id,
                    name=match.name_nl if lang == "nl" else match.name_en,
                    portion_g=match.portion_g,
                )
                for match in offered
            ]
            items.append(
                CardItem(
                    catalog_id=None,
                    name=food.words,
                    grams=None,
                    amount_source="assumed",
                    kcal=None,
                    protein_g=None,
                    suggestions=options,
                )
            )
            continue
        grams, source = resolve_amount(food, item, grams_source)
        kcal, protein = nutrition(item, grams)
        known.append((item, grams))
        name = item.name_nl if lang == "nl" else item.name_en
        items.append(
            CardItem(
                catalog_id=item.id,
                name=name,
                grams=grams,
                amount_source=source,
                kcal=kcal,
                protein_g=protein,
                portion_g=item.portion_g,
            )
        )
    # A dish split into ingredients repeats its words, but the title names it once.
    title = ", ".join(dict.fromkeys(food.words for food in parsed.foods))
    line = gentle_line(known, lang)
    return MealCard(
        title=title[:1].upper() + title[1:],
        line=line[1] if line else None,
        line_rule=line[0] if line else None,
        items=items,
    )
