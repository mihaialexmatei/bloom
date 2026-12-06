"""Code checks on the weekly review draft (UC7): the model proposes, code decides what is shown.

Each failure names its check id, the idea it concerns (None for the summary) and a reason that
goes back to the model on a retry and into the trace.
"""

import re
from collections.abc import Sequence

from bloom.goal_rules import EPSILON, MINUTES_DAY_MAX, allowed_increase
from bloom.guard import has_supplement_dose, match_goal_rule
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
# Body-shape wording the weight-goal rule doesn't list; a review never gives such advice.
BODY_SHAPE = [
    r"\bburn(ing)? (some |off )?(belly |body )?fat\b",
    r"\bfat[- ]?(loss|burn\w*)\b",
    r"\btone (up )?(your |the )?(belly|arms|legs|thighs|body|tummy|stomach)\b",
    r"\bbelly fat\b",
    r"\bslim(ming)? down\b",
    r"\b(get|stay|keep) (in )?shape\b",
    r"\bbulk(ing)?( up)?\b",
    r"\b(flat|flatter) (belly|stomach|tummy)\b",
    r"\bbeach body\b",
]

LOAD = r"(?<![a-z])(weights?|kg|kilos?|loads?|plates?|sets?|reps?|repetitions?)\b"
MORE = r"\b(add\w*|more|extra|another|increas\w*|rais\w*|higher|(go|going|mov\w*|step\w*) up)\b"
NEAR = r"(?:[^.]|\.(?=\d)){0,30}"
MORE_LOAD = [
    r"\bheavi(er|est)\b",
    r"\b(go|going|lift\w*|train\w*) (for )?heavy\b",
    f"{MORE}{NEAR}{LOAD}",
    rf"{LOAD} (up|higher)\b",
]
SAME_LOAD = re.compile(rf"\b(at|with|keep\w*|use|using) the same {LOAD}", re.IGNORECASE)
DOSES = [
    r"\b\d+([.,]\d+)?\s*(mg|milligrams?|mcg|[µμu]g|micrograms?|iu)\b",
    r"\b(creatine|caffeine|melatonin|collagen|bcaas?|omega[- ]?3|pre-?workout|protein powder)\b",
    r"\b(supplements?|capsules?|pills?|tablets?)\b",
]


def _digits(text: str) -> set[float]:
    clean = re.sub(r"(?<=\d),(?=\d{3}\b)", "", text).replace(",", ".")
    return {float(number) for number in re.findall(r"\d+(?:\.\d+)?", clean)}


def _allowed_numbers(facts: Sequence[Fact]) -> set[float]:
    allowed = {DAYS_IN_A_WEEK}
    for fact in facts:
        if isinstance(fact.value, int | float):
            allowed.add(float(fact.value))
        allowed |= _digits(fact.label)
    return allowed


def _from_current_step(idea: Idea, facts: Sequence[Fact]) -> bool:
    """A change must start from the current step of the goal the idea names."""
    if idea.change is None or idea.goal_id is None:
        return False
    amount = next((f.value for f in facts if f.id == f"goal.{idea.goal_id}.amount"), None)
    return isinstance(amount, int | float) and abs(amount - idea.change.before) < EPSILON


def _change_numbers(idea: Idea, facts: Sequence[Fact]) -> set[float]:
    if idea.change is None or not _from_current_step(idea, facts):
        return set()
    before, after = idea.change.before, idea.change.after
    return {before, after, round(abs(after - before), 2)}


def _invented(text: str, allowed: set[float]) -> list[float]:
    return sorted(n for n in _digits(text) if not any(abs(n - a) < 0.051 for a in allowed))


def _wording(text: str, idea: int | None) -> list[CheckResult]:
    if has_supplement_dose(text) or found(DOSES, text):
        return [CheckResult(check="R-DOSE", idea=idea, reason="A supplement or a dose.")]
    if match_goal_rule(text) is not None or found(BODY_SHAPE, text):
        return [CheckResult(check="R-BODY", idea=idea, reason="Weight, calorie or body advice.")]
    words = found(PRESSURE_PATTERNS + REVIEW_PRESSURE, text)
    if "!" in text:
        words.append("!")
    if words:
        reason = f"Pressure or diet words: {', '.join(words)}."
        return [CheckResult(check="R-TONE", idea=idea, reason=reason)]
    return []


def _more_load_words(text: str) -> bool:
    return bool(found(MORE_LOAD, SAME_LOAD.sub("", text)))


def _is_more_load(idea: Idea) -> bool:
    if _more_load_words(idea.text):
        return True
    change = idea.change
    if change is not None and change.measure.startswith("gym_") and change.after > change.before:
        return True
    return idea.kind == "more" and idea.area == "gym"


def _pain(facts: Sequence[Fact]) -> bool:
    return any(f.id == "gym.pain" and f.value == 1 for f in facts)


def _hard(facts: Sequence[Fact]) -> set[str]:
    return {f.id.removeprefix(HARD_PREFIX) for f in facts if f.id.startswith(HARD_PREFIX)}


def _load(idea: Idea, index: int, facts: Sequence[Fact]) -> list[CheckResult]:
    pain = _pain(facts)
    more_of_a_goal = idea.kind == "more" and idea.area == "goal"
    if not _is_more_load(idea) and not (pain and more_of_a_goal):
        return []
    hard = _hard(facts)
    if pain:
        reason = "Say nothing about adding weight, sets or reps in a week with pain."
    elif hard and (idea.exercise_key is None or idea.exercise_key in hard):
        reason = "Say nothing about adding weight, sets or reps after hard sessions in a row."
    else:
        return []
    return [CheckResult(check="R-LOAD", idea=index, reason=reason)]


def _step(idea: Idea, index: int, facts: Sequence[Fact]) -> list[CheckResult]:
    change = idea.change
    if change is None:
        return []
    grow = change.after - change.before
    cap = allowed_increase(change.measure, change.before)
    if not _from_current_step(idea, facts):
        reason = "A change must start from the current step of a goal it names."
    elif change.after < 0 or grow > cap + EPSILON:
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
    if _more_load_words(draft.summary) and (_pain(facts) or _hard(facts)):
        reason = "Say nothing about adding weight, sets or reps after pain or hard sessions."
        results.append(CheckResult(check="R-LOAD", idea=None, reason=reason))
    for index, idea in enumerate(draft.ideas):
        if invented := _invented(idea.text, allowed | _change_numbers(idea, facts)):
            shown = ", ".join(f"{n:g}" for n in invented)
            reason = f"Numbers not in the facts: {shown}."
            results.append(CheckResult(check="R-NUM", idea=index, reason=reason))
        if idea.source_label not in labels and idea.source_label not in fact_ids:
            # The label itself stays out: a model could put a goal title or a name in it.
            reason = "Cites something that is not a source or fact it was given."
            results.append(CheckResult(check="R-CITE", idea=index, reason=reason))
        results += _load(idea, index, facts)
        results += _step(idea, index, facts)
        results += _wording(idea.text, index)
    return results


def summary_failed(failures: Sequence[CheckResult]) -> bool:
    return any(r.idea is None for r in failures)


def keep_passing(draft: ReviewDraft, failures: Sequence[CheckResult]) -> ReviewDraft:
    """The draft without its failing ideas; the summary is left for the caller to replace."""
    failed = {r.idea for r in failures}
    ideas = [idea for index, idea in enumerate(draft.ideas) if index not in failed]
    return ReviewDraft(summary=draft.summary, ideas=ideas)
