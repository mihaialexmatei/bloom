from collections.abc import Sequence
from datetime import datetime
from typing import Any
from uuid import uuid4

import psycopg
from conftest import AUDIENCE, ISSUER, claims, sign
from fastapi.testclient import TestClient

from bloom.errors import ModelError
from bloom.exercise_match import SuggestionKind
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
        == "sport-parse-v2"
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


DAY = "from=2026-11-24T00:00:00%2B01:00&to=2026-11-25T00:00:00%2B01:00"
NOON = "2026-11-24T12:00:00+01:00"


def save(c: TestClient, headers: dict[str, str], **body: Any) -> str:
    response = c.post("/sport", json={"activities": [FOOTBALL]} | body, headers=headers)
    assert response.status_code == 201
    return str(response.json()["id"])


def test_note_and_distance_are_stored(database_url: str, jwks_url: str) -> None:
    run = {**FOOTBALL, "sport_id": "running", "distance_km": 5.2}
    body = {"activities": [run], "note": "  By the canal  "}
    response = confirm(database_url, jwks_url, body)
    assert response.status_code == 201
    payload = one(
        database_url, "select payload from log_entry where id = %s", (response.json()["id"],)
    )
    assert payload["note"] == "By the canal"
    assert payload["activities"][0]["distance_km"] == 5.2
    blank = confirm(database_url, jwks_url, {"activities": [FOOTBALL], "note": "   "})
    stored = one(database_url, "select payload from log_entry where id = %s", (blank.json()["id"],))
    assert stored["note"] is None
    far = {**FOOTBALL, "distance_km": 1001}
    assert confirm(database_url, jwks_url, {"activities": [far]}).status_code == 422
    assert (
        confirm(database_url, jwks_url, {"activities": [FOOTBALL], "note": "n" * 501}).status_code
        == 422
    )


def test_list_returns_own_sessions_in_the_window(database_url: str, jwks_url: str) -> None:
    mine, other = auth(), auth()
    unknown = {**FOOTBALL, "sport_id": None, "name": "Kayak polo"}
    with client(database_url, jwks_url) as c:
        late = save(c, mine, occurred_at="2026-11-24T20:00:00+01:00", activities=[unknown])
        early = save(c, mine, occurred_at="2026-11-24T08:00:00+01:00", note="Morning")
        save(c, mine, occurred_at="2026-11-25T00:00:00+01:00")
        save(c, other, occurred_at=NOON)
        response = c.get(f"/sport?{DAY}", headers=mine)
    assert response.status_code == 200
    sessions = response.json()["sessions"]
    assert [s["id"] for s in sessions] == [early, late]
    assert sessions[0]["note"] == "Morning"
    assert sessions[0]["activities"][0]["display_name"] == "Football (soccer)"
    assert sessions[1]["activities"][0]["display_name"] == "Kayak polo"


def test_list_reads_payloads_from_before_notes(database_url: str, jwks_url: str) -> None:
    headers = auth()
    with client(database_url, jwks_url) as c:
        log_id = save(c, headers, occurred_at=NOON)
        with psycopg.connect(database_url) as conn:
            conn.execute(
                "update log_entry set payload = payload - 'note'"
                " #- '{activities,0,distance_km}' where id = %s",
                (log_id,),
            )
        sessions = c.get(f"/sport?{DAY}", headers=headers).json()["sessions"]
    assert sessions[0]["note"] is None
    assert sessions[0]["activities"][0]["distance_km"] is None


def test_list_window_rules(database_url: str, jwks_url: str) -> None:
    headers = auth()
    with client(database_url, jwks_url) as c:
        naive = c.get("/sport?from=2026-11-24T00:00:00&to=2026-11-25T00:00:00", headers=headers)
        assert naive.status_code == 422
        long = "from=2026-11-01T00:00:00%2B01:00&to=2026-11-09T00:00:00%2B01:00"
        assert c.get(f"/sport?{long}", headers=headers).status_code == 422
        week = "from=2026-11-01T00:00:00%2B01:00&to=2026-11-08T00:00:00%2B01:00"
        assert c.get(f"/sport?{week}", headers=headers).status_code == 200
        assert c.get(f"/sport?{DAY}").status_code == 401


def test_update_recomputes_and_keeps_the_trace(database_url: str, jwks_url: str) -> None:
    headers = auth()
    with client(database_url, jwks_url) as c:
        parsed = c.post("/sport/parse", json={"text": SENTENCE}, headers=headers).json()
        log_id = save(c, headers, occurred_at=NOON, trace_id=parsed["trace_id"])
        easy = {**FOOTBALL, "intensity": "light", "intensity_source": "edited", "met": 99}
        body = {"activities": [easy], "note": "Easy one", "weight_kg": 70}
        response = c.put(f"/sport/{log_id}", json=body, headers=headers)
        assert response.status_code == 200
        assert response.json()["activities"][0]["met"] != 99
        session = c.get(f"/sport?{DAY}", headers=headers).json()["sessions"][0]
    assert session["note"] == "Easy one"
    assert session["activities"][0]["intensity"] == "light"
    # Compare moments, not text: the database may answer in another time zone.
    assert datetime.fromisoformat(session["occurred_at"]) == datetime.fromisoformat(
        "2026-11-24T11:00:00+00:00"
    )
    trace = one(database_url, "select trace_id from log_entry where id = %s", (log_id,))
    assert str(trace) == parsed["trace_id"]


def test_update_can_move_the_day(database_url: str, jwks_url: str) -> None:
    headers = auth()
    with client(database_url, jwks_url) as c:
        log_id = save(c, headers, occurred_at="2026-11-20T12:00:00+01:00")
        body = {"activities": [FOOTBALL], "occurred_at": NOON}
        assert c.put(f"/sport/{log_id}", json=body, headers=headers).status_code == 200
        sessions = c.get(f"/sport?{DAY}", headers=headers).json()["sessions"]
    assert [s["id"] for s in sessions] == [log_id]


def test_update_and_delete_404_rules(database_url: str, jwks_url: str) -> None:
    mine, other = auth(), auth()
    body = {"activities": [FOOTBALL]}
    with client(database_url, jwks_url) as c:
        theirs = save(c, other)
        meal = c.post(
            "/meals",
            json={"items": [{"name": "Soup", "amount_source": "said"}]},
            headers=mine,
        ).json()["id"]
        for target in (theirs, meal, str(uuid4())):
            assert c.put(f"/sport/{target}", json=body, headers=mine).status_code == 404
            assert c.delete(f"/sport/{target}", headers=mine).status_code == 404
        assert c.put(f"/sport/{theirs}", json=body).status_code == 401
        assert c.delete(f"/sport/{theirs}").status_code == 401
    assert one(database_url, "select count(*) from log_entry where id = %s", (theirs,)) == 1


def test_delete_removes_the_session_but_not_its_trace(database_url: str, jwks_url: str) -> None:
    headers = auth()
    with client(database_url, jwks_url) as c:
        parsed = c.post("/sport/parse", json={"text": SENTENCE}, headers=headers).json()
        log_id = save(c, headers, trace_id=parsed["trace_id"])
        assert c.delete(f"/sport/{log_id}", headers=headers).status_code == 204
    assert one(database_url, "select count(*) from log_entry where id = %s", (log_id,)) == 0
    assert one(database_url, "select count(*) from trace where id = %s", (parsed["trace_id"],)) == 1


def test_parse_reads_gym_exercises_and_keeps_words_out(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        text = "run 30 min, then bench 3x8 at 40, easy and secretmove 2x5"
        response = c.post("/sport/parse", json={"text": text}, headers=auth())
    assert response.status_code == 200, response.text
    card = response.json()["card"]
    assert [a["sport_id"] for a in card["activities"]] == ["running"]
    exercises = card["exercises"]
    assert [e["exercise_id"] for e in exercises] == ["barbell_bench_press_medium_grip", None]
    assert exercises[0]["rating"] == "easy"
    trace_id = response.json()["trace_id"]
    with psycopg.connect(database_url) as conn:
        rows = conn.execute(
            "select step, output from trace_step where trace_id = %s order by seq", (trace_id,)
        ).fetchall()
    match: dict[str, Any] = {step: output for step, output in rows}["match"]
    assert match["detail"]["exercises"] == ["barbell_bench_press_medium_grip", "own"]
    assert "secretmove" not in " ".join(str(output) for _, output in rows)


class FixedRanker:
    kind: SuggestionKind = "meaning"

    def __init__(self, broken: bool = False) -> None:
        self.broken = broken
        self.names: list[str] = []

    async def rank(self, names: Sequence[str], n: int = 3) -> list[list[str]]:
        if self.broken:
            raise ModelError("embedding failed: APIConnectionError")
        self.names += names
        return [["wide_grip_lat_pulldown", "straight_arm_pulldown", "v_bar_pulldown"]] * len(names)


def ranked_client(database_url: str, jwks_url: str, ranker: FixedRanker) -> TestClient:
    app = create_app(
        Settings(
            database_url=database_url,
            auth_issuer=ISSUER,
            auth_audience=AUDIENCE,
            auth_jwks_url=jwks_url,
        ),
        sport_parser=FakeSportParser(),
        exercise_ranker=ranker,
    )
    return TestClient(app)


def match_detail(database_url: str, trace_id: str) -> dict[str, Any]:
    with psycopg.connect(database_url) as conn:
        rows = conn.execute(
            "select step, output from trace_step where trace_id = %s", (trace_id,)
        ).fetchall()
    detail: dict[str, Any] = {step: output for step, output in rows}["match"]["detail"]
    return detail


def test_unknown_exercise_gets_suggestions_by_meaning(database_url: str, jwks_url: str) -> None:
    ranker = FixedRanker()
    with ranked_client(database_url, jwks_url, ranker) as c:
        text = "pully thing for back 3x12, bench 3x8"
        response = c.post("/sport/parse", json={"text": text}, headers=auth())
    assert response.status_code == 200, response.text
    own, bench = response.json()["card"]["exercises"]
    assert own["exercise_id"] is None
    assert [s["exercise_id"] for s in own["suggestions"]] == [
        "wide_grip_lat_pulldown",
        "straight_arm_pulldown",
        "v_bar_pulldown",
    ]
    assert bench["suggestions"] == []
    # Only the unknown name is ranked; a known one is never matched by meaning.
    assert ranker.names == ["pully thing for back"]
    assert match_detail(database_url, response.json()["trace_id"])["suggestions_by"] == "meaning"


def test_suggestions_fall_back_to_spelling(database_url: str, jwks_url: str) -> None:
    with ranked_client(database_url, jwks_url, FixedRanker(broken=True)) as c:
        response = c.post("/sport/parse", json={"text": "benchpres 3x8"}, headers=auth())
    assert response.status_code == 200
    [own] = response.json()["card"]["exercises"]
    assert len(own["suggestions"]) == 3
    assert match_detail(database_url, response.json()["trace_id"])["suggestions_by"] == "spelling"
