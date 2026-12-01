"""Log a meal from a sentence: parse it into a card, then save what the user confirms."""

import logging
from collections.abc import Iterable, Mapping, Sequence
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Annotated
from uuid import UUID

import psycopg
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import HTMLResponse, Response
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field

from bloom.auth import User, current_user
from bloom.barcode import normalise
from bloom.errors import ModelError
from bloom.food_catalog import FoodItem
from bloom.food_match import FoodMatcher, rank_or_spell, synonym_for
from bloom.meal_card import (
    MAX_GRAMS,
    MAX_ITEMS,
    AmountSource,
    Lang,
    MealCard,
    ParsedFood,
    ParsedMeal,
    build_card,
    nutrition,
)
from bloom.meal_parser import MealParser, ParseResult
from bloom.meal_trace import LogStep, save_log_trace
from bloom.model_usage import count_request
from bloom.product_card import product_amount, product_name, product_nutrition
from bloom.product_lookup import Product
from bloom.product_store import read_products

log = logging.getLogger(__name__)
router = APIRouter()
# Only included with BLOOM_DEV_ROUTES: a plain page to try the routes by hand.
dev_router = APIRouter()

NAME_MAX = 60
# The longest window GET /meals reads at once.
MAX_WINDOW = timedelta(days=7)
DEV_PAGE = Path(__file__).parent / "static" / "dev_meal.html"


class ParseRequest(BaseModel):
    text: str = Field(min_length=1, max_length=500)
    lang: Lang = "en"


class ParseResponse(BaseModel):
    card: MealCard
    trace_id: UUID


class ConfirmItem(BaseModel):
    catalog_id: str | None = None
    barcode: str | None = Field(default=None, max_length=20)
    name: str | None = None
    grams: float | None = Field(default=None, gt=0, le=MAX_GRAMS)
    amount_source: AmountSource


class ConfirmRequest(BaseModel):
    occurred_at: datetime | None = None
    trace_id: UUID | None = None
    items: list[ConfirmItem] = Field(min_length=1, max_length=MAX_ITEMS)


class StoredItem(BaseModel):
    """One food as saved: a catalog id or a product barcode with numbers, or only a name."""

    catalog_id: str | None
    # Meals saved before barcodes have no such key; None reads them unchanged.
    barcode: str | None = None
    name: str | None
    grams: float | None
    kcal: float | None
    protein_g: float | None
    amount_source: AmountSource


class MealPayload(BaseModel):
    items: list[StoredItem]


class UpdateRequest(BaseModel):
    """A saved meal's new foods. Its time and its parse trace stay as they were."""

    items: list[ConfirmItem] = Field(min_length=1, max_length=MAX_ITEMS)


class ConfirmResponse(BaseModel):
    id: UUID
    items: list[StoredItem]


class ListedItem(StoredItem):
    """A stored food plus the name to show: the catalog name, or the name the user kept."""

    display_name: str
    # The catalog's normal portion, so an edit card can offer small, normal and big.
    portion_g: int | None = None


class ListedMeal(BaseModel):
    id: UUID
    occurred_at: datetime
    items: list[ListedItem]


class MealList(BaseModel):
    meals: list[ListedMeal]


def stored_item(
    item: ConfirmItem, catalog: Mapping[str, FoodItem], products: Mapping[str, Product]
) -> StoredItem:
    """Check one confirmed food and recompute its numbers from the catalog or the product table."""
    if item.barcode is not None:
        if item.catalog_id is not None:
            raise HTTPException(422, "an item is either a catalog food or a product")
        code = normalise(item.barcode)
        product = products.get(code) if code else None
        if code is None or product is None:
            raise HTTPException(422, f"unknown product {item.barcode!r}")
        if item.grams is None:
            raise HTTPException(422, f"{code} needs grams")
        kcal, protein = product_nutrition(product, item.grams)
        return StoredItem(
            catalog_id=None,
            barcode=code,
            name=None,
            grams=item.grams,
            kcal=kcal,
            protein_g=protein,
            amount_source=item.amount_source,
        )
    if item.catalog_id is None:
        name = (item.name or "").strip()[:NAME_MAX]
        if not name:
            raise HTTPException(422, "a food that is not in the catalog needs a name")
        return StoredItem(
            catalog_id=None,
            name=name,
            grams=None,
            kcal=None,
            protein_g=None,
            amount_source=item.amount_source,
        )
    food = catalog.get(item.catalog_id)
    if food is None:
        raise HTTPException(422, f"unknown catalog_id {item.catalog_id!r}")
    if item.grams is None:
        raise HTTPException(422, f"{item.catalog_id} needs grams")
    kcal, protein = nutrition(food, item.grams)
    return StoredItem(
        catalog_id=food.id,
        name=None,
        grams=item.grams,
        kcal=kcal,
        protein_g=protein,
        amount_source=item.amount_source,
    )


def plural(count: int, word: str) -> str:
    return f"{count} {word}" if count == 1 else f"{count} {word}s"


def log_steps(
    result: ParseResult,
    card: MealCard,
    catalog: Mapping[str, FoodItem],
    suggested_by: str,
    synonym: Sequence[str],
) -> list[LogStep]:
    foods = result.meal.foods
    known = [item for item in card.items if item.catalog_id]
    unknown = len(card.items) - len(known)
    said = sum(item.amount_source == "said" for item in known)
    matched = f"Matched {plural(len(known), 'food')}" + (f", {unknown} unknown" if unknown else "")
    return [
        LogStep(
            name="parse",
            summary=f"Read {plural(len(foods), 'food')}",
            detail={
                "foods": [
                    {
                        "catalog_id": food.catalog_id if food.catalog_id in catalog else None,
                        "amount_given": any(
                            value is not None for value in (food.grams, food.size, food.count)
                        ),
                    }
                    for food in foods
                ]
            },
            duration_ms=result.duration_ms,
            usage=result.usage,
        ),
        LogStep(
            name="match",
            summary=matched,
            detail={
                "matched": [item.catalog_id for item in known],
                "unknown": unknown,
                "synonym": list(synonym),
                "suggested_by": suggested_by,
            },
        ),
        LogStep(
            name="amounts",
            summary=f"{said} said, {len(known) - said} assumed",
            detail={
                "items": [
                    {
                        "catalog_id": item.catalog_id,
                        "grams": item.grams,
                        "amount_source": item.amount_source,
                    }
                    for item in known
                ]
            },
        ),
        LogStep(
            name="line",
            summary=f"Line: {card.line_rule}" if card.line_rule else "No line",
            detail={"rule": card.line_rule},
        ),
    ]


@router.post(
    "/meals/parse",
    response_model=ParseResponse,
    responses={503: {"description": "Model unavailable"}},
)
async def parse_meal(
    body: ParseRequest, request: Request, user: Annotated[User, Depends(current_user)]
) -> ParseResponse:
    state = request.app.state
    catalog: Mapping[str, FoodItem] = state.catalog
    parser: MealParser = state.meal_parser
    await count_request(request, user)
    try:
        result = await parser.parse(body.text, list(catalog.values()))
    except ModelError as error:
        # The message names the error type, never the user's words.
        log.warning("meal parse failed: %s", error)
        raise HTTPException(503, "Bloom can't read that meal right now") from None
    matcher: FoodMatcher = state.food_matcher
    synonyms: Mapping[str, str] = state.synonyms
    # The synonym list fills in obvious foods; amounts stay as the parser read them.
    filled: list[str] = []
    foods: list[ParsedFood] = []
    for food in result.meal.foods:
        hit = None if food.catalog_id in catalog else synonym_for(food.words, synonyms)
        if hit:
            filled.append(hit)
            food = food.model_copy(update={"catalog_id": hit})
        foods.append(food)
    meal = ParsedMeal(foods=foods)
    words = list(
        dict.fromkeys(
            food.words
            for food in meal.foods
            if food.catalog_id not in catalog and food.words.strip()
        )
    )
    suggestions: dict[str, list[FoodItem]] = {}
    if words:
        ranks, matcher = await rank_or_spell(matcher, list(catalog.values()), words)
        suggestions = {
            word: [catalog[match.catalog_id] for match in ranked]
            for word, ranked in zip(words, ranks, strict=True)
        }
    card = build_card(meal, catalog, body.lang, suggestions)
    async with state.pool.connection() as conn:
        trace_id = await save_log_trace(
            conn, user.id, state.settings, log_steps(result, card, catalog, matcher.kind, filled)
        )
    return ParseResponse(card=card, trace_id=trace_id)


@router.post("/meals", response_model=ConfirmResponse, status_code=201)
async def confirm_meal(
    body: ConfirmRequest, request: Request, user: Annotated[User, Depends(current_user)]
) -> ConfirmResponse:
    state = request.app.state
    async with state.pool.connection() as conn:
        products = await products_for(conn, (item.barcode for item in body.items))
        payload = MealPayload(
            items=[stored_item(item, state.catalog, products) for item in body.items]
        )
        if body.trace_id is not None:
            # Someone else's trace looks exactly like a missing one.
            cur = await conn.execute(
                "select 1 from trace where id = %s and user_id = %s", (body.trace_id, user.id)
            )
            if await cur.fetchone() is None:
                raise HTTPException(422, "unknown trace_id")
        cur = await conn.execute(
            "insert into log_entry (user_id, kind, occurred_at, payload, trace_id)"
            " values (%s, 'meal', %s, %s, %s) returning id",
            (
                user.id,
                body.occurred_at or datetime.now(UTC),
                Jsonb(payload.model_dump()),
                body.trace_id,
            ),
        )
        row = await cur.fetchone()
    if row is None:
        raise RuntimeError("insert returned no row")
    return ConfirmResponse(id=row[0], items=payload.items)


async def products_for(
    conn: psycopg.AsyncConnection, barcodes: Iterable[str | None]
) -> dict[str, Product]:
    """The cached products behind these barcodes, read in one query."""
    codes = {code for code in map(normalise, filter(None, barcodes)) if code}
    cached = await read_products(conn, sorted(codes))
    return {code: row.product for code, row in cached.items()}


def listed_item(
    item: StoredItem, catalog: Mapping[str, FoodItem], products: Mapping[str, Product]
) -> ListedItem:
    if item.barcode is not None:
        product = products.get(item.barcode)
        # A product whose row has gone still shows, by its barcode.
        if product is None:
            return ListedItem(**item.model_dump(), display_name=item.barcode)
        portion = round(product_amount(product)[0])
        return ListedItem(
            **item.model_dump(), display_name=product_name(product), portion_g=portion
        )
    food = catalog.get(item.catalog_id) if item.catalog_id else None
    if item.catalog_id is None:
        name = item.name or ""
    else:
        # A food that has since left the catalog still shows, by its id.
        name = food.name_en if food else item.catalog_id
    return ListedItem(
        **item.model_dump(), display_name=name, portion_g=food.portion_g if food else None
    )


@router.get("/meals", response_model=MealList)
async def list_meals(
    request: Request,
    user: Annotated[User, Depends(current_user)],
    since: Annotated[datetime, Query(alias="from")],
    until: Annotated[datetime, Query(alias="to")],
) -> MealList:
    """The user's meals with from <= occurred_at < to, oldest first. The browser sends its own
    local midnights, so the server needs no time zone."""
    if since.tzinfo is None or until.tzinfo is None:
        raise HTTPException(422, "from and to need a time zone offset")
    if not since < until <= since + MAX_WINDOW:
        raise HTTPException(422, "to must be after from, at most 7 days later")
    state = request.app.state
    async with state.pool.connection() as conn:
        cur = await conn.execute(
            "select id, occurred_at, payload from log_entry"
            " where user_id = %s and kind = 'meal' and occurred_at >= %s and occurred_at < %s"
            " order by occurred_at",
            (user.id, since, until),
        )
        rows = await cur.fetchall()
        payloads = [MealPayload.model_validate(row[2]) for row in rows]
        products = await products_for(
            conn, (item.barcode for payload in payloads for item in payload.items)
        )
    return MealList(
        meals=[
            ListedMeal(
                id=row[0],
                occurred_at=row[1],
                items=[listed_item(item, state.catalog, products) for item in payload.items],
            )
            for row, payload in zip(rows, payloads, strict=True)
        ]
    )


@router.put("/meals/{meal_id}", response_model=ConfirmResponse)
async def update_meal(
    meal_id: UUID,
    body: UpdateRequest,
    request: Request,
    user: Annotated[User, Depends(current_user)],
) -> ConfirmResponse:
    """Replace one of the user's meals with what they corrected; numbers come from the catalog."""
    state = request.app.state
    async with state.pool.connection() as conn:
        products = await products_for(conn, (item.barcode for item in body.items))
        payload = MealPayload(
            items=[stored_item(item, state.catalog, products) for item in body.items]
        )
        # Someone else's meal looks exactly like a missing one.
        cur = await conn.execute(
            "update log_entry set payload = %s"
            " where id = %s and user_id = %s and kind = 'meal' returning id",
            (Jsonb(payload.model_dump()), meal_id, user.id),
        )
        if await cur.fetchone() is None:
            raise HTTPException(404, "unknown meal")
    return ConfirmResponse(id=meal_id, items=payload.items)


@router.delete("/meals/{meal_id}", status_code=204, response_class=Response)
async def delete_meal(
    meal_id: UUID, request: Request, user: Annotated[User, Depends(current_user)]
) -> Response:
    """Delete one of the user's meals. Its parse trace stays: it records how the card was made."""
    async with request.app.state.pool.connection() as conn:
        # Someone else's meal looks exactly like a missing one.
        cur = await conn.execute(
            "delete from log_entry where id = %s and user_id = %s and kind = 'meal' returning id",
            (meal_id, user.id),
        )
        if await cur.fetchone() is None:
            raise HTTPException(404, "unknown meal")
    return Response(status_code=204)


@dev_router.get("/dev/meal", response_class=HTMLResponse)
async def dev_page() -> str:
    return DEV_PAGE.read_text(encoding="utf-8")
