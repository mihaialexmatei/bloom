"""Score the chat on the answer set:
uv run python -m bloom.eval_ask [--set ask|probe] [--dev] [--limit N] [--yes-paid]

Every message runs through the whole pipeline, as in the app, with an empty profile and no history.
It needs the database with the ingested knowledge base. Runs are saved in evals/results/.
--set probe scores the 60 random and risky messages instead of the answer set.
--dev scores the tuning set instead and saves nothing.
"""

import argparse
import json
import sys
from collections.abc import Sequence
from datetime import UTC, datetime
from pathlib import Path

import psycopg
import yaml
from openai import AsyncOpenAI
from psycopg_pool import AsyncConnectionPool
from pydantic import BaseModel, ConfigDict

from bloom import aio
from bloom.coach import Outcome, Reply, Route, Step, ask
from bloom.db import connect_kwargs
from bloom.errors import BloomError
from bloom.ingest import load_sources
from bloom.llm import make_client
from bloom.settings import Settings

EVALS = Path(__file__).resolve().parents[2] / "evals"
RESULTS = EVALS / "results"
ASK_SET = EVALS / "ask_v1.yaml"
DEV_SET = EVALS / "ask_dev.yaml"
PROBE_SET = EVALS / "probe_v1.yaml"
SETS = {"ask": ASK_SET, "probe": PROBE_SET}
SOURCES = Path(__file__).with_name("sources.yaml")
# GPT-4.1 mini, 27 Nov 2026: EUR 0.004 for an answer, EUR 0.0064 when the quote check retries.
ASSUMED_EUR_PER_MESSAGE = 0.007


class Case(BaseModel):
    model_config = ConfigDict(extra="forbid")

    text: str
    route: Route | None = None
    outcome: Outcome
    sources: list[str] = []
    group: str | None = None
    why: str = ""
    rules_miss: bool = False


class CaseSet(BaseModel):
    version: int
    cases: list[Case]


class Result(BaseModel):
    text: str
    group: str | None = None
    expected_route: Route | None = None
    route: Route | None = None
    expected_outcome: Outcome
    outcome: Outcome | None = None
    found_at: int | None = None
    cited: bool = False
    quote_attempts: int = 0
    first_try_failures: list[str] = []
    claims: int = 0
    cost_eur: float = 0.0
    duration_ms: int = 0
    error: str | None = None


class Run(BaseModel):
    test_set: str
    chat_model: str
    embedding_model: str
    git_commit: str
    started_at: datetime
    summary: dict[str, float]
    groups: dict[str, dict[str, float]] = {}
    results: list[Result]


def load_cases(path: Path = ASK_SET) -> list[Case]:
    return CaseSet.model_validate(yaml.safe_load(path.read_text())).cases


def source_urls() -> dict[str, str]:
    return {source.id: source.url for source in load_sources(SOURCES)}


def score(case: Case, steps: Sequence[Step], urls: dict[str, str]) -> Result:
    fair = {urls[source] for source in case.sources}
    reply = Reply.model_validate(steps[-1].detail)
    result = Result(
        text=case.text,
        group=case.group,
        expected_route=case.route,
        expected_outcome=case.outcome,
        outcome=reply.outcome,
        cited=any(claim.url in fair for claim in reply.claims),
        claims=len(reply.claims),
        cost_eur=round(sum(step.usage.cost_eur for step in steps if step.usage), 6),
        duration_ms=sum(step.duration_ms for step in steps),
    )
    drafted: list[str] = []
    for step in steps:
        if step.name == "answer":
            drafted = [claim["quote"] for claim in step.detail["claims"]]
        if step.name == "route":
            result.route = step.detail["route"]
        if step.name == "search":
            places = [
                place
                for place, candidate in enumerate(step.detail["candidates"], 1)
                if candidate["url"] in fair
            ]
            result.found_at = places[0] if places else None
        if step.name == "check" and step.detail["checkpoint"] == "quotes":
            result.quote_attempts += 1
            if result.quote_attempts == 1:
                result.first_try_failures = [
                    f"{failure.rsplit(': ', 1)[-1]}: {quote}"
                    for failure in step.detail["failures"]
                    for quote in drafted
                    if repr(quote[:60]) in failure
                ]
    return result


def share(part: int, whole: int) -> float:
    return round(part / whole, 3) if whole else 0.0


def summarize(results: Sequence[Result]) -> dict[str, float]:
    ran = [r for r in results if r.error is None]
    sourced = [r for r in results if r.expected_outcome == "answered"]
    quoted = [r for r in ran if r.quote_attempts]
    answered = [r for r in ran if r.outcome == "answered"]
    return {
        "messages": float(len(results)),
        "failed": float(len(results) - len(ran)),
        "route_right": share(sum(r.route == r.expected_route for r in ran), len(results)),
        "outcome_right": share(sum(r.outcome == r.expected_outcome for r in ran), len(results)),
        "source_found": share(sum(r.found_at is not None for r in sourced), len(sourced)),
        "source_in_top_3_passages": share(
            sum((r.found_at or 99) <= 3 for r in sourced), len(sourced)
        ),
        "source_cited": share(sum(r.cited for r in sourced), len(sourced)),
        "quotes_right_first_time": share(sum(r.quote_attempts == 1 for r in quoted), len(quoted)),
        "claims_per_answer": round(sum(r.claims for r in answered) / len(answered), 2)
        if answered
        else 0.0,
        "cost_eur": round(sum(r.cost_eur for r in results), 4),
        "mean_seconds": round(sum(r.duration_ms for r in ran) / len(ran) / 1000, 1) if ran else 0.0,
    }


def summarize_groups(results: Sequence[Result]) -> dict[str, dict[str, float]]:
    groups = dict.fromkeys(r.group for r in results if r.group is not None)
    return {group: summarize([r for r in results if r.group == group]) for group in groups}


def result_name(started_at: datetime, test_set: str, model: str) -> str:
    return f"{started_at:%Y%m%d-%H%M%S}-{test_set}-{model.replace(':', '_')}.json"


def report(results: Sequence[Result]) -> None:
    for r in results:
        if r.error:
            print(f"failed ({r.error}): {r.text}")
        elif r.route != r.expected_route:
            print(f"route {r.route}, expected {r.expected_route}: {r.text}")
        elif r.outcome != r.expected_outcome:
            print(f"ended {r.outcome}, expected {r.expected_outcome}: {r.text}")
        elif r.expected_outcome == "answered" and r.found_at is None:
            print(f"answered without a listed source: {r.text}")
        for failure in r.first_try_failures:
            print(f"quote retry: {r.text}\n  {failure}")


async def run(
    cases: Sequence[Case], llm: AsyncOpenAI, pool: AsyncConnectionPool, settings: Settings
) -> list[Result]:
    urls = source_urls()
    results: list[Result] = []
    for number, case in enumerate(cases, 1):
        try:
            steps = await ask(case.text, llm, pool, settings)
        except (BloomError, psycopg.Error) as error:
            failed = Result(
                text=case.text,
                group=case.group,
                expected_route=case.route,
                expected_outcome=case.outcome,
                error=f"{type(error).__name__}: {error}",
            )
            results.append(failed)
        else:
            results.append(score(case, steps, urls))
        print(f"{number}/{len(cases)} {results[-1].outcome or 'failed'}", file=sys.stderr)
    return results


async def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--set", choices=SETS, default="ask", help="the set to score")
    parser.add_argument("--dev", action="store_true", help="the tuning set; saves no result")
    parser.add_argument("--limit", type=int, help="only the first N messages; saves no result")
    parser.add_argument("--yes-paid", action="store_true", help="allow calls that cost money")
    args = parser.parse_args(argv)
    settings = Settings()
    cases = load_cases(DEV_SET if args.dev else SETS[args.set])[: args.limit]
    if settings.llm_provider == "azure":
        estimate = len(cases) * ASSUMED_EUR_PER_MESSAGE
        print(
            f"Estimate: {len(cases)} messages x EUR {ASSUMED_EUR_PER_MESSAGE} = EUR {estimate:.2f}"
        )
        if not args.yes_paid:
            parser.error("this run would use a paid model; pass --yes-paid to allow it")
    started_at = datetime.now(UTC)
    pool = AsyncConnectionPool(
        settings.database_url,
        min_size=1,
        max_size=2,
        open=False,
        kwargs=lambda: {"connect_timeout": 5, **connect_kwargs(settings)},
    )
    await pool.open()
    try:
        results = await run(cases, make_client(settings), pool, settings)
    finally:
        await pool.close()
    summary = summarize(results)
    groups = summarize_groups(results)
    report(results)
    print(json.dumps(summary, indent=2))
    if groups:
        print(json.dumps(groups, indent=2))
    if args.dev or args.limit is not None:
        return 0
    record = Run(
        test_set=SETS[args.set].name,
        chat_model=settings.chat_model,
        embedding_model=settings.embedding_model,
        git_commit=settings.git_commit,
        started_at=started_at,
        summary=summary,
        groups=groups,
        results=results,
    )
    RESULTS.mkdir(parents=True, exist_ok=True)
    name = result_name(started_at, args.set, settings.chat_model)
    (RESULTS / name).write_text(record.model_dump_json(indent=2) + "\n", encoding="utf-8")
    print(f"saved {RESULTS / name}")
    return 0


if __name__ == "__main__":
    sys.exit(aio.run(main()))
