import asyncio
import json
from typing import Any

import httpx2
import pytest
from openai import AsyncOpenAI

from bloom.errors import ModelError
from bloom.settings import Settings
from bloom.sport_card import ParsedActivity
from bloom.sport_catalog import load_sports
from bloom.sport_parser import FakeSportParser, LlmSportParser, system_prompt

SPORTS = load_sports()


def fake(text: str) -> list[ParsedActivity]:
    return asyncio.run(FakeSportParser().parse(text, SPORTS)).session.activities


def test_fake_parser_reads_sport_minutes_and_intensity() -> None:
    [activity] = fake("football match, 45 min, hard")
    assert activity.sport_id == "football"
    assert activity.duration_min == 45
    assert activity.intensity == "vigorous"


def test_fake_parser_reads_hours_and_dutch() -> None:
    [activity] = fake("1,5 uur rustig zwemmen")
    assert (activity.sport_id, activity.duration_min, activity.intensity) == (
        "swimming",
        90,
        "light",
    )


@pytest.mark.parametrize(
    ("text", "minutes"),
    [
        ("football for an hour, pretty hard", 60),
        ("one hour of tennis", 60),
        ("een uur voetbal", 60),
        ("half an hour of yoga", 30),
        ("een half uur yoga", 30),
        ("anderhalf uur zwemmen", 90),
    ],
)
def test_fake_parser_reads_hours_in_words(text: str, minutes: int) -> None:
    [activity] = fake(text)
    assert activity.sport_id is not None
    assert activity.duration_min == minutes


def test_fake_parser_splits_activities() -> None:
    activities = fake("ran 20 min and then yoga")
    assert [a.sport_id for a in activities] == [None, "yoga"]
    assert activities[0].duration_min == 20


def test_fake_parser_prefers_the_longest_name() -> None:
    [activity] = fake("beach volley 60 min")
    assert activity.sport_id == "beach_volleyball"


def test_fake_parser_leaves_unknown_sport_unmatched() -> None:
    [activity] = fake("kitesurfing for 2 hours")
    assert activity.sport_id is None
    assert activity.duration_min == 120


def test_prompt_lists_every_sport_and_forbids_numbers() -> None:
    system = system_prompt(SPORTS)
    assert all(sport.id in system for sport in SPORTS)
    assert "never give calories" in system.lower()


def model_parser(answer: dict[str, Any] | None) -> LlmSportParser:
    def respond(request: httpx2.Request) -> httpx2.Response:
        if answer is None:
            return httpx2.Response(500, json={"error": {"message": "model crashed"}})
        message = {"role": "assistant", "content": json.dumps(answer)}
        return httpx2.Response(
            200,
            json={
                "id": "fake",
                "object": "chat.completion",
                "created": 0,
                "model": "fake-chat",
                "choices": [{"index": 0, "finish_reason": "stop", "message": message}],
                "usage": {"prompt_tokens": 800, "completion_tokens": 60, "total_tokens": 860},
            },
        )

    http = httpx2.AsyncClient(transport=httpx2.MockTransport(respond))
    llm = AsyncOpenAI(base_url="http://llm.test/v1", api_key="x", http_client=http, max_retries=0)
    return LlmSportParser(llm, Settings(llm_provider="azure", chat_model="gpt-4.1-mini"))


def test_model_parser_reads_the_answer_and_drops_impossible_minutes() -> None:
    answer = {
        "activities": [
            {
                "words": "football",
                "sport_id": "football",
                "duration_min": 45,
                "intensity": "vigorous",
            },
            {"words": "yoga", "sport_id": "yoga", "duration_min": 0, "intensity": None},
            {"words": "walk", "sport_id": "walking", "duration_min": 5000, "intensity": None},
        ]
    }
    result = asyncio.run(model_parser(answer).parse("football 45 min hard, yoga", SPORTS))
    minutes = [a.duration_min for a in result.session.activities]
    assert minutes == [45, None, None]
    assert result.usage is not None
    assert result.usage.tokens_in == 800


def test_model_failure_is_a_model_error() -> None:
    with pytest.raises(ModelError):
        asyncio.run(model_parser(None).parse("football", SPORTS))
