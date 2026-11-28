"""Read the foods on a meal photo. The model never gives nutrition, and the photo is never kept."""

import time
from typing import Protocol

from openai import AsyncOpenAI
from pydantic import BaseModel

from bloom.coach import Usage, call_vision_model
from bloom.meal_card import MAX_GRAMS, MAX_ITEMS
from bloom.settings import Settings

PHOTO_PROMPT = """You look at a photo of a meal and list each food you can see.
For each food give:
- name: a short, plain English name ("white rice", "grilled chicken", "broccoli").
- grams: your best estimate of the weight on the plate, or null if you cannot tell.
A mixed dish becomes one entry per main ingredient: spaghetti bolognese is pasta, minced beef and
tomato sauce. Count drinks and sauces you can see.
Never give calories, protein or any other nutrition.
If there is no food in the photo, return an empty list."""


class PhotoFood(BaseModel):
    # Plain fields only: strict structured outputs reject range limits. cleaned() checks them.
    name: str
    grams: float | None


class PhotoFoods(BaseModel):
    foods: list[PhotoFood]


class PhotoResult(BaseModel):
    foods: list[PhotoFood]
    # None when no model ran (the fake parser).
    usage: Usage | None
    duration_ms: int


class PhotoParser(Protocol):
    async def parse(self, image: bytes, media_type: str) -> PhotoResult:
        """Raises ModelError when the model can't be reached or answers badly."""
        ...


def cleaned(foods: list[PhotoFood]) -> list[PhotoFood]:
    """Tidy what the model saw: no blank names, one entry per name, amounts that can be real."""
    merged: dict[str, float | None] = {}
    for food in foods:
        name = food.name.strip()
        if not name:
            continue
        grams = food.grams if food.grams is not None and food.grams > 0 else None
        if name not in merged:
            merged[name] = grams
        elif grams is not None:
            merged[name] = (merged[name] or 0) + grams
    result = [
        PhotoFood(name=name, grams=None if grams is None else min(grams, MAX_GRAMS))
        for name, grams in merged.items()
    ]
    return result[:MAX_ITEMS]


class LlmPhotoParser:
    """Reads the photo with the vision model: Ollama locally, Azure OpenAI when deployed."""

    def __init__(self, llm: AsyncOpenAI, settings: Settings) -> None:
        self._llm = llm
        self._settings = settings

    async def parse(self, image: bytes, media_type: str) -> PhotoResult:
        started = time.perf_counter()
        seen, usage = await call_vision_model(
            self._llm, self._settings, "photo_parse", PHOTO_PROMPT, image, media_type, PhotoFoods
        )
        return PhotoResult(
            foods=cleaned(seen.foods),
            usage=usage,
            duration_ms=round((time.perf_counter() - started) * 1000),
        )


class FakePhotoParser:
    """A free stand-in for tests and local work: always the same plate."""

    async def parse(self, image: bytes, media_type: str) -> PhotoResult:
        foods = [
            PhotoFood(name="white rice", grams=150),
            PhotoFood(name="grilled chicken", grams=120),
            PhotoFood(name="broccoli", grams=80),
        ]
        return PhotoResult(foods=foods, usage=None, duration_ms=0)
