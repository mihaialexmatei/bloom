"""POST /proactive/today: what Today shows for the signed-in person, and why.

The engine decides in code. Each card that is made gets a stored decision trace (kind 'card'),
so "Why this idea?" can be answered later from what really happened.
"""

from typing import Annotated, Any
from uuid import UUID

import psycopg
from fastapi import APIRouter, Depends, Request
from psycopg.types.json import Jsonb

from bloom.auth import User, current_user
from bloom.proactive.engine import ENGINE_VERSION, run_today
from bloom.proactive.models import TodayRequest
from bloom.settings import Settings
from bloom.traces import release_id

router = APIRouter(prefix="/proactive")


def stored_detail(step: dict[str, Any]) -> dict[str, Any]:
    """A step's detail as it is saved: ids, codes and numbers, never the person's own words."""
    detail = dict(step["details"])
    if step["name"] == "context":
        detail["dislikes"] = len(detail["dislikes"])
    if step["name"] == "candidates":
        keep = ("id", "verdict", "reason_code")
        detail["decisions"] = [{k: d[k] for k in keep} for d in detail["decisions"]]
    return detail


async def save_card_trace(
    conn: psycopg.AsyncConnection, user_id: UUID, settings: Settings, steps: list[dict[str, Any]]
) -> UUID:
    async with conn.transaction():
        release = await release_id(conn, settings)
        cursor = await conn.execute(
            "insert into trace (user_id, release_id, kind, policy_version)"
            " values (%s, %s, 'card', %s) returning id",
            (user_id, release, ENGINE_VERSION),
        )
        row = await cursor.fetchone()
        if row is None:
            raise RuntimeError("insert returned no row")
        trace_id: UUID = row[0]
        async with conn.cursor() as insert:
            await insert.executemany(
                "insert into trace_step (trace_id, seq, step, output) values (%s, %s, %s, %s)",
                [
                    (
                        trace_id,
                        step["seq"],
                        step["name"],
                        Jsonb({"summary": step["summary"], "detail": stored_detail(step)}),
                    )
                    for step in steps
                ],
            )
    return trace_id


@router.post("/today")
async def today(
    body: TodayRequest, request: Request, user: Annotated[User, Depends(current_user)]
) -> dict[str, Any]:
    state = request.app.state
    response = run_today(body)
    async with state.pool.connection() as conn:
        for result in response["results"]:
            if result["card"]:
                trace_id = await save_card_trace(conn, user.id, state.settings, result["steps"])
                result["card"]["trace_id"] = str(trace_id)
    return response
