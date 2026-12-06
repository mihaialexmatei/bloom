"""Save the decision trace of a meal or sport log, in the same step shape as the coach's traces."""

from typing import Any, Literal
from uuid import UUID

import psycopg
from psycopg.types.json import Jsonb
from pydantic import BaseModel

from bloom.coach import Usage
from bloom.settings import Settings
from bloom.traces import release_id

POLICY_VERSION = "meal-parse-v2"
PHOTO_POLICY_VERSION = "meal-photo-v2"
BARCODE_POLICY_VERSION = "meal-barcode-v1"

# Meals use parse, match, amounts and line; sport uses parse, match, defaults and met;
# the gym log's rule trace has one rule step per exercise.
# Goals add guard, read, search, draft and check; a barcode scan has lookup and card.
# The weekly review adds tool (one per tool call), facts and fallback.
LogStepName = Literal[
    "parse",
    "match",
    "amounts",
    "line",
    "defaults",
    "met",
    "rule",
    "guard",
    "read",
    "search",
    "draft",
    "check",
    "lookup",
    "card",
    "tool",
    "facts",
    "fallback",
]


class LogStep(BaseModel):
    name: LogStepName
    summary: str
    # Catalog ids and numbers only, never the user's words (decision D20).
    detail: dict[str, Any]
    duration_ms: int = 0
    usage: Usage | None = None


async def save_log_trace(
    conn: psycopg.AsyncConnection,
    user_id: UUID,
    settings: Settings,
    steps: list[LogStep],
    policy_version: str = POLICY_VERSION,
    kind: Literal["log", "rule", "goal", "review"] = "log",
) -> UUID:
    async with conn.transaction():
        release = await release_id(conn, settings)
        cursor = await conn.execute(
            "insert into trace (user_id, release_id, kind, policy_version)"
            " values (%s, %s, %s, %s) returning id",
            (user_id, release, kind, policy_version),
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
