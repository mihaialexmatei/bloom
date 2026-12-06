"""Score the activity sentence on gym exercises: uv run python -m bloom.eval_gym_sentences
[--parser model] [--approved]

Every case runs through the parser and the card, so the score is what a student would see: is
each exercise found (catalog id, or kept as the student's own), and are its sets, reps, kg and
rating right? Each run is saved in evals/results/ with the release and model it tested.
"""

import argparse
import json
import sys
from collections.abc import Mapping, Sequence
from datetime import UTC, datetime
from pathlib import Path
from typing import Literal

import yaml
from pydantic import BaseModel

from bloom import aio
from bloom.errors import ModelError
from bloom.exercise_catalog import Exercise, load_exercises
from bloom.exercise_match import load_aliases
from bloom.llm import cost_eur, make_client
from bloom.progression import Rating
from bloom.settings import Settings
from bloom.sport_card import CardExercise, SportCard, build_card
from bloom.sport_catalog import Sport, load_sports
from bloom.sport_parser import FakeSportParser, LlmSportParser, SportParser, system_prompt

EVALS = Path(__file__).resolve().parents[2] / "evals"
TEST_SET = EVALS / "gym_sentences_v1.yaml"
RESULTS = EVALS / "results"
FIELDS = ("exercise", "sets", "reps", "kg", "rating")


class Expected(BaseModel):
    # A catalog id, or "own" when the name must stay the student's own.
    exercise: str
    sets: int | None
    reps: int | None
    kg: float | None
    rating: Rating | None


class Case(BaseModel):
    text: str
    sport: list[str] = []
    exercises: list[Expected]


class CaseScore(BaseModel):
    text: str
    # Per field, how many expected exercises got it right.
    fields: dict[str, int]
    checked: int
    missing: int
    extra: int
    sport_ok: bool
    # What the model call for this sentence cost (0 without a model).
    cost_eur: float = 0.0
    error: str | None = None


class Summary(BaseModel):
    cases: int
    exercises: int
    # Per field, the share of expected exercises that got it right.
    accuracy: dict[str, float]
    all_fields: float
    sport_ok: float
    errors: int
    # What the whole run cost, from the token counts the model reported.
    cost_eur: float


class Run(BaseModel):
    test_set: str
    parser: str
    model: str
    git_commit: str
    started_at: datetime
    summary: Summary
    cases: list[CaseScore]


def load_cases(path: Path = TEST_SET) -> list[Case]:
    data = yaml.safe_load(path.read_text(encoding="utf-8"))
    return [Case.model_validate(case) for case in data["cases"]]


def _right(expected: Expected, found: CardExercise) -> dict[str, bool]:
    first = found.sets[0] if found.sets else None
    said_sets = len(found.sets) if found.sets_source == "said" else None
    exercise = (
        found.exercise_id is None
        if expected.exercise == "own"
        else (found.exercise_id == expected.exercise)
    )
    return {
        "exercise": exercise,
        "sets": said_sets == expected.sets,
        "reps": (first.reps if first else None) == expected.reps,
        "kg": (first.kg if first else None) == expected.kg,
        "rating": found.rating == expected.rating,
    }


def score_case(case: Case, card: SportCard) -> CaseScore:
    """Expected exercises are compared with the card's exercises in order."""
    fields = dict.fromkeys(FIELDS, 0)
    for expected, found in zip(case.exercises, card.exercises, strict=False):
        for field, ok in _right(expected, found).items():
            fields[field] += ok
    sports = sorted(a.sport_id or "?" for a in card.activities)
    return CaseScore(
        text=case.text,
        fields=fields,
        checked=len(case.exercises),
        missing=max(len(case.exercises) - len(card.exercises), 0),
        extra=max(len(card.exercises) - len(case.exercises), 0),
        sport_ok=sports == sorted(case.sport),
    )


def summarise(scores: Sequence[CaseScore]) -> Summary:
    total = sum(score.checked for score in scores)

    def share(count: int, of: int) -> float:
        return round(count / of, 3) if of else 0.0

    accuracy = {f: share(sum(s.fields[f] for s in scores), total) for f in FIELDS}
    perfect = sum(
        all(s.fields[f] == s.checked for f in FIELDS) and not s.extra and not s.error
        for s in scores
    )
    return Summary(
        cases=len(scores),
        exercises=total,
        accuracy=accuracy,
        all_fields=share(perfect, len(scores)),
        sport_ok=share(sum(s.sport_ok for s in scores), len(scores)),
        errors=sum(s.error is not None for s in scores),
        cost_eur=round(sum(s.cost_eur for s in scores), 6),
    )


async def run(
    parser: SportParser,
    cases: Sequence[Case],
    sports: Mapping[str, Sport],
    exercises: Mapping[str, Exercise],
    aliases: Mapping[str, str],
) -> list[CaseScore]:
    scores: list[CaseScore] = []
    for case in cases:
        try:
            result = await parser.parse(case.text, list(sports.values()))
        except ModelError as error:
            empty = SportCard(title="", activities=[], exercises=[])
            scores.append(score_case(case, empty).model_copy(update={"error": str(error)}))
            continue
        card = build_card(result.session, sports, "en", None, exercises, aliases)
        cost = result.usage.cost_eur if result.usage else 0.0
        scores.append(score_case(case, card).model_copy(update={"cost_eur": cost}))
    return scores


def main(argv: Sequence[str] | None = None) -> int:
    args_parser = argparse.ArgumentParser(description=__doc__)
    args_parser.add_argument("--parser", choices=["fake", "model"], default="fake")
    args_parser.add_argument(
        "--approved", action="store_true", help="the cost estimate was approved (paid models)"
    )
    args = args_parser.parse_args(argv)
    settings = Settings()
    sports = {sport.id: sport for sport in load_sports()}
    catalog = load_exercises()
    exercises = {exercise.id: exercise for exercise in catalog}
    aliases = load_aliases(catalog)
    cases = load_cases()
    kind: Literal["fake", "model"] = args.parser
    if kind == "model" and settings.llm_provider == "azure" and not args.approved:
        tokens_in = sum(len(system_prompt(list(sports.values()))) + len(c.text) for c in cases)
        estimate = cost_eur(settings.chat_model, tokens_in // 4, 150 * len(cases))
        print(
            f"{len(cases)} paid calls to {settings.chat_model}, about EUR {estimate:.4f}."
            " Get Alex's approval, then run again with --approved.",
            file=sys.stderr,
        )
        return 2
    parser: SportParser = (
        LlmSportParser(make_client(settings), settings) if kind == "model" else FakeSportParser()
    )
    model = settings.chat_model if kind == "model" else "fake"
    started_at = datetime.now(UTC)
    scores = aio.run(run(parser, cases, sports, exercises, aliases))
    summary = summarise(scores)
    result = Run(
        test_set=TEST_SET.name,
        parser=kind,
        model=model,
        git_commit=settings.git_commit,
        started_at=started_at,
        summary=summary,
        cases=scores,
    )
    print(json.dumps(summary.model_dump(), indent=2))
    for score in scores:
        wrong = [f for f in FIELDS if score.fields[f] < score.checked]
        if wrong or score.extra or not score.sport_ok or score.error:
            print(f"  miss {score.text}: fields {wrong}, extra {score.extra}", end="")
            print(f", sport {'ok' if score.sport_ok else 'wrong'}", end="")
            print(f" ({score.error})" if score.error else "")
    RESULTS.mkdir(parents=True, exist_ok=True)
    name = f"{started_at:%Y%m%d-%H%M%S}-gym-{model.replace(':', '_').replace('/', '_')}.json"
    (RESULTS / name).write_text(result.model_dump_json(indent=2) + "\n", encoding="utf-8")
    print(f"saved {RESULTS / name}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
