import asyncio

from bloom.food_catalog import load_catalog
from bloom.meal_parser import FakeMealParser, build_messages

CATALOG = load_catalog()


def test_fake_parser_splits_and_matches() -> None:
    result = asyncio.run(FakeMealParser().parse("pasta with chicken and a yoghurt", CATALOG))
    foods = result.meal.foods
    assert [food.catalog_id for food in foods] == ["pasta", "chicken_breast", "yoghurt"]
    assert [food.words for food in foods] == ["pasta", "chicken", "yoghurt"]


def test_fake_parser_leaves_unknown_food_unmatched() -> None:
    result = asyncio.run(FakeMealParser().parse("kapsalon", CATALOG))
    [food] = result.meal.foods
    assert food.catalog_id is None


def test_prompt_lists_every_catalog_id() -> None:
    system = build_messages("pasta", CATALOG)[0].get("content")
    assert isinstance(system, str)
    assert all(item.id in system for item in CATALOG)
    assert "never give nutrition" in system.lower()
