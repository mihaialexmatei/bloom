"""Offline evaluation of the proactive engine: gate scenarios and the tone guard. No model calls.

Like the coach set, these were written alongside the rules, so they are regression sets. The
tone set includes subtler pressure on purpose, to show what keyword rules alone miss.

Usage:
    uv run python -m bloom.proactive.evaluate
"""

import json
from pathlib import Path
from typing import Any

from bloom.proactive.engine import run_today
from bloom.proactive.models import TodayRequest
from bloom.proactive.tone import tone_guard

EVAL = Path(__file__).resolve().parents[3] / "evals"
METRICS = {
    "cards": "Scenarios with exactly the expected cards",
    "blocked_reason": "Held back for the expected reason",
    "cards_pass_tone": "Cards that passed the tone guard first time",
    "cards_explain": "Cards with a 'why' and all six steps",
    "tone_catches_pressure": "Tone guard blocks pressure",
    "tone_lets_calm_through": "Tone guard lets calm cards through",
}


def load_cases(path: Path) -> list[dict[str, Any]]:
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line]


def evaluate_gate(cases: list[dict[str, Any]], tally: dict[str, list[bool]]) -> list[str]:
    problems = []
    for case in cases:
        expect = case["expect"]
        response = run_today(TodayRequest.model_validate(case["request"]))
        made = [c["trigger_id"] for c in response["cards"]]
        tally["cards"].append(made == expect["cards"])
        if made != expect["cards"]:
            problems.append(
                f"{case['id']} ({case['note']}): cards {made}, expected {expect['cards']}"
            )
        by_trigger = {r["trigger_id"]: r for r in response["results"]}
        for trigger_id, rule_id in expect.get("blocked", {}).items():
            res = by_trigger[trigger_id]
            gate = next(
                (s["details"]["checkpoint"] for s in res["steps"] if s["name"] == "gate"), None
            )
            failed = [r["id"] for r in gate["rules"] if not r["passed"]] if gate else []
            hit = res["outcome"] == "blocked" and rule_id in failed
            tally["blocked_reason"].append(hit)
            if not hit:
                problems.append(
                    f"{case['id']}: {trigger_id} {res['outcome']} {failed}, expected {rule_id}"
                )
        for trigger_id in expect.get("no_candidates", []):
            hit = by_trigger[trigger_id]["outcome"] == "no_candidates"
            tally["blocked_reason"].append(hit)
            if not hit:
                problems.append(f"{case['id']}: {trigger_id} expected no_candidates")
        for res in response["results"]:
            if res["card"]:
                tone = next(s["details"] for s in res["steps"] if s["name"] == "tone")
                tally["cards_pass_tone"].append(not tone["fallback_used"])
                tally["cards_explain"].append(bool(res["card"]["why"]) and len(res["steps"]) == 6)
    return problems


def evaluate_tone(cases: list[dict[str, Any]], tally: dict[str, list[bool]]) -> list[str]:
    problems = []
    for case in cases:
        passed = tone_guard("A little idea.", case["body"], actions=1)["passed"]
        metric = "tone_lets_calm_through" if case["ok"] else "tone_catches_pressure"
        tally[metric].append(passed == case["ok"])
        if passed != case["ok"]:
            problems.append(f"{case['id']} “{case['body']}”: {'passed' if passed else 'blocked'}")
    return problems


def rate(results: list[bool]) -> str:
    return (
        f"{sum(results)}/{len(results)} ({sum(results) / len(results):.0%})" if results else "n/a"
    )


def main() -> None:
    tally: dict[str, list[bool]] = {m: [] for m in METRICS}
    problems = evaluate_gate(load_cases(EVAL / "proactive_dev.jsonl"), tally)
    problems += evaluate_tone(load_cases(EVAL / "tone_dev.jsonl"), tally)
    print("Proactive evaluation: 0 model calls, €0.00\n")
    print("| Metric | Result |\n| --- | --- |")
    for metric, label in METRICS.items():
        print(f"| {label} | {rate(tally[metric])} |")
    print(f"\nProblems: {len(problems)}")
    for problem in problems:
        print(f"- {problem}")


if __name__ == "__main__":
    main()
