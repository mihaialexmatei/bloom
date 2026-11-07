import asyncio
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Annotated
from uuid import UUID

import jwt
import psycopg
from fastapi import Depends, FastAPI
from fastapi.responses import JSONResponse
from psycopg_pool import AsyncConnectionPool, PoolTimeout
from pydantic import BaseModel

from bloom.auth import User, current_user
from bloom.settings import Settings

log = logging.getLogger(__name__)


class Status(BaseModel):
    status: str


class Version(BaseModel):
    git_commit: str
    image_digest: str | None


class Me(BaseModel):
    id: UUID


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
    app.state.settings = settings
    app.state.pool = pool
    app.state.jwks = (
        jwt.PyJWKClient(settings.auth_jwks_url, timeout=5) if settings.auth_jwks_url else None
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

    @app.get("/me", response_model=Me)
    async def me(user: Annotated[User, Depends(current_user)]) -> Me:
        return Me(id=user.id)

    return app


app = create_app()
