"""The weekly review agent (UC7): read the week through tools, draft a review, let code check it.

`fake` calls the tools in a fixed order and writes the review from templates and rules, without a
model. `model` (LlmReviewAgent, Task 5) lets the chat model choose the tools, drafts with it and
retries once when the checks fail. Either way every tool call, the facts, the draft and the
checks are trace steps, holding ids and numbers only.
"""

import asyncio
import json
import logging
import time
from collections.abc import Awaitable, Callable, Sequence
from dataclasses import dataclass, field, replace
from textwrap import shorten
from typing import Annotated, Any, Protocol
from uuid import UUID

from openai import AsyncOpenAI, OpenAIError
from pydantic import BaseModel, StringConstraints, ValidationError

from bloom import prompts
from bloom.coach import (
    Phase,
    Usage,
    call_model_messages,
    call_tools,
    defuse,
    document_block,
    source,
)
from bloom.errors import BloomError, ModelError
from bloom.goal_planner import SearchFn, sum_usage, timed
from bloom.meal_trace import LogStep
from bloom.review_checks import check_draft, keep_passing, summary_failed
from bloom.review_facts import cycle_facts, trace_facts, trace_id_of
from bloom.review_models import Change, CheckResult, Fact, Idea, IdeaArea, IdeaKind, ReviewDraft
from bloom.search import Candidate
from bloom.settings import Settings

log = logging.getLogger(__name__)

MAX_TOOL_CALLS = 8
MAX_DRAFTS = 2
MAX_IDEAS = 3
SUMMARY_SENTENCES_MAX = 4
PASSAGES_PER_SEARCH = 4
# The browser waits 60 seconds for a review.
MODEL_SECONDS = 45

FactsFn = Callable[[], Awaitable[list[Fact]]]

SESSIONS_TOOL = "get_week_sessions"
INTAKE_TOOL = "get_intake_summary"
GOALS_TOOL = "get_goal_progress"
CYCLE_TOOL = "get_cycle_phase"
SEARCH_TOOL = "search_guidelines"
UNKNOWN_TOOL = "unknown"

TOOL_SUMMARIES = {
    SESSIONS_TOOL: "Read the week's gym workouts and sport.",
    INTAKE_TOOL: "Read the week's logged meals.",
    GOALS_TOOL: "Read how the goals went this week.",
    CYCLE_TOOL: "Read the cycle phase the phone sent.",
    SEARCH_TOOL: "Searched the guidelines.",
    UNKNOWN_TOOL: "Asked for a tool that doesn't exist.",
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


def tool_step(
    name: str,
    args: dict[str, Any],
    facts: Sequence[Fact],
    started: float,
    usage: Usage | None = None,
    sources: Sequence[dict[str, Any]] = (),
) -> LogStep:
    detail: dict[str, Any] = {
        "tool": name,
        "args": trace_args(name, args),
        "facts": trace_facts(facts),
    }
    if sources:
        detail["sources"] = list(sources)
    return timed("tool", TOOL_SUMMARIES.get(name, f"Called {name}."), detail, started, usage)


def facts_step(facts: Sequence[Fact], started: float, usage: Usage | None = None) -> LogStep:
    summary = f"{len(facts)} facts, all computed in code from the logs."
    return timed("facts", summary, {"facts": trace_facts(facts)}, started, usage)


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


def fallback_step(draft: ReviewDraft, shown: ReviewDraft, started: float) -> LogStep:
    detail = {"reason": "checks", "ideas_dropped": len(draft.ideas) - len(shown.ideas)}
    return timed("fallback", "Kept only what passed the checks.", detail, started)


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
            trace.append(fallback_step(draft, shown, started))
        return ReviewResult(draft=shown, facts=facts, trace=trace, fallback=fallback)


class WrittenIdea(BaseModel):
    kind: IdeaKind
    area: IdeaArea
    text: str
    goal_id: str | None
    exercise_key: str | None
    change: Change | None
    source_label: str


class WrittenReview(BaseModel):
    summary: str
    ideas: list[WrittenIdea]


class SearchArgs(BaseModel):
    query: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=300)]


def draft_from(written: WrittenReview, facts: Sequence[Fact]) -> ReviewDraft:
    known = {fact.id for fact in facts}
    ideas = [
        Idea(
            kind=idea.kind,
            area=idea.area,
            text=text,
            goal_id=UUID(idea.goal_id) if f"goal.{idea.goal_id}.done" in known else None,
            exercise_key=(
                idea.exercise_key if f"gym.hard_in_a_row.{idea.exercise_key}" in known else None
            ),
            change=idea.change,
            source_label=idea.source_label,
        )
        for idea in written.ideas
        if (text := shorten(idea.text, 160, placeholder="…"))
    ]
    summary = shorten(written.summary, 600, placeholder="…") or template_summary(facts)
    return ReviewDraft(summary=summary, ideas=ideas[:MAX_IDEAS])


def tool_definitions(tools: ReviewTools) -> list[dict[str, Any]]:
    described = {
        SESSIONS_TOOL: "The week's gym workouts and sport, with hard sessions and pain.",
        INTAKE_TOOL: "The days with a logged meal, protein a day and food groups of the week.",
        GOALS_TOOL: "The student's goals and how far each one got this week.",
        SEARCH_TOOL: "Passages from health guidelines about one topic.",
    }
    if tools.cycle_phase is not None:
        described[CYCLE_TOOL] = "The menstrual cycle phase the student chose to share."
    nothing = {"type": "object", "properties": {}, "additionalProperties": False}
    query = {
        "type": "object",
        "properties": {"query": {"type": "string"}},
        "required": ["query"],
        "additionalProperties": False,
    }
    return [
        {
            "type": "function",
            "function": {
                "name": name,
                "description": description,
                "parameters": query if name == SEARCH_TOOL else nothing,
            },
        }
        for name, description in described.items()
    ]


@dataclass
class Reading:
    tools: ReviewTools
    facts: dict[str, Fact] = field(default_factory=dict)
    documents: dict[str, Candidate] = field(default_factory=dict)

    async def call(self, name: str, arguments: str) -> tuple[str, LogStep]:
        if name == SEARCH_TOOL:
            return await self.search(arguments)
        started = time.perf_counter()
        try:
            found = await self.read(name)
        except KeyError:
            error = json.dumps({"error": "There is no such tool."})
            return error, tool_step(UNKNOWN_TOOL, {}, [], started)
        reply = defuse(json.dumps([fact.model_dump() for fact in found]))
        return reply, tool_step(name, {}, found, started)

    async def read(self, name: str) -> list[Fact]:
        found = await call_fact_tool(self.tools, name)
        self.facts |= {fact.id: fact for fact in found}
        return found

    async def search(self, arguments: str) -> tuple[str, LogStep]:
        started = time.perf_counter()
        try:
            query = SearchArgs.model_validate_json(arguments).query.replace("\0", "")
        except ValidationError:
            error = json.dumps({"error": "Give one short query."})
            return error, tool_step(SEARCH_TOOL, {}, [], started)
        args = {"query": query}
        try:
            found, usage = await self.tools.search([query])
        except (OpenAIError, BloomError):
            error = json.dumps({"error": "The search didn't work."})
            return error, tool_step(SEARCH_TOOL, args, [], started)
        hits = {self.label(hit): hit for hit in found[:PASSAGES_PER_SEARCH]}
        blocks = [document_block(label, hit) for label, hit in hits.items()]
        sources = [source(label, hit) for label, hit in hits.items()]
        step = tool_step(SEARCH_TOOL, args, [], started, usage, sources)
        return "\n\n".join(blocks) or "No passages found.", step

    def label(self, hit: Candidate) -> str:
        for label, known in self.documents.items():
            if known.chunk_id == hit.chunk_id:
                return label
        label = f"S{len(self.documents) + 1}"
        self.documents[label] = hit
        return label


def failure_line(result: CheckResult) -> str:
    where = "summary" if result.idea is None else f"idea {result.idea + 1}"
    return f"- {where}: {result.reason}"


class LlmReviewAgent:
    def __init__(self, llm: AsyncOpenAI, settings: Settings) -> None:
        self.llm = llm
        self.settings = settings

    async def review(self, tools: ReviewTools) -> ReviewResult:
        trace: list[LogStep] = []
        try:
            async with asyncio.timeout(MODEL_SECONDS):
                return await self.write(tools, trace)
        except (ModelError, TimeoutError) as error:
            log.warning("weekly review written by rules: %s", error or "too slow")
        summary = "The model gave no answer, so Bloom wrote this with its rules."
        trace.append(timed("fallback", summary, {"reason": "model_error"}, time.perf_counter()))
        result = await FakeReviewAgent().review(tools)
        return replace(result, trace=trace + result.trace, fallback=True)

    async def write(self, tools: ReviewTools, trace: list[LogStep]) -> ReviewResult:
        reading = Reading(tools)
        messages: list[dict[str, Any]] = [
            {"role": "system", "content": prompts.REVIEW_SYSTEM},
            {"role": "user", "content": "Look back on my week."},
        ]
        await self.read_week(reading, messages, trace)
        facts = list(reading.facts.values())
        labels = set(reading.documents)
        ask = prompts.REVIEW_DRAFT.format(sentences=SUMMARY_SENTENCES_MAX, ideas=MAX_IDEAS)
        for attempt in range(1, MAX_DRAFTS + 1):
            messages.append({"role": "user", "content": ask})
            started = time.perf_counter()
            written, usage = await call_model_messages(
                self.llm, self.settings, "review_draft", messages, WrittenReview
            )
            draft = draft_from(written, facts)
            known = labels | reading.facts.keys()
            trace.append(draft_step(draft, "model", started, known, usage))
            started = time.perf_counter()
            results = check_draft(draft, facts, labels)
            trace.append(check_step(results, attempt, started))
            if not results:
                break
            messages.append({"role": "assistant", "content": written.model_dump_json()})
            failures = "\n".join(failure_line(result) for result in results)
            ask = prompts.REVIEW_RETRY.format(failures=failures)
        shown, fallback = finish(draft, results, facts)
        if fallback:
            trace.append(fallback_step(draft, shown, started))
        cited = {idea.source_label for idea in shown.ideas}
        sources = [source(label, d) for label, d in reading.documents.items() if label in cited]
        return ReviewResult(shown, facts, sources, trace, fallback)

    async def read_week(
        self, reading: Reading, messages: list[dict[str, Any]], trace: list[LogStep]
    ) -> None:
        started = time.perf_counter()
        usages: list[Usage] = []
        calls = 0
        try:
            while calls < MAX_TOOL_CALLS:
                message, usage = await call_tools(
                    self.llm,
                    self.settings,
                    "review_read",
                    messages,
                    tool_definitions(reading.tools),
                )
                usages.append(usage)
                if not message.tool_calls:
                    break
                messages.append(message.model_dump(include={"role", "tool_calls"}))
                for call in message.tool_calls:
                    calls += 1
                    if calls > MAX_TOOL_CALLS:
                        reply = json.dumps({"error": "No more calls. Write the review now."})
                    else:
                        function = getattr(call, "function", None)
                        name, arguments = (
                            (function.name, function.arguments) if function else (UNKNOWN_TOOL, "")
                        )
                        reply, step = await reading.call(name, arguments)
                        trace.append(step)
                    messages.append({"role": "tool", "tool_call_id": call.id, "content": reply})
            # The checks need the whole week, also what the model did not read.
            for name in (SESSIONS_TOOL, INTAKE_TOOL, GOALS_TOOL):
                await reading.read(name)
        finally:
            facts = list(reading.facts.values())
            trace.append(facts_step(facts, started, sum_usage(usages)))
