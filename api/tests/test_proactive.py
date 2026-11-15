from datetime import date, datetime, time
from typing import Any

import pytest
from fastapi.testclient import TestClient

from bloom.main import create_app
from bloom.proactive.engine import run_today
from bloom.proactive.evaluate import EVAL, evaluate_gate, load_cases
from bloom.proactive.models import NudgeSettings, PastCard, RecentMeal, TodayRequest
from bloom.proactive.tone import tone_guard
from bloom.proactive.triggers import season_of, season_start
from bloom.settings import Settings

SUNDAY_EVENING = datetime(2026, 10, 25, 19, 20)
UNREACHABLE = "postgresql://bloom@127.0.0.1:1/bloom"


def result(request: TodayRequest, trigger_id: str) -> dict[str, Any]:
    return next(r for r in run_today(request)["results"] if r["trigger_id"] == trigger_id)


def failed_rules(res: dict[str, Any]) -> list[str]:
    gate = next(s["details"]["checkpoint"] for s in res["steps"] if s["name"] == "gate")
    return [r["id"] for r in gate["rules"] if not r["passed"]]


def past(status: str, hour: int, day: int = 25, trigger: str = "weekly_food_ideas") -> PastCard:
    occurrence = "2026-W43" if trigger == "weekly_food_ideas" else f"2026-11-{day}"
    return PastCard(trigger_id=trigger, occurrence=occurrence, created_at=datetime(2026, 10, day, hour), status=status)


def test_sunday_evening_brings_the_weekly_food_card_with_its_reasons() -> None:
    res = result(TodayRequest(now=SUNDAY_EVENING), "weekly_food_ideas")
    card = res["card"]
    assert res["outcome"] == "card"
    assert card["title"] == "Something warm for an autumn evening."
    assert card["recipe_ids"] == ["kortrijk-autumn-1", "kortrijk-autumn-2", "kortrijk-autumn-3"]
    assert "It's Sunday evening" in card["why"]
    assert [s["name"] for s in res["steps"]] == ["trigger", "gate", "context", "candidates", "write", "tone"]
    assert card["model"] is None and card["cost_eur"] == 0


def test_weekly_ideas_wait_for_sunday() -> None:
    res = result(TodayRequest(now=datetime(2026, 11, 16, 12, 30)), "weekly_food_ideas")
    assert res["outcome"] == "not_due" and "Monday" in res["summary"]


@pytest.mark.parametrize(
    ("request_", "rule"),
    [
        (TodayRequest(now=datetime(2026, 10, 25, 7, 45)), "G3.quiet-hours"),
        (TodayRequest(now=SUNDAY_EVENING, settings=NudgeSettings(pace="quiet")), "G1.opted-in"),
        (TodayRequest(now=SUNDAY_EVENING, settings=NudgeSettings(muted=["weekly_food_ideas"])), "G2.not-muted"),
        (TodayRequest(now=SUNDAY_EVENING, history=[past("later", 18)]), "G7.snooze"),
        (TodayRequest(now=SUNDAY_EVENING, history=[past("shown", 17)]), "G6.once-per-occurrence"),
    ],
)
def test_the_gate_holds_cards_back_and_says_why(request_: TodayRequest, rule: str) -> None:
    res = result(request_, "weekly_food_ideas")
    assert res["outcome"] == "blocked" and res["card"] is None
    assert rule in failed_rules(res)
    assert [s["name"] for s in res["steps"]] == ["trigger", "gate"]


def test_a_snooze_lasts_until_tomorrow() -> None:
    res = result(TodayRequest(now=SUNDAY_EVENING, history=[past("later", 18, day=24)]), "weekly_food_ideas")
    assert res["outcome"] == "card"


def test_quiet_hours_can_wrap_or_not() -> None:
    settings = NudgeSettings(quiet_from=time(13, 0), quiet_until=time(15, 0))
    assert (
        result(TodayRequest(now=datetime(2026, 10, 25, 14), settings=settings), "weekly_food_ideas")["outcome"]
        == "blocked"
    )
    assert result(TodayRequest(now=SUNDAY_EVENING, settings=settings), "weekly_food_ideas")["outcome"] == "card"


def test_no_more_than_two_cards_a_day() -> None:
    response = run_today(TodayRequest(now=datetime(2026, 12, 6, 12, 0), events=["low_energy_checkin"]))
    assert [c["trigger_id"] for c in response["cards"]] == ["low_energy_swap", "weekly_food_ideas"]
    seasonal = next(r for r in response["results"] if r["trigger_id"] == "seasonal_switch")
    assert "G4.daily-cap" in failed_rules(seasonal)


def test_seasonal_switch_fires_only_in_a_seasons_first_week() -> None:
    first = result(TodayRequest(now=datetime(2026, 12, 2, 12, 0)), "seasonal_switch")
    assert first["outcome"] == "card"
    assert first["card"]["title"] == "Winter is here: a few new ideas."
    assert result(TodayRequest(now=datetime(2026, 12, 9, 12, 0)), "seasonal_switch")["outcome"] == "not_due"


def test_seasons_follow_the_meteorological_calendar() -> None:
    assert season_of(date(2026, 11, 30)) == "autumn"
    assert season_of(date(2027, 1, 10)) == "winter"
    assert season_start(date(2027, 1, 10)) == date(2026, 12, 1)


def test_dislikes_and_repeats_are_set_aside_with_reasons() -> None:
    meals = [RecentMeal(recipe_id="kortrijk-autumn-1", date=date(2026, 10, d)) for d in (21, 22, 24)]
    res = result(TodayRequest(now=SUNDAY_EVENING, dislikes=["mushrooms"], recent_meals=meals), "weekly_food_ideas")
    step = next(s["details"] for s in res["steps"] if s["name"] == "candidates")
    codes = {d["id"]: d["reason_code"] for d in step["decisions"]}
    assert codes["kortrijk-autumn-1"] == "EATEN_OFTEN"
    assert codes["kortrijk-autumn-3"] == "DISLIKED"
    assert codes["kortrijk-spring-1"] == "NOT_IN_SEASON"
    assert res["card"]["recipe_ids"] == ["kortrijk-autumn-2"]
    assert "mushroom" not in res["card"]["body"].lower()


def test_low_energy_swap_cites_the_knowledge_base() -> None:
    card = result(TodayRequest(now=SUNDAY_EVENING, events=["low_energy_checkin"]), "low_energy_swap")["card"]
    assert card["action"]["route"] == "log"
    assert card["sources"][0]["chunk_id"] == "who-2020-bouts"


def test_valencia_uses_its_own_time_zone_and_ideas() -> None:
    response = run_today(TodayRequest(now=SUNDAY_EVENING, region="valencia"))
    assert response["local_label"] == "Sunday 25 October, 19:20 in Valencia"
    assert response["cards"][0]["recipe_ids"][0].startswith("valencia-autumn")


@pytest.mark.parametrize(
    "body",
    [
        "Try to stay under 1800 calories today.",
        "You deserve a cheat meal after this week!",
        "Burn it off with a 30 minute run.",
        "Aim for 10000 steps.",
        "Don't forget your protein.",
    ],
)
def test_tone_guard_rejects_pressure(body: str) -> None:
    assert not tone_guard("A little idea.", body, actions=1)["passed"]


@pytest.mark.parametrize(
    "body",
    [
        "Three simple soups. A little extra for tomorrow.",
        "If a full workout feels like a lot today, a short walk is a real option.",
        "Pumpkin and leeks are in season. Two simple ideas to start with.",
        "Two good ideas for tonight.",
    ],
)
def test_tone_guard_lets_calm_cards_through(body: str) -> None:
    assert tone_guard("A little idea.", body, actions=1)["passed"]


def test_tone_guard_limits_length_and_actions() -> None:
    assert not tone_guard("Title.", "One idea. Another one. A third. And a fourth.", actions=1)["passed"]
    assert not tone_guard("Title.", "One idea.", actions=2)["passed"]


def test_gate_scenarios_all_hold() -> None:
    tally: dict[str, list[bool]] = {"cards": [], "blocked_reason": [], "cards_pass_tone": [], "cards_explain": []}
    assert evaluate_gate(load_cases(EVAL / "proactive_dev.jsonl"), tally) == []


def test_today_endpoint_returns_cards_and_reasons() -> None:
    with TestClient(create_app(Settings(database_url=UNREACHABLE))) as c:
        response = c.post(
            "/proactive/today",
            json={"now": "2026-10-25T07:45:00", "settings": {"pace": "gentle"}},
            headers={"Origin": "http://127.0.0.1:8766"},
        )
    assert response.status_code == 200
    body = response.json()
    assert body["cards"] == []
    weekly = next(r for r in body["results"] if r["trigger_id"] == "weekly_food_ideas")
    assert weekly["outcome"] == "blocked"
    assert response.headers["access-control-allow-origin"] == "http://127.0.0.1:8766"
