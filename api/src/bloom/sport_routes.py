"""Log sport from a sentence: parse it into a card, then save what the user confirms."""

import logging
from collections.abc import Mapping
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import HTMLResponse, Response
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field, field_validator

from bloom.auth import User, current_user
from bloom.errors import ModelError
from bloom.exercise_match import SuggestionKind, match_exercise, suggest_exercises
from bloom.meal_card import Lang
from bloom.meal_trace import LogStep, save_log_trace
from bloom.model_usage import count_request
from bloom.sport_card import MAX_MINUTES, Source, SportCard, build_card, exercise_name, kcal
from bloom.sport_catalog import Intensity, Sport
from bloom.sport_parser import ParseResult, SportParser

log = logging.getLogger(__name__)
router = APIRouter()
# Only included with BLOOM_DEV_ROUTES: a plain page to try the routes by hand.
dev_router = APIRouter()

POLICY_VERSION = "sport-parse-v2"
NAME_MAX = 60
NOTE_MAX = 500
# The longest window GET /sport reads at once.
MAX_WINDOW = timedelta(days=7)
DEV_PAGE = Path(__file__).parent / "static" / "dev_sport.html"
# Until onboarding stores it, the app sends body weight with each call.
WeightKg = Annotated[float | None, Field(default=None, ge=25, le=350)]
DistanceKm = Annotated[float | None, Field(default=None, gt=0, le=1000)]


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
    distance_km: DistanceKm = None


def clean_note(value: str | None) -> str | None:
    """A note for the user only: trimmed, and null when blank."""
    return (value or "").strip() or None


class SessionBody(BaseModel):
    """What the user confirms for one session, for a new one and for a change."""

    weight_kg: WeightKg = None
    note: str | None = Field(default=None, max_length=NOTE_MAX)
    activities: list[ConfirmActivity] = Field(min_length=1, max_length=10)

    _clean_note = field_validator("note")(clean_note)


class ConfirmRequest(SessionBody):
    occurred_at: datetime | None = None
    trace_id: UUID | None = None


class UpdateRequest(SessionBody):
    """A saved session's new activities and note. Its trace stays; occurred_at moves it."""

    occurred_at: datetime | None = None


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
    # Distance and note were added on 25 Nov 2026; sessions saved before have neither.
    distance_km: float | None = None


class SportPayload(BaseModel):
    # Kept so the kcal can be explained later: MET × this weight × hours.
    weight_kg: float | None
    note: str | None = None
    activities: list[StoredActivity]


class ConfirmResponse(BaseModel):
    id: UUID
    activities: list[StoredActivity]


class ListedActivity(StoredActivity):
    """A stored activity plus the name to show: the sport's name, or the name the user kept."""

    display_name: str


class ListedSession(BaseModel):
    id: UUID
    occurred_at: datetime
    note: str | None
    activities: list[ListedActivity]


class SessionList(BaseModel):
    sessions: list[ListedSession]


def stored_activity(
    activity: ConfirmActivity, sports: Mapping[str, Sport], weight_kg: float | None
) -> StoredActivity:
    """Check one confirmed activity and look its numbers up again in the sport list."""
    common = {
        "duration_min": activity.duration_min,
        "duration_source": activity.duration_source,
        "intensity": activity.intensity,
        "intensity_source": activity.intensity_source,
        "distance_km": activity.distance_km,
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


def session_payload(body: SessionBody, sports: Mapping[str, Sport]) -> SportPayload:
    return SportPayload(
        weight_kg=body.weight_kg,
        note=body.note,
        activities=[stored_activity(a, sports, body.weight_kg) for a in body.activities],
    )


def plural(count: int, word: str) -> str:
    return f"{count} {word}" if count == 1 else f"{count} {word}s"


def log_steps(
    result: ParseResult,
    card: SportCard,
    sports: Mapping[str, Sport],
    weight_given: bool,
    suggestions_by: SuggestionKind | None = None,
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
            detail={
                "matched": [activity.sport_id for activity in known],
                "unknown": unknown,
                # Own exercises are named by the student: only "own" goes in the trace.
                "exercises": [e.exercise_id or "own" for e in card.exercises],
                # How the closest exercises for unknown names were found: meaning or spelling.
                "suggestions_by": suggestions_by,
            },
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
    await count_request(request, user)
    try:
        result = await parser.parse(body.text, list(sports.values()))
    except ModelError as error:
        # The message names the error type, never the user's words.
        log.warning("sport parse failed: %s", error)
        raise HTTPException(503, "Bloom can't read that right now") from None
    unknown = list(
        dict.fromkeys(
            name
            for name in (exercise_name(e.words) for e in result.session.exercises)
            if match_exercise(name, state.exercise_aliases) is None
        )
    )
    ranked, suggestions_by = await suggest_exercises(
        state.exercise_ranker, state.exercise_spelling, unknown
    )
    card = build_card(
        result.session,
        sports,
        body.lang,
        body.weight_kg,
        state.exercises,
        state.exercise_aliases,
        dict(zip(unknown, ranked, strict=True)),
    )
    steps = log_steps(result, card, sports, body.weight_kg is not None, suggestions_by)
    async with state.pool.connection() as conn:
        trace_id = await save_log_trace(conn, user.id, state.settings, steps, POLICY_VERSION)
    return ParseResponse(card=card, trace_id=trace_id)


@router.post("/sport", response_model=ConfirmResponse, status_code=201)
async def confirm_sport(
    body: ConfirmRequest, request: Request, user: Annotated[User, Depends(current_user)]
) -> ConfirmResponse:
    state = request.app.state
    payload = session_payload(body, state.sports)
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


def listed_activity(activity: StoredActivity, sports: Mapping[str, Sport]) -> ListedActivity:
    if activity.sport_id is None:
        name = activity.name or ""
    else:
        # A sport that has since left the list still shows, by its id.
        sport = sports.get(activity.sport_id)
        name = sport.name_en if sport else activity.sport_id
    return ListedActivity(**activity.model_dump(), display_name=name)


@router.get("/sport", response_model=SessionList)
async def list_sport(
    request: Request,
    user: Annotated[User, Depends(current_user)],
    since: Annotated[datetime, Query(alias="from")],
    until: Annotated[datetime, Query(alias="to")],
) -> SessionList:
    """The user's sport with from <= occurred_at < to, oldest first. The browser sends its own
    local midnights, so the server needs no time zone."""
    if since.tzinfo is None or until.tzinfo is None:
        raise HTTPException(422, "from and to need a time zone offset")
    if not since < until <= since + MAX_WINDOW:
        raise HTTPException(422, "to must be after from, at most 7 days later")
    state = request.app.state
    async with state.pool.connection() as conn:
        cur = await conn.execute(
            "select id, occurred_at, payload from log_entry"
            " where user_id = %s and kind = 'sport' and occurred_at >= %s and occurred_at < %s"
            " order by occurred_at",
            (user.id, since, until),
        )
        rows = await cur.fetchall()
    sessions: list[ListedSession] = []
    for log_id, occurred_at, raw in rows:
        payload = SportPayload.model_validate(raw)
        sessions.append(
            ListedSession(
                id=log_id,
                occurred_at=occurred_at,
                note=payload.note,
                activities=[listed_activity(a, state.sports) for a in payload.activities],
            )
        )
    return SessionList(sessions=sessions)


@router.put("/sport/{log_id}", response_model=ConfirmResponse)
async def update_sport(
    log_id: UUID,
    body: UpdateRequest,
    request: Request,
    user: Annotated[User, Depends(current_user)],
) -> ConfirmResponse:
    """Replace one of the user's sessions with what they corrected; numbers come from the list."""
    payload = session_payload(body, request.app.state.sports)
    async with request.app.state.pool.connection() as conn:
        # Someone else's session looks exactly like a missing one.
        cur = await conn.execute(
            "update log_entry set payload = %s, occurred_at = coalesce(%s, occurred_at)"
            " where id = %s and user_id = %s and kind = 'sport' returning id",
            (Jsonb(payload.model_dump()), body.occurred_at, log_id, user.id),
        )
        if await cur.fetchone() is None:
            raise HTTPException(404, "unknown activity")
    return ConfirmResponse(id=log_id, activities=payload.activities)


@router.delete("/sport/{log_id}", status_code=204, response_class=Response)
async def delete_sport(
    log_id: UUID, request: Request, user: Annotated[User, Depends(current_user)]
) -> Response:
    """Delete one of the user's sessions. Its parse trace stays: it records how the card
    was made."""
    async with request.app.state.pool.connection() as conn:
        # Someone else's session looks exactly like a missing one.
        cur = await conn.execute(
            "delete from log_entry where id = %s and user_id = %s and kind = 'sport' returning id",
            (log_id, user.id),
        )
        if await cur.fetchone() is None:
            raise HTTPException(404, "unknown activity")
    return Response(status_code=204)


@dev_router.get("/dev/sport", response_class=HTMLResponse)
async def dev_page() -> str:
    return DEV_PAGE.read_text(encoding="utf-8")
