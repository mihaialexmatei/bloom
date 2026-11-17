"""The 80/20 tone guard: every card is checked before it reaches Today.

Rules only, like the regex input guard in Lab 03: no diet language, guilt or pressure, no
targets to hit, no exclamation marks, at most three sentences, exactly one action. They catch
literal phrasings, not subtle ones; a card that fails is replaced by a plain template card.
"""

import re
from typing import Any

from bloom.proactive.models import rule

TONE_VERSION = "tone/1"

PRESSURE_PATTERNS = [
    r"\bdiet\w*",
    r"\bcheat(ing)? (meal|day)\b",
    r"\bguilt\w*",
    r"\bburn (it )?off\b",
    r"\b(calories?|kcal)\b",
    r"\b(skinny|detox|clean eating|junk|bad foods?)\b",
    r"\b(earn(ed)?|deserve\w*|punish\w*)\b",
    r"\b(lose weight|weight loss|fat[- ]burn\w*)\b",
    r"\bstreaks?\b",
    r"\b(must|should|have to|need to|don'?t forget|no excuses?|failed?)\b",
]
TARGET_PATTERNS = [
    r"\b\d+\s*(kcal|calories|grams?|g|kg|steps)\b",
    r"\b\d+\s*%",
    r"\b(at least|aim for|target|goal|minimum)\b",
]


def sentences(text: str) -> int:
    return len([part for part in re.split(r"(?<=[.!?])\s+", text.strip()) if part])


def found(patterns: list[str], text: str) -> list[str]:
    return sorted(
        {m.group(0).lower() for p in patterns for m in re.finditer(p, text, re.IGNORECASE)}
    )


def tone_guard(title: str, body: str, actions: int) -> dict[str, Any]:
    text = f"{title} {body}"
    count = sentences(body)
    rules = [
        rule(
            "T1.no-pressure-words",
            found(PRESSURE_PATTERNS, text),
            "No diet, guilt or pressure words.",
        ),
        rule("T2.no-targets", found(TARGET_PATTERNS, text), "No numbers to hit."),
        rule(
            "T3.calm-punctuation",
            ["exclamation mark"] if "!" in text else [],
            "No exclamation marks.",
        ),
        rule(
            "T4.short",
            [f"{count} sentences; at most 3"] if count > 3 else [],
            f"{count} sentence(s); at most 3.",
        ),
        rule(
            "T5.one-action", [f"{actions} actions; exactly 1"] if actions != 1 else [], "1 action."
        ),
    ]
    return {"name": "Tone guard", "passed": all(r["passed"] for r in rules), "rules": rules}
