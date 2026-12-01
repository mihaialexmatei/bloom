"""Log gym workouts: save, list, change and remove them, with a next-time suggestion per exercise.

Exercise names are matched by name and alias only (bloom.exercise_match). The progression rule
(bloom.progression) runs here on every save and its decisions are stored as a 'rule' trace.
"""

from collections import Counter
from collections.abc import Mapping, Sequence
from datetime import UTC, datetime, timedelta
from typing import Annotated, Any, Literal
from uuid import UUID

import psycopg
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import Response
from psycopg.types.json import Jsonb

from bloom.auth import User, current_user
from bloom.exercise_catalog import Exercise
from bloom.exercise_match import OWN_PREFIX, match_exercise, own_key, search
from bloom.gym_models import (
    NAME_MAX,
    ConfirmWorkout,
    GymPayload,
    History,
    HistoryPoint,
    HitList,
    ListedExercise,
    ListedRecord,
    ListedWorkout,
    NewRecord,
    RecordList,
    StartExercise,
    StartList,
    StoredExercise,
    Summary,
    UpdateWorkout,
    WorkoutBody,
    WorkoutList,
    WorkoutSaved,
)
from bloom.gym_stats import (
    SPLIT_TEXT,
    LoggedExercise,
    Workout,
    detect_split,
    new_records,
    records,
    sets_per_muscle,
)
from bloom.meal_trace import LogStep, save_log_trace
from bloom.progression import POLICY_VERSION, PastSession, SetLog, suggest

router = APIRouter()

# The longest window GET /gym reads at once.
MAX_WINDOW = timedelta(days=7)
# How many earlier sessions of an exercise the rule looks at.
HISTORY = 5
# The split is read from this many days before the end of the summary window.
SPLIT_DAYS = 28
# A routine exercise never logged before starts with this many reps and no weight.
START_REPS = 8


def top_done(sets: Sequence[SetLog]) -> SetLog | None:
    """The heaviest ticked set, then the one with most reps; None when nothing was ticked."""
    return max(
        (s for s in sets if s.done),
        key=lambda s: (s.kg if s.kg is not None else -1.0, s.reps),
        default=None,
    )


def check_window(since: datetime, until: datetime) -> None:
    if since.tzinfo is None or until.tzinfo is None:
        raise HTTPException(422, "from and to need a time zone offset")
    if not since < until <= since + MAX_WINDOW:
        raise HTTPException(422, "to must be after from, at most 7 days later")


def resolve(
    exercise_id: str | None,
    typed: str | None,
    exercises: Mapping[str, Exercise],
    aliases: Mapping[str, str],
    key: str | None = None,
) -> tuple[str, str | None, str | None]:
    """(key, exercise_id, name): a catalog exercise, or the user's own one under its own name.

    A saved own exercise that comes back with its own key and the same name stays own, even if
    an alias for that name was added since: matching it now would mix two exercises' records.
    """
    if exercise_id is not None:
        if exercise_id not in exercises:
            raise HTTPException(422, f"unknown exercise_id {exercise_id!r}")
        return exercise_id, exercise_id, None
    name = " ".join((typed or "").split())[:NAME_MAX]
    if not name:
        raise HTTPException(422, "an exercise needs an exercise_id or a name")
    if key is not None and key.startswith(OWN_PREFIX) and own_key(name) == key:
        return key, None, name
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
        top = top_done(exercise.sets)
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
    expected_dip = body.expected_dip
    stored: list[StoredExercise] = []
    for item in body.exercises:
        key, exercise_id, name = resolve(
            item.exercise_id, item.name, exercises, state.exercise_aliases, item.key
        )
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
    # Keep the dip only when it changed a suggestion: stored on every workout, the yes/no pattern
    # would show the user's cycle.
    if not any(exercise.suggestion.rule_id == "R" for exercise in stored):
        expected_dip = None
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
    check_window(since, until)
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


async def gym_rows(
    conn: psycopg.AsyncConnection[Any],
    user_id: UUID,
    since: datetime | None = None,
    until: datetime | None = None,
) -> list[tuple[UUID, datetime, GymPayload]]:
    """The user's workouts, oldest first, optionally with since <= occurred_at < until."""
    cur = await conn.execute(
        "select id, occurred_at, payload from log_entry where user_id = %s and kind = 'gym'"
        " and (%s::timestamptz is null or occurred_at >= %s)"
        " and (%s::timestamptz is null or occurred_at < %s) order by occurred_at",
        (user_id, since, since, until, until),
    )
    return [
        (log_id, occurred_at, GymPayload.model_validate(raw))
        for log_id, occurred_at, raw in await cur.fetchall()
    ]


@router.get("/gym/exercises", response_model=HitList)
async def search_exercises(
    request: Request,
    user: Annotated[User, Depends(current_user)],
    q: Annotated[str, Query(min_length=1, max_length=60)],
) -> HitList:
    """Catalog exercises and the user's own ones whose name or alias contains q (autocomplete)."""
    state = request.app.state
    async with state.pool.connection() as conn:
        cur = await conn.execute(
            "select distinct e->>'name' from log_entry,"
            " jsonb_array_elements(payload->'exercises') e"
            " where user_id = %s and kind = 'gym' and e->>'exercise_id' is null",
            (user.id,),
        )
        own = sorted(row[0] for row in await cur.fetchall() if row[0])
    hits = search(q, list(state.exercises.values()), state.exercise_aliases, own)
    return HitList(hits=hits)


def last_time(sets: Sequence[SetLog]) -> str | None:
    top = top_done(sets)
    if top is None:
        return None
    count = sum(s.done for s in sets)
    if top.kg is None:
        return f"last time: {count} × {top.reps}"
    return f"last time: {count} × {top.reps} × {top.kg:g} kg"


@router.get("/gym/start", response_model=StartList)
async def start_workout(
    request: Request,
    user: Annotated[User, Depends(current_user)],
    routine_id: UUID | None = None,
    repeat: Literal["last"] | None = None,
) -> StartList:
    """The exercises to start with, from a routine or the last workout, each filled in with its
    newest suggestion (or, never logged, the routine's sets with 8 reps and no weight)."""
    if (routine_id is None) == (repeat is None):
        raise HTTPException(422, "give either routine_id or repeat=last")
    state = request.app.state
    exercises: Mapping[str, Exercise] = state.exercises
    planned: list[tuple[str, str | None, str | None, int | None]] = []
    async with state.pool.connection() as conn:
        rows = await gym_rows(conn, user.id)
        if routine_id is not None:
            cur = await conn.execute(
                "select exercises from routine where id = %s and user_id = %s",
                (routine_id, user.id),
            )
            row = await cur.fetchone()
            if row is None:
                raise HTTPException(404, "unknown routine")
            for item in row[0]:
                key = item["exercise_id"] or own_key(item["name"])
                planned.append((key, item["exercise_id"], item["name"], item["sets"]))
        elif rows:
            planned = [(e.key, e.exercise_id, e.name, None) for e in rows[-1][2].exercises]
    newest: dict[str, StoredExercise] = {}
    for _, _, payload in rows:
        for exercise in payload.exercises:
            newest[exercise.key] = exercise
    started: list[StartExercise] = []
    for key, exercise_id, name, count in planned:
        found = newest.get(key)
        if found is None:
            sets = [SetLog(reps=START_REPS, kg=None, done=False)] * (count or 1)
        else:
            target = found.suggestion.target
            sets = [SetLog(reps=target.reps, kg=target.kg, done=False)] * (count or target.sets)
        catalog = exercises.get(exercise_id) if exercise_id else None
        started.append(
            StartExercise(
                key=key,
                exercise_id=exercise_id,
                name=catalog.name if catalog else (name or exercise_id or key),
                sets=sets,
                last_time=last_time(found.sets) if found else None,
                rule_id=found.suggestion.rule_id if found else None,
            )
        )
    return StartList(exercises=started)


@router.get("/gym/history", response_model=History)
async def exercise_history(
    request: Request,
    user: Annotated[User, Depends(current_user)],
    exercise: Annotated[str, Query(min_length=1, max_length=100)],
    weeks: Annotated[int, Query(ge=1, le=26)] = 12,
) -> History:
    """One exercise's top set per workout over the last weeks, oldest first (for its chart)."""
    since = datetime.now(UTC) - timedelta(weeks=weeks)
    async with request.app.state.pool.connection() as conn:
        rows = await gym_rows(conn, user.id, since=since)
    points: list[HistoryPoint] = []
    for _, occurred_at, payload in rows:
        for logged in payload.exercises:
            top = top_done(logged.sets) if logged.key == exercise else None
            if top is not None:
                points.append(
                    HistoryPoint(occurred_at=occurred_at, top_kg=top.kg, top_reps=top.reps)
                )
                break
    return History(points=points)


@router.get("/gym/records", response_model=RecordList)
async def list_records(
    request: Request, user: Annotated[User, Depends(current_user)]
) -> RecordList:
    state = request.app.state
    async with state.pool.connection() as conn:
        rows = await gym_rows(conn, user.id)
    names: dict[str, str] = {}
    for _, _, payload in rows:
        for exercise in payload.exercises:
            names[exercise.key] = display_name(exercise, state.exercises)
    found = records([as_workout(at, payload, state.exercises) for _, at, payload in rows])
    listed_records = [
        ListedRecord(**record.model_dump(), display_name=names[key])
        for key, record in found.items()
    ]
    return RecordList(records=sorted(listed_records, key=lambda r: (r.display_name.lower(), r.key)))


@router.get("/gym/summary", response_model=Summary)
async def week_summary(
    request: Request,
    user: Annotated[User, Depends(current_user)],
    since: Annotated[datetime, Query(alias="from")],
    until: Annotated[datetime, Query(alias="to")],
) -> Summary:
    """Sets per muscle in the window (a week), and the split of the 4 weeks before its end."""
    check_window(since, until)
    state = request.app.state
    async with state.pool.connection() as conn:
        rows = await gym_rows(conn, user.id, since=until - timedelta(days=SPLIT_DAYS), until=until)
    workouts = [as_workout(at, payload, state.exercises) for _, at, payload in rows]
    week = sets_per_muscle([w for w in workouts if w.occurred_at >= since])
    split = detect_split(workouts)
    return Summary(
        sets_per_muscle=week.sets,
        left_out=week.left_out,
        split=split,
        split_text=SPLIT_TEXT[split],
        workouts_counted=len(workouts),
    )
