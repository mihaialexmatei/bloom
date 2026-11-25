"""Routines: named lists of exercises with a planned number of sets, e.g. "Push day".

A routine isn't a log, so it has its own table. Names are matched like a logged exercise when the
routine is saved, so starting it later finds the same history.
"""

from collections.abc import Mapping, Sequence
from datetime import datetime
from typing import Annotated, Any
from uuid import UUID

import psycopg
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import Response
from psycopg.types.json import Jsonb
from pydantic import BaseModel, ConfigDict, Field, field_validator

from bloom.auth import User, current_user
from bloom.exercise_catalog import Exercise
from bloom.exercise_match import own_key
from bloom.gym_models import MAX_EXERCISES, GymPayload
from bloom.gym_routes import resolve

router = APIRouter()

ROUTINE_NAME_MAX = 60
MAX_PLANNED_SETS = 10
DUPLICATE = "you already have a routine with that name"


def _trim(value: str) -> str:
    return " ".join(value.split())


class RoutineExercise(BaseModel):
    model_config = ConfigDict(extra="forbid")

    exercise_id: str | None = None
    name: str | None = Field(default=None, max_length=200)
    # The key from a listed routine: a saved own exercise stays own (see gym_routes.resolve).
    key: str | None = Field(default=None, max_length=100)
    sets: int = Field(ge=1, le=MAX_PLANNED_SETS)


class RoutineName(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Annotated[str, Field(min_length=1, max_length=ROUTINE_NAME_MAX)]

    _trim_name = field_validator("name", mode="before")(
        lambda value: _trim(value) if isinstance(value, str) else value
    )


class RoutineIn(RoutineName):
    exercises: list[RoutineExercise] = Field(min_length=1, max_length=MAX_EXERCISES)


class RoutineCreate(RoutineName):
    """A new routine: its exercises, or none when it is copied from a workout (from_workout)."""

    exercises: list[RoutineExercise] | None = Field(
        default=None, min_length=1, max_length=MAX_EXERCISES
    )


class StoredRoutineExercise(BaseModel):
    exercise_id: str | None
    name: str | None
    sets: int


class ListedRoutineExercise(StoredRoutineExercise):
    key: str
    display_name: str


class Routine(BaseModel):
    id: UUID
    name: str
    updated_at: datetime
    exercises: list[ListedRoutineExercise]


class RoutineList(BaseModel):
    routines: list[Routine]


def stored(
    items: list[RoutineExercise], exercises: Mapping[str, Exercise], aliases: Mapping[str, str]
) -> list[StoredRoutineExercise]:
    result: list[StoredRoutineExercise] = []
    for item in items:
        _, exercise_id, name = resolve(item.exercise_id, item.name, exercises, aliases, item.key)
        result.append(StoredRoutineExercise(exercise_id=exercise_id, name=name, sets=item.sets))
    return result


def as_routine(row: Sequence[Any], exercises: Mapping[str, Exercise]) -> Routine:
    """A routine from its row: id, name, updated_at, exercises."""
    routine_id, name, updated_at, raw = row
    listed: list[ListedRoutineExercise] = []
    for item in map(StoredRoutineExercise.model_validate, raw):
        catalog = exercises.get(item.exercise_id) if item.exercise_id else None
        shown = catalog.name if catalog else (item.name or item.exercise_id or "")
        key = item.exercise_id or own_key(item.name or "")
        listed.append(ListedRoutineExercise(**item.model_dump(), key=key, display_name=shown))
    return Routine(id=routine_id, name=name, updated_at=updated_at, exercises=listed)


def dump(items: list[StoredRoutineExercise]) -> Jsonb:
    return Jsonb([item.model_dump() for item in items])


@router.get("/gym/routines", response_model=RoutineList)
async def list_routines(
    request: Request, user: Annotated[User, Depends(current_user)]
) -> RoutineList:
    state = request.app.state
    async with state.pool.connection() as conn:
        cur = await conn.execute(
            "select id, name, updated_at, exercises from routine where user_id = %s"
            " order by lower(name)",
            (user.id,),
        )
        rows = await cur.fetchall()
    return RoutineList(routines=[as_routine(row, state.exercises) for row in rows])


@router.post("/gym/routines", response_model=Routine, status_code=201)
async def make_routine(
    body: RoutineCreate,
    request: Request,
    user: Annotated[User, Depends(current_user)],
    from_workout: UUID | None = None,
) -> Routine:
    """Make a routine from the exercises given, or copy them from one of the user's workouts."""
    state = request.app.state
    async with state.pool.connection() as conn:
        if from_workout is not None:
            cur = await conn.execute(
                "select payload from log_entry where id = %s and user_id = %s and kind = 'gym'",
                (from_workout, user.id),
            )
            row = await cur.fetchone()
            if row is None:
                raise HTTPException(404, "unknown workout")
            payload = GymPayload.model_validate(row[0])
            items = [
                StoredRoutineExercise(
                    exercise_id=e.exercise_id,
                    name=e.name,
                    sets=min(len(e.sets), MAX_PLANNED_SETS),
                )
                for e in payload.exercises
            ]
        elif body.exercises is None:
            raise HTTPException(422, "a routine needs exercises")
        else:
            items = stored(body.exercises, state.exercises, state.exercise_aliases)
        try:
            cur = await conn.execute(
                "insert into routine (user_id, name, exercises) values (%s, %s, %s)"
                " returning id, name, updated_at, exercises",
                (user.id, body.name, dump(items)),
            )
        except psycopg.errors.UniqueViolation:
            raise HTTPException(409, DUPLICATE) from None
        made = await cur.fetchone()
    if made is None:
        raise RuntimeError("insert returned no row")
    return as_routine(made, state.exercises)


@router.put("/gym/routines/{routine_id}", response_model=Routine)
async def change_routine(
    routine_id: UUID,
    body: RoutineIn,
    request: Request,
    user: Annotated[User, Depends(current_user)],
) -> Routine:
    state = request.app.state
    items = stored(body.exercises, state.exercises, state.exercise_aliases)
    async with state.pool.connection() as conn:
        try:
            cur = await conn.execute(
                "update routine set name = %s, exercises = %s, updated_at = now()"
                " where id = %s and user_id = %s returning id, name, updated_at, exercises",
                (body.name, dump(items), routine_id, user.id),
            )
        except psycopg.errors.UniqueViolation:
            raise HTTPException(409, DUPLICATE) from None
        row = await cur.fetchone()
    if row is None:
        # Someone else's routine looks exactly like a missing one.
        raise HTTPException(404, "unknown routine")
    return as_routine(row, state.exercises)


@router.delete("/gym/routines/{routine_id}", status_code=204, response_class=Response)
async def delete_routine(
    routine_id: UUID, request: Request, user: Annotated[User, Depends(current_user)]
) -> Response:
    async with request.app.state.pool.connection() as conn:
        cur = await conn.execute(
            "delete from routine where id = %s and user_id = %s returning id",
            (routine_id, user.id),
        )
        if await cur.fetchone() is None:
            raise HTTPException(404, "unknown routine")
    return Response(status_code=204)
