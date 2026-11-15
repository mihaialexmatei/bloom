"""Check: the output contract (checkpoint B), like contract_ok() in Lab 03.

Cheap, deterministic checks that run before anyone sees the answer: quotes word for word, every
number traced to a quote, a calculation or the profile, every claim cited, every conflict shown.
If one fails, the answer is withheld.
"""

from typing import Any

from bloom.coach import sources
from bloom.coach.models import Profile
from bloom.coach.policy import rule


def contract_check(selection: dict[str, Any], answer: dict[str, Any], profile: Profile) -> dict[str, Any]:
    chosen = {u["passage"]["id"] for u in selection["used"]}
    profile_numbers = sources.numbers_in(" ".join(str(n) for n in (profile.age, profile.weight_kg) if n is not None))
    not_verbatim, not_chosen, untraced, uncited = [], [], [], []

    for i, claim in enumerate(answer["claims"], start=1):
        if claim["kind"] != "caveat" and not claim["citations"]:
            uncited.append(f"claim {i}")
        traced = set(profile_numbers)
        for c in claim["citations"]:
            if sources.normalize(c["quote"]) not in sources.normalize(sources.passage(c["chunk_id"])["text"]):
                not_verbatim.append(c["chunk_id"])
            if c["chunk_id"] not in chosen:
                not_chosen.append(c["chunk_id"])
            traced |= sources.numbers_in(c["quote"])
        if claim["calculation"]:
            traced |= sources.numbers_in(claim["calculation"]["expression"])
            traced |= sources.numbers_in(claim["calculation"]["result"])
        missing = sources.numbers_in(claim["text"]) - traced
        if missing:
            untraced.append(f"claim {i}: {', '.join(sorted(missing))}")

    cited = {c["chunk_id"] for claim in answer["claims"] for c in claim["citations"]}
    quotes = sum(len(c["citations"]) for c in answer["claims"])
    rules = [
        rule("B1.quotes-verbatim", not_verbatim, f"All {quotes} quotes appear word for word."),
        rule("B2.cites-chosen-sources", not_chosen, "Every quote comes from a chosen passage."),
        rule("B3.numbers-traced", untraced, "Every number is in a quote, a calculation or the profile."),
        rule("B4.claims-cited", uncited, "Every claim except the caveat has a source."),
        rule(
            "B5.conflicts-in-answer",
            [c["quantity"] for c in selection["conflicts"] if not all(v["chunk_id"] in cited for v in c["values"])],
            "Every conflict appears in the answer.",
        ),
    ]
    return {"name": "B: answer vs sources", "passed": all(r["passed"] for r in rules), "rules": rules}
