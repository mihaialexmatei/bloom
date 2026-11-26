"""Count goal progress from logs, per local day, without a model.

A day counts once however many logs it has. Days follow the student's local calendar, read from
the offset of the week start the web app sends.
"""

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone, tzinfo
from typing import Any
from uuid import UUID

import psycopg

from bloom.goal_models import GoalStep, Measure
from bloom.goal_rules import EPSILON, swap_amount

KINDS = ("sport", "gym", "meal")


@dataclass(frozen=True)
class Entry:
    kind: str
    occurred_at: datetime
    payload: dict[str, Any]


def entry_value(entry: Entry, measure: Measure, food_groups: Mapping[str, str]) -> float:
    """What one log adds for this measure; how values of one day combine depends on the measure."""
    payload = entry.payload
    match measure.name:
        case "sport_minutes" | "sport_distance" if entry.kind == "sport":
            activities = [
                a
                for a in payload.get("activities", [])
                if measure.sport_id == "any" or a.get("sport_id") == measure.sport_id
            ]
            if measure.name == "sport_minutes":
                return float(sum(a.get("duration_min") or 0 for a in activities))
            return float(max((a.get("distance_km") or 0 for a in activities), default=0))
        case "gym_sets" | "gym_reps" | "gym_kg" if entry.kind == "gym":
            sets = [
                s
                for e in payload.get("exercises", [])
                if e.get("key") == measure.exercise_key
                for s in e.get("sets", [])
                if s.get("done", True)
            ]
            min_reps = measure.min_reps or 1
            if measure.name == "gym_sets":
                return float(sum(1 for s in sets if s["reps"] >= min_reps))
            if measure.name == "gym_reps":
                return float(max((s["reps"] for s in sets), default=0))
            weights = [s["kg"] for s in sets if s.get("kg") is not None and s["reps"] >= min_reps]
            return float(max(weights, default=0))
        case "food_group" if entry.kind == "meal":
            groups = {food_groups.get(item.get("catalog_id") or "") for item in payload["items"]}
            return 1.0 if measure.food_group in groups else 0.0
    return 0.0


def day_values(
    entries: Sequence[Entry], measure: Measure, tz: tzinfo, food_groups: Mapping[str, str]
) -> dict[date, float]:
    """Per local day: summed minutes, sets and meals; the longest distance, most reps, top kg."""
    adds = measure.name in ("sport_minutes", "gym_sets", "food_group")
    values: dict[date, float] = {}
    for entry in entries:
        value = entry_value(entry, measure, food_groups)
        if value <= 0:
            continue
        day = entry.occurred_at.astimezone(tz).date()
        values[day] = values.get(day, 0.0) + value if adds else max(values.get(day, 0.0), value)
    return values


def week_count(values: Mapping[date, float], step: GoalStep, swap_days: set[date]) -> int:
    """Days that met the step, or the smaller swap amount on a low-energy day."""
    smaller = swap_amount(step)
    return sum(
        1
        for day, value in values.items()
        if value >= (smaller if day in swap_days else step.amount) - EPSILON
    )


def current_level(values: Mapping[date, float]) -> float | None:
    """The best single day, used so a first step never asks less than the student already does."""
    return max(values.values(), default=None)


def week_tz(week_start: datetime) -> tzinfo:
    offset = week_start.utcoffset()
    return timezone(offset if offset is not None else timedelta(0))


async def load_entries(
    conn: psycopg.AsyncConnection, user_id: UUID, since: datetime, until: datetime
) -> list[Entry]:
    cursor = await conn.execute(
        "select kind, occurred_at, payload from log_entry where user_id = %s and kind = any(%s)"
        " and occurred_at >= %s and occurred_at < %s order by occurred_at",
        (user_id, list(KINDS), since, until),
    )
    return [
        Entry(kind, occurred_at, payload) for kind, occurred_at, payload in await cursor.fetchall()
    ]
