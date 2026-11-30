from collections.abc import AsyncIterator, Sequence
from contextlib import asynccontextmanager
from typing import Any
from uuid import uuid4

import psycopg
from conftest import AUDIENCE, ISSUER, claims, sign
from fastapi.testclient import TestClient

from bloom.main import create_app
from bloom.meal_card import Lang
from bloom.product_lookup import FakeLookup, LookupResult, ProductLookupError
from bloom.settings import Settings

SOYA = "5411188112709"
CRISPBREAD = "8710398500366"
GRANOLA = "5400141000016"
CRACKERS = "5410041001204"
UNKNOWN = "4006381333931"


class CountingLookup:
    """The fake products, counting calls; `down` makes every call fail like a network error."""

    kind = "fake"

    def __init__(self) -> None:
        self.fake = FakeLookup()
        self.calls = 0
        self.down = False

    async def lookup(self, barcode: str, lang: Lang) -> LookupResult:
        self.calls += 1
        if self.down:
            raise ProductLookupError("ConnectError")
        return await self.fake.lookup(barcode, lang)


def client(database_url: str, jwks_url: str, lookup: CountingLookup) -> TestClient:
    app = create_app(
        Settings(
            database_url=database_url,
            auth_issuer=ISSUER,
            auth_audience=AUDIENCE,
            auth_jwks_url=jwks_url,
        ),
        product_lookup=lookup,
    )
    return TestClient(app)


def auth(subject: str | None = None) -> dict[str, str]:
    return {"Authorization": f"Bearer {sign(claims(sub=subject or str(uuid4())))}"}


def one(database_url: str, sql: str, params: Sequence[Any] = ()) -> Any:
    with psycopg.connect(database_url) as conn:
        row = conn.execute(sql, params).fetchone()
    return row[0] if row else None


def forget(database_url: str, *codes: str) -> None:
    """The test database is shared: start each test without cached rows for its codes."""
    with psycopg.connect(database_url) as conn:
        conn.execute("delete from product where barcode = any(%s)", (list(codes),))


def steps(database_url: str, trace_id: str) -> list[tuple[str, Any]]:
    with psycopg.connect(database_url) as conn:
        return conn.execute(
            "select step, output from trace_step where trace_id = %s order by seq", (trace_id,)
        ).fetchall()


def only_trace(database_url: str, subject: str) -> str:
    """The one trace of a user who scanned once."""
    return str(
        one(
            database_url,
            "select t.id from trace t join app_user u on u.id = t.user_id"
            " where u.entra_subject = %s",
            (subject,),
        )
    )


def scan(c: TestClient, code: str, headers: dict[str, str] | None = None) -> Any:
    return c.post("/meals/barcode", json={"code": code}, headers=headers or auth())


def test_barcode_route_needs_a_token(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url, CountingLookup()) as c:
        assert c.post("/meals/barcode", json={"code": SOYA}).status_code == 401


def test_found_product_gives_a_card_and_a_trace(database_url: str, jwks_url: str) -> None:
    forget(database_url, SOYA)
    with client(database_url, jwks_url, CountingLookup()) as c:
        response = scan(c, SOYA)
    assert response.status_code == 200
    body = response.json()
    assert body["card"]["title"] == "Alpro Soya Plain (Alpro)"
    [item] = body["card"]["items"]
    assert (item["barcode"], item["grams"], item["kcal"]) == (SOYA, 250, 98)
    trace_id = body["trace_id"]
    policy = one(database_url, "select policy_version from trace where id = %s", (trace_id,))
    assert policy == "meal-barcode-v1"
    rows = steps(database_url, trace_id)
    assert [step for step, _ in rows] == ["lookup", "card"]
    assert rows[0][1]["detail"] == {"barcode": SOYA, "from": "fake", "found": True, "stale": False}
    assert rows[1][1]["summary"] == "250 g by the serving rule"
    assert one(database_url, "select name from product where barcode = %s", (SOYA,))


def test_second_scan_uses_the_cache(database_url: str, jwks_url: str) -> None:
    upca = "012345678905"
    ean = "0" + upca
    lookup = CountingLookup()
    lookup.fake.answers[ean] = lookup.fake.answers[SOYA]
    forget(database_url, ean)
    with client(database_url, jwks_url, lookup) as c:
        assert scan(c, upca).status_code == 200
        second = scan(c, ean)
    assert second.status_code == 200
    assert lookup.calls == 1
    rows = steps(database_url, second.json()["trace_id"])
    assert rows[0][1]["detail"]["from"] == "cache"


def test_stale_row_is_refreshed(database_url: str, jwks_url: str) -> None:
    forget(database_url, CRISPBREAD)
    lookup = CountingLookup()
    with client(database_url, jwks_url, lookup) as c:
        scan(c, CRISPBREAD)
        with psycopg.connect(database_url) as conn:
            conn.execute(
                "update product set fetched_at = now() - interval '31 days' where barcode = %s",
                (CRISPBREAD,),
            )
        assert scan(c, CRISPBREAD).status_code == 200
    assert lookup.calls == 2


def test_stale_row_used_when_lookup_is_down(database_url: str, jwks_url: str) -> None:
    forget(database_url, CRISPBREAD)
    lookup = CountingLookup()
    with client(database_url, jwks_url, lookup) as c:
        scan(c, CRISPBREAD)
        with psycopg.connect(database_url) as conn:
            conn.execute(
                "update product set fetched_at = now() - interval '31 days' where barcode = %s",
                (CRISPBREAD,),
            )
        lookup.down = True
        response = scan(c, CRISPBREAD)
    assert response.status_code == 200
    detail = steps(database_url, response.json()["trace_id"])[0][1]["detail"]
    assert detail["from"] == "cache" and detail["stale"] is True
    # The crispbread has no serving and a 400 g pack: 100 g.
    assert response.json()["card"]["items"][0]["grams"] == 100


def test_lookup_down_without_a_row_is_503(database_url: str, jwks_url: str) -> None:
    forget(database_url, GRANOLA)
    lookup = CountingLookup()
    lookup.down = True
    with client(database_url, jwks_url, lookup) as c:
        response = scan(c, GRANOLA)
    assert response.status_code == 503
    assert response.json()["detail"] == "Bloom can't look that up right now"


def test_not_found_is_404_with_no_name(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url, CountingLookup()) as c:
        subject = str(uuid4())
        response = scan(c, UNKNOWN, auth(subject))
    assert response.status_code == 404
    assert response.json()["detail"] == {"name": None}
    rows = steps(database_url, only_trace(database_url, subject))
    assert rows[0][1]["summary"] == "Not found"


def test_no_kcal_is_404_with_the_name(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url, CountingLookup()) as c:
        subject = str(uuid4())
        response = scan(c, CRACKERS, auth(subject))
    assert response.status_code == 404
    assert response.json()["detail"] == {"name": "Mystery crackers"}
    assert one(database_url, "select 1 from product where barcode = %s", (CRACKERS,)) is None
    rows = steps(database_url, only_trace(database_url, subject))
    assert rows[0][1]["summary"] == "Found, but without kcal"


def test_kj_only_product_gets_a_card(database_url: str, jwks_url: str) -> None:
    forget(database_url, GRANOLA)
    with client(database_url, jwks_url, CountingLookup()) as c:
        response = scan(c, GRANOLA)
    assert response.status_code == 200
    # 382.4 kcal per 100 g, a 45 g serving.
    assert response.json()["card"]["items"][0]["kcal"] == 172


def test_bad_codes_are_422(database_url: str, jwks_url: str) -> None:
    lookup = CountingLookup()
    with client(database_url, jwks_url, lookup) as c:
        assert scan(c, "5411188112708").status_code == 422
        assert scan(c, "12ab").status_code == 422
    assert lookup.calls == 0


def test_scanned_meal_saves_and_lists(database_url: str, jwks_url: str) -> None:
    forget(database_url, SOYA)
    headers = auth()
    with client(database_url, jwks_url, CountingLookup()) as c:
        body = scan(c, SOYA, headers).json()
        [item] = body["card"]["items"]
        saved = c.post(
            "/meals",
            json={
                "items": [item],
                "trace_id": body["trace_id"],
                "occurred_at": "2026-11-26T08:00:00+01:00",
            },
            headers=headers,
        )
        window = {"from": "2026-11-26T00:00:00+01:00", "to": "2026-11-27T00:00:00+01:00"}
        meals = c.get("/meals", params=window, headers=headers).json()["meals"]
    assert saved.status_code == 201
    assert meals[0]["items"][0]["display_name"] == "Alpro Soya Plain (Alpro)"


def test_scanned_upce_is_stored_as_ean13(database_url: str, jwks_url: str) -> None:
    lookup = CountingLookup()
    lookup.fake.answers["0010000000009"] = lookup.fake.answers[SOYA]
    forget(database_url, "0010000000009")
    with client(database_url, jwks_url, lookup) as c:
        response = c.post(
            "/meals/barcode", json={"code": "01000009", "format": "upc_e"}, headers=auth()
        )
    assert response.status_code == 200
    assert response.json()["card"]["items"][0]["barcode"] == "0010000000009"


class PoolCheckingLookup(CountingLookup):
    """Counts the pool connections the app has checked out, and notes the count at each lookup."""

    def __init__(self) -> None:
        super().__init__()
        self.held = 0
        self.checkouts = 0
        self.held_during_lookup: int | None = None

    def watch(self, pool: Any) -> None:
        connection = pool.connection

        @asynccontextmanager
        async def counted(*args: Any, **kwargs: Any) -> AsyncIterator[Any]:
            async with connection(*args, **kwargs) as conn:
                self.held += 1
                self.checkouts += 1
                try:
                    yield conn
                finally:
                    self.held -= 1

        pool.connection = counted

    async def lookup(self, barcode: str, lang: Lang) -> LookupResult:
        self.held_during_lookup = self.held
        return await super().lookup(barcode, lang)


def test_lookup_runs_without_holding_a_connection(database_url: str, jwks_url: str) -> None:
    forget(database_url, GRANOLA)
    lookup = PoolCheckingLookup()
    with client(database_url, jwks_url, lookup) as c:
        lookup.watch(c.app.state.pool)  # type: ignore[attr-defined]
        assert scan(c, GRANOLA).status_code == 200
    assert lookup.checkouts >= 2
    assert lookup.held_during_lookup == 0
