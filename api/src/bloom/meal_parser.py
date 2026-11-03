"""Read a meal sentence into foods and amounts. The model never gives nutrition."""

import re
import time
from collections.abc import Sequence
from typing import Protocol

import openai
from azure.core.exceptions import AzureError
from azure.identity.aio import DefaultAzureCredential, get_bearer_token_provider
from openai.types.chat import ChatCompletionMessageParam
from pydantic import BaseModel, ValidationError

from bloom.errors import ParserError
from bloom.food_catalog import FoodItem
from bloom.meal_card import ParsedFood, ParsedMeal, SizeWord

# GPT-4.1 mini, Data Zone standard (EU), per million tokens. Listed in USD by azurespeed.com on
# 3 Nov 2026 ($0.44 in, $1.76 out); the EUR price is close but unverified. Check the Azure pricing
# calculator in euros before relying on these for a cost estimate.
PRICE_EUR_PER_MILLION_IN = 0.44
PRICE_EUR_PER_MILLION_OUT = 1.76

PROMPT = """You read what a student says they ate and list each food they mention.
For each food:
- words: the student's own words for that food, copied exactly.
- catalog_id: the id of the best matching food from the catalog below, or null if none fits.
- grams, size (small, normal or big) and count: only if the student said an amount. Otherwise null.
Never give nutrition: no calories, protein or other numbers beyond the amounts the student said.
Ignore anything that is not a food. If no food is mentioned, return an empty list.

Catalog (id: English name / Dutch name):
{catalog}"""


class ParseResult(BaseModel):
    meal: ParsedMeal
    model: str
    tokens_in: int
    tokens_out: int
    cost_eur: float
    duration_ms: int


class MealParser(Protocol):
    async def parse(self, text: str, catalog: Sequence[FoodItem]) -> ParseResult:
        """Raises ParserError when the model can't be reached or answers badly."""
        ...


def build_messages(text: str, catalog: Sequence[FoodItem]) -> list[ChatCompletionMessageParam]:
    lines = "\n".join(f"{item.id}: {item.name_en} / {item.name_nl}" for item in catalog)
    return [
        {"role": "system", "content": PROMPT.format(catalog=lines)},
        {"role": "user", "content": text},
    ]


class _ModelFood(BaseModel):
    # Plain fields only: strict structured outputs reject range limits. ParsedMeal checks them.
    words: str
    catalog_id: str | None
    grams: float | None
    size: SizeWord | None
    count: int | None


class _ModelMeal(BaseModel):
    foods: list[_ModelFood]


def _checked(food: _ModelFood) -> ParsedFood:
    """An impossible amount (0 g, 0 pieces) is dropped, so the normal portion is used instead."""
    return ParsedFood(
        words=food.words,
        catalog_id=food.catalog_id,
        grams=food.grams if food.grams and food.grams > 0 else None,
        size=food.size,
        count=food.count if food.count and food.count >= 1 else None,
    )


class AzureMealParser:
    def __init__(self, endpoint: str, deployment: str, api_version: str) -> None:
        token_provider = get_bearer_token_provider(
            DefaultAzureCredential(), "https://cognitiveservices.azure.com/.default"
        )
        self._client = openai.AsyncAzureOpenAI(
            azure_endpoint=endpoint,
            azure_ad_token_provider=token_provider,
            api_version=api_version,
        )
        self._deployment = deployment

    async def parse(self, text: str, catalog: Sequence[FoodItem]) -> ParseResult:
        start = time.perf_counter()
        try:
            completion = await self._client.chat.completions.parse(
                model=self._deployment,
                messages=build_messages(text, catalog),
                response_format=_ModelMeal,
                temperature=0,
                timeout=15,
            )
            parsed = completion.choices[0].message.parsed
            if parsed is None:
                raise ParserError("the model refused or gave no answer")
            meal = ParsedMeal(foods=[_checked(food) for food in parsed.foods])
        except (openai.OpenAIError, AzureError, ValidationError, TimeoutError) as e:
            raise ParserError(str(e)) from e
        usage = completion.usage
        tokens_in = usage.prompt_tokens if usage else 0
        tokens_out = usage.completion_tokens if usage else 0
        return ParseResult(
            meal=meal,
            model=completion.model,
            tokens_in=tokens_in,
            tokens_out=tokens_out,
            cost_eur=(tokens_in * PRICE_EUR_PER_MILLION_IN + tokens_out * PRICE_EUR_PER_MILLION_OUT)
            / 1_000_000,
            duration_ms=round((time.perf_counter() - start) * 1000),
        )


SEPARATORS = re.compile(r",|\b(?:and|en|met|with)\b", re.IGNORECASE)
ARTICLES = re.compile(r"^(?:a|an|een)\s+", re.IGNORECASE)


class FakeMealParser:
    """A free stand-in for tests and local work: splits on 'and', 'with' and commas."""

    async def parse(self, text: str, catalog: Sequence[FoodItem]) -> ParseResult:
        foods: list[ParsedFood] = []
        for part in SEPARATORS.split(text):
            words = ARTICLES.sub("", part.strip())
            if words:
                foods.append(ParsedFood(words=words, catalog_id=_match(words.lower(), catalog)))
        return ParseResult(
            meal=ParsedMeal(foods=foods),
            model="fake",
            tokens_in=0,
            tokens_out=0,
            cost_eur=0,
            duration_ms=0,
        )


def _match(words: str, catalog: Sequence[FoodItem]) -> str | None:
    for item in catalog:
        if item.id == words:
            return item.id
    for item in catalog:
        if any(words in name.lower() for name in (item.id, item.name_en, item.name_nl)):
            return item.id
    return None
