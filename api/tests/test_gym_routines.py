from uuid import uuid4

from test_gym_routes import BENCH_ID, auth, bench, client, save, sets

PUSH = {
    "name": "Push day",
    "exercises": [{"name": "bench", "sets": 3}, {"name": "Cable Thing", "sets": 2}],
}


def test_routine_routes_need_a_token(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        assert c.get("/gym/routines").status_code == 401
        assert c.post("/gym/routines", json=PUSH).status_code == 401
        assert c.put(f"/gym/routines/{uuid4()}", json=PUSH).status_code == 401
        assert c.delete(f"/gym/routines/{uuid4()}").status_code == 401


def test_make_list_change_and_remove(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        h = auth()
        r = c.post("/gym/routines", headers=h, json=PUSH)
        assert r.status_code == 201, r.text
        made = r.json()
        assert made["name"] == "Push day"
        assert made["exercises"] == [
            {
                "exercise_id": BENCH_ID,
                "name": None,
                "sets": 3,
                "key": BENCH_ID,
                "display_name": "Barbell Bench Press - Medium Grip",
            },
            {
                "exercise_id": None,
                "name": "Cable Thing",
                "sets": 2,
                "key": "own:cable thing",
                "display_name": "Cable Thing",
            },
        ]
        c.post("/gym/routines", headers=h, json={"name": "  Arms ", "exercises": PUSH["exercises"]})
        names = [
            routine["name"] for routine in c.get("/gym/routines", headers=h).json()["routines"]
        ]
        assert names == ["Arms", "Push day"]
        changed = c.put(
            f"/gym/routines/{made['id']}",
            headers=h,
            json={"name": "Push", "exercises": [{"exercise_id": BENCH_ID, "sets": 5}]},
        )
        assert changed.status_code == 200, changed.text
        assert changed.json()["exercises"][0]["sets"] == 5
        assert c.delete(f"/gym/routines/{made['id']}", headers=h).status_code == 204
        assert c.delete(f"/gym/routines/{made['id']}", headers=h).status_code == 404
        names = [
            routine["name"] for routine in c.get("/gym/routines", headers=h).json()["routines"]
        ]
        assert names == ["Arms"]


def test_same_name_in_another_case_is_409(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        h = auth()
        assert c.post("/gym/routines", headers=h, json=PUSH).status_code == 201
        again = c.post("/gym/routines", headers=h, json=PUSH | {"name": "PUSH DAY"})
        assert again.status_code == 409
        assert again.json()["detail"] == "you already have a routine with that name"
        other = c.post("/gym/routines", headers=auth(), json=PUSH)
        assert other.status_code == 201


def test_another_users_routine_is_404(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        made = c.post("/gym/routines", headers=auth(), json=PUSH).json()
        other = auth()
        assert c.put(f"/gym/routines/{made['id']}", headers=other, json=PUSH).status_code == 404
        assert c.delete(f"/gym/routines/{made['id']}", headers=other).status_code == 404
        assert c.get("/gym/routines", headers=other).json() == {"routines": []}


def test_from_workout_copies_exercises_and_set_counts(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        h = auth()
        workout = save(c, h, bench(), {"name": "Cable Thing", "sets": sets(2)})
        r = c.post(f"/gym/routines?from_workout={workout['id']}", headers=h, json={"name": "Mine"})
        assert r.status_code == 201, r.text
        assert [(e["exercise_id"], e["name"], e["sets"]) for e in r.json()["exercises"]] == [
            (BENCH_ID, None, 3),
            (None, "Cable Thing", 2),
        ]
        start = c.get(f"/gym/start?routine_id={r.json()['id']}", headers=h).json()["exercises"]
        assert [e["key"] for e in start] == [BENCH_ID, "own:cable thing"]
        unknown = c.post(f"/gym/routines?from_workout={uuid4()}", headers=h, json={"name": "X"})
        assert unknown.status_code == 404


def test_routine_limits(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        h = auth()
        for body in (
            {"name": "", "exercises": PUSH["exercises"]},
            {"name": "x" * 61, "exercises": PUSH["exercises"]},
            {"name": "Empty", "exercises": []},
            {"name": "Big", "exercises": [{"name": "bench", "sets": 11}]},
            {"name": "No exercises given"},
            {"name": "Blank", "exercises": [{"name": "  ", "sets": 3}]},
        ):
            assert c.post("/gym/routines", headers=h, json=body).status_code == 422, body


def test_routine_keeps_an_own_exercise_own(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        h = auth()
        body = {"name": "Mine", "exercises": [{"name": "bench", "key": "own:bench", "sets": 3}]}
        made = c.post("/gym/routines", headers=h, json=body).json()
        assert made["exercises"][0]["exercise_id"] is None
        assert made["exercises"][0]["key"] == "own:bench"
        changed = c.put(f"/gym/routines/{made['id']}", headers=h, json=body).json()
        assert changed["exercises"][0]["key"] == "own:bench"
