import asyncio
from collections.abc import Sequence
from datetime import UTC, date, datetime, timedelta, timezone
from typing import Any
from uuid import UUID, uuid4

import psycopg
from psycopg.types.json import Jsonb

from bloom.goal_count import Entry
from bloom.goal_models import GoalStep, Measure
from bloom.review_facts import (
    GoalRow,
    cycle_facts,
    goal_progress,
    intake_summary,
    load_week,
    trace_facts,
    week_sessions,
)
from bloom.review_models import Fact

BRUSSELS = timezone(timedelta(hours=1))
MONDAY = datetime(2026, 11, 23, tzinfo=BRUSSELS)
GROUPS = {"lentils": "legumes", "apple": "fruit", "rice": "grains_potatoes", "leek": "vegetables"}
NAMES = {"barbell_squat": "Barbell Squat"}


def at(day: int, hour: int = 18, minute: int = 0) -> datetime:
    return MONDAY + timedelta(days=day, hours=hour, minutes=minute)


def gym(
    key: str, rating: str | None, day: int, pain: bool = False, name: str | None = None
) -> Entry:
    exercise = {
        "key": key,
        "exercise_id": None if key.startswith("own:") else key,
        "name": name,
        "sets": [{"reps": 6, "kg": 60, "done": True}],
        "rating": rating,
        "pain": pain,
    }
    return Entry("gym", at(day), {"exercises": [exercise]})


def sport(day: int, minutes: int) -> Entry:
    activity = {"sport_id": "running", "duration_min": minutes, "distance_km": None}
    return Entry("sport", at(day), {"activities": [activity]})


def meal(when: datetime, *foods: str, protein: float = 10) -> Entry:
    items = [{"catalog_id": f, "protein_g": protein} for f in foods]
    return Entry("meal", when, {"items": items})


def fact(facts: Sequence[Fact], fact_id: str) -> Fact:
    return next(f for f in facts if f.id == fact_id)


def has(facts: Sequence[Fact], fact_id: str) -> bool:
    return any(f.id == fact_id for f in facts)


def test_two_hard_ratings_in_a_row() -> None:
    week = [gym("barbell_squat", "hard", 1), gym("barbell_squat", "too_much", 4)]
    facts = week_sessions(week, week, NAMES)
    found = fact(facts, "gym.hard_in_a_row.barbell_squat")
    assert found.value == 2
    assert "Barbell Squat" in found.label


def test_easy_rating_breaks_the_run() -> None:
    week = [
        gym("barbell_squat", "hard", 1),
        gym("barbell_squat", "easy", 3),
        gym("barbell_squat", "hard", 5),
    ]
    assert not has(week_sessions(week, week, NAMES), "gym.hard_in_a_row.barbell_squat")


def test_hard_run_reaches_back_before_the_week() -> None:
    before = gym("barbell_squat", "hard", -3)
    week = [gym("barbell_squat", "hard", 2)]
    facts = week_sessions(week, [before, *week], NAMES)
    assert fact(facts, "gym.hard_in_a_row.barbell_squat").value == 2


def test_unrated_session_neither_counts_nor_breaks() -> None:
    week = [
        gym("barbell_squat", "hard", 1),
        gym("barbell_squat", None, 2),
        gym("barbell_squat", "hard", 4),
    ]
    assert fact(week_sessions(week, week, NAMES), "gym.hard_in_a_row.barbell_squat").value == 2


def test_pain_and_counts() -> None:
    week = [gym("barbell_squat", "good", 1, pain=True), sport(2, 30), sport(4, 45)]
    facts = week_sessions(week, week, NAMES)
    assert fact(facts, "gym.workouts").value == 1
    assert fact(facts, "gym.pain").value == 1
    assert fact(facts, "sport.sessions").value == 2
    assert fact(facts, "sport.minutes").value == 75


def test_empty_week_has_zero_facts_not_missing_ones() -> None:
    facts = week_sessions([], [], NAMES)
    assert fact(facts, "gym.workouts").value == 0
    assert fact(facts, "sport.minutes").value == 0
    assert fact(intake_summary([], GROUPS, BRUSSELS), "meals.days_logged").value == 0


def test_sunday_late_meal_counts_on_sunday() -> None:
    late = meal(at(6, 23, 30), "lentils")  # Sunday 23:30 in Brussels, 22:30 UTC
    other = meal(at(6, 12), "apple")
    facts = intake_summary([late, other], GROUPS, BRUSSELS)
    assert fact(facts, "meals.days_logged").value == 1
    assert fact(facts, "meals.group_days.legumes").value == 1


def test_protein_per_logged_day() -> None:
    entries = [
        meal(at(0, 8), "rice", protein=20),
        meal(at(0, 19), "lentils", protein=15.5),
        meal(at(2, 12), "leek", protein=10),
    ]
    facts = intake_summary(entries, GROUPS, BRUSSELS)
    assert fact(facts, "meals.days_logged").value == 2
    assert fact(facts, "meals.protein_g_per_day").value == 22.8  # 45.5 / 2, one decimal
    assert fact(facts, "meals.group_days.vegetables").value == 1
    assert fact(facts, "meals.group_days.fish").value == 0


def test_goal_done_and_needed() -> None:
    walk = Measure(name="sport_minutes", sport_id="any")
    step = GoalStep(label="20 min, 3 days a week", measure=walk, amount=20, times_per_week=3)
    goal = GoalRow(id=uuid4(), title="Walk more", step=step)
    entries = [sport(0, 25), sport(2, 10), sport(3, 30)]
    facts = goal_progress([goal], entries, {goal.id: {date(2026, 11, 25)}}, GROUPS, BRUSSELS)
    # Monday counts, Wednesday's 10 min counts as a swap day (half the step), Thursday counts.
    assert fact(facts, f"goal.{goal.id}.done").value == 3
    assert fact(facts, f"goal.{goal.id}.needed").value == 3
    assert fact(facts, f"goal.{goal.id}.amount").value == 20


def test_cycle_facts_only_with_a_phase() -> None:
    assert cycle_facts(None) == []
    assert cycle_facts("luteal")[0].value == "luteal"


def test_trace_facts_hide_own_exercise_names() -> None:
    week = [gym("own:my secret lift", "hard", 1, name="my secret lift")] * 2
    view = trace_facts(week_sessions(week, week, NAMES))
    assert "gym.hard_in_a_row.own" in view
    assert "secret" not in str(view)


def test_load_week_reads_own_window_and_goals(database_url: str) -> None:
    with psycopg.connect(database_url, autocommit=True) as conn:
        users: list[UUID] = []
        for _ in range(2):
            row = conn.execute(
                "insert into app_user (entra_subject) values (%s) returning id", (str(uuid4()),)
            ).fetchone()
            assert row
            users.append(row[0])
        mine, other = users
        payload = Jsonb({"activities": [{"sport_id": "running", "duration_min": 20}]})
        for user, when in (
            (mine, at(6, 23, 30)),  # Sunday late: in the week
            (mine, at(7, 0, 30)),  # next Monday: not
            (mine, at(-20)),  # old: only in the gym history window, and it isn't gym
            (other, at(1)),
        ):
            conn.execute(
                "insert into log_entry (user_id, kind, occurred_at, payload)"
                " values (%s, 'sport', %s, %s)",
                (user, when, payload),
            )
        conn.execute(
            "insert into log_entry (user_id, kind, occurred_at, payload)"
            " values (%s, 'gym', %s, %s)",
            (mine, at(-10), Jsonb({"exercises": []})),
        )
        step = GoalStep(
            label="20 min",
            measure=Measure(name="sport_minutes", sport_id="any"),
            amount=20,
            times_per_week=3,
        )
        spec: dict[str, Any] = {
            "kind": "habit",
            "title": "Walk",
            "measure": step.measure.model_dump(),
            "target_amount": 30,
            "target_times_per_week": 3,
        }
        goal = conn.execute(
            "insert into goal (user_id, kind, title, spec, steps, created_at) values"
            " (%s, 'habit', 'Walk', %s, %s, '2026-11-01') returning id",
            (mine, Jsonb(spec), Jsonb([step.model_dump(mode="json")])),
        ).fetchone()
        assert goal
        conn.execute("insert into goal_swap (goal_id, day) values (%s, '2026-11-24')", (goal[0],))
        try:

            async def run() -> Any:
                async with await psycopg.AsyncConnection.connect(database_url) as aconn:
                    return await load_week(aconn, mine, MONDAY)

            rows = asyncio.run(run())
            assert [e.occurred_at.astimezone(UTC) for e in rows.entries] == [
                at(6, 23, 30).astimezone(UTC)
            ]
            assert [e.kind for e in rows.gym_history] == ["gym"]
            assert [g.title for g in rows.goals] == ["Walk"]
            assert rows.swaps == {goal[0]: {date(2026, 11, 24)}}
            assert rows.tz.utcoffset(None) == timedelta(hours=1)
        finally:
            conn.execute("delete from app_user where id = any(%s)", (users,))


def test_goal_totals() -> None:
    walk = Measure(name="sport_minutes", sport_id="any")
    met = GoalRow(
        id=uuid4(),
        title="Walk",
        step=GoalStep(label="a", measure=walk, amount=20, times_per_week=1),
    )
    not_met = GoalRow(
        id=uuid4(), title="Run", step=GoalStep(label="b", measure=walk, amount=60, times_per_week=2)
    )
    facts = goal_progress([met, not_met], [sport(0, 25)], {}, GROUPS, BRUSSELS)
    assert fact(facts, "goals.active").value == 2
    assert fact(facts, "goals.met").value == 1
    assert not has(goal_progress([], [], {}, GROUPS, BRUSSELS), "goals.active")


def test_load_week_uses_the_step_of_that_week(database_url: str) -> None:
    def step(amount: float) -> dict[str, Any]:
        walk = Measure(name="sport_minutes", sport_id="any")
        return GoalStep(
            label=f"{amount:g} min", measure=walk, amount=amount, times_per_week=3
        ).model_dump(mode="json")

    spec: dict[str, Any] = {
        "kind": "habit",
        "title": "Walk",
        "measure": {"name": "sport_minutes", "sport_id": "any"},
        "target_amount": 30,
        "target_times_per_week": 3,
    }
    with psycopg.connect(database_url, autocommit=True) as conn:
        row = conn.execute(
            "insert into app_user (entra_subject) values (%s) returning id", (str(uuid4()),)
        ).fetchone()
        assert row
        user = row[0]
        try:
            ids = []
            for title, status in (("Moved on", "reached"), ("Put away", "archived")):
                goal = conn.execute(
                    "insert into goal (user_id, kind, title, spec, steps, current_step, status,"
                    " created_at) values (%s, 'habit', %s, %s, %s, 1, %s, '2026-11-01')"
                    " returning id",
                    (user, title, Jsonb(spec), Jsonb([step(20), step(30)]), status),
                ).fetchone()
                assert goal
                ids.append(goal[0])
            # Sunday's check-in judged that week on step 0, then moved the goal to step 1.
            conn.execute(
                "insert into goal_week (goal_id, week_start, feeling, count, rule, step_before,"
                " step_after) values (%s, %s, 'easy', 3, 'G-UP', 0, 1)",
                (ids[0], MONDAY.date()),
            )

            async def run() -> Any:
                async with await psycopg.AsyncConnection.connect(database_url) as aconn:
                    return await load_week(aconn, user, MONDAY)

            rows = asyncio.run(run())
            assert [(g.title, g.step.amount) for g in rows.goals] == [("Moved on", 20)]
        finally:
            conn.execute("delete from app_user where id = %s", (user,))
