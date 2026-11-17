from collections.abc import Sequence
from typing import Any
from uuid import uuid4

import psycopg
from conftest import AUDIENCE, ISSUER, claims, sign
from fastapi.testclient import TestClient

from bloom.errors import ModelError
from bloom.main import create_app
from bloom.settings import Settings
from bloom.sport_catalog import Sport
from bloom.sport_parser import FakeSportParser, ParseResult, SportParser

SENTENCE = "football match, 45 min, hard"


class BrokenParser:
    async def parse(self, text: str, sports: Sequence[Sport]) -> ParseResult:
        raise ModelError("sport_parse: APIConnectionError")


def client(
    database_url: str, jwks_url: str, parser: SportParser | None = None, **settings: Any
) -> TestClient:
    settings = {"dev_routes": True} | settings
    app = create_app(
        Settings(
            database_url=database_url,
            auth_issuer=ISSUER,
            auth_audience=AUDIENCE,
            auth_jwks_url=jwks_url,
            **settings,
        ),
        sport_parser=parser or FakeSportParser(),
    )
    return TestClient(app)


def auth(subject: str | None = None) -> dict[str, str]:
    return {"Authorization": f"Bearer {sign(claims(sub=subject or str(uuid4())))}"}


def one(database_url: str, sql: str, params: Sequence[Any] = ()) -> Any:
    with psycopg.connect(database_url) as conn:
        row = conn.execute(sql, params).fetchone()
    assert row
    return row[0]


FOOTBALL = {
    "sport_id": "football",
    "duration_min": 45,
    "duration_source": "said",
    "intensity": "vigorous",
    "intensity_source": "said",
}


def test_sport_routes_need_a_token(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        assert c.post("/sport/parse", json={"text": SENTENCE}).status_code == 401
        assert c.post("/sport", json={"activities": [FOOTBALL]}).status_code == 401


def test_parse_returns_a_card_and_a_trace(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        body = {"text": SENTENCE, "weight_kg": 70}
        response = c.post("/sport/parse", json=body, headers=auth())
    assert response.status_code == 200
    card = response.json()["card"]
    assert card["title"] == "Football (soccer) · 45 min · hard"
    assert card["activities"][0]["kcal"] == 499
    trace_id = response.json()["trace_id"]
    assert one(database_url, "select kind from trace where id = %s", (trace_id,)) == "log"
    assert (
        one(database_url, "select policy_version from trace where id = %s", (trace_id,))
        == "sport-parse-v1"
    )
    with psycopg.connect(database_url) as conn:
        rows = conn.execute(
            "select step, output from trace_step where trace_id = %s order by seq", (trace_id,)
        ).fetchall()
    assert [step for step, _ in rows] == ["parse", "match", "defaults", "met"]
    assert all(set(output) == {"summary", "detail"} for _, output in rows)
    assert rows[3][1]["summary"] == "Compendium 15605"
    # Ids and numbers only: the sentence and the weight stay out of the trace.
    outputs = " ".join(str(output) for _, output in rows)
    assert "hard" not in outputs
    assert "70" not in outputs


def test_parse_without_weight_has_no_kcal(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        response = c.post("/sport/parse", json={"text": SENTENCE}, headers=auth())
    activity = response.json()["card"]["activities"][0]
    assert activity["kcal"] is None
    assert activity["met"] == 9.5


def test_parser_failure_is_503_and_saves_nothing(database_url: str, jwks_url: str) -> None:
    before = one(database_url, "select count(*) from trace")
    with client(database_url, jwks_url, BrokenParser()) as c:
        response = c.post("/sport/parse", json={"text": SENTENCE}, headers=auth())
    assert response.status_code == 503
    assert one(database_url, "select count(*) from trace") == before


def confirm(database_url: str, jwks_url: str, body: dict[str, Any]) -> Any:
    with client(database_url, jwks_url) as c:
        return c.post("/sport", json=body, headers=auth())


def test_confirm_recomputes_numbers(database_url: str, jwks_url: str) -> None:
    sent = {**FOOTBALL, "met": 99, "kcal": 1}
    response = confirm(database_url, jwks_url, {"activities": [sent], "weight_kg": 70})
    assert response.status_code == 201
    log_id = response.json()["id"]
    payload = one(database_url, "select payload from log_entry where id = %s", (log_id,))
    assert payload["activities"][0]["met"] == 9.5
    assert payload["activities"][0]["kcal"] == 499
    assert payload["activities"][0]["compendium_code"] == "15605"
    assert payload["weight_kg"] == 70
    assert one(database_url, "select kind from log_entry where id = %s", (log_id,)) == "sport"


def test_confirm_rejects_bad_input(database_url: str, jwks_url: str) -> None:
    unknown_id = {**FOOTBALL, "sport_id": "quidditch"}
    assert confirm(database_url, jwks_url, {"activities": [unknown_id]}).status_code == 422
    too_long = {**FOOTBALL, "duration_min": 601}
    assert confirm(database_url, jwks_url, {"activities": [too_long]}).status_code == 422
    body = {"activities": [FOOTBALL], "weight_kg": 5}
    assert confirm(database_url, jwks_url, body).status_code == 422


def test_unknown_sport_keeps_only_its_name(database_url: str, jwks_url: str) -> None:
    unknown = {**FOOTBALL, "sport_id": None, "name": "  " + "k" * 80}
    response = confirm(database_url, jwks_url, {"activities": [unknown], "weight_kg": 70})
    assert response.status_code == 201
    payload = one(
        database_url, "select payload from log_entry where id = %s", (response.json()["id"],)
    )
    stored = payload["activities"][0]
    assert stored["name"] == "k" * 60
    assert stored["met"] is None and stored["kcal"] is None
    blank = {**FOOTBALL, "sport_id": None, "name": "  "}
    assert confirm(database_url, jwks_url, {"activities": [blank]}).status_code == 422


def test_someone_elses_trace_is_rejected(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        trace_id = c.post("/sport/parse", json={"text": SENTENCE}, headers=auth()).json()[
            "trace_id"
        ]
        body = {"activities": [FOOTBALL], "trace_id": trace_id}
        assert c.post("/sport", json=body, headers=auth()).status_code == 422


def test_parse_then_confirm_with_own_trace(database_url: str, jwks_url: str) -> None:
    headers = auth()
    with client(database_url, jwks_url) as c:
        parsed = c.post("/sport/parse", json={"text": SENTENCE}, headers=headers).json()
        activities = [
            {key: a[key] for key in FOOTBALL} | {"name": None} for a in parsed["card"]["activities"]
        ]
        body = {"activities": activities, "trace_id": parsed["trace_id"]}
        response = c.post("/sport", json=body, headers=headers)
    assert response.status_code == 201
    log_id = response.json()["id"]
    trace = one(database_url, "select trace_id from log_entry where id = %s", (log_id,))
    assert str(trace) == parsed["trace_id"]


def test_dev_page_is_served(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        response = c.get("/dev/sport")
    assert response.status_code == 200
    assert "/sport/parse" in response.text
    with client(database_url, jwks_url, dev_routes=False) as c:
        assert c.get("/dev/sport").status_code == 404
