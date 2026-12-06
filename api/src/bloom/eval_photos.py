"""Score the photo parser on Nutrition5k dishes:
uv run python -m bloom.eval_photos [--parser fake|model] [--matcher spelling|meaning]
[--split tune|test] [--threshold X] [--limit N] [--no-cache] [--yes-paid]

Each photo runs through the whole pipeline (vision model, cleaning, matching, the card), and the
card's calories and grams are compared with the weighed dish. The raw vision output of each dish
is cached per model in evals/nutrition5k_cache/, so a threshold sweep does not call the model again.
Runs are saved in evals/results/ with the release and models they tested.
"""

import argparse
import json
import statistics
from collections.abc import Mapping, Sequence
from datetime import UTC, datetime
from pathlib import Path
from typing import Literal

import yaml
from pydantic import BaseModel

from bloom import aio
from bloom.errors import ModelError
from bloom.food_catalog import load_catalog
from bloom.food_match import EmbeddingMatcher, FoodMatcher, SpellingMatcher, load_synonyms
from bloom.llm import PRICES_EUR_PER_MILLION, cost_eur, embed, make_client
from bloom.nutrition5k import DISH_LIST, IMAGES
from bloom.photo_parser import (
    FakePhotoParser,
    LlmPhotoParser,
    PhotoFood,
    PhotoParser,
    PhotoResult,
    cleaned,
)
from bloom.photo_routes import card_from_foods
from bloom.settings import Settings

EVALS = Path(__file__).resolve().parents[2] / "evals"
RESULTS = EVALS / "results"
CACHE = EVALS / "nutrition5k_cache"
# What one Azure vision call is assumed to use: the photo and prompt in, the foods out.
ASSUMED_TOKENS_IN = 2000
ASSUMED_TOKENS_OUT = 200
PAID_MODEL = "gpt-4.1-mini"


class Dish(BaseModel):
    id: str
    split: Literal["tune", "test"]
    total_mass_g: float
    total_kcal: float


class DishResult(BaseModel):
    id: str
    true_kcal: float
    true_mass_g: float
    # What the card shows, unknown foods counting as 0. Both are None when the model failed.
    kcal: float | None = None
    mass_g: float | None = None
    foods: int = 0
    unknown: int = 0
    error: str | None = None
    duration_ms: int = 0
    tokens_in: int = 0
    tokens_out: int = 0
    # What the model called each food and the catalog food it became (food words only).
    seen: list[str] = []
    matched: list[str | None] = []


class Run(BaseModel):
    parser: str
    model: str
    matcher: str
    embedding_model: str
    threshold: float
    split: str
    git_commit: str
    started_at: datetime
    summary: dict[str, float]
    dishes: list[DishResult]


class CachedParse(BaseModel):
    foods: list[PhotoFood] = []
    tokens_in: int = 0
    tokens_out: int = 0
    duration_ms: int = 0
    error: str | None = None


def load_dishes(split: str | None = None, path: Path = DISH_LIST) -> list[Dish]:
    rows = yaml.safe_load(path.read_text(encoding="utf-8"))["dishes"]
    dishes = [Dish.model_validate(row) for row in rows]
    return [d for d in dishes if split is None or d.split == split]


def error_pct(got: float | None, true: float) -> float:
    """How far off, in % of the truth. A missing answer reads as 0."""
    return abs((got or 0.0) - true) / true * 100 if true else 0.0


def _median_mean(values: Sequence[float]) -> tuple[float, float]:
    if not values:
        return 0.0, 0.0
    return statistics.median(values), statistics.fmean(values)


def summarize(results: Sequence[DishResult], model: str = "") -> dict[str, float]:
    n = len(results) or 1
    kcal = [error_pct(r.kcal, r.true_kcal) for r in results]
    # Matched only: dishes the model read and where every food was found in the catalog.
    clean = [r for r in results if r.error is None and r.foods > 0 and r.unknown == 0]
    kcal_clean = [error_pct(r.kcal, r.true_kcal) for r in clean]
    mass = [error_pct(r.mass_g, r.true_mass_g) for r in results]
    read = [r for r in results if r.error is None]
    foods = sum(r.foods for r in read)
    median_kcal, mean_kcal = _median_mean(kcal)
    median_clean, mean_clean = _median_mean(kcal_clean)
    paid = sum(cost_eur(model, r.tokens_in, r.tokens_out) for r in results)
    return {
        "dishes": float(len(results)),
        "median_kcal_error_pct": round(median_kcal, 1),
        "mean_kcal_error_pct": round(mean_kcal, 1),
        "median_kcal_error_pct_matched": round(median_clean, 1),
        "mean_kcal_error_pct_matched": round(mean_clean, 1),
        "dishes_matched": float(len(clean)),
        "median_mass_error_pct": round(_median_mean(mass)[0], 1),
        "unknown_share": round(sum(r.unknown for r in read) / foods, 3) if foods else 0.0,
        "failed_share": round(sum(r.error is not None for r in results) / n, 3),
        "empty_share": round(sum(r.error is None and r.foods == 0 for r in results) / n, 3),
        "cost_eur": round(paid, 6),
        "mean_ms": float(round(sum(r.duration_ms for r in results) / n)),
    }


def paid_estimate(calls: int) -> float:
    price_in, price_out = PRICES_EUR_PER_MILLION[PAID_MODEL]
    return calls * (ASSUMED_TOKENS_IN * price_in + ASSUMED_TOKENS_OUT * price_out) / 1e6


def load_cache(path: Path) -> dict[str, CachedParse]:
    if not path.exists():
        return {}
    raw = json.loads(path.read_text(encoding="utf-8"))
    return {key: CachedParse.model_validate(value) for key, value in raw.items()}


def save_cache(path: Path, cache: Mapping[str, CachedParse]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    data = {key: value.model_dump(mode="json") for key, value in cache.items()}
    path.write_text(json.dumps(data, indent=1) + "\n", encoding="utf-8")


async def parse_dish(parser: PhotoParser, dish_id: str) -> CachedParse:
    image = (IMAGES / f"{dish_id}.png").read_bytes()
    try:
        result: PhotoResult = await parser.parse(image, "image/png")
    except ModelError as error:
        return CachedParse(error=type(error).__name__)
    usage = result.usage
    return CachedParse(
        foods=cleaned(result.foods),
        tokens_in=usage.tokens_in if usage else 0,
        tokens_out=usage.tokens_out if usage else 0,
        duration_ms=result.duration_ms,
    )


async def score_dish(dish: Dish, parsed: CachedParse, matcher: FoodMatcher) -> DishResult:
    base = DishResult(
        id=dish.id,
        true_kcal=dish.total_kcal,
        true_mass_g=dish.total_mass_g,
        error=parsed.error,
        duration_ms=parsed.duration_ms,
        tokens_in=parsed.tokens_in,
        tokens_out=parsed.tokens_out,
    )
    if parsed.error:
        return base
    catalog = {item.id: item for item in load_catalog()}
    card, _, _, _ = await card_from_foods(
        parsed.foods, catalog, matcher, "en", synonyms=load_synonyms(list(catalog.values()))
    )
    base.kcal = round(sum(item.kcal or 0 for item in card.items), 1)
    base.mass_g = round(sum(item.grams or 0 for item in card.items), 1)
    base.foods = len(card.items)
    base.unknown = sum(item.catalog_id is None for item in card.items)
    base.seen = [food.name for food in parsed.foods]
    base.matched = [item.catalog_id for item in card.items]
    return base


async def run(
    dishes: Sequence[Dish],
    parser: PhotoParser,
    matcher: FoodMatcher,
    cache_path: Path | None,
    limit: int | None = None,
    refresh: bool = False,
) -> list[DishResult]:
    """Score the dishes. With a limit, at most that many uncached dishes are read; the run then
    stops with the cache saved and returns only what it scored, so a long run can go in batches.
    With refresh, the cached entries of these dishes are ignored and read again; the new outputs
    replace them and the cache keeps every other dish."""
    cache = load_cache(cache_path) if cache_path else {}
    fresh: set[str] = set()
    results: list[DishResult] = []
    read = 0
    for number, dish in enumerate(dishes, 1):
        if dish.id not in cache or (refresh and dish.id not in fresh):
            if limit is not None and read >= limit:
                break
            read += 1
            print(f"[{number}/{len(dishes)}] reading {dish.id}", flush=True)
            parsed = await parse_dish(parser, dish.id)
            # A failure is scored in this run but never cached, so the next run retries it.
            if parsed.error is None:
                cache[dish.id] = parsed
                fresh.add(dish.id)
                if cache_path:
                    save_cache(cache_path, cache)
        else:
            parsed = cache[dish.id]
        results.append(await score_dish(dish, parsed, matcher))
    return results


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--parser", choices=["fake", "model"], default="fake")
    parser.add_argument("--matcher", choices=["spelling", "meaning"], default="spelling")
    parser.add_argument("--split", choices=["tune", "test"], default="tune")
    parser.add_argument("--threshold", type=float)
    parser.add_argument("--limit", type=int, help="read at most N uncached photos, then stop")
    parser.add_argument(
        "--no-cache",
        action="store_true",
        help="read this run's dishes again, ignoring their cached output",
    )
    parser.add_argument("--yes-paid", action="store_true", help="allow calls that cost money")
    args = parser.parse_args(argv)
    settings = Settings()
    dishes = load_dishes(args.split)
    model = settings.vision_model if args.parser == "model" else "fake"
    cache_path = None if args.parser == "fake" else CACHE / f"{model.replace(':', '_')}.json"
    if settings.llm_provider == "azure" and (args.parser == "model" or args.matcher == "meaning"):
        calls = 0
        if args.parser == "model":
            cached = {} if args.no_cache or not cache_path else load_cache(cache_path)
            calls = sum(dish.id not in cached for dish in dishes)
            if args.limit is not None:
                calls = min(calls, args.limit)
        price_in, price_out = PRICES_EUR_PER_MILLION[PAID_MODEL]
        print(
            f"Estimate: {calls} vision calls x ({ASSUMED_TOKENS_IN} x {price_in} + "
            f"{ASSUMED_TOKENS_OUT} x {price_out}) / 1e6 = EUR {paid_estimate(calls):.2f}"
            + (" plus embedding calls" if args.matcher == "meaning" else "")
        )
        if not args.yes_paid:
            parser.error("this run would use a paid model; pass --yes-paid to allow it")
    catalog = load_catalog()
    llm = make_client(settings) if args.parser == "model" or args.matcher == "meaning" else None
    photo_parser: PhotoParser
    if llm is not None and args.parser == "model":
        photo_parser = LlmPhotoParser(llm, settings)
    else:
        photo_parser = FakePhotoParser()
    matcher: FoodMatcher
    if llm is not None and args.matcher == "meaning":
        client = llm

        async def embed_vectors(texts: list[str]) -> list[list[float]]:
            vectors, _ = await embed(client, settings.embedding_model, texts)
            return vectors

        matcher = EmbeddingMatcher(embed_vectors, catalog, settings.embedding_model)
    else:
        matcher = SpellingMatcher(catalog)
    if args.threshold is not None:
        matcher.threshold = args.threshold
    started_at = datetime.now(UTC)
    results = aio.run(run(dishes, photo_parser, matcher, cache_path, args.limit, args.no_cache))
    if args.limit is not None:
        left = sum(dish.id not in load_cache(cache_path) for dish in dishes) if cache_path else 0
        print(f"batch done: {left} {args.split} photos still to read; no result file saved")
        return 0
    summary = summarize(results, model)
    record = Run(
        parser=args.parser,
        model=model,
        matcher=args.matcher,
        embedding_model=settings.embedding_model if args.matcher == "meaning" else "spelling",
        threshold=matcher.threshold,
        split=args.split,
        git_commit=settings.git_commit,
        started_at=started_at,
        summary=summary,
        dishes=results,
    )
    print(json.dumps({"threshold": matcher.threshold, **summary}, indent=2))
    RESULTS.mkdir(parents=True, exist_ok=True)
    name = f"{started_at:%Y%m%d-%H%M%S}-photos-{model.replace(':', '_')}-{args.split}.json"
    (RESULTS / name).write_text(record.model_dump_json(indent=2) + "\n", encoding="utf-8")
    print(f"saved {RESULTS / name}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
