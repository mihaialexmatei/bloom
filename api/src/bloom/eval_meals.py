"""Score a meal parser on the meal test set: uv run python -m bloom.eval_meals [--parser model]

Every case runs through the whole pipeline (parser, then the card), so the score is what a student
would see. Each run is saved in evals/results/ with the release and model it tested.
"""

import argparse
import json
import sys
import time
from collections.abc import Mapping, Sequence
from datetime import UTC, datetime
from pathlib import Path
from typing import Literal, Self

import yaml
from pydantic import BaseModel, model_validator

from bloom import aio
from bloom.errors import ModelError
from bloom.food_catalog import FoodItem, load_catalog
from bloom.llm import cost_eur, make_client
from bloom.meal_card import Lang, MealCard, build_card
from bloom.meal_parser import FakeMealParser, LlmMealParser, MealParser, system_prompt
from bloom.settings import Settings

EVALS = Path(__file__).resolve().parents[2] / "evals"
TEST_SET = EVALS / "meals_v1.yaml"
# For trying prompt changes. Its runs are printed, not saved.
DEV_SET = EVALS / "meals_dev.yaml"
RESULTS = EVALS / "results"
# Said grams count as right within 5 %, so 200 g read as 199 g still passes.
GRAMS_TOLERANCE = 0.05


class Case(BaseModel):
    text: str
    lang: Lang
    # One slot per expected food; "a|b" accepts either catalog id.
    foods: list[str] = []
    unknown: int = 0
    said: list[str] = []
    grams: dict[str, float] = {}

    @model_validator(mode="after")
    def amounts_name_expected_foods(self) -> Self:
        for slot in [*self.said, *self.grams]:
            if slot not in self.foods:
                raise ValueError(f"{self.text!r}: amount for {slot!r}, which is not in foods")
        return self


class CaseScore(BaseModel):
    text: str
    matched: int
    expected: int
    extra: list[str]
    missing: list[str]
    unknown_kept: int
    unknown_expected: int
    amounts_ok: int
    amounts_checked: int
    exact: bool
    duration_ms: int = 0
    error: str | None = None


class Summary(BaseModel):
    cases: int
    exact: int
    precision: float
    recall: float
    f1: float
    unknown_kept: float
    amounts: float
    errors: int
    mean_ms: int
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


def score_case(case: Case, card: MealCard) -> CaseScore:
    known = [item for item in card.items if item.catalog_id]
    unused = list(range(len(known)))
    found: dict[str, int] = {}
    for slot in case.foods:
        options = slot.split("|")
        match = next((i for i in unused if known[i].catalog_id in options), None)
        if match is not None:
            found[slot] = match
            unused.remove(match)
    amounts_ok = 0
    for slot in case.said:
        if slot in found and known[found[slot]].amount_source == "said":
            amounts_ok += 1
    for slot, grams in case.grams.items():
        got = known[found[slot]].grams if slot in found else None
        if got is not None and abs(got - grams) <= grams * GRAMS_TOLERANCE:
            amounts_ok += 1
    amounts_checked = len(case.said) + len(case.grams)
    unknown = len(card.items) - len(known)
    # Extra unknowns are not counted against the parser: keeping a food is never wrong.
    unknown_kept = min(unknown, case.unknown)
    extra = sorted(str(known[i].catalog_id) for i in unused)
    missing = [slot for slot in case.foods if slot not in found]
    return CaseScore(
        text=case.text,
        matched=len(found),
        expected=len(case.foods),
        extra=extra,
        missing=missing,
        unknown_kept=unknown_kept,
        unknown_expected=case.unknown,
        amounts_ok=amounts_ok,
        amounts_checked=amounts_checked,
        exact=not missing
        and not extra
        and unknown_kept == case.unknown
        and amounts_ok == amounts_checked,
    )


def summarize(scores: Sequence[CaseScore], cost: float) -> Summary:
    matched = sum(score.matched for score in scores)
    expected = sum(score.expected for score in scores)
    found = matched + sum(len(score.extra) for score in scores)
    precision = matched / found if found else 1.0
    recall = matched / expected if expected else 1.0
    f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
    unknown_expected = sum(score.unknown_expected for score in scores)
    checked = sum(score.amounts_checked for score in scores)
    return Summary(
        cases=len(scores),
        exact=sum(score.exact for score in scores),
        precision=round(precision, 3),
        recall=round(recall, 3),
        f1=round(f1, 3),
        unknown_kept=round(
            sum(score.unknown_kept for score in scores) / unknown_expected
            if unknown_expected
            else 1.0,
            3,
        ),
        amounts=round(sum(score.amounts_ok for score in scores) / checked if checked else 1.0, 3),
        errors=sum(score.error is not None for score in scores),
        mean_ms=round(sum(score.duration_ms for score in scores) / len(scores)) if scores else 0,
        cost_eur=round(cost, 6),
    )


class Scored(BaseModel):
    summary: Summary
    cases: list[CaseScore]


async def run(parser: MealParser, cases: Sequence[Case], catalog: Mapping[str, FoodItem]) -> Scored:
    foods = list(catalog.values())
    scores: list[CaseScore] = []
    cost = 0.0
    for case in cases:
        started = time.perf_counter()
        try:
            result = await parser.parse(case.text, foods)
        except ModelError as error:
            empty = score_case(case, MealCard(title="", line=None, line_rule=None, items=[]))
            scores.append(empty.model_copy(update={"error": str(error), "exact": False}))
            continue
        score = score_case(case, build_card(result.meal, catalog, case.lang))
        duration_ms = round((time.perf_counter() - started) * 1000)
        scores.append(score.model_copy(update={"duration_ms": duration_ms}))
        if result.usage:
            cost += result.usage.cost_eur
    return Scored(summary=summarize(scores, cost), cases=scores)


def estimate_eur(settings: Settings, cases: Sequence[Case], catalog: Sequence[FoodItem]) -> float:
    # About 4 characters per token; the answer is a short JSON list.
    tokens_in = sum(len(system_prompt(catalog)) + len(case.text) for case in cases) // 4
    return cost_eur(settings.chat_model, tokens_in, 150 * len(cases))


def main(argv: Sequence[str] | None = None) -> int:
    parser_arg = argparse.ArgumentParser(description=__doc__)
    parser_arg.add_argument("--parser", choices=["fake", "model"], default="fake")
    parser_arg.add_argument("--set", choices=["test", "dev"], default="test")
    parser_arg.add_argument("--only", type=int, help="run only the first N cases")
    parser_arg.add_argument(
        "--approved", action="store_true", help="the cost estimate was approved (paid models)"
    )
    args = parser_arg.parse_args(argv)
    settings = Settings()
    catalog = {item.id: item for item in load_catalog()}
    test_set = DEV_SET if args.set == "dev" else TEST_SET
    cases = load_cases(test_set)[: args.only]
    kind: Literal["fake", "model"] = args.parser
    if kind == "model" and settings.llm_provider == "azure" and not args.approved:
        estimate = estimate_eur(settings, cases, list(catalog.values()))
        print(
            f"{len(cases)} paid calls to {settings.chat_model}, about EUR {estimate:.4f}."
            " Get Alex's approval, then run again with --approved.",
            file=sys.stderr,
        )
        return 2
    parser: MealParser = (
        LlmMealParser(make_client(settings), settings) if kind == "model" else FakeMealParser()
    )
    model = settings.chat_model if kind == "model" else "fake"
    started_at = datetime.now(UTC)
    scored = aio.run(run(parser, cases, catalog))
    result = Run(
        test_set=test_set.name,
        parser=kind,
        model=model,
        git_commit=settings.git_commit,
        started_at=started_at,
        summary=scored.summary,
        cases=scored.cases,
    )
    print(json.dumps(scored.summary.model_dump(), indent=2))
    for score in scored.cases:
        if not score.exact:
            print(f"  miss {score.text}: missing {score.missing}, extra {score.extra}", end="")
            print(f", unknown {score.unknown_kept}/{score.unknown_expected}", end="")
            print(f", amounts {score.amounts_ok}/{score.amounts_checked}", end="")
            print(f" ({score.error})" if score.error else "")
    if test_set == TEST_SET:
        RESULTS.mkdir(parents=True, exist_ok=True)
        name = f"{started_at:%Y%m%d-%H%M%S}-{model.replace(':', '_').replace('/', '_')}.json"
        (RESULTS / name).write_text(result.model_dump_json(indent=2) + "\n", encoding="utf-8")
        print(f"saved {RESULTS / name}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
