import asyncio
from pathlib import Path

import pytest

from bloom import eval_photos
from bloom.errors import ModelError
from bloom.eval_photos import (
    CachedParse,
    Dish,
    DishResult,
    load_cache,
    main,
    run,
    save_cache,
    summarize,
)
from bloom.food_catalog import load_catalog
from bloom.food_match import SpellingMatcher
from bloom.nutrition5k import parse_metadata_row
from bloom.photo_parser import PhotoFood, PhotoResult

ROW = (
    "dish_1562688426,137.569992,88.000000,8.256000,5.190000,10.297000,"
    "ingr_0000000433,roasted potatoes,17.000000,23.97,1.156,3.06,0.357,"
    "ingr_0000000510,chicken apple sausage,71.000000,113.6,7.1,2.13,9.94"
).split(",")


def test_parse_metadata_row() -> None:
    dish = parse_metadata_row(ROW)
    assert dish.id == "dish_1562688426"
    assert dish.total_kcal == pytest.approx(137.57, abs=0.01)
    assert dish.total_mass_g == 88
    assert [(i.name, i.grams) for i in dish.ingredients] == [
        ("roasted potatoes", 17.0),
        ("chicken apple sausage", 71.0),
    ]


def result(
    kcal: float, *, unknown: int = 0, grams: float = 200, foods: int = 2, true_kcal: float = 100
) -> DishResult:
    return DishResult(
        id="d",
        true_kcal=true_kcal,
        true_mass_g=200,
        kcal=kcal,
        mass_g=grams,
        foods=foods,
        unknown=unknown,
    )


def test_summarize_counts_unknown_as_zero_and_separately() -> None:
    results = [
        # every food matched: 120 against 100 is 20 % off
        result(120, grams=220),
        # one of two foods unknown: the card holds 50 kcal for a 100 kcal dish
        result(50, unknown=1, grams=100),
    ]
    summary = summarize(results)
    assert summary["mean_kcal_error_pct"] == pytest.approx(35.0)
    assert summary["median_kcal_error_pct"] == pytest.approx(35.0)
    # matched only: the dishes where no food was unknown
    assert summary["mean_kcal_error_pct_matched"] == pytest.approx(20.0)
    assert summary["median_kcal_error_pct_matched"] == pytest.approx(20.0)
    assert summary["median_mass_error_pct"] == pytest.approx(30.0)
    assert summary["unknown_share"] == pytest.approx(0.25)


def test_empty_and_failed_are_counted() -> None:
    failed = DishResult(id="f", true_kcal=100, true_mass_g=200, error="ModelError")
    empty = result(0, grams=0, foods=0)
    ok = result(100)
    summary = summarize([failed, empty, ok])
    assert summary["failed_share"] == pytest.approx(1 / 3, abs=1e-3)
    assert summary["empty_share"] == pytest.approx(1 / 3, abs=1e-3)
    # a failed or empty dish reads as 0 kcal, 100 % off
    assert summary["mean_kcal_error_pct"] == pytest.approx(200 / 3, abs=0.1)
    assert summary["mean_kcal_error_pct_matched"] == pytest.approx(0.0)


@pytest.mark.parametrize(
    "args",
    [["--parser", "model"], ["--parser", "fake", "--matcher", "meaning"]],
)
def test_paid_run_needs_the_flag(
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
    args: list[str],
) -> None:
    monkeypatch.setenv("BLOOM_LLM_PROVIDER", "azure")
    monkeypatch.setenv("BLOOM_LLM_BASE_URL", "https://example.invalid")
    with pytest.raises(SystemExit) as exit_info:
        main([*args, "--split", "test"])
    assert exit_info.value.code != 0
    assert "--yes-paid" in capsys.readouterr().err


class CountingParser:
    def __init__(self) -> None:
        self.calls = 0

    async def parse(self, image: bytes, media_type: str) -> PhotoResult:
        self.calls += 1
        return PhotoResult(foods=[PhotoFood(name="rice", grams=100)], usage=None, duration_ms=5)


def three_dishes() -> list[Dish]:
    return [Dish(id=f"d{i}", split="tune", total_mass_g=100, total_kcal=130) for i in range(3)]


@pytest.fixture
def images(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    for i in range(3):
        (tmp_path / f"d{i}.png").write_bytes(b"png")
    monkeypatch.setattr(eval_photos, "IMAGES", tmp_path)
    return tmp_path


def test_cached_dish_is_not_sent_to_the_parser(images: Path, tmp_path: Path) -> None:
    cache_path = tmp_path / "cache.json"
    save_cache(cache_path, {"d0": CachedParse(foods=[PhotoFood(name="rice", grams=100)])})
    parser = CountingParser()
    results = asyncio.run(run(three_dishes(), parser, SpellingMatcher(load_catalog()), cache_path))
    assert parser.calls == 2
    assert len(results) == 3
    assert set(load_cache(cache_path)) == {"d0", "d1", "d2"}


def test_limit_reads_a_batch_then_stops_and_resumes(images: Path, tmp_path: Path) -> None:
    cache_path = tmp_path / "cache.json"
    matcher = SpellingMatcher(load_catalog())
    parser = CountingParser()
    first = asyncio.run(run(three_dishes(), parser, matcher, cache_path, limit=2))
    assert parser.calls == 2
    assert [r.id for r in first] == ["d0", "d1"]
    assert set(load_cache(cache_path)) == {"d0", "d1"}
    second = asyncio.run(run(three_dishes(), parser, matcher, cache_path, limit=2))
    assert parser.calls == 3
    assert [r.id for r in second] == ["d0", "d1", "d2"]


class FlakyParser(CountingParser):
    async def parse(self, image: bytes, media_type: str) -> PhotoResult:
        self.calls += 1
        if self.calls == 1:
            raise ModelError("down")
        return PhotoResult(foods=[PhotoFood(name="rice", grams=100)], usage=None, duration_ms=5)


def test_failed_parse_is_scored_but_not_cached(images: Path, tmp_path: Path) -> None:
    cache_path = tmp_path / "cache.json"
    matcher = SpellingMatcher(load_catalog())
    parser = FlakyParser()
    dishes = three_dishes()[:1]
    first = asyncio.run(run(dishes, parser, matcher, cache_path))
    assert first[0].error is not None
    assert load_cache(cache_path) == {}
    second = asyncio.run(run(dishes, parser, matcher, cache_path))
    assert second[0].error is None
    assert parser.calls == 2
    cached = load_cache(cache_path)
    assert list(cached) == ["d0"]
    assert cached["d0"].error is None


def test_refresh_rereads_the_selection_and_keeps_other_dishes(images: Path, tmp_path: Path) -> None:
    cache_path = tmp_path / "cache.json"
    old = CachedParse(foods=[PhotoFood(name="old", grams=1)])
    save_cache(cache_path, {"d0": old, "d1": old, "other": old})
    parser = CountingParser()
    dishes = three_dishes()[:2]
    asyncio.run(run(dishes, parser, SpellingMatcher(load_catalog()), cache_path, refresh=True))
    assert parser.calls == 2
    cached = load_cache(cache_path)
    assert set(cached) == {"d0", "d1", "other"}
    assert cached["d0"].foods[0].name == "rice"
    assert cached["other"].foods[0].name == "old"
