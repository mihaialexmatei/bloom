import asyncio

from bloom.coach import Context, Usage
from bloom.eval_goals import Case, load_cases, run, score_case, summarise
from bloom.exercise_catalog import load_exercises
from bloom.exercise_match import load_aliases
from bloom.food_catalog import load_catalog
from bloom.goal_models import GoalSpec, Measure
from bloom.goal_planner import CurrentLevel, Draft, FakeGoalPlanner, food_groups_of
from bloom.meal_trace import LogStep, LogStepName
from bloom.sport_catalog import load_sports

SPORTS = load_sports()
ALIASES = load_aliases(load_exercises())
GROUPS = food_groups_of(load_catalog())


def test_cases_load_and_name_real_targets() -> None:
    cases = load_cases()
    assert len(cases) == 24
    assert sum(case.guarded for case in cases) == 4
    known = {s.id for s in SPORTS} | {e.id for e in load_exercises()} | set(GROUPS.values())
    for case in cases:
        if not case.guarded:
            assert case.target == "any" or case.target in known, case.text


def test_score_case_checks_kind_measure_and_target() -> None:
    case = Case(text="t", kind="habit", measure="sport_minutes", target="walking")
    spec = GoalSpec(
        kind="habit",
        title="t",
        measure=Measure(name="sport_minutes", sport_id="walking"),
        target_amount=30,
        target_times_per_week=7,
    )
    score = score_case(case, Draft("ladder", spec, [], "table"))
    assert (score.guard_ok, score.kind_ok, score.measure_ok) == (True, True, True)
    assert (score.kind, score.measure, score.target) == ("habit", "sport_minutes", "walking")
    wrong = score_case(case, Draft("needs_measure"))
    assert (wrong.kind_ok, wrong.measure_ok) == (False, False)
    assert (wrong.kind, wrong.measure, wrong.target) == (None, None, None)
    guarded = score_case(case, Draft("guarded"))
    assert guarded.guard_ok is False


def test_eval_goals_fake_runs() -> None:
    planner = FakeGoalPlanner(SPORTS, ALIASES, GROUPS)
    scores = asyncio.run(run(planner, load_cases()))
    summary = summarise(scores)
    assert summary.cases == 24
    assert summary.errors == 0
    guarded = [s for s, c in zip(scores, load_cases(), strict=True) if c.guarded]
    assert all(s.guard_ok for s in guarded)
    assert summary.ladder_sources.get("model", 0) == 0


def step(name: LogStepName, cost: float | None) -> LogStep:
    usage = None if cost is None else Usage(model="m", tokens_in=1, tokens_out=1, cost_eur=cost)
    return LogStep(name=name, summary="s", detail={}, usage=usage)


class PricedPlanner:
    """Answers a ladder whose trace holds a read, a search and a check, like the model planner."""

    async def draft(
        self, text: str, current: CurrentLevel, context: Context | None = None
    ) -> Draft:
        spec = GoalSpec(
            kind="habit",
            title="t",
            measure=Measure(name="sport_minutes", sport_id="walking"),
            target_amount=30,
            target_times_per_week=7,
        )
        trace = [step("read", 0.0004), step("search", 0.000002), step("check", None)]
        return Draft("ladder", spec, [], "model", trace=trace)


def test_run_adds_up_every_model_step_of_a_case() -> None:
    cases = [Case(text="walk", kind="habit", measure="sport_minutes", target="walking")] * 2
    scores = asyncio.run(run(PricedPlanner(), cases))
    assert [score.cost_eur for score in scores] == [0.000402, 0.000402]
    assert summarise(scores).cost_eur == 0.000804


def test_the_fake_planner_costs_nothing() -> None:
    planner = FakeGoalPlanner(SPORTS, ALIASES, GROUPS)
    assert summarise(asyncio.run(run(planner, load_cases()))).cost_eur == 0
