import asyncio
import time
from uuid import uuid4

import pytest

from bloom.coach import Phase, Usage
from bloom.review_agent import (
    FakeReviewAgent,
    ReviewResult,
    ReviewTools,
    draft_step,
    template_summary,
    tool_step,
)
from bloom.review_checks import check_draft
from bloom.review_models import Fact, Idea, ReviewDraft
from bloom.search import Candidate

GOAL = uuid4()
EMPTY = {
    "sessions": [
        Fact(id="gym.workouts", value=0, label="gym workouts"),
        Fact(id="gym.pain", value=0, label="pain"),
        Fact(id="sport.sessions", value=0, label="sport sessions"),
        Fact(id="sport.minutes", value=0, label="sport minutes"),
    ],
    "intake": [
        Fact(id="meals.days_logged", value=0, label="days with a meal"),
        Fact(id="meals.protein_g_per_day", value=0, label="protein"),
        Fact(id="meals.group_days.vegetables", value=0, label="days with vegetables"),
        Fact(id="meals.group_days.fruit", value=0, label="days with fruit"),
        Fact(id="meals.group_days.legumes", value=0, label="days with legumes"),
    ],
    "goals": [],
}
BUSY = {
    "sessions": [
        Fact(id="gym.workouts", value=3, label="gym workouts"),
        Fact(id="gym.pain", value=0, label="pain"),
        Fact(id="sport.sessions", value=2, label="sport sessions"),
        Fact(id="sport.minutes", value=75, label="sport minutes"),
        Fact(
            id="gym.hard_in_a_row.barbell_squat",
            value=2,
            label="Barbell Squat: latest sessions rated hard or too much in a row",
        ),
    ],
    "intake": [
        Fact(id="meals.days_logged", value=5, label="days with a meal"),
        Fact(id="meals.protein_g_per_day", value=62.5, label="protein"),
        Fact(id="meals.group_days.vegetables", value=4, label="days with vegetables"),
        Fact(id="meals.group_days.fruit", value=3, label="days with fruit"),
        Fact(id="meals.group_days.legumes", value=1, label="days with legumes"),
    ],
    "goals": [
        Fact(id=f"goal.{GOAL}.done", value=3, label="days that met the goal 'Walk'"),
        Fact(id=f"goal.{GOAL}.needed", value=3, label="days the goal 'Walk' asks for"),
        Fact(id="goals.active", value=1, label="active goals"),
        Fact(id="goals.met", value=1, label="goals met"),
    ],
}


def tools(facts: dict[str, list[Fact]], phase: Phase | None = None) -> ReviewTools:
    async def give(name: str) -> list[Fact]:
        return facts[name]

    async def search(queries: list[str]) -> tuple[list[Candidate], Usage | None]:
        raise AssertionError("the fake agent never searches")

    return ReviewTools(
        sessions=lambda: give("sessions"),
        intake=lambda: give("intake"),
        goals=lambda: give("goals"),
        search=search,
        cycle_phase=phase,
    )


def review(facts: dict[str, list[Fact]], phase: Phase | None = None) -> ReviewResult:
    return asyncio.run(FakeReviewAgent().review(tools(facts, phase)))


def tool_names(result: ReviewResult) -> list[str]:
    return [s.detail["tool"] for s in result.trace if s.name == "tool"]


def test_fake_calls_tools_in_order() -> None:
    result = review(BUSY)
    assert tool_names(result) == ["get_week_sessions", "get_intake_summary", "get_goal_progress"]
    assert [s.name for s in result.trace][-3:] == ["facts", "draft", "check"]


def test_fake_registers_cycle_only_when_sent() -> None:
    result = review(BUSY, phase="luteal")
    assert tool_names(result)[-1] == "get_cycle_phase"
    assert any(f.id == "cycle.phase" for f in result.facts)


def test_fake_lighter_idea_after_two_hard() -> None:
    lighter = [i for i in review(BUSY).draft.ideas if i.kind == "lighter"]
    assert len(lighter) == 1
    assert lighter[0].exercise_key == "barbell_squat"
    assert "Barbell Squat" in lighter[0].text
    assert lighter[0].source_label == "gym.hard_in_a_row.barbell_squat"


def test_fake_busy_week_ideas() -> None:
    ideas = review(BUSY).draft.ideas
    assert [i.kind for i in ideas] == ["lighter", "keep", "food"]
    assert ideas[1].goal_id == GOAL
    assert ideas[2].source_label == "meals.group_days.legumes"


def test_fake_empty_week() -> None:
    result = review(EMPTY)
    assert "quiet week" in result.draft.summary
    assert len(result.draft.ideas) <= 1


def test_fake_draft_passes_checks() -> None:
    for facts in (EMPTY, BUSY):
        result = review(facts)
        assert result.trace[-1].detail["results"] == []
        assert check_draft(result.draft, result.facts, set()) == []
        assert not result.fallback


def test_template_summary_uses_only_facts() -> None:
    facts = [f for group in BUSY.values() for f in group]
    summary = template_summary(facts)
    assert "3 gym workouts" in summary
    assert "75 minutes" in summary
    assert summary.count(".") <= 4


def test_trace_holds_no_goal_titles_or_summary() -> None:
    result = review(BUSY)
    assert "Walk" not in str([s.detail for s in result.trace])


def test_draft_step_hides_unknown_labels() -> None:
    ideas = [
        Idea(kind="food", area="food", text="Beans", source_label="S1"),
        Idea(kind="keep", area="goal", text="Keep", source_label="Walk with Lisa"),
        Idea(
            kind="lighter", area="gym", text="Lighter", source_label="gym.hard_in_a_row.own:my lift"
        ),
    ]
    known = {"S1", "gym.hard_in_a_row.own:my lift"}
    step = draft_step(ReviewDraft(summary="x", ideas=ideas), "model", time.perf_counter(), known)
    labels = [i["source_label"] for i in step.detail["ideas"]]
    assert labels == ["S1", "unknown", "gym.hard_in_a_row.own"]


def test_search_args_hold_no_query() -> None:
    step = tool_step("search_guidelines", {"query": "walk with Lisa"}, [], time.perf_counter())
    assert step.detail["args"] == {"query_chars": 14}


@pytest.mark.parametrize("name", ["Pull up", "Push up", "Heavy squats"])
def test_the_name_of_an_exercise_does_not_drop_the_lighter_idea(name: str) -> None:
    hard = Fact(id="gym.hard_in_a_row.own", value=2, label=f"{name}: rated hard in a row")
    result = review({**BUSY, "sessions": [*BUSY["sessions"][:4], hard]})
    assert [i.kind for i in result.draft.ideas][0] == "lighter"
    assert not result.fallback
