import asyncio
from collections.abc import Sequence
from pathlib import Path
from typing import Literal

import pytest

from bloom.errors import ModelError
from bloom.food_catalog import load_catalog
from bloom.food_match import (
    DEFAULT_THRESHOLD,
    EmbeddingMatcher,
    Match,
    SpellingMatcher,
    load_synonyms,
    match_names,
    rank_or_spell,
    synonym_for,
)

ALL = {item.id: item for item in load_catalog()}
CATALOG = [ALL["leek"], ALL["olive_oil"], ALL["white_rice"]]
VECTORS = {
    "Leek / Prei": [1.0, 0.0, 0.0],
    "Olive oil / Olijfolie": [0.0, 1.0, 0.0],
    "White rice / Witte rijst": [0.0, 0.0, 1.0],
    "tiramisu": [0.1, 0.95, 0.05],
}


class FakeEmbed:
    def __init__(self, fail: bool = False) -> None:
        self.fail = fail
        self.calls: list[list[str]] = []

    async def __call__(self, texts: list[str]) -> list[list[float]]:
        self.calls.append(list(texts))
        if self.fail:
            raise ModelError("down")
        return [VECTORS.get(text, [0.5, 0.5, 0.5]) for text in texts]


def test_embedding_matcher_ranks_by_meaning() -> None:
    matcher = EmbeddingMatcher(FakeEmbed(), CATALOG, "m")
    [ranked] = asyncio.run(matcher.rank(["tiramisu"]))
    assert ranked[0].catalog_id == "olive_oil"
    assert ranked[0].score > 0.9
    assert len(ranked) == 3


def test_catalog_is_embedded_once() -> None:
    embed = FakeEmbed()
    matcher = EmbeddingMatcher(embed, CATALOG, "m")

    async def go() -> None:
        await matcher.rank(["tiramisu"])
        await matcher.rank(["tiramisu"])

    asyncio.run(go())
    catalog_texts = [text for call in embed.calls for text in call if " / " in text]
    assert len(catalog_texts) == len(CATALOG)


def test_failed_embedding_is_not_cached() -> None:
    embed = FakeEmbed(fail=True)
    matcher = EmbeddingMatcher(embed, CATALOG, "m")
    with pytest.raises(ModelError):
        asyncio.run(matcher.rank(["tiramisu"]))
    embed.fail = False
    [ranked] = asyncio.run(matcher.rank(["tiramisu"]))
    assert ranked[0].catalog_id == "olive_oil"


def test_rank_or_spell_falls_back() -> None:
    matcher = EmbeddingMatcher(FakeEmbed(fail=True), CATALOG, "m")
    ranks, used = asyncio.run(rank_or_spell(matcher, CATALOG, ["prei"]))
    assert used.kind == "spelling"
    assert isinstance(used, SpellingMatcher)
    assert ranks[0][0].catalog_id == "leek"


def test_threshold_per_model() -> None:
    assert EmbeddingMatcher(FakeEmbed(), CATALOG, "text-embedding-3-small").threshold == 0.4
    assert EmbeddingMatcher(FakeEmbed(), CATALOG, "other").threshold == DEFAULT_THRESHOLD


def test_qwen3_embedding_queries_get_the_instruction_but_catalog_texts_do_not() -> None:
    embed = FakeEmbed()
    matcher = EmbeddingMatcher(embed, CATALOG, "qwen3-embedding:0.6b")
    asyncio.run(matcher.rank(["tiramisu"]))
    sent = [text for call in embed.calls for text in call]
    assert "Leek / Prei" in sent
    [query] = [text for text in sent if "tiramisu" in text]
    assert query.startswith("Instruct: Given a food name")
    assert query.endswith("\nQuery: tiramisu")


SYNONYMS = load_synonyms(list(ALL.values()))


def test_synonym_case_spaces_and_plural() -> None:
    assert synonym_for("Spaghetti ", SYNONYMS) == "pasta"
    assert synonym_for("TOMATO  SAUCE", SYNONYMS) == "tomato_passata"
    assert synonym_for("peppers", SYNONYMS) == "red_pepper"
    assert synonym_for("tomato_sauce", SYNONYMS) == "tomato_passata"


def test_plural_rule_needs_the_short_form_in_the_table() -> None:
    assert synonym_for("pass", SYNONYMS) is None
    assert synonym_for("quinoass", SYNONYMS) is None


def test_catalog_names_are_synonyms() -> None:
    assert synonym_for("pasta", SYNONYMS) == "pasta"
    assert synonym_for("Pasta (wit)", SYNONYMS) == "pasta"
    assert synonym_for("white rice", SYNONYMS) == "white_rice"


def test_load_synonyms_rejects_unknown_ids_and_conflicts(tmp_path: Path) -> None:
    catalog = list(ALL.values())
    unknown = tmp_path / "unknown.csv"
    unknown.write_text("words,catalog_id\nfoo,no_such_food\n")
    with pytest.raises(ValueError, match="no_such_food"):
        load_synonyms(catalog, unknown)
    conflict = tmp_path / "conflict.csv"
    conflict.write_text("words,catalog_id\nfoo,pasta\nFoo,white_rice\n")
    with pytest.raises(ValueError, match="foo"):
        load_synonyms(catalog, conflict)


def test_load_synonyms_names_the_line_of_a_malformed_row(tmp_path: Path) -> None:
    catalog = list(ALL.values())
    for body in (",pasta", "foo,", "foo", "foo,pasta,extra", " ,pasta"):
        bad = tmp_path / "bad.csv"
        bad.write_text(f"words,catalog_id\nspaghetti,pasta\n{body}\n")
        with pytest.raises(ValueError, match="line 3"):
            load_synonyms(catalog, bad)


def test_accents_are_folded() -> None:
    assert synonym_for("Maïs", SYNONYMS) == "canned_sweetcorn"
    assert synonym_for("mais", SYNONYMS) == "canned_sweetcorn"


def test_es_plural_branch() -> None:
    assert synonym_for("tomatoes", SYNONYMS) == "tomato"
    assert synonym_for("cherry tomatoes", SYNONYMS) == "tomato"


def test_ambiguous_names_stay_out() -> None:
    for name in (
        "pepper",
        "paprika",
        "frisdrank",
        "ijs",
        "oatmeal",
        "pasta sauce",
        "noodles",
        "chicken",
        "cheese",
        "sauce",
        "bread",
        "lentils",
    ):
        assert synonym_for(name, SYNONYMS) is None


def test_csv_is_valid() -> None:
    table = load_synonyms(list(ALL.values()))
    assert table["spaghetti"] == "pasta"
    assert set(table.values()) <= set(ALL)


class FakeMatcher:
    kind: Literal["meaning", "spelling"] = "meaning"
    threshold = 0.6

    def __init__(self, fail: bool = False) -> None:
        self.fail = fail
        self.calls: list[list[str]] = []

    async def rank(self, names: Sequence[str], n: int = 3) -> list[list[Match]]:
        self.calls.append(list(names))
        if self.fail:
            raise ModelError("down")
        return [[Match("olive_oil", 0.9)] for _ in names]


def test_match_names_mixes_synonyms_and_meaning() -> None:
    matcher = FakeMatcher()
    ranks, kinds, used = asyncio.run(
        match_names(matcher, CATALOG, SYNONYMS, ["spaghetti", "tiramisu", "Rice"])
    )
    assert matcher.calls == [["tiramisu"]]
    assert kinds == ["synonym", "meaning", "synonym"]
    assert ranks[0] == [Match("pasta", 1.0)]
    assert ranks[1] == [Match("olive_oil", 0.9)]
    assert ranks[2] == [Match("white_rice", 1.0)]
    assert used is matcher


def test_match_names_falls_back_to_spelling() -> None:
    matcher = FakeMatcher(fail=True)
    ranks, kinds, used = asyncio.run(match_names(matcher, CATALOG, SYNONYMS, ["rice", "lekk"]))
    assert kinds == ["synonym", "spelling"]
    assert ranks[0] == [Match("white_rice", 1.0)]
    assert ranks[1][0].catalog_id == "leek"
    assert used.kind == "spelling"


def test_student_food_synonyms_match_directly() -> None:
    table = load_synonyms(list(ALL.values()))
    assert table["red beans"] == "canned_kidney_beans"
    assert table["chocolate"] == "milk_chocolate"
    assert table["frieten"] == "frozen_fries"
    assert table["ramen"] == "instant_noodles"
    assert table["wrap"] == "wholemeal_wrap"
