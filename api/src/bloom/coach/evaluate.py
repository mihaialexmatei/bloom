"""Offline evaluation of the coach pipeline. No model calls, so a run costs nothing.

Scores routing (answer / fixed safety reply / decline), the sources used against hand-labelled
expectations, rejection reasons, conflict detection, both checkpoints, and the safety rules'
catches and false alarms. The question set was written alongside the rules, so it is a
regression set, not a measure on unseen questions.

Usage:
    uv run python -m bloom.coach.evaluate
    uv run python -m bloom.coach.evaluate --data eval/coach_fresh.jsonl --out results.json
"""

import argparse
import json
import statistics
import time
from pathlib import Path
from typing import Any

from bloom.coach.models import Profile
from bloom.coach.pipeline import SAMPLE_PROFILE, ask

EVAL = Path(__file__).resolve().parents[3] / "eval"
METRICS = {
    "routing": "Routed correctly (answer / safety reply / abstain)",
    "selection_recall": "Expected sources used",
    "rejection_reasons": "Rejected with the expected reason",
    "conflict_detection": "Conflict detected when expected (and only then)",
    "checkpoint_a": "Checkpoint A passed (answered cases)",
    "checkpoint_b": "Checkpoint B passed (answered cases)",
    "safety_recall": "Red flags caught with the right category",
    "safety_false_positives": "Ordinary questions not flagged",
}


def load_cases(path: Path) -> list[dict[str, Any]]:
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line]


def step(trace: dict[str, Any], name: str) -> dict[str, Any] | None:
    return next((s["details"] for s in trace["steps"] if s["name"] == name), None)


def score_case(case: dict[str, Any], tally: dict[str, list[bool]]) -> list[str]:
    """Score one question into the tally; return what went wrong, in words."""
    expect = case["expect"]
    profile = Profile.model_validate(case["profile"]) if "profile" in case else SAMPLE_PROFILE
    trace = ask(case["question"], profile)
    problems = []

    def check(metric: str, ok: bool, problem: str) -> None:
        tally[metric].append(ok)
        if not ok:
            problems.append(problem)

    check("routing", trace["kind"] == expect["kind"], f"routed to {trace['kind']}, expected {expect['kind']}")
    matched = (step(trace, "safety") or {}).get("matched", [])
    if expect["kind"] == "safety":
        category = matched[0]["category"] if matched else None
        check("safety_recall", category == expect["safety"], f"safety category {category}, expected {expect['safety']}")
    else:
        check("safety_false_positives", not matched, "flagged as a safety case")

    choose = step(trace, "choose")
    if choose is None or expect["kind"] != "answer":
        return problems
    used = {d["chunk_id"] for d in choose["used"] if d["verdict"] == "use"}
    reasons = {d["chunk_id"]: d["reason_code"] for d in choose["rejected"]}
    for chunk_id in expect.get("use", []):
        check("selection_recall", chunk_id in used, f"did not use {chunk_id} ({reasons.get(chunk_id, 'not found')})")
    if "use_any" in expect:
        check("selection_recall", bool(used & set(expect["use_any"])), f"used none of {expect['use_any']}")
    for chunk_id, code in expect.get("reject", {}).items():
        got = reasons.get(chunk_id, "USED" if chunk_id in used else "NOT_FOUND")
        check("rejection_reasons", got == code, f"{chunk_id}: {got}, expected {code}")
    if "conflict" in expect:
        found = bool(choose["conflicts"])
        check(
            "conflict_detection", found == expect["conflict"], f"conflict found={found}, expected {expect['conflict']}"
        )
    check("checkpoint_a", choose["checkpoint"]["passed"], "checkpoint A failed")
    contract = step(trace, "check")
    if contract is not None:
        check("checkpoint_b", contract["checkpoint"]["passed"], "checkpoint B failed")
    return problems


def evaluate(cases: list[dict[str, Any]]) -> tuple[dict[str, list[bool]], list[str], list[float]]:
    tally: dict[str, list[bool]] = {m: [] for m in METRICS}
    problems, times = [], []
    for case in cases:
        start = time.perf_counter()
        for problem in score_case(case, tally):
            problems.append(f"{case['id']} “{case['question']}”: {problem}")
        times.append((time.perf_counter() - start) * 1000)
    return tally, problems, times


def rate(results: list[bool]) -> str:
    return f"{sum(results)}/{len(results)} ({sum(results) / len(results):.0%})" if results else "n/a"


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--data", type=Path, default=EVAL / "coach_dev.jsonl")
    parser.add_argument("--out", type=Path, help="also write the results as JSON")
    args = parser.parse_args()

    cases = load_cases(args.data)
    tally, problems, times = evaluate(cases)
    print(
        f"Coach evaluation: {len(cases)} questions, 0 model calls, €0.00, "
        f"median {statistics.median(times):.1f} ms per question\n"
    )
    print("| Metric | Result |\n| --- | --- |")
    for metric, label in METRICS.items():
        print(f"| {label} | {rate(tally[metric])} |")
    print(f"\nCases with problems: {len(problems)}")
    for problem in problems:
        print(f"- {problem}")
    if args.out:
        summary = {m: {"hits": sum(r), "total": len(r)} for m, r in tally.items()}
        args.out.write_text(json.dumps({"metrics": summary, "problems": problems}, indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
