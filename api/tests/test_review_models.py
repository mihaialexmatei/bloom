import asyncio
from collections.abc import Iterator
from uuid import UUID, uuid4

import psycopg
import pytest
from psycopg.types.json import Jsonb
from pydantic import ValidationError

from bloom.meal_trace import LogStep, save_log_trace
from bloom.review_models import REVIEW_POLICY_VERSION, Idea, ReviewDraft
from bloom.settings import Settings


@pytest.fixture
def user_id(database_url: str) -> Iterator[UUID]:
    with psycopg.connect(database_url, autocommit=True) as conn:
        row = conn.execute(
            "insert into app_user (entra_subject) values (%s) returning id", (str(uuid4()),)
        ).fetchone()
        assert row
        yield row[0]
        conn.execute("delete from weekly_review where user_id = %s", (row[0],))
        conn.execute("delete from app_user where id = %s", (row[0],))


def review_trace(database_url: str, user_id: UUID) -> UUID:
    async def run() -> UUID:
        async with await psycopg.AsyncConnection.connect(database_url) as conn:
            step = LogStep(name="tool", summary="Read the week's workouts.", detail={})
            return await save_log_trace(
                conn, user_id, Settings(), [step], REVIEW_POLICY_VERSION, kind="review"
            )

    return asyncio.run(run())


def test_idea_text_capped() -> None:
    with pytest.raises(ValidationError):
        Idea(kind="keep", area="gym", text="x" * 161, source_label="gym.workouts")


def test_draft_at_most_three_ideas() -> None:
    idea = Idea(kind="keep", area="gym", text="Keep it", source_label="gym.workouts")
    with pytest.raises(ValidationError):
        ReviewDraft(summary="ok", ideas=[idea] * 4)


def test_review_trace_kind_allowed(database_url: str, user_id: UUID) -> None:
    trace_id = review_trace(database_url, user_id)
    with psycopg.connect(database_url) as conn:
        row = conn.execute(
            "select kind, policy_version from trace where id = %s", (trace_id,)
        ).fetchone()
    assert row == ("review", "weekly-review-v1")


def test_one_review_per_week(database_url: str, user_id: UUID) -> None:
    trace_id = review_trace(database_url, user_id)
    insert = (
        "insert into weekly_review (user_id, week_start, facts, summary, ideas, sources, trace_id)"
        " values (%s, '2026-11-23', %s, 'A calm week.', %s, %s, %s)"
    )
    params = (user_id, Jsonb([]), Jsonb([]), Jsonb([]), trace_id)
    with psycopg.connect(database_url, autocommit=True) as conn:
        conn.execute(insert, params)
        with pytest.raises(psycopg.errors.UniqueViolation):
            conn.execute(insert, params)
