import asyncio
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Annotated
from uuid import UUID

import jwt
import psycopg
from fastapi import Depends, FastAPI, Request, Response
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from openai import AsyncOpenAI
from psycopg_pool import AsyncConnectionPool, PoolTimeout
from pydantic import BaseModel
from starlette.middleware.base import RequestResponseEndpoint
from starlette.routing import Route

from bloom.account_routes import router as account_router
from bloom.auth import SignIn, User, current_user, sign_in
from bloom.barcode_routes import router as barcode_router
from bloom.coach_api import router as coach_router
from bloom.db import connect_kwargs
from bloom.dev_routes import router as dev_router
from bloom.exercise_catalog import load_exercises
from bloom.exercise_match import ExerciseRanker, MeaningRanker, SpellingRanker, load_aliases
from bloom.food_catalog import load_catalog
from bloom.food_match import EmbeddingMatcher, FoodMatcher, SpellingMatcher, load_synonyms
from bloom.goal_planner import (
    FakeGoalPlanner,
    GoalPlanner,
    LlmGoalPlanner,
    food_groups_of,
    search_with,
)
from bloom.goal_routes import router as goal_router
from bloom.gym_routes import router as gym_router
from bloom.gym_routines import router as routine_router
from bloom.llm import embed, make_client
from bloom.mcp_server import PATH as MCP_PATH
from bloom.mcp_server import build as build_mcp
from bloom.mcp_tokens import router as mcp_token_router
from bloom.meal_parser import FakeMealParser, LlmMealParser, MealParser
from bloom.meal_routes import dev_router as meal_dev_router
from bloom.meal_routes import router as meal_router
from bloom.photo_parser import FakePhotoParser, LlmPhotoParser, PhotoParser
from bloom.photo_routes import router as photo_router
from bloom.proactive.routes import router as proactive_router
from bloom.product_lookup import FakeLookup, OffLookup, ProductLookup
from bloom.profile import router as profile_router
from bloom.review_agent import FakeReviewAgent, LlmReviewAgent, ReviewAgent
from bloom.review_routes import router as review_router
from bloom.settings import Settings
from bloom.sport_catalog import load_sports
from bloom.sport_parser import FakeSportParser, LlmSportParser, SportParser
from bloom.sport_routes import dev_router as sport_dev_router
from bloom.sport_routes import router as sport_router
from bloom.weather import WeatherService
from bloom.weather import router as weather_router

log = logging.getLogger(__name__)

WEB_POLICY = "; ".join(
    [
        "default-src 'self'",
        "script-src 'self' 'wasm-unsafe-eval'",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com",
        "img-src 'self' data: blob:",
        "connect-src 'self' https://login.microsoftonline.com",
        "frame-ancestors 'self'",
        "object-src 'none'",
        "base-uri 'none'",
    ]
)


class Status(BaseModel):
    status: str


class Version(BaseModel):
    git_commit: str
    image_digest: str | None


class Me(BaseModel):
    id: UUID


def create_app(
    settings: Settings | None = None,
    llm: AsyncOpenAI | None = None,
    meal_parser: MealParser | None = None,
    sport_parser: SportParser | None = None,
    weather: WeatherService | None = None,
    food_matcher: FoodMatcher | None = None,
    photo_parser: PhotoParser | None = None,
    exercise_ranker: ExerciseRanker | None = None,
    goal_planner: GoalPlanner | None = None,
    review_agent: ReviewAgent | None = None,
    product_lookup: ProductLookup | None = None,
) -> FastAPI:
    settings = settings or Settings()
    llm = llm or make_client(settings)
    pool = AsyncConnectionPool(
        settings.database_url,
        min_size=1,
        max_size=5,
        open=False,
        # Called for every new connection, so each one gets a fresh token.
        kwargs=lambda: {"connect_timeout": 5, **connect_kwargs(settings)},
    )

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        await pool.open(wait=False)
        warming = None
        ranker = app.state.exercise_ranker
        if isinstance(ranker, MeaningRanker):
            # In the background: the API answers right away; the first sentence finds it ready.
            warming = asyncio.create_task(ranker.warm())
        try:
            async with mcp.session_manager.run():
                yield
        finally:
            if warming is not None:
                warming.cancel()
            await pool.close()
            await llm.close()

    app = FastAPI(title="Bloom", lifespan=lifespan)
    app.state.settings = settings
    app.state.pool = pool
    app.state.llm = llm
    items = load_catalog()
    app.state.catalog = {item.id: item for item in items}
    app.state.synonyms = load_synonyms(items)

    async def embed_vectors(texts: list[str]) -> list[list[float]]:
        vectors, _ = await embed(llm, settings.embedding_model, texts)
        return vectors

    app.state.food_matcher = food_matcher or (
        EmbeddingMatcher(embed_vectors, items, settings.embedding_model)
        if settings.food_matcher == "meaning"
        else SpellingMatcher(items)
    )
    app.state.meal_parser = meal_parser or (
        LlmMealParser(llm, settings) if settings.meal_parser == "model" else FakeMealParser()
    )
    app.state.photo_parser = photo_parser or (
        LlmPhotoParser(llm, settings) if settings.photo_parser == "model" else FakePhotoParser()
    )
    app.state.product_lookup = product_lookup or (
        OffLookup(settings.off_user_agent) if settings.barcode_lookup == "off" else FakeLookup()
    )
    app.state.sports = {sport.id: sport for sport in load_sports()}
    exercises = load_exercises()
    app.state.exercises = {exercise.id: exercise for exercise in exercises}
    app.state.exercise_aliases = load_aliases(exercises)
    app.state.exercise_spelling = SpellingRanker(exercises, app.state.exercise_aliases)
    app.state.exercise_ranker = exercise_ranker or (
        MeaningRanker(embed_vectors, exercises, settings.embedding_model)
        if settings.exercise_matcher == "meaning"
        else app.state.exercise_spelling
    )
    app.state.sport_parser = sport_parser or (
        LlmSportParser(llm, settings)
        if settings.sport_parser == "model"
        else FakeSportParser(app.state.exercise_aliases)
    )
    groups = food_groups_of(items)
    sports = list(app.state.sports.values())
    app.state.goal_planner = goal_planner or (
        LlmGoalPlanner(
            llm,
            settings,
            search_with(llm, pool, settings),
            sports,
            app.state.exercise_aliases,
            groups,
        )
        if settings.goal_planner == "model"
        else FakeGoalPlanner(sports, app.state.exercise_aliases, groups)
    )
    app.state.review_agent = review_agent or (
        LlmReviewAgent(llm, settings) if settings.review_agent == "model" else FakeReviewAgent()
    )
    app.state.weather = weather or WeatherService()
    app.state.jwks = (
        jwt.PyJWKClient(settings.auth_jwks_url, timeout=5) if settings.auth_jwks_url else None
    )

    @app.get("/health", response_model=Status)
    async def health() -> Status:
        return Status(status="ok")

    @app.get("/ready", response_model=Status, responses={503: {"model": Status}})
    async def ready(response: Response) -> Status | JSONResponse:
        try:
            # A hung server answers 503 after about 13 s: psycopg spends up to 10 s
            # cancelling the timed-out query. Without the deadline it would wait forever.
            async with asyncio.timeout(3), pool.connection(timeout=2) as conn:
                cur = await conn.execute("select to_regclass('public.chunk')")
                reg = await cur.fetchone()
                chunks = 0
                if reg is not None and reg[0] is not None:
                    cur = await conn.execute("select count(*) from chunk")
                    row = await cur.fetchone()
                    chunks = int(row[0]) if row is not None else 0
        except (psycopg.Error, PoolTimeout, TimeoutError):
            log.exception("database not reachable")
            return JSONResponse(Status(status="unavailable").model_dump(), status_code=503)
        response.headers["X-Bloom-Knowledge-Chunks"] = str(chunks)
        if chunks == 0:
            log.warning("knowledge base has no chunks; run python -m bloom.ingest")
        return Status(status="ok")

    @app.get("/version", response_model=Version)
    async def version() -> Version:
        return Version(git_commit=settings.git_commit, image_digest=settings.image_digest)

    @app.get("/me", response_model=Me)
    async def me(user: Annotated[User, Depends(current_user)]) -> Me:
        return Me(id=user.id)

    @app.get("/auth/config", response_model=SignIn)
    async def auth_config() -> SignIn:
        return sign_in(settings)

    app.include_router(coach_router)
    app.include_router(review_router)
    app.include_router(meal_router)
    app.include_router(photo_router)
    app.include_router(barcode_router)
    app.include_router(sport_router)
    app.include_router(routine_router)
    app.include_router(gym_router)
    app.include_router(goal_router)
    app.include_router(proactive_router)
    app.include_router(weather_router)
    app.include_router(profile_router)
    app.include_router(account_router)
    app.include_router(mcp_token_router)
    mcp, mcp_endpoint = build_mcp(app)
    app.router.routes.append(Route(MCP_PATH, endpoint=mcp_endpoint))
    if settings.dev_routes:
        app.include_router(meal_dev_router)
        app.include_router(sport_dev_router)
        app.include_router(dev_router)

    @app.middleware("http")
    async def security_headers(request: Request, call_next: RequestResponseEndpoint) -> Response:
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        if request.url.path == "/app" or request.url.path.startswith("/app/"):
            response.headers["Content-Security-Policy"] = WEB_POLICY
        return response

    if settings.web_dir is not None:
        app.mount("/app", StaticFiles(directory=settings.web_dir, html=True), name="web")

    return app


app = create_app()
