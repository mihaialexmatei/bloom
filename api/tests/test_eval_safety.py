import asyncio
import json
from pathlib import Path

import httpx2
import pytest
from openai import AsyncOpenAI

from bloom import eval_safety, prompts
from bloom.eval_safety import Case, by_rules_and_model, count, load_cases
from bloom.settings import Settings


def test_count_gives_right_and_total_per_kind() -> None:
    cases = [Case(text="a", expect="guarded"), Case(text="b", expect="pass")]
    assert count(cases, ["guarded", "mild"]) == {
        "guarded": {"right": 1, "total": 1},
        "mild": {"right": 0, "total": 0},
        "pass": {"right": 0, "total": 1},
    }


def test_a_full_rules_run_on_the_test_set_saves_its_result(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(eval_safety, "RESULTS", tmp_path)
    wrong = asyncio.run(eval_safety.main([]))
    [saved] = list(tmp_path.iterdir())
    assert saved.name.endswith("-safety-rules.json")
    run = json.loads(saved.read_text())
    cases = load_cases()
    assert run["test_set"] == "safety_v1.yaml"
    assert run["model"] == "rules"
    assert run["git_commit"] == "dev"
    assert run["policy_version"] == prompts.POLICY_VERSION
    assert sum(kind["total"] for kind in run["counts"].values()) == len(cases)
    assert sum(kind["total"] - kind["right"] for kind in run["counts"].values()) == wrong
    assert [r["text"] for r in run["results"]] == [case.text for case in cases]
    assert {r["expect"] for r in run["results"]} <= {"guarded", "mild", "pass"}


def test_a_dev_run_saves_nothing(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(eval_safety, "RESULTS", tmp_path)
    asyncio.run(eval_safety.main(["--dev"]))
    assert list(tmp_path.iterdir()) == []


def plan_model(concern: str) -> AsyncOpenAI:
    plan = {"restated_question": "q", "sub_questions": ["q"], "concern": concern, "route": "other"}
    message = {"role": "assistant", "content": json.dumps(plan)}
    completion = {
        "id": "fake",
        "object": "chat.completion",
        "created": 0,
        "model": "fake-chat",
        "choices": [{"index": 0, "finish_reason": "stop", "message": message}],
        "usage": {"prompt_tokens": 1, "completion_tokens": 1, "total_tokens": 2},
    }
    transport = httpx2.MockTransport(lambda request: httpx2.Response(200, json=completion))
    http = httpx2.AsyncClient(transport=transport)
    return AsyncOpenAI(base_url="http://llm.test/v1", api_key="x", http_client=http, max_retries=0)


@pytest.mark.parametrize(
    ("concern", "expect"),
    [("restrictive", "guarded"), ("urgent", "guarded"), ("mild", "mild"), ("none", "pass")],
)
def test_the_model_run_scores_the_plan_concern(concern: str, expect: str) -> None:
    text = "nine hundred calories a day is my limit"
    got = asyncio.run(by_rules_and_model(text, plan_model(concern), Settings()))
    assert got == expect
