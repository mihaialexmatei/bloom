"""Log sport from a sentence: parse it into a card, then save what the user confirms."""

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
from bloom.meal_card import Lang
from bloom.meal_trace import LogStep, save_log_trace
from bloom.sport_card import MAX_MINUTES, Source, SportCard, build_card, kcal
from bloom.sport_catalog import Intensity, Sport
from bloom.sport_parser import ParseResult, SportParser

log = logging.getLogger(__name__)
router = APIRouter()
# Only included with BLOOM_DEV_ROUTES: a plain page to try the routes by hand.
dev_router = APIRouter()

POLICY_VERSION = "sport-parse-v1"
NAME_MAX = 60
DEV_PAGE = Path(__file__).parent / "static" / "dev_sport.html"
# Until onboarding stores it, the app sends body weight with each call.
WeightKg = Annotated[float | None, Field(default=None, ge=25, le=350)]


class ParseRequest(BaseModel):
    text: str = Field(min_length=1, max_length=500)
    lang: Lang = "en"
    weight_kg: WeightKg = None


class ParseResponse(BaseModel):
    card: SportCard
    trace_id: UUID


class ConfirmActivity(BaseModel):
    sport_id: str | None = None
    name: str | None = None
    duration_min: int = Field(ge=1, le=MAX_MINUTES)
    duration_source: Source
    intensity: Intensity
    intensity_source: Source


class ConfirmRequest(BaseModel):
    occurred_at: datetime | None = None
    trace_id: UUID | None = None
    weight_kg: WeightKg = None
    activities: list[ConfirmActivity] = Field(min_length=1, max_length=10)


class StoredActivity(BaseModel):
    """One activity as saved: sport id and Compendium numbers, or only a name when unknown."""

    sport_id: str | None
    name: str | None
    duration_min: int
    duration_source: Source
    intensity: Intensity
    intensity_source: Source
    compendium_code: str | None
    met: float | None
    kcal: int | None


class SportPayload(BaseModel):
    # Kept so the kcal can be explained later: MET × this weight × hours.
    weight_kg: float | None
    activities: list[StoredActivity]


class ConfirmResponse(BaseModel):
    id: UUID
    activities: list[StoredActivity]


def stored_activity(
    activity: ConfirmActivity, sports: Mapping[str, Sport], weight_kg: float | None
) -> StoredActivity:
    """Check one confirmed activity and look its numbers up again in the sport list."""
    common = {
        "duration_min": activity.duration_min,
        "duration_source": activity.duration_source,
        "intensity": activity.intensity,
        "intensity_source": activity.intensity_source,
    }
    if activity.sport_id is None:
        name = (activity.name or "").strip()[:NAME_MAX]
        if not name:
            raise HTTPException(422, "a sport that is not on the list needs a name")
        return StoredActivity(
            sport_id=None, name=name, compendium_code=None, met=None, kcal=None, **common
        )
    sport = sports.get(activity.sport_id)
    if sport is None:
        raise HTTPException(422, f"unknown sport_id {activity.sport_id!r}")
    code, met = sport.compendium(activity.intensity)
    return StoredActivity(
        sport_id=sport.id,
        name=None,
        compendium_code=code,
        met=met,
        kcal=kcal(met, weight_kg, activity.duration_min),
        **common,
    )


def plural(count: int, word: str) -> str:
    return f"{count} {word}" if count == 1 else f"{count} {word}s"


def log_steps(
    result: ParseResult, card: SportCard, sports: Mapping[str, Sport], weight_given: bool
) -> list[LogStep]:
    read = result.session.activities
    known = [activity for activity in card.activities if activity.sport_id]
    unknown = len(card.activities) - len(known)
    assumed = sum(
        (activity.duration_source == "assumed") + (activity.intensity_source == "assumed")
        for activity in card.activities
    )
    matched = f"Matched {plural(len(known), 'sport')}" + (f", {unknown} unknown" if unknown else "")
    codes = ", ".join(dict.fromkeys(a.compendium_code for a in known if a.compendium_code))
    return [
        LogStep(
            name="parse",
            summary=f"Read {len(read)} {'activity' if len(read) == 1 else 'activities'}",
            detail={
                "activities": [
                    {
                        "sport_id": activity.sport_id if activity.sport_id in sports else None,
                        "minutes_given": activity.duration_min is not None,
                        "intensity_given": activity.intensity is not None,
                    }
                    for activity in read
                ]
            },
            duration_ms=result.duration_ms,
            usage=result.usage,
        ),
        LogStep(
            name="match",
            summary=matched,
            detail={"matched": [activity.sport_id for activity in known], "unknown": unknown},
        ),
        LogStep(
            name="defaults",
            summary=f"{assumed} assumed" if assumed else "Nothing assumed",
            detail={
                "activities": [
                    {
                        "sport_id": activity.sport_id,
                        "duration_min": activity.duration_min,
                        "duration_source": activity.duration_source,
                        "intensity": activity.intensity,
                        "intensity_source": activity.intensity_source,
                    }
                    for activity in card.activities
                ]
            },
        ),
        LogStep(
            name="met",
            summary=(f"Compendium {codes}" if codes else "No Compendium code")
            + ("" if weight_given else ", no weight so no kcal"),
            detail={
                "source": "2024 Adult Compendium of Physical Activities",
                "formula": "kcal = MET × kg × hours",
                "activities": [
                    {
                        "sport_id": activity.sport_id,
                        "compendium_code": activity.compendium_code,
                        "met": activity.met,
                    }
                    for activity in known
                ],
                "kcal_computed": weight_given and bool(known),
            },
        ),
    ]


@router.post(
    "/sport/parse",
    response_model=ParseResponse,
    responses={503: {"description": "Model unavailable"}},
)
async def parse_sport(
    body: ParseRequest, request: Request, user: Annotated[User, Depends(current_user)]
) -> ParseResponse:
    state = request.app.state
    sports: Mapping[str, Sport] = state.sports
    parser: SportParser = state.sport_parser
    try:
        result = await parser.parse(body.text, list(sports.values()))
    except ModelError as error:
        # The message names the error type, never the user's words.
        log.warning("sport parse failed: %s", error)
        raise HTTPException(503, "Bloom can't read that right now") from None
    card = build_card(result.session, sports, body.lang, body.weight_kg)
    steps = log_steps(result, card, sports, body.weight_kg is not None)
    async with state.pool.connection() as conn:
        trace_id = await save_log_trace(conn, user.id, state.settings, steps, POLICY_VERSION)
    return ParseResponse(card=card, trace_id=trace_id)


@router.post("/sport", response_model=ConfirmResponse, status_code=201)
async def confirm_sport(
    body: ConfirmRequest, request: Request, user: Annotated[User, Depends(current_user)]
) -> ConfirmResponse:
    state = request.app.state
    payload = SportPayload(
        weight_kg=body.weight_kg,
        activities=[stored_activity(a, state.sports, body.weight_kg) for a in body.activities],
    )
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
            " values (%s, 'sport', %s, %s, %s) returning id",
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
    return ConfirmResponse(id=row[0], activities=payload.activities)


@dev_router.get("/dev/sport", response_class=HTMLResponse)
async def dev_page() -> str:
    return DEV_PAGE.read_text(encoding="utf-8")
