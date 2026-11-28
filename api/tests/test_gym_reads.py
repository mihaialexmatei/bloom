import json
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID, uuid4

import psycopg
from test_gym_routes import BENCH_ID, auth, bench, client, save, sets

SQUAT_ID = "barbell_squat"


def user_id(database_url: str, headers: dict[str, str], c: Any) -> UUID:
    me = c.get("/me", headers=headers).json()
    return UUID(me["id"])


def test_read_routes_need_a_token(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        for path in (
            "/gym/exercises?q=bench",
            "/gym/start?repeat=last",
            f"/gym/history?exercise={BENCH_ID}",
            "/gym/records",
            "/gym/summary?from=2026-11-23T00:00:00%2B01:00&to=2026-11-30T00:00:00%2B01:00",
        ):
            assert c.get(path).status_code == 401, path


def test_search_includes_own_names(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        h = auth()
        save(c, h, {"name": "Cable Curl Thing", "sets": sets(1)})
        hits = c.get("/gym/exercises?q=curl", headers=h).json()["hits"]
        assert hits[0] == {
            "key": "own:cable curl thing",
            "exercise_id": None,
            "name": "Cable Curl Thing",
        }
        assert any(hit["exercise_id"] == "barbell_curl" for hit in hits)
        others = c.get("/gym/exercises?q=curl", headers=auth()).json()["hits"]
        assert all(hit["exercise_id"] is not None for hit in others)
        assert c.get("/gym/exercises?q=", headers=h).status_code == 422


def test_start_from_last_uses_the_newest_suggestion(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        h = auth()
        assert c.get("/gym/start?repeat=last", headers=h).json() == {"exercises": []}
        old = save(c, h, bench(rating="easy"), occurred_at="2026-11-20T18:00:00Z")
        save(
            c,
            h,
            bench(rating="good"),
            {"name": "Door Rows", "sets": sets(2, reps=10, kg=None), "rating": "easy"},
            occurred_at="2026-11-24T18:00:00Z",
        )
        # Editing an older workout doesn't change what the newest one suggests.
        c.put(f"/gym/{old['id']}", headers=h, json={"exercises": [bench(rating="too_much")]})
        start = c.get("/gym/start?repeat=last", headers=h).json()["exercises"]
        assert start[0]["exercise_id"] == BENCH_ID
        assert start[0]["name"] == "Barbell Bench Press - Medium Grip"
        assert start[0]["rule_id"] == "G1"
        assert start[0]["sets"] == [{"reps": 9, "kg": 40.0, "done": False}] * 3
        assert start[0]["last_time"] == "last time: 3 × 8 × 40 kg"
        assert start[1]["key"] == "own:door row"
        assert start[1]["last_time"] == "last time: 2 × 10"
        assert start[1]["sets"] == [{"reps": 12, "kg": None, "done": False}] * 2


def test_start_from_a_routine(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        h = auth()
        save(c, h, bench(rating="easy"))
        uid = user_id(database_url, h, c)
        routine = [
            {"exercise_id": BENCH_ID, "name": None, "sets": 3},
            {"exercise_id": SQUAT_ID, "name": None, "sets": 4},
        ]
        with psycopg.connect(database_url) as conn:
            row = conn.execute(
                "insert into routine (user_id, name, exercises) values (%s, 'Push', %s)"
                " returning id",
                (uid, json.dumps(routine)),
            ).fetchone()
        assert row
        start = c.get(f"/gym/start?routine_id={row[0]}", headers=h).json()["exercises"]
        assert start[0]["sets"] == [{"reps": 8, "kg": 42.5, "done": False}] * 3
        assert start[1] == {
            "key": SQUAT_ID,
            "exercise_id": SQUAT_ID,
            "name": "Barbell Squat",
            "sets": [{"reps": 8, "kg": None, "done": False}] * 4,
            "last_time": None,
            "rule_id": None,
        }
        assert c.get(f"/gym/start?routine_id={row[0]}", headers=auth()).status_code == 404
        assert c.get("/gym/start", headers=h).status_code == 422
        both = f"/gym/start?routine_id={row[0]}&repeat=last"
        assert c.get(both, headers=h).status_code == 422


def test_history_keeps_catalog_and_own_apart(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        h = auth()
        now = datetime.now(UTC)
        for days, kg in ((10, 40), (3, 42.5)):
            when = (now - timedelta(days=days)).isoformat()
            save(c, h, bench(sets=sets(2, kg=kg)), occurred_at=when)
        save(c, h, {"name": "my bench", "sets": sets(1, kg=80)})
        save(c, h, bench(sets=sets(1, kg=60)), occurred_at=(now - timedelta(weeks=20)).isoformat())
        points = c.get(f"/gym/history?exercise={BENCH_ID}", headers=h).json()["points"]
        assert [p["top_kg"] for p in points] == [40, 42.5]
        longer = c.get(f"/gym/history?exercise={BENCH_ID}&weeks=26", headers=h).json()["points"]
        assert [p["top_kg"] for p in longer] == [60, 40, 42.5]
        own = c.get("/gym/history?exercise=own:my bench", headers=h).json()["points"]
        assert [p["top_kg"] for p in own] == [80]
        too_long = f"/gym/history?exercise={BENCH_ID}&weeks=27"
        assert c.get(too_long, headers=h).status_code == 422


def test_records_sorted_with_bodyweight(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        h = auth()
        save(c, h, bench(), {"name": "Door Rows", "sets": sets(2, reps=15, kg=None)})
        found = c.get("/gym/records", headers=h).json()["records"]
        assert [r["display_name"] for r in found] == [
            "Barbell Bench Press - Medium Grip",
            "Door Rows",
        ]
        assert found[1] | {} == {
            "key": "own:door row",
            "display_name": "Door Rows",
            "heaviest_kg": None,
            "heaviest_reps": None,
            "most_reps": 15,
            "best_volume": None,
        }


def push_pull_legs(c: Any, h: dict[str, str]) -> None:
    days = {
        "2026-11-23T18:00:00Z": [
            {"name": "bench", "sets": sets(3)},
            {"name": "ohp", "sets": sets(3)},
        ],
        "2026-11-24T18:00:00Z": [
            {"name": "barbell row", "sets": sets(3)},
            {"name": "barbell curl", "sets": sets(3)},
        ],
        "2026-11-25T18:00:00Z": [
            {"name": "squat", "sets": sets(3)},
            {"name": "leg curl", "sets": sets(3)},
        ],
    }
    for when, exercises in days.items():
        save(c, h, *exercises, occurred_at=when)


def test_summary_finds_push_pull_legs(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        h = auth()
        push_pull_legs(c, h)
        save(c, h, {"name": "Cable Thing", "sets": sets(2)}, occurred_at="2026-11-26T18:00:00Z")
        summary = c.get(
            "/gym/summary?from=2026-11-23T00:00:00%2B01:00&to=2026-11-30T00:00:00%2B01:00",
            headers=h,
        ).json()
        assert summary["split"] == "push_pull_legs"
        assert summary["split_text"] == "Push/Pull/Legs"
        assert summary["sets_per_muscle"]["chest"] == 3
        assert summary["left_out"] == 2
        assert summary["workouts_counted"] == 4
        week_later = c.get(
            "/gym/summary?from=2026-11-30T00:00:00%2B01:00&to=2026-12-07T00:00:00%2B01:00",
            headers=h,
        ).json()
        assert week_later["sets_per_muscle"] == {}
        assert week_later["split"] == "push_pull_legs"


def test_summary_window_rules(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        h = auth()
        too_long = "/gym/summary?from=2026-11-01T00:00:00%2B01:00&to=2026-11-30T00:00:00%2B01:00"
        assert c.get(too_long, headers=h).status_code == 422
        naive = "/gym/summary?from=2026-11-23T00:00:00&to=2026-11-30T00:00:00"
        assert c.get(naive, headers=h).status_code == 422


def test_start_unknown_routine(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        assert c.get(f"/gym/start?routine_id={uuid4()}", headers=auth()).status_code == 404
