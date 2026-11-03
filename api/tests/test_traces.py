import asyncio
from uuid import UUID

import psycopg

from bloom.traces import TraceStep, ensure_release, write_trace


async def _two_releases(url: str) -> tuple[UUID, UUID]:
    async with await psycopg.AsyncConnection.connect(url) as conn:
        first = await ensure_release(conn, "abc", None)
        second = await ensure_release(conn, "abc", None)
        await conn.rollback()
    return first, second


def test_ensure_release_is_idempotent(database_url: str) -> None:
    first, second = asyncio.run(_two_releases(database_url))
    assert first == second


async def _trace_with_steps(url: str) -> list[tuple[str, int, str | None, int | None]]:
    async with await psycopg.AsyncConnection.connect(url) as conn:
        user = await (
            await conn.execute("insert into app_user (entra_subject) values ('t') returning id")
        ).fetchone()
        assert user
        release_id = await ensure_release(conn, "def", None)
        steps = [
            TraceStep(step="parse", output={"foods": 2}, model="fake", tokens_in=10),
            TraceStep(step="match", output={"matched": ["pasta"]}),
        ]
        trace_id = await write_trace(
            conn,
            user_id=user[0],
            release_id=release_id,
            kind="log",
            policy_version="meal-parse-v1",
            steps=steps,
        )
        rows = await (
            await conn.execute(
                "select step, seq, model, tokens_in from trace_step where trace_id = %s"
                " order by seq",
                (trace_id,),
            )
        ).fetchall()
        await conn.rollback()
    return rows


def test_write_trace_stores_steps_in_order(database_url: str) -> None:
    rows = asyncio.run(_trace_with_steps(database_url))
    assert rows == [("parse", 0, "fake", 10), ("match", 1, None, None)]
