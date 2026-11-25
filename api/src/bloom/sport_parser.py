"""Read a sport sentence into activities, minutes and intensity. The model gives no MET or kcal."""

import re
import time
from collections.abc import Sequence
from typing import Protocol

from openai import AsyncOpenAI
from pydantic import BaseModel

from bloom.coach import Usage, call_model
from bloom.settings import Settings
from bloom.sport_card import MAX_MINUTES, ParsedActivity, ParsedSession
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
Never give calories, MET values or any number the student didn't say.
If no activity is mentioned, return an empty list.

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


class SportActivities(BaseModel):
    activities: list[SportActivity]


def _checked(activity: SportActivity) -> ParsedActivity:
    """An impossible time (0 or more than 10 hours) is dropped, so the default is used instead."""
    minutes = activity.duration_min
    return ParsedActivity(
        words=activity.words,
        sport_id=activity.sport_id,
        duration_min=minutes if minutes is not None and 1 <= minutes <= MAX_MINUTES else None,
        intensity=activity.intensity,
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
            session=ParsedSession(activities=[_checked(a) for a in found.activities]),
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
        activities = [
            activity
            for part in SEPARATORS.split(text)
            if (activity := _read(part, sports)) is not None
        ]
        return ParseResult(session=ParsedSession(activities=activities), usage=None, duration_ms=0)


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
