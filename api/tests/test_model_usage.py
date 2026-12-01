import base64
from concurrent.futures import ThreadPoolExecutor
from typing import Any
from uuid import uuid4

import psycopg
import pytest
from conftest import AUDIENCE, ISSUER, claims, sign
from fastapi.testclient import TestClient

from bloom.main import create_app
from bloom.settings import Settings

LIMITED = {"detail": "Bloom has answered a lot today. Try again tomorrow."}
PHOTO = base64.b64encode(b"\xff\xd8\xff\xe0" + b"\x00" * 64).decode()
COUNTED: list[tuple[str, dict[str, Any]]] = [
    ("/meals/parse", {"text": "oats and a banana"}),
    ("/sport/parse", {"text": "ran 30 minutes"}),
    ("/meals/photo", {"image": PHOTO}),
    ("/goals/draft", {"text": "I want to walk 30 minutes a day"}),
    ("/review/week", {"week_start": "2026-11-23T00:00:00+01:00"}),
]
MEAL = COUNTED[0]


def client(database_url: str, jwks_url: str, **overrides: Any) -> TestClient:
    settings = Settings(
        database_url=database_url,
        auth_issuer=ISSUER,
        auth_audience=AUDIENCE,
        auth_jwks_url=jwks_url,
        llm_base_url="http://127.0.0.1:9/v1",
        **overrides,
    )
    return TestClient(create_app(settings))


def auth() -> dict[str, str]:
    return {"Authorization": f"Bearer {sign(claims(sub=str(uuid4())))}"}


def used(database_url: str, user: dict[str, str], c: TestClient) -> int:
    me = c.get("/me", headers=user).json()["id"]
    with psycopg.connect(database_url) as conn:
        row = conn.execute("select requests from model_usage where user_id = %s", (me,)).fetchone()
    return row[0] if row else 0


@pytest.mark.parametrize(("path", "body"), COUNTED)
def test_a_person_over_the_daily_requests_gets_a_429_and_others_do_not(
    database_url: str, jwks_url: str, path: str, body: dict[str, Any]
) -> None:
    alice, bob = auth(), auth()
    with client(database_url, jwks_url, daily_requests_per_user=1) as c:
        assert c.post(path, json=body, headers=alice).status_code in (200, 201)
        limited = c.post(path, json=body, headers=alice)
        other = c.post(path, json=body, headers=bob)
    assert (limited.status_code, limited.json()) == (429, LIMITED)
    assert other.status_code in (200, 201)


@pytest.mark.parametrize("path", ["/chat", "/chat/stream"])
def test_the_chat_counts_too_but_a_red_flag_always_gets_its_reply(
    database_url: str, jwks_url: str, path: str
) -> None:
    user = auth()
    with client(database_url, jwks_url, daily_requests_per_user=0) as c:
        limited = c.post(path, json={"message": "Iron?"}, headers=user)
        before = used(database_url, user, c)
        urgent = c.post(path, json={"message": "I have chest pain"}, headers=user)
        assert used(database_url, user, c) == before
    assert (limited.status_code, limited.json()) == (429, LIMITED)
    assert urgent.status_code == 200 and "guarded" in urgent.text


def test_all_screens_share_one_count(database_url: str, jwks_url: str) -> None:
    user = auth()
    with client(database_url, jwks_url, daily_requests_per_user=3) as c:
        for path, body in COUNTED[:3]:
            assert c.post(path, json=body, headers=user).status_code == 200
        path, body = COUNTED[3]
        assert c.post(path, json=body, headers=user).status_code == 429


def test_requests_at_the_same_time_cannot_pass_the_limit(database_url: str, jwks_url: str) -> None:
    user = auth()
    path, body = MEAL
    with client(database_url, jwks_url, daily_requests_per_user=3) as c:
        c.get("/me", headers=user)
        with ThreadPoolExecutor(8) as pool:
            replies = list(
                pool.map(lambda _: c.post(path, json=body, headers=user).status_code, range(16))
            )
    assert sorted(replies) == [200] * 3 + [429] * 13


def test_a_new_day_starts_at_zero(database_url: str, jwks_url: str) -> None:
    user = auth()
    path, body = MEAL
    with client(database_url, jwks_url, daily_requests_per_user=1) as c:
        assert c.post(path, json=body, headers=user).status_code == 200
        me = c.get("/me", headers=user).json()["id"]
        with psycopg.connect(database_url, autocommit=True) as conn:
            conn.execute("update model_usage set day = day - 1 where user_id = %s", (me,))
        assert c.post(path, json=body, headers=user).status_code == 200


def test_what_needs_no_model_is_not_counted(database_url: str, jwks_url: str) -> None:
    user = auth()
    with client(database_url, jwks_url, daily_requests_per_user=0) as c:
        assert c.post("/meals/photo", json={"image": "no photo"}, headers=user).status_code == 422
        goal = c.post("/goals/draft", json={"text": "I want to lose 5 kg"}, headers=user)
        assert c.get("/goals?week_start=2026-11-30T00:00:00Z", headers=user).status_code == 200
        assert used(database_url, user, c) == 0
    assert goal.json()["outcome"] == "guarded"


def test_reaching_the_answer_limit_uses_no_request(database_url: str, jwks_url: str) -> None:
    user = auth()
    with client(database_url, jwks_url, daily_answers_per_user=0) as c:
        assert c.post("/chat", json={"message": "Iron?"}, headers=user).status_code == 429
        assert used(database_url, user, c) == 0


def test_the_count_needs_a_sign_in(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        assert {c.post(path, json=body).status_code for path, body in COUNTED} == {401}
