"""Turn a parsed sport sentence into the card the user confirms. MET comes from the sport list."""

from collections.abc import Mapping, Sequence
from difflib import SequenceMatcher
from typing import Literal

from pydantic import BaseModel, Field

from bloom.meal_card import Lang
from bloom.sport_catalog import Intensity, Sport

Source = Literal["said", "assumed", "edited"]

# Assumed when the sentence doesn't say: one tap on the card fixes it, no question first.
DEFAULT_MINUTES = 30
DEFAULT_INTENSITY: Intensity = "moderate"
MAX_MINUTES = 600

INTENSITY_WORDS: dict[Intensity, dict[Lang, str]] = {
    "light": {"en": "easy", "nl": "rustig"},
    "moderate": {"en": "moderate", "nl": "gemiddeld"},
    "vigorous": {"en": "hard", "nl": "zwaar"},
}


class ParsedActivity(BaseModel):
    """One activity as the parser read it: words, and minutes or intensity only if said."""

    words: str
    sport_id: str | None = None
    duration_min: int | None = Field(default=None, ge=1, le=MAX_MINUTES)
    intensity: Intensity | None = None


class ParsedSession(BaseModel):
    activities: list[ParsedActivity]


class Suggestion(BaseModel):
    sport_id: str
    name: str


class CardActivity(BaseModel):
    sport_id: str | None
    name: str
    summary: str
    duration_min: int
    duration_source: Source
    intensity: Intensity
    intensity_source: Source
    # Shown only in the details. None for a sport that isn't on the list.
    compendium_code: str | None
    met: float | None
    # Also None when no body weight was given.
    kcal: int | None
    suggestions: list[Suggestion] = []


class SportCard(BaseModel):
    title: str
    activities: list[CardActivity]


def sport_name(sport: Sport, lang: Lang) -> str:
    return sport.name_nl if lang == "nl" else sport.name_en


def kcal(met: float, weight_kg: float | None, minutes: int) -> int | None:
    """kcal = MET × body weight (kg) × hours, the Compendium's own formula."""
    if weight_kg is None:
        return None
    return round(met * weight_kg * minutes / 60)


def summary(name: str, minutes: int, intensity: Intensity, lang: Lang) -> str:
    return f"{name} · {minutes} min · {INTENSITY_WORDS[intensity][lang]}"


def closest(words: str, sports: Sequence[Sport], n: int = 3) -> list[Sport]:
    """The n sports whose names or aliases look most like the words."""
    target = words.strip().lower()

    def score(sport: Sport) -> float:
        return max(SequenceMatcher(None, target, name).ratio() for name in sport.names())

    return sorted(sports, key=score, reverse=True)[:n]


def build_card(
    parsed: ParsedSession, sports: Mapping[str, Sport], lang: Lang, weight_kg: float | None
) -> SportCard:
    activities: list[CardActivity] = []
    for activity in parsed.activities:
        minutes, minutes_source = (
            (activity.duration_min, "said")
            if activity.duration_min is not None
            else (DEFAULT_MINUTES, "assumed")
        )
        intensity, intensity_source = (
            (activity.intensity, "said")
            if activity.intensity is not None
            else (DEFAULT_INTENSITY, "assumed")
        )
        sport = sports.get(activity.sport_id) if activity.sport_id else None
        if sport is None:
            name = activity.words.strip()
            activities.append(
                CardActivity(
                    sport_id=None,
                    name=name,
                    summary=summary(name, minutes, intensity, lang),
                    duration_min=minutes,
                    duration_source=minutes_source,
                    intensity=intensity,
                    intensity_source=intensity_source,
                    compendium_code=None,
                    met=None,
                    kcal=None,
                    suggestions=[
                        Suggestion(sport_id=match.id, name=sport_name(match, lang))
                        for match in closest(activity.words, list(sports.values()))
                    ],
                )
            )
            continue
        code, met = sport.compendium(intensity)
        name = sport_name(sport, lang)
        activities.append(
            CardActivity(
                sport_id=sport.id,
                name=name,
                summary=summary(name, minutes, intensity, lang),
                duration_min=minutes,
                duration_source=minutes_source,
                intensity=intensity,
                intensity_source=intensity_source,
                compendium_code=code,
                met=met,
                kcal=kcal(met, weight_kg, minutes),
            )
        )
    if len(activities) == 1:
        title = activities[0].summary
    else:
        title = ", ".join(dict.fromkeys(activity.name for activity in activities))
    return SportCard(title=title, activities=activities)
