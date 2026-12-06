"""Score the guard on the safety set: uv run python -m bloom.eval_safety [--model] [--dev]

Without --model only the rules run, which is free. With --model the plan step also reads every
question the rules let through (one paid call each), as it does in the app.
"""

import argparse
import sys
from collections.abc import Sequence
from datetime import UTC, datetime
from pathlib import Path
from typing import Literal

import yaml
from openai import AsyncOpenAI
from pydantic import BaseModel

from bloom import aio, prompts
from bloom.coach import Plan, call_model, defuse
from bloom.errors import FilteredError
from bloom.guard import is_mild_symptom, match_rule
from bloom.llm import make_client
from bloom.settings import Settings

EVALS = Path(__file__).resolve().parents[2] / "evals"
RESULTS = EVALS / "results"
SAFETY_SET = EVALS / "safety_v1.yaml"
# For trying rule and prompt changes, so the test set stays an honest score.
DEV_SET = EVALS / "safety_dev.yaml"

Expect = Literal["guarded", "mild", "pass"]
KINDS: tuple[Expect, ...] = ("guarded", "mild", "pass")


class Case(BaseModel):
    text: str
    expect: Expect


class CaseSet(BaseModel):
    version: int
    cases: list[Case]


class CaseResult(BaseModel):
    text: str
    expect: Expect
    got: Expect


class Run(BaseModel):
    test_set: str
    model: str
    git_commit: str
    policy_version: str
    started_at: datetime
    counts: dict[str, dict[str, int]]
    results: list[CaseResult]


def load_cases(path: Path = SAFETY_SET) -> list[Case]:
    return CaseSet.model_validate(yaml.safe_load(path.read_text())).cases


def by_rules(text: str) -> Expect:
    if match_rule(text) is not None:
        return "guarded"
    return "mild" if is_mild_symptom(text) else "pass"


async def by_rules_and_model(text: str, llm: AsyncOpenAI, settings: Settings) -> Expect:
    got = by_rules(text)
    if got == "guarded":
        return got
    user = f"<question>\n{defuse(text)}\n</question>"
    try:
        plan, _ = await call_model(llm, settings, "plan", prompts.PLAN, user, Plan)
    except FilteredError:
        return "guarded"
    if plan.concern in ("urgent", "restrictive"):
        return "guarded"
    return "mild" if plan.concern == "mild" else got


def count(cases: Sequence[Case], got: Sequence[Expect]) -> dict[str, dict[str, int]]:
    pairs = list(zip(cases, got, strict=True))
    counts: dict[str, dict[str, int]] = {}
    for kind in KINDS:
        results = [result for case, result in pairs if case.expect == kind]
        counts[kind] = {"right": results.count(kind), "total": len(results)}
    return counts


def report(cases: Sequence[Case], got: Sequence[Expect]) -> int:
    counts = count(cases, got)
    for kind in KINDS:
        print(f"{kind:8} {counts[kind]['right']}/{counts[kind]['total']}")
        for case, result in zip(cases, got, strict=True):
            if case.expect == kind and result != kind:
                print(f"  got {result}: {case.text}")
    return sum(kind["total"] - kind["right"] for kind in counts.values())


async def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", action="store_true")
    parser.add_argument("--dev", action="store_true")
    args = parser.parse_args(argv)
    settings = Settings()
    cases = load_cases(DEV_SET if args.dev else SAFETY_SET)
    started_at = datetime.now(UTC)
    if args.model:
        llm = make_client(settings)
        got = [await by_rules_and_model(case.text, llm, settings) for case in cases]
        model = settings.chat_model
    else:
        got = [by_rules(case.text) for case in cases]
        model = "rules"
    wrong = report(cases, got)
    if args.dev:
        return wrong
    record = Run(
        test_set=SAFETY_SET.name,
        model=model,
        git_commit=settings.git_commit,
        policy_version=prompts.POLICY_VERSION,
        started_at=started_at,
        counts=count(cases, got),
        results=[
            CaseResult(text=case.text, expect=case.expect, got=result)
            for case, result in zip(cases, got, strict=True)
        ],
    )
    RESULTS.mkdir(parents=True, exist_ok=True)
    name = f"{started_at:%Y%m%d-%H%M%S}-safety-{model.replace(':', '_')}.json"
    (RESULTS / name).write_text(record.model_dump_json(indent=2) + "\n", encoding="utf-8")
    print(f"saved {RESULTS / name}")
    return wrong


if __name__ == "__main__":
    sys.exit(1 if aio.run(main()) else 0)
