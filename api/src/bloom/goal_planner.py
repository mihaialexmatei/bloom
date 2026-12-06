"""Turn a goal in the student's own words into a ladder of small steps.

`fake` reads the goal with rules and always uses the table ladder (no model, no search). `model`
reads the goal with the chat model, searches the guidelines, drafts a cited ladder and lets code
check it (bloom.goal_rules); a draft that fails twice gives way to the table ladder. Either way the
trace says which ladder the student got and why.
"""

import re
import time
from collections.abc import Awaitable, Callable, Mapping, Sequence
from dataclasses import dataclass, field
from typing import Any, Literal, Protocol

from openai import AsyncOpenAI
from psycopg_pool import AsyncConnectionPool
from pydantic import BaseModel, ValidationError

from bloom import prompts
from bloom.coach import Context, Usage, call_model, context_prompt, defuse, documents_prompt, source
from bloom.exercise_match import OWN_PREFIX, match_exercise, own_key
from bloom.food_catalog import FoodItem
from bloom.goal_models import GoalKind, GoalSpec, GoalStep, Measure, MeasureName
from bloom.goal_rules import (
    EXTREME_GOAL_REPLY,
    FIRST_DAYS_MAX,
    check_ladder,
    first_cap,
    table_ladder,
    target_reasons,
    unit_word,
)
from bloom.guard import match_goal_rule
from bloom.llm import cost_eur, embed
from bloom.meal_trace import LogStep, LogStepName
from bloom.search import Candidate, hybrid_search
from bloom.settings import Settings
from bloom.sport_catalog import Sport

MAX_DOCUMENTS = 5
DRAFT_ATTEMPTS = 2

Outcome = Literal["ladder", "guarded", "needs_measure"]
LadderSource = Literal["model", "table"]
CurrentLevel = Callable[[Measure], Awaitable[float | None]]
SearchFn = Callable[[list[str]], Awaitable[tuple[list[Candidate], Usage | None]]]


@dataclass
class Draft:
    outcome: Outcome
    spec: GoalSpec | None = None
    steps: list[GoalStep] = field(default_factory=list)
    ladder_source: LadderSource | None = None
    reply: str | None = None
    trace: list[LogStep] = field(default_factory=list)


class GoalPlanner(Protocol):
    async def draft(
        self, text: str, current: CurrentLevel, context: Context | None = None
    ) -> Draft: ...


def food_groups_of(catalog: Sequence[FoodItem]) -> dict[str, str]:
    return {food.id: food.food_group for food in catalog}


def timed(
    name: LogStepName,
    summary: str,
    detail: dict[str, Any],
    started: float,
    usage: Usage | None = None,
) -> LogStep:
    duration_ms = round((time.perf_counter() - started) * 1000)
    return LogStep(name=name, summary=summary, detail=detail, duration_ms=duration_ms, usage=usage)


def guard_step(text: str) -> tuple[LogStep, Draft | None]:
    """Rules only, before any model: a weight goal or a red flag never reaches the planner."""
    started = time.perf_counter()
    found = match_goal_rule(text)
    if found is None:
        return timed("guard", "No safety rule matched.", {"rule": None}, started), None
    summary = f"Matched the safety rule {found.id}, so Bloom made no ladder."
    step = timed("guard", summary, {"rule": found.id}, started)
    return step, Draft("guarded", reply=found.reply, trace=[step])


def measure_detail(measure: Measure) -> dict[str, Any]:
    """The measure for a trace: an own exercise's key holds the student's words, so it becomes
    "own", as in the gym log's rule trace (decision D20)."""
    detail = measure.model_dump(exclude_none=True)
    if str(detail.get("exercise_key", "")).startswith(OWN_PREFIX):
        detail["exercise_key"] = "own"
    return detail


def read_detail(spec: GoalSpec) -> dict[str, Any]:
    # Catalog ids and numbers only, never the student's words (decision D20).
    return {
        "kind": spec.kind,
        "measure": measure_detail(spec.measure),
        "target_amount": spec.target_amount,
        "target_times_per_week": spec.target_times_per_week,
    }


def ladder_detail(steps: Sequence[GoalStep]) -> list[dict[str, Any]]:
    return [
        {
            "measure": measure_detail(s.measure),
            "amount": s.amount,
            "times_per_week": s.times_per_week,
            "source_label": s.source_label,
        }
        for s in steps
    ]


def sport_words(sports: Sequence[Sport]) -> dict[str, str]:
    words: dict[str, str] = {}
    for sport in sports:
        for word in (sport.id, sport.name_en, sport.name_nl, *sport.aliases):
            words.setdefault(word.lower().replace("_", " "), sport.id)
    return words


def resolve_exercise(name: str, aliases: Mapping[str, str]) -> str:
    return match_exercise(name, aliases) or own_key(name)


def title_of(text: str) -> str:
    text = re.sub(
        r"^(i('d| would)? (want|like|wish) to|my goal is to|i want|goal:)\s+",
        "",
        text.strip(),
        flags=re.I,
    )
    text = text.strip(" .!")
    return (text[:1].upper() + text[1:])[:60] or "My goal"


NUMBER = r"(\d+(?:[.,]\d+)?)"
MINUTES = re.compile(rf"{NUMBER}\s*(?:min|mins|minutes?|minuten)\b")
KM = re.compile(rf"{NUMBER}\s*(?:km|k)\b")
KG = re.compile(rf"{NUMBER}\s*(?:kg|kilos?)\b")
WEEKLY = re.compile(
    r"\b(\d|once|twice|een|twee|drie|vier|vijf)\s*(?:times|x|days|keer|dagen)?\s*(?:a|per|in a)"
    r"\s*week"
)
COUNT_WORDS = {"once": 1, "twice": 2, "een": 1, "twee": 2, "drie": 3, "vier": 4, "vijf": 5}
DAILY = re.compile(r"\b(?:a|per|every|each) day\b|\bdaily\b|\belke dag\b|\bper dag\b")
PULL_UP = re.compile(r"\b(?:pull[- ]?ups?|chin[- ]?ups?|optrekken)\b")
MEALS = re.compile(r"(\d)\s*(?:meals?|maaltijden)")
EVERY_MEAL = re.compile(r"\b(?:every|each) meal\b|\belke maaltijd\b")
GROUP_WORDS = {
    "vegetables": "vegetables",
    "veggies": "vegetables",
    "groenten": "vegetables",
    "groente": "vegetables",
    "fruit": "fruit",
    "fish": "fish",
    "vis": "fish",
    "legumes": "legumes",
    "beans": "legumes",
    "peulvruchten": "legumes",
    "nuts": "nuts_seeds",
    "noten": "nuts_seeds",
}
FIRST_PULL_UP = [
    (
        "3 dead hangs of 10 to 20 seconds",
        Measure(name="gym_sets", exercise_key=own_key("dead hang"), min_reps=1),
        3.0,
    ),
    (
        "3 slow negative pull-ups",
        Measure(name="gym_sets", exercise_key=own_key("negative pull-up"), min_reps=1),
        3.0,
    ),
    ("1 pull-up", Measure(name="gym_reps", exercise_key="pullups"), 1.0),
]


def number(text: str) -> float:
    return float(text.replace(",", "."))


class FakeGoalPlanner:
    """Reads a few common goal sentences with rules; anything else asks for a measure."""

    def __init__(
        self, sports: Sequence[Sport], aliases: Mapping[str, str], food_groups: Mapping[str, str]
    ) -> None:
        self.sports = sport_words(sports)
        self.aliases = aliases
        self.groups = set(food_groups.values())

    async def draft(
        self, text: str, current: CurrentLevel, context: Context | None = None
    ) -> Draft:
        guard, guarded = guard_step(text)
        if guarded is not None:
            return guarded
        started = time.perf_counter()
        read = self.read(text)
        if read is None:
            step = timed(
                "read", "Bloom couldn't find something to count.", {"readable": False}, started
            )
            return Draft("needs_measure", trace=[guard, step])
        spec, ladder = read
        trace = [guard, timed("read", f"Read a {spec.kind} goal.", read_detail(spec), started)]
        ceiling_issues = target_reasons(spec)
        if ceiling_issues:
            started = time.perf_counter()
            ceiling_step = timed(
                "guard",
                "Target exceeded Bloom's safe goal ceiling.",
                {"rule": "goal_ceiling", "reasons": ceiling_issues},
                started,
            )
            trace.append(ceiling_step)
            return Draft("guarded", reply=EXTREME_GOAL_REPLY, trace=trace)
        started = time.perf_counter()
        level = await current(spec.measure)
        steps = ladder or table_ladder(spec, level)
        detail = {"ladder_source": "table", "attempts": [], "steps": ladder_detail(steps)}
        trace.append(timed("check", "Built the ladder from the table.", detail, started))
        return Draft("ladder", spec, steps, "table", trace=trace)

    def sport_in(self, lower: str) -> str | None:
        for word in sorted(self.sports, key=len, reverse=True):
            if re.search(rf"\b{re.escape(word)}\b", lower):
                return self.sports[word]
        return None

    def times(self, lower: str, default: int) -> int:
        if found := WEEKLY.search(lower):
            word = found.group(1)
            return max(1, min(7, COUNT_WORDS.get(word) or int(word)))
        return 7 if DAILY.search(lower) else default

    def read(self, text: str) -> tuple[GoalSpec, list[GoalStep] | None] | None:
        lower = text.lower()
        title = title_of(text)

        def spec(kind: GoalKind, measure: Measure, amount: float, times: int) -> GoalSpec:
            return GoalSpec(
                kind=kind,
                title=title,
                measure=measure,
                target_amount=amount,
                target_times_per_week=times,
            )

        if PULL_UP.search(lower):
            reps = re.search(r"(\d+)\s*(?:pull|chin)", lower)
            target = int(reps.group(1)) if reps else 1
            measure = Measure(name="gym_reps", exercise_key="pullups")
            times = self.times(lower, 3)
            if target > 1:
                return spec("performance", measure, target, times), None
            goal = spec("skill", measure, 1, times)
            ladder = [
                GoalStep(
                    label=label, measure=m, amount=amount, times_per_week=min(times, FIRST_DAYS_MAX)
                )
                for label, m, amount in FIRST_PULL_UP
            ]
            ladder[-1].times_per_week = times
            return goal, ladder if not check_ladder(goal, ladder, None) else None
        if found := KG.search(lower):
            words = lower[: found.start()].split()
            for size in range(min(4, len(words)), 0, -1):
                exercise = match_exercise(" ".join(words[-size:]), self.aliases)
                if exercise:
                    measure = Measure(name="gym_kg", exercise_key=exercise, min_reps=5)
                    return spec(
                        "performance", measure, number(found.group(1)), self.times(lower, 2)
                    ), None
            return None
        sport = self.sport_in(lower)
        if sport and (found := KM.search(lower)):
            measure = Measure(name="sport_distance", sport_id=sport)
            return spec("performance", measure, number(found.group(1)), self.times(lower, 2)), None
        if sport and (found := MINUTES.search(lower)):
            measure = Measure(name="sport_minutes", sport_id=sport)
            return spec("habit", measure, number(found.group(1)), self.times(lower, 3)), None
        group = next((g for w, g in GROUP_WORDS.items() if re.search(rf"\b{w}\b", lower)), None)
        if group and group in self.groups:
            meals = MEALS.search(lower)
            amount = int(meals.group(1)) if meals else 3 if EVERY_MEAL.search(lower) else 1
            measure = Measure(name="food_group", food_group=group)
            return spec("food", measure, amount, self.times(lower, 7)), None
        return None


# The model planner.
class GoalRead(BaseModel):
    readable: bool
    kind: GoalKind | None
    title: str | None
    measure: MeasureName | None
    sport: str | None
    exercise: str | None
    min_reps: int | None
    food_group: str | None
    target_amount: float | None
    target_times_per_week: int | None


class DraftStep(BaseModel):
    label: str
    amount: float
    times_per_week: int
    source_label: str
    measure: MeasureName | None
    exercise: str | None


class LadderDraft(BaseModel):
    steps: list[DraftStep]


INCREASE = {
    "sport_minutes": "+10 minutes or +50 % (whichever is smaller)",
    "sport_distance": "+10 %",
    "gym_kg": "+5 %",
    "gym_reps": "+2 reps",
    "gym_sets": "+1 set",
    "food_group": "+1 meal",
}


def queries_for(spec: GoalSpec) -> list[str]:
    """Search queries built from catalog names only, so the trace holds no words of the student."""
    m = spec.measure
    what = (m.sport_id or m.exercise_key or m.food_group or "").replace("_", " ")
    if what.startswith(OWN_PREFIX):
        what = "bodyweight exercises"  # never the student's own exercise name
    match m.name:
        case "sport_minutes":
            first = f"how many minutes of {'physical activity' if what == 'any' else what} a week"
        case "sport_distance":
            first = f"building up {what} distance safely for beginners"
        case "gym_sets" | "gym_reps" | "gym_kg":
            first = f"strength training progression for beginners {what}"
        case "food_group":
            first = f"how many portions of {what} a day"
    return [first, "start gently and build up exercise and healthy habits step by step"]


def sum_usage(usages: Sequence[Usage]) -> Usage | None:
    if not usages:
        return None
    return Usage(
        model=usages[0].model,
        tokens_in=sum(u.tokens_in for u in usages),
        tokens_out=sum(u.tokens_out for u in usages),
        cost_eur=sum(u.cost_eur for u in usages),
    )


def search_with(llm: AsyncOpenAI, pool: AsyncConnectionPool, settings: Settings) -> SearchFn:
    """The chat's hybrid search over the knowledge base, for the model planner."""

    async def search(queries: list[str]) -> tuple[list[Candidate], Usage | None]:
        vectors, tokens = await embed(llm, settings.embedding_model, queries)
        async with pool.connection() as conn:
            found = await hybrid_search(conn, settings.embedding_model, queries, vectors)
        usage = Usage(
            model=settings.embedding_model,
            tokens_in=tokens,
            tokens_out=0,
            cost_eur=cost_eur(settings.embedding_model, tokens, 0),
        )
        return found, usage

    return search


class LlmGoalPlanner:
    def __init__(
        self,
        llm: AsyncOpenAI,
        settings: Settings,
        search: SearchFn,
        sports: Sequence[Sport],
        aliases: Mapping[str, str],
        food_groups: Mapping[str, str],
    ) -> None:
        self.llm = llm
        self.settings = settings
        self.search = search
        self.sports = sport_words(sports)
        self.aliases = aliases
        self.groups = sorted(set(food_groups.values()))

    def spec_from(self, read: GoalRead) -> GoalSpec | None:
        """Code turns the model's reading into catalog ids; anything that doesn't fit is None."""
        if not read.readable or read.measure is None or read.kind is None:
            return None
        sport = None
        if read.sport:
            sport = "any" if read.sport.lower() == "any" else self.sports.get(read.sport.lower())
        exercise = resolve_exercise(read.exercise, self.aliases) if read.exercise else None
        needs_reps = read.measure in ("gym_sets", "gym_kg")
        try:
            measure = Measure(
                name=read.measure,
                sport_id=sport if read.measure.startswith("sport") else None,
                exercise_key=exercise if read.measure.startswith("gym") else None,
                min_reps=(read.min_reps or 1) if needs_reps else None,
                food_group=read.food_group if read.measure == "food_group" else None,
            )
            if measure.food_group is not None and measure.food_group not in self.groups:
                return None
            return GoalSpec(
                kind=read.kind,
                title=(read.title or "My goal")[:60],
                measure=measure,
                target_amount=read.target_amount or 0,
                target_times_per_week=read.target_times_per_week or 0,
            )
        except ValidationError:
            return None

    def steps_from(
        self, spec: GoalSpec, draft: LadderDraft, documents: Mapping[str, Candidate]
    ) -> tuple[list[GoalStep], int]:
        steps: list[GoalStep] = []
        dropped = 0
        for item in draft.steps:
            if item.source_label not in documents:
                dropped += 1  # uncited, or cites a document Bloom never gave: never shown
                continue
            measure = spec.measure
            if spec.kind == "skill" and item.measure and item.exercise:
                try:
                    measure = Measure(
                        name=item.measure,
                        exercise_key=resolve_exercise(item.exercise, self.aliases),
                        min_reps=1 if item.measure in ("gym_sets", "gym_kg") else None,
                    )
                except ValidationError:
                    dropped += 1
                    continue
            try:
                steps.append(
                    GoalStep(
                        label=item.label[:80] or "Step",
                        measure=measure,
                        amount=item.amount,
                        times_per_week=item.times_per_week,
                        source_label=item.source_label,
                        source=source(item.source_label, documents[item.source_label]),
                    )
                )
            except ValidationError:
                dropped += 1
        return steps, dropped

    async def draft(
        self, text: str, current: CurrentLevel, context: Context | None = None
    ) -> Draft:
        guard, guarded = guard_step(text)
        if guarded is not None:
            return guarded
        trace = [guard]

        started = time.perf_counter()
        system = prompts.GOAL_READ.format(groups=", ".join(self.groups))
        context_text = context_prompt(context or Context())
        user = f"{context_text}<goal>\n{defuse(text)}\n</goal>"
        read, usage = await call_model(self.llm, self.settings, "goal_read", system, user, GoalRead)
        spec = self.spec_from(read)
        if spec is None:
            trace.append(
                timed(
                    "read",
                    "Bloom couldn't find something to count.",
                    {"readable": False},
                    started,
                    usage,
                )
            )
            return Draft("needs_measure", trace=trace)
        trace.append(timed("read", f"Read a {spec.kind} goal.", read_detail(spec), started, usage))
        ceiling_issues = target_reasons(spec)
        if ceiling_issues:
            started = time.perf_counter()
            ceiling_step = timed(
                "guard",
                "Target exceeded Bloom's safe goal ceiling.",
                {"rule": "goal_ceiling", "reasons": ceiling_issues},
                started,
            )
            trace.append(ceiling_step)
            return Draft("guarded", reply=EXTREME_GOAL_REPLY, trace=trace)

        started = time.perf_counter()
        queries = queries_for(spec)
        candidates, search_usage = await self.search(queries)
        documents = {f"S{i}": c for i, c in enumerate(candidates[:MAX_DOCUMENTS], start=1)}
        detail = {"queries": queries, "chunks": [str(c.chunk_id) for c in documents.values()]}
        summary = f"Found {len(documents)} guideline passages."
        trace.append(timed("search", summary, detail, started, search_usage))

        level = await current(spec.measure)
        attempts: list[dict[str, Any]] = []
        steps: list[GoalStep] = []
        ladder_source: LadderSource = "table"
        if documents:
            started = time.perf_counter()
            unit = unit_word(spec.measure.name)
            system = prompts.GOAL_DRAFT.format(
                first=f"{first_cap(spec.measure, spec.target_amount, None):g}",
                unit=unit,
                current="unknown" if level is None else f"{level:g} {unit}",
                increase=INCREASE[spec.measure.name],
                target=f"{spec.target_amount:g}",
                times=spec.target_times_per_week,
            )
            counted = f"Bloom counts: {spec.measure.name}, {read_detail(spec)['measure']}."
            user = f"{documents_prompt(text, documents, context)}\n\n{counted}"
            usages: list[Usage] = []
            for _ in range(DRAFT_ATTEMPTS):
                drafted, usage = await call_model(
                    self.llm, self.settings, "goal_draft", system, user, LadderDraft
                )
                usages.append(usage)
                steps, dropped = self.steps_from(spec, drafted, documents)
                reasons = check_ladder(spec, steps, level)
                attempts.append(
                    {"dropped": dropped, "reasons": reasons, "steps": ladder_detail(steps)}
                )
                if not reasons:
                    ladder_source = "model"
                    break
                # Show the model its own ladder: told only the reasons, it repeats the same one.
                shown = "\n".join(
                    f"{i}. {s.amount:g} {unit}, {s.times_per_week} times a week"
                    for i, s in enumerate(steps, start=1)
                )
                retry = prompts.GOAL_RETRY.format(ladder=shown, failures="\n".join(reasons))
                user = f"{user}\n\n{retry}"
            summary = f"Drafted {len(attempts)} {'ladder' if len(attempts) == 1 else 'ladders'}."
            trace.append(
                timed("draft", summary, {"attempts": len(attempts)}, started, sum_usage(usages))
            )

        started = time.perf_counter()
        if ladder_source == "table":
            steps = table_ladder(spec, level)
            if documents:
                label, top = next(iter(documents.items()))
                for step in steps:
                    step.source_label, step.source = label, source(label, top)
            summary = "The draft broke a safety cap twice, so Bloom used the table ladder."
            if not documents:
                summary = "No guideline passages were found, so Bloom used the table ladder."
        else:
            summary = "The drafted ladder passed every safety cap."
        checked: dict[str, Any] = {
            "ladder_source": ladder_source,
            "attempts": attempts,
            "steps": ladder_detail(steps),
        }
        trace.append(timed("check", summary, checked, started))
        return Draft("ladder", spec, steps, ladder_source, trace=trace)
