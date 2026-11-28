import base64
import json
from collections.abc import Sequence
from pathlib import Path
from typing import Any, Literal
from uuid import uuid4

import psycopg
from conftest import AUDIENCE, ISSUER, claims, sign
from fastapi.testclient import TestClient

from bloom.errors import ModelError
from bloom.food_match import FoodMatcher, Match
from bloom.main import create_app
from bloom.photo_parser import PhotoFood, PhotoParser, PhotoResult
from bloom.photo_routes import MAX_PHOTO_BYTES
from bloom.settings import Settings

JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 64
PHOTO = base64.b64encode(JPEG).decode()
IDS = {
    "rice": "white_rice",
    "white rice": "white_rice",
    "grilled chicken": "chicken_breast",
    "broccoli": "broccoli",
    "pale grain": "white_rice",
    "pale bird": "chicken_breast",
    "green floret": "broccoli",
}


class PlateMatcher:
    """Knows the fake plate: every food scores high except when told otherwise."""

    kind: Literal["meaning", "spelling"] = "meaning"
    threshold = 0.6

    def __init__(self, score: float = 0.9) -> None:
        self.score = score

    async def rank(self, names: Sequence[str], n: int = 3) -> list[list[Match]]:
        return [
            [Match(IDS.get(name, "pasta"), self.score), Match("olive_oil", 0.2)] for name in names
        ]


class BrokenMatcher:
    kind: Literal["meaning", "spelling"] = "meaning"
    threshold = 0.6

    async def rank(self, names: Sequence[str], n: int = 3) -> list[list[Match]]:
        raise ModelError("embedding failed: APIConnectionError")


class PlatePhotoParser:
    """The usual plate, named with words that are not in the synonym list."""

    async def parse(self, image: bytes, media_type: str) -> PhotoResult:
        foods = [
            PhotoFood(name="pale grain", grams=150),
            PhotoFood(name="pale bird", grams=120),
            PhotoFood(name="green floret", grams=80),
        ]
        return PhotoResult(foods=foods, usage=None, duration_ms=0)


class RicePhotoParser:
    async def parse(self, image: bytes, media_type: str) -> PhotoResult:
        foods = [PhotoFood(name="rice", grams=150), PhotoFood(name="white rice", grams=80)]
        return PhotoResult(foods=foods, usage=None, duration_ms=0)


class PastaPhotoParser:
    async def parse(self, image: bytes, media_type: str) -> PhotoResult:
        foods = [PhotoFood(name="spaghetti", grams=150), PhotoFood(name="pasta", grams=80)]
        return PhotoResult(foods=foods, usage=None, duration_ms=0)


class BrokenPhotoParser:
    async def parse(self, image: bytes, media_type: str) -> PhotoResult:
        raise ModelError("photo_parse: APIConnectionError")


class EmptyPhotoParser:
    async def parse(self, image: bytes, media_type: str) -> PhotoResult:
        return PhotoResult(foods=[], usage=None, duration_ms=0)


def client(
    database_url: str,
    jwks_url: str,
    food_matcher: FoodMatcher | None = None,
    photo_parser: PhotoParser | None = None,
) -> TestClient:
    app = create_app(
        Settings(
            database_url=database_url,
            auth_issuer=ISSUER,
            auth_audience=AUDIENCE,
            auth_jwks_url=jwks_url,
        ),
        food_matcher=food_matcher or PlateMatcher(),
        photo_parser=photo_parser or PlatePhotoParser(),
    )
    return TestClient(app)


def auth(subject: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {sign(claims(sub=subject))}"}


def one(database_url: str, sql: str, params: Sequence[Any] = ()) -> Any:
    with psycopg.connect(database_url) as conn:
        row = conn.execute(sql, params).fetchone()
    assert row
    return row[0]


def trace_rows(database_url: str, trace_id: str) -> list[tuple[str, Any]]:
    with psycopg.connect(database_url) as conn:
        return conn.execute(
            "select step, output from trace_step where trace_id = %s order by seq", (trace_id,)
        ).fetchall()


def test_photo_route_needs_a_token(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        assert c.post("/meals/photo", json={"image": PHOTO}).status_code == 401


def test_photo_gives_a_card_and_a_trace(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        response = c.post("/meals/photo", json={"image": PHOTO}, headers=auth(str(uuid4())))
    assert response.status_code == 200
    body = response.json()
    items = body["card"]["items"]
    assert len(items) == 3
    assert {item["amount_source"] for item in items} == {"estimated"}
    assert [item["grams"] for item in items] == [150, 120, 80]
    trace_id = body["trace_id"]
    assert (
        one(database_url, "select policy_version from trace where id = %s", (trace_id,))
        == "meal-photo-v2"
    )
    rows = trace_rows(database_url, trace_id)
    assert [step for step, _ in rows] == ["parse", "match", "amounts", "line"]
    assert rows[0][1]["detail"] == {"foods": 3, "with_grams": 3}
    assert rows[2][1]["summary"] == "3 estimated, 0 assumed"
    assert rows[1][1]["detail"]["matcher"] == "meaning"
    assert rows[1][1]["detail"]["foods"][0] == {
        "catalog_id": "white_rice",
        "score": 0.9,
        "by": "meaning",
    }
    outputs = " ".join(str(output) for _, output in rows)
    assert "grilled chicken" not in outputs
    assert "white rice " not in outputs
    assert PHOTO not in outputs


def test_low_score_becomes_unknown_with_suggestions(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url, PlateMatcher(score=0.3)) as c:
        response = c.post("/meals/photo", json={"image": PHOTO}, headers=auth(str(uuid4())))
    body = response.json()
    first = body["card"]["items"][0]
    assert first["catalog_id"] is None
    assert first["suggestions"][0]["catalog_id"] == "white_rice"
    detail = trace_rows(database_url, body["trace_id"])[1][1]["detail"]
    assert detail["foods"][0] == {"catalog_id": None, "score": 0.3, "by": "meaning"}
    amounts = trace_rows(database_url, body["trace_id"])[2][1]["detail"]["items"]
    assert amounts[0] == {"catalog_id": None, "grams": None, "amount_source": "assumed"}
    assert trace_rows(database_url, body["trace_id"])[2][1]["summary"] == "0 estimated, 3 assumed"


def test_foods_matched_to_the_same_catalog_food_become_one_item(
    database_url: str, jwks_url: str
) -> None:
    with client(database_url, jwks_url, photo_parser=RicePhotoParser()) as c:
        response = c.post("/meals/photo", json={"image": PHOTO}, headers=auth(str(uuid4())))
    items = response.json()["card"]["items"]
    assert [(item["catalog_id"], item["grams"]) for item in items] == [("white_rice", 230)]


def test_synonyms_fill_in_foods_the_matcher_would_miss(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url, PlateMatcher(score=0.3), PastaPhotoParser()) as c:
        response = c.post("/meals/photo", json={"image": PHOTO}, headers=auth(str(uuid4())))
    body = response.json()
    items = body["card"]["items"]
    assert [(item["catalog_id"], item["grams"]) for item in items] == [("pasta", 230)]
    detail = trace_rows(database_url, body["trace_id"])[1][1]["detail"]
    assert [food["by"] for food in detail["foods"]] == ["synonym", "synonym"]
    assert [food["catalog_id"] for food in detail["foods"]] == ["pasta", "pasta"]


def test_match_step_says_how_each_food_was_matched(database_url: str, jwks_url: str) -> None:
    class MixedParser:
        async def parse(self, image: bytes, media_type: str) -> PhotoResult:
            foods = [
                PhotoFood(name="spaghetti", grams=150),
                PhotoFood(name="pale grain", grams=None),
            ]
            return PhotoResult(foods=foods, usage=None, duration_ms=0)

    with client(database_url, jwks_url, photo_parser=MixedParser()) as c:
        body = c.post("/meals/photo", json={"image": PHOTO}, headers=auth(str(uuid4()))).json()
    detail = trace_rows(database_url, body["trace_id"])[1][1]["detail"]
    assert detail["foods"] == [
        {"catalog_id": "pasta", "score": 1.0, "by": "synonym"},
        {"catalog_id": "white_rice", "score": 0.9, "by": "meaning"},
    ]


def test_bad_images_are_refused(database_url: str, jwks_url: str) -> None:
    user = str(uuid4())
    png = base64.b64encode(b"\x89PNG\r\n\x1a\n" + b"\x00" * 64).decode()
    huge = base64.b64encode(b"\xff\xd8\xff" + b"\x00" * MAX_PHOTO_BYTES).decode()
    with client(database_url, jwks_url) as c:
        for image in ("not base64!!", png, huge):
            response = c.post("/meals/photo", json={"image": image}, headers=auth(user))
            assert response.status_code == 422
    assert (
        one(
            database_url,
            "select count(*) from trace where user_id in (select id from app_user"
            " where entra_subject = %s)",
            (user,),
        )
        == 0
    )


def test_photo_matching_falls_back_to_spelling(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url, BrokenMatcher()) as c:
        response = c.post("/meals/photo", json={"image": PHOTO}, headers=auth(str(uuid4())))
    assert response.status_code == 200
    body = response.json()
    assert len(body["card"]["items"]) == 3
    detail = trace_rows(database_url, body["trace_id"])[1][1]["detail"]
    assert detail["matcher"] == "spelling"
    assert detail["threshold"] == 0.8


def test_model_error_gives_503(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url, photo_parser=BrokenPhotoParser()) as c:
        response = c.post("/meals/photo", json={"image": PHOTO}, headers=auth(str(uuid4())))
    assert response.status_code == 503
    assert response.json() == {"detail": "Bloom can't read that photo right now"}


def test_empty_plate_gives_an_empty_card(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url, photo_parser=EmptyPhotoParser()) as c:
        response = c.post("/meals/photo", json={"image": PHOTO}, headers=auth(str(uuid4())))
    assert response.status_code == 200
    assert response.json()["card"]["items"] == []


def test_saved_photo_meal_keeps_estimated(database_url: str, jwks_url: str) -> None:
    headers = auth(str(uuid4()))
    with client(database_url, jwks_url) as c:
        trace_id = c.post("/meals/photo", json={"image": PHOTO}, headers=headers).json()["trace_id"]
        item = {"catalog_id": "white_rice", "grams": 150, "amount_source": "estimated"}
        response = c.post("/meals", json={"items": [item], "trace_id": trace_id}, headers=headers)
    assert response.status_code == 201
    assert response.json()["items"][0]["amount_source"] == "estimated"


EDITS_SQL = Path(__file__).parent.parent / "evals" / "photo_edits.sql"


def edits_for(database_url: str, meal_id: str) -> tuple[int, int, int, int]:
    with psycopg.connect(database_url) as conn:
        rows = conn.execute(EDITS_SQL.read_text(encoding="utf-8")).fetchall()
    (row,) = [r for r in rows if str(r[0]) == meal_id]
    return row[1], row[2], row[3], row[4]


def test_photo_edits_query(database_url: str, jwks_url: str) -> None:
    headers = auth(str(uuid4()))
    with client(database_url, jwks_url) as c:
        trace_id = c.post("/meals/photo", json={"image": PHOTO}, headers=headers).json()["trace_id"]
        item = {"catalog_id": "white_rice", "grams": 200, "amount_source": "estimated"}
        chicken = {"catalog_id": "chicken_breast", "grams": 120, "amount_source": "estimated"}
        saved = c.post(
            "/meals", json={"items": [item, chicken], "trace_id": trace_id}, headers=headers
        )
    assert saved.status_code == 201
    added, removed, changed, grams = edits_for(database_url, saved.json()["id"])
    assert (added, removed, changed, grams) == (0, 1, 1, 50)


def test_photo_edits_query_still_counts_a_v1_meal(database_url: str, jwks_url: str) -> None:
    headers = auth(str(uuid4()))
    with client(database_url, jwks_url) as c:
        trace_id = c.post("/meals/photo", json={"image": PHOTO}, headers=headers).json()["trace_id"]
        with psycopg.connect(database_url) as conn:
            conn.execute(
                "update trace set policy_version = 'meal-photo-v1' where id = %s", (trace_id,)
            )
        item = {"catalog_id": "white_rice", "grams": 200, "amount_source": "estimated"}
        saved = c.post("/meals", json={"items": [item], "trace_id": trace_id}, headers=headers)
    assert saved.status_code == 201
    assert edits_for(database_url, saved.json()["id"])[0] == 0


def test_photo_edits_pair_unknown_guesses_with_picked_foods(
    database_url: str, jwks_url: str
) -> None:
    headers = auth(str(uuid4()))
    with client(database_url, jwks_url, PlateMatcher(score=0.3)) as c:
        trace_id = c.post("/meals/photo", json={"image": PHOTO}, headers=headers).json()["trace_id"]
        picked = [
            {"catalog_id": "white_rice", "grams": 150, "amount_source": "estimated"},
            {"catalog_id": "banana", "grams": 100, "amount_source": "estimated"},
        ]
        saved = c.post("/meals", json={"items": picked, "trace_id": trace_id}, headers=headers)
    assert saved.status_code == 201
    # three unknown guesses, two picked foods: two changed, one dropped, none added
    assert edits_for(database_url, saved.json()["id"]) == (0, 1, 2, 0)


def test_photo_edits_add_up_items_with_the_same_id(database_url: str, jwks_url: str) -> None:
    headers = auth(str(uuid4()))
    rice = [
        {"catalog_id": "white_rice", "grams": 150, "amount_source": "estimated"},
        {"catalog_id": "white_rice", "grams": 80, "amount_source": "estimated"},
    ]
    with client(database_url, jwks_url) as c:
        trace_id = c.post("/meals/photo", json={"image": PHOTO}, headers=headers).json()["trace_id"]
        # The photo flow merges same-id foods, so write the two-row guess into the trace.
        with psycopg.connect(database_url) as conn:
            conn.execute(
                "update trace_step set output = %s::jsonb where trace_id = %s and step = 'amounts'",
                (json.dumps({"summary": "x", "detail": {"items": rice}}), trace_id),
            )
        saved = c.post("/meals", json={"items": rice, "trace_id": trace_id}, headers=headers)
    assert saved.status_code == 201
    assert edits_for(database_url, saved.json()["id"]) == (0, 0, 0, 0)
