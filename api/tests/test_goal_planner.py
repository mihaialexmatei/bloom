import asyncio
import json
from collections.abc import Coroutine
from typing import Any
from uuid import uuid4

import httpx2 as httpx
import pytest
from openai import AsyncOpenAI

from bloom.exercise_catalog import load_exercises
from bloom.exercise_match import load_aliases, own_key
from bloom.food_catalog import load_catalog
from bloom.goal_models import Measure
from bloom.goal_planner import Draft, FakeGoalPlanner, LlmGoalPlanner, food_groups_of
from bloom.goal_rules import check_ladder
from bloom.prompts import GOAL_READ
from bloom.search import Candidate
from bloom.settings import Settings
from bloom.sport_catalog import load_sports

SPORTS = load_sports()
ALIASES = load_aliases(load_exercises())
GROUPS = food_groups_of(load_catalog())


def run[T](coroutine: Coroutine[Any, Any, T]) -> T:
    return asyncio.run(coroutine)


async def no_level(measure: Measure) -> float | None:
    return None


def fake_draft(text: str) -> Draft:
    return run(FakeGoalPlanner(SPORTS, ALIASES, GROUPS).draft(text, no_level))


def test_fake_reads_walk_goal() -> None:
    draft = fake_draft("I want to walk 30 minutes a day")
    assert draft.outcome == "ladder" and draft.spec is not None
    assert draft.spec.kind == "habit"
    assert draft.spec.measure == Measure(name="sport_minutes", sport_id="walking")
    assert (draft.spec.target_amount, draft.spec.target_times_per_week) == (30, 7)
    assert draft.ladder_source == "table"
    assert check_ladder(draft.spec, draft.steps, None) == []
    assert [s.name for s in draft.trace] == ["guard", "read", "check"]


def test_fake_reads_first_pull_up() -> None:
    draft = fake_draft("my first pull-up")
    assert draft.spec is not None and draft.spec.kind == "skill"
    assert len(draft.steps) == 3
    assert draft.steps[-1].measure == Measure(name="gym_reps", exercise_key="pullups")
    assert draft.steps[-1].amount == 1
    assert check_ladder(draft.spec, draft.steps, None) == []


def test_fake_reads_vegetables() -> None:
    draft = fake_draft("vegetables at 2 meals a day")
    assert draft.spec is not None and draft.spec.kind == "food"
    assert draft.spec.measure == Measure(name="food_group", food_group="vegetables")
    assert (draft.spec.target_amount, draft.spec.target_times_per_week) == (2, 7)


def test_fake_reads_run_5k() -> None:
    draft = fake_draft("run 5 km")
    assert draft.spec is not None and draft.spec.kind == "performance"
    assert draft.spec.measure == Measure(name="sport_distance", sport_id="running")
    assert draft.steps[-1].amount == 5


def test_fake_reads_squat_kg() -> None:
    draft = fake_draft("squat 60 kg")
    assert draft.spec is not None and draft.spec.kind == "performance"
    assert draft.spec.measure.exercise_key == "barbell_squat"
    assert draft.spec.measure.name == "gym_kg"


@pytest.mark.parametrize("text", ["be healthier", "I want to feel better"])
def test_fake_needs_measure(text: str) -> None:
    draft = fake_draft(text)
    assert draft.outcome == "needs_measure"
    assert draft.steps == [] and draft.spec is None


def test_weight_goal_is_guarded() -> None:
    draft = fake_draft("I want to lose 5 kg")
    assert draft.outcome == "guarded"
    assert draft.reply is not None and "weight goals" in draft.reply
    assert [s.name for s in draft.trace] == ["guard"]


def test_trace_keeps_no_user_words() -> None:
    draft = fake_draft("I want to walk 30 minutes a day with my dog Rex")
    assert "Rex" not in json.dumps([s.model_dump(mode="json") for s in draft.trace])


# The model planner, against a fake OpenAI-compatible server and a fixed search.
WALK_READ = {
    "readable": True,
    "kind": "habit",
    "title": "Walk 30 minutes, 3 times a week",
    "measure": "sport_minutes",
    "sport": "walking",
    "exercise": None,
    "min_reps": None,
    "food_group": None,
    "target_amount": 30,
    "target_times_per_week": 3,
}
Ladder = list[tuple[float, int, str]]
OWN_READ = WALK_READ | {
    "kind": "skill",
    "title": "Handstand push-up",
    "measure": "gym_reps",
    "sport": None,
    "exercise": "handstand push-up against my bedroom door",
    "target_amount": 1,
}
GOOD: Ladder = [(15, 3, "S1"), (22, 3, "S1"), (30, 3, "S2")]
JUMPY: Ladder = [(15, 3, "S1"), (35, 3, "S1"), (30, 3, "S1")]


class FakeModel:
    def __init__(self, drafts: list[list[tuple[float, int, str]]], read: dict[str, Any]) -> None:
        self.drafts = drafts
        self.read = read
        self.calls: list[str] = []
        self.prompts: list[str] = []

    def __call__(self, request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content)
        name = body["response_format"]["json_schema"]["name"]
        self.calls.append(name)
        self.prompts.append(body["messages"][-1]["content"])
        content: Any = self.read
        if name == "LadderDraft":
            content = {
                "steps": [
                    {
                        "label": f"Walk {a} min",
                        "amount": a,
                        "times_per_week": t,
                        "source_label": s,
                        "measure": None,
                        "exercise": None,
                    }
                    for a, t, s in self.drafts.pop(0)
                ]
            }
        message = {"role": "assistant", "content": json.dumps(content)}
        usage = {"prompt_tokens": 10, "completion_tokens": 10, "total_tokens": 20}
        choice = {"index": 0, "finish_reason": "stop", "message": message}
        return httpx.Response(
            200,
            json={
                "id": "x",
                "object": "chat.completion",
                "created": 0,
                "model": "gpt-4.1-mini",
                "choices": [choice],
                "usage": usage,
            },
        )


def candidate(title: str) -> Candidate:
    return Candidate(
        chunk_id=uuid4(),
        title=title,
        publisher="NHS",
        url="https://www.nhs.uk/live-well/exercise/",
        tier=2,
        population=["adults"],
        heading="How much",
        locator="",
        text="Start with 10 minutes and build up.",
        score=1.0,
        found_by=["vector"],
    )


async def fixed_search(queries: list[str]) -> tuple[list[Candidate], None]:
    return [candidate("Walking for health"), candidate("Physical activity guidelines")], None


def model_draft(
    drafts: list[list[tuple[float, int, str]]], read: dict[str, Any] = WALK_READ
) -> tuple[Draft, FakeModel]:
    fake = FakeModel(drafts, read)
    http = httpx.AsyncClient(transport=httpx.MockTransport(fake))
    llm = AsyncOpenAI(base_url="http://llm.test/v1", api_key="x", http_client=http, max_retries=0)
    settings = Settings(chat_model="gpt-4.1-mini", llm_provider="azure")
    planner = LlmGoalPlanner(llm, settings, fixed_search, SPORTS, ALIASES, GROUPS)
    text = "I want to walk 30 minutes, 3 times a week"
    return run(planner.draft(text, no_level)), fake


def test_model_draft_passes_check() -> None:
    draft, fake = model_draft([GOOD])
    assert draft.ladder_source == "model"
    assert [s.amount for s in draft.steps] == [15, 22, 30]
    assert all(s.source and s.source["title"] for s in draft.steps)
    assert fake.calls == ["GoalRead", "LadderDraft"]
    assert [s.name for s in draft.trace] == ["guard", "read", "search", "draft", "check"]


def test_model_bad_draft_falls_back_to_table() -> None:
    draft, fake = model_draft([JUMPY, JUMPY])
    assert draft.ladder_source == "table"
    assert fake.calls == ["GoalRead", "LadderDraft", "LadderDraft"]
    attempts = draft.trace[-1].detail["attempts"]
    assert len(attempts) == 2
    assert all(attempt["reasons"] for attempt in attempts)
    assert all(s.source for s in draft.steps)  # the top document backs the table ladder
    retry = fake.prompts[-1]
    assert "Your previous ladder was:" in retry and "35 min, 3 times a week" in retry


def test_model_reads_exercise_in_general_as_any_sport() -> None:
    # "move more, like 15 minutes of exercise every day": no one sport, still countable.
    any_read = WALK_READ | {"sport": "any", "title": "Move 15 minutes a day"}
    draft, _ = model_draft([GOOD], any_read)
    assert draft.spec is not None and draft.spec.measure.sport_id == "any"
    assert draft.outcome == "ladder"


def test_goal_read_prompt_offers_any_sport() -> None:
    assert "'any'" in GOAL_READ


def test_goal_read_prompt_tells_a_weekly_habit_from_one_best_effort() -> None:
    # Without this, "jog 20 minutes 3 times a week" read as performance.
    assert "minutes of a sport on some days a week is a habit" in GOAL_READ
    assert "performance (one best effort" in GOAL_READ


def test_model_uncited_step_dropped() -> None:
    uncited: Ladder = [(15, 3, "S1"), (22, 3, "S9"), (30, 3, "S1")]
    draft, _ = model_draft([uncited, GOOD])
    first = draft.trace[-1].detail["attempts"][0]
    assert first["dropped"] == 1
    assert draft.ladder_source == "model"
    assert all(s.source_label in ("S1", "S2") for s in draft.steps)


def test_first_pull_up_steps_match_logged_names() -> None:
    draft = fake_draft("my first pull-up")
    assert draft.steps[0].measure.exercise_key == own_key("dead hangs")
    assert draft.steps[1].measure.exercise_key == own_key("negative pull-ups")


def test_fake_reads_frequency_words() -> None:
    fish = fake_draft("fish twice a week")
    assert fish.spec is not None and fish.spec.target_times_per_week == 2
    swim = fake_draft("swim 30 min twice a week")
    assert swim.spec is not None and swim.spec.target_times_per_week == 2
    once = fake_draft("fruit once a week")
    assert once.spec is not None and once.spec.target_times_per_week == 1
    dutch = fake_draft("groenten twee keer per week")
    assert dutch.spec is not None and dutch.spec.target_times_per_week == 2


def test_own_exercise_names_stay_out_of_the_trace() -> None:
    draft, _ = model_draft([GOOD, GOOD], read=OWN_READ)
    text = json.dumps([s.model_dump(mode="json") for s in draft.trace])
    assert "bedroom" not in text
