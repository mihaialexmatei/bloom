from datetime import UTC, date, datetime, timedelta, timezone
from typing import Any

import psycopg
from psycopg.types.json import Jsonb

from bloom.goal_count import Entry, current_level, day_values, load_entries, week_count, week_tz
from bloom.goal_models import GoalStep, Measure

BRUSSELS = timezone(timedelta(hours=1))
WALK = Measure(name="sport_minutes", sport_id="walking")
PULLUP_SETS = Measure(name="gym_sets", exercise_key="pullups", min_reps=3)
PULLUP_REPS = Measure(name="gym_reps", exercise_key="pullups")
PULLUP_KG = Measure(name="gym_kg", exercise_key="pullups", min_reps=1)
VEG = Measure(name="food_group", food_group="vegetables")
GROUPS = {"broccoli": "vegetables", "carrot": "vegetables", "rice": "grains_potatoes"}


def at(text: str) -> datetime:
    return datetime.fromisoformat(text)


def walk(when: str, minutes: int, sport: str = "walking") -> Entry:
    activity = {"sport_id": sport, "duration_min": minutes, "distance_km": None}
    return Entry("sport", at(when), {"activities": [activity]})


def gym(when: str, sets: list[dict[str, Any]]) -> Entry:
    return Entry("gym", at(when), {"exercises": [{"key": "pullups", "sets": sets}]})


def meal(when: str, *ids: str | None) -> Entry:
    return Entry("meal", at(when), {"items": [{"catalog_id": i} for i in ids]})


def step(measure: Measure, amount: float, times: int = 3) -> GoalStep:
    return GoalStep(label="s", measure=measure, amount=amount, times_per_week=times)


def test_minutes_add_up_per_day() -> None:
    entries = [walk("2026-11-24T08:00:00+01:00", 10), walk("2026-11-24T18:00:00+01:00", 10)]
    assert day_values(entries, WALK, BRUSSELS, GROUPS) == {date(2026, 11, 24): 20}


def test_other_sports_do_not_count_unless_any() -> None:
    entries = [walk("2026-11-24T08:00:00+01:00", 30, sport="cycling")]
    assert day_values(entries, WALK, BRUSSELS, GROUPS) == {}
    anything = Measure(name="sport_minutes", sport_id="any")
    assert day_values(entries, anything, BRUSSELS, GROUPS) == {date(2026, 11, 24): 30}


def test_late_sunday_walk_stays_in_its_week() -> None:
    values = day_values([walk("2026-11-29T22:30:00+00:00", 20)], WALK, BRUSSELS, GROUPS)
    assert list(values) == [date(2026, 11, 29)]


def test_same_day_twice_counts_once() -> None:
    entries = [
        walk("2026-11-24T08:00:00+01:00", 15),
        walk("2026-11-24T18:00:00+01:00", 15),
        walk("2026-11-25T08:00:00+01:00", 15),
        walk("2026-11-25T18:00:00+01:00", 15),
    ]
    assert week_count(day_values(entries, WALK, BRUSSELS, GROUPS), step(WALK, 15), set()) == 2


def test_gym_counts_done_sets_only() -> None:
    entries = [
        gym(
            "2026-11-24T18:00:00+01:00",
            [
                {"reps": 5, "kg": None, "done": True},
                {"reps": 4, "kg": None, "done": True},
                {"reps": 8, "kg": None, "done": False},
                {"reps": 2, "kg": 10, "done": True},
            ],
        )
    ]
    day = date(2026, 11, 24)
    assert day_values(entries, PULLUP_SETS, BRUSSELS, GROUPS) == {day: 2}
    assert day_values(entries, PULLUP_REPS, BRUSSELS, GROUPS) == {day: 5}
    assert day_values(entries, PULLUP_KG, BRUSSELS, GROUPS) == {day: 10}


def test_food_group_counts_meals() -> None:
    entries = [
        meal("2026-11-24T12:00:00+01:00", "broccoli", "carrot", "rice"),
        meal("2026-11-24T19:00:00+01:00", None, "rice"),
        meal("2026-11-24T20:00:00+01:00", "carrot"),
    ]
    assert day_values(entries, VEG, BRUSSELS, GROUPS) == {date(2026, 11, 24): 2}


def test_swap_day_counts_the_smaller_amount() -> None:
    values = {date(2026, 11, 24): 15.0, date(2026, 11, 25): 15.0}
    assert week_count(values, step(WALK, 30), {date(2026, 11, 24)}) == 1


def test_current_level_is_best_day() -> None:
    assert current_level({date(2026, 11, 24): 15.0, date(2026, 11, 25): 25.0}) == 25
    assert current_level({}) is None


def test_week_tz_reads_the_client_offset() -> None:
    assert week_tz(at("2026-11-23T00:00:00+01:00")).utcoffset(None) == timedelta(hours=1)


def test_load_entries_reads_only_own_window(db: psycopg.Connection) -> None:
    users = [
        db.execute("insert into app_user (entra_subject) values (%s) returning id", (s,)).fetchone()
        for s in ("goal-a", "goal-b")
    ]
    assert users[0] and users[1]
    mine, other = users[0][0], users[1][0]
    payload = Jsonb({"activities": []})
    for user, when in (
        (mine, "2026-11-24T10:00Z"),
        (mine, "2026-11-10T10:00Z"),
        (other, "2026-11-24T10:00Z"),
    ):
        db.execute(
            "insert into log_entry (user_id, kind, occurred_at, payload)"
            " values (%s, 'sport', %s, %s)",
            (user, when, payload),
        )
    db.commit()
    try:
        since = datetime(2026, 11, 23, tzinfo=UTC)
        entries = load_entries_sync(db.info.dsn, mine, since, since + timedelta(days=7))
        assert [e.occurred_at.date() for e in entries] == [date(2026, 11, 24)]
    finally:
        db.execute("delete from app_user where id = any(%s)", ([mine, other],))
        db.commit()


def load_entries_sync(dsn: str, user_id: Any, since: datetime, until: datetime) -> list[Entry]:
    import asyncio

    async def run() -> list[Entry]:
        async with await psycopg.AsyncConnection.connect(dsn) as conn:
            return await load_entries(conn, user_id, since, until)

    return asyncio.run(run(), loop_factory=asyncio.SelectorEventLoop)
