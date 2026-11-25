"""Match a typed exercise name to the catalog by name or alias only: never by meaning.

A wrong match would mix two exercises' records, so a name that isn't the same as a catalog name
or a known alias (after normalising case, spacing, punctuation, accents and plurals) stays the
user's own.
"""

import asyncio
import csv
import logging
import re
from collections.abc import Awaitable, Callable, Mapping, Sequence
from difflib import SequenceMatcher
from pathlib import Path
from typing import Literal, Protocol

from openai import OpenAIError
from pydantic import BaseModel

from bloom.errors import BloomError, CatalogError, ModelError
from bloom.exercise_catalog import Exercise
from bloom.food_match import cosine, normalize

log = logging.getLogger(__name__)

ALIASES_PATH = Path(__file__).parent / "data" / "exercise_aliases.csv"
OWN_PREFIX = "own:"
# Categories a gym-goer logs most; they come first in search results.
STRENGTH = frozenset({"strength", "powerlifting", "olympic weightlifting", "strongman"})


def _singular(word: str) -> str:
    if word.endswith("s") and not word.endswith("ss") and len(word) > 2:
        return word[:-1]
    return word


def normalize_exercise(name: str) -> str:
    """Lower case, accents folded, punctuation as spaces, one space between words, no plural s."""
    plain = re.sub(r"[-/(),.'’]", " ", normalize(name))
    return " ".join(_singular(word) for word in plain.split())


def own_key(name: str) -> str:
    """The key of an exercise that isn't in the catalog: later logs with the same name join it."""
    return OWN_PREFIX + normalize_exercise(name)


def load_aliases(exercises: Sequence[Exercise], path: Path = ALIASES_PATH) -> dict[str, str]:
    """Normalised name -> exercise id, from the catalog names and the alias file.

    Two catalog names that normalise alike are left out (the user picks). An alias row with an
    unknown id, or a name the file maps to two ids, raises CatalogError listing every problem.
    """
    ids = {exercise.id for exercise in exercises}
    catalog: dict[str, str] = {}
    clashes: set[str] = set()
    for exercise in exercises:
        key = normalize_exercise(exercise.name)
        if catalog.setdefault(key, exercise.id) != exercise.id:
            clashes.add(key)
    table = {key: id_ for key, id_ in catalog.items() if key not in clashes}
    problems: list[str] = []
    from_file: dict[str, str] = {}
    with path.open(encoding="utf-8", newline="") as f:
        for line, row in enumerate(csv.DictReader(f), start=2):
            words, id_ = (row.get("words") or "").strip(), (row.get("exercise_id") or "").strip()
            if not words or not id_:
                problems.append(f"line {line}: needs words and an exercise_id")
                continue
            if id_ not in ids:
                problems.append(f"line {line}: unknown exercise_id {id_!r}")
                continue
            key = normalize_exercise(words)
            owner = from_file.setdefault(key, id_)
            if owner != id_:
                problems.append(f"line {line}: {key!r} maps to both {owner} and {id_}")
            elif key in table and table[key] != id_:
                problems.append(f"line {line}: {key!r} is the catalog name of {table[key]}")
    if problems:
        raise CatalogError("\n".join(problems))
    return table | from_file


def match_exercise(words: str, aliases: Mapping[str, str]) -> str | None:
    return aliases.get(normalize_exercise(words))


class ExerciseHit(BaseModel):
    # A catalog id, or own_key(name) for the user's own exercise.
    key: str
    exercise_id: str | None
    name: str


def search(
    query: str,
    exercises: Sequence[Exercise],
    aliases: Mapping[str, str],
    own_names: Sequence[str],
    limit: int = 20,
) -> list[ExerciseHit]:
    """Exercises whose name or alias contains the query: own names, then strength, then the rest."""
    wanted = normalize_exercise(query)
    if not wanted:
        return []
    names: dict[str, list[str]] = {}
    for key, id_ in aliases.items():
        names.setdefault(id_, []).append(key)

    def rank(group: int, text: str) -> tuple[int, int, int]:
        return (group, 0 if text.startswith(wanted) else 1, len(text))

    found: list[tuple[tuple[int, int, int], ExerciseHit]] = []
    seen_own: set[str] = set()
    for name in own_names:
        key = own_key(name)
        text = key.removeprefix(OWN_PREFIX)
        if wanted in text and key not in seen_own:
            seen_own.add(key)
            found.append((rank(0, text), ExerciseHit(key=key, exercise_id=None, name=name)))
    for exercise in exercises:
        texts = [normalize_exercise(exercise.name), *names.get(exercise.id, [])]
        hits = [text for text in texts if wanted in text]
        if not hits:
            continue
        group = 1 if exercise.category in STRENGTH else 2
        best = min(rank(group, text) for text in hits)
        found.append(
            (best, ExerciseHit(key=exercise.id, exercise_id=exercise.id, name=exercise.name))
        )
    found.sort(key=lambda pair: (pair[0], pair[1].name))
    return [hit for _, hit in found[:limit]]


def closest(
    words: str, exercises: Sequence[Exercise], aliases: Mapping[str, str], n: int = 3
) -> list[Exercise]:
    """The n exercises whose names or aliases look most like the words."""
    target = normalize_exercise(words)
    names: dict[str, list[str]] = {}
    for key, id_ in aliases.items():
        names.setdefault(id_, []).append(key)

    def score(exercise: Exercise) -> float:
        texts = [normalize_exercise(exercise.name), *names.get(exercise.id, [])]
        return max(SequenceMatcher(None, target, text).ratio() for text in texts)

    return sorted(exercises, key=score, reverse=True)[:n]


SuggestionKind = Literal["meaning", "spelling"]
# qwen3-embedding expects queries (not documents) to carry a task instruction.
QWEN3_QUERY = (
    "Instruct: Given a gym exercise name, find the same exercise in an exercise list\nQuery: {name}"
)
Embed = Callable[[list[str]], Awaitable[list[list[float]]]]


class ExerciseRanker(Protocol):
    kind: SuggestionKind

    async def rank(self, names: Sequence[str], n: int = 3) -> list[list[str]]:
        """Per name, the ids of the n closest exercises, best first. Raises ModelError when the
        embedder fails."""
        ...


class SpellingRanker:
    """The closest exercises by spelling: free, no model."""

    kind: SuggestionKind = "spelling"

    def __init__(self, exercises: Sequence[Exercise], aliases: Mapping[str, str]) -> None:
        self.exercises = list(exercises)
        self.aliases = aliases

    async def rank(self, names: Sequence[str], n: int = 3) -> list[list[str]]:
        return [[e.id for e in closest(name, self.exercises, self.aliases, n)] for name in names]


class MeaningRanker:
    """The closest exercises by meaning: one embedding call per sentence, the catalog once.

    Only for suggestions the student taps; a name is never matched by meaning on its own.
    """

    kind: SuggestionKind = "meaning"

    def __init__(self, embed: Embed, exercises: Sequence[Exercise], model: str) -> None:
        self.embed = embed
        self.exercises = list(exercises)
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
                texts = [f"{e.name} ({', '.join(e.primary_muscles)})" for e in self.exercises]
                self._vectors = await self._embed(texts)
            return self._vectors

    async def warm(self) -> None:
        """Embed the catalog ahead (about 17 s locally), so the first sentence doesn't wait."""
        try:
            await self._catalog_vectors()
        except ModelError:
            log.warning("Embedding the exercise catalog failed; it is tried again when needed")

    async def rank(self, names: Sequence[str], n: int = 3) -> list[list[str]]:
        vectors = await self._catalog_vectors()
        queries = await self._embed([self._query.format(name=name) for name in names])
        ranks: list[list[str]] = []
        for query in queries:
            scored = sorted(
                zip(self.exercises, vectors, strict=True),
                key=lambda pair: cosine(query, pair[1]),
                reverse=True,
            )
            ranks.append([exercise.id for exercise, _ in scored[:n]])
        return ranks


async def suggest_exercises(
    ranker: ExerciseRanker, fallback: ExerciseRanker, names: Sequence[str]
) -> tuple[list[list[str]], SuggestionKind | None]:
    """Suggestions for names the catalog doesn't know; by spelling when the embedder fails."""
    if not names:
        return [], None
    try:
        return await ranker.rank(names), ranker.kind
    except ModelError:
        log.warning("Embedding failed, suggesting exercises by spelling instead")
        return await fallback.rank(names), fallback.kind
