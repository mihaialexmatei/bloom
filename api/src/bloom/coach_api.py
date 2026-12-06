import asyncio
import json
import logging
from collections.abc import AsyncIterator, Callable
from datetime import datetime
from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, ConfigDict, StringConstraints

from bloom.auth import User, current_user
from bloom.coach import Claim, Context, Layout, Outcome, Phase, Reply, Route, Step, ask
from bloom.errors import ModelError
from bloom.guard import match_rule
from bloom.model_usage import LIMITED, count_request
from bloom.profile import load_profile
from bloom.settings import Settings
from bloom.traces import load_trace, recent_exchanges, save_trace

log = logging.getLogger(__name__)
router = APIRouter()
UNAVAILABLE = "Bloom can't answer right now"
KEEP_ALIVE_SECONDS = 15.0
running: set[asyncio.Task[None]] = set()


class Question(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)
    ]


class Message(BaseModel):
    model_config = ConfigDict(extra="forbid")

    message: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)]
    cycle_phase: Phase | None = None
    history_since: datetime | None = None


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
    await check_limit(body.message, request, user)
    return await reply_to(
        body.message, request, user, body.cycle_phase, history_since=body.history_since
    )


@router.post("/chat/stream", responses=MODEL_DOWN)
async def chat_stream(
    body: Message, request: Request, user: Annotated[User, Depends(current_user)]
) -> StreamingResponse:
    await check_limit(body.message, request, user)
    queue: asyncio.Queue[str | None] = asyncio.Queue()

    def on_step(step: Step) -> None:
        queue.put_nowait(line({"step": {"name": step.name, "summary": step.summary}}))

    async def answer() -> None:
        try:
            trace = await reply_to(
                body.message, request, user, body.cycle_phase, on_step, body.history_since
            )
            queue.put_nowait(line({"trace": trace.model_dump(mode="json")}))
        except HTTPException as error:
            queue.put_nowait(line({"error": error.detail, "status": error.status_code}))
        except Exception:
            log.exception("chat stream failed")
            queue.put_nowait(line({"error": UNAVAILABLE, "status": 503}))
            raise
        finally:
            queue.put_nowait(None)

    async def lines() -> AsyncIterator[str]:
        while True:
            try:
                item = await asyncio.wait_for(queue.get(), KEEP_ALIVE_SECONDS)
            except TimeoutError:
                yield line({"wait": True})
                continue
            if item is None:
                return
            yield item

    # The answer runs to the end even when the browser leaves, so it is saved and counted.
    task = asyncio.create_task(answer())
    running.add(task)
    task.add_done_callback(running.discard)
    headers = {"Cache-Control": "no-store", "X-Accel-Buffering": "no"}
    return StreamingResponse(lines(), media_type="application/x-ndjson", headers=headers)


def line(event: dict[str, Any]) -> str:
    return json.dumps(event) + "\n"


@router.post("/coach/ask", response_model=Trace, responses=MODEL_DOWN)
async def ask_question(
    body: Question, request: Request, user: Annotated[User, Depends(current_user)]
) -> Trace:
    await check_limit(body.question, request, user)
    return await reply_to(body.question, request, user)


async def over_daily_limit(user: User, request: Request) -> bool:
    settings: Settings = request.app.state.settings
    async with request.app.state.pool.connection() as conn:
        cur = await conn.execute(
            "select count(*) filter (where user_id = %s), count(*) from trace"
            " where kind in ('answer', 'goal', 'review')"
            " and created_at > now() - interval '1 day'",
            (user.id,),
        )
        row = await cur.fetchone()
    if row is None:
        raise RuntimeError("count returned no row")
    mine, everyone = row
    return bool(mine >= settings.daily_answers_per_user or everyone >= settings.daily_answers)


async def check_limit(text: str, request: Request, user: User) -> None:
    if match_rule(text) is not None:
        return
    if await over_daily_limit(user, request):
        raise HTTPException(status_code=429, detail=LIMITED)
    await count_request(request, user)


async def reply_to(
    text: str,
    request: Request,
    user: User,
    cycle_phase: Phase | None = None,
    on_step: Callable[[Step], None] | None = None,
    history_since: datetime | None = None,
) -> Trace:
    state = request.app.state
    async with state.pool.connection() as conn:
        profile = await load_profile(conn, user.id)
        history = await recent_exchanges(conn, user.id, history_since)
    context = Context(profile=profile, cycle_phase=cycle_phase, history=history)
    try:
        steps = await ask(text, state.llm, state.pool, state.settings, context, on_step)
    except ModelError as error:
        # The message names the step and the error type, never the question or a prompt.
        log.warning("ask failed: %s", error)
        raise HTTPException(status_code=503, detail=UNAVAILABLE) from None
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
