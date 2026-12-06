import asyncio
import json
from typing import Any

import httpx2
import pytest
from openai import AsyncOpenAI

from bloom.errors import BloomError
from bloom.llm import BATCH_SIZE, embed, make_client
from bloom.settings import Settings

# openai talks HTTP through httpx2, so the fake server is an httpx2 transport.


def embed_with(
    size: int, texts: list[str]
) -> tuple[tuple[list[list[float]], int], list[dict[str, Any]]]:
    requests: list[dict[str, Any]] = []

    def respond(request: httpx2.Request) -> httpx2.Response:
        body = json.loads(request.content)
        requests.append(body)
        # Reversed on purpose: the client must order vectors by index, not by position.
        data = [
            {"object": "embedding", "index": i, "embedding": [float(len(text))] * size}
            for i, text in reversed(list(enumerate(body["input"])))
        ]
        usage = {"prompt_tokens": 1, "total_tokens": 1}
        return httpx2.Response(
            200, json={"object": "list", "data": data, "model": "m", "usage": usage}
        )

    async def go() -> tuple[list[list[float]], int]:
        http = httpx2.AsyncClient(transport=httpx2.MockTransport(respond))
        async with AsyncOpenAI(base_url="http://llm.test/v1", api_key="x", http_client=http) as c:
            return await embed(c, "m", texts)

    return asyncio.run(go()), requests


def test_texts_are_embedded_in_batches_and_in_order() -> None:
    texts = ["x" * n for n in range(1, BATCH_SIZE + 6)]
    (vectors, tokens), requests = embed_with(1024, texts)
    assert [len(r["input"]) for r in requests] == [BATCH_SIZE, 5]
    assert tokens == 2
    assert {r["dimensions"] for r in requests} == {1024}
    assert [vector[0] for vector in vectors] == [float(len(text)) for text in texts]


def test_vectors_of_the_wrong_size_are_refused() -> None:
    with pytest.raises(BloomError, match="1024"):
        embed_with(768, ["iron"])


@pytest.mark.parametrize(("provider", "retries"), [("ollama", 1), ("azure", 3)])
def test_a_failed_model_call_retries_bounded(provider: str, retries: int) -> None:
    settings = Settings(llm_provider=provider, llm_base_url="https://llm.test")
    assert make_client(settings).max_retries == retries
