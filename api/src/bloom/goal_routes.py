"""Goals (UC5): draft a ladder, save it, see this week's progress, check in and swap.

A week is judged once: by the student's check-in, or, if they didn't check in, as "ok" when the
next week's goals first load. Only the last completed week is judged that way, so a long break
steps a goal down once, never back to the start.
"""

import logging
from datetime import UTC, date, datetime, timedelta, tzinfo
from typing import Annotated, Any, Literal
from uuid import UUID

import psycopg
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field

from bloom import goal_ladder, prompts
from bloom.auth import User, current_user
from bloom.coach import Context
from bloom.coach_api import check_limit
from bloom.errors import ModelError
from bloom.goal_count import current_level as best_day
from bloom.goal_count import day_values, load_entries, week_count, week_tz
from bloom.goal_ladder import Decision, decide
from bloom.goal_models import (
    MAX_ACTIVE_GOALS,
    Feeling,
    GoalSpec,
    GoalStatus,
    GoalStep,
    Measure,
    MeasureName,
)
from bloom.goal_planner import GoalPlanner
from bloom.goal_rules import check_ladder, stage, swap_amount, table_ladder
from bloom.guard import match_goal_rule
from bloom.meal_trace import LogStep, save_log_trace
from bloom.profile import load_profile

log = logging.getLogger(__name__)
router = APIRouter()

LEVEL_DAYS = 28
MEASURES: list[MeasureName] = [
    "sport_minutes",
    "sport_distance",
    "gym_sets",
    "gym_reps",
    "gym_kg",
    "food_group",
]


class DraftRequest(BaseModel):
    text: str = Field(min_length=1, max_length=300)


class DraftResponse(BaseModel):
    outcome: Literal["ladder", "guarded", "needs_measure"]
    spec: GoalSpec | None
    steps: list[GoalStep]
    stages: list[str]
    ladder_source: Literal["model", "table"] | None
    reply: str | None
    trace_id: UUID
    measures: list[MeasureName]


class SaveRequest(BaseModel):
    spec: GoalSpec
    steps: list[GoalStep] = Field(min_length=1, max_length=10)
    trace_id: UUID | None = None


class UpdateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=60)
    steps: list[GoalStep] | None = Field(default=None, min_length=1, max_length=10)
    status: Literal["active", "archived"] | None = None


class CheckinRequest(BaseModel):
    week_start: datetime
    feeling: Feeling


class CheckinResponse(BaseModel):
    rule: str
    summary: str
    current_step: int
    status: GoalStatus


class SwapRequest(BaseModel):
    day: date


class SwapResponse(BaseModel):
    amount: float


class Week(BaseModel):
    count: int
    times_per_week: int
    days: list[bool]
    swap_today: bool


class Change(BaseModel):
    rule: str
    summary: str
    week_start: date


class GoalOut(BaseModel):
    id: UUID
    kind: str
    title: str
    spec: GoalSpec
    steps: list[GoalStep]
    current_step: int
    stage: str
    status: GoalStatus
    week: Week | None = None
    checkin_due: bool = False
    last_change: Change | None = None


class GoalList(BaseModel):
    goals: list[GoalOut]


def monday_of(value: datetime) -> datetime:
    if value.tzinfo is None:
        raise HTTPException(422, "week_start needs a time zone offset")
    if value.weekday() != 0 or value.time() != datetime.min.time():
        raise HTTPException(422, "week_start must be a Monday at midnight")
    return value


def today_in(tz: tzinfo) -> date:
    return datetime.now(tz).date()


def safe_steps(steps: list[GoalStep]) -> list[GoalStep]:
    """Sources come back from the browser: keep only https links on a card."""
    for step in steps:
        if step.source and not str(step.source.get("url", "")).startswith("https://"):
            step.source = None
    return steps


async def level_for(
    conn: psycopg.AsyncConnection, user_id: UUID, measure: Measure, state: Any
) -> float | None:
    until = datetime.now(UTC)
    entries = await load_entries(conn, user_id, until - timedelta(days=LEVEL_DAYS), until)
    return best_day(day_values(entries, measure, UTC, food_groups(state)))


def food_groups(state: Any) -> dict[str, str]:
    return {food_id: item.food_group for food_id, item in state.catalog.items()}


def ladder_reasons(spec: GoalSpec, steps: list[GoalStep], level: float | None) -> list[str]:
    reasons = check_ladder(spec, steps, level)
    if reasons:
        # An unchanged table ladder for a far target spreads its steps evenly: allowed as is.
        table = [(s.measure, s.amount, s.times_per_week) for s in table_ladder(spec, level)]
        if [(s.measure, s.amount, s.times_per_week) for s in steps] == table:
            return check_ladder(spec, steps, level, table=True)
    return reasons


async def owned_goal(conn: psycopg.AsyncConnection, user_id: UUID, goal_id: UUID) -> dict[str, Any]:
    async with conn.cursor(row_factory=dict_row) as cur:
        await cur.execute("select * from goal where id = %s and user_id = %s", (goal_id, user_id))
        row = await cur.fetchone()
    if row is None:
        raise HTTPException(404, "goal not found")
    return row


@router.post("/goals/draft", response_model=DraftResponse)
async def draft_goal(
    body: DraftRequest, request: Request, user: Annotated[User, Depends(current_user)]
) -> DraftResponse:
    if match_goal_rule(body.text) is None:
        await check_limit(body.text, request, user)
    state = request.app.state
    planner: GoalPlanner = state.goal_planner
    async with state.pool.connection() as conn:
        profile = await load_profile(conn, user.id)

        async def current(measure: Measure) -> float | None:
            return await level_for(conn, user.id, measure, state)

        try:
            draft = await planner.draft(body.text, current, Context(profile=profile))
        except ModelError as error:
            # The message names the error type, never the student's words.
            log.warning("goal draft failed: %s", error)
            raise HTTPException(503, "Bloom can't plan that right now") from None
        trace_id = await save_log_trace(
            conn, user.id, state.settings, draft.trace, prompts.GOAL_POLICY_VERSION, kind="goal"
        )
    count = len(draft.steps)
    return DraftResponse(
        outcome=draft.outcome,
        spec=draft.spec,
        steps=draft.steps,
        stages=[stage(i, count) for i in range(count)],
        ladder_source=draft.ladder_source,
        reply=draft.reply,
        trace_id=trace_id,
        measures=MEASURES if draft.outcome == "needs_measure" else [],
    )


@router.post("/goals", response_model=GoalOut, status_code=201)
async def save_goal(
    body: SaveRequest, request: Request, user: Annotated[User, Depends(current_user)]
) -> GoalOut:
    state = request.app.state
    steps = safe_steps(body.steps)
    async with state.pool.connection() as conn:
        if body.trace_id is not None:
            cur = await conn.execute(
                "select 1 from trace where id = %s and user_id = %s", (body.trace_id, user.id)
            )
            if await cur.fetchone() is None:
                raise HTTPException(422, "unknown trace_id")
        level = await level_for(conn, user.id, body.spec.measure, state)
        reasons = ladder_reasons(body.spec, steps, level)
        if reasons:
            raise HTTPException(422, {"reasons": reasons})
        async with conn.transaction():
            cur = await conn.execute(
                "select count(*) from goal where user_id = %s and status = 'active'", (user.id,)
            )
            active = await cur.fetchone()
            if active is not None and active[0] >= MAX_ACTIVE_GOALS:
                raise HTTPException(409, f"at most {MAX_ACTIVE_GOALS} goals at once")
            cur = await conn.execute(
                "insert into goal (user_id, kind, title, spec, steps, trace_id)"
                " values (%s, %s, %s, %s, %s, %s) returning id",
                (
                    user.id,
                    body.spec.kind,
                    body.spec.title,
                    Jsonb(body.spec.model_dump(mode="json")),
                    Jsonb([s.model_dump(mode="json") for s in steps]),
                    body.trace_id,
                ),
            )
            row = await cur.fetchone()
    if row is None:
        raise RuntimeError("insert returned no row")
    return GoalOut(
        id=row[0],
        kind=body.spec.kind,
        title=body.spec.title,
        spec=body.spec,
        steps=steps,
        current_step=0,
        stage=stage(0, len(steps)),
        status="active",
    )


async def judge(
    conn: psycopg.AsyncConnection,
    state: Any,
    user_id: UUID,
    goal: dict[str, Any],
    week_start: datetime,
    feeling: Feeling | None,
) -> Decision:
    """Count one week at the goal's current step, decide, and store the week and its rule trace."""
    steps = [GoalStep.model_validate(s) for s in goal["steps"]]
    step = steps[min(goal["current_step"], len(steps) - 1)]
    tz = week_tz(week_start)
    entries = await load_entries(conn, user_id, week_start, week_start + timedelta(days=7))
    cur = await conn.execute(
        "select day from goal_swap where goal_id = %s and day >= %s and day < %s",
        (goal["id"], week_start.date(), week_start.date() + timedelta(days=7)),
    )
    swaps = {row[0] for row in await cur.fetchall()}
    count = week_count(day_values(entries, step.measure, tz, food_groups(state)), step, swaps)
    decision = decide(goal["current_step"], len(steps), count, step.times_per_week, feeling)
    detail = {
        "goal_id": str(goal["id"]),
        "rule": decision.rule,
        "count": count,
        "times_per_week": step.times_per_week,
        "feeling": feeling,
        "step_before": goal["current_step"],
        "step_after": decision.step_after,
        "reached": decision.reached,
    }
    trace_id = await save_log_trace(
        conn,
        user_id,
        state.settings,
        [LogStep(name="rule", summary=f"{decision.rule}: {decision.summary}", detail=detail)],
        goal_ladder.POLICY_VERSION,
        kind="rule",
    )
    status = "reached" if decision.reached else goal["status"]
    async with conn.transaction():
        await conn.execute(
            "insert into goal_week (goal_id, week_start, feeling, count, rule, step_before,"
            " step_after, trace_id) values (%s, %s, %s, %s, %s, %s, %s, %s)",
            (
                goal["id"],
                week_start.date(),
                feeling,
                count,
                decision.rule,
                goal["current_step"],
                decision.step_after,
                trace_id,
            ),
        )
        await conn.execute(
            "update goal set current_step = %s, status = %s, updated_at = now() where id = %s",
            (decision.step_after, status, goal["id"]),
        )
    goal["current_step"], goal["status"] = decision.step_after, status
    return decision


async def judged_weeks(conn: psycopg.AsyncConnection, goal_id: UUID) -> dict[date, str]:
    cur = await conn.execute(
        "select week_start, rule from goal_week where goal_id = %s order by week_start", (goal_id,)
    )
    return {row[0]: row[1] for row in await cur.fetchall()}


@router.get("/goals", response_model=GoalList)
async def list_goals(
    request: Request,
    user: Annotated[User, Depends(current_user)],
    week_start: Annotated[datetime, Query()],
) -> GoalList:
    state = request.app.state
    start = monday_of(week_start)
    tz = week_tz(start)
    today = today_in(tz)
    previous = start - timedelta(days=7)
    is_current = start.date() <= today < start.date() + timedelta(days=7)
    out: list[GoalOut] = []
    async with state.pool.connection() as conn:
        async with conn.cursor(row_factory=dict_row) as cur:
            await cur.execute(
                "select * from goal where user_id = %s and status <> 'archived'"
                " order by created_at",
                (user.id,),
            )
            goals = await cur.fetchall()
        entries = await load_entries(conn, user.id, start, start + timedelta(days=7))
        for goal in goals:
            weeks = await judged_weeks(conn, goal["id"])
            # The last completed week, judged once as "ok" if the student didn't check in. A goal
            # made during that week isn't judged on it: a part week would look like a quiet one.
            # Only for the real current week: a wrong device clock must not judge a week early.
            if (
                is_current
                and goal["status"] == "active"
                and goal["created_at"] < previous
                and previous.date() not in weeks
                and not any(day > previous.date() for day in weeks)
            ):
                await judge(conn, state, user.id, goal, previous, None)
                weeks = await judged_weeks(conn, goal["id"])
            out.append(await goal_out(conn, state, goal, start, today, entries, weeks))
    return GoalList(goals=out)


async def goal_out(
    conn: psycopg.AsyncConnection,
    state: Any,
    goal: dict[str, Any],
    start: datetime,
    today: date,
    entries: Any,
    weeks: dict[date, str],
) -> GoalOut:
    steps = [GoalStep.model_validate(s) for s in goal["steps"]]
    index = min(goal["current_step"], len(steps) - 1)
    step = steps[index]
    cur = await conn.execute(
        "select day from goal_swap where goal_id = %s and day >= %s and day < %s",
        (goal["id"], start.date(), start.date() + timedelta(days=7)),
    )
    swaps = {row[0] for row in await cur.fetchall()}
    values = day_values(entries, step.measure, week_tz(start), food_groups(state))
    smaller = swap_amount(step)
    days = [start.date() + timedelta(days=i) for i in range(7)]
    done = [values.get(d, 0) >= (smaller if d in swaps else step.amount) - 1e-6 for d in days]
    last_day = start.date() + timedelta(days=6)
    last_change = None
    if weeks:
        latest = max(weeks)
        rule = weeks[latest]
        last_change = Change(rule=rule, summary=goal_ladder.SUMMARIES[rule], week_start=latest)
    return GoalOut(
        id=goal["id"],
        kind=goal["kind"],
        title=goal["title"],
        spec=GoalSpec.model_validate(goal["spec"]),
        steps=steps,
        current_step=index,
        stage=stage(index, len(steps)),
        status=goal["status"],
        week=Week(
            count=sum(done),
            times_per_week=step.times_per_week,
            days=done,
            swap_today=today in swaps,
        ),
        checkin_due=goal["status"] == "active" and today == last_day and start.date() not in weeks,
        last_change=last_change,
    )


@router.post("/goals/{goal_id}/checkin", response_model=CheckinResponse)
async def check_in(
    goal_id: UUID,
    body: CheckinRequest,
    request: Request,
    user: Annotated[User, Depends(current_user)],
) -> CheckinResponse:
    state = request.app.state
    start = monday_of(body.week_start)
    today = today_in(week_tz(start))
    this_monday = today - timedelta(days=today.weekday())
    last_day = start.date() + timedelta(days=6)
    # This week from its Sunday on, or last week; never a week that hasn't ended, nor an old one.
    if today < last_day or start.date() < this_monday - timedelta(days=7):
        raise HTTPException(422, "that week can't be checked in now")
    async with state.pool.connection() as conn:
        goal = await owned_goal(conn, user.id, goal_id)
        if goal["status"] != "active":
            raise HTTPException(409, "this goal isn't active")
        if start.date() in await judged_weeks(conn, goal_id):
            raise HTTPException(409, "this week is checked in already")
        decision = await judge(conn, state, user.id, goal, start, body.feeling)
    return CheckinResponse(
        rule=decision.rule,
        summary=decision.summary,
        current_step=goal["current_step"],
        status=goal["status"],
    )


@router.post("/goals/{goal_id}/swap", response_model=SwapResponse)
async def swap_today(
    goal_id: UUID, body: SwapRequest, request: Request, user: Annotated[User, Depends(current_user)]
) -> SwapResponse:
    async with request.app.state.pool.connection() as conn:
        goal = await owned_goal(conn, user.id, goal_id)
        await conn.execute(
            "insert into goal_swap (goal_id, day) values (%s, %s) on conflict do nothing",
            (goal_id, body.day),
        )
    steps = [GoalStep.model_validate(s) for s in goal["steps"]]
    return SwapResponse(amount=swap_amount(steps[min(goal["current_step"], len(steps) - 1)]))


@router.put("/goals/{goal_id}", response_model=GoalOut)
async def update_goal(
    goal_id: UUID,
    body: UpdateRequest,
    request: Request,
    user: Annotated[User, Depends(current_user)],
) -> GoalOut:
    state = request.app.state
    async with state.pool.connection() as conn:
        goal = await owned_goal(conn, user.id, goal_id)
        spec = GoalSpec.model_validate(goal["spec"])
        steps = [GoalStep.model_validate(s) for s in goal["steps"]]
        if body.steps is not None:
            steps = safe_steps(body.steps)
            level = await level_for(conn, user.id, spec.measure, state)
            reasons = ladder_reasons(spec, steps, level)
            if reasons:
                raise HTTPException(422, {"reasons": reasons})
        if body.title is not None:
            spec.title = body.title
        status = body.status or goal["status"]
        current = min(goal["current_step"], len(steps) - 1)
        async with conn.transaction():
            if status == "active" and goal["status"] != "active":
                cur = await conn.execute(
                    "select count(*) from goal where user_id = %s and status = 'active'",
                    (user.id,),
                )
                active = await cur.fetchone()
                if active is not None and active[0] >= MAX_ACTIVE_GOALS:
                    raise HTTPException(409, f"at most {MAX_ACTIVE_GOALS} goals at once")
            await conn.execute(
                "update goal set title = %s, spec = %s, steps = %s, status = %s, current_step = %s,"
                " updated_at = now() where id = %s",
                (
                    spec.title,
                    Jsonb(spec.model_dump(mode="json")),
                    Jsonb([s.model_dump(mode="json") for s in steps]),
                    status,
                    current,
                    goal_id,
                ),
            )
    return GoalOut(
        id=goal_id,
        kind=spec.kind,
        title=spec.title,
        spec=spec,
        steps=steps,
        current_step=current,
        stage=stage(current, len(steps)),
        status=status,
    )


@router.delete("/goals/{goal_id}", status_code=204)
async def delete_goal(
    goal_id: UUID, request: Request, user: Annotated[User, Depends(current_user)]
) -> Response:
    async with request.app.state.pool.connection() as conn:
        await owned_goal(conn, user.id, goal_id)
        await conn.execute("delete from goal where id = %s", (goal_id,))
    return Response(status_code=204)
