"""Rank catalog foods for a name: by meaning (embeddings) or, as a fallback, by spelling."""

import asyncio
import csv
import logging
import math
import unicodedata
from collections.abc import Awaitable, Callable, Mapping, Sequence
from pathlib import Path
from typing import Literal, NamedTuple, Protocol

from openai import OpenAIError

from bloom.errors import BloomError, ModelError
from bloom.food_catalog import FoodItem
from bloom.meal_card import spelling_score

log = logging.getLogger(__name__)

SPELLING_THRESHOLD = 0.8
# Tuned on the 20 Nutrition5k tune photos (eval_photos --split tune): qwen3 0.6 on 24 Nov 2026;
# text-embedding-3-small 0.4 on 1 Dec 2026 (median kcal error 56 % at 0.5, 40 % at 0.4; at 0.3
# every food matched, so a wrong match is never asked about).
MATCH_THRESHOLDS: dict[str, float] = {"qwen3-embedding:0.6b": 0.6, "text-embedding-3-small": 0.4}
DEFAULT_THRESHOLD = 0.6
# qwen3-embedding expects queries (not documents) to carry a task instruction.
QWEN3_QUERY = (
    "Instruct: Given a food name, find the same or the most similar food in a food list\n"
    "Query: {name}"
)

SYNONYMS_PATH = Path(__file__).parent / "data" / "food_synonyms.csv"

MatchKind = Literal["synonym", "meaning", "spelling"]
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


def normalize(name: str) -> str:
    folded = unicodedata.normalize("NFKD", name.replace("_", " ").lower())
    plain = "".join(c for c in folded if not unicodedata.combining(c))
    return " ".join(plain.split())


def load_synonyms(catalog: Sequence[FoodItem], path: Path = SYNONYMS_PATH) -> dict[str, str]:
    """Normalized name -> catalog id, from the catalog's own names and the synonym CSV."""
    ids = {item.id for item in catalog}
    table: dict[str, str] = {}

    def add(name: str, catalog_id: str, where: str) -> None:
        key = normalize(name)
        if table.setdefault(key, catalog_id) != catalog_id:
            raise ValueError(f"{where}: {key!r} maps to both {table[key]} and {catalog_id}")

    for item in catalog:
        for name in (item.id, item.name_en, item.name_nl):
            add(name, item.id, "catalog")
    with path.open(newline="", encoding="utf-8") as f:
        for line, row in enumerate(csv.DictReader(f), start=2):
            words, catalog_id = row.get("words"), row.get("catalog_id")
            if not words or not words.strip() or not catalog_id or None in row:
                raise ValueError(f"{path.name} line {line}: needs words and a catalog_id")
            if catalog_id not in ids:
                raise ValueError(f"{path.name} line {line}: unknown id {catalog_id!r}")
            add(words, catalog_id, f"{path.name} line {line}")
    return table


def synonym_for(name: str, synonyms: Mapping[str, str]) -> str | None:
    key = normalize(name)
    for candidate in (key, key.removesuffix("es"), key.removesuffix("s")):
        if candidate in synonyms:
            return synonyms[candidate]
    return None


async def match_names(
    matcher: FoodMatcher,
    catalog: Sequence[FoodItem],
    synonyms: Mapping[str, str],
    names: Sequence[str],
) -> tuple[list[list[Match]], list[MatchKind], FoodMatcher]:
    """Look names up in the synonym table first; rank the rest by meaning (or spelling)."""
    hits = [synonym_for(name, synonyms) for name in names]
    rest = [name for name, hit in zip(names, hits, strict=True) if hit is None]
    ranked: list[list[Match]] = []
    used = matcher
    if rest:
        ranked, used = await rank_or_spell(matcher, catalog, rest)
    queue = iter(ranked)
    ranks: list[list[Match]] = []
    kinds: list[MatchKind] = []
    for hit in hits:
        if hit is None:
            ranks.append(next(queue))
            kinds.append(used.kind)
        else:
            ranks.append([Match(hit, 1.0)])
            kinds.append("synonym")
    return ranks, kinds, used
