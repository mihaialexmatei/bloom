import asyncio
from collections.abc import Sequence

from bloom.coach import Usage
from bloom.eval_gym_sentences import (
    Case,
    CaseScore,
    Expected,
    load_cases,
    run,
    score_case,
    summarise,
)
from bloom.exercise_catalog import load_exercises
from bloom.exercise_match import load_aliases
from bloom.sport_card import CardExercise, CardSet, ParsedSession, SportCard
from bloom.sport_catalog import Sport, load_sports
from bloom.sport_parser import ParseResult


def exercise(
    exercise_id: str | None,
    sets: int,
    reps: int | None,
    kg: float | None,
    rating: str | None,
    source: str = "said",
) -> CardExercise:
    return CardExercise.model_validate(
        {
            "key": exercise_id or "own:x",
            "exercise_id": exercise_id,
            "name": "x",
            "summary": "x",
            "sets": [CardSet(reps=reps, kg=kg)] * sets,
            "sets_source": source,
            "rating": rating,
        }
    )


def test_cases_load_and_name_real_exercises() -> None:
    cases = load_cases()
    assert len(cases) == 20
    ids = {e.id for e in load_exercises()}
    for case in cases:
        for expected in case.exercises:
            assert expected.exercise == "own" or expected.exercise in ids


def test_score_counts_fields_per_expected_exercise() -> None:
    case = Case(
        text="t",
        sport=["running"],
        exercises=[
            Expected(exercise="bench", sets=3, reps=8, kg=40, rating="easy"),
            Expected(exercise="own", sets=None, reps=None, kg=None, rating=None),
        ],
    )
    card = SportCard(
        title="t",
        activities=[],
        exercises=[
            exercise("bench", 3, 8, 45, "easy"),
            exercise(None, 1, None, None, None, source="assumed"),
        ],
    )
    score = score_case(case, card)
    assert score.fields == {"exercise": 2, "sets": 2, "reps": 2, "kg": 1, "rating": 2}
    assert score.checked == 2
    assert (score.missing, score.extra, score.sport_ok) == (0, 0, False)


def test_a_missing_exercise_gets_no_fields() -> None:
    case = Case(
        text="t",
        exercises=[Expected(exercise="bench", sets=3, reps=8, kg=40, rating=None)],
    )
    score = score_case(case, SportCard(title="t", activities=[], exercises=[]))
    assert score.fields == {"exercise": 0, "sets": 0, "reps": 0, "kg": 0, "rating": 0}
    assert (score.checked, score.missing, score.sport_ok) == (1, 1, True)


class PricedParser:
    """Answers an empty session and reports a fixed model cost per sentence."""

    def __init__(self, cost: float | None) -> None:
        self.cost = cost

    async def parse(self, text: str, sports: Sequence[Sport]) -> ParseResult:
        usage = (
            None
            if self.cost is None
            else Usage(model="m", tokens_in=100, tokens_out=20, cost_eur=self.cost)
        )
        return ParseResult(session=ParsedSession(activities=[]), usage=usage, duration_ms=1)


def priced_run(cost: float | None) -> list[CaseScore]:
    catalog = load_exercises()
    cases = load_cases()[:3]
    sports = {sport.id: sport for sport in load_sports()}
    exercises = {e.id: e for e in catalog}
    return asyncio.run(run(PricedParser(cost), cases, sports, exercises, load_aliases(catalog)))


def test_run_keeps_the_model_cost_per_case_and_in_total() -> None:
    scores = priced_run(0.000125)
    assert [score.cost_eur for score in scores] == [0.000125] * 3
    assert summarise(scores).cost_eur == 0.000375


def test_a_parser_without_a_model_costs_nothing() -> None:
    scores = priced_run(None)
    assert all(score.cost_eur == 0 for score in scores)
    assert summarise(scores).cost_eur == 0
