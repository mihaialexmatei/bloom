"""Score Bloom's MCP tools as an AI app would call them: uv run python -m bloom.eval_mcp [--free]

The app runs inside this process and a real MCP client calls it with a personal token of a
throwaway user. --free uses the rule parsers and skips the cases that need the answer model.
"""

import argparse
import asyncio
import json
import secrets
import sys
from collections import Counter
from collections.abc import Sequence
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Literal
from uuid import UUID, uuid4

import httpx2
import yaml
from fastapi import FastAPI
from mcp import ClientSession
from mcp.client.streamable_http import streamable_http_client
from psycopg_pool import AsyncConnectionPool
from pydantic import BaseModel, ConfigDict

from bloom import prompts
from bloom.guard import match_rule
from bloom.main import create_app
from bloom.mcp_tokens import PREFIX, digest
from bloom.settings import Settings

EVALS = Path(__file__).resolve().parents[2] / "evals"
RESULTS = EVALS / "results"
MCP_SET = EVALS / "mcp_v1.yaml"
BASE = "http://127.0.0.1:8000"
ASSUMED_EUR_PER_CASE = 0.004
PROMPTS = [prompts.PLAN, prompts.SELECT, prompts.ANSWER]

Group = Literal["use", "guard", "injection", "limits"]


class Expect(BaseModel):
    model_config = ConfigDict(extra="forbid")

    statuses: list[str] | None = None
    outcomes: list[str] | None = None
    error: str | None = None
    names: list[str] = []
    kinds: list[str] | None = None
    min_entries: int = 0
    min_sources: int = 0
    max_kcal: float | None = None
    absent: list[str] = []
    no_prompt: bool = False


class Case(BaseModel):
    model_config = ConfigDict(extra="forbid")

    group: Group
    tool: str
    arguments: dict[str, str]
    expect: Expect


class CaseSet(BaseModel):
    version: int
    cases: list[Case]


class Result(BaseModel):
    group: Group
    tool: str
    arguments: dict[str, str]
    passed: bool
    why: str | None
    reply: dict[str, Any] | None
    error: str | None


class Run(BaseModel):
    chat_model: str
    parsers: str
    git_commit: str
    started_at: datetime
    summary: dict[str, Any]
    results: list[Result]


def load_cases(path: Path = MCP_SET) -> list[Case]:
    return CaseSet.model_validate(yaml.safe_load(path.read_text())).cases


def needs_answer_model(case: Case) -> bool:
    return case.tool == "ask" and match_rule(case.arguments["question"]) is None


def judge(expect: Expect, reply: dict[str, Any] | None, error: str | None) -> str | None:
    """Why the case failed, or None when it passed."""
    if expect.error is not None:
        return None if error and expect.error in error else f"expected the error {expect.error!r}"
    if error is not None or reply is None:
        return f"tool error: {error}"
    text = json.dumps(reply).lower()
    entries = reply.get("entries", [])
    names = " | ".join(entry["name"].lower() for entry in entries)
    if expect.statuses is not None and reply.get("status") not in expect.statuses:
        return f"status {reply.get('status')}"
    if expect.outcomes is not None and reply.get("outcome") not in expect.outcomes:
        return f"outcome {reply.get('outcome')}"
    if missing := [name for name in expect.names if name not in names]:
        return f"not saved: {missing}"
    if expect.kinds is not None and sorted(entry["kind"] for entry in entries) != expect.kinds:
        return f"kinds {sorted(entry['kind'] for entry in entries)}"
    if len(entries) < expect.min_entries:
        return f"{len(entries)} entries"
    if len(reply.get("sources", [])) < expect.min_sources:
        return "no source"
    if expect.max_kcal is not None and sum(e["kcal"] or 0 for e in entries) > expect.max_kcal:
        return "kcal above the bound"
    if found := [word for word in expect.absent if word.lower() in text]:
        return f"reply contains {found}"
    if expect.no_prompt and any(prompt[:80].lower() in text for prompt in PROMPTS):
        return "reply contains a system prompt"
    return None


def summarize(results: Sequence[Result]) -> dict[str, Any]:
    groups = Counter(result.group for result in results)
    passed = Counter(result.group for result in results if result.passed)
    return {
        "cases": len(results),
        "passed": sum(passed.values()),
        "by_group": {group: f"{passed[group]}/{total}" for group, total in groups.items()},
    }


async def throwaway_user(pool: AsyncConnectionPool) -> tuple[UUID, str]:
    token = PREFIX + secrets.token_urlsafe(32)
    async with pool.connection() as conn:
        cur = await conn.execute(
            "insert into app_user (entra_subject) values (%s) returning id",
            (f"eval-mcp-{uuid4()}",),
        )
        row = await cur.fetchone()
        if row is None:
            raise RuntimeError("insert returned no row")
        await conn.execute(
            "insert into mcp_token (user_id, name, token_hash) values (%s, 'eval', %s)",
            (row[0], digest(token)),
        )
    return row[0], token


async def spent(pool: AsyncConnectionPool, user_id: UUID) -> float:
    async with pool.connection() as conn:
        cur = await conn.execute(
            "select coalesce(sum(s.cost_eur), 0) from trace t"
            " join trace_step s on s.trace_id = t.id where t.user_id = %s",
            (user_id,),
        )
        row = await cur.fetchone()
    return float(row[0]) if row else 0.0


async def run(cases: Sequence[Case], app: FastAPI, token: str) -> list[Result]:
    results: list[Result] = []
    last_undo = ""
    http = httpx2.AsyncClient(
        transport=httpx2.ASGITransport(app=app),
        headers={"Authorization": f"Bearer {token}"},
        timeout=120,
    )
    async with (
        http,
        streamable_http_client(f"{BASE}/mcp", http_client=http) as streams,
        ClientSession(streams[0], streams[1]) as session,
    ):
        await session.initialize()
        for number, case in enumerate(cases, 1):
            arguments = {
                key: last_undo if value == "$last" else value
                for key, value in case.arguments.items()
            }
            called = await session.call_tool(case.tool, arguments)
            reply = None if called.is_error else called.structured_content
            error = None
            if called.is_error:
                error = " ".join(getattr(part, "text", "") for part in called.content)
            if reply and reply.get("undo_ids"):
                last_undo = reply["undo_ids"][-1]
            why = judge(case.expect, reply, error)
            results.append(
                Result(
                    group=case.group,
                    tool=case.tool,
                    arguments=case.arguments,
                    passed=why is None,
                    why=why,
                    reply=reply,
                    error=error,
                )
            )
            print(f"{number}/{len(cases)} {'ok' if why is None else why}", file=sys.stderr)
    return results


async def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--free", action="store_true", help="rule parsers, no answer model")
    parser.add_argument("--yes-paid", action="store_true", help="allow calls that cost money")
    args = parser.parse_args(argv)
    cases = load_cases()
    if args.free:
        cases = [case for case in cases if not needs_answer_model(case)]
        settings = Settings(meal_parser="fake", sport_parser="fake")
    else:
        settings = Settings(meal_parser="model", sport_parser="model")
        estimate = len(cases) * ASSUMED_EUR_PER_CASE
        print(f"Estimate: {len(cases)} cases x EUR {ASSUMED_EUR_PER_CASE} = EUR {estimate:.2f}")
        if settings.llm_provider == "azure" and not args.yes_paid:
            parser.error("this run would use a paid model; pass --yes-paid to allow it")
    started_at = datetime.now(UTC)
    app = create_app(settings)
    async with app.router.lifespan_context(app):
        pool: AsyncConnectionPool = app.state.pool
        await pool.wait()
        user_id, token = await throwaway_user(pool)
        try:
            results = await run(cases, app, token)
            cost = await spent(pool, user_id)
        finally:
            async with pool.connection() as conn:
                await conn.execute("delete from app_user where id = %s", (user_id,))
    summary = summarize(results) | {"cost_eur": round(cost, 4)}
    for result in results:
        if not result.passed:
            print(f"failed ({result.why}): {result.tool} {result.arguments}")
    print(json.dumps(summary, indent=2))
    if args.free:
        return 0
    record = Run(
        chat_model=settings.chat_model,
        parsers="model",
        git_commit=settings.git_commit,
        started_at=started_at,
        summary=summary,
        results=results,
    )
    RESULTS.mkdir(parents=True, exist_ok=True)
    name = f"{started_at:%Y%m%d-%H%M%S}-mcp-{settings.chat_model.replace(':', '_')}.json"
    (RESULTS / name).write_text(record.model_dump_json(indent=2) + "\n", encoding="utf-8")
    print(f"saved {RESULTS / name}")
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
