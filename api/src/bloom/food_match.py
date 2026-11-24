"""Rank catalog foods for a name: by meaning (embeddings) or, as a fallback, by spelling."""

import asyncio
import logging
import math
from collections.abc import Awaitable, Callable, Sequence
from typing import Literal, NamedTuple, Protocol

from openai import OpenAIError

from bloom.errors import BloomError, ModelError
from bloom.food_catalog import FoodItem
from bloom.meal_card import spelling_score

log = logging.getLogger(__name__)

SPELLING_THRESHOLD = 0.8
# Starting values, retuned against real photos and meals.
MATCH_THRESHOLDS: dict[str, float] = {"qwen3-embedding:0.6b": 0.6, "text-embedding-3-small": 0.5}
DEFAULT_THRESHOLD = 0.6
# qwen3-embedding expects queries (not documents) to carry a task instruction.
QWEN3_QUERY = (
    "Instruct: Given a food name, find the same or the most similar food in a food list\n"
    "Query: {name}"
)

Embed = Callable[[list[str]], Awaitable[list[list[float]]]]


class Match(NamedTuple):
    catalog_id: str
    score: float


class FoodMatcher(Protocol):
    kind: Literal["meaning", "spelling"]
    threshold: float

    async def rank(self, names: Sequence[str], n: int = 3) -> list[list[Match]]:
        """One list per name, best first. Raises ModelError when the embedder fails."""
        ...


class SpellingMatcher:
    kind: Literal["meaning", "spelling"] = "spelling"
    threshold = SPELLING_THRESHOLD

    def __init__(self, catalog: Sequence[FoodItem]) -> None:
        self.catalog = list(catalog)

    async def rank(self, names: Sequence[str], n: int = 3) -> list[list[Match]]:
        ranks: list[list[Match]] = []
        for name in names:
            scored = [Match(item.id, spelling_score(name, item)) for item in self.catalog]
            ranks.append(sorted(scored, key=lambda m: m.score, reverse=True)[:n])
        return ranks


def cosine(a: Sequence[float], b: Sequence[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b, strict=True))
    norm = math.sqrt(sum(x * x for x in a)) * math.sqrt(sum(y * y for y in b))
    return dot / norm if norm else 0.0


class EmbeddingMatcher:
    kind: Literal["meaning", "spelling"] = "meaning"

    def __init__(self, embed: Embed, catalog: Sequence[FoodItem], model: str) -> None:
        self.embed = embed
        self.catalog = list(catalog)
        self.threshold = MATCH_THRESHOLDS.get(model, DEFAULT_THRESHOLD)
        self._query = QWEN3_QUERY if model.startswith("qwen3-embedding") else "{name}"
        self._vectors: list[list[float]] | None = None
        self._lock = asyncio.Lock()

    async def _embed(self, texts: list[str]) -> list[list[float]]:
        try:
            return await self.embed(texts)
        except (OpenAIError, BloomError) as error:
            raise ModelError(f"embedding failed: {type(error).__name__}") from error

    async def _catalog_vectors(self) -> list[list[float]]:
        async with self._lock:
            if self._vectors is None:
                texts = [f"{item.name_en} / {item.name_nl}" for item in self.catalog]
                self._vectors = await self._embed(texts)
            return self._vectors

    async def rank(self, names: Sequence[str], n: int = 3) -> list[list[Match]]:
        catalog_vectors = await self._catalog_vectors()
        if not names:
            return []
        name_vectors = await self._embed([self._query.format(name=name) for name in names])
        ranks: list[list[Match]] = []
        for vector in name_vectors:
            scored = [
                Match(item.id, cosine(vector, other))
                for item, other in zip(self.catalog, catalog_vectors, strict=True)
            ]
            ranks.append(sorted(scored, key=lambda m: m.score, reverse=True)[:n])
        return ranks


async def rank_or_spell(
    matcher: FoodMatcher, catalog: Sequence[FoodItem], names: Sequence[str]
) -> tuple[list[list[Match]], FoodMatcher]:
    """Rank with the matcher; if the embedder fails, rank by spelling and say which was used."""
    try:
        return await matcher.rank(names), matcher
    except ModelError:
        log.warning("Embedding failed, matching foods by spelling instead")
        fallback = SpellingMatcher(catalog)
        return await fallback.rank(names), fallback
