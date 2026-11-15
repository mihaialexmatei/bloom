"""Choose: the source selection policy, in code, with a reason code for every passage set aside.

Among passages that fit, prefer: (1) one tied to something said in the question, (2) a higher
tier (1 EU/BE official, 2 other official, 3 peer-reviewed position stand, 4 user-added), (3) the
narrowest population, (4) the best keyword score. Values that disagree are shown side by side,
never resolved silently. Checkpoint A re-checks the outcome against these rules.
"""

from typing import Any

from bloom.coach import sources

POLICY_VERSION = "selection-policy/1"
PRIMARY_BUDGET = 3  # passages that answer the main question
EXTRA_BUDGET = 1  # one passage of extra context
SPECIAL_GROUPS = {"exercising", "vegetarian", "pregnant", "lactating"}

FACET_LABELS = {
    "amount": "how much",
    "foods": "which foods",
    "context": "who needs more",
    "definition": "what a term means",
    "duration": "whether short bouts count",
    "timing": "how to spread it over meals",
    "limit": "how much is too much",
}
EXCLUDE_LABELS = {"pregnant": "pregnancy", "lactating": "breastfeeding"}


def describe(tags: list[str] | set[str]) -> str:
    """A population in words: ['adult', 'female', 'age-19-50'] -> 'women aged 19–50'."""
    t = set(tags)
    if not t:
        return "everyone"
    if "pregnant" in t:
        return "pregnancy"
    if "vegetarian" in t:
        return "people on a vegetarian diet"
    if t & {"female", "premenopausal", "postmenopausal"}:
        noun = "women"
    elif "male" in t:
        noun = "men"
    elif "adult" in t:
        noun = "adults"
    else:
        noun = "people"
    if "exercising" in t:
        noun += " who exercise"
    labels = {
        "premenopausal": "before menopause",
        "postmenopausal": "after menopause",
        "age-19-50": "aged 19–50",
        "age-51-plus": "aged 51 and over",
    }
    return " ".join([noun, *(label for tag, label in labels.items() if tag in t)])


def matched_population(passage: dict[str, Any], tags: list[str]) -> list[str] | None:
    """The largest of the passage's groups that fits the person, or None if none fits."""
    fits = [group for group in passage["applies_to"] if set(group) <= set(tags)]
    return max(fits, key=len) if fits else None


def decision(passage: dict[str, Any], verdict: str, code: str, reason: str) -> dict[str, Any]:
    doc = passage["doc"]
    return {
        "chunk_id": passage["id"],
        "publisher": doc["publisher"],
        "title": doc["title"],
        "year": doc["year"],
        "tier": doc["tier"],
        "url": doc["url"],
        "verdict": verdict,
        "reason_code": code,
        "reason": reason,
    }


def reject_reason(plan: dict[str, Any], passage: dict[str, Any]) -> tuple[str, str] | None:
    """Why a passage is set aside, or None when it fits."""
    doc = passage["doc"]
    if not set(passage["topics"]) & set(plan["topics"]):
        return "OFF_TOPIC", f"About {', '.join(passage['topics'])}, not {', '.join(plan['topics'])}."
    if doc["superseded_by"]:
        newer = sources.document(doc["superseded_by"])
        return "SUPERSEDED", f"Replaced by {newer['publisher']} {newer['year']}; newer guidance wins."
    excluded = [t for t in passage["excludes"] if t in plan["tags"]]
    if excluded:
        labels = " or ".join(EXCLUDE_LABELS.get(t, t) for t in excluded)
        return "WRONG_POPULATION", f"Not meant for {labels}, which applies to you."
    if matched_population(passage, plan["tags"]) is None:
        groups = " or ".join(describe(g) for g in passage["applies_to"])
        return "WRONG_POPULATION", f"Written for {groups}; that doesn't match your profile."
    if not set(passage["facets"]) & set(plan["facets"]):
        answers, asked = FACET_LABELS[passage["facets"][0]], FACET_LABELS[plan["facets"][0]]
        return "OTHER_QUESTION", f"Answers {answers}; you asked {asked}."
    return None


def select(plan: dict[str, Any], hits: list[dict[str, Any]]) -> dict[str, Any]:
    """Split the search hits into used and set-aside passages, find conflicts, run checkpoint A."""
    rejected, fitting = [], []
    for hit in hits:
        reason = reject_reason(plan, hit)
        if reason:
            rejected.append(decision(hit, "reject", *reason))
        else:
            fitting.append(hit)

    def preference(p: dict[str, Any]) -> tuple[int, int, int, float]:
        population = matched_population(p, plan["tags"]) or []
        from_question = bool(set(population) & set(plan["question_tags"]))
        return (-from_question, p["doc"]["tier"], -len(population), -p["score"])

    fitting.sort(key=preference)
    main_facet = next((f for f in plan["facets"] if any(f in p["facets"] for p in fitting)), None)
    primary = [p for p in fitting if main_facet in p["facets"]][:PRIMARY_BUDGET]
    rest = [p for p in fitting if p not in primary]
    extra = rest[:EXTRA_BUDGET]
    used = [
        {
            "passage": p,
            "role": "primary" if p in primary else "extra",
            "population": matched_population(p, plan["tags"]) or [],
        }
        for p in primary + extra
    ]
    for p in rest[EXTRA_BUDGET:]:
        why = f"Fits, but the answer keeps to {len(used)} sources to stay short."
        rejected.append(decision(p, "reject", "OVER_BUDGET", why))

    conflicts = find_conflicts(used)
    add_supports(used, rejected, conflicts)
    selection: dict[str, Any] = {"used": used, "rejected": rejected, "conflicts": conflicts}
    selection["checkpoint"] = checkpoint_a(plan, selection)
    return selection


def answering(used: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [u for u in used if u["role"] != "support"]


def find_conflicts(used: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Passages that state different values for the same quantity."""
    by_quantity: dict[str, list[dict[str, Any]]] = {}
    for u in answering(used):
        if u["passage"]["value"]:
            by_quantity.setdefault(u["passage"]["value"]["quantity"], []).append(u)
    conflicts = []
    for quantity, group in by_quantity.items():
        values = {(u["passage"]["value"]["low"], u["passage"]["value"]["high"]) for u in group}
        if len(values) < 2:
            continue
        groups = {frozenset(set(u["population"]) & SPECIAL_GROUPS) for u in group}
        if len(groups) > 1:
            kind = "scope"
            who = " vs ".join(f"{u['passage']['doc']['publisher']}: {describe(u['population'])}" for u in group)
            resolution = f"Different groups ({who}). Both apply to you, so both are shown."
        else:
            kind = "method"
            resolution = (
                "Same group, different method. The headline follows the policy order; "
                "the other value is shown, not hidden."
            )
        conflicts.append(
            {
                "quantity": quantity,
                "kind": kind,
                "values": [
                    {
                        "chunk_id": u["passage"]["id"],
                        "publisher": u["passage"]["doc"]["publisher"],
                        "low": u["passage"]["value"]["low"],
                        "high": u["passage"]["value"]["high"],
                        "unit": u["passage"]["value"]["unit"],
                    }
                    for u in group
                ],
                "resolution": resolution,
            }
        )
    return conflicts


def add_supports(used: list[dict[str, Any]], rejected: list[dict[str, Any]], conflicts: list[dict[str, Any]]) -> None:
    """Keep the passage that explains how a conflicting value was set, so the answer can cite it."""
    in_conflict = {v["chunk_id"] for c in conflicts for v in c["values"]}
    have = {u["passage"]["id"] for u in used}
    for u in list(used):
        note = u["passage"]["method_note"]
        if u["passage"]["id"] in in_conflict and note and note.get("chunk") and note["chunk"] not in have:
            used.append({"passage": sources.passage(note["chunk"]), "role": "support", "population": []})
            have.add(note["chunk"])
            rejected[:] = [d for d in rejected if d["chunk_id"] != note["chunk"]]


def used_decisions(used: list[dict[str, Any]]) -> list[dict[str, Any]]:
    out = []
    for u in used:
        p, doc = u["passage"], u["passage"]["doc"]
        if u["role"] == "support":
            reason = f"Explains how {doc['publisher']} sets its value, for the comparison."
            out.append(decision(p, "support", "EXPLAINS_CONFLICT", reason))
        else:
            code = "BEST_FIT" if u["role"] == "primary" else "ADDS_CONTEXT"
            reason = f"Fits {describe(u['population'])}; tier {doc['tier']}, {doc['jurisdiction']}."
            out.append(decision(p, "use", code, reason))
    return out


def rule(rule_id: str, problems: list[str], ok_detail: str) -> dict[str, Any]:
    return {"id": rule_id, "passed": not problems, "detail": ", ".join(problems) or ok_detail}


def checkpoint_a(plan: dict[str, Any], selection: dict[str, Any]) -> dict[str, Any]:
    """Re-check the selection against the policy, independently of how it was made."""
    used = answering(selection["used"])
    shown = {c["quantity"] for c in selection["conflicts"]}
    rules = [
        rule("A1.has-source", [] if used else ["no passage fits"], f"{len(used)} passage(s) used."),
        rule(
            "A2.no-superseded",
            [u["passage"]["id"] for u in selection["used"] if u["passage"]["doc"]["superseded_by"]],
            "No superseded guidance used.",
        ),
        rule(
            "A3.population-fits",
            [
                u["passage"]["id"]
                for u in used
                if matched_population(u["passage"], plan["tags"]) is None
                or set(u["passage"]["excludes"]) & set(plan["tags"])
            ],
            "Every used passage fits the profile.",
        ),
        rule(
            "A4.on-topic",
            [u["passage"]["id"] for u in used if not set(u["passage"]["topics"]) & set(plan["topics"])],
            "Every used passage is on topic.",
        ),
        rule(
            "A5.conflicts-shown",
            [c["quantity"] for c in find_conflicts(used) if c["quantity"] not in shown],
            f"{len(selection['conflicts'])} conflict(s), all shown.",
        ),
        rule(
            "A6.no-lone-user-source",
            [
                u["passage"]["id"]
                for u in used
                if u["passage"]["doc"]["tier"] == 4 and not any(o["passage"]["doc"]["tier"] < 4 for o in used)
            ],
            "No claim rests on a user-added source alone.",
        ),
    ]
    return {"name": "A: selection policy", "passed": all(r["passed"] for r in rules), "rules": rules}
