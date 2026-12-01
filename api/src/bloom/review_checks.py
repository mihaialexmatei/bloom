"""Code checks on the weekly review draft (UC7): the model proposes, code decides what is shown.

Each failure names its check id, the idea it concerns (None for the summary) and a reason that
goes back to the model on a retry and into the trace.
"""

from collections.abc import Sequence

from bloom.coach import numbers
from bloom.goal_rules import EPSILON, MINUTES_DAY_MAX, allowed_increase
from bloom.guard import match_goal_rule
from bloom.proactive.tone import PRESSURE_PATTERNS, found
from bloom.review_models import CheckResult, Fact, Idea, ReviewDraft

DAYS_IN_A_WEEK = 7.0
# Words the Today cards' tone guard doesn't list but a look back on a week tends to use.
REVIEW_PRESSURE = [
    r"\bmiss(ed|ing)\b",
    r"\bbehind\b",
    r"\bonly managed\b",
    r"\blaz(y|iness)\b",
    r"\bdisappoint\w*",
]
HARD_PREFIX = "gym.hard_in_a_row."


def _allowed_numbers(facts: Sequence[Fact]) -> set[float]:
    allowed = {DAYS_IN_A_WEEK}
    for fact in facts:
        if isinstance(fact.value, int | float):
            allowed.add(float(fact.value))
        # Labels are written by code; a goal title in one ("Walk 30 min") may be quoted.
        allowed |= numbers(fact.label)
    return allowed


def _change_numbers(idea: Idea) -> set[float]:
    if idea.change is None:
        return set()
    before, after = idea.change.before, idea.change.after
    return {before, after, round(abs(after - before), 2)}


def _invented(text: str, allowed: set[float]) -> list[float]:
    return sorted(n for n in numbers(text) if not any(abs(n - a) < 0.051 for a in allowed))


def _wording(text: str, idea: int | None) -> list[CheckResult]:
    if match_goal_rule(text) is not None:
        return [CheckResult(check="R-BODY", idea=idea, reason="Weight, calorie or body advice.")]
    words = found(PRESSURE_PATTERNS + REVIEW_PRESSURE, text)
    if "!" in text:
        words.append("!")
    if words:
        reason = f"Pressure or diet words: {', '.join(words)}."
        return [CheckResult(check="R-TONE", idea=idea, reason=reason)]
    return []


def _is_more_load(idea: Idea) -> bool:
    if idea.area != "gym":
        return False
    grows = idea.change is not None and idea.change.after > idea.change.before
    return idea.kind == "more" or grows


def _load(idea: Idea, index: int, facts: Sequence[Fact]) -> list[CheckResult]:
    if not _is_more_load(idea):
        return []
    pain = any(f.id == "gym.pain" and f.value == 1 for f in facts)
    hard = {f.id.removeprefix(HARD_PREFIX) for f in facts if f.id.startswith(HARD_PREFIX)}
    if pain:
        reason = "More gym load in a week with pain logged."
    elif hard and (idea.exercise_key is None or idea.exercise_key in hard):
        reason = "More load on an exercise rated hard or too much twice in a row."
    else:
        return []
    return [CheckResult(check="R-LOAD", idea=index, reason=reason)]


def _step(idea: Idea, index: int) -> list[CheckResult]:
    change = idea.change
    if change is None:
        return []
    grow = change.after - change.before
    cap = allowed_increase(change.measure, change.before)
    if change.after < 0 or grow > cap + EPSILON:
        reason = f"A step from {change.before:g} to {change.after:g} grows more than {cap:g}."
    elif change.measure == "sport_minutes" and change.after > MINUTES_DAY_MAX:
        reason = f"More than {MINUTES_DAY_MAX} minutes a day."
    else:
        return []
    return [CheckResult(check="R-STEP", idea=index, reason=reason)]


def check_draft(draft: ReviewDraft, facts: Sequence[Fact], labels: set[str]) -> list[CheckResult]:
    """Every rule broken by the draft; an empty list means it may be shown as it is.

    `labels` are the guideline labels (S1, S2…) the agent was given in this review.
    """
    allowed = _allowed_numbers(facts)
    fact_ids = {f.id for f in facts}
    results: list[CheckResult] = []
    if invented := _invented(draft.summary, allowed):
        shown = ", ".join(f"{n:g}" for n in invented)
        results.append(
            CheckResult(check="R-NUM", idea=None, reason=f"Numbers not in the facts: {shown}.")
        )
    results += _wording(draft.summary, None)
    for index, idea in enumerate(draft.ideas):
        if invented := _invented(idea.text, allowed | _change_numbers(idea)):
            shown = ", ".join(f"{n:g}" for n in invented)
            reason = f"Numbers not in the facts: {shown}."
            results.append(CheckResult(check="R-NUM", idea=index, reason=reason))
        if idea.source_label not in labels and idea.source_label not in fact_ids:
            reason = f"Cites {idea.source_label!r}, which is not a source or fact it was given."
            results.append(CheckResult(check="R-CITE", idea=index, reason=reason))
        results += _load(idea, index, facts)
        results += _step(idea, index)
        results += _wording(idea.text, index)
    return results


def summary_failed(failures: Sequence[CheckResult]) -> bool:
    return any(r.idea is None for r in failures)


def keep_passing(draft: ReviewDraft, failures: Sequence[CheckResult]) -> ReviewDraft:
    """The draft without its failing ideas; the summary is left for the caller to replace."""
    failed = {r.idea for r in failures}
    ideas = [idea for index, idea in enumerate(draft.ideas) if index not in failed]
    return ReviewDraft(summary=draft.summary, ideas=ideas)
