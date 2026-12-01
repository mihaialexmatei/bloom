"""The week's facts for the weekly review (UC7), computed in code from the logs, never by a model.

Each review tool returns a list of facts with stable dotted ids, so the code checks
(bloom.review_checks) can compare the model's words against them.
"""

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from datetime import date, datetime, timedelta, tzinfo
from typing import Any
from uuid import UUID

import psycopg

from bloom.coach import Phase
from bloom.goal_count import Entry, day_values, load_entries, week_count, week_tz
from bloom.goal_models import GoalStep
from bloom.review_models import Fact

HARD = {"hard", "too_much"}
# How far back a run of hard ratings may reach into earlier weeks.
HISTORY_DAYS = 28
FOOD_GROUPS = ("vegetables", "fruit", "legumes", "nuts_seeds", "fish")
OWN_PREFIX = "own:"


@dataclass(frozen=True)
class GoalRow:
    id: UUID
    title: str
    step: GoalStep


@dataclass(frozen=True)
class WeekRows:
    entries: list[Entry]
    gym_history: list[Entry]
    goals: list[GoalRow]
    swaps: dict[UUID, set[date]]
    tz: tzinfo


def _exercise_name(exercise: Mapping[str, Any], names: Mapping[str, str]) -> str:
    exercise_id = exercise.get("exercise_id")
    if exercise_id:
        return names.get(exercise_id, exercise_id)
    return exercise.get("name") or exercise.get("key") or "an exercise"


def _hard_runs(gym_history: Sequence[Entry]) -> dict[str, int]:
    """Per exercise, how many of its latest rated sessions were hard or too much in a row."""
    runs: dict[str, int] = {}
    for entry in sorted(gym_history, key=lambda e: e.occurred_at):
        for exercise in entry.payload.get("exercises", []):
            rating = exercise.get("rating")
            if rating is None:
                continue  # an unrated session neither counts nor breaks the run
            key = exercise.get("key")
            runs[key] = runs.get(key, 0) + 1 if rating in HARD else 0
    return runs


def week_sessions(
    entries: Sequence[Entry], gym_history: Sequence[Entry], names: Mapping[str, str]
) -> list[Fact]:
    """Gym workouts, pain, runs of hard ratings, and sport sessions and minutes of the week.

    `gym_history` holds the gym entries of the last weeks up to the end of this one, so a run of
    hard ratings can start before Monday. `names` maps catalog exercise ids to their names.
    """
    workouts = [e for e in entries if e.kind == "gym"]
    sessions = [e for e in entries if e.kind == "sport"]
    exercises = [x for w in workouts for x in w.payload.get("exercises", [])]
    minutes = sum(
        a.get("duration_min") or 0 for s in sessions for a in s.payload.get("activities", [])
    )
    facts = [
        Fact(id="gym.workouts", value=len(workouts), label="gym workouts"),
        Fact(
            id="gym.pain",
            value=1 if any(x.get("pain") for x in exercises) else 0,
            label="pain logged during a gym exercise (1 yes, 0 no)",
        ),
        Fact(id="sport.sessions", value=len(sessions), label="sport sessions"),
        Fact(id="sport.minutes", value=minutes, label="sport minutes"),
    ]
    runs = _hard_runs(gym_history)
    seen: set[str] = set()
    for exercise in exercises:
        key = exercise.get("key")
        if key in seen or runs.get(key, 0) < 2:
            continue
        seen.add(key)
        name = _exercise_name(exercise, names)
        facts.append(
            Fact(
                id=f"gym.hard_in_a_row.{key}",
                value=runs[key],
                label=f"{name}: latest sessions rated hard or too much in a row",
            )
        )
    return facts


def intake_summary(
    entries: Sequence[Entry], food_groups: Mapping[str, str], tz: tzinfo
) -> list[Fact]:
    """Days with a meal logged, protein per logged day, and days with each food group."""
    meals = [e for e in entries if e.kind == "meal"]
    days: set[date] = set()
    protein = 0.0
    group_days: dict[str, set[date]] = {group: set() for group in FOOD_GROUPS}
    for meal in meals:
        day = meal.occurred_at.astimezone(tz).date()
        days.add(day)
        for item in meal.payload.get("items", []):
            protein += item.get("protein_g") or 0
            group = food_groups.get(item.get("catalog_id") or "")
            if group in group_days:
                group_days[group].add(day)
    facts = [
        Fact(id="meals.days_logged", value=len(days), label="days with a meal logged"),
        Fact(
            id="meals.protein_g_per_day",
            value=round(protein / len(days), 1) if days else 0,
            label="grams of protein per day with a meal logged",
        ),
    ]
    facts += [
        Fact(
            id=f"meals.group_days.{group}",
            value=len(group_days[group]),
            label=f"days with {group.replace('_', ' ')} in a logged meal",
        )
        for group in FOOD_GROUPS
    ]
    return facts


def goal_progress(
    goals: Sequence[GoalRow],
    entries: Sequence[Entry],
    swaps: Mapping[UUID, set[date]],
    food_groups: Mapping[str, str],
    tz: tzinfo,
) -> list[Fact]:
    """Days each goal's current step was met this week, counted the same way as GET /goals."""
    facts: list[Fact] = []
    met = 0
    for goal in goals:
        values = day_values(entries, goal.step.measure, tz, food_groups)
        done = week_count(values, goal.step, swaps.get(goal.id, set()))
        met += done >= goal.step.times_per_week
        facts += [
            Fact(
                id=f"goal.{goal.id}.done",
                value=done,
                label=f"days this week that met the step of the goal '{goal.title}'",
            ),
            Fact(
                id=f"goal.{goal.id}.needed",
                value=goal.step.times_per_week,
                label=f"days a week the current step of the goal '{goal.title}' asks for",
            ),
            Fact(
                id=f"goal.{goal.id}.amount",
                value=goal.step.amount,
                label=f"amount a day the current step of the goal '{goal.title}' asks for",
            ),
        ]
    if goals:
        facts += [
            Fact(id="goals.active", value=len(goals), label="active goals"),
            Fact(id="goals.met", value=met, label="goals whose step was met this week"),
        ]
    return facts


def cycle_facts(phase: Phase | None) -> list[Fact]:
    if phase is None:
        return []
    return [Fact(id="cycle.phase", value=phase, label="cycle phase, estimated on the phone")]


def trace_facts(facts: Sequence[Fact]) -> dict[str, float | str]:
    """Fact ids and values for the trace, with the user's own exercise names taken out (D20)."""
    return {trace_id_of(fact.id): fact.value for fact in facts}


def trace_id_of(fact_id: str) -> str:
    """A fact id as the trace may hold it: an own exercise's name becomes "own"."""
    head, _, key = fact_id.partition(f".{OWN_PREFIX}")
    return f"{head}.own" if key else fact_id


async def load_week(conn: psycopg.AsyncConnection, user_id: UUID, week_start: datetime) -> WeekRows:
    """The week's logs, the gym logs of the weeks before, and that week's goals with swap days.

    A goal is judged on the step it had that week: once the week's check-in moved it, the
    step before the move. A goal reached since that week still belongs to it.
    """
    end = week_start + timedelta(days=7)
    entries = await load_entries(conn, user_id, week_start, end)
    earlier = await load_entries(conn, user_id, week_start - timedelta(days=HISTORY_DAYS), end)
    cursor = await conn.execute(
        "select g.id, g.title, g.steps, coalesce(w.step_before, g.current_step) from goal g"
        " left join goal_week w on w.goal_id = g.id and w.week_start = %s"
        " where g.user_id = %s and g.created_at < %s"
        " and (g.status = 'active' or (g.status = 'reached' and g.updated_at >= %s))"
        " order by g.created_at",
        (week_start.date(), user_id, end, week_start),
    )
    goals = [
        GoalRow(
            id=goal_id, title=title, step=GoalStep.model_validate(steps[min(index, len(steps) - 1)])
        )
        for goal_id, title, steps, index in await cursor.fetchall()
    ]
    swaps: dict[UUID, set[date]] = {}
    if goals:
        cursor = await conn.execute(
            "select goal_id, day from goal_swap where goal_id = any(%s) and day >= %s and day < %s",
            ([g.id for g in goals], week_start.date(), week_start.date() + timedelta(days=7)),
        )
        for goal_id, day in await cursor.fetchall():
            swaps.setdefault(goal_id, set()).add(day)
    return WeekRows(
        entries=entries,
        gym_history=[e for e in earlier if e.kind == "gym"],
        goals=goals,
        swaps=swaps,
        tz=week_tz(week_start),
    )
