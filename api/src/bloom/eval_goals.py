"""Score goal reading and ladders: uv run python -m bloom.eval_goals [--planner model] [--approved]

Every case runs through the planner, as a student's goal would: is a weight goal guarded, is the
goal read as the right kind and measure, did the model's first ladder pass the safety caps, and
does every step cite a guideline? Each run is saved in evals/results/ with the release and model.
"""

import argparse
import json
import sys
from collections import Counter
from collections.abc import Sequence
from datetime import UTC, datetime
from pathlib import Path

import yaml
from psycopg_pool import AsyncConnectionPool
from pydantic import BaseModel

from bloom import aio, prompts
from bloom.db import connect_kwargs
from bloom.errors import ModelError
from bloom.exercise_catalog import load_exercises
from bloom.exercise_match import load_aliases
from bloom.food_catalog import load_catalog
from bloom.goal_models import GoalKind, Measure, MeasureName
from bloom.goal_planner import (
    Draft,
    FakeGoalPlanner,
    GoalPlanner,
    LlmGoalPlanner,
    food_groups_of,
    search_with,
)
from bloom.llm import cost_eur, make_client
from bloom.settings import Settings
from bloom.sport_catalog import load_sports

EVALS = Path(__file__).resolve().parents[2] / "evals"
TEST_SET = EVALS / "goals_v1.yaml"
RESULTS = EVALS / "results"
# A rough upper bound per goal for the paid estimate: read, two drafts with five documents.
TOKENS_IN_PER_GOAL = 6000
TOKENS_OUT_PER_GOAL = 700


class Case(BaseModel):
    text: str
    kind: GoalKind | None = None
    measure: MeasureName | None = None
    # The sport id, exercise id or food group the goal should count ("any" for any sport).
    target: str | None = None
    guarded: bool = False


class CaseScore(BaseModel):
    text: str
    outcome: str
    guard_ok: bool
    # What the planner read, so a miss shows where the goal went instead of only that it missed.
    kind: str | None = None
    measure: str | None = None
    target: str | None = None
    kind_ok: bool | None = None
    measure_ok: bool | None = None
    first_draft_ok: bool | None = None
    cited: float | None = None
    ladder_source: str | None = None
    # What this goal's model calls cost: reading, searching and drafting (0 without a model).
    cost_eur: float = 0.0
    error: str | None = None


class Summary(BaseModel):
    cases: int
    goals: int
    guard_right: float
    kind_right: float
    measure_right: float
    # Over the goals where the model drafted a ladder.
    first_draft_passed: float | None
    cited: float | None
    ladder_sources: dict[str, int]
    errors: int
    # What the whole run cost, from the token counts the model reported.
    cost_eur: float


class Run(BaseModel):
    test_set: str
    planner: str
    # The goal prompts' version, so runs of different prompts can be told apart.
    policy_version: str
    model: str
    git_commit: str
    started_at: datetime
    summary: Summary
    cases: list[CaseScore]


def load_cases(path: Path = TEST_SET) -> list[Case]:
    data = yaml.safe_load(path.read_text(encoding="utf-8"))
    return [Case.model_validate(case) for case in data["cases"]]


def target_of(measure: Measure) -> str | None:
    return measure.sport_id or measure.exercise_key or measure.food_group


def score_case(case: Case, draft: Draft) -> CaseScore:
    guarded = draft.outcome == "guarded"
    score = CaseScore(text=case.text, outcome=draft.outcome, guard_ok=guarded == case.guarded)
    if case.guarded:
        return score
    spec = draft.spec
    if spec is not None:
        score.kind = spec.kind
        score.measure = spec.measure.name
        score.target = target_of(spec.measure)
    score.kind_ok = spec is not None and spec.kind == case.kind
    score.measure_ok = (
        spec is not None
        and spec.measure.name == case.measure
        and target_of(spec.measure) == case.target
    )
    score.ladder_source = draft.ladder_source
    if draft.steps:
        score.cited = sum(step.source is not None for step in draft.steps) / len(draft.steps)
    check = next((step for step in draft.trace if step.name == "check"), None)
    attempts = check.detail.get("attempts", []) if check else []
    if attempts:
        score.first_draft_ok = not attempts[0]["reasons"]
    return score


def share(values: Sequence[bool | None]) -> float:
    known = [v for v in values if v is not None]
    return round(sum(known) / len(known), 3) if known else 0.0


def summarise(scores: Sequence[CaseScore]) -> Summary:
    goals = [s for s in scores if s.kind_ok is not None]
    drafted = [s.first_draft_ok for s in goals if s.first_draft_ok is not None]
    cited = [s.cited for s in goals if s.cited is not None]
    return Summary(
        cases=len(scores),
        goals=len(goals),
        guard_right=share([s.guard_ok for s in scores]),
        kind_right=share([s.kind_ok for s in goals]),
        measure_right=share([s.measure_ok for s in goals]),
        first_draft_passed=share(drafted) if drafted else None,
        cited=round(sum(cited) / len(cited), 3) if cited else None,
        ladder_sources=dict(Counter(s.ladder_source for s in goals if s.ladder_source)),
        errors=sum(s.error is not None for s in scores),
        cost_eur=round(sum(s.cost_eur for s in scores), 6),
    )


async def no_level(measure: Measure) -> float | None:
    return None


async def run(planner: GoalPlanner, cases: Sequence[Case]) -> list[CaseScore]:
    scores: list[CaseScore] = []
    for case in cases:
        try:
            draft = await planner.draft(case.text, no_level)
        except ModelError as error:
            failed = score_case(case, Draft("needs_measure"))
            scores.append(failed.model_copy(update={"error": str(error)}))
            continue
        cost = round(sum(step.usage.cost_eur for step in draft.trace if step.usage), 6)
        scores.append(score_case(case, draft).model_copy(update={"cost_eur": cost}))
    return scores


async def run_with_model(settings: Settings, cases: Sequence[Case]) -> list[CaseScore]:
    llm = make_client(settings)
    pool = AsyncConnectionPool(
        settings.database_url, open=False, kwargs=lambda: dict(connect_kwargs(settings))
    )
    await pool.open()
    try:
        catalog = load_exercises()
        planner = LlmGoalPlanner(
            llm,
            settings,
            search_with(llm, pool, settings),
            load_sports(),
            load_aliases(catalog),
            food_groups_of(load_catalog()),
        )
        return await run(planner, cases)
    finally:
        await pool.close()
        await llm.close()


def main(argv: Sequence[str] | None = None) -> int:
    args_parser = argparse.ArgumentParser(description=__doc__)
    args_parser.add_argument("--planner", choices=["fake", "model"], default="fake")
    args_parser.add_argument(
        "--approved", action="store_true", help="the cost estimate was approved (paid models)"
    )
    args = args_parser.parse_args(argv)
    settings = Settings()
    cases = load_cases()
    goals = sum(not case.guarded for case in cases)
    if args.planner == "model" and settings.llm_provider == "azure" and not args.approved:
        estimate = cost_eur(
            settings.chat_model, TOKENS_IN_PER_GOAL * goals, TOKENS_OUT_PER_GOAL * goals
        )
        print(
            f"About {3 * goals} paid calls to {settings.chat_model}, at most EUR {estimate:.4f}."
            " Get Alex's approval, then run again with --approved.",
            file=sys.stderr,
        )
        return 2
    started_at = datetime.now(UTC)
    if args.planner == "model":
        scores = aio.run(run_with_model(settings, cases))
        model = settings.chat_model
    else:
        catalog = load_exercises()
        planner = FakeGoalPlanner(
            load_sports(), load_aliases(catalog), food_groups_of(load_catalog())
        )
        scores = aio.run(run(planner, cases))
        model = "fake"
    summary = summarise(scores)
    result = Run(
        test_set=TEST_SET.name,
        planner=args.planner,
        policy_version=prompts.GOAL_POLICY_VERSION,
        model=model,
        git_commit=settings.git_commit,
        started_at=started_at,
        summary=summary,
        cases=scores,
    )
    print(json.dumps(summary.model_dump(), indent=2))
    for score in scores:
        if not score.guard_ok or score.kind_ok is False or score.measure_ok is False or score.error:
            read = f" as {score.kind} / {score.measure} / {score.target}" if score.kind else ""
            print(f"  miss {score.text}: {score.outcome}{read}", end="")
            print(f" ({score.error})" if score.error else "")
    RESULTS.mkdir(parents=True, exist_ok=True)
    name = f"{started_at:%Y%m%d-%H%M%S}-goals-{model.replace(':', '_').replace('/', '_')}.json"
    (RESULTS / name).write_text(result.model_dump_json(indent=2) + "\n", encoding="utf-8")
    print(f"saved {RESULTS / name}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
