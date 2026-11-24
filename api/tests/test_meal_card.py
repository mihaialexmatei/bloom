from bloom.food_catalog import load_catalog
from bloom.meal_card import (
    MealCard,
    ParsedFood,
    ParsedMeal,
    build_card,
    closest,
    nutrition,
    resolve_amount,
)

CATALOG = {item.id: item for item in load_catalog()}
PASTA = CATALOG["pasta"]


def test_said_grams_win() -> None:
    food = ParsedFood(words="pasta", catalog_id="pasta", grams=100, size="big")
    assert resolve_amount(food, PASTA) == (100, "said")


def test_size_word_scales_the_portion() -> None:
    big = ParsedFood(words="pasta", catalog_id="pasta", size="big")
    two = ParsedFood(words="pasta", catalog_id="pasta", count=2)
    assert resolve_amount(big, PASTA) == (120, "said")
    assert resolve_amount(two, PASTA) == (160, "said")


def test_missing_amount_uses_the_normal_portion() -> None:
    assert resolve_amount(ParsedFood(words="pasta", catalog_id="pasta"), PASTA) == (80, "assumed")


def test_nutrition_comes_from_the_catalog() -> None:
    assert nutrition(PASTA, 80) == (285, 9.8)


def test_closest_finds_dutch_names() -> None:
    catalog = list(CATALOG.values())
    assert closest("prei", catalog)[0].id == "leek"
    assert len(closest("zzzz", catalog)) == 3


def test_unknown_id_from_model_becomes_unknown() -> None:
    meal = ParsedMeal(foods=[ParsedFood(words="unicorn steak", catalog_id="unicorn_steak")])
    [item] = build_card(meal, CATALOG, "en").items
    assert item.catalog_id is None
    assert item.kcal is None
    assert item.grams is None
    assert item.name == "unicorn steak"
    assert len(item.suggestions) == 3
    first = item.suggestions[0]
    assert first.portion_g == CATALOG[first.catalog_id].portion_g
    assert first.name == CATALOG[first.catalog_id].name_en


def test_card_example() -> None:
    meal = ParsedMeal(
        foods=[
            ParsedFood(words="pasta", catalog_id="pasta"),
            ParsedFood(words="chicken", catalog_id="chicken_breast"),
            ParsedFood(words="yogurt", catalog_id="yoghurt"),
        ]
    )
    card = build_card(meal, CATALOG, "en")
    assert card.title == "Pasta, chicken, yogurt"
    assert card.line_rule == "protein"
    assert [item.amount_source for item in card.items] == ["assumed"] * 3
    assert card.items[0].portion_g == 80


def test_a_dish_split_into_ingredients_is_named_once() -> None:
    words = "spaghetti bolognese"
    meal = ParsedMeal(
        foods=[
            ParsedFood(words=words, catalog_id="pasta"),
            ParsedFood(words=words, catalog_id="minced_beef"),
            ParsedFood(words="a coke", catalog_id="soft_drink"),
        ]
    )
    card = build_card(meal, CATALOG, "en")
    assert card.title == "Spaghetti bolognese, a coke"
    assert len(card.items) == 3


def test_no_line_for_a_light_meal() -> None:
    meal = ParsedMeal(foods=[ParsedFood(words="rice cakes", catalog_id="rice_cakes")])
    assert build_card(meal, CATALOG, "en").line is None


def test_empty_meal() -> None:
    card = build_card(ParsedMeal(foods=[]), CATALOG, "nl")
    assert card == MealCard(title="", line=None, line_rule=None, items=[])


def test_said_amount_is_capped_at_what_can_be_saved() -> None:
    # POST /meals refuses more than 5000 g, so a card must never offer more.
    grams = ParsedFood(words="pasta", catalog_id="pasta", grams=6000)
    many = ParsedFood(words="pasta", catalog_id="pasta", count=100)
    assert resolve_amount(grams, PASTA) == (5000, "said")
    assert resolve_amount(many, PASTA) == (5000, "said")


def test_card_keeps_at_most_30_foods() -> None:
    # POST /meals takes at most 30 items, so the card stops there.
    foods = [ParsedFood(words=f"pasta {i}", catalog_id="pasta") for i in range(40)]
    assert len(build_card(ParsedMeal(foods=foods), CATALOG, "en").items) == 30


def test_food_without_words_is_left_out() -> None:
    # An unknown food is saved by name, and a blank name would be refused.
    foods = [ParsedFood(words="  "), ParsedFood(words="pasta", catalog_id="pasta")]
    card = build_card(ParsedMeal(foods=foods), CATALOG, "en")
    assert [item.catalog_id for item in card.items] == ["pasta"]


def test_suggestions_come_from_the_mapping() -> None:
    meal = ParsedMeal(foods=[ParsedFood(words="pesto")])
    mapping = {"pesto": [CATALOG["olive_oil"]]}
    [item] = build_card(meal, CATALOG, "en", suggestions=mapping).items
    assert [s.catalog_id for s in item.suggestions] == ["olive_oil"]


def test_estimated_grams() -> None:
    with_grams = ParsedMeal(foods=[ParsedFood(words="rice", catalog_id="white_rice", grams=150)])
    [item] = build_card(with_grams, CATALOG, "en", grams_source="estimated").items
    assert item.amount_source == "estimated"
    without = ParsedMeal(foods=[ParsedFood(words="rice", catalog_id="white_rice")])
    [item] = build_card(without, CATALOG, "en", grams_source="estimated").items
    assert item.amount_source == "assumed"
