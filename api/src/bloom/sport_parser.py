"""Read a sport sentence into activities, minutes and intensity. The model gives no MET or kcal."""

import re
import time
from collections.abc import Mapping, Sequence
from typing import Protocol

from openai import AsyncOpenAI
from pydantic import BaseModel

from bloom.coach import Usage, call_model
from bloom.exercise_catalog import load_exercises
from bloom.exercise_match import load_aliases, match_exercise
from bloom.progression import Rating
from bloom.settings import Settings
from bloom.sport_card import (
    MAX_MINUTES,
    RATING_WORDS,
    ParsedActivity,
    ParsedExercise,
    ParsedSession,
)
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
  (makkelijk, light, licht is easy and rustig is easy; goed, ok, moderate is good and gemiddeld
  is good; zwaar is hard; te zwaar is too_much). Null if they didn't say.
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
    """A free stand-in for tests and local work: finds sport names, minutes and intensity words,
    and gym exercises ("bench 3x8 at 40", or a known exercise name on its own)."""

    def __init__(self, aliases: Mapping[str, str] | None = None) -> None:
        self._aliases = aliases

    @property
    def aliases(self) -> Mapping[str, str]:
        if self._aliases is None:
            self._aliases = load_aliases(load_exercises())
        return self._aliases

    async def parse(self, text: str, sports: Sequence[Sport]) -> ParseResult:
        exercises, rest = _read_gym(text, sports, self.aliases)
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


# Longest first, so "te zwaar" wins over "zwaar".
RATING = "|".join(sorted(RATING_WORDS, key=len, reverse=True))
RATING_WORD = re.compile(r"\b(" + RATING + r")\b", re.IGNORECASE)
# One part of the sentence: "bench 3x8 at 40 kg", then any words without numbers ("moderate",
# "with a friend"). Not "2x45 min" or "6x400m": a unit after the reps makes it sport intervals.
GYM = re.compile(
    r"^\s*(?P<name>[^\W\d_][^\d]*?)\s+(?P<sets>\d+)\s*[x×]\s*(?P<reps>\d+)"
    r"(?!\s*(?:min|minutes?|minuten|m|km|uur|h|sec|s)\b)"
    r"(?:\s*(?:at|@|op|met)\s*(?P<kg>\d+(?:[.,]\d+)?)\s*(?:kg|kilo)?)?"
    r"(?P<tail>[^\d]*)$",
    re.IGNORECASE,
)
# A short part with an effort word and no numbers, right after an exercise: "pretty light".
MAX_RATING_PART_WORDS = 4
# Where a sentence splits into parts: commas too, unlike SEPARATORS (a sport part keeps its commas).
PARTS = re.compile(r",|;|\+|\b(?:and then|then|and|daarna|en)\b", re.IGNORECASE)


def _number(value: str | None, high: float) -> float | None:
    """An impossible number is dropped, not clamped: the student fills it in."""
    if value is None:
        return None
    number = float(value.replace(",", "."))
    return number if 0 <= number <= high else None


def _rating(text: str) -> Rating | None:
    found = RATING_WORD.search(text)
    return RATING_WORDS[found.group(1).lower()] if found else None


def _rating_part(part: str) -> Rating | None:
    if any(c.isdigit() for c in part) or len(part.split()) > MAX_RATING_PART_WORDS:
        return None
    return _rating(part)


def _known_exercise(
    part: str, sports: Sequence[Sport], aliases: Mapping[str, str]
) -> ParsedExercise | None:
    """A part that is just an exercise's name, maybe with an effort word: "lat pulldown, ok"."""
    if any(c.isdigit() for c in part):
        return None
    name = " ".join(RATING_WORD.sub(" ", part).split()).strip(" .!")
    if not name or match_exercise(name, aliases) is None or _match(name.lower(), sports)[0]:
        return None
    return ParsedExercise(words=name, rating=_rating(part))


def _read_gym(
    text: str, sports: Sequence[Sport], aliases: Mapping[str, str]
) -> tuple[list[ParsedExercise], str]:
    """The gym exercises in the text, part by part, and the text without them for the sport
    reader. A part whose name is a sport ("cycling 2x20") stays sport."""
    spans: list[tuple[int, int]] = []
    start = 0
    for cut in PARTS.finditer(text):
        spans.append((start, cut.start()))
        start = cut.end()
    spans.append((start, len(text)))
    exercises: list[ParsedExercise] = []
    used: list[tuple[int, int]] = []
    last_was_gym = False
    for begin, end in spans:
        part = text[begin:end]
        rating = _rating_part(part)
        if rating and last_was_gym and exercises[-1].rating is None:
            exercises[-1] = exercises[-1].model_copy(update={"rating": rating})
            used.append((begin, end))
            continue
        found = GYM.match(part)
        last_was_gym = False
        if found is None:
            known = _known_exercise(part, sports, aliases)
            if known is not None:
                exercises.append(known)
                used.append((begin, end))
                last_was_gym = True
            continue
        if _match(found.group("name").strip().lower(), sports)[0]:
            continue
        sets, reps = _number(found.group("sets"), 20), _number(found.group("reps"), 100)
        exercises.append(
            ParsedExercise(
                words=found.group("name").strip(),
                sets=int(sets) if sets else None,
                reps=int(reps) if reps else None,
                kg=_number(found.group("kg"), 500),
                rating=_rating(found.group("tail")),
            )
        )
        used.append((begin, end))
        last_was_gym = True
    rest = text
    for begin, end in reversed(used):
        rest = rest[:begin] + " ; " + rest[end:]
    return exercises, rest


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
