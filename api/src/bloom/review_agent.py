"""The weekly review agent (UC7): read the week through tools, draft a review, let code check it.

`fake` calls the tools in a fixed order and writes the review from templates and rules, without a
model. `model` (LlmReviewAgent, Task 5) lets the chat model choose the tools, drafts with it and
retries once when the checks fail. Either way every tool call, the facts, the draft and the
checks are trace steps, holding ids and numbers only.
"""

import time
from collections.abc import Awaitable, Callable, Sequence
from dataclasses import dataclass, field
from typing import Any, Protocol
from uuid import UUID

from bloom.coach import Phase
from bloom.goal_planner import SearchFn, timed
from bloom.meal_trace import LogStep
from bloom.review_checks import check_draft, keep_passing, summary_failed
from bloom.review_facts import cycle_facts, trace_facts, trace_id_of
from bloom.review_models import CheckResult, Fact, Idea, ReviewDraft

MAX_TOOL_CALLS = 8
MAX_DRAFTS = 2
MAX_IDEAS = 3
SUMMARY_SENTENCES_MAX = 4

FactsFn = Callable[[], Awaitable[list[Fact]]]

SESSIONS_TOOL = "get_week_sessions"
INTAKE_TOOL = "get_intake_summary"
GOALS_TOOL = "get_goal_progress"
CYCLE_TOOL = "get_cycle_phase"
SEARCH_TOOL = "search_guidelines"

TOOL_SUMMARIES = {
    SESSIONS_TOOL: "Read the week's gym workouts and sport.",
    INTAKE_TOOL: "Read the week's logged meals.",
    GOALS_TOOL: "Read how the goals went this week.",
    CYCLE_TOOL: "Read the cycle phase the phone sent.",
    SEARCH_TOOL: "Searched the guidelines.",
}
# The food groups an idea may suggest, with words a student would use.
FOOD_IDEAS = {
    "vegetables": "vegetables",
    "fruit": "a piece of fruit",
    "legumes": "beans, lentils or chickpeas",
}
EMPTY_SUMMARY = "A quiet week in Bloom. Nothing was logged, and that's fine."


@dataclass
class ReviewTools:
    """The read-only tools of one review, already scoped to the student and the week."""

    sessions: FactsFn
    intake: FactsFn
    goals: FactsFn
    search: SearchFn
    # Only set when the phone sent a phase; otherwise the cycle tool doesn't exist.
    cycle_phase: Phase | None = None


@dataclass
class ReviewResult:
    draft: ReviewDraft
    facts: list[Fact]
    sources: list[dict[str, Any]] = field(default_factory=list)
    trace: list[LogStep] = field(default_factory=list)
    fallback: bool = False


class ReviewAgent(Protocol):
    async def review(self, tools: ReviewTools) -> ReviewResult: ...


async def call_fact_tool(tools: ReviewTools, name: str) -> list[Fact]:
    """Run one of the fact tools by its name; the cycle tool only when a phase was sent."""
    match name:
        case "get_week_sessions":
            return await tools.sessions()
        case "get_intake_summary":
            return await tools.intake()
        case "get_goal_progress":
            return await tools.goals()
        case "get_cycle_phase" if tools.cycle_phase is not None:
            return cycle_facts(tools.cycle_phase)
    raise KeyError(name)


def trace_args(name: str, args: dict[str, Any]) -> dict[str, Any]:
    """A tool's arguments as the trace may hold them: a search query only by its length."""
    if name == SEARCH_TOOL:
        return {"query_chars": len(str(args.get("query", "")))}
    return {}


def trace_label(label: str, known: set[str]) -> str:
    """A cited label for the trace: a label the agent was given, never free text."""
    return trace_id_of(label) if label in known else "unknown"


def tool_step(name: str, args: dict[str, Any], facts: Sequence[Fact], started: float) -> LogStep:
    detail = {"tool": name, "args": trace_args(name, args), "facts": trace_facts(facts)}
    return timed("tool", TOOL_SUMMARIES.get(name, f"Called {name}."), detail, started)


def facts_step(facts: Sequence[Fact], started: float) -> LogStep:
    summary = f"{len(facts)} facts, all computed in code from the logs."
    return timed("facts", summary, {"facts": trace_facts(facts)}, started)


def draft_step(
    draft: ReviewDraft, source: str, started: float, known: set[str], usage: Any = None
) -> LogStep:
    """`known` holds the guideline labels and fact ids the agent was given."""
    # The words stay out of the trace: they can hold goal titles and exercise names.
    detail = {
        "source": source,
        "ideas": [
            {"kind": i.kind, "area": i.area, "source_label": trace_label(i.source_label, known)}
            for i in draft.ideas
        ],
        "summary_chars": len(draft.summary),
    }
    summary = f"Drafted a summary and {len(draft.ideas)} idea(s) ({source})."
    return timed("draft", summary, detail, started, usage)


def check_step(results: Sequence[CheckResult], attempt: int, started: float) -> LogStep:
    if results:
        checks = ", ".join(sorted({r.check for r in results}))
        summary = f"Draft {attempt} sent back by the checks: {checks}."
    else:
        summary = f"Draft {attempt} passed every check."
    detail = {"attempt": attempt, "results": [r.model_dump() for r in results]}
    return timed("check", summary, detail, started)


def _value(facts: Sequence[Fact], fact_id: str) -> float:
    found = next((f.value for f in facts if f.id == fact_id), 0)
    return found if isinstance(found, int | float) else 0


def _plural(count: float, word: str) -> str:
    return f"{count:g} {word}{'' if count == 1 else 's'}"


def _is_empty(facts: Sequence[Fact]) -> bool:
    counted = ("gym.workouts", "sport.sessions", "meals.days_logged", "goals.active")
    return all(_value(facts, fact_id) == 0 for fact_id in counted)


def template_summary(facts: Sequence[Fact]) -> str:
    """A kind summary written by code, with numbers from the facts only."""
    if _is_empty(facts):
        return EMPTY_SUMMARY
    parts = []
    if workouts := _value(facts, "gym.workouts"):
        parts.append(_plural(workouts, "gym workout"))
    if minutes := _value(facts, "sport.minutes"):
        parts.append(f"{minutes:g} minutes of sport")
    if days := _value(facts, "meals.days_logged"):
        parts.append(f"meals on {_plural(days, 'day')}")
    sentences = []
    if parts:
        listed = parts[0] if len(parts) == 1 else f"{', '.join(parts[:-1])} and {parts[-1]}"
        sentences.append(f"This week you logged {listed}.")
    active, met = _value(facts, "goals.active"), _value(facts, "goals.met")
    if active == 1:
        sentences.append(
            "Your goal met this week's step." if met else "Your goal is still on its way."
        )
    elif active > 1:
        sentences.append(f"{met:g} of your {active:g} goals met this week's step.")
    if _value(facts, "gym.pain"):
        sentences.append("You logged pain during a workout, so go gently.")
    elif any(f.id.startswith("gym.hard_in_a_row.") for f in facts):
        sentences.append("Some lifts felt hard twice in a row, so next week can be lighter.")
    return " ".join(sentences[:SUMMARY_SENTENCES_MAX])


def rule_ideas(facts: Sequence[Fact]) -> list[Idea]:
    """At most three ideas by rule, each citing the fact it rests on."""
    ideas: list[Idea] = []
    if _is_empty(facts):
        return [
            Idea(
                kind="keep",
                area="food",
                text="If you like, log one meal next week so Bloom can look back on it with you.",
                source_label="meals.days_logged",
            )
        ]
    if _value(facts, "gym.pain"):
        ideas.append(
            Idea(
                kind="rest",
                area="gym",
                text="Go lighter on the exercise that hurt, and talk to your GP if it keeps"
                " hurting.",
                source_label="gym.pain",
            )
        )
    for fact in facts:
        if fact.id.startswith("gym.hard_in_a_row."):
            name = fact.label.split(":")[0]
            ideas.append(
                Idea(
                    kind="lighter",
                    area="gym",
                    text=f"Keep {name} at the same weight next week, or take one set off."[:160],
                    exercise_key=fact.id.removeprefix("gym.hard_in_a_row."),
                    source_label=fact.id,
                )
            )
            break
    for fact in facts:
        if fact.id.startswith("goal.") and fact.id.endswith(".done"):
            needed = _value(facts, fact.id.removesuffix(".done") + ".needed")
            if needed and _value(facts, fact.id) >= needed:
                ideas.append(
                    Idea(
                        kind="keep",
                        area="goal",
                        text="This goal met its step. Keep it as it is; the Sunday check-in"
                        " moves it up when it feels easy.",
                        goal_id=UUID(fact.id.split(".")[1]),
                        source_label=fact.id,
                    )
                )
                break
    if _value(facts, "meals.days_logged") >= 3:
        group = min(FOOD_IDEAS, key=lambda g: _value(facts, f"meals.group_days.{g}"))
        ideas.append(
            Idea(
                kind="food",
                area="food",
                text=f"Try {FOOD_IDEAS[group]} in a meal on one more day.",
                source_label=f"meals.group_days.{group}",
            )
        )
    return ideas[:MAX_IDEAS]


def finish(
    draft: ReviewDraft, results: Sequence[CheckResult], facts: Sequence[Fact]
) -> tuple[ReviewDraft, bool]:
    """What may be shown after the last check: failing ideas dropped, a failing summary replaced."""
    if not results:
        return draft, False
    kept = keep_passing(draft, results)
    if summary_failed(results):
        kept = ReviewDraft(summary=template_summary(facts), ideas=kept.ideas)
    return kept, True


class FakeReviewAgent:
    """The tools in a fixed order, a template summary and rule ideas: no model, no search."""

    async def review(self, tools: ReviewTools) -> ReviewResult:
        trace: list[LogStep] = []
        facts: list[Fact] = []
        names = [SESSIONS_TOOL, INTAKE_TOOL, GOALS_TOOL]
        if tools.cycle_phase is not None:
            names.append(CYCLE_TOOL)
        for name in names:
            started = time.perf_counter()
            found = await call_fact_tool(tools, name)
            facts += found
            trace.append(tool_step(name, {}, found, started))
        trace.append(facts_step(facts, time.perf_counter()))
        started = time.perf_counter()
        draft = ReviewDraft(summary=template_summary(facts), ideas=rule_ideas(facts))
        trace.append(draft_step(draft, "template", started, {f.id for f in facts}))
        started = time.perf_counter()
        results = check_draft(draft, facts, set())
        trace.append(check_step(results, 1, started))
        shown, fallback = finish(draft, results, facts)
        if fallback:
            detail = {"reason": "checks", "ideas_dropped": len(draft.ideas) - len(shown.ideas)}
            trace.append(timed("fallback", "Kept only what passed the checks.", detail, started))
        return ReviewResult(draft=shown, facts=facts, trace=trace, fallback=fallback)
