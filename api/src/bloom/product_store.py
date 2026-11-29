"""The shared product cache: products looked up by barcode, kept 30 days."""

from collections.abc import Sequence
from datetime import datetime, timedelta

import psycopg
from psycopg.rows import dict_row
from pydantic import BaseModel

from bloom.product_lookup import Product

FRESH_FOR = timedelta(days=30)
COLUMNS = list(Product.model_fields)


class CachedProduct(BaseModel):
    product: Product
    fetched_at: datetime

    def fresh(self, now: datetime) -> bool:
        return now - self.fetched_at < FRESH_FOR


async def read_products(
    conn: psycopg.AsyncConnection, barcodes: Sequence[str]
) -> dict[str, CachedProduct]:
    """The cached rows for these barcodes, in one query; a missing barcode is absent."""
    if not barcodes:
        return {}
    async with conn.cursor(row_factory=dict_row) as cur:
        await cur.execute(
            f"select {', '.join(COLUMNS)}, fetched_at from product where barcode = any(%s)",
            (list(barcodes),),
        )
        rows = await cur.fetchall()
    found: dict[str, CachedProduct] = {}
    for row in rows:
        fetched_at = row.pop("fetched_at")
        # Pydantic turns the numeric columns (Decimal) into floats.
        product = Product.model_validate(row)
        found[product.barcode] = CachedProduct(product=product, fetched_at=fetched_at)
    return found


async def save_product(conn: psycopg.AsyncConnection, product: Product) -> None:
    """Insert or replace one product; only products with kcal per 100 g are saved."""
    if product.kcal_100g is None:
        raise ValueError("a product without kcal is not cached")
    values = product.model_dump()
    updates = ", ".join(f"{column} = excluded.{column}" for column in COLUMNS[1:])
    await conn.execute(
        f"insert into product ({', '.join(COLUMNS)}) values ({', '.join(['%s'] * len(COLUMNS))})"
        f" on conflict (barcode) do update set {updates}, fetched_at = now()",
        [values[column] for column in COLUMNS],
    )
