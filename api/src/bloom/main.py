import asyncio
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import psycopg
from fastapi import FastAPI
from fastapi.responses import JSONResponse
from psycopg_pool import AsyncConnectionPool, PoolTimeout
from pydantic import BaseModel

from bloom.food_catalog import load_catalog
from bloom.meal_parser import AzureMealParser, FakeMealParser, MealParser
from bloom.meal_routes import meal_router
from bloom.settings import Settings

log = logging.getLogger(__name__)


class Status(BaseModel):
    status: str


class Version(BaseModel):
    git_commit: str
    image_digest: str | None


def default_parser(settings: Settings) -> MealParser:
    if settings.openai_endpoint:
        return AzureMealParser(
            settings.openai_endpoint, settings.openai_deployment, settings.openai_api_version
        )
    return FakeMealParser()


def create_app(settings: Settings | None = None, parser: MealParser | None = None) -> FastAPI:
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

    if settings.dev_routes:
        catalog = {item.id: item for item in load_catalog()}
        app.include_router(meal_router(settings, pool, parser or default_parser(settings), catalog))

    return app


app = create_app()
