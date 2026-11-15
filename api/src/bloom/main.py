import asyncio
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

import psycopg
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from psycopg_pool import AsyncConnectionPool, PoolTimeout
from pydantic import BaseModel

from bloom.coach import pipeline
from bloom.coach import sources as knowledge
from bloom.coach.models import AskRequest, Trace
from bloom.proactive import engine as proactive
from bloom.proactive.models import TodayRequest
from bloom.settings import Settings

log = logging.getLogger(__name__)


class Status(BaseModel):
    status: str


class Version(BaseModel):
    git_commit: str
    image_digest: str | None


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings()
    pool = AsyncConnectionPool(
        settings.database_url,
        min_size=1,
        max_size=5,
        open=False,
        kwargs={"connect_timeout": 5},
    )

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        await pool.open(wait=False)
        try:
            yield
        finally:
            await pool.close()

    app = FastAPI(title="Bloom", lifespan=lifespan)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_methods=["GET", "POST"],
        allow_headers=["content-type"],
    )

    @app.get("/health", response_model=Status)
    async def health() -> Status:
        return Status(status="ok")

    @app.get("/ready", response_model=Status, responses={503: {"model": Status}})
    async def ready() -> Status | JSONResponse:
        try:
            # A hung server answers 503 after about 13 s: psycopg spends up to 10 s
            # cancelling the timed-out query. Without the deadline it would wait forever.
            async with asyncio.timeout(3), pool.connection(timeout=2) as conn:
                await conn.execute("select 1")
        except (psycopg.Error, PoolTimeout, TimeoutError):
            log.exception("database not reachable")
            return JSONResponse(Status(status="unavailable").model_dump(), status_code=503)
        return Status(status="ok")

    @app.get("/version", response_model=Version)
    async def version() -> Version:
        return Version(git_commit=settings.git_commit, image_digest=settings.image_digest)

    # Not behind sign-in yet: the bearer-token check on feat/auth protects these once merged.
    @app.post("/coach/ask")
    def ask(request: AskRequest) -> Trace:
        return pipeline.ask(request.question, request.profile)

    @app.post("/proactive/today")
    def today(request: TodayRequest) -> dict[str, Any]:
        # Stateless for now: the caller sends the person's settings and recent history. Once
        # sign-in and the card table land, the scheduled job loads these from Postgres.
        return proactive.run_today(request)

    @app.get("/coach/sources")
    def sources() -> list[dict[str, Any]]:
        fields = ("id", "publisher", "title", "year", "tier", "jurisdiction", "url", "superseded_by")
        return [{**{f: d[f] for f in fields}, "passages": len(d["chunks"])} for d in knowledge.load()["documents"]]

    return app


app = create_app()
