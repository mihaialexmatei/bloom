from datetime import UTC, datetime
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse
from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool

from bloom.auth import User, current_user

router = APIRouter(prefix="/account", tags=["account"])


@router.get("/export")
async def export_account(
    request: Request,
    user: Annotated[User, Depends(current_user)],
) -> JSONResponse:
    pool: AsyncConnectionPool = request.app.state.pool
    async with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        await cur.execute(
            "select diet, goal, note, weight_kg, age, updated_at from profile where user_id = %s",
            (user.id,),
        )
        profile = await cur.fetchone()

        await cur.execute(
            "select id, kind, occurred_at, payload, trace_id, created_at"
            " from log_entry where user_id = %s order by occurred_at desc",
            (user.id,),
        )
        logs = await cur.fetchall()

        await cur.execute(
            "select id, name, exercises, created_at, updated_at"
            " from routine where user_id = %s order by created_at",
            (user.id,),
        )
        routines = await cur.fetchall()

        await cur.execute(
            "select id, kind, title, spec, steps, current_step, status, created_at, updated_at"
            " from goal where user_id = %s order by created_at",
            (user.id,),
        )
        goals = await cur.fetchall()

        await cur.execute(
            "select id, week_start, summary, ideas, sources, accepted, dismissed, status,"
            " created_at from weekly_review where user_id = %s order by week_start desc",
            (user.id,),
        )
        reviews = await cur.fetchall()

        await cur.execute(
            "select id, kind, policy_version, created_at"
            " from trace where user_id = %s order by created_at desc",
            (user.id,),
        )
        traces = await cur.fetchall()
        if traces:
            trace_ids = [row["id"] for row in traces]
            await cur.execute(
                "select trace_id, seq, step, output, model, tokens_in, tokens_out,"
                " cost_eur, duration_ms from trace_step"
                " where trace_id = any(%s) order by trace_id, seq",
                (trace_ids,),
            )
            by_trace: dict[Any, list[dict[str, Any]]] = {}
            for step in await cur.fetchall():
                by_trace.setdefault(step.pop("trace_id"), []).append(step)
            for row in traces:
                row["steps"] = by_trace.get(row["id"], [])

        await cur.execute(
            "select id, name, created_at, last_used_at"
            " from mcp_token where user_id = %s order by created_at",
            (user.id,),
        )
        mcp_tokens = await cur.fetchall()

    payload = {
        "exported_at": datetime.now(UTC).isoformat(),
        "user_id": str(user.id),
        "profile": profile,
        "logs": logs,
        "routines": routines,
        "goals": goals,
        "weekly_reviews": reviews,
        "traces": traces,
        "mcp_tokens": mcp_tokens,
    }
    return JSONResponse(
        content=jsonable_encoder(payload),
        headers={"Content-Disposition": 'attachment; filename="bloom-data.json"'},
    )


@router.delete("")
async def delete_account(
    request: Request,
    user: Annotated[User, Depends(current_user)],
) -> dict[str, bool]:
    if getattr(request.state, "via_mcp", False):
        raise HTTPException(status_code=403, detail="Account deletion is not allowed over MCP")
    pool: AsyncConnectionPool = request.app.state.pool
    async with pool.connection() as conn, conn.transaction():
        await conn.execute("delete from weekly_review where user_id = %s", (user.id,))
        await conn.execute("delete from app_user where id = %s", (user.id,))
    return {"deleted": True}
