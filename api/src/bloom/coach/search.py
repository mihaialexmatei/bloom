"""Look up: keyword search (BM25) over the reviewed passages, as in Lab 04 exercise 11.

Passages are first filtered on the question's topic (a metadata filter), then ranked with
rank_bm25. Vector search and Reciprocal Rank Fusion join once an embedding model is deployed;
the trace names the method that ran.
"""

import re
from functools import cache
from typing import Any

from rank_bm25 import BM25Okapi

from bloom.coach import sources

METHOD = "topic filter, then keyword ranking (BM25)"
NOTE = "Vector search joins once the embedding model is deployed; until then only keywords rank."
SUFFIXES = ("ations", "ation", "ings", "ing", "ies", "es", "ed", "ly", "s")


def stem(word: str) -> str:
    """Strip a common English ending, so 'recommended' and 'recommendation' meet."""
    for suffix in SUFFIXES:
        if word.endswith(suffix) and len(word) - len(suffix) >= 3:
            return word[: -len(suffix)] + ("y" if suffix == "ies" else "")
    return word


def tokenize(text: str) -> list[str]:
    """Lowercase words, keeping decimals whole: '0.83 g' -> ['0.83', 'g']."""
    return [stem(w) for w in re.findall(r"\d+(?:\.\d+)?|\w+", text.lower())]


@cache
def build_index() -> tuple[list[dict[str, Any]], BM25Okapi]:
    """BM25 over each passage's text, plain-language note, topics and document title."""
    items = sources.passages()
    corpus = [tokenize(" ".join([p["text"], p["gist"], " ".join(p["topics"]), p["doc"]["title"]])) for p in items]
    return items, BM25Okapi(corpus)


def in_topic(topics: list[str]) -> int:
    items, _ = build_index()
    return sum(1 for p in items if set(p["topics"]) & set(topics))


def keyword_search(terms: list[str], topics: list[str], k: int = 15) -> list[dict[str, Any]]:
    """Passages on the given topics, best match first, with their BM25 score."""
    items, bm25 = build_index()
    query = list(dict.fromkeys(t for term in terms for t in tokenize(term)))
    scores = bm25.get_scores(query)
    hits = [
        {**p, "score": round(float(score), 3)}
        for p, score in zip(items, scores, strict=True)
        if set(p["topics"]) & set(topics) and score > 0
    ]
    hits.sort(key=lambda h: h["score"], reverse=True)
    return hits[:k]
