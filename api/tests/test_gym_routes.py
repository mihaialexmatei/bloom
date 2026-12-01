from collections.abc import Sequence
from typing import Any
from uuid import uuid4

import psycopg
from conftest import AUDIENCE, ISSUER, claims, sign
from fastapi.testclient import TestClient

from bloom.main import create_app
from bloom.settings import Settings
from bloom.sport_parser import FakeSportParser

BENCH_ID = "barbell_bench_press_medium_grip"


def client(database_url: str, jwks_url: str) -> TestClient:
    app = create_app(
        Settings(
            database_url=database_url,
            auth_issuer=ISSUER,
            auth_audience=AUDIENCE,
            auth_jwks_url=jwks_url,
        ),
        sport_parser=FakeSportParser(),
    )
    return TestClient(app)


def auth(subject: str | None = None) -> dict[str, str]:
    return {"Authorization": f"Bearer {sign(claims(sub=subject or str(uuid4())))}"}


def one(database_url: str, sql: str, params: Sequence[Any] = ()) -> Any:
    with psycopg.connect(database_url) as conn:
        row = conn.execute(sql, params).fetchone()
    assert row
    return row[0]


def sets(n: int, reps: int = 8, kg: float | None = 40, done: bool = True) -> list[dict[str, Any]]:
    return [{"reps": reps, "kg": kg, "done": done}] * n


def bench(rating: str | None = "easy", **changes: Any) -> dict[str, Any]:
    return {"name": "bench", "sets": sets(3), "rating": rating} | changes


def save(c: TestClient, h: dict[str, str], *exercises: dict[str, Any], **body: Any) -> Any:
    r = c.post("/gym", headers=h, json={"exercises": list(exercises)} | body)
    assert r.status_code == 201, r.text
    return r.json()


def test_gym_routes_need_a_token(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        workout_id = uuid4()
        assert c.post("/gym", json={"exercises": [bench()]}).status_code == 401
        window = "/gym?from=2026-11-23T00:00:00%2B01:00&to=2026-11-30T00:00:00%2B01:00"
        assert c.get(window).status_code == 401
        assert c.put(f"/gym/{workout_id}", json={"exercises": [bench()]}).status_code == 401
        assert c.delete(f"/gym/{workout_id}").status_code == 401


def test_save_matches_names_and_suggests(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        saved = save(c, auth(), bench())
        ex = saved["exercises"][0]
        assert ex["exercise_id"] == BENCH_ID
        assert ex["key"] == BENCH_ID
        assert ex["name"] is None
        assert ex["suggestion"]["rule_id"] == "E1"
        assert ex["suggestion"]["target"] == {"sets": 3, "reps": 8, "kg": 42.5}
        assert saved["new_records"] == []


def test_a_catalog_id_must_exist(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        r = c.post(
            "/gym",
            headers=auth(),
            json={"exercises": [{"exercise_id": "nope", "sets": sets(1)}]},
        )
        assert r.status_code == 422


def test_an_exercise_needs_an_id_or_a_name(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        body = {"exercises": [{"name": "   ", "sets": sets(1)}]}
        assert c.post("/gym", headers=auth(), json=body).status_code == 422


def test_own_exercise_is_kept_and_joins_later_logs(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        h = auth()
        first = save(c, h, {"name": "Cable Thing", "sets": sets(3), "rating": "hard"})
        ex = first["exercises"][0]
        assert (ex["key"], ex["exercise_id"], ex["name"]) == (
            "own:cable thing",
            None,
            "Cable Thing",
        )
        second = save(c, h, {"name": "cable  things", "sets": sets(3), "rating": "hard"})
        assert second["exercises"][0]["suggestion"]["rule_id"] == "H2"


def test_catalog_and_own_exercise_stay_apart(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        h = auth()
        save(c, h, {"name": "my bench", "sets": sets(3), "rating": "hard"})
        later = save(c, h, bench(rating="hard"))
        assert later["exercises"][0]["suggestion"]["rule_id"] == "H1"


def test_suggestion_from_client_is_refused(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        body = {"exercises": [bench(suggestion={"rule_id": "E1"})]}
        assert c.post("/gym", headers=auth(), json=body).status_code == 422


def test_rule_trace_is_stored_without_words(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        saved = save(c, auth(), bench(), {"name": "Secret Move", "sets": sets(2), "rating": "good"})
        trace_id = saved["rule_trace_id"]
        assert one(database_url, "select kind from trace where id = %s", (trace_id,)) == "rule"
        policy = one(database_url, "select policy_version from trace where id = %s", (trace_id,))
        assert policy == "progression-v1"
        steps = one(
            database_url,
            "select json_agg(output order by seq)::text from trace_step where trace_id = %s",
            (trace_id,),
        )
        assert "Secret" not in steps and "secret" not in steps
        assert '"E1"' in steps and '"G1"' in steps


def test_parse_trace_must_be_the_users_own(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        body = {"exercises": [bench()], "trace_id": str(uuid4())}
        assert c.post("/gym", headers=auth(), json=body).status_code == 422


WINDOW = "/gym?from=2026-11-23T00:00:00%2B01:00&to=2026-11-30T00:00:00%2B01:00"


def test_list_window_and_owner(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        h = auth()
        save(c, h, bench(), occurred_at="2026-11-25T18:00:00+01:00", note="  felt good ")
        save(c, auth(), bench(), occurred_at="2026-11-25T18:00:00+01:00")
        save(c, h, {"name": "Cable Thing", "sets": sets(1)}, occurred_at="2026-11-24T18:00:00Z")
        workouts = c.get(WINDOW, headers=h).json()["workouts"]
        assert [w["exercises"][0]["display_name"] for w in workouts] == [
            "Cable Thing",
            "Barbell Bench Press - Medium Grip",
        ]
        assert workouts[1]["note"] == "felt good"
        too_long = "/gym?from=2026-11-01T00:00:00%2B01:00&to=2026-11-30T00:00:00%2B01:00"
        assert c.get(too_long, headers=h).status_code == 422
        naive = "/gym?from=2026-11-23T00:00:00&to=2026-11-30T00:00:00"
        assert c.get(naive, headers=h).status_code == 422


def test_put_recomputes_and_keeps_later_workouts(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        h = auth()
        first = save(c, h, bench(rating="easy"), occurred_at="2026-11-24T18:00:00Z")
        second = save(c, h, bench(rating="hard"), occurred_at="2026-11-25T18:00:00Z")
        r = c.put(f"/gym/{first['id']}", headers=h, json={"exercises": [bench(rating="hard")]})
        assert r.status_code == 200, r.text
        assert r.json()["exercises"][0]["suggestion"]["rule_id"] == "H1"
        assert r.json()["rule_trace_id"] != first["rule_trace_id"]
        workouts = c.get(WINDOW, headers=h).json()["workouts"]
        assert workouts[1]["id"] == second["id"]
        assert workouts[1]["exercises"][0]["suggestion"]["rule_id"] == "H1"
        moved = c.put(
            f"/gym/{first['id']}",
            headers=h,
            json={"exercises": [bench()], "occurred_at": "2026-11-26T09:00:00Z"},
        )
        assert moved.status_code == 200
        assert [w["id"] for w in c.get(WINDOW, headers=h).json()["workouts"]] == [
            second["id"],
            first["id"],
        ]


def test_delete_and_404_rules(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        h = auth()
        saved = save(c, h, bench())
        other = auth()
        assert c.delete(f"/gym/{saved['id']}", headers=other).status_code == 404
        body = {"exercises": [bench()]}
        assert c.put(f"/gym/{saved['id']}", headers=other, json=body).status_code == 404
        sport = c.post(
            "/sport",
            headers=h,
            json={
                "activities": [
                    {
                        "sport_id": "football",
                        "duration_min": 45,
                        "duration_source": "said",
                        "intensity": "vigorous",
                        "intensity_source": "said",
                    }
                ]
            },
        ).json()
        assert c.delete(f"/gym/{sport['id']}", headers=h).status_code == 404
        assert c.delete(f"/gym/{saved['id']}", headers=h).status_code == 204
        assert c.delete(f"/gym/{saved['id']}", headers=h).status_code == 404


def test_new_records_on_heavier_set(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        h = auth()
        save(c, h, bench(), occurred_at="2026-11-24T18:00:00Z")
        saved = save(c, h, bench(sets=sets(1, kg=45)), occurred_at="2026-11-25T18:00:00Z")
        assert saved["new_records"] == [
            {
                "key": BENCH_ID,
                "display_name": "Barbell Bench Press - Medium Grip",
                "kind": "heaviest",
            }
        ]


def test_bodyweight_workout_saves(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        saved = save(
            c, auth(), {"name": "push-ups", "sets": sets(3, reps=12, kg=None), "rating": "easy"}
        )
        suggestion = saved["exercises"][0]["suggestion"]
        assert suggestion["target"] == {"sets": 3, "reps": 14, "kg": None}
        assert "14 reps" in suggestion["reason"] and "None" not in suggestion["reason"]


def test_workout_with_nothing_ticked_saves(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        saved = save(c, auth(), bench(rating=None, sets=sets(3, done=False)))
        assert saved["exercises"][0]["suggestion"]["target"] == {"sets": 3, "reps": 8, "kg": 40}


def test_limits(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        h = auth()
        assert c.post("/gym", headers=h, json={"exercises": []}).status_code == 422
        too_many = {"exercises": [bench()] * 21}
        assert c.post("/gym", headers=h, json=too_many).status_code == 422
        heavy = {"exercises": [bench(sets=sets(1, kg=501))]}
        assert c.post("/gym", headers=h, json=heavy).status_code == 422
        long_note = {"exercises": [bench()], "note": "x" * 501}
        assert c.post("/gym", headers=h, json=long_note).status_code == 422


def test_own_exercise_keeps_its_key_on_a_round_trip(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        h = auth()
        # "bench" is a catalog alias now, but this exercise was saved as the user's own.
        own = {"name": "bench", "key": "own:bench", "sets": sets(3), "rating": "hard"}
        first = save(c, h, own)
        assert (first["exercises"][0]["key"], first["exercises"][0]["exercise_id"]) == (
            "own:bench",
            None,
        )
        r = c.put(f"/gym/{first['id']}", headers=h, json={"exercises": [own]})
        assert r.json()["exercises"][0]["key"] == "own:bench"
        renamed = save(c, h, {"name": "bench", "key": "own:something else", "sets": sets(1)})
        assert renamed["exercises"][0]["exercise_id"] == BENCH_ID
        catalog_key = save(c, h, {"name": "bench", "key": BENCH_ID, "sets": sets(1)})
        assert catalog_key["exercises"][0]["exercise_id"] == BENCH_ID


def rule_dips(database_url: str, trace_id: str) -> Any:
    """The expected_dip of each rule step in a rule trace."""
    return one(
        database_url,
        "select json_agg(output->'detail'->'expected_dip' order by seq) from trace_step"
        " where trace_id = %s",
        (trace_id,),
    )


def test_expected_dip_turns_rule_r_on(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        h = auth()
        save(c, h, bench("hard"), occurred_at="2026-11-24T18:00:00Z")
        saved = save(c, h, bench("hard"), occurred_at="2026-11-25T18:00:00Z", expected_dip=True)
        suggestion = saved["exercises"][0]["suggestion"]
        assert suggestion["rule_id"] == "R"
        assert suggestion["target"]["kg"] == 40
        assert rule_dips(database_url, saved["rule_trace_id"]) == [True]


def test_no_dip_keeps_the_hard_rules(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        h = auth()
        save(c, h, bench("hard"), occurred_at="2026-11-23T18:00:00Z")
        off = save(c, h, bench("hard"), occurred_at="2026-11-24T18:00:00Z", expected_dip=False)
        unknown = save(c, h, bench("hard"), occurred_at="2026-11-25T18:00:00Z")
        assert off["exercises"][0]["suggestion"]["rule_id"] == "H2"
        assert unknown["exercises"][0]["suggestion"]["rule_id"] == "H2"
        # Only a dip that changed the suggestion is kept: a stored false would show the cycle too.
        assert rule_dips(database_url, off["rule_trace_id"]) == [None]
        assert rule_dips(database_url, unknown["rule_trace_id"]) == [None]


def test_put_uses_the_dip_it_is_sent(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        h = auth()
        save(c, h, bench("hard"), occurred_at="2026-11-24T18:00:00Z")
        second = save(c, h, bench("hard"), occurred_at="2026-11-25T18:00:00Z")
        assert second["exercises"][0]["suggestion"]["rule_id"] == "H2"
        r = c.put(
            f"/gym/{second['id']}",
            headers=h,
            json={"exercises": [bench("hard")], "expected_dip": True},
        )
        assert r.status_code == 200, r.text
        assert r.json()["exercises"][0]["suggestion"]["rule_id"] == "R"


def test_expected_dip_must_be_a_boolean(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        h = auth()
        for value in ("yes", 1):
            body = {"exercises": [bench("hard")], "expected_dip": value}
            assert c.post("/gym", headers=h, json=body).status_code == 422


def test_a_dip_that_changes_nothing_is_not_stored(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        saved = save(c, auth(), bench("easy"), expected_dip=True)
        assert saved["exercises"][0]["suggestion"]["rule_id"] == "E1"
        assert rule_dips(database_url, saved["rule_trace_id"]) == [None]
        sql = "select payload->'expected_dip' from log_entry where id = %s"
        stored = one(database_url, sql, (saved["id"],))
        assert stored is None
