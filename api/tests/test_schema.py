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
