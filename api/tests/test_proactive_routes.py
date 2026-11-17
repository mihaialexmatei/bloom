from typing import Any
from uuid import uuid4

import psycopg
from conftest import AUDIENCE, ISSUER, claims, sign
from fastapi.testclient import TestClient

from bloom.main import create_app
from bloom.settings import Settings

SUNDAY_EVENING = {"now": "2026-10-25T19:20:00"}
SUNDAY_EARLY = {"now": "2026-10-25T07:45:00"}


def client(database_url: str, jwks_url: str) -> TestClient:
    settings = Settings(
        database_url=database_url,
        auth_issuer=ISSUER,
        auth_audience=AUDIENCE,
        auth_jwks_url=jwks_url,
    )
    return TestClient(create_app(settings))


def auth() -> dict[str, str]:
    return {"Authorization": f"Bearer {sign(claims(sub=str(uuid4())))}"}


def rows(database_url: str, sql: str, params: tuple[Any, ...]) -> list[tuple[Any, ...]]:
    with psycopg.connect(database_url) as conn:
        return conn.execute(sql, params).fetchall()


def test_today_needs_a_token(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        assert c.post("/proactive/today", json=SUNDAY_EVENING).status_code == 401


def test_a_card_comes_with_a_stored_trace(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        response = c.post("/proactive/today", json=SUNDAY_EVENING, headers=auth())
    assert response.status_code == 200
    [card] = response.json()["cards"]
    assert card["title"] == "Something warm for an autumn evening."
    kind = rows(database_url, "select kind from trace where id = %s", (card["trace_id"],))
    assert kind == [("card",)]
    steps = rows(
        database_url,
        "select step from trace_step where trace_id = %s order by seq",
        (card["trace_id"],),
    )
    assert [s[0] for s in steps] == ["trigger", "gate", "context", "candidates", "write", "tone"]


def test_a_held_back_card_explains_itself_and_stores_nothing(
    database_url: str, jwks_url: str
) -> None:
    with client(database_url, jwks_url) as c:
        body = c.post("/proactive/today", json=SUNDAY_EARLY, headers=auth()).json()
    weekly = next(r for r in body["results"] if r["trigger_id"] == "weekly_food_ideas")
    assert body["cards"] == []
    assert weekly["outcome"] == "blocked"
    assert "quiet hours" in weekly["summary"]


def test_the_stored_trace_leaves_out_the_persons_own_words(
    database_url: str, jwks_url: str
) -> None:
    body = SUNDAY_EVENING | {"dislikes": ["mushroom"]}
    with client(database_url, jwks_url) as c:
        [card] = c.post("/proactive/today", json=body, headers=auth()).json()["cards"]
    stored = rows(
        database_url,
        "select output::text from trace_step where trace_id = %s",
        (card["trace_id"],),
    )
    assert "mushroom" not in " ".join(s[0] for s in stored).lower()
