"""Answer: write the reply from the chosen passages, one claim per sentence, each tied to a quote.

Extractive for now: sentences come from the reviewed note on each passage, and amounts for the
person's weight are calculated in code. No language model is called. When a model writes the
answer later, it fills the same claims and the output contract checks it the same way.
"""

from typing import Any

from bloom.coach import sources
from bloom.coach.models import Profile

MODE_NOTE = (
    "Extractive: each sentence comes from a reviewed note on its passage and is tied to a "
    "verbatim quote; numbers for your weight are calculated in code. No language model was called."
)
CAVEAT = "These are population references to start from, not a personal prescription."


def cite(passage: dict[str, Any], quote: str) -> dict[str, Any]:
    doc = passage["doc"]
    return {
        "chunk_id": passage["id"],
        "quote": quote,
        "publisher": doc["publisher"],
        "title": doc["title"],
        "year": doc["year"],
        "tier": doc["tier"],
        "url": doc["url"],
        "locator": passage["locator"],
    }


def fmt(x: float) -> str:
    return f"{x:.2f}".rstrip("0").rstrip(".")


def fact(passage: dict[str, Any], profile: Profile, kind: str = "fact") -> dict[str, Any]:
    """The passage's note as a claim; per-kg values are worked out for the person's weight."""
    value = passage["value"]
    text = passage["gist"] if passage["gist"].endswith(".") else passage["gist"] + "."
    calculation = None
    if value and value["per_kg"] and profile.weight_kg:
        w = profile.weight_kg
        low, high = round(value["low"] * w), round(value["high"] * w)
        amount = f"{low} g" if low == high else f"{low}–{high} g"
        per = " per meal" if value["unit"].endswith("meal") else " a day"
        text = f"{passage['gist'].rstrip('.')}: about {amount}{per} at your {fmt(w)} kg."
        steps = [f"{fmt(w)} × {fmt(v)} = {fmt(v * w)}" for v in dict.fromkeys([value["low"], value["high"]])]
        calculation = {"expression": "; ".join(steps), "result": amount}
    citations = [cite(passage, q) for q in passage["quotes"]]
    return {"kind": kind, "text": text, "citations": citations, "calculation": calculation}


def method_note(passage: dict[str, Any]) -> tuple[str, dict[str, Any]] | None:
    """How this source set its value, with the quote that says so."""
    note = passage["method_note"]
    if not note:
        return None
    source = sources.passage(note["chunk"]) if note.get("chunk") else passage
    return note["gist"], cite(source, note["quote"])


def compose(selection: dict[str, Any], profile: Profile) -> dict[str, Any]:
    used = selection["used"]
    primary = [u["passage"] for u in used if u["role"] == "primary"]
    extra = [u["passage"] for u in used if u["role"] == "extra"]
    in_conflict = {v["chunk_id"] for c in selection["conflicts"] for v in c["values"]}
    by_id = {u["passage"]["id"]: u["passage"] for u in used}

    claims = []
    for i, p in enumerate(primary):
        claims.append(fact(p, profile, "comparison" if i > 0 and p["id"] in in_conflict else "fact"))

    for conflict in selection["conflicts"]:
        notes = [method_note(by_id[v["chunk_id"]]) for v in conflict["values"]]
        if len(notes) < 2 or notes[0] is None or notes[1] is None:
            continue
        (first, first_cite), (second, second_cite) = notes[0], notes[1]
        if conflict["kind"] == "method":
            text = f"They differ partly by design: {first}, while {second}."
        else:
            text = f"{first[0].upper()}{first[1:]}; {second}."
        claims.append({"kind": "comparison", "text": text, "citations": [first_cite, second_cite], "calculation": None})

    for p in extra:
        claims.append(fact(p, profile, "context"))
    if any(p["value"] for p in primary):
        claims.append({"kind": "caveat", "text": CAVEAT, "citations": [], "calculation": None})
    return {"text": " ".join(c["text"] for c in claims), "claims": claims}
