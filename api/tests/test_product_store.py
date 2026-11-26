import asyncio
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime, timedelta

import psycopg

from bloom.product_lookup import Product
from bloom.product_store import CachedProduct, read_products, save_product

SOYA = Product(
    barcode="5411188112709",
    name="Alpro Soya Plain",
    brand="Alpro",
    kcal_100g=39,
    protein_g_100g=3.0,
    serving_g=250,
    package_g=1000,
)


def run_with[T](database_url: str, work: Callable[[psycopg.AsyncConnection], Awaitable[T]]) -> T:
    async def go() -> T:
        async with await psycopg.AsyncConnection.connect(database_url, autocommit=True) as conn:
            return await work(conn)

    return asyncio.run(go())


def test_save_then_read(database_url: str) -> None:
    async def work(conn: psycopg.AsyncConnection) -> dict[str, CachedProduct]:
        await save_product(conn, SOYA)
        return await read_products(conn, ["5411188112709", "4006381333931"])

    found = run_with(database_url, work)
    assert list(found) == ["5411188112709"]
    assert found["5411188112709"].product == SOYA


def test_save_twice_updates(database_url: str) -> None:
    async def work(conn: psycopg.AsyncConnection) -> tuple[CachedProduct, CachedProduct]:
        await save_product(conn, SOYA.model_copy(update={"barcode": "8710398500366"}))
        await conn.execute(
            "update product set fetched_at = now() - interval '40 days'"
            " where barcode = '8710398500366'"
        )
        before = (await read_products(conn, ["8710398500366"]))["8710398500366"]
        renamed = SOYA.model_copy(update={"barcode": "8710398500366", "name": "Renamed"})
        await save_product(conn, renamed)
        after = (await read_products(conn, ["8710398500366"]))["8710398500366"]
        return before, after

    before, after = run_with(database_url, work)
    assert after.product.name == "Renamed"
    assert after.fetched_at > before.fetched_at


def test_fresh_is_30_days() -> None:
    now = datetime(2026, 11, 26, tzinfo=UTC)
    assert CachedProduct(product=SOYA, fetched_at=now - timedelta(days=29)).fresh(now)
    assert not CachedProduct(product=SOYA, fetched_at=now - timedelta(days=31)).fresh(now)


def test_read_missing_is_absent(database_url: str) -> None:
    async def work(conn: psycopg.AsyncConnection) -> dict[str, CachedProduct]:
        return await read_products(conn, ["0000000000000"])

    assert run_with(database_url, work) == {}
