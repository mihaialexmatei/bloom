import asyncio
import base64
import json
from typing import Any

import httpx2
import pytest
from openai import AsyncOpenAI

from bloom.errors import ModelError
from bloom.meal_card import MAX_GRAMS, MAX_ITEMS
from bloom.photo_parser import (
    PHOTO_PROMPT,
    FakePhotoParser,
    LlmPhotoParser,
    PhotoFood,
    cleaned,
)
from bloom.settings import Settings

IMAGE = b"\x89PNG not really an image"


def test_cleaned_drops_blank_and_merges_duplicates() -> None:
    foods = [
        PhotoFood(name="  rice ", grams=100),
        PhotoFood(name="   ", grams=50),
        PhotoFood(name="rice", grams=50),
        PhotoFood(name="egg", grams=None),
        PhotoFood(name="egg", grams=60),
        PhotoFood(name="salad", grams=None),
        PhotoFood(name="salad", grams=None),
    ]
    assert cleaned(foods) == [
        PhotoFood(name="rice", grams=150),
        PhotoFood(name="egg", grams=60),
        PhotoFood(name="salad", grams=None),
    ]


def test_cleaned_fixes_impossible_grams() -> None:
    foods = [
        PhotoFood(name="a", grams=0),
        PhotoFood(name="b", grams=-5),
        PhotoFood(name="c", grams=99999),
    ]
    assert [food.grams for food in cleaned(foods)] == [None, None, MAX_GRAMS]


def test_cleaned_keeps_at_most_max_items() -> None:
    foods = [PhotoFood(name=f"food {n}", grams=10) for n in range(MAX_ITEMS + 5)]
    assert len(cleaned(foods)) == MAX_ITEMS


def test_fake_parser_gives_a_plate() -> None:
    result = asyncio.run(FakePhotoParser().parse(IMAGE, "image/jpeg"))
    assert [(food.name, food.grams) for food in result.foods] == [
        ("white rice", 150),
        ("grilled chicken", 120),
        ("broccoli", 80),
    ]
    assert result.usage is None


def run_vision(respond: Any) -> Any:
    async def go() -> Any:
        http = httpx2.AsyncClient(transport=httpx2.MockTransport(respond))
        async with AsyncOpenAI(base_url="http://llm.test/v1", api_key="x", http_client=http) as c:
            return await LlmPhotoParser(c, Settings()).parse(IMAGE, "image/jpeg")

    return asyncio.run(go())


def test_vision_call_sends_only_image_and_prompt() -> None:
    requests: list[dict[str, Any]] = []
    content = json.dumps({"foods": [{"name": "rice", "grams": 120}]})

    def respond(request: httpx2.Request) -> httpx2.Response:
        requests.append(json.loads(request.content))
        message = {"role": "assistant", "content": content}
        body = {
            "id": "x",
            "object": "chat.completion",
            "created": 0,
            "model": "qwen2.5vl",
            "choices": [{"index": 0, "finish_reason": "stop", "message": message}],
            "usage": {"prompt_tokens": 300, "completion_tokens": 20, "total_tokens": 320},
        }
        return httpx2.Response(200, json=body)

    result = run_vision(respond)
    assert [(food.name, food.grams) for food in result.foods] == [("rice", 120)]
    assert result.usage is not None
    assert result.usage.model == "qwen2.5vl"
    assert result.usage.tokens_in == 300
    (request,) = requests
    assert request["model"] == "qwen2.5vl"
    assert "reasoning_effort" not in request
    url = "data:image/jpeg;base64," + base64.b64encode(IMAGE).decode()
    assert request["messages"] == [
        {"role": "system", "content": PHOTO_PROMPT},
        {
            "role": "user",
            "content": [{"type": "image_url", "image_url": {"url": url, "detail": "low"}}],
        },
    ]


def test_an_unreachable_model_is_a_model_error_without_the_image() -> None:
    def respond(request: httpx2.Request) -> httpx2.Response:
        raise httpx2.ConnectError("down", request=request)

    with pytest.raises(ModelError) as error:
        run_vision(respond)
    assert "APIConnectionError" in str(error.value)
    assert base64.b64encode(IMAGE).decode() not in str(error.value)


def test_the_vision_call_is_not_retried() -> None:
    calls: list[int] = []

    def respond(request: httpx2.Request) -> httpx2.Response:
        calls.append(1)
        return httpx2.Response(500, json={"error": {"message": "busy"}})

    with pytest.raises(ModelError):
        run_vision(respond)
    assert len(calls) == 1
