from collections.abc import Sequence
from datetime import datetime
from typing import Any, Literal
from uuid import uuid4

import psycopg
from conftest import AUDIENCE, ISSUER, claims, sign
from fastapi.testclient import TestClient

from bloom.errors import ModelError
from bloom.food_catalog import FoodItem
from bloom.food_match import FoodMatcher, Match
from bloom.main import create_app
from bloom.meal_card import ParsedFood, ParsedMeal
from bloom.meal_parser import FakeMealParser, MealParser, ParseResult
from bloom.settings import Settings

MEAL = "pasta with chicken and a yoghurt"


class BrokenParser:
    async def parse(self, text: str, catalog: Sequence[FoodItem]) -> ParseResult:
        raise ModelError("meal_parse: APIConnectionError")


def client(
    database_url: str,
    jwks_url: str,
    parser: MealParser | None = None,
    food_matcher: FoodMatcher | None = None,
    **settings: Any,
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
        meal_parser=parser or FakeMealParser(),
        food_matcher=food_matcher,
    )
    return TestClient(app)


def auth(subject: str | None = None) -> dict[str, str]:
    return {"Authorization": f"Bearer {sign(claims(sub=subject or str(uuid4())))}"}


def one(database_url: str, sql: str, params: Sequence[Any] = ()) -> Any:
    with psycopg.connect(database_url) as conn:
        row = conn.execute(sql, params).fetchone()
    assert row
    return row[0]


def test_meal_routes_need_a_token(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        assert c.post("/meals/parse", json={"text": MEAL}).status_code == 401
        item = {"catalog_id": "pasta", "grams": 80, "amount_source": "assumed"}
        assert c.post("/meals", json={"items": [item]}).status_code == 401


def test_parse_returns_a_card_and_a_trace(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        response = c.post("/meals/parse", json={"text": MEAL}, headers=auth())
    assert response.status_code == 200
    body = response.json()
    assert len(body["card"]["items"]) == 3
    trace_id = body["trace_id"]
    assert one(database_url, "select kind from trace where id = %s", (trace_id,)) == "log"
    with psycopg.connect(database_url) as conn:
        rows = conn.execute(
            "select step, output from trace_step where trace_id = %s order by seq", (trace_id,)
        ).fetchall()
    assert [step for step, _ in rows] == ["parse", "match", "amounts", "line"]
    # Same shape as the coach's steps, so one trace panel can show both.
    assert all(set(output) == {"summary", "detail"} for _, output in rows)
    assert rows[1][1]["summary"] == "Matched 3 foods"
    outputs = " ".join(str(output) for _, output in rows)
    assert "with" not in outputs
    assert "'chicken'" not in outputs


def test_parse_without_food_gives_an_empty_card(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        card = c.post("/meals/parse", json={"text": "hello there"}, headers=auth()).json()["card"]
    assert card["items"] == [] or all(item["catalog_id"] is None for item in card["items"])
    assert card["line"] is None


def test_parser_failure_is_503_and_saves_nothing(database_url: str, jwks_url: str) -> None:
    before = one(database_url, "select count(*) from trace")
    with client(database_url, jwks_url, BrokenParser()) as c:
        response = c.post("/meals/parse", json={"text": MEAL}, headers=auth())
    assert response.status_code == 503
    assert response.json() == {"detail": "Bloom can't read that meal right now"}
    assert one(database_url, "select count(*) from trace") == before


class OliveOilMatcher:
    kind: Literal["meaning", "spelling"] = "meaning"
    threshold = 0.6

    async def rank(self, names: Sequence[str], n: int = 3) -> list[list[Match]]:
        return [[Match("olive_oil", 0.9), Match("pasta", 0.5)] for _ in names]


class BrokenMatcher:
    kind: Literal["meaning", "spelling"] = "meaning"
    threshold = 0.6

    async def rank(self, names: Sequence[str], n: int = 3) -> list[list[Match]]:
        raise ModelError("embedding failed: APIConnectionError")


def match_detail(database_url: str, trace_id: str) -> Any:
    return one(
        database_url,
        "select output->'detail' from trace_step where trace_id = %s and step = 'match'",
        (trace_id,),
    )


def test_unknown_food_gets_suggestions_by_meaning(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url, food_matcher=OliveOilMatcher()) as c:
        body = c.post("/meals/parse", json={"text": "tiramisu"}, headers=auth()).json()
    item = body["card"]["items"][0]
    assert item["catalog_id"] is None
    assert item["suggestions"][0]["catalog_id"] == "olive_oil"
    assert match_detail(database_url, body["trace_id"])["suggested_by"] == "meaning"


def test_suggestions_fall_back_to_spelling(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url, food_matcher=BrokenMatcher()) as c:
        response = c.post("/meals/parse", json={"text": "tiramisu"}, headers=auth())
    assert response.status_code == 200
    body = response.json()
    assert body["card"]["items"][0]["suggestions"]
    assert match_detail(database_url, body["trace_id"])["suggested_by"] == "spelling"


class SpaghettiParser:
    async def parse(self, text: str, catalog: Sequence[FoodItem]) -> ParseResult:
        meal = ParsedMeal(foods=[ParsedFood(words="spaghetti", grams=200)])
        return ParseResult(meal=meal, usage=None, duration_ms=0)


def test_synonym_fills_in_the_catalog_food(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url, SpaghettiParser(), food_matcher=OliveOilMatcher()) as c:
        body = c.post("/meals/parse", json={"text": "200 g spaghetti"}, headers=auth()).json()
    (item,) = body["card"]["items"]
    assert (item["catalog_id"], item["grams"], item["amount_source"]) == ("pasta", 200, "said")
    detail = match_detail(database_url, body["trace_id"])
    assert detail["synonym"] == ["pasta"]
    assert detail["matched"] == ["pasta"]
    assert (
        one(database_url, "select policy_version from trace where id = %s", (body["trace_id"],))
        == "meal-parse-v2"
    )
    assert "spaghetti" not in str(detail)


def confirm(database_url: str, jwks_url: str, items: list[dict[str, Any]]) -> Any:
    with client(database_url, jwks_url) as c:
        return c.post("/meals", json={"items": items}, headers=auth())


def test_confirm_recomputes_numbers(database_url: str, jwks_url: str) -> None:
    item = {"catalog_id": "pasta", "grams": 80, "amount_source": "assumed", "kcal": 1}
    response = confirm(database_url, jwks_url, [item])
    assert response.status_code == 201
    log_id = response.json()["id"]
    payload = one(database_url, "select payload from log_entry where id = %s", (log_id,))
    assert payload["items"][0]["kcal"] == 285
    assert one(database_url, "select kind from log_entry where id = %s", (log_id,)) == "meal"


def test_confirm_rejects_unknown_catalog_id(database_url: str, jwks_url: str) -> None:
    item = {"catalog_id": "unicorn_steak", "grams": 80, "amount_source": "said"}
    assert confirm(database_url, jwks_url, [item]).status_code == 422


def test_confirm_needs_grams_for_known_food(database_url: str, jwks_url: str) -> None:
    item = {"catalog_id": "pasta", "grams": None, "amount_source": "assumed"}
    assert confirm(database_url, jwks_url, [item]).status_code == 422


def test_unknown_food_keeps_only_its_name(database_url: str, jwks_url: str) -> None:
    long_name = {"catalog_id": None, "name": "  " + "k" * 80, "amount_source": "assumed"}
    response = confirm(database_url, jwks_url, [long_name])
    assert response.status_code == 201
    payload = one(
        database_url, "select payload from log_entry where id = %s", (response.json()["id"],)
    )
    assert payload["items"][0]["name"] == "k" * 60
    blank = {"catalog_id": None, "name": "   ", "amount_source": "assumed"}
    assert confirm(database_url, jwks_url, [blank]).status_code == 422


def test_confirm_does_not_store_the_sentence(database_url: str, jwks_url: str) -> None:
    headers = auth()
    with client(database_url, jwks_url) as c:
        parsed = c.post("/meals/parse", json={"text": MEAL + ", kapsalon"}, headers=headers).json()
        items = [
            {**item, "name": item["name"] if item["catalog_id"] is None else None}
            for item in parsed["card"]["items"]
        ]
        body = {"items": items, "trace_id": parsed["trace_id"]}
        response = c.post("/meals", json=body, headers=headers)
    assert response.status_code == 201
    log_id = response.json()["id"]
    payload = one(database_url, "select payload from log_entry where id = %s", (log_id,))
    assert set(payload) == {"items"}
    for item in payload["items"]:
        assert (item["name"] is None) == (item["catalog_id"] is not None)
    assert MEAL not in str(payload)


def test_meals_belong_to_the_signed_in_user(database_url: str, jwks_url: str) -> None:
    subject = str(uuid4())
    with client(database_url, jwks_url) as c:
        user_id = c.get("/me", headers=auth(subject)).json()["id"]
        item = {"catalog_id": "pasta", "grams": 80, "amount_source": "assumed"}
        log_id = c.post("/meals", json={"items": [item]}, headers=auth(subject)).json()["id"]
    owner = one(database_url, "select user_id from log_entry where id = %s", (log_id,))
    assert str(owner) == user_id


def test_someone_elses_trace_is_rejected(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        trace_id = c.post("/meals/parse", json={"text": MEAL}, headers=auth()).json()["trace_id"]
        item = {"catalog_id": "pasta", "grams": 80, "amount_source": "assumed"}
        body = {"items": [item], "trace_id": trace_id}
        assert c.post("/meals", json=body, headers=auth()).status_code == 422


def test_dev_page_is_served(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        response = c.get("/dev/meal")
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/html")
    assert "/meals/parse" in response.text
    assert "Authorization" in response.text
    with client(database_url, jwks_url, dev_routes=False) as c:
        assert c.get("/dev/meal").status_code == 404
        # The routes themselves are always there; only the page is dev-only.
        assert c.post("/meals/parse", json={"text": MEAL}, headers=auth()).status_code == 200


DAY = {"from": "2026-11-24T00:00:00+01:00", "to": "2026-11-25T00:00:00+01:00"}
PASTA = {"catalog_id": "pasta", "grams": 80, "amount_source": "assumed"}


def save(
    c: TestClient, headers: dict[str, str], items: list[dict[str, Any]], occurred_at: str
) -> str:
    body = {"items": items, "occurred_at": occurred_at}
    response = c.post("/meals", json=body, headers=headers)
    assert response.status_code == 201
    return str(response.json()["id"])


def listed(c: TestClient, headers: dict[str, str], window: dict[str, str]) -> list[Any]:
    response = c.get("/meals", params=window, headers=headers)
    assert response.status_code == 200
    return list(response.json()["meals"])


def add_sport(database_url: str, subject: str) -> str:
    """A sport row for the user, written directly: listing and deleting meals must skip it."""
    with psycopg.connect(database_url) as conn:
        row = conn.execute(
            "insert into log_entry (user_id, kind, occurred_at, payload)"
            " select id, 'sport', '2026-11-24T10:00:00+01:00', '{}'::jsonb"
            " from app_user where entra_subject = %s returning id",
            (subject,),
        ).fetchone()
    assert row
    return str(row[0])


def test_list_needs_a_token(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        assert c.get("/meals", params=DAY).status_code == 401


def test_list_returns_own_meals_in_the_window(database_url: str, jwks_url: str) -> None:
    alice, bob = auth(), auth()
    with client(database_url, jwks_url) as c:
        first = save(c, alice, [PASTA], "2026-11-24T08:00:00+01:00")
        save(c, alice, [PASTA], "2026-11-25T08:00:00+01:00")
        save(c, bob, [PASTA], "2026-11-24T09:00:00+01:00")
        meals = listed(c, alice, DAY)
    assert [meal["id"] for meal in meals] == [first]
    item = meals[0]["items"][0]
    assert item["display_name"] == "Pasta (white)"
    assert item["catalog_id"] == "pasta"
    assert item["grams"] == 80


def test_list_is_oldest_first(database_url: str, jwks_url: str) -> None:
    alice = auth()
    with client(database_url, jwks_url) as c:
        late = save(c, alice, [PASTA], "2026-11-24T19:00:00+01:00")
        early = save(c, alice, [PASTA], "2026-11-24T07:00:00+01:00")
        meals = listed(c, alice, DAY)
    assert [meal["id"] for meal in meals] == [early, late]


def test_list_window_uses_the_given_offset(database_url: str, jwks_url: str) -> None:
    alice = auth()
    next_day = {"from": "2026-11-25T00:00:00+01:00", "to": "2026-11-26T00:00:00+01:00"}
    with client(database_url, jwks_url) as c:
        meal = save(c, alice, [PASTA], "2026-11-24T23:30:00+01:00")
        assert [m["id"] for m in listed(c, alice, DAY)] == [meal]
        assert listed(c, alice, next_day) == []


def test_list_shows_unknown_foods_by_name(database_url: str, jwks_url: str) -> None:
    alice = auth()
    with client(database_url, jwks_url) as c:
        unknown = {"name": "kapsalon", "amount_source": "assumed"}
        save(c, alice, [unknown], "2026-11-24T12:00:00+01:00")
        item = listed(c, alice, DAY)[0]["items"][0]
    assert item["display_name"] == "kapsalon"
    assert item["grams"] is None
    assert item["kcal"] is None


def test_list_rejects_bad_windows(database_url: str, jwks_url: str) -> None:
    alice = auth()
    backwards = {"from": DAY["to"], "to": DAY["from"]}
    too_long = {"from": "2026-11-24T00:00:00+01:00", "to": "2026-12-02T00:00:00+01:00"}
    naive = {"from": "2026-11-24T00:00:00", "to": "2026-11-25T00:00:00"}
    with client(database_url, jwks_url) as c:
        for window in (backwards, too_long, naive):
            assert c.get("/meals", params=window, headers=alice).status_code == 422


def test_list_ignores_other_kinds(database_url: str, jwks_url: str) -> None:
    subject = str(uuid4())
    alice = auth(subject)
    with client(database_url, jwks_url) as c:
        meal = save(c, alice, [PASTA], "2026-11-24T08:00:00+01:00")
        add_sport(database_url, subject)
        assert [m["id"] for m in listed(c, alice, DAY)] == [meal]


def test_delete_needs_a_token(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        assert c.delete(f"/meals/{uuid4()}").status_code == 401


def test_delete_removes_own_meal_and_keeps_its_trace(database_url: str, jwks_url: str) -> None:
    alice = auth()
    with client(database_url, jwks_url) as c:
        trace_id = c.post("/meals/parse", json={"text": MEAL}, headers=alice).json()["trace_id"]
        body = {"items": [PASTA], "occurred_at": "2026-11-24T08:00:00+01:00", "trace_id": trace_id}
        meal = c.post("/meals", json=body, headers=alice).json()["id"]
        response = c.delete(f"/meals/{meal}", headers=alice)
        assert response.status_code == 204
        assert listed(c, alice, DAY) == []
    assert one(database_url, "select count(*) from trace where id = %s", (trace_id,)) == 1


def test_delete_hides_other_users_meals(database_url: str, jwks_url: str) -> None:
    alice, bob = auth(), auth()
    with client(database_url, jwks_url) as c:
        meal = save(c, alice, [PASTA], "2026-11-24T08:00:00+01:00")
        assert c.delete(f"/meals/{meal}", headers=bob).status_code == 404
        assert [m["id"] for m in listed(c, alice, DAY)] == [meal]


def test_delete_unknown_id_is_404(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        assert c.delete(f"/meals/{uuid4()}", headers=auth()).status_code == 404


def test_delete_leaves_other_kinds(database_url: str, jwks_url: str) -> None:
    subject = str(uuid4())
    alice = auth(subject)
    with client(database_url, jwks_url) as c:
        save(c, alice, [PASTA], "2026-11-24T08:00:00+01:00")
        sport = add_sport(database_url, subject)
        assert c.delete(f"/meals/{sport}", headers=alice).status_code == 404
    assert one(database_url, "select count(*) from log_entry where id = %s", (sport,)) == 1


def test_list_gives_the_normal_portion(database_url: str, jwks_url: str) -> None:
    # The edit card offers small, normal and big from it.
    alice = auth()
    with client(database_url, jwks_url) as c:
        save(c, alice, [PASTA, {"name": "kapsalon", "amount_source": "assumed"}], DAY["from"])
        items = listed(c, alice, DAY)[0]["items"]
    assert [item["portion_g"] for item in items] == [80, None]


def test_update_needs_a_token(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        assert c.put(f"/meals/{uuid4()}", json={"items": [PASTA]}).status_code == 401


def test_update_replaces_items_and_keeps_time_and_trace(database_url: str, jwks_url: str) -> None:
    alice = auth()
    with client(database_url, jwks_url) as c:
        trace_id = c.post("/meals/parse", json={"text": MEAL}, headers=alice).json()["trace_id"]
        body = {"items": [PASTA], "occurred_at": "2026-11-24T08:00:00+01:00", "trace_id": trace_id}
        meal = c.post("/meals", json=body, headers=alice).json()["id"]
        edited = {"catalog_id": "pasta", "grams": 200, "amount_source": "edited"}
        response = c.put(f"/meals/{meal}", json={"items": [edited]}, headers=alice)
        assert response.status_code == 200
        assert response.json()["items"][0]["kcal"] == 712  # recomputed: 356 kcal per 100 g
        meals = listed(c, alice, DAY)
    assert [m["id"] for m in meals] == [meal]
    assert meals[0]["items"][0]["grams"] == 200
    # Compare moments, not text: the database may answer in another time zone.
    assert datetime.fromisoformat(meals[0]["occurred_at"]) == datetime.fromisoformat(
        "2026-11-24T07:00:00+00:00"
    )
    assert (
        str(one(database_url, "select trace_id from log_entry where id = %s", (meal,))) == trace_id
    )


def test_update_hides_other_users_meals(database_url: str, jwks_url: str) -> None:
    alice, bob = auth(), auth()
    with client(database_url, jwks_url) as c:
        meal = save(c, alice, [PASTA], "2026-11-24T08:00:00+01:00")
        edited = {"catalog_id": "pasta", "grams": 200, "amount_source": "edited"}
        assert c.put(f"/meals/{meal}", json={"items": [edited]}, headers=bob).status_code == 404
        assert listed(c, alice, DAY)[0]["items"][0]["grams"] == 80


def test_update_checks_items_like_a_new_meal(database_url: str, jwks_url: str) -> None:
    alice = auth()
    with client(database_url, jwks_url) as c:
        meal = save(c, alice, [PASTA], "2026-11-24T08:00:00+01:00")
        unknown = {"catalog_id": "not_a_food", "grams": 10, "amount_source": "edited"}
        assert c.put(f"/meals/{meal}", json={"items": [unknown]}, headers=alice).status_code == 422
        assert c.put(f"/meals/{meal}", json={"items": []}, headers=alice).status_code == 422


def test_update_leaves_other_kinds(database_url: str, jwks_url: str) -> None:
    subject = str(uuid4())
    alice = auth(subject)
    with client(database_url, jwks_url) as c:
        save(c, alice, [PASTA], "2026-11-24T08:00:00+01:00")
        sport = add_sport(database_url, subject)
        assert c.put(f"/meals/{sport}", json={"items": [PASTA]}, headers=alice).status_code == 404
    assert one(database_url, "select payload from log_entry where id = %s", (sport,)) == {}


SOYA_CODE = "5411188112709"


def seed_product(database_url: str, barcode: str = SOYA_CODE, kcal: float = 39) -> None:
    with psycopg.connect(database_url) as conn:
        conn.execute(
            "insert into product (barcode, name, brand, kcal_100g, protein_g_100g, serving_g)"
            " values (%s, 'Alpro Soya Plain', 'Alpro', %s, 3.0, 250)"
            " on conflict (barcode) do update set kcal_100g = excluded.kcal_100g",
            (barcode, kcal),
        )


def product_item(grams: float | None = 250, **extra: Any) -> dict[str, Any]:
    return {"barcode": SOYA_CODE, "grams": grams, "amount_source": "assumed", **extra}


def test_confirm_product_recomputes_numbers(database_url: str, jwks_url: str) -> None:
    seed_product(database_url)
    response = confirm(database_url, jwks_url, [product_item(kcal=1)])
    assert response.status_code == 201
    [item] = response.json()["items"]
    assert item["barcode"] == SOYA_CODE
    assert item["kcal"] == 98
    assert item["protein_g"] == 7.5
    assert item["name"] is None


def test_confirm_rejects_unknown_product(database_url: str, jwks_url: str) -> None:
    item = {"barcode": "4006381333931", "grams": 100, "amount_source": "assumed"}
    assert confirm(database_url, jwks_url, [item]).status_code == 422
    bad = {"barcode": "12ab", "grams": 100, "amount_source": "assumed"}
    assert confirm(database_url, jwks_url, [bad]).status_code == 422


def test_confirm_rejects_catalog_and_barcode_together(database_url: str, jwks_url: str) -> None:
    seed_product(database_url)
    response = confirm(database_url, jwks_url, [product_item(catalog_id="pasta")])
    assert response.status_code == 422


def test_product_needs_grams(database_url: str, jwks_url: str) -> None:
    seed_product(database_url)
    assert confirm(database_url, jwks_url, [product_item(grams=None)]).status_code == 422


WINDOW = {"from": "2026-11-26T00:00:00+01:00", "to": "2026-11-27T00:00:00+01:00"}


def test_list_shows_product_name_and_portion(database_url: str, jwks_url: str) -> None:
    seed_product(database_url)
    headers = auth()
    with client(database_url, jwks_url) as c:
        body = {"items": [product_item()], "occurred_at": "2026-11-26T08:00:00+01:00"}
        assert c.post("/meals", json=body, headers=headers).status_code == 201
        meals = c.get("/meals", params=WINDOW, headers=headers).json()["meals"]
    [item] = meals[0]["items"]
    assert item["display_name"] == "Alpro Soya Plain (Alpro)"
    assert item["portion_g"] == 250


def test_update_product_meal_uses_the_current_row(database_url: str, jwks_url: str) -> None:
    seed_product(database_url)
    headers = auth()
    with client(database_url, jwks_url) as c:
        meal_id = c.post("/meals", json={"items": [product_item()]}, headers=headers).json()["id"]
        seed_product(database_url, kcal=50)
        response = c.put(
            f"/meals/{meal_id}", json={"items": [product_item(grams=125)]}, headers=headers
        )
    seed_product(database_url, kcal=39)
    assert response.status_code == 200
    assert response.json()["items"][0]["kcal"] == 62


def test_old_meals_without_barcode_still_list(database_url: str, jwks_url: str) -> None:
    subject = str(uuid4())
    headers = auth(subject)
    with client(database_url, jwks_url) as c:
        c.get("/me", headers=headers)
        user_id = one(database_url, "select id from app_user where entra_subject = %s", (subject,))
        old = {
            "items": [
                {
                    "catalog_id": "pasta",
                    "name": None,
                    "grams": 80,
                    "kcal": 285,
                    "protein_g": 10.0,
                    "amount_source": "said",
                }
            ]
        }
        with psycopg.connect(database_url) as conn:
            conn.execute(
                "insert into log_entry (user_id, kind, occurred_at, payload)"
                " values (%s, 'meal', '2026-11-26T09:00:00+01:00', %s)",
                (user_id, psycopg.types.json.Jsonb(old)),
            )
        meals = c.get("/meals", params=WINDOW, headers=headers).json()["meals"]
    assert meals[0]["items"][0]["barcode"] is None
