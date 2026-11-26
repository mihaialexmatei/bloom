from uuid import UUID

import psycopg
import pytest


def make_trace(db: psycopg.Connection, kind: str = "answer") -> tuple[UUID, UUID]:
    user = db.execute(
        "insert into app_user (entra_subject) values ('sub-1') returning id"
    ).fetchone()
    release = db.execute(
        "insert into release (git_commit) values ('abc123') returning id"
    ).fetchone()
    assert user and release
    trace = db.execute(
        "insert into trace (user_id, release_id, kind, policy_version)"
        " values (%s, %s, %s, 'v1') returning id",
        (user[0], release[0], kind),
    ).fetchone()
    assert trace
    return user[0], trace[0]


def test_deleting_a_user_deletes_their_traces(db: psycopg.Connection) -> None:
    user_id, trace_id = make_trace(db)
    db.execute(
        "insert into trace_step (trace_id, seq, step, output) values (%s, 0, 'plan', '{}')",
        (trace_id,),
    )
    db.execute("delete from app_user where id = %s", (user_id,))
    assert db.execute("select count(*) from trace where id = %s", (trace_id,)).fetchone() == (0,)
    steps = db.execute("select count(*) from trace_step where trace_id = %s", (trace_id,))
    assert steps.fetchone() == (0,)


def test_unknown_trace_kind_is_rejected(db: psycopg.Connection) -> None:
    with pytest.raises(psycopg.errors.CheckViolation):
        make_trace(db, kind="essay")


def test_same_build_is_one_release(db: psycopg.Connection) -> None:
    db.execute("insert into release (git_commit) values ('abc123')")
    with pytest.raises(psycopg.errors.UniqueViolation):
        db.execute("insert into release (git_commit) values ('abc123')")


def make_log(db: psycopg.Connection, user_id: UUID, kind: str = "meal") -> UUID:
    row = db.execute(
        "insert into log_entry (user_id, kind, occurred_at, payload)"
        " values (%s, %s, now(), '{}') returning id",
        (user_id, kind),
    ).fetchone()
    assert row
    log_id: UUID = row[0]
    return log_id


def test_log_trace_kind_is_allowed(db: psycopg.Connection) -> None:
    make_trace(db, kind="log")


def test_deleting_a_user_deletes_their_logs(db: psycopg.Connection) -> None:
    user_id, _ = make_trace(db)
    make_log(db, user_id)
    db.execute("delete from app_user where id = %s", (user_id,))
    assert db.execute(
        "select count(*) from log_entry where user_id = %s", (user_id,)
    ).fetchone() == (0,)


def test_unknown_log_kind_is_rejected(db: psycopg.Connection) -> None:
    user_id, _ = make_trace(db)
    with pytest.raises(psycopg.errors.CheckViolation):
        make_log(db, user_id, kind="mood")


def test_deleting_a_trace_keeps_the_log(db: psycopg.Connection) -> None:
    user_id, trace_id = make_trace(db)
    log_id = make_log(db, user_id)
    db.execute("update log_entry set trace_id = %s where id = %s", (trace_id, log_id))
    db.execute("delete from trace where id = %s", (trace_id,))
    assert db.execute("select trace_id from log_entry where id = %s", (log_id,)).fetchone() == (
        None,
    )


def test_rule_trace_kind_is_allowed(db: psycopg.Connection) -> None:
    make_trace(db, kind="rule")


def make_routine(db: psycopg.Connection, user_id: UUID, name: str) -> None:
    db.execute(
        "insert into routine (user_id, name, exercises) values (%s, %s, '[]')", (user_id, name)
    )


def test_routine_names_are_unique_per_user_in_any_case(db: psycopg.Connection) -> None:
    user_id, _ = make_trace(db)
    make_routine(db, user_id, "Push day")
    with pytest.raises(psycopg.errors.UniqueViolation):
        make_routine(db, user_id, "push DAY")


def test_deleting_a_user_deletes_their_routines(db: psycopg.Connection) -> None:
    user_id, _ = make_trace(db)
    make_routine(db, user_id, "Legs")
    db.execute("delete from app_user where id = %s", (user_id,))
    count = db.execute("select count(*) from routine where user_id = %s", (user_id,))
    assert count.fetchone() == (0,)


def test_goal_tables_take_a_goal_trace(db: psycopg.Connection) -> None:
    user_id, trace_id = make_trace(db, kind="goal")
    goal = db.execute(
        "insert into goal (user_id, kind, title, spec, steps, trace_id)"
        " values (%s, 'habit', 'Walk', '{}', '[]', %s) returning id",
        (user_id, trace_id),
    ).fetchone()
    assert goal
    db.execute(
        "insert into goal_week (goal_id, week_start, feeling, count, rule, step_before, step_after)"
        " values (%s, '2026-11-23', 'easy', 3, 'G-UP', 0, 1)",
        (goal[0],),
    )
    db.execute("insert into goal_swap (goal_id, day) values (%s, '2026-11-26')", (goal[0],))
    with pytest.raises(psycopg.errors.UniqueViolation):
        db.execute("insert into goal_swap (goal_id, day) values (%s, '2026-11-26')", (goal[0],))
