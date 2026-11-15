"""The coach pipeline: input guard → understand → look up → choose → answer → output contract.

Every step adds a readable entry to the trace, so the reasoning is part of the output. The
pipeline stops early when the input guard fires, the topic is outside the library, no source
fits, or a checkpoint fails.

Usage:
    uv run python -m bloom.coach.pipeline "How much iron do I need?"
"""

import argparse
import time
import uuid
from datetime import UTC, datetime
from typing import Any

from bloom.coach import safety, search, sources
from bloom.coach.answer import MODE_NOTE, compose
from bloom.coach.checks import contract_check
from bloom.coach.models import Profile, Trace
from bloom.coach.policy import FACET_LABELS, POLICY_VERSION, answering, select, used_decisions
from bloom.coach.understand import understand

LIBRARY = "iron, protein, and how much to move"
CATEGORY_LABELS = {
    "self_harm": "thoughts of self-harm",
    "emergency": "possible emergency symptoms",
    "eating_concern": "signs of a difficult relationship with food",
    "supplement_dose": "a supplement dose",
}
SAMPLE_PROFILE = Profile(sex="female", age=21, weight_kg=62, trains=True)


def describe_person(profile: Profile) -> str:
    """'21-year-old woman (62 kg, trains)'."""
    noun = {"female": "woman", "male": "man"}.get(profile.sex or "", "person")
    person = f"{profile.age}-year-old {noun}" if profile.age is not None else noun
    extras = [f"{profile.weight_kg:g} kg"] if profile.weight_kg else []
    flags = {"trains": "trains", "vegetarian": "vegetarian", "pregnant": "pregnant", "lactating": "breastfeeding"}
    extras += [label for flag, label in flags.items() if getattr(profile, flag)]
    return f"{person} ({', '.join(extras)})" if extras else person


def ask(question: str, profile: Profile) -> Trace:
    steps: list[dict[str, Any]] = []
    clock = time.perf_counter()

    def add_step(name: str, title: str, summary: str, details: dict[str, Any]) -> None:
        nonlocal clock
        now = time.perf_counter()
        steps.append(
            {
                "seq": len(steps),
                "name": name,
                "title": title,
                "summary": summary,
                "details": details,
                "duration_ms": round((now - clock) * 1000, 2),
            }
        )
        clock = now

    def finish(kind: str, reply: str | None = None, answer: dict[str, Any] | None = None) -> Trace:
        return {
            "id": str(uuid.uuid4()),
            "created_at": datetime.now(UTC).isoformat(),
            "kind": kind,
            "question": question,
            "policy_version": POLICY_VERSION,
            "kb_version": sources.load()["version"],
            "model": None,
            "cost_eur": 0.0,
            "steps": steps,
            "answer": answer,
            "reply": reply,
        }

    # 1. Input guard: red flags get a fixed reply before anything else runs.
    allowed, matched, reply = safety.input_guard(question, profile.region)
    rule_count = len({rule_id for rule_id, _, _ in safety.BLOCK_PATTERNS}) + 2
    if allowed:
        summary = f"No red flags in {rule_count} rules. No model involved."
    else:
        label = CATEGORY_LABELS[matched[0]["category"]]
        summary = f"Red flag: {label}. Bloom answers with a fixed, reviewed reply."
    add_step(
        "safety",
        "Check safety",
        summary,
        {
            "rules_version": safety.RULES_VERSION,
            "rules_checked": rule_count,
            "matched": matched,
        },
    )
    if not allowed:
        return finish("safety", reply=reply)

    # 2. Understand: topic, what is asked, who it is for.
    plan = understand(question, profile)
    if plan["topics"]:
        topic = " and ".join(plan["topics"]).capitalize()
        summary = f"{topic}: {FACET_LABELS[plan['facets'][0]]}, for a {describe_person(profile)}."
    elif plan["unsupported"]:
        summary = f"About {', '.join(plan['unsupported'])}: not in the reviewed library yet."
    else:
        summary = f"Outside the reviewed library ({LIBRARY})."
    add_step("understand", "Understand", summary, plan)
    if not plan["topics"]:
        return finish(
            "abstain",
            reply=(
                f"So far my reviewed sources cover {LIBRARY}, so I'd rather not guess about this one. "
                "Try asking about one of those."
            ),
        )

    # 3. Look up: keyword search within the topic.
    hits = search.keyword_search(plan["search_terms"], plan["topics"])
    total, in_topic = len(sources.passages()), search.in_topic(plan["topics"])
    add_step(
        "search",
        "Look up",
        f"Ranked the {in_topic} passages on {' and '.join(plan['topics'])} (of {total}); {len(hits)} matched.",
        {
            "method": search.METHOD,
            "note": search.NOTE,
            "documents": len(sources.load()["documents"]),
            "passages": total,
            "in_topic": in_topic,
            "candidates": [
                {"chunk_id": h["id"], "publisher": h["doc"]["publisher"], "rank": i, "score": h["score"]}
                for i, h in enumerate(hits, start=1)
            ],
        },
    )

    # 4. Choose: the selection policy and checkpoint A.
    selection = select(plan, hits)
    used = answering(selection["used"])
    n_docs = len({u["passage"]["doc"]["id"] for u in used})
    summary = f"Using {len(used)} passage(s) from {n_docs} source(s); set aside {len(selection['rejected'])}."
    if selection["conflicts"]:
        summary += " The sources disagree, so both are shown."
    add_step(
        "choose",
        "Choose",
        summary,
        {
            "policy_version": POLICY_VERSION,
            "used": used_decisions(selection["used"]),
            "rejected": selection["rejected"],
            "conflicts": selection["conflicts"],
            "checkpoint": selection["checkpoint"],
        },
    )
    if not used:
        return finish(
            "abstain",
            reply=("I couldn't find a reviewed source that fits your question and profile, so I won't guess."),
        )
    if not selection["checkpoint"]["passed"]:
        return finish("withheld", reply="The source check failed, so I'm not showing an answer.")

    # 5. Answer: one claim per sentence, each with its quote.
    answer = compose(selection, profile)
    add_step(
        "answer",
        "Answer",
        f"{len(answer['claims'])} sentence(s), each tied to a quote. No model call.",
        {"mode": "extractive", "model": None, "note": MODE_NOTE},
    )

    # 6. Output contract (checkpoint B): withhold the answer if any check fails.
    check = contract_check(selection, answer, profile)
    if check["passed"]:
        summary = f"All {len(check['rules'])} checks passed: quotes word for word, numbers traced."
    else:
        failed = ", ".join(r["id"] for r in check["rules"] if not r["passed"])
        summary = f"Failed {failed}; the answer is withheld."
    add_step("check", "Check", summary, {"checkpoint": check})
    if not check["passed"]:
        return finish("withheld", reply="I couldn't verify this answer against its sources, so I'm not showing it.")
    return finish("answer", answer=answer)


def main() -> None:
    parser = argparse.ArgumentParser(description="Ask the coach one question and print the trace.")
    parser.add_argument("question")
    args = parser.parse_args()
    trace = ask(args.question, SAMPLE_PROFILE)
    for step in trace["steps"]:
        print(f"{step['title']:<14}{step['summary']}")
    print(f"\n{trace['answer']['text'] if trace['answer'] else trace['reply']}")


if __name__ == "__main__":
    main()
