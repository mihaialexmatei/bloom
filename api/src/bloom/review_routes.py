"""Weekly review (UC7): make, read and answer the review of one local week.

The week's logs are read once, the agent runs without holding a database connection, and the
review is stored per student and week: regenerating replaces a draft, never one the student
already accepted an idea from.
"""

import logging
from datetime import date, datetime
from typing import Annotated, Any, Literal
from uuid import UUID

import psycopg
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from pydantic import BaseModel

from bloom.auth import User, current_user
from bloom.coach import Phase, Usage
from bloom.coach_api import over_daily_limit
from bloom.errors import ModelError
from bloom.goal_planner import search_with
from bloom.goal_routes import food_groups, monday_of
from bloom.meal_trace import LogStep, save_log_trace
from bloom.model_usage import LIMITED, count_request
from bloom.review_agent import ReviewAgent, ReviewTools
from bloom.review_facts import goal_progress, intake_summary, load_week, week_sessions
from bloom.review_models import REVIEW_POLICY_VERSION, Fact, Review

log = logging.getLogger(__name__)
router = APIRouter()


class ReviewRequest(BaseModel):
    # The local Monday at midnight, with its offset, as GET /goals takes it.
    week_start: datetime
    # Sent only when cycle tracking is on; the dates themselves stay on the phone.
    cycle_phase: Phase | None = None


class IdeaChoice(BaseModel):
    choice: Literal["accept", "dismiss"]


class ReviewTrace(BaseModel):
    trace_id: UUID
    policy_version: str
    steps: list[LogStep]


def review_out(row: dict[str, Any]) -> Review:
    return Review(
        id=row["id"],
        week_start=row["week_start"],
        facts=row["facts"],
        summary=row["summary"],
        ideas=row["ideas"],
        sources=row["sources"],
        accepted=row["accepted"],
        dismissed=row["dismissed"],
        status=row["status"],
        trace_id=row["trace_id"],
    )


async def stored_review(
    conn: psycopg.AsyncConnection, user_id: UUID, week: date
) -> dict[str, Any] | None:
    async with conn.cursor(row_factory=dict_row) as cur:
        await cur.execute(
            "select * from weekly_review where user_id = %s and week_start = %s", (user_id, week)
        )
        return await cur.fetchone()


def week_tools(request: Request, rows: Any, phase: Phase | None) -> ReviewTools:
    state = request.app.state
    names = {exercise_id: e.name for exercise_id, e in state.exercises.items()}
    groups = food_groups(state)

    async def sessions() -> list[Fact]:
        return week_sessions(rows.entries, rows.gym_history, names)

    async def intake() -> list[Fact]:
        return intake_summary(rows.entries, groups, rows.tz)

    async def goals() -> list[Fact]:
        return goal_progress(rows.goals, rows.entries, rows.swaps, groups, rows.tz)

    return ReviewTools(
        sessions=sessions,
        intake=intake,
        goals=goals,
        search=search_with(state.llm, state.pool, state.settings),
        cycle_phase=phase,
    )


@router.post("/review/week", response_model=Review, status_code=201)
async def review_week(
    body: ReviewRequest,
    request: Request,
    response: Response,
    user: Annotated[User, Depends(current_user)],
) -> Review:
    state = request.app.state
    start = monday_of(body.week_start)
    if start > datetime.now(start.tzinfo):
        raise HTTPException(422, "That week hasn't started yet")
    async with state.pool.connection() as conn:
        existing = await stored_review(conn, user.id, start.date())
        if existing is not None and existing["status"] == "accepted":
            response.status_code = 200
            return review_out(existing)
    if await over_daily_limit(user, request):
        raise HTTPException(429, detail=LIMITED)
    await count_request(request, user)
    async with state.pool.connection() as conn:
        rows = await load_week(conn, user.id, start)
    agent: ReviewAgent = state.review_agent
    try:
        result = await agent.review(week_tools(request, rows, body.cycle_phase))
    except ModelError as error:
        log.warning("weekly review failed: %s", error)
        raise HTTPException(503, "Bloom can't look back on the week right now") from None
    async with state.pool.connection() as conn:
        trace_id = await save_log_trace(
            conn, user.id, state.settings, result.trace, REVIEW_POLICY_VERSION, kind="review"
        )
        async with conn.cursor(row_factory=dict_row) as cur:
            await cur.execute(
                "insert into weekly_review"
                " (user_id, week_start, facts, summary, ideas, sources, trace_id)"
                " values (%s, %s, %s, %s, %s, %s, %s)"
                " on conflict (user_id, week_start) do update set facts = excluded.facts,"
                " summary = excluded.summary, ideas = excluded.ideas, sources = excluded.sources,"
                " trace_id = excluded.trace_id, created_at = now(), accepted = '{}',"
                " dismissed = '{}' where weekly_review.status = 'draft' returning *",
                (
                    user.id,
                    start.date(),
                    Jsonb([f.model_dump() for f in result.facts]),
                    result.draft.summary,
                    Jsonb([i.model_dump(mode="json") for i in result.draft.ideas]),
                    Jsonb(result.sources),
                    trace_id,
                ),
            )
            row = await cur.fetchone()
        if row is None:
            # Accepted by another request meanwhile: that one stands.
            row = await stored_review(conn, user.id, start.date())
            if row is None:
                raise RuntimeError("review vanished")
            response.status_code = 200
    return review_out(row)


@router.get("/review/week", response_model=Review)
async def get_review(
    request: Request,
    user: Annotated[User, Depends(current_user)],
    week_start: Annotated[datetime, Query()],
) -> Review:
    start = monday_of(week_start)
    async with request.app.state.pool.connection() as conn:
        row = await stored_review(conn, user.id, start.date())
    if row is None:
        raise HTTPException(404, "No review for that week yet")
    return review_out(row)


@router.post("/review/{review_id}/ideas/{index}", response_model=Review)
async def choose_idea(
    review_id: UUID,
    index: int,
    body: IdeaChoice,
    request: Request,
    user: Annotated[User, Depends(current_user)],
) -> Review:
    keep, drop = ("accepted", "dismissed") if body.choice == "accept" else ("dismissed", "accepted")
    async with request.app.state.pool.connection() as conn:
        async with conn.cursor(row_factory=dict_row) as cur:
            # The owner and the idea's index are part of the update: anything else is a 404.
            await cur.execute(
                f"update weekly_review set {keep} = array_append(array_remove({keep}, %s), %s),"
                f" {drop} = array_remove({drop}, %s)"
                " where id = %s and user_id = %s and %s between 0 and jsonb_array_length(ideas) - 1"
                " returning *",
                (index, index, index, review_id, user.id, index),
            )
            row = await cur.fetchone()
            if row is None:
                raise HTTPException(404, "Unknown review or idea")
            await cur.execute(
                "update weekly_review set status = case when cardinality(accepted) > 0"
                " then 'accepted' else 'draft' end where id = %s returning *",
                (review_id,),
            )
            row = await cur.fetchone()
    if row is None:
        raise HTTPException(404, "Unknown review or idea")
    return review_out(row)


@router.get("/review/traces/{trace_id}", response_model=ReviewTrace)
async def get_review_trace(
    trace_id: UUID, request: Request, user: Annotated[User, Depends(current_user)]
) -> ReviewTrace:
    async with request.app.state.pool.connection() as conn:
        cur = await conn.execute(
            "select t.policy_version, s.step, s.output, s.model, s.tokens_in, s.tokens_out,"
            " s.cost_eur, s.duration_ms from trace t join trace_step s on s.trace_id = t.id"
            " where t.id = %s and t.user_id = %s and t.kind = 'review' order by s.seq",
            (trace_id, user.id),
        )
        found = await cur.fetchall()
    if not found:
        raise HTTPException(404, "Trace not found")
    steps = [
        LogStep(
            name=name,
            summary=output["summary"],
            detail=output["detail"],
            duration_ms=duration_ms or 0,
            usage=None
            if model is None
            else Usage(
                model=model, tokens_in=tokens_in, tokens_out=tokens_out, cost_eur=float(cost)
            ),
        )
        for _, name, output, model, tokens_in, tokens_out, cost, duration_ms in found
    ]
    return ReviewTrace(trace_id=trace_id, policy_version=found[0][0], steps=steps)
