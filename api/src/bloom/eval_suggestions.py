"""Score food suggestions: uv run python -m bloom.eval_suggestions [--matcher spelling|meaning]

Each word is not in the catalog. A case is a hit when one of its fair catalog foods is among the
matcher's top 3 (hit@3). Runs are saved in evals/results/ with the release and model they tested.
"""

import argparse
import json
from collections.abc import Sequence
from datetime import UTC, datetime
from pathlib import Path

import yaml
from pydantic import BaseModel

from bloom import aio
from bloom.food_catalog import load_catalog
from bloom.food_match import EmbeddingMatcher, FoodMatcher, Match, SpellingMatcher
from bloom.llm import PRICES_EUR_PER_MILLION, embed, make_client
from bloom.settings import Settings

EVALS = Path(__file__).resolve().parents[2] / "evals"
TEST_SET = EVALS / "suggestions_v1.yaml"
RESULTS = EVALS / "results"
ASSUMED_TOKENS_PER_TEXT = 20


class Case(BaseModel):
    word: str
    fair: list[str]


class Run(BaseModel):
    cases: int
    hit_at_3: float
    matcher: str
    model: str
    git_commit: str
    started_at: datetime
    misses: list[str]


def load_cases(path: Path = TEST_SET) -> list[Case]:
    data = yaml.safe_load(path.read_text(encoding="utf-8"))
    return [Case.model_validate(case) for case in data["cases"]]


def is_hit(case: Case, ranked: Sequence[Match]) -> bool:
    return any(match.catalog_id in case.fair for match in ranked[:3])


def score(cases: Sequence[Case], ranks: Sequence[Sequence[Match]]) -> float:
    """The share of cases with a fair food in the top 3."""
    hits = sum(is_hit(case, ranked) for case, ranked in zip(cases, ranks, strict=True))
    return hits / len(cases) if cases else 0.0


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--matcher", choices=["spelling", "meaning"], default="spelling")
    parser.add_argument("--yes-paid", action="store_true", help="allow calls that cost money")
    args = parser.parse_args(argv)
    settings = Settings()
    catalog = load_catalog()
    cases = load_cases()
    if settings.llm_provider == "azure" and args.matcher == "meaning":
        texts = len(catalog) + len(cases)
        price_in = PRICES_EUR_PER_MILLION.get(settings.embedding_model, (0.0, 0.0))[0]
        print(
            f"Estimate: {texts} embedded texts x {ASSUMED_TOKENS_PER_TEXT} tokens x {price_in} "
            f"/ 1e6 = EUR {texts * ASSUMED_TOKENS_PER_TEXT * price_in / 1e6:.4f}"
        )
        if not args.yes_paid:
            parser.error("this run would use a paid model; pass --yes-paid to allow it")
    matcher: FoodMatcher
    if args.matcher == "meaning":
        client = make_client(settings)

        async def embed_vectors(texts: list[str]) -> list[list[float]]:
            vectors, _ = await embed(client, settings.embedding_model, texts)
            return vectors

        matcher = EmbeddingMatcher(embed_vectors, catalog, settings.embedding_model)
        model = settings.embedding_model
    else:
        matcher = SpellingMatcher(catalog)
        model = "spelling"
    started_at = datetime.now(UTC)
    ranks = aio.run(matcher.rank([case.word for case in cases]))
    result = Run(
        cases=len(cases),
        hit_at_3=round(score(cases, ranks), 3),
        matcher=args.matcher,
        model=model,
        git_commit=settings.git_commit,
        started_at=started_at,
        misses=[c.word for c, r in zip(cases, ranks, strict=True) if not is_hit(c, r)],
    )
    print(json.dumps(result.model_dump(mode="json"), indent=2))
    RESULTS.mkdir(parents=True, exist_ok=True)
    name = f"{started_at:%Y%m%d-%H%M%S}-suggestions-{args.matcher}.json"
    (RESULTS / name).write_text(result.model_dump_json(indent=2) + "\n", encoding="utf-8")
    print(f"saved {RESULTS / name}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
