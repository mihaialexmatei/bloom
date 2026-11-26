"""Log a packaged product by barcode: the product's own label numbers, in the usual meal card."""

import logging
from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from bloom.auth import User, current_user
from bloom.barcode import BarcodeFormat, normalise
from bloom.meal_card import Lang, MealCard
from bloom.meal_routes import ParseResponse
from bloom.meal_trace import BARCODE_POLICY_VERSION, LogStep, save_log_trace
from bloom.product_card import AmountRule, product_card
from bloom.product_lookup import Product, ProductLookup, ProductLookupError
from bloom.product_store import read_products, save_product

log = logging.getLogger(__name__)
router = APIRouter()


class BarcodeRequest(BaseModel):
    code: str = Field(min_length=8, max_length=14, pattern=r"^[0-9]+$")
    lang: Lang = "en"
    # What the scanner read; it settles 8-digit codes that are valid as EAN-8 and UPC-E.
    format: BarcodeFormat | None = None


def lookup_step(
    barcode: str, source: str, product: Product | None, stale: bool, duration_ms: int
) -> LogStep:
    if product is None:
        summary = "Not found"
    elif product.kcal_100g is None:
        summary = "Found, but without kcal"
    elif source == "cache":
        summary = "Found in the cache"
    else:
        summary = "Found in Open Food Facts"
    return LogStep(
        name="lookup",
        summary=summary,
        detail={"barcode": barcode, "from": source, "found": product is not None, "stale": stale},
        duration_ms=duration_ms,
    )


def card_step(barcode: str, card: MealCard, rule: AmountRule) -> LogStep:
    item = card.items[0]
    return LogStep(
        name="card",
        summary=f"{item.grams:g} g by the {rule} rule",
        detail={
            "barcode": barcode,
            "grams": item.grams,
            "kcal": item.kcal,
            "protein_g": item.protein_g,
            "rule": rule,
        },
    )


@router.post(
    "/meals/barcode",
    response_model=ParseResponse,
    responses={
        404: {"description": "Product unknown or without kcal; detail is {name}"},
        503: {"description": "Product lookup unavailable"},
    },
)
async def scan_barcode(
    body: BarcodeRequest, request: Request, user: Annotated[User, Depends(current_user)]
) -> ParseResponse:
    state = request.app.state
    lookup: ProductLookup = state.product_lookup
    code = normalise(body.code, body.format)
    if code is None:
        raise HTTPException(422, "not a valid barcode")
    # Three steps, so no pool connection waits on Open Food Facts (up to 5 s): read the cache,
    # look the product up with no connection held, then save the product and the trace.
    async with state.pool.connection() as conn:
        cached = (await read_products(conn, [code])).get(code)
    product: Product | None
    stale = False
    duration_ms = 0
    fetched = False
    if cached is not None and cached.fresh(datetime.now(UTC)):
        product, source = cached.product, "cache"
    else:
        try:
            result = await lookup.lookup(code, body.lang)
        except ProductLookupError as error:
            log.warning("product lookup failed: %s", error)
            if cached is None:
                raise HTTPException(503, "Bloom can't look that up right now") from None
            # Better an old label than no card.
            product, source, stale = cached.product, "cache", True
        else:
            product, source, duration_ms = result.product, lookup.kind, result.duration_ms
            fetched = True
    steps = [lookup_step(code, source, product, stale, duration_ms)]
    card: MealCard | None = None
    if product is not None and product.kcal_100g is not None:
        card, rule = product_card(product, body.lang)
        steps.append(card_step(code, card, rule))
    async with state.pool.connection() as conn:
        if fetched and card is not None and product is not None:
            await save_product(conn, product)
        trace_id = await save_log_trace(
            conn, user.id, state.settings, steps, policy_version=BARCODE_POLICY_VERSION
        )
    # Raised outside the connection block: an exception inside it would roll the trace back.
    if card is None:
        raise HTTPException(404, {"name": product.name if product else None})
    return ParseResponse(card=card, trace_id=trace_id)
