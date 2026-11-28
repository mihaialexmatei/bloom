import asyncio
from pathlib import Path

import pytest

from bloom.errors import CatalogError, ModelError
from bloom.exercise_catalog import Exercise, load_exercises
from bloom.exercise_match import (
    MeaningRanker,
    SpellingRanker,
    closest,
    load_aliases,
    match_exercise,
    normalize_exercise,
    own_key,
    search,
    suggest_exercises,
)

EXERCISES = load_exercises()
TABLE = load_aliases(EXERCISES)


def exercise(id_: str, name: str, category: str = "strength") -> Exercise:
    return Exercise(
        id=id_,
        name=name,
        category=category,
        force="push",
        mechanic=None,
        equipment="barbell",
        level="beginner",
        primary_muscles=["chest"],
        secondary_muscles=[],
        region="upper",
    )


@pytest.mark.parametrize(
    ("raw", "normal"),
    [
        ("Bench Press", "bench press"),
        ("  DB   press ", "db press"),
        ("Pull-ups", "pull up"),
        ("Biceps curls", "bicep curl"),
        ("Squats", "squat"),
        ("Rümänian Deadlift", "rumanian deadlift"),
        ("Crunch - Hands Overhead", "crunch hand overhead"),
        ("Box Jump (Multiple Response)", "box jump multiple response"),
    ],
)
def test_normalize_exercise(raw: str, normal: str) -> None:
    assert normalize_exercise(raw) == normal


def test_aliases_point_at_real_exercises() -> None:
    ids = {exercise.id for exercise in EXERCISES}
    assert set(TABLE.values()) <= ids


def test_catalog_names_match_themselves() -> None:
    assert match_exercise("Barbell Squat", TABLE) == "barbell_squat"
    assert match_exercise("barbell  squats", TABLE) == "barbell_squat"


@pytest.mark.parametrize(
    ("words", "id_"),
    [
        ("bench", "barbell_bench_press_medium_grip"),
        ("Bench press", "barbell_bench_press_medium_grip"),
        ("bankdrukken", "barbell_bench_press_medium_grip"),
        ("squats", "barbell_squat"),
        ("RDL", "romanian_deadlift"),
        ("OHP", "standing_military_press"),
        ("pull-ups", "pullups"),
        ("optrekken", "pullups"),
        ("deadlift", "barbell_deadlift"),
        ("lat pulldown", "wide_grip_lat_pulldown"),
    ],
)
def test_common_gym_names_match(words: str, id_: str) -> None:
    assert match_exercise(words, TABLE) == id_


def test_unknown_name_stays_own() -> None:
    assert match_exercise("my weird cable thing", TABLE) is None
    assert own_key("My  weird cable things") == "own:my weird cable thing"


def test_alias_with_an_unknown_id_is_refused(tmp_path: Path) -> None:
    path = tmp_path / "aliases.csv"
    path.write_text("words,exercise_id,source\nbench,no_such_id,own\n", encoding="utf-8")
    with pytest.raises(CatalogError, match="no_such_id"):
        load_aliases([exercise("bench_press", "Bench Press")], path)


def test_a_name_on_two_ids_is_refused(tmp_path: Path) -> None:
    path = tmp_path / "aliases.csv"
    path.write_text(
        "words,exercise_id,source\npress,bench_press,own\npress,shoulder_press,own\n",
        encoding="utf-8",
    )
    catalog = [exercise("bench_press", "Bench Press"), exercise("shoulder_press", "Shoulder Press")]
    with pytest.raises(CatalogError) as error:
        load_aliases(catalog, path)
    assert "bench_press" in str(error.value)
    assert "shoulder_press" in str(error.value)


def test_two_catalog_names_that_normalise_alike_match_neither(tmp_path: Path) -> None:
    path = tmp_path / "aliases.csv"
    path.write_text("words,exercise_id,source\n", encoding="utf-8")
    catalog = [exercise("curl", "Curl"), exercise("curls", "Curls"), exercise("row", "Row")]
    table = load_aliases(catalog, path)
    assert match_exercise("curl", table) is None
    assert match_exercise("row", table) == "row"


def test_search_puts_own_then_strength_first() -> None:
    hits = search("curl", EXERCISES, TABLE, ["cable curl thing"])
    assert hits[0].key == "own:cable curl thing"
    assert hits[0].exercise_id is None
    strength = {e.id for e in EXERCISES if e.category == "strength"}
    assert all(hit.exercise_id in strength for hit in hits[1:6])
    assert len(hits) <= 20


def test_search_finds_by_alias() -> None:
    hits = search("bankdruk", EXERCISES, TABLE, [])
    assert "barbell_bench_press_medium_grip" in [hit.exercise_id for hit in hits]


def test_closest_gives_three() -> None:
    found = closest("benchpress", EXERCISES, TABLE)
    assert len(found) == 3
    assert any("bench" in exercise.name.lower() for exercise in found)


@pytest.mark.parametrize(
    "words",
    [
        "curl",
        "curls",
        "db press",
        "dumbbell press",
        "kickbacks",
        "sumo",
        "leg raise",
        "hanging knee raise",
        "pendlay row",
        "kettlebell swing",
        "kb swing",
        "lunge",
        "lunges",
        "upright row",
    ],
)
def test_names_with_more_than_one_meaning_stay_unmatched(words: str) -> None:
    assert match_exercise(words, TABLE) is None


def letters(text: str) -> list[float]:
    """A toy embedding for tests: how often each letter a-z appears."""
    lower = text.lower()
    return [float(lower.count(chr(c))) for c in range(ord("a"), ord("z") + 1)]


def test_meaning_ranker_ranks_by_embedding_and_embeds_the_catalog_once() -> None:
    calls: list[int] = []

    async def embed(texts: list[str]) -> list[list[float]]:
        calls.append(len(texts))
        return [letters(text.rsplit("Query: ", 1)[-1]) for text in texts]

    catalog = [
        exercise("bench_press", "Bench Press"),
        exercise("row", "Row"),
        exercise("curl", "Curl"),
    ]
    ranker = MeaningRanker(embed, catalog, "test-model")
    [first] = asyncio.run(ranker.rank(["bench pressing"]))
    assert first[0] == "bench_press" and len(first) == 3
    asyncio.run(ranker.rank(["row"]))
    assert calls == [3, 1, 1]
    assert ranker.kind == "meaning"


def test_suggestions_fall_back_to_spelling_when_the_embedder_fails() -> None:
    async def broken(texts: list[str]) -> list[list[float]]:
        raise ModelError("embedding failed: APIConnectionError")

    meaning = MeaningRanker(broken, EXERCISES, "test-model")
    spelling = SpellingRanker(EXERCISES, TABLE)
    ids, kind = asyncio.run(suggest_exercises(meaning, spelling, ["benchpress"]))
    assert kind == "spelling"
    assert len(ids[0]) == 3


def test_no_names_means_no_call() -> None:
    async def never(texts: list[str]) -> list[list[float]]:
        raise AssertionError("no call expected")

    ids, kind = asyncio.run(
        suggest_exercises(
            MeaningRanker(never, EXERCISES, "m"), SpellingRanker(EXERCISES, TABLE), []
        )
    )
    assert (ids, kind) == ([], None)


def test_warm_embeds_the_catalog_ahead_and_survives_a_failure() -> None:
    calls: list[int] = []

    async def embed(texts: list[str]) -> list[list[float]]:
        calls.append(len(texts))
        return [letters(text) for text in texts]

    catalog = [exercise("bench_press", "Bench Press"), exercise("row", "Row")]
    ranker = MeaningRanker(embed, catalog, "test-model")
    asyncio.run(ranker.warm())
    asyncio.run(ranker.rank(["row"]))
    assert calls == [2, 1]

    async def broken(texts: list[str]) -> list[list[float]]:
        raise ModelError("embedding failed: APIConnectionError")

    asyncio.run(MeaningRanker(broken, catalog, "test-model").warm())
