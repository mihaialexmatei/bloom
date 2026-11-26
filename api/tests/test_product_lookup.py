import asyncio
from typing import Any

import httpx
import pytest

from bloom.product_lookup import (
    FIELDS,
    FakeLookup,
    LookupResult,
    OffLookup,
    ProductLookupError,
    product_from_off,
)

ALPRO: dict[str, Any] = {
    "status": 1,
    "product": {
        "code": "5411188112709",
        "product_name": "Alpro Soya Plain",
        "product_name_nl": "Alpro Soja Natuur",
        "brands": "Alpro, Danone",
        "nutriments": {"energy-kcal_100g": 39, "proteins_100g": 3.0, "fat_100g": 1.8},
        "serving_quantity": 250,
        "product_quantity": "1000",
    },
}


def answer(**fields: Any) -> dict[str, Any]:
    return {"status": 1, "product": {"product_name": "Thing", **fields}}


def test_reads_a_complete_answer() -> None:
    product = product_from_off("5411188112709", ALPRO, "en")
    assert product is not None
    assert product.name == "Alpro Soya Plain"
    assert product.brand == "Alpro"
    assert product.kcal_100g == 39.0
    assert product.protein_g_100g == 3.0
    assert product.carbs_g_100g is None
    assert product.serving_g == 250.0
    assert product.package_g == 1000.0


def test_prefers_the_name_in_the_users_language() -> None:
    product = product_from_off("5411188112709", ALPRO, "nl")
    assert product is not None and product.name == "Alpro Soja Natuur"


def test_kj_becomes_kcal() -> None:
    product = product_from_off("1", answer(nutriments={"energy-kj_100g": 1600}), "en")
    assert product is not None and product.kcal_100g == 382.4


def test_absurd_values_are_dropped() -> None:
    product = product_from_off(
        "1",
        answer(
            nutriments={"energy-kcal_100g": 3700, "proteins_100g": -1, "salt_100g": "a lot"},
            serving_quantity="9000",
        ),
        "en",
    )
    assert product is not None
    assert product.kcal_100g is None
    assert product.protein_g_100g is None
    assert product.salt_g_100g is None
    assert product.serving_g is None


def test_status_0_or_no_name_is_not_found() -> None:
    assert product_from_off("1", {"status": 0}, "en") is None
    assert product_from_off("1", {"status": 1, "product": {"product_name": "  "}}, "en") is None


def lookup_with(handler: Any) -> OffLookup:
    return OffLookup("Bloom/test", transport=httpx.MockTransport(handler))


def test_off_lookup_sends_the_url_fields_and_user_agent() -> None:
    seen: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(200, json=ALPRO)

    result = asyncio.run(lookup_with(handler).lookup("5411188112709", "en"))
    assert result.product is not None and result.product.name == "Alpro Soya Plain"
    request = seen[0]
    assert request.url.host == "world.openfoodfacts.org"
    assert request.url.path == "/api/v2/product/5411188112709.json"
    assert request.url.params["fields"] == FIELDS
    assert request.headers["User-Agent"] == "Bloom/test"


def test_off_lookup_404_is_not_found() -> None:
    result = asyncio.run(
        lookup_with(lambda _: httpx.Response(404, json={"status": 0})).lookup("1", "en")
    )
    assert result == LookupResult(product=None, duration_ms=result.duration_ms)


def test_off_lookup_5xx_and_timeout_raise() -> None:
    with pytest.raises(ProductLookupError):
        asyncio.run(lookup_with(lambda _: httpx.Response(500)).lookup("1", "en"))

    def slow(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("slow", request=request)

    with pytest.raises(ProductLookupError):
        asyncio.run(lookup_with(slow).lookup("1", "en"))


def test_fake_lookup_knows_its_five_cases() -> None:
    fake = FakeLookup()

    def get(code: str) -> Any:
        return asyncio.run(fake.lookup(code, "en")).product

    alpro = get("5411188112709")
    assert alpro.brand == "Alpro" and alpro.serving_g == 250.0 and alpro.package_g == 1000.0
    no_serving = get("8710398500366")
    assert no_serving.serving_g is None and no_serving.package_g == 400.0
    assert get("5400141000016").kcal_100g == 382.4
    crackers = get("5410041001204")
    assert crackers.name == "Mystery crackers" and crackers.kcal_100g is None
    assert get("4006381333931") is None
