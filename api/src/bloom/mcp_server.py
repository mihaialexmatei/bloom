"""Bloom as an MCP server: the same routes the web app uses, offered as tools to an AI app."""

import secrets
from datetime import datetime, timedelta
from typing import Any, Literal
from uuid import UUID
from zoneinfo import ZoneInfo

import httpx
from fastapi import FastAPI
from mcp.server.mcpserver import Context, MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from mcp.server.transport_security import TransportSecuritySettings
from mcp.types import ToolAnnotations
from pydantic import BaseModel
from starlette.responses import JSONResponse
from starlette.routing import Route
from starlette.types import ASGIApp, Receive, Scope, Send

from bloom.auth import mcp_bearer
from bloom.guard import match_rule
from bloom.mcp_tokens import Owner, count_call, owner_of

PATH = "/mcp"
LOCAL_TIME = ZoneInfo("Europe/Brussels")
OVER_LIMIT = "This token has made a lot of calls today. Try again tomorrow."
KINDS = {"meal": "/meals", "sport": "/sport", "gym": "/gym"}

INSTRUCTIONS = (
    "Bloom is a calm health coach for students. Use `ask` for food, training and wellbeing "
    "questions: it answers only from official guidelines and returns its sources, so show them. "
    "The log tools save at once; tell the user what was saved and that `undo` removes it. "
    "Bloom is not a doctor and gives no diagnosis, doses or weight-loss targets."
)


class Source(BaseModel):
    title: str
    publisher: str
    url: str
    quote: str
    tier: int


class TraceStep(BaseModel):
    name: str
    summary: str


class Answer(BaseModel):
    outcome: str
    answer: str
    sources: list[Source]
    steps: list[TraceStep]
    trace_id: UUID


class Entry(BaseModel):
    kind: Literal["meal", "sport", "gym"]
    name: str
    amount: str | None = None
    kcal: float | None = None
    protein_g: float | None = None


class Logged(BaseModel):
    status: Literal["saved", "nothing_saved", "guarded"]
    message: str
    entries: list[Entry] = []
    undo_ids: list[str] = []


class Goal(BaseModel):
    title: str
    stage: str
    status: str
    this_step: str | None
    done_this_week: int | None
    times_per_week: int | None


class Goals(BaseModel):
    goals: list[Goal]


class Week(BaseModel):
    week_start: datetime
    workouts: int
    split: str
    sets_per_muscle: dict[str, float]
    meals: int
    kcal: float
    protein_g: float
    sport_sessions: int
    sport_minutes: int


class Undone(BaseModel):
    removed: str


def bearer_of(headers: Any) -> str:
    value = ""
    for name, text in dict(headers or {}).items():
        if str(name).lower() == "authorization":
            value = str(text)
    scheme, _, token = value.partition(" ")
    return token.strip() if scheme.lower() == "bearer" else ""


def week_start() -> datetime:
    now = datetime.now(LOCAL_TIME)
    monday = now - timedelta(days=now.weekday())
    return monday.replace(hour=0, minute=0, second=0, microsecond=0)


def detail_of(response: httpx.Response) -> str:
    try:
        detail = response.json().get("detail")
    except (ValueError, AttributeError):
        detail = None
    return detail if isinstance(detail, str) else f"Bloom answered {response.status_code}"


class TokenGate:
    """Lets a request through to the MCP endpoint only with a personal Bloom token."""

    def __init__(self, inner: ASGIApp, app: FastAPI) -> None:
        self.inner = inner
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        headers = {
            key.decode("latin-1"): value.decode("latin-1") for key, value in scope["headers"]
        }
        if await owner_of(self.app.state.pool, bearer_of(headers)) is None:
            refused = JSONResponse(
                {"detail": "Not authenticated"}, 401, headers={"WWW-Authenticate": "Bearer"}
            )
            await refused(scope, receive, send)
            return
        await self.inner(scope, receive, send)


def build(app: FastAPI) -> tuple[MCPServer, ASGIApp]:
    settings = app.state.settings
    app.state.mcp_secret = secrets.token_urlsafe(32)
    server = MCPServer("Bloom", instructions=INSTRUCTIONS)

    async def caller(ctx: Context) -> Owner:
        owner = await owner_of(app.state.pool, bearer_of(ctx.headers))
        if owner is None:
            raise ToolError("Not authenticated")
        if not await count_call(app.state.pool, owner.token_id, settings.mcp_daily_calls):
            raise ToolError(OVER_LIMIT)
        return owner

    async def call(owner: Owner, method: str, path: str, **parts: Any) -> Any:
        headers = {"Authorization": f"Bearer {mcp_bearer(app.state.mcp_secret, owner.user_id)}"}
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(
            transport=transport, base_url="http://bloom", headers=headers, timeout=90
        ) as http:
            response = await http.request(method, path, **parts)
        if response.status_code >= 400:
            raise ToolError(detail_of(response))
        return response.json() if response.content else None

    def guarded(text: str) -> Logged | None:
        rule = match_rule(text)
        return Logged(status="guarded", message=rule.reply) if rule else None

    @server.tool(annotations=ToolAnnotations(read_only_hint=True, open_world_hint=False))
    async def ask(question: str, ctx: Context) -> Answer:
        """Ask Bloom a food, training or wellbeing question.

        The answer comes only from official guidelines. `sources` holds the exact quotes it
        rests on and `steps` shows how Bloom got there; show both to the user.
        """
        owner = await caller(ctx)
        trace = await call(owner, "POST", "/coach/ask", json={"question": question})
        return Answer(
            outcome=trace["outcome"],
            answer=trace["answer"],
            sources=[
                Source(**{key: claim[key] for key in Source.model_fields})
                for claim in trace["claims"]
            ],
            steps=[
                TraceStep(name=step["name"], summary=step["summary"]) for step in trace["steps"]
            ],
            trace_id=trace["trace_id"],
        )

    @server.tool(annotations=ToolAnnotations(destructive_hint=False, open_world_hint=False))
    async def log_meal(text: str, ctx: Context) -> Logged:
        """Save what the user ate, from one sentence such as "pasta with pesto and a salad".

        It is saved at once. Tell the user what was saved; `undo` removes it.
        """
        owner = await caller(ctx)
        if (stopped := guarded(text)) is not None:
            return stopped
        parsed = await call(owner, "POST", "/meals/parse", json={"text": text})
        card = parsed["card"]["items"]
        if not card:
            return Logged(status="nothing_saved", message="Bloom found no food in that sentence.")
        items = [
            {
                "catalog_id": item["catalog_id"],
                "grams": item["grams"],
                "amount_source": item["amount_source"],
            }
            if item["catalog_id"] and item["grams"]
            else {"name": item["name"], "amount_source": item["amount_source"]}
            for item in card
        ]
        saved = await call(
            owner, "POST", "/meals", json={"trace_id": parsed["trace_id"], "items": items}
        )
        entries = [
            Entry(
                kind="meal",
                name=shown["name"],
                amount=f"{stored['grams']:g} g" if stored["grams"] else None,
                kcal=stored["kcal"],
                protein_g=stored["protein_g"],
            )
            for shown, stored in zip(card, saved["items"], strict=True)
        ]
        unknown = [entry.name for entry in entries if entry.kcal is None]
        message = "Saved. Amounts Bloom assumed are normal portions."
        if unknown:
            message += f" Saved by name only, without numbers: {', '.join(unknown)}."
        return Logged(
            status="saved",
            message=message,
            entries=entries,
            undo_ids=[f"meal:{saved['id']}"],
        )

    @server.tool(annotations=ToolAnnotations(destructive_hint=False, open_world_hint=False))
    async def log_activity(text: str, ctx: Context) -> Logged:
        """Save a workout or sport session, such as "squats 3x6 at 80, felt hard" or "ran 30 min".

        It is saved at once. Tell the user what was saved; `undo` removes it. An exercise
        without sets and reps is not saved: ask the user for them and call again.
        """
        owner = await caller(ctx)
        if (stopped := guarded(text)) is not None:
            return stopped
        profile = await call(owner, "GET", "/profile")
        weight = (profile or {}).get("weight_kg")
        parsed = await call(owner, "POST", "/sport/parse", json={"text": text, "weight_kg": weight})
        card, trace_id = parsed["card"], parsed["trace_id"]
        entries: list[Entry] = []
        undo_ids: list[str] = []
        missing: list[str] = []
        if card["activities"]:
            activities = [
                {
                    "sport_id": activity["sport_id"],
                    "name": None if activity["sport_id"] else activity["name"],
                    "duration_min": activity["duration_min"],
                    "duration_source": activity["duration_source"],
                    "intensity": activity["intensity"],
                    "intensity_source": activity["intensity_source"],
                }
                for activity in card["activities"]
            ]
            body = {"activities": activities, "weight_kg": weight, "trace_id": trace_id}
            saved = await call(owner, "POST", "/sport", json=body)
            undo_ids.append(f"sport:{saved['id']}")
            entries += [
                Entry(
                    kind="sport",
                    name=shown["name"],
                    amount=f"{stored['duration_min']} min, {stored['intensity']}",
                    kcal=stored["kcal"],
                )
                for shown, stored in zip(card["activities"], saved["activities"], strict=True)
            ]
        complete = [
            exercise
            for exercise in card["exercises"]
            if exercise["sets"] and all(one["reps"] for one in exercise["sets"])
        ]
        missing = [exercise["name"] for exercise in card["exercises"] if exercise not in complete]
        if complete:
            exercises = [
                {
                    "exercise_id": exercise["exercise_id"],
                    "name": None if exercise["exercise_id"] else exercise["name"],
                    "key": None if exercise["exercise_id"] else exercise["key"],
                    "sets": [
                        {"reps": one["reps"], "kg": one["kg"], "done": True}
                        for one in exercise["sets"]
                    ],
                    "rating": exercise["rating"],
                }
                for exercise in complete
            ]
            saved = await call(
                owner, "POST", "/gym", json={"exercises": exercises, "trace_id": trace_id}
            )
            undo_ids.append(f"gym:{saved['id']}")
            entries += [
                Entry(kind="gym", name=exercise["name"], amount=exercise["summary"])
                for exercise in complete
            ]
        if not entries:
            message = "Bloom found no activity in that sentence."
            if missing:
                message = f"Not saved, sets and reps are needed for: {', '.join(missing)}."
            return Logged(status="nothing_saved", message=message)
        message = "Saved."
        if missing:
            message += f" Not saved, sets and reps are needed for: {', '.join(missing)}."
        return Logged(status="saved", message=message, entries=entries, undo_ids=undo_ids)

    @server.tool(annotations=ToolAnnotations(read_only_hint=True, open_world_hint=False))
    async def goals(ctx: Context) -> Goals:
        """The user's goals in Bloom, with the current step and this week's progress."""
        owner = await caller(ctx)
        listed = await call(owner, "GET", "/goals", params={"week_start": week_start().isoformat()})
        return Goals(
            goals=[
                Goal(
                    title=goal["title"],
                    stage=goal["stage"],
                    status=goal["status"],
                    this_step=goal["steps"][goal["current_step"]]["label"]
                    if goal["steps"]
                    else None,
                    done_this_week=goal["week"]["count"] if goal["week"] else None,
                    times_per_week=goal["week"]["times_per_week"] if goal["week"] else None,
                )
                for goal in listed["goals"]
            ]
        )

    @server.tool(annotations=ToolAnnotations(read_only_hint=True, open_world_hint=False))
    async def week_summary(ctx: Context) -> Week:
        """This week in Bloom: training, meals and sport since Monday."""
        owner = await caller(ctx)
        start = week_start()
        window = {"from": start.isoformat(), "to": (start + timedelta(days=7)).isoformat()}
        gym = await call(owner, "GET", "/gym/summary", params=window)
        meals = (await call(owner, "GET", "/meals", params=window))["meals"]
        sessions = (await call(owner, "GET", "/sport", params=window))["sessions"]
        foods = [item for meal in meals for item in meal["items"]]
        return Week(
            week_start=start,
            workouts=gym["workouts_counted"],
            split=gym["split_text"],
            sets_per_muscle=gym["sets_per_muscle"],
            meals=len(meals),
            kcal=round(sum(item["kcal"] or 0 for item in foods)),
            protein_g=round(sum(item["protein_g"] or 0 for item in foods), 1),
            sport_sessions=len(sessions),
            sport_minutes=sum(
                one["duration_min"] for session in sessions for one in session["activities"]
            ),
        )

    @server.tool(annotations=ToolAnnotations(destructive_hint=True, open_world_hint=False))
    async def undo(undo_id: str, ctx: Context) -> Undone:
        """Remove one entry a log tool saved, by the undo id that tool returned."""
        owner = await caller(ctx)
        kind, _, entry = undo_id.partition(":")
        try:
            path = f"{KINDS[kind]}/{UUID(entry)}"
        except (KeyError, ValueError):
            raise ToolError("unknown undo id") from None
        await call(owner, "DELETE", path)
        return Undone(removed=undo_id)

    hosts = ["127.0.0.1:*", "localhost:*", "[::1]:*", *settings.mcp_hosts]
    http = server.streamable_http_app(
        streamable_http_path=PATH,
        stateless_http=True,
        json_response=True,
        transport_security=TransportSecuritySettings(
            enable_dns_rebinding_protection=True,
            allowed_hosts=hosts,
            allowed_origins=["http://127.0.0.1:*", "http://localhost:*"]
            + [f"https://{host}" for host in settings.mcp_hosts],
        ),
    )
    route = http.routes[0]
    if not isinstance(route, Route):
        raise RuntimeError("the MCP app has no endpoint route")
    return server, TokenGate(route.endpoint, app)
