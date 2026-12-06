from collections.abc import Sequence
from datetime import UTC, datetime, timedelta
from typing import Any
from urllib.parse import quote
from uuid import uuid4

import psycopg
from conftest import AUDIENCE, ISSUER, claims, sign
from fastapi.testclient import TestClient
from psycopg.types.json import Jsonb

from bloom.main import create_app
from bloom.settings import Settings


def client(database_url: str, jwks_url: str, **changes: Any) -> TestClient:
    settings = Settings(
        database_url=database_url,
        auth_issuer=ISSUER,
        auth_audience=AUDIENCE,
        auth_jwks_url=jwks_url,
        **changes,
    )
    return TestClient(create_app(settings))


def signed_in() -> tuple[str, dict[str, str]]:
    subject = str(uuid4())
    return subject, {"Authorization": f"Bearer {sign(claims(sub=subject))}"}


def rows(database_url: str, sql: str, params: Sequence[Any] = ()) -> list[tuple[Any, ...]]:
    with psycopg.connect(database_url, autocommit=True) as conn:
        return conn.execute(sql, params).fetchall()


def last_monday() -> datetime:
    today = datetime.now(UTC).date()
    start = today - timedelta(days=today.weekday(), weeks=1)
    return datetime(start.year, start.month, start.day, tzinfo=UTC)


def walk(c: TestClient, headers: dict[str, str], when: datetime, minutes: int) -> None:
    activity = {
        "sport_id": "walking",
        "duration_min": minutes,
        "duration_source": "said",
        "intensity": "moderate",
        "intensity_source": "said",
    }
    body = {"activities": [activity], "occurred_at": when.isoformat()}
    assert c.post("/sport", json=body, headers=headers).status_code == 201


def add_meal(database_url: str, subject: str, when: datetime, note: str = "") -> None:
    items = [{"catalog_id": "lentils", "name": note or None, "protein_g": 9.0, "kcal": 116}]
    rows(
        database_url,
        "insert into log_entry (user_id, kind, occurred_at, payload)"
        " select id, 'meal', %s, %s from app_user where entra_subject = %s returning id",
        (when, Jsonb({"items": items}), subject),
    )


def busy_week(c: TestClient, database_url: str, subject: str, headers: dict[str, str]) -> None:
    start = last_monday()
    for day, minutes in ((0, 30), (2, 45)):
        walk(c, headers, start + timedelta(days=day, hours=17), minutes)
    for day in range(4):
        add_meal(database_url, subject, start + timedelta(days=day, hours=12))


def ask(c: TestClient, headers: dict[str, str], **body: Any) -> Any:
    return c.post(
        "/review/week", json={"week_start": last_monday().isoformat(), **body}, headers=headers
    )


def fact(review: dict[str, Any], fact_id: str) -> Any:
    return next(f["value"] for f in review["facts"] if f["id"] == fact_id)


def test_review_routes_need_a_token(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        assert (
            c.post("/review/week", json={"week_start": last_monday().isoformat()}).status_code
            == 401
        )


def test_review_week_fake(database_url: str, jwks_url: str) -> None:
    subject, headers = signed_in()
    with client(database_url, jwks_url) as c:
        c.get("/me", headers=headers)
        busy_week(c, database_url, subject, headers)
        response = ask(c, headers)
        assert response.status_code == 201, response.text
        review = response.json()
        assert fact(review, "sport.minutes") == 75
        assert fact(review, "meals.days_logged") == 4
        assert review["status"] == "draft"
        assert review["week_start"] == last_monday().date().isoformat()
        got = c.get(f"/review/week?week_start={quote(last_monday().isoformat())}", headers=headers)
        assert got.json()["id"] == review["id"]


def test_regenerate_replaces_draft(database_url: str, jwks_url: str) -> None:
    subject, headers = signed_in()
    with client(database_url, jwks_url) as c:
        c.get("/me", headers=headers)
        first = ask(c, headers).json()
        walk(c, headers, last_monday() + timedelta(days=1, hours=9), 20)
        second = ask(c, headers).json()
        assert second["id"] == first["id"]
        assert second["trace_id"] != first["trace_id"]
        assert fact(second, "sport.minutes") == 20


def test_accepted_review_not_overwritten(database_url: str, jwks_url: str) -> None:
    subject, headers = signed_in()
    with client(database_url, jwks_url) as c:
        c.get("/me", headers=headers)
        busy_week(c, database_url, subject, headers)
        review = ask(c, headers).json()
        accepted = c.post(
            f"/review/{review['id']}/ideas/0", json={"choice": "accept"}, headers=headers
        )
        assert accepted.status_code == 200
        assert accepted.json()["accepted"] == [0]
        assert accepted.json()["status"] == "accepted"
        walk(c, headers, last_monday() + timedelta(days=5, hours=9), 60)
        again = ask(c, headers)
        assert again.status_code == 200
        assert again.json()["trace_id"] == review["trace_id"]
        assert again.json()["accepted"] == [0]


def test_dismiss_then_accept_moves_the_idea(database_url: str, jwks_url: str) -> None:
    subject, headers = signed_in()
    with client(database_url, jwks_url) as c:
        c.get("/me", headers=headers)
        busy_week(c, database_url, subject, headers)
        review = ask(c, headers).json()
        path = f"/review/{review['id']}/ideas/0"
        dismissed = c.post(path, json={"choice": "dismiss"}, headers=headers).json()
        assert (dismissed["dismissed"], dismissed["status"]) == ([0], "draft")
        accepted = c.post(path, json={"choice": "accept"}, headers=headers).json()
        assert (accepted["accepted"], accepted["dismissed"]) == ([0], [])
        missing = c.post(
            f"/review/{review['id']}/ideas/9", json={"choice": "accept"}, headers=headers
        )
        assert missing.status_code == 404


def test_other_users_review_is_404(database_url: str, jwks_url: str) -> None:
    subject, alice = signed_in()
    _, bob = signed_in()
    with client(database_url, jwks_url) as c:
        c.get("/me", headers=alice)
        busy_week(c, database_url, subject, alice)
        review = ask(c, alice).json()
        accept = c.post(f"/review/{review['id']}/ideas/0", json={"choice": "accept"}, headers=bob)
        assert accept.status_code == 404
        assert c.get(f"/review/traces/{review['trace_id']}", headers=bob).status_code == 404
        mine = c.get(f"/review/traces/{review['trace_id']}", headers=alice)
        assert mine.status_code == 200
        week = quote(last_monday().isoformat())
        assert c.get(f"/review/week?week_start={week}", headers=bob).status_code == 404


def test_review_counts_against_daily_cap(database_url: str, jwks_url: str) -> None:
    _, headers = signed_in()
    with client(database_url, jwks_url, daily_answers_per_user=1) as c:
        c.get("/me", headers=headers)
        assert ask(c, headers).status_code == 201
        assert ask(c, headers).status_code == 429


def test_empty_week(database_url: str, jwks_url: str) -> None:
    _, headers = signed_in()
    with client(database_url, jwks_url) as c:
        c.get("/me", headers=headers)
        review = ask(c, headers).json()
        assert fact(review, "gym.workouts") == 0
        assert len(review["ideas"]) <= 1
        assert "quiet week" in review["summary"]


def test_future_week_refused(database_url: str, jwks_url: str) -> None:
    _, headers = signed_in()
    with client(database_url, jwks_url) as c:
        later = (last_monday() + timedelta(weeks=3)).isoformat()
        assert (
            c.post("/review/week", json={"week_start": later}, headers=headers).status_code == 422
        )


def test_cycle_phase_only_when_sent(database_url: str, jwks_url: str) -> None:
    _, headers = signed_in()
    with client(database_url, jwks_url) as c:
        c.get("/me", headers=headers)
        without = ask(c, headers).json()
        assert all(f["id"] != "cycle.phase" for f in without["facts"])
        with_phase = ask(c, headers, cycle_phase="luteal").json()
        assert fact(with_phase, "cycle.phase") == "luteal"
        trace = c.get(f"/review/traces/{with_phase['trace_id']}", headers=headers).json()
        assert "get_cycle_phase" in [s["detail"].get("tool") for s in trace["steps"]]


def test_trace_has_no_user_words(database_url: str, jwks_url: str) -> None:
    subject, headers = signed_in()
    with client(database_url, jwks_url) as c:
        c.get("/me", headers=headers)
        add_meal(database_url, subject, last_monday() + timedelta(hours=12), "grandmas secret stew")
        review = ask(c, headers).json()
        stored = rows(
            database_url,
            "select output::text from trace_step where trace_id = %s",
            (review["trace_id"],),
        )
        assert stored
        assert "secret" not in str(stored)
