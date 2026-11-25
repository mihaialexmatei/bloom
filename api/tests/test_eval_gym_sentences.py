from bloom.eval_gym_sentences import Case, Expected, load_cases, score_case
from bloom.exercise_catalog import load_exercises
from bloom.sport_card import CardExercise, CardSet, SportCard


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
