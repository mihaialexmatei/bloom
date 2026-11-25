"""Turn a parsed sport sentence into the card the user confirms. MET comes from the sport list.

Gym exercises in the same sentence get their own part of the card: the server matches their
names (bloom.exercise_match); the model only copied the words and numbers.
"""

import re
from collections.abc import Mapping, Sequence
from difflib import SequenceMatcher
from typing import Literal

from pydantic import BaseModel, Field

from bloom.exercise_catalog import Exercise
from bloom.exercise_match import closest as closest_exercises
from bloom.exercise_match import match_exercise, own_key
from bloom.meal_card import Lang
from bloom.progression import Rating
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


class ParsedExercise(BaseModel):
    """One gym exercise as the parser read it: words, and numbers or a rating only if said."""

    words: str
    sets: int | None = Field(default=None, ge=1, le=20)
    reps: int | None = Field(default=None, ge=1, le=100)
    kg: float | None = Field(default=None, ge=0, le=500)
    rating: Rating | None = None


class ParsedSession(BaseModel):
    activities: list[ParsedActivity]
    exercises: list[ParsedExercise] = []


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


class CardSet(BaseModel):
    # None when the sentence didn't say: the student fills it in, Bloom never guesses it.
    reps: int | None
    kg: float | None


class ExerciseSuggestion(BaseModel):
    exercise_id: str
    name: str


class CardExercise(BaseModel):
    # A catalog id, or own_key(name) for the student's own exercise.
    key: str
    exercise_id: str | None
    name: str
    summary: str
    sets: list[CardSet]
    sets_source: Source
    rating: Rating | None
    # The three closest catalog exercises for an own one; empty for a matched one.
    suggestions: list[ExerciseSuggestion] = []


class SportCard(BaseModel):
    title: str
    activities: list[CardActivity]
    exercises: list[CardExercise] = []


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


# The four buttons, and the effort words people use for them.
RATING_WORDS: dict[str, Rating] = {
    "too much": "too_much",
    "te zwaar": "too_much",
    "easy": "easy",
    "makkelijk": "easy",
    "light": "easy",
    "licht": "easy",
    "rustig": "easy",
    "good": "good",
    "goed": "good",
    "moderate": "good",
    "medium": "good",
    "gemiddeld": "good",
    "okay": "good",
    "ok": "good",
    "fine": "good",
    "hard": "hard",
    "zwaar": "hard",
}
# "3x12", "3 x 12" or "3x12x20" (the last number is kg). Not "2x45 min" or "6x400m": a unit
# after the reps makes it sport intervals.
SETS_REPS = re.compile(
    r"(?<![\d.,])(?P<sets>\d+)\s*[x×]\s*(?P<reps>\d+)"
    r"(?:\s*[x×]\s*(?P<kg>\d+(?:[.,]\d+)?))?"
    r"(?![\d.,x×])(?!\s*(?:min|minutes?|minuten|m|km|uur|h|sec|s)\b)",
    re.IGNORECASE,
)
# A weight anywhere: "20kg", "20 kilo", "with 20 kg", "at 40", "@ 22.5", "op 40".
WEIGHT = re.compile(
    r"(?:\b(?:at|with|op|met)\s+|@\s*)?(?P<kg>\d+(?:[.,]\d+)?)\s*(?:kgs?|kilos?)\b"
    r"|(?:\b(?:at|op|met)\s+|@\s*)(?P<bare>\d+(?:[.,]\d+)?)\b(?!\s*(?:min|m|km|uur|h)\b)",
    re.IGNORECASE,
)
EFFORT = re.compile(
    r"\b(?:" + "|".join(sorted(RATING_WORDS, key=len, reverse=True)) + r")\b", re.IGNORECASE
)


def weight_in(text: str) -> float | None:
    found = WEIGHT.search(text)
    if found is None:
        return None
    return float((found.group("kg") or found.group("bare")).replace(",", "."))


def exercise_name(words: str) -> str:
    """The exercise's name without the numbers, weight and effort words a parser copied along."""
    cleaned = EFFORT.sub(" ", WEIGHT.sub(" ", SETS_REPS.sub(" ", words)))
    cleaned = " ".join(cleaned.split()).strip(" ,;.-")
    cleaned = re.sub(r"\s+\b(?:with|at|op|met)$", "", cleaned, flags=re.IGNORECASE)
    return cleaned or " ".join(words.split())


def set_summary(count: int, reps: int | None, kg: float | None) -> str:
    """3 × 8 × 40 kg; numbers the sentence didn't give are left out."""
    parts = [str(count)] + ([str(reps)] if reps is not None else [])
    text = " × ".join(parts) + (f" × {kg:g} kg" if kg is not None else "")
    return (
        text if reps is not None or kg is not None else f"{count} {'set' if count == 1 else 'sets'}"
    )


def card_exercise(
    parsed: ParsedExercise,
    exercises: Mapping[str, Exercise],
    aliases: Mapping[str, str],
    suggested: Mapping[str, list[str]] | None = None,
) -> CardExercise:
    count, source = (parsed.sets, "said") if parsed.sets is not None else (1, "assumed")
    sets = [CardSet(reps=parsed.reps, kg=parsed.kg)] * count
    name = exercise_name(parsed.words)
    # The words as given first: "Good mornings" is an exercise, not a rating plus "mornings".
    found = match_exercise(parsed.words, aliases) or match_exercise(name, aliases)
    exercise = exercises.get(found) if found else None
    summary_ = set_summary(count, parsed.reps, parsed.kg)
    if exercise is not None:
        return CardExercise(
            key=exercise.id,
            exercise_id=exercise.id,
            name=exercise.name,
            summary=f"{exercise.name} · {summary_}",
            sets=sets,
            sets_source=source,
            rating=parsed.rating,
        )
    return CardExercise(
        key=own_key(name),
        exercise_id=None,
        name=name,
        summary=f"{name} · {summary_}",
        sets=sets,
        sets_source=source,
        rating=parsed.rating,
        suggestions=[
            ExerciseSuggestion(exercise_id=match.id, name=match.name)
            for match in (
                [exercises[id_] for id_ in suggested[name] if id_ in exercises]
                if suggested is not None and name in suggested
                else closest_exercises(name, list(exercises.values()), aliases)
            )
        ],
    )


def build_card(
    parsed: ParsedSession,
    sports: Mapping[str, Sport],
    lang: Lang,
    weight_kg: float | None,
    exercises: Mapping[str, Exercise] | None = None,
    aliases: Mapping[str, str] | None = None,
    suggested: Mapping[str, list[str]] | None = None,
) -> SportCard:
    """suggested: catalog ids per unknown exercise name (cleaned), e.g. ranked by meaning;
    names missing from it get the closest exercises by spelling."""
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
    gym = [card_exercise(e, exercises or {}, aliases or {}, suggested) for e in parsed.exercises]
    if len(activities) == 1 and not gym:
        title = activities[0].summary
    elif len(gym) == 1 and not activities:
        title = gym[0].summary
    else:
        names = [activity.name for activity in activities] + [e.name for e in gym]
        title = ", ".join(dict.fromkeys(names))
    return SportCard(title=title, activities=activities, exercises=gym)
