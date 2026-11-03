"""Log a meal from a sentence: parse it into a card, then save what the user confirms."""

from collections.abc import Mapping
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from uuid import UUID

from fastapi import APIRouter, HTTPException
from fastapi.responses import HTMLResponse
from psycopg.types.json import Jsonb
from psycopg_pool import AsyncConnectionPool
from pydantic import BaseModel, Field

from bloom.errors import ParserError
from bloom.food_catalog import FoodItem
from bloom.meal_card import AmountSource, Lang, MealCard, build_card, nutrition
from bloom.meal_parser import MealParser
from bloom.settings import Settings
from bloom.traces import TraceStep, ensure_release, write_trace

DEV_SUBJECT = "dev-local"
POLICY_VERSION = "meal-parse-v1"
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


def meal_router(
    settings: Settings,
    pool: AsyncConnectionPool[Any],
    parser: MealParser,
    catalog: Mapping[str, FoodItem],
) -> APIRouter:
    router = APIRouter()
    foods = list(catalog.values())
    ids: dict[str, UUID] = {}

    async def dev_user_and_release() -> tuple[UUID, UUID]:
        # Looked up on first use, not at startup, so /health never needs the database. Its own
        # transaction commits before the ids are cached, so a request that fails later can't
        # roll back rows the cache still points at.
        if not ids:
            async with pool.connection() as conn:
                cur = await conn.execute(
                    "insert into app_user (entra_subject) values (%s)"
                    " on conflict (entra_subject) do update"
                    " set entra_subject = excluded.entra_subject returning id",
                    (DEV_SUBJECT,),
                )
                row = await cur.fetchone()
                assert row is not None
                release_id = await ensure_release(conn, settings.git_commit, settings.image_digest)
            ids["user"], ids["release"] = row[0], release_id
        return ids["user"], ids["release"]

    @router.post("/meals/parse", response_model=ParseResponse)
    async def parse_meal(request: ParseRequest) -> ParseResponse:
        try:
            result = await parser.parse(request.text, foods)
        except ParserError as e:
            raise HTTPException(503, "parser_unavailable") from e
        card = build_card(result.meal, catalog, request.lang)
        # Steps keep catalog ids and numbers only, never the user's words (decision D20).
        steps = [
            TraceStep(
                step="parse",
                output={
                    "foods": [
                        {
                            "catalog_id": food.catalog_id if food.catalog_id in catalog else None,
                            "amount_given": any(
                                value is not None for value in (food.grams, food.size, food.count)
                            ),
                        }
                        for food in result.meal.foods
                    ]
                },
                model=result.model,
                tokens_in=result.tokens_in,
                tokens_out=result.tokens_out,
                cost_eur=result.cost_eur,
                duration_ms=result.duration_ms,
            ),
            TraceStep(
                step="match",
                output={
                    "matched": [item.catalog_id for item in card.items if item.catalog_id],
                    "unknown": sum(item.catalog_id is None for item in card.items),
                },
            ),
            TraceStep(
                step="amounts",
                output={
                    "items": [
                        {
                            "catalog_id": item.catalog_id,
                            "grams": item.grams,
                            "amount_source": item.amount_source,
                        }
                        for item in card.items
                        if item.catalog_id
                    ]
                },
            ),
            TraceStep(step="line", output={"rule": card.line_rule}),
        ]
        user_id, release_id = await dev_user_and_release()
        async with pool.connection() as conn:
            trace_id = await write_trace(
                conn,
                user_id=user_id,
                release_id=release_id,
                kind="log",
                policy_version=POLICY_VERSION,
                steps=steps,
            )
        return ParseResponse(card=card, trace_id=trace_id)

    @router.post("/meals", response_model=ConfirmResponse, status_code=201)
    async def confirm_meal(request: ConfirmRequest) -> ConfirmResponse:
        payload = MealPayload(items=[stored_item(item, catalog) for item in request.items])
        user_id, _ = await dev_user_and_release()
        async with pool.connection() as conn:
            trace_id = request.trace_id
            if trace_id is not None:
                cur = await conn.execute(
                    "select 1 from trace where id = %s and user_id = %s", (trace_id, user_id)
                )
                if await cur.fetchone() is None:
                    raise HTTPException(422, "unknown trace_id")
            cur = await conn.execute(
                "insert into log_entry (user_id, kind, occurred_at, payload, trace_id)"
                " values (%s, 'meal', %s, %s, %s) returning id",
                (
                    user_id,
                    request.occurred_at or datetime.now(UTC),
                    Jsonb(payload.model_dump()),
                    trace_id,
                ),
            )
            row = await cur.fetchone()
            assert row is not None
        return ConfirmResponse(id=row[0], items=payload.items)

    @router.get("/dev/meal", response_class=HTMLResponse)
    async def dev_page() -> str:
        return DEV_PAGE.read_text(encoding="utf-8")

    return router
