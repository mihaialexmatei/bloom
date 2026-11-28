import asyncio
import json
from typing import Any

import httpx2
import pytest
from openai import AsyncOpenAI

from bloom.errors import ModelError
from bloom.settings import Settings
from bloom.sport_card import ParsedActivity, ParsedExercise, ParsedSession
from bloom.sport_catalog import load_sports
from bloom.sport_parser import FakeSportParser, LlmSportParser, system_prompt

SPORTS = load_sports()


def fake(text: str) -> list[ParsedActivity]:
    return asyncio.run(FakeSportParser().parse(text, SPORTS)).session.activities


def test_fake_parser_reads_sport_minutes_and_intensity() -> None:
    [activity] = fake("football match, 45 min, hard")
    assert activity.sport_id == "football"
    assert activity.duration_min == 45
    assert activity.intensity == "vigorous"


def test_fake_parser_reads_hours_and_dutch() -> None:
    [activity] = fake("1,5 uur rustig zwemmen")
    assert (activity.sport_id, activity.duration_min, activity.intensity) == (
        "swimming",
        90,
        "light",
    )


@pytest.mark.parametrize(
    ("text", "minutes"),
    [
        ("football for an hour, pretty hard", 60),
        ("one hour of tennis", 60),
        ("een uur voetbal", 60),
        ("half an hour of yoga", 30),
        ("een half uur yoga", 30),
        ("anderhalf uur zwemmen", 90),
    ],
)
def test_fake_parser_reads_hours_in_words(text: str, minutes: int) -> None:
    [activity] = fake(text)
    assert activity.sport_id is not None
    assert activity.duration_min == minutes


def test_fake_parser_splits_activities() -> None:
    activities = fake("ran 20 min and then yoga")
    assert [a.sport_id for a in activities] == [None, "yoga"]
    assert activities[0].duration_min == 20


def test_fake_parser_prefers_the_longest_name() -> None:
    [activity] = fake("beach volley 60 min")
    assert activity.sport_id == "beach_volleyball"


def test_fake_parser_leaves_unknown_sport_unmatched() -> None:
    [activity] = fake("kitesurfing for 2 hours")
    assert activity.sport_id is None
    assert activity.duration_min == 120


def test_prompt_lists_every_sport_and_forbids_numbers() -> None:
    system = system_prompt(SPORTS)
    assert all(sport.id in system for sport in SPORTS)
    assert "never give calories" in system.lower()


def model_parser(answer: dict[str, Any] | None) -> LlmSportParser:
    def respond(request: httpx2.Request) -> httpx2.Response:
        if answer is None:
            return httpx2.Response(500, json={"error": {"message": "model crashed"}})
        message = {"role": "assistant", "content": json.dumps(answer)}
        return httpx2.Response(
            200,
            json={
                "id": "fake",
                "object": "chat.completion",
                "created": 0,
                "model": "fake-chat",
                "choices": [{"index": 0, "finish_reason": "stop", "message": message}],
                "usage": {"prompt_tokens": 800, "completion_tokens": 60, "total_tokens": 860},
            },
        )

    http = httpx2.AsyncClient(transport=httpx2.MockTransport(respond))
    llm = AsyncOpenAI(base_url="http://llm.test/v1", api_key="x", http_client=http, max_retries=0)
    return LlmSportParser(llm, Settings(llm_provider="azure", chat_model="gpt-4.1-mini"))


def test_model_parser_reads_the_answer_and_drops_impossible_minutes() -> None:
    answer = {
        "activities": [
            {
                "words": "football",
                "sport_id": "football",
                "duration_min": 45,
                "intensity": "vigorous",
            },
            {"words": "yoga", "sport_id": "yoga", "duration_min": 0, "intensity": None},
            {"words": "walk", "sport_id": "walking", "duration_min": 5000, "intensity": None},
        ]
    }
    result = asyncio.run(model_parser(answer).parse("football 45 min hard, yoga", SPORTS))
    minutes = [a.duration_min for a in result.session.activities]
    assert minutes == [45, None, None]
    assert result.usage is not None
    assert result.usage.tokens_in == 800


def test_model_failure_is_a_model_error() -> None:
    with pytest.raises(ModelError):
        asyncio.run(model_parser(None).parse("football", SPORTS))


def fake_session(text: str) -> ParsedSession:
    return asyncio.run(FakeSportParser().parse(text, SPORTS)).session


def test_fake_parser_reads_a_gym_exercise() -> None:
    session = fake_session("bench 3x8 at 40, easy")
    assert session.activities == []
    assert session.exercises == [
        ParsedExercise(words="bench", sets=3, reps=8, kg=40, rating="easy")
    ]


def test_fake_parser_reads_sport_and_gym_together() -> None:
    session = fake_session("run 5 km, then bench 3x8 at 40")
    assert [a.sport_id for a in session.activities] == ["running"]
    assert session.exercises == [ParsedExercise(words="bench", sets=3, reps=8, kg=40, rating=None)]


def test_fake_parser_gives_a_dutch_rating_to_the_exercise() -> None:
    session = fake_session("30 min fietsen, bankdrukken 3x8 op 40, zwaar")
    [cycling] = session.activities
    assert (cycling.sport_id, cycling.duration_min, cycling.intensity) == ("cycling", 30, None)
    assert session.exercises == [
        ParsedExercise(words="bankdrukken", sets=3, reps=8, kg=40, rating="hard")
    ]


def test_fake_parser_reads_two_exercises_without_kg() -> None:
    session = fake_session("squat 5x5 at 60 kg, too much and pull-ups 3x10")
    assert [(e.words, e.sets, e.reps, e.kg, e.rating) for e in session.exercises] == [
        ("squat", 5, 5, 60, "too_much"),
        ("pull-ups", 3, 10, None, None),
    ]


def test_prompt_lists_no_exercises() -> None:
    system = system_prompt(SPORTS)
    assert "Strength exercises the student names go in exercises" in system
    assert "Barbell Bench Press" not in system


def test_model_parser_reads_exercises_and_drops_impossible_numbers() -> None:
    answer = {
        "activities": [],
        "exercises": [
            {"words": "bench", "sets": 3, "reps": 8, "kg": 40, "rating": "easy"},
            {"words": "squat", "sets": 0, "reps": 500, "kg": -5, "rating": None},
        ],
    }
    result = asyncio.run(model_parser(answer).parse("bench 3x8 at 40 easy", SPORTS))
    assert result.session.exercises == [
        ParsedExercise(words="bench", sets=3, reps=8, kg=40, rating="easy"),
        ParsedExercise(words="squat", sets=None, reps=None, kg=None, rating=None),
    ]


@pytest.mark.parametrize(
    ("text", "sport_id"),
    [
        ("played football 2x45 min", "football"),
        ("cycling 2x20 min hard", "cycling"),
        ("cycling 2x20", "cycling"),
        ("ran 6x400m intervals", None),
    ],
)
def test_fake_parser_leaves_sport_intervals_alone(text: str, sport_id: str | None) -> None:
    session = fake_session(text)
    assert session.exercises == []
    if sport_id:
        assert [a.sport_id for a in session.activities] == [sport_id]


def test_fake_parser_splits_gym_on_separator_words() -> None:
    session = fake_session("run 5 km then bench 3x8 at 40")
    assert [a.sport_id for a in session.activities] == ["running"]
    assert [e.words for e in session.exercises] == ["bench"]


def test_fake_parser_drops_impossible_numbers_instead_of_clamping() -> None:
    [exercise] = fake_session("bench 30x8 at 900").exercises
    assert (exercise.sets, exercise.reps, exercise.kg) == (None, 8, None)


@pytest.mark.parametrize(
    ("text", "rating"),
    [
        ("lat pulldown 3x12 moderate", "good"),
        ("lat pulldown 3x12, moderate", "good"),
        ("lat pulldown 3x12 felt ok", "good"),
        ("bench 3x8 at 40 kg, pretty light", "easy"),
        ("bankdrukken 3x8 op 40 rustig", "easy"),
        ("squat 5x5 at 60 with a friend", None),
    ],
)
def test_fake_parser_forgives_extra_words_after_the_numbers(text: str, rating: str | None) -> None:
    session = fake_session(text)
    assert session.activities == []
    [exercise] = session.exercises
    assert (exercise.sets is not None, exercise.rating) == (True, rating)


@pytest.mark.parametrize(
    ("text", "words", "rating"),
    [
        ("lat pulldown, moderate", "lat pulldown", "good"),
        ("deadlift", "deadlift", None),
        ("bankdrukken, zwaar", "bankdrukken", "hard"),
        ("hip thrust hard", "hip thrust", "hard"),
    ],
)
def test_fake_parser_knows_an_exercise_name_without_numbers(
    text: str, words: str, rating: str | None
) -> None:
    session = fake_session(text)
    assert session.activities == []
    assert session.exercises == [
        ParsedExercise(words=words, sets=None, reps=None, kg=None, rating=rating)
    ]


def test_a_sport_name_without_numbers_stays_sport() -> None:
    session = fake_session("running, moderate")
    assert session.exercises == []
    assert [a.sport_id for a in session.activities] == ["running"]


def test_prompt_maps_effort_words_to_ratings() -> None:
    system = system_prompt(SPORTS)
    assert "moderate is good" in system and "licht is easy" in system


@pytest.mark.parametrize(
    ("text", "kg", "rating"),
    [
        ("lat pulldown 3x12 moderate 20kg", 20, "good"),
        ("lat pulldown 3x12 20kg moderate", 20, "good"),
        ("lat pulldown 3x12 20 kg", 20, None),
        ("lat pulldown 3x12 with 20kg", 20, None),
        ("lat pulldown 3x12 moderate, 20kg", 20, "good"),
        ("lat pulldown 20kg 3x12", 20, None),
        ("lat pulldown 3x12x20", 20, None),
        ("lat pulldown 3x12 at 20kg moderate", 20, "good"),
        ("lat pulldown 3 x 12 @ 22.5 kg, ok", 22.5, "good"),
        ("latpulldown 3x12 op 20 kilo, gemiddeld", 20, "good"),
    ],
)
def test_fake_parser_finds_the_weight_anywhere(text: str, kg: float, rating: str | None) -> None:
    session = fake_session(text)
    assert session.activities == []
    assert session.exercises == [
        ParsedExercise(words=session.exercises[0].words, sets=3, reps=12, kg=kg, rating=rating)
    ]
    assert session.exercises[0].words.replace(" ", "") == "latpulldown"
