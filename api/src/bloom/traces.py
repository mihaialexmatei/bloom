"""Write decision traces: which build answered, and each step it took on the way."""

from collections.abc import Sequence
from typing import Any, Literal
from uuid import UUID

from psycopg import AsyncConnection
from psycopg.types.json import Jsonb
from pydantic import BaseModel

TraceKind = Literal["answer", "card", "log"]


class TraceStep(BaseModel):
    step: str
    output: dict[str, Any]
    model: str | None = None
    tokens_in: int | None = None
    tokens_out: int | None = None
    cost_eur: float | None = None
    duration_ms: int | None = None


async def ensure_release(
    conn: AsyncConnection[Any], git_commit: str, image_digest: str | None
) -> UUID:
    """The release row for this build, created the first time it is seen."""
    cur = await conn.execute(
        "insert into release (git_commit, image_digest) values (%s, %s)"
        " on conflict (git_commit, image_digest) do nothing returning id",
        (git_commit, image_digest),
    )
    row = await cur.fetchone()
    if row is None:
        cur = await conn.execute(
            "select id from release where git_commit = %s and image_digest is not distinct from %s",
            (git_commit, image_digest),
        )
        row = await cur.fetchone()
    assert row is not None
    release_id: UUID = row[0]
    return release_id


async def write_trace(
    conn: AsyncConnection[Any],
    *,
    user_id: UUID,
    release_id: UUID,
    kind: TraceKind,
    policy_version: str,
    steps: Sequence[TraceStep],
) -> UUID:
    cur = await conn.execute(
        "insert into trace (user_id, release_id, kind, policy_version)"
        " values (%s, %s, %s, %s) returning id",
        (user_id, release_id, kind, policy_version),
    )
    row = await cur.fetchone()
    assert row is not None
    trace_id: UUID = row[0]
    async with conn.cursor() as steps_cur:
        await steps_cur.executemany(
            "insert into trace_step"
            " (trace_id, seq, step, output, model, tokens_in, tokens_out, cost_eur, duration_ms)"
            " values (%s, %s, %s, %s, %s, %s, %s, %s, %s)",
            [
                (
                    trace_id,
                    seq,
                    s.step,
                    Jsonb(s.output),
                    s.model,
                    s.tokens_in,
                    s.tokens_out,
                    s.cost_eur,
                    s.duration_ms,
                )
                for seq, s in enumerate(steps)
            ],
        )
    return trace_id
