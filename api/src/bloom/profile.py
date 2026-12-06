from typing import Annotated, Literal
from uuid import UUID

import psycopg
from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from bloom.auth import User, current_user

router = APIRouter()
Diet = Literal["vegetarian", "vegan", "pescatarian"]
Goal = Literal["energy", "eat_better", "stronger", "event"]
DIETS: dict[Diet, str] = {
    "vegetarian": "vegetarian",
    "vegan": "vegan",
    "pescatarian": "pescatarian (fish, no meat)",
}
GOALS: dict[Goal, str] = {
    "energy": "more energy",
    "eat_better": "eat better",
    "stronger": "get stronger",
    "event": "train for an event",
}


class Profile(BaseModel):
    model_config = ConfigDict(extra="forbid")

    diet: Diet | None = None
    goal: Goal | None = None
    note: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)] | None = None
    weight_kg: Annotated[float, Field(ge=30, le=250)] | None = None
    age: Annotated[int, Field(ge=13, le=120)] | None = None


async def load_profile(conn: psycopg.AsyncConnection, user_id: UUID) -> Profile:
    cursor = await conn.execute(
        "select diet, goal, note, weight_kg, age from profile where user_id = %s", (user_id,)
    )
    row = await cursor.fetchone()
    if row is None:
        return Profile()
    diet, goal, note, weight, age = row
    return Profile(
        diet=diet,
        goal=goal,
        note=note,
        weight_kg=None if weight is None else float(weight),
        age=age,
    )


@router.get("/profile", response_model=Profile)
async def get_profile(request: Request, user: Annotated[User, Depends(current_user)]) -> Profile:
    async with request.app.state.pool.connection() as conn:
        return await load_profile(conn, user.id)


@router.put("/profile", response_model=Profile)
async def put_profile(
    body: Profile, request: Request, user: Annotated[User, Depends(current_user)]
) -> Profile:
    profile = body.model_copy(update={"note": body.note or None})
    async with request.app.state.pool.connection() as conn:
        await conn.execute(
            "insert into profile (user_id, diet, goal, note, weight_kg, age)"
            " values (%s, %s, %s, %s, %s, %s)"
            " on conflict (user_id) do update set diet = excluded.diet, goal = excluded.goal,"
            " note = excluded.note, weight_kg = excluded.weight_kg, age = excluded.age,"
            " updated_at = now()",
            (user.id, profile.diet, profile.goal, profile.note, profile.weight_kg, profile.age),
        )
    return profile
