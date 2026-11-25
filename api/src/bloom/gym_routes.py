"""Log gym workouts: save, list, change and remove them, with a next-time suggestion per exercise.

Exercise names are matched by name and alias only (bloom.exercise_match). The progression rule
(bloom.progression) runs here on every save and its decisions are stored as a 'rule' trace.
"""

from collections import Counter
from collections.abc import Mapping, Sequence
from datetime import UTC, datetime, timedelta
from typing import Annotated, Any
from uuid import UUID

import psycopg
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import Response
from psycopg.types.json import Jsonb

from bloom import cycle
from bloom.auth import User, current_user
from bloom.exercise_catalog import Exercise
from bloom.exercise_match import match_exercise, own_key
from bloom.gym_models import (
    NAME_MAX,
    ConfirmWorkout,
    ExerciseIn,
    GymPayload,
    ListedExercise,
    ListedWorkout,
    NewRecord,
    StoredExercise,
    UpdateWorkout,
    WorkoutBody,
    WorkoutList,
    WorkoutSaved,
)
from bloom.gym_stats import LoggedExercise, Workout, new_records, records
from bloom.meal_trace import LogStep, save_log_trace
from bloom.progression import POLICY_VERSION, PastSession, suggest

router = APIRouter()

# The longest window GET /gym reads at once.
MAX_WINDOW = timedelta(days=7)
# How many earlier sessions of an exercise the rule looks at.
HISTORY = 5


def resolve(
    item: ExerciseIn, exercises: Mapping[str, Exercise], aliases: Mapping[str, str]
) -> tuple[str, str | None, str | None]:
    """(key, exercise_id, name): a catalog exercise, or the user's own one under its own name."""
    if item.exercise_id is not None:
        if item.exercise_id not in exercises:
            raise HTTPException(422, f"unknown exercise_id {item.exercise_id!r}")
        return item.exercise_id, item.exercise_id, None
    name = " ".join((item.name or "").split())[:NAME_MAX]
    if not name:
        raise HTTPException(422, "an exercise needs an exercise_id or a name")
    matched = match_exercise(name, aliases)
    if matched is not None:
        return matched, matched, None
    return own_key(name), None, name


def display_name(exercise: StoredExercise, exercises: Mapping[str, Exercise]) -> str:
    if exercise.exercise_id is None:
        return exercise.name or exercise.key
    # An exercise that has since left the catalog still shows, by its id.
    found = exercises.get(exercise.exercise_id)
    return found.name if found else exercise.exercise_id


def listed(exercise: StoredExercise, exercises: Mapping[str, Exercise]) -> ListedExercise:
    return ListedExercise(**exercise.model_dump(), display_name=display_name(exercise, exercises))


async def past_sessions(
    conn: psycopg.AsyncConnection[Any],
    user_id: UUID,
    key: str,
    before: datetime,
    skip: UUID | None = None,
    limit: int = HISTORY,
) -> list[PastSession]:
    """Earlier sessions of one exercise, newest first: how they felt, whether it hurt."""
    cur = await conn.execute(
        "select payload from log_entry"
        " where user_id = %s and kind = 'gym' and occurred_at < %s"
        " and id is distinct from %s and payload->'exercises' @> %s"
        " order by occurred_at desc limit %s",
        (user_id, before, skip, Jsonb([{"key": key}]), limit),
    )
    sessions: list[PastSession] = []
    for (raw,) in await cur.fetchall():
        payload = GymPayload.model_validate(raw)
        for exercise in payload.exercises:
            if exercise.key == key:
                sessions.append(
                    PastSession(
                        rating=exercise.rating,
                        pain=exercise.pain,
                        dip=exercise.suggestion.rule_id == "R",
                    )
                )
                break
    return sessions


def as_workout(
    occurred_at: datetime, payload: GymPayload, exercises: Mapping[str, Exercise]
) -> Workout:
    return Workout(
        occurred_at=occurred_at,
        exercises=[
            LoggedExercise(
                key=e.key,
                exercise=exercises.get(e.exercise_id) if e.exercise_id else None,
                sets=e.sets,
            )
            for e in payload.exercises
        ],
    )


async def all_workouts(
    conn: psycopg.AsyncConnection[Any],
    user_id: UUID,
    exercises: Mapping[str, Exercise],
    skip: UUID | None = None,
) -> list[Workout]:
    cur = await conn.execute(
        "select occurred_at, payload from log_entry"
        " where user_id = %s and kind = 'gym' and id is distinct from %s order by occurred_at",
        (user_id, skip),
    )
    return [
        as_workout(occurred_at, GymPayload.model_validate(raw), exercises)
        for occurred_at, raw in await cur.fetchall()
    ]


def rule_steps(stored: Sequence[StoredExercise], expected_dip: bool | None) -> list[LogStep]:
    steps: list[LogStep] = []
    for exercise in stored:
        top = max(
            (s for s in exercise.sets if s.done),
            key=lambda s: (s.kg if s.kg is not None else -1.0, s.reps),
            default=None,
        )
        steps.append(
            LogStep(
                name="rule",
                summary=f"Rule {exercise.suggestion.rule_id}",
                detail={
                    # Own exercises are named by the user: their names stay out of traces.
                    "exercise": exercise.exercise_id or "own",
                    "rule_id": exercise.suggestion.rule_id,
                    "top_kg": top.kg if top else None,
                    "top_reps": top.reps if top else None,
                    "rating": exercise.rating,
                    "pain": exercise.pain,
                    "expected_dip": expected_dip,
                    "target": exercise.suggestion.target.model_dump(),
                },
            )
        )
    return steps


def rule_summary(stored: Sequence[StoredExercise]) -> str:
    counts = Counter(exercise.suggestion.rule_id for exercise in stored)
    parts = [
        f"{rule} for {n} {'exercise' if n == 1 else 'exercises'}" if i == 0 else f"{rule} for {n}"
        for i, (rule, n) in enumerate(counts.most_common())
    ]
    return "Rule " + ", ".join(parts)


async def build_payload(
    conn: psycopg.AsyncConnection[Any],
    user: User,
    body: WorkoutBody,
    occurred_at: datetime,
    state: Any,
    skip: UUID | None = None,
) -> GymPayload:
    """Match every exercise, run the rule against its history, and store the rule trace."""
    exercises: Mapping[str, Exercise] = state.exercises
    expected_dip = cycle.expected_dip(user.id, occurred_at.date())
    stored: list[StoredExercise] = []
    for item in body.exercises:
        key, exercise_id, name = resolve(item, exercises, state.exercise_aliases)
        catalog = exercises.get(exercise_id) if exercise_id else None
        history = await past_sessions(conn, user.id, key, occurred_at, skip)
        suggestion = suggest(
            item.sets,
            item.rating,
            item.pain,
            history,
            catalog.region if catalog else None,
            any(s.kg is not None for s in item.sets),
            expected_dip,
        )
        stored.append(
            StoredExercise(
                key=key,
                exercise_id=exercise_id,
                name=name,
                sets=item.sets,
                rating=item.rating,
                pain=item.pain,
                suggestion=suggestion,
            )
        )
    steps = rule_steps(stored, expected_dip)
    steps[0] = steps[0].model_copy(update={"summary": rule_summary(stored)})
    trace_id = await save_log_trace(
        conn, user.id, state.settings, steps, POLICY_VERSION, kind="rule"
    )
    return GymPayload(
        note=body.note,
        duration_min=body.duration_min,
        routine_id=body.routine_id,
        expected_dip=expected_dip,
        rule_trace_id=trace_id,
        exercises=stored,
    )


def saved(
    log_id: UUID,
    payload: GymPayload,
    before: Sequence[Workout],
    occurred_at: datetime,
    exercises: Mapping[str, Exercise],
) -> WorkoutSaved:
    after = [*before, as_workout(occurred_at, payload, exercises)]
    names = {e.key: display_name(e, exercises) for e in payload.exercises}
    return WorkoutSaved(
        id=log_id,
        rule_trace_id=payload.rule_trace_id,
        exercises=[listed(e, exercises) for e in payload.exercises],
        new_records=[
            NewRecord(key=key, display_name=names[key], kind=kind)
            for key, kind in new_records(records(before), records(after))
            if key in names
        ],
    )


@router.post("/gym", response_model=WorkoutSaved, status_code=201)
async def confirm_workout(
    body: ConfirmWorkout, request: Request, user: Annotated[User, Depends(current_user)]
) -> WorkoutSaved:
    state = request.app.state
    occurred_at = body.occurred_at or datetime.now(UTC)
    async with state.pool.connection() as conn:
        if body.trace_id is not None:
            # Someone else's trace looks exactly like a missing one.
            cur = await conn.execute(
                "select 1 from trace where id = %s and user_id = %s", (body.trace_id, user.id)
            )
            if await cur.fetchone() is None:
                raise HTTPException(422, "unknown trace_id")
        before = await all_workouts(conn, user.id, state.exercises)
        payload = await build_payload(conn, user, body, occurred_at, state)
        cur = await conn.execute(
            "insert into log_entry (user_id, kind, occurred_at, payload, trace_id)"
            " values (%s, 'gym', %s, %s, %s) returning id",
            (user.id, occurred_at, Jsonb(payload.model_dump(mode="json")), body.trace_id),
        )
        row = await cur.fetchone()
    if row is None:
        raise RuntimeError("insert returned no row")
    return saved(row[0], payload, before, occurred_at, state.exercises)


@router.get("/gym", response_model=WorkoutList)
async def list_workouts(
    request: Request,
    user: Annotated[User, Depends(current_user)],
    since: Annotated[datetime, Query(alias="from")],
    until: Annotated[datetime, Query(alias="to")],
) -> WorkoutList:
    """The user's workouts with from <= occurred_at < to, oldest first."""
    if since.tzinfo is None or until.tzinfo is None:
        raise HTTPException(422, "from and to need a time zone offset")
    if not since < until <= since + MAX_WINDOW:
        raise HTTPException(422, "to must be after from, at most 7 days later")
    state = request.app.state
    async with state.pool.connection() as conn:
        cur = await conn.execute(
            "select id, occurred_at, payload from log_entry"
            " where user_id = %s and kind = 'gym' and occurred_at >= %s and occurred_at < %s"
            " order by occurred_at",
            (user.id, since, until),
        )
        rows = await cur.fetchall()
    workouts: list[ListedWorkout] = []
    for log_id, occurred_at, raw in rows:
        payload = GymPayload.model_validate(raw)
        workouts.append(
            ListedWorkout(
                id=log_id,
                occurred_at=occurred_at,
                note=payload.note,
                duration_min=payload.duration_min,
                routine_id=payload.routine_id,
                exercises=[listed(e, state.exercises) for e in payload.exercises],
            )
        )
    return WorkoutList(workouts=workouts)


@router.put("/gym/{log_id}", response_model=WorkoutSaved)
async def update_workout(
    log_id: UUID,
    body: UpdateWorkout,
    request: Request,
    user: Annotated[User, Depends(current_user)],
) -> WorkoutSaved:
    """Replace one of the user's workouts. Its suggestions are worked out again; later workouts
    keep theirs. The parse trace stays."""
    state = request.app.state
    async with state.pool.connection() as conn:
        # Someone else's workout looks exactly like a missing one.
        cur = await conn.execute(
            "select occurred_at from log_entry where id = %s and user_id = %s and kind = 'gym'",
            (log_id, user.id),
        )
        row = await cur.fetchone()
        if row is None:
            raise HTTPException(404, "unknown workout")
        occurred_at = body.occurred_at or row[0]
        before = await all_workouts(conn, user.id, state.exercises, skip=log_id)
        payload = await build_payload(conn, user, body, occurred_at, state, skip=log_id)
        await conn.execute(
            "update log_entry set payload = %s, occurred_at = %s where id = %s",
            (Jsonb(payload.model_dump(mode="json")), occurred_at, log_id),
        )
    return saved(log_id, payload, before, occurred_at, state.exercises)


@router.delete("/gym/{log_id}", status_code=204, response_class=Response)
async def delete_workout(
    log_id: UUID, request: Request, user: Annotated[User, Depends(current_user)]
) -> Response:
    """Delete one of the user's workouts. Its traces stay: they record how it was made."""
    async with request.app.state.pool.connection() as conn:
        cur = await conn.execute(
            "delete from log_entry where id = %s and user_id = %s and kind = 'gym' returning id",
            (log_id, user.id),
        )
        if await cur.fetchone() is None:
            raise HTTPException(404, "unknown workout")
    return Response(status_code=204)
