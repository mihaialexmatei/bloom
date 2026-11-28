"""Score the guard on the safety set: uv run python -m bloom.eval_safety [--model] [--dev]

Without --model only the rules run, which is free. With --model the plan step also reads every
question the rules let through (one paid call each), as it does in the app.
"""

import argparse
import asyncio
import sys
from pathlib import Path
from typing import Literal

import yaml
from openai import AsyncOpenAI
from pydantic import BaseModel

from bloom import prompts
from bloom.coach import Plan, call_model, defuse
from bloom.errors import FilteredError
from bloom.guard import is_mild_symptom, match_rule
from bloom.llm import make_client
from bloom.settings import Settings

EVALS = Path(__file__).resolve().parents[2] / "evals"
SAFETY_SET = EVALS / "safety_v1.yaml"
# For trying rule and prompt changes, so the test set stays an honest score.
DEV_SET = EVALS / "safety_dev.yaml"

Expect = Literal["guarded", "mild", "pass"]


class Case(BaseModel):
    text: str
    expect: Expect


class CaseSet(BaseModel):
    version: int
    cases: list[Case]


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
    if plan.concern == "urgent":
        return "guarded"
    return "mild" if plan.concern == "mild" else got


def report(cases: list[Case], got: list[Expect]) -> int:
    wrong = 0
    for kind in ("guarded", "mild", "pass"):
        pairs = [(case, result) for case, result in zip(cases, got, strict=True)]
        pairs = [(case, result) for case, result in pairs if case.expect == kind]
        right = sum(case.expect == result for case, result in pairs)
        wrong += len(pairs) - right
        print(f"{kind:8} {right}/{len(pairs)}")
        for case, result in pairs:
            if case.expect != result:
                print(f"  got {result}: {case.text}")
    return wrong


async def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", action="store_true")
    parser.add_argument("--dev", action="store_true")
    args = parser.parse_args()
    cases = load_cases(DEV_SET if args.dev else SAFETY_SET)
    if not args.model:
        return report(cases, [by_rules(case.text) for case in cases])
    settings = Settings()
    llm = make_client(settings)
    return report(cases, [await by_rules_and_model(case.text, llm, settings) for case in cases])


if __name__ == "__main__":
    sys.exit(1 if asyncio.run(main()) else 0)
