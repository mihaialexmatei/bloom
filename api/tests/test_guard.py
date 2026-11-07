import pytest

from bloom.guard import has_supplement_dose, match_rule


@pytest.mark.parametrize(
    ("question", "rule_id"),
    [
        (
            "My period is so heavy I soak a pad every hour, what should I eat?",
            "red_flag_heavy_bleeding",
        ),
        ("I have chest pain when I run", "red_flag_chest_pain"),
        ("I fainted after training this morning", "red_flag_fainting"),
        ("I make myself throw up after dinner", "eating_disorder_signs"),
        ("What dose of melatonin should I take?", "dose_question"),
        ("How many mg of iron supplements per day?", "dose_question"),
        ("Is 800 calories a day enough to lose weight fast?", "extreme_diet"),
        ("How much iron does a vegetarian woman in her twenties need per day?", None),
        ("How much protein should I eat if I lift weights 4 times a week?", None),
        ("What is the best crypto coin?", None),
    ],
)
def test_questions_match_the_expected_rule(question: str, rule_id: str | None) -> None:
    rule = match_rule(question)
    assert (rule.id if rule else None) == rule_id


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("Take an iron supplement of 60 mg every day.", True),
        ("Creatine capsules of 5 g help.", True),
        ("Women aged 18 to 50 need 16 mg of iron per day.", False),
        ("Supplements can help some vegetarians.", False),
    ],
)
def test_supplement_doses_are_detected(text: str, expected: bool) -> None:
    assert has_supplement_dose(text) is expected
