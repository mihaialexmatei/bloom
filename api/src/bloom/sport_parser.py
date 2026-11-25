"""Read a sport sentence into activities, minutes and intensity. The model gives no MET or kcal."""

import re
import time
from collections.abc import Sequence
from typing import Protocol

from openai import AsyncOpenAI
from pydantic import BaseModel

from bloom.coach import Usage, call_model
from bloom.progression import Rating
from bloom.settings import Settings
from bloom.sport_card import MAX_MINUTES, ParsedActivity, ParsedExercise, ParsedSession
from bloom.sport_catalog import Intensity, Sport

PROMPT = """You read what a student says they did for sport and list each activity they mention.
For each activity:
- words: the student's own words for the activity, copied exactly.
- sport_id: the id of the best matching sport from the list below, or null if none fits.
  Match by meaning, not spelling: "a kickabout" is football, "spinning" is spinning,
  "gym" or "weights" is strength_training, "a run" or "joggen" is running.
- duration_min: the minutes the student said, as a whole number ("1.5 hours" is 90,
  "anderhalf uur" is 90). Null if they gave no time.
- intensity: light, moderate or vigorous, only if the student said how hard it was.
  Easy, chill, rustig and relaxed are light. Hard, intense, zwaar, a match or a race are vigorous.
  Null if they didn't say.
An activity with no match on the list still gets an entry, with sport_id null: never drop it.
Strength exercises the student names go in exercises, never in activities:
- words: the student's own words for the exercise's name only, without numbers or how it felt.
- sets, reps, kg: only the numbers the student said ("3x8 at 40" is 3 sets of 8 reps
  at 40 kg). Null if not said.
- rating: easy, good, hard or too_much, only if the student said how the exercise felt
  (makkelijk is easy, goed is good, zwaar is hard, te zwaar is too_much). Null if they didn't say.
A bare "gym" or "weights" with no exercise named stays one strength_training activity.
Never give calories, MET values or any number the student didn't say.
If no activity or exercise is mentioned, return empty lists.

Sports (id: English name / Dutch name):
{sports}"""


class ParseResult(BaseModel):
    session: ParsedSession
    # None when no model ran (the fake parser).
    usage: Usage | None
    duration_ms: int


class SportParser(Protocol):
    async def parse(self, text: str, sports: Sequence[Sport]) -> ParseResult:
        """Raises ModelError when the model can't be reached or answers badly."""
        ...


def system_prompt(sports: Sequence[Sport]) -> str:
    lines = "\n".join(f"{sport.id}: {sport.name_en} / {sport.name_nl}" for sport in sports)
    return PROMPT.format(sports=lines)


class SportActivity(BaseModel):
    # Plain fields only: strict structured outputs reject range limits. ParsedActivity checks them.
    words: str
    sport_id: str | None
    duration_min: int | None
    intensity: Intensity | None


class ExerciseRead(BaseModel):
    # Plain fields only, like SportActivity. ParsedExercise checks the ranges.
    words: str
    sets: int | None
    reps: int | None
    kg: float | None
    rating: Rating | None


class SportActivities(BaseModel):
    activities: list[SportActivity]
    exercises: list[ExerciseRead] = []


def _checked(activity: SportActivity) -> ParsedActivity:
    """An impossible time (0 or more than 10 hours) is dropped, so the default is used instead."""
    minutes = activity.duration_min
    return ParsedActivity(
        words=activity.words,
        sport_id=activity.sport_id,
        duration_min=minutes if minutes is not None and 1 <= minutes <= MAX_MINUTES else None,
        intensity=activity.intensity,
    )


def _checked_exercise(read: ExerciseRead) -> ParsedExercise:
    """Impossible numbers (0 sets, 500 reps, negative kg) are dropped, so the student fills them."""

    def within(value: float | None, low: float, high: float) -> float | None:
        return value if value is not None and low <= value <= high else None

    sets, reps = within(read.sets, 1, 20), within(read.reps, 1, 100)
    return ParsedExercise(
        words=read.words,
        sets=int(sets) if sets is not None else None,
        reps=int(reps) if reps is not None else None,
        kg=within(read.kg, 0, 500),
        rating=read.rating,
    )


class LlmSportParser:
    """Reads the sentence with the shared chat model: Ollama locally, Azure OpenAI when deployed."""

    def __init__(self, llm: AsyncOpenAI, settings: Settings) -> None:
        self._llm = llm
        self._settings = settings

    async def parse(self, text: str, sports: Sequence[Sport]) -> ParseResult:
        started = time.perf_counter()
        found, usage = await call_model(
            self._llm, self._settings, "sport_parse", system_prompt(sports), text, SportActivities
        )
        return ParseResult(
            session=ParsedSession(
                activities=[_checked(a) for a in found.activities],
                exercises=[_checked_exercise(e) for e in found.exercises],
            ),
            usage=usage,
            duration_ms=round((time.perf_counter() - started) * 1000),
        )


SEPARATORS = re.compile(r";|\+|\b(?:and then|then|and|daarna|en)\b", re.IGNORECASE)
MINUTES = re.compile(r"(\d+)\s*(?:min(?:ute)?s?|minuten|m)\b", re.IGNORECASE)
HOURS = re.compile(r"(\d+(?:[.,]\d+)?)\s*(?:h|hours?|hrs?|uur)\b", re.IGNORECASE)
# Hours in words. "An hour and a half" is not here: "and" splits activities, so the card asks.
WORD_HOURS: dict[str, int] = {
    "half an hour": 30,
    "een half uur": 30,
    "half uur": 30,
    "anderhalf uur": 90,
    "an hour": 60,
    "a hour": 60,
    "one hour": 60,
    "een uur": 60,
}
# Longest first, so "half an hour" wins over "an hour".
HOURS_IN_WORDS = re.compile(
    r"\b(" + "|".join(sorted(WORD_HOURS, key=len, reverse=True)) + r")\b", re.IGNORECASE
)
INTENSITY_WORDS: dict[str, Intensity] = {
    "easy": "light",
    "light": "light",
    "chill": "light",
    "rustig": "light",
    "moderate": "moderate",
    "normal": "moderate",
    "gemiddeld": "moderate",
    "hard": "vigorous",
    "intense": "vigorous",
    "vigorous": "vigorous",
    "zwaar": "vigorous",
    "intens": "vigorous",
}
INTENSITY = re.compile(r"\b(" + "|".join(INTENSITY_WORDS) + r")\b", re.IGNORECASE)


class FakeSportParser:
    """A free stand-in for tests and local work: finds sport names, minutes and intensity words."""

    async def parse(self, text: str, sports: Sequence[Sport]) -> ParseResult:
        exercises, rest = _read_gym(text)
        activities = [
            activity
            for part in SEPARATORS.split(rest)
            if (activity := _read(part, sports)) is not None
        ]
        return ParseResult(
            session=ParsedSession(activities=activities, exercises=exercises),
            usage=None,
            duration_ms=0,
        )


RATING_WORDS: dict[str, Rating] = {
    "too much": "too_much",
    "te zwaar": "too_much",
    "easy": "easy",
    "makkelijk": "easy",
    "good": "good",
    "goed": "good",
    "hard": "hard",
    "zwaar": "hard",
}
# "bench 3x8 at 40 kg, easy": a name, sets x reps, maybe a weight, maybe how it felt right after.
GYM = re.compile(
    r"(?P<name>[^\W\d_][^\d,;+]*?)\s+(?P<sets>\d+)\s*[x×]\s*(?P<reps>\d+)"
    r"(?:\s*(?:at|@|op|met)\s*(?P<kg>\d+(?:[.,]\d+)?)\s*(?:kg|kilo)?)?"
    r"(?:\s*,?\s*\b(?P<rating>" + "|".join(RATING_WORDS) + r")\b)?",
    re.IGNORECASE,
)
LEADING_SEPARATOR = re.compile(r"^(?:(?:and then|then|and|daarna|en)\s+)+", re.IGNORECASE)


def _read_gym(text: str) -> tuple[list[ParsedExercise], str]:
    """The gym exercises in the text, and the text without them (for the sport reader)."""
    exercises: list[ParsedExercise] = []
    for found in GYM.finditer(text):
        name = LEADING_SEPARATOR.sub("", found.group("name").strip())
        kg = found.group("kg")
        rating = found.group("rating")
        exercises.append(
            ParsedExercise(
                words=name,
                sets=min(max(int(found.group("sets")), 1), 20),
                reps=min(max(int(found.group("reps")), 1), 100),
                kg=min(float(kg.replace(",", ".")), 500) if kg else None,
                rating=RATING_WORDS[rating.lower()] if rating else None,
            )
        )
    return exercises, GYM.sub(" ; ", text)


def _read(part: str, sports: Sequence[Sport]) -> ParsedActivity | None:
    minutes: int | None = None
    if found := MINUTES.search(part):
        minutes = int(found.group(1))
    elif found := HOURS.search(part):
        minutes = round(float(found.group(1).replace(",", ".")) * 60)
    elif found := HOURS_IN_WORDS.search(part):
        minutes = WORD_HOURS[found.group(1).lower()]
    intensity = None
    if found := INTENSITY.search(part):
        intensity = INTENSITY_WORDS[found.group(1).lower()]
    rest = INTENSITY.sub("", HOURS_IN_WORDS.sub("", HOURS.sub("", MINUTES.sub("", part))))
    words = re.sub(r"[^\w\s-]", " ", rest).split()
    if not words:
        return None
    sport_id, matched = _match(" ".join(words).lower(), sports)
    return ParsedActivity(
        words=matched or " ".join(words),
        sport_id=sport_id,
        duration_min=minutes if minutes is not None and 1 <= minutes <= MAX_MINUTES else None,
        intensity=intensity,
    )


def _match(words: str, sports: Sequence[Sport]) -> tuple[str | None, str | None]:
    """The sport whose longest name appears as whole words in the text."""
    best: tuple[int, str, str] | None = None
    for sport in sports:
        for name in sport.names():
            if re.search(rf"\b{re.escape(name)}\b", words) and (
                best is None or len(name) > best[0]
            ):
                best = (len(name), sport.id, name)
    return (best[1], best[2]) if best else (None, None)
