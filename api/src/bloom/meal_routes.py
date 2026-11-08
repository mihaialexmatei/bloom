"""Log a meal from a sentence: parse it into a card, then save what the user confirms."""

import logging
from collections.abc import Mapping
from datetime import UTC, datetime
from pathlib import Path
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import HTMLResponse
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field

from bloom.auth import User, current_user
from bloom.errors import ModelError
from bloom.food_catalog import FoodItem
from bloom.meal_card import AmountSource, Lang, MealCard, build_card, nutrition
from bloom.meal_parser import MealParser, ParseResult
from bloom.meal_trace import LogStep, save_log_trace

log = logging.getLogger(__name__)
router = APIRouter()
# Only included with BLOOM_DEV_ROUTES: a plain page to try the routes by hand.
dev_router = APIRouter()

NAME_MAX = 60
DEV_PAGE = Path(__file__).parent / "static" / "dev_meal.html"


class ParseRequest(BaseModel):
    text: str = Field(min_length=1, max_length=500)
    lang: Lang = "en"


class ParseResponse(BaseModel):
    card: MealCard
    trace_id: UUID


class ConfirmItem(BaseModel):
    catalog_id: str | None = None
    name: str | None = None
    grams: float | None = Field(default=None, gt=0, le=5000)
    amount_source: AmountSource


class ConfirmRequest(BaseModel):
    occurred_at: datetime | None = None
    trace_id: UUID | None = None
    items: list[ConfirmItem] = Field(min_length=1, max_length=30)


class StoredItem(BaseModel):
    """One food as saved: catalog id and numbers, or only a name when the food is unknown."""

    catalog_id: str | None
    name: str | None
    grams: float | None
    kcal: float | None
    protein_g: float | None
    amount_source: AmountSource


class MealPayload(BaseModel):
    items: list[StoredItem]


class ConfirmResponse(BaseModel):
    id: UUID
    items: list[StoredItem]


def stored_item(item: ConfirmItem, catalog: Mapping[str, FoodItem]) -> StoredItem:
    """Check one confirmed food and recompute its numbers from the catalog."""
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
    result: ParseResult, card: MealCard, catalog: Mapping[str, FoodItem]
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
            detail={"matched": [item.catalog_id for item in known], "unknown": unknown},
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
    try:
        result = await parser.parse(body.text, list(catalog.values()))
    except ModelError as error:
        # The message names the error type, never the user's words.
        log.warning("meal parse failed: %s", error)
        raise HTTPException(503, "Bloom can't read that meal right now") from None
    card = build_card(result.meal, catalog, body.lang)
    async with state.pool.connection() as conn:
        trace_id = await save_log_trace(
            conn, user.id, state.settings, log_steps(result, card, catalog)
        )
    return ParseResponse(card=card, trace_id=trace_id)


@router.post("/meals", response_model=ConfirmResponse, status_code=201)
async def confirm_meal(
    body: ConfirmRequest, request: Request, user: Annotated[User, Depends(current_user)]
) -> ConfirmResponse:
    state = request.app.state
    payload = MealPayload(items=[stored_item(item, state.catalog) for item in body.items])
    async with state.pool.connection() as conn:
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


@dev_router.get("/dev/meal", response_class=HTMLResponse)
async def dev_page() -> str:
    return DEV_PAGE.read_text(encoding="utf-8")
