"""Packaged products by barcode, from Open Food Facts (`off`) or a small fixture (`fake`).

Only the server calls Open Food Facts, so the numbers Bloom saves come from a source it trusts and
the user's address is not sent to a third party. Open Food Facts data is under the ODbL.
"""

import json
import time
from collections.abc import Mapping
from pathlib import Path
from typing import Any, Protocol

import httpx
from pydantic import BaseModel

from bloom.meal_card import Lang

URL = "https://world.openfoodfacts.org/api/v2/product/{code}.json"
FIELDS = (
    "code,product_name,product_name_en,product_name_nl,brands,nutriments,"
    "serving_quantity,product_quantity"
)
TIMEOUT_S = 5.0
MAX_KCAL_100G = 900
MAX_SERVING_G = 2000
NAME_MAX = 80
KJ_PER_KCAL = 4.184
FAKE_PRODUCTS = Path(__file__).parent / "data" / "fake_products.json"

# Our name per 100 g → Open Food Facts' nutriment key.
NUTRIENTS = {
    "protein_g_100g": "proteins_100g",
    "carbs_g_100g": "carbohydrates_100g",
    "fat_g_100g": "fat_100g",
    "fibre_g_100g": "fiber_100g",
    "sugars_g_100g": "sugars_100g",
    "salt_g_100g": "salt_100g",
}


class Product(BaseModel):
    barcode: str
    name: str
    brand: str | None = None
    kcal_100g: float | None = None
    protein_g_100g: float | None = None
    carbs_g_100g: float | None = None
    fat_g_100g: float | None = None
    fibre_g_100g: float | None = None
    sugars_g_100g: float | None = None
    salt_g_100g: float | None = None
    serving_g: float | None = None
    package_g: float | None = None
    source: str = "openfoodfacts"


class LookupResult(BaseModel):
    # None: the product is not known.
    product: Product | None
    duration_ms: int


class ProductLookupError(Exception):
    """The lookup could not be reached, timed out or answered with a server error."""


class ProductLookup(Protocol):
    kind: str

    async def lookup(self, barcode: str, lang: Lang) -> LookupResult: ...


def number(value: Any, top: float) -> float | None:
    """A number from 0 to `top`, from a number or a numeric string; anything else is missing."""
    if isinstance(value, bool):
        return None
    try:
        result = float(value)
    except (TypeError, ValueError):
        return None
    return result if 0 <= result <= top else None


def amount(value: Any) -> float | None:
    result = number(value, MAX_SERVING_G)
    return result if result else None


def product_from_off(barcode: str, data: Mapping[str, Any], lang: Lang) -> Product | None:
    """Read an Open Food Facts answer; None when it doesn't know the product or has no name."""
    if data.get("status") != 1:
        return None
    raw = data.get("product") or {}
    name = str(raw.get(f"product_name_{lang}") or raw.get("product_name") or "").strip()
    if not name:
        return None
    brand = str(raw.get("brands") or "").split(",")[0].strip() or None
    nutriments = raw.get("nutriments") or {}
    kcal = number(nutriments.get("energy-kcal_100g"), MAX_KCAL_100G)
    if kcal is None and "energy-kcal_100g" not in nutriments:
        kj = number(nutriments.get("energy-kj_100g"), MAX_KCAL_100G * KJ_PER_KCAL)
        kcal = round(kj / KJ_PER_KCAL, 1) if kj is not None else None
    return Product(
        barcode=barcode,
        name=name[:NAME_MAX],
        brand=brand[:NAME_MAX] if brand else None,
        kcal_100g=kcal,
        **{ours: number(nutriments.get(theirs), 100) for ours, theirs in NUTRIENTS.items()},
        serving_g=amount(raw.get("serving_quantity")),
        package_g=amount(raw.get("product_quantity")),
    )


class OffLookup:
    kind = "openfoodfacts"

    def __init__(self, user_agent: str, transport: httpx.AsyncBaseTransport | None = None) -> None:
        self.user_agent = user_agent
        self.transport = transport

    async def lookup(self, barcode: str, lang: Lang) -> LookupResult:
        start = time.perf_counter()
        try:
            async with httpx.AsyncClient(
                transport=self.transport,
                timeout=TIMEOUT_S,
                headers={"User-Agent": self.user_agent},
            ) as client:
                response = await client.get(URL.format(code=barcode), params={"fields": FIELDS})
        except httpx.HTTPError as error:
            raise ProductLookupError(type(error).__name__) from None
        duration_ms = round((time.perf_counter() - start) * 1000)
        # Open Food Facts answers 404 with {"status": 0} for a product it doesn't know.
        if response.status_code == 404:
            return LookupResult(product=None, duration_ms=duration_ms)
        if response.status_code != 200:
            raise ProductLookupError(f"status {response.status_code}")
        try:
            data = response.json()
        except ValueError:
            raise ProductLookupError("not JSON") from None
        return LookupResult(product=product_from_off(barcode, data, lang), duration_ms=duration_ms)


class FakeLookup:
    """A few fixed products, for tests and local work without the internet."""

    kind = "fake"

    def __init__(self, path: Path = FAKE_PRODUCTS) -> None:
        self.answers: dict[str, Any] = json.loads(path.read_text(encoding="utf-8"))

    async def lookup(self, barcode: str, lang: Lang) -> LookupResult:
        data = self.answers.get(barcode, {"status": 0})
        return LookupResult(product=product_from_off(barcode, data, lang), duration_ms=0)
