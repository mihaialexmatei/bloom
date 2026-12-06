from collections.abc import Sequence
from datetime import UTC, date, datetime, timedelta
from typing import Any
from urllib.parse import quote
from uuid import uuid4

import psycopg
from conftest import AUDIENCE, ISSUER, claims, sign
from fastapi.testclient import TestClient

from bloom.main import create_app
from bloom.settings import Settings

WALK_GOAL = "I want to walk 30 minutes a day"


def client(database_url: str, jwks_url: str, **overrides: Any) -> TestClient:
    settings = Settings(
        database_url=database_url,
        auth_issuer=ISSUER,
        auth_audience=AUDIENCE,
        auth_jwks_url=jwks_url,
        **overrides,
    )
    return TestClient(create_app(settings))


def auth() -> dict[str, str]:
    return {"Authorization": f"Bearer {sign(claims(sub=str(uuid4())))}"}


def rows(database_url: str, sql: str, params: Sequence[Any] = ()) -> list[tuple[Any, ...]]:
    with psycopg.connect(database_url, autocommit=True) as conn:
        return conn.execute(sql, params).fetchall()


def monday(weeks_back: int = 0) -> datetime:
    today = datetime.now(UTC).date()
    start = today - timedelta(days=today.weekday(), weeks=weeks_back)
    return datetime(start.year, start.month, start.day, tzinfo=UTC)


def week(start: datetime) -> str:
    return quote(start.isoformat())


def walk(c: TestClient, headers: dict[str, str], when: datetime, minutes: int) -> None:
    activity = {
        "sport_id": "walking",
        "duration_min": minutes,
        "duration_source": "said",
        "intensity": "moderate",
        "intensity_source": "said",
    }
    body = {"activities": [activity], "occurred_at": when.isoformat()}
    assert c.post("/sport", json=body, headers=headers).status_code == 201


def save_goal(c: TestClient, headers: dict[str, str], text: str = WALK_GOAL) -> dict[str, Any]:
    draft = c.post("/goals/draft", json={"text": text}, headers=headers).json()
    assert draft["outcome"] == "ladder"
    body = {"spec": draft["spec"], "steps": draft["steps"], "trace_id": draft["trace_id"]}
    response = c.post("/goals", json=body, headers=headers)
    assert response.status_code == 201, response.text
    saved: dict[str, Any] = response.json()
    return saved


def listed(c: TestClient, headers: dict[str, str]) -> list[dict[str, Any]]:
    response = c.get(f"/goals?week_start={week(monday())}", headers=headers)
    assert response.status_code == 200, response.text
    goals: list[dict[str, Any]] = response.json()["goals"]
    return goals


def test_goal_routes_need_a_token(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        assert c.post("/goals/draft", json={"text": WALK_GOAL}).status_code == 401
        assert c.get(f"/goals?week_start={week(monday())}").status_code == 401


def test_draft_save_and_list(database_url: str, jwks_url: str) -> None:
    headers = auth()
    with client(database_url, jwks_url) as c:
        draft = c.post("/goals/draft", json={"text": WALK_GOAL}, headers=headers).json()
        assert draft["stages"][0] == "seed" and draft["stages"][-1] == "bloom"
        assert draft["ladder_source"] == "table"
        save_goal(c, headers)
        goals = listed(c, headers)
    assert len(goals) == 1
    goal = goals[0]
    assert (goal["current_step"], goal["stage"], goal["status"]) == (0, "seed", "active")
    assert goal["week"]["count"] == 0 and goal["week"]["days"] == [False] * 7
    kind = rows(database_url, "select kind from trace where id = %s", (draft["trace_id"],))
    assert kind == [("goal",)]


def test_goal_drafts_stop_at_the_daily_limit_but_a_guarded_goal_still_gets_its_reply(
    database_url: str, jwks_url: str
) -> None:
    headers = auth()
    with client(database_url, jwks_url, daily_answers_per_user=1) as c:
        first = c.post("/goals/draft", json={"text": WALK_GOAL}, headers=headers)
        limited = c.post("/goals/draft", json={"text": WALK_GOAL}, headers=headers)
        guarded = c.post("/goals/draft", json={"text": "I want to lose 5 kg"}, headers=headers)
        other = c.post("/goals/draft", json={"text": WALK_GOAL}, headers=auth())
    assert first.status_code == 200
    assert limited.status_code == 429
    assert limited.json() == {"detail": "Bloom has answered a lot today. Try again tomorrow."}
    assert guarded.json()["outcome"] == "guarded"
    assert other.status_code == 200


def test_goal_drafts_stop_at_the_daily_limit_for_everyone(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url, daily_answers=0) as c:
        assert c.post("/goals/draft", json={"text": WALK_GOAL}, headers=auth()).status_code == 429


def test_goal_drafts_and_chat_answers_share_one_daily_limit(
    database_url: str, jwks_url: str
) -> None:
    headers = auth()
    with client(database_url, jwks_url, daily_answers_per_user=1) as c:
        assert c.post("/goals/draft", json={"text": WALK_GOAL}, headers=headers).status_code == 200
        assert c.post("/chat", json={"message": "Iron?"}, headers=headers).status_code == 429


def test_logs_tick_the_week(database_url: str, jwks_url: str) -> None:
    headers = auth()
    start = monday()
    with client(database_url, jwks_url) as c:
        save_goal(c, headers)
        walk(c, headers, start + timedelta(hours=8), 20)
        walk(c, headers, start + timedelta(days=2, hours=8), 20)
        walk(c, headers, start + timedelta(days=2, hours=18), 5)
        goal = listed(c, headers)[0]
    assert goal["week"]["count"] == 2
    assert goal["week"]["days"] == [True, False, True, False, False, False, False]


def backdate(database_url: str, goal_id: str, weeks: int, step: int = 0) -> None:
    created = monday(weeks) - timedelta(days=1)
    rows(
        database_url,
        "update goal set created_at = %s, current_step = %s where id = %s returning id",
        (created, step, goal_id),
    )


def test_checkin_easy_moves_up(database_url: str, jwks_url: str) -> None:
    headers = auth()
    last_week = monday(1)
    with client(database_url, jwks_url) as c:
        goal = save_goal(c, headers)
        backdate(database_url, goal["id"], 2)
        for day in range(3):
            walk(c, headers, last_week + timedelta(days=day, hours=9), 15)
        body = {"week_start": last_week.isoformat(), "feeling": "easy"}
        response = c.post(f"/goals/{goal['id']}/checkin", json=body, headers=headers)
        assert response.status_code == 200, response.text
        assert response.json()["rule"] == "G-UP"
        assert response.json()["current_step"] == 1
        again = c.post(f"/goals/{goal['id']}/checkin", json=body, headers=headers)
        assert again.status_code == 409
        reason = listed(c, headers)[0]["last_change"]
    assert reason["rule"] == "G-UP"
    traces = rows(
        database_url,
        "select t.kind from goal_week w join trace t on t.id = w.trace_id where w.goal_id = %s",
        (goal["id"],),
    )
    assert traces == [("rule",)]


def test_checkin_future_week_is_422(database_url: str, jwks_url: str) -> None:
    headers = auth()
    with client(database_url, jwks_url) as c:
        goal = save_goal(c, headers)
        body = {"week_start": (monday() + timedelta(weeks=1)).isoformat(), "feeling": "ok"}
        response = c.post(f"/goals/{goal['id']}/checkin", json=body, headers=headers)
    assert response.status_code == 422


def test_long_absence_steps_down_once(database_url: str, jwks_url: str) -> None:
    headers = auth()
    with client(database_url, jwks_url) as c:
        goal = save_goal(c, headers)
        backdate(database_url, goal["id"], 5, step=2)
        assert listed(c, headers)[0]["current_step"] == 1
        assert listed(c, headers)[0]["current_step"] == 1  # judged once, not on every load
    weeks = rows(database_url, "select rule from goal_week where goal_id = %s", (goal["id"],))
    assert weeks == [("G-DOWN",)]


def test_edited_ladder_breaking_a_cap_is_422(database_url: str, jwks_url: str) -> None:
    headers = auth()
    with client(database_url, jwks_url) as c:
        draft = c.post("/goals/draft", json={"text": WALK_GOAL}, headers=headers).json()
        steps = draft["steps"]
        steps[1]["amount"] = 29
        body = {"spec": draft["spec"], "steps": steps, "trace_id": draft["trace_id"]}
        response = c.post("/goals", json=body, headers=headers)
    assert response.status_code == 422
    assert any("+14 > +7.5" in reason for reason in response.json()["detail"]["reasons"])


def test_sixth_goal_is_409(database_url: str, jwks_url: str) -> None:
    headers = auth()
    with client(database_url, jwks_url) as c:
        for _ in range(5):
            save_goal(c, headers)
        draft = c.post("/goals/draft", json={"text": WALK_GOAL}, headers=headers).json()
        body = {"spec": draft["spec"], "steps": draft["steps"], "trace_id": draft["trace_id"]}
        assert c.post("/goals", json=body, headers=headers).status_code == 409


def test_other_users_goal_is_404(database_url: str, jwks_url: str) -> None:
    mine, other = auth(), auth()
    with client(database_url, jwks_url) as c:
        goal = save_goal(c, mine)
        assert c.delete(f"/goals/{goal['id']}", headers=other).status_code == 404
        assert c.put(f"/goals/{goal['id']}", json={"title": "x"}, headers=other).status_code == 404
        swap = {"day": date.today().isoformat()}
        assert c.post(f"/goals/{goal['id']}/swap", json=swap, headers=other).status_code == 404
        assert c.delete(f"/goals/{goal['id']}", headers=mine).status_code == 204
        assert listed(c, mine) == []


def test_weight_goal_draft_is_guarded(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        draft = c.post("/goals/draft", json={"text": "lose 5 kg"}, headers=auth()).json()
    assert draft["outcome"] == "guarded" and draft["steps"] == []
    assert "weight goals" in draft["reply"]


def test_needs_measure_lists_measures(database_url: str, jwks_url: str) -> None:
    with client(database_url, jwks_url) as c:
        draft = c.post("/goals/draft", json={"text": "be healthier"}, headers=auth()).json()
    assert draft["outcome"] == "needs_measure"
    assert len(draft["measures"]) == 6


def test_swap_counts_smaller_day(database_url: str, jwks_url: str) -> None:
    headers = auth()
    start = monday()
    with client(database_url, jwks_url) as c:
        goal = save_goal(c, headers)
        swap = c.post(
            f"/goals/{goal['id']}/swap", json={"day": start.date().isoformat()}, headers=headers
        )
        assert swap.json()["amount"] == 7  # half of the first 15-minute step
        walk(c, headers, start + timedelta(hours=9), 8)
        listed_goal = listed(c, headers)[0]
    assert listed_goal["week"]["days"][0] is True


def test_archive_and_rename(database_url: str, jwks_url: str) -> None:
    headers = auth()
    with client(database_url, jwks_url) as c:
        goal = save_goal(c, headers)
        body = {"title": "Evening walks", "status": "archived"}
        response = c.put(f"/goals/{goal['id']}", json=body, headers=headers)
        assert response.status_code == 200
        assert listed(c, headers) == []


def test_unarchiving_respects_the_five_goal_limit(database_url: str, jwks_url: str) -> None:
    headers = auth()
    with client(database_url, jwks_url) as c:
        archived = save_goal(c, headers)
        assert (
            c.put(
                f"/goals/{archived['id']}", json={"status": "archived"}, headers=headers
            ).status_code
            == 200
        )
        for _ in range(5):
            save_goal(c, headers)
        reopen = c.put(f"/goals/{archived['id']}", json={"status": "active"}, headers=headers)
        assert reopen.status_code == 409


def test_a_future_week_judges_nothing(database_url: str, jwks_url: str) -> None:
    headers = auth()
    with client(database_url, jwks_url) as c:
        goal = save_goal(c, headers)
        backdate(database_url, goal["id"], 2)
        ahead = week(monday() + timedelta(weeks=1))
        assert c.get(f"/goals?week_start={ahead}", headers=headers).status_code == 200
    weeks = rows(database_url, "select rule from goal_week where goal_id = %s", (goal["id"],))
    assert weeks == []
