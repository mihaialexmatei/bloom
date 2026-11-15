"""The reviewed knowledge base: documents and their passages, loaded from data/sources.json.

Each passage carries what the selection policy needs: topics, what it answers (facets), who it
applies to, and the quotes that back its plain-language note. check_sources() rejects a quote
that is not word for word in its passage, so a bad edit fails the tests instead of a demo.
"""

import json
import re
from functools import cache
from pathlib import Path
from typing import Any

DATA = Path(__file__).parent / "data" / "sources.json"


def normalize(text: str) -> str:
    """Collapse whitespace, the only difference allowed between a quote and its passage."""
    return re.sub(r"\s+", " ", text).strip()


def numbers_in(text: str) -> set[str]:
    """Numbers as written, with trailing zeros dropped: '2.0' and '2' count as the same."""
    found = re.findall(r"\d+(?:\.\d+)?", text)
    return {n.rstrip("0").rstrip(".") if "." in n else n for n in found}


def check_sources(kb: dict[str, Any]) -> None:
    """Raise ValueError when a quote, note or reference does not match its passage."""
    passages = {p["id"]: p for doc in kb["documents"] for p in doc["chunks"]}
    doc_ids = {doc["id"] for doc in kb["documents"]}
    if len(passages) != sum(len(doc["chunks"]) for doc in kb["documents"]):
        raise ValueError("duplicate passage ids")
    for doc in kb["documents"]:
        if doc["superseded_by"] and doc["superseded_by"] not in doc_ids:
            raise ValueError(f"{doc['id']}: superseded_by points to unknown {doc['superseded_by']}")
        for p in doc["chunks"]:
            text = normalize(p["text"])
            for quote in p["quotes"]:
                if normalize(quote) not in text:
                    raise ValueError(f"{p['id']}: quote not found verbatim: {quote!r}")
            quoted = set().union(*(numbers_in(q) for q in p["quotes"]))
            missing = numbers_in(p["gist"]) - quoted
            if missing:
                raise ValueError(f"{p['id']}: numbers in the note are not in its quotes: {missing}")
            note = p.get("method_note")
            if note:
                target = passages.get(note.get("chunk") or p["id"])
                if target is None or normalize(note["quote"]) not in normalize(target["text"]):
                    raise ValueError(f"{p['id']}: method note quote not found verbatim")


@cache
def load() -> dict[str, Any]:
    kb: dict[str, Any] = json.loads(DATA.read_text(encoding="utf-8"))
    check_sources(kb)
    return kb


def passages() -> list[dict[str, Any]]:
    """Every passage, with its document's fields copied in under 'doc'."""
    return [{**p, "doc": doc} for doc in load()["documents"] for p in doc["chunks"]]


def passage(passage_id: str) -> dict[str, Any]:
    return next(p for p in passages() if p["id"] == passage_id)


def document(doc_id: str) -> dict[str, Any]:
    return next(d for d in load()["documents"] if d["id"] == doc_id)
