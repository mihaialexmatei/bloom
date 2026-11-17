import asyncio

import pytest

from bloom.eval_meals import DEV_SET, Case, load_cases, main, run, score_case
from bloom.food_catalog import load_catalog
from bloom.meal_card import MealCard, ParsedFood, ParsedMeal, build_card
from bloom.meal_parser import FakeMealParser

CATALOG = {item.id: item for item in load_catalog()}


def card(*foods: ParsedFood) -> MealCard:
    return build_card(ParsedMeal(foods=list(foods)), CATALOG, "en")


def test_the_test_set_is_valid() -> None:
    cases = load_cases()
    assert len(cases) == 50
    assert len({case.text for case in cases}) == 50
    assert {case.lang for case in cases} == {"en", "nl"}
    for case in cases:
        for slot in case.foods:
            assert all(food_id in CATALOG for food_id in slot.split("|")), (case.text, slot)


def test_the_dev_set_is_valid_and_separate() -> None:
    dev = load_cases(DEV_SET)
    assert len(dev) >= 10
    # Prompt changes are tried on the dev set only, so the test set stays an honest score.
    assert not {case.text for case in dev} & {case.text for case in load_cases()}
    for case in dev:
        for slot in case.foods:
            assert all(food_id in CATALOG for food_id in slot.split("|")), (case.text, slot)


def test_a_slot_is_matched_by_any_of_its_foods() -> None:
    case = Case(text="rice with salmon", lang="en", foods=["white_rice|brown_rice", "salmon"])
    score = score_case(
        case,
        card(
            ParsedFood(words="rice", catalog_id="brown_rice"),
            ParsedFood(words="salmon", catalog_id="salmon"),
        ),
    )
    assert (score.matched, score.expected, score.extra) == (2, 2, [])
    assert score.exact


def test_extra_and_missing_foods_are_counted() -> None:
    case = Case(text="pasta and kapsalon", lang="en", foods=["pasta", "salmon"], unknown=1)
    score = score_case(
        case,
        card(
            ParsedFood(words="pasta", catalog_id="pasta"),
            ParsedFood(words="pasta", catalog_id="pasta"),
            ParsedFood(words="cola", catalog_id="soft_drink"),
        ),
    )
    assert (score.matched, score.expected) == (1, 2)
    assert score.extra == ["pasta", "soft_drink"]
    assert (score.unknown_kept, score.unknown_expected) == (0, 1)
    assert not score.exact


def test_an_unknown_food_counts_when_kept() -> None:
    case = Case(text="kapsalon", lang="nl", unknown=1)
    score = score_case(case, card(ParsedFood(words="kapsalon")))
    assert (score.unknown_kept, score.unknown_expected) == (1, 1)
    assert score.exact


def test_said_amounts_are_checked() -> None:
    case = Case(
        text="200 g rice and two eggs",
        lang="en",
        foods=["white_rice|brown_rice", "eggs"],
        said=["eggs"],
        grams={"white_rice|brown_rice": 200},
    )
    right = score_case(
        case,
        card(
            ParsedFood(words="rice", catalog_id="white_rice", grams=200),
            ParsedFood(words="eggs", catalog_id="eggs", count=2),
        ),
    )
    assert (right.amounts_ok, right.amounts_checked) == (2, 2)
    wrong = score_case(
        case,
        card(
            ParsedFood(words="rice", catalog_id="white_rice"),
            ParsedFood(words="eggs", catalog_id="eggs"),
        ),
    )
    assert (wrong.amounts_ok, wrong.amounts_checked) == (0, 2)
    assert not wrong.exact


def test_amounts_must_name_an_expected_food() -> None:
    with pytest.raises(ValueError):
        Case(text="x", lang="en", foods=["pasta"], said=["salmon"])


def test_a_run_with_the_fake_parser_gives_a_summary() -> None:
    result = asyncio.run(run(FakeMealParser(), load_cases(), CATALOG))
    summary = result.summary
    assert summary.cases == 50
    assert summary.errors == 0
    assert 0 < summary.recall < 1
    assert 0 < summary.precision <= 1
    assert summary.cost_eur == 0


def test_a_paid_run_needs_approval(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("BLOOM_LLM_PROVIDER", "azure")
    monkeypatch.setenv("BLOOM_CHAT_MODEL", "gpt-4.1-mini")
    # Refuses before any model call, so no endpoint is needed.
    assert main(["--parser", "model"]) == 2
