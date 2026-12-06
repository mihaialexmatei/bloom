from datetime import datetime
from uuid import UUID

import psycopg
from psycopg.types.json import Jsonb

from bloom.coach import Exchange, Step, Usage
from bloom.prompts import POLICY_VERSION
from bloom.settings import Settings

MEMORY_TURNS = 3
MEMORY_HOURS = 3


async def release_id(conn: psycopg.AsyncConnection, settings: Settings) -> UUID:
    # One statement, so two requests that start a new build at once still get one row.
    cursor = await conn.execute(
        "insert into release (git_commit, image_digest) values (%s, %s)"
        " on conflict (git_commit, image_digest) do update set git_commit = excluded.git_commit"
        " returning id",
        (settings.git_commit, settings.image_digest),
    )
    row = await cursor.fetchone()
    if row is None:
        raise RuntimeError("upsert returned no row")
    release: UUID = row[0]
    return release


async def save_trace(
    conn: psycopg.AsyncConnection, user_id: UUID, settings: Settings, steps: list[Step]
) -> UUID:
    async with conn.transaction():
        release = await release_id(conn, settings)
        cursor = await conn.execute(
            "insert into trace (user_id, release_id, kind, policy_version)"
            " values (%s, %s, 'answer', %s) returning id",
            (user_id, release, POLICY_VERSION),
        )
        row = await cursor.fetchone()
        if row is None:
            raise RuntimeError("insert returned no row")
        trace_id: UUID = row[0]
        async with conn.cursor() as insert:
            await insert.executemany(
                "insert into trace_step (trace_id, seq, step, output, model, tokens_in,"
                " tokens_out, cost_eur, duration_ms) values (%s, %s, %s, %s, %s, %s, %s, %s, %s)",
                [
                    (
                        trace_id,
                        seq,
                        step.name,
                        Jsonb({"summary": step.summary, "detail": step.detail}),
                        step.usage.model if step.usage else None,
                        step.usage.tokens_in if step.usage else None,
                        step.usage.tokens_out if step.usage else None,
                        step.usage.cost_eur if step.usage else None,
                        step.duration_ms,
                    )
                    for seq, step in enumerate(steps)
                ],
            )
    return trace_id


async def load_trace(
    conn: psycopg.AsyncConnection, trace_id: UUID, user_id: UUID
) -> list[Step] | None:
    # The user id is part of the query: someone else's trace looks exactly like a missing one.
    cursor = await conn.execute(
        "select s.step, s.output, s.model, s.tokens_in, s.tokens_out, s.cost_eur, s.duration_ms"
        " from trace t join trace_step s on s.trace_id = t.id"
        " where t.id = %s and t.user_id = %s and t.kind = 'answer' order by s.seq",
        (trace_id, user_id),
    )
    rows = await cursor.fetchall()
    if not rows:
        return None
    return [
        Step(
            name=name,
            summary=output["summary"],
            detail=output["detail"],
            duration_ms=duration_ms,
            usage=None
            if model is None
            else Usage(model=model, tokens_in=tokens_in, tokens_out=tokens_out, cost_eur=cost),
        )
        for name, output, model, tokens_in, tokens_out, cost, duration_ms in rows
    ]


async def recent_exchanges(
    conn: psycopg.AsyncConnection, user_id: UUID, since: datetime | None = None
) -> list[Exchange]:
    # The chat's memory: the last few questions, as the plan step understood them, and replies.
    cursor = await conn.execute(
        "select p.output -> 'detail' ->> 'restated_question', r.output -> 'detail' ->> 'answer'"
        " from trace t join trace_step p on p.trace_id = t.id and p.step = 'plan'"
        " join trace_step r on r.trace_id = t.id and r.step = 'reply'"
        " where t.user_id = %s and t.kind = 'answer'"
        " and r.output -> 'detail' ->> 'outcome' <> 'guarded'"
        " and t.created_at > now() - make_interval(hours => %s)"
        " and (%s::timestamptz is null or t.created_at >= %s::timestamptz)"
        " order by t.created_at desc limit %s",
        (user_id, MEMORY_HOURS, since, since, MEMORY_TURNS),
    )
    rows = await cursor.fetchall()
    return [Exchange(question=question, answer=answer) for question, answer in reversed(rows)]
