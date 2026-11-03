import asyncio
from types import SimpleNamespace
from typing import Any, cast

import httpx2
import openai
import pytest
from azure.core.exceptions import AzureError

from bloom.errors import ParserError
from bloom.food_catalog import load_catalog
from bloom.meal_parser import (
    AzureMealParser,
    FakeMealParser,
    _ModelFood,
    _ModelMeal,
    build_messages,
)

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


def stub_parser(answer: Any) -> AzureMealParser:
    async def parse(**_: Any) -> Any:
        if isinstance(answer, Exception):
            raise answer
        return answer

    parser = AzureMealParser("https://example.invalid", "gpt-4.1-mini", "2024-10-21")
    parser._client = cast(
        Any, SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(parse=parse)))
    )
    return parser


def completion(parsed: _ModelMeal | None) -> SimpleNamespace:
    return SimpleNamespace(
        choices=[SimpleNamespace(message=SimpleNamespace(parsed=parsed))],
        usage=SimpleNamespace(prompt_tokens=1000, completion_tokens=100),
        model="gpt-4.1-mini",
    )


@pytest.mark.parametrize(
    "answer",
    [
        openai.APITimeoutError(request=httpx2.Request("POST", "https://example.invalid")),
        AzureError("no credential"),
        completion(None),
    ],
    ids=["timeout", "credential", "refusal"],
)
def test_azure_parser_failures_become_parser_errors(answer: Any) -> None:
    with pytest.raises(ParserError):
        asyncio.run(stub_parser(answer).parse("pasta", CATALOG))


def test_azure_parser_drops_impossible_amounts() -> None:
    food = _ModelFood(words="pasta", catalog_id="pasta", grams=0, size=None, count=0)
    result = asyncio.run(stub_parser(completion(_ModelMeal(foods=[food]))).parse("pasta", CATALOG))
    [parsed] = result.meal.foods
    assert (parsed.catalog_id, parsed.grams, parsed.count) == ("pasta", None, None)
    assert result.tokens_in == 1000
    assert result.cost_eur > 0
