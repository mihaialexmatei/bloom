import asyncio

import pytest

from bloom.errors import ModelError
from bloom.food_catalog import load_catalog
from bloom.food_match import (
    DEFAULT_THRESHOLD,
    EmbeddingMatcher,
    SpellingMatcher,
    rank_or_spell,
)

ALL = {item.id: item for item in load_catalog()}
CATALOG = [ALL["leek"], ALL["olive_oil"], ALL["white_rice"]]
VECTORS = {
    "Leek / Prei": [1.0, 0.0, 0.0],
    "Olive oil / Olijfolie": [0.0, 1.0, 0.0],
    "White rice / Witte rijst": [0.0, 0.0, 1.0],
    "pesto": [0.1, 0.95, 0.05],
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
    [ranked] = asyncio.run(matcher.rank(["pesto"]))
    assert ranked[0].catalog_id == "olive_oil"
    assert ranked[0].score > 0.9
    assert len(ranked) == 3


def test_catalog_is_embedded_once() -> None:
    embed = FakeEmbed()
    matcher = EmbeddingMatcher(embed, CATALOG, "m")

    async def go() -> None:
        await matcher.rank(["pesto"])
        await matcher.rank(["pesto"])

    asyncio.run(go())
    catalog_texts = [text for call in embed.calls for text in call if " / " in text]
    assert len(catalog_texts) == len(CATALOG)


def test_failed_embedding_is_not_cached() -> None:
    embed = FakeEmbed(fail=True)
    matcher = EmbeddingMatcher(embed, CATALOG, "m")
    with pytest.raises(ModelError):
        asyncio.run(matcher.rank(["pesto"]))
    embed.fail = False
    [ranked] = asyncio.run(matcher.rank(["pesto"]))
    assert ranked[0].catalog_id == "olive_oil"


def test_rank_or_spell_falls_back() -> None:
    matcher = EmbeddingMatcher(FakeEmbed(fail=True), CATALOG, "m")
    ranks, used = asyncio.run(rank_or_spell(matcher, CATALOG, ["prei"]))
    assert used.kind == "spelling"
    assert isinstance(used, SpellingMatcher)
    assert ranks[0][0].catalog_id == "leek"


def test_threshold_per_model() -> None:
    assert EmbeddingMatcher(FakeEmbed(), CATALOG, "text-embedding-3-small").threshold == 0.5
    assert EmbeddingMatcher(FakeEmbed(), CATALOG, "other").threshold == DEFAULT_THRESHOLD


def test_qwen3_embedding_queries_get_the_instruction_but_catalog_texts_do_not() -> None:
    embed = FakeEmbed()
    matcher = EmbeddingMatcher(embed, CATALOG, "qwen3-embedding:0.6b")
    asyncio.run(matcher.rank(["pesto"]))
    sent = [text for call in embed.calls for text in call]
    assert "Leek / Prei" in sent
    [query] = [text for text in sent if "pesto" in text]
    assert query.startswith("Instruct: Given a food name")
    assert query.endswith("\nQuery: pesto")
