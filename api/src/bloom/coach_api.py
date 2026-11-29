import logging
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, StringConstraints

from bloom.auth import User, current_user
from bloom.coach import Claim, Context, Layout, Outcome, Phase, Reply, Route, Step, ask
from bloom.errors import ModelError
from bloom.guard import match_rule
from bloom.profile import load_profile
from bloom.settings import Settings
from bloom.traces import load_trace, recent_exchanges, save_trace

log = logging.getLogger(__name__)
router = APIRouter()
LIMITED = "Bloom has answered a lot today. Try again tomorrow."


class Question(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)
    ]


class Message(BaseModel):
    model_config = ConfigDict(extra="forbid")

    message: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)]
    cycle_phase: Phase | None = None


class Trace(BaseModel):
    trace_id: UUID
    outcome: Outcome
    route: Route | None
    answer: str
    claims: list[Claim]
    layout: Layout
    steps: list[Step]


def trace_view(trace_id: UUID, steps: list[Step]) -> Trace:
    # The reply step is always last and holds what the student was shown.
    reply = Reply.model_validate(steps[-1].detail)
    routes = [step.detail["route"] for step in steps if step.name == "route"]
    return Trace(
        trace_id=trace_id,
        outcome=reply.outcome,
        route=routes[0] if routes else None,
        answer=reply.answer,
        claims=reply.claims,
        layout=reply.layout,
        steps=steps,
    )


MODEL_DOWN: dict[int | str, dict[str, str]] = {
    429: {"description": "Daily answer limit reached"},
    503: {"description": "Model unavailable"},
}


@router.post("/chat", response_model=Trace, responses=MODEL_DOWN)
async def chat(
    body: Message, request: Request, user: Annotated[User, Depends(current_user)]
) -> Trace:
    return await reply_to(body.message, request, user, body.cycle_phase)


@router.post("/coach/ask", response_model=Trace, responses=MODEL_DOWN)
async def ask_question(
    body: Question, request: Request, user: Annotated[User, Depends(current_user)]
) -> Trace:
    return await reply_to(body.question, request, user)


async def over_daily_limit(user: User, request: Request) -> bool:
    settings: Settings = request.app.state.settings
    async with request.app.state.pool.connection() as conn:
        cur = await conn.execute(
            "select count(*) filter (where user_id = %s), count(*) from trace"
            " where kind = 'answer' and created_at > now() - interval '1 day'",
            (user.id,),
        )
        row = await cur.fetchone()
    if row is None:
        raise RuntimeError("count returned no row")
    mine, everyone = row
    return bool(mine >= settings.daily_answers_per_user or everyone >= settings.daily_answers)


async def reply_to(
    text: str, request: Request, user: User, cycle_phase: Phase | None = None
) -> Trace:
    state = request.app.state
    if match_rule(text) is None and await over_daily_limit(user, request):
        raise HTTPException(status_code=429, detail=LIMITED)
    async with state.pool.connection() as conn:
        profile = await load_profile(conn, user.id)
        history = await recent_exchanges(conn, user.id)
    context = Context(profile=profile, cycle_phase=cycle_phase, history=history)
    try:
        steps = await ask(text, state.llm, state.pool, state.settings, context)
    except ModelError as error:
        # The message names the step and the error type, never the question or a prompt.
        log.warning("ask failed: %s", error)
        raise HTTPException(status_code=503, detail="Bloom can't answer right now") from None
    async with state.pool.connection() as conn:
        trace_id = await save_trace(conn, user.id, state.settings, steps)
    duration_ms = sum(step.duration_ms for step in steps)
    cost = sum(step.usage.cost_eur for step in steps if step.usage)
    log.info("trace %s: %d ms, %.6f EUR", trace_id, duration_ms, cost)
    return trace_view(trace_id, steps)


@router.get("/coach/traces/{trace_id}", response_model=Trace)
async def get_trace(
    trace_id: UUID, request: Request, user: Annotated[User, Depends(current_user)]
) -> Trace:
    async with request.app.state.pool.connection() as conn:
        steps = await load_trace(conn, trace_id, user.id)
    if steps is None:
        raise HTTPException(status_code=404, detail="Trace not found")
    return trace_view(trace_id, steps)
