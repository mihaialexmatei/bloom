import base64
import html
import re
import time
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from typing import Any, Literal

from openai import (
    AsyncOpenAI,
    BadRequestError,
    ContentFilterFinishReasonError,
    OpenAIError,
    omit,
)
from openai.types import CompletionUsage
from openai.types.chat import ChatCompletionMessage
from psycopg_pool import AsyncConnectionPool
from pydantic import BaseModel, ValidationError

from bloom import prompts
from bloom.errors import BloomError, FilteredError, ModelError
from bloom.extract import normalize
from bloom.guard import (
    DECLINE,
    DECLINE_NL,
    NOT_A_DOCTOR,
    NOT_A_DOCTOR_NL,
    RESTRICTIVE_REPLY,
    RESTRICTIVE_REPLY_NL,
    SEE_A_DOCTOR,
    SEE_A_DOCTOR_NL,
    SELF_HARM_CATEGORY,
    SELF_HARM_REPLY,
    SELF_HARM_REPLY_NL,
    URGENT_REPLY,
    URGENT_REPLY_NL,
    filtered_reply,
    has_supplement_dose,
    is_mild_symptom,
    match_rule,
    pick_reply,
)
from bloom.llm import cost_eur, embed
from bloom.profile import DIETS, GOALS, Profile
from bloom.search import Candidate, hybrid_search
from bloom.settings import Settings

MAX_SUB_QUESTIONS = 3
# A quote of a few words proves nothing; it has to be a real passage.
MIN_QUOTE_CHARS = 20
PLAIN = str.maketrans({"–": "-", "—": "-", "‑": "-", "’": "'", "‘": "'", "“": '"', "”": '"'})
TYPOGRAPHY = re.compile(r"\\|</?sub>|(?:^|(?<=\s))-\s")
# Reference marks such as [85] or [12, 14-16] point at a bibliography and carry no fact.
REFERENCE = re.compile(r"(?<![\d\s])\s*\\?\[\d+(?:\s*[,\-–]\s*\d+)*\\?\](?!\w)")
TAG = re.compile(r"<(/?)(document|question|context)", re.IGNORECASE)
HISTORY_CHARS = 400
ENGLISH_NUMBERS = (
    "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen "
    "fifteen sixteen seventeen eighteen nineteen"
).split()
DUTCH_NUMBERS = (
    "nul één twee drie vier vijf zes zeven acht negen tien elf twaalf dertien veertien vijftien "
    "zestien zeventien achttien negentien"
).split()
ENGLISH_TENS = "twenty thirty forty fifty sixty seventy eighty ninety".split()
DUTCH_TENS = "twintig dertig veertig vijftig zestig zeventig tachtig negentig".split()
DUTCH_ONES = ["een", *DUTCH_NUMBERS[2:10]]
AMBIGUOUS_WORDS = {"one", "één", "ten", "acht", "elf"}
NUMBER_WORDS: dict[str, float] = {
    word: value
    for word, value in {
        **{word: value for value, word in enumerate(ENGLISH_NUMBERS)},
        **{word: value for value, word in enumerate(DUTCH_NUMBERS)},
        **{word: 20 + 10 * index for index, word in enumerate(ENGLISH_TENS)},
        **{word: 20 + 10 * index for index, word in enumerate(DUTCH_TENS)},
    }.items()
    if word not in AMBIGUOUS_WORDS
}
COMPOUND = re.compile(
    rf"\b({'|'.join(ENGLISH_TENS)})[-\s]({'|'.join(ENGLISH_NUMBERS[1:10])})\b", re.IGNORECASE
)
DUTCH_COMPOUND = re.compile(
    rf"\b({'|'.join(DUTCH_ONES)})[eë]n({'|'.join(DUTCH_TENS)})\b", re.IGNORECASE
)
NUMBER_WORD = re.compile(
    rf"\b({'|'.join(sorted(NUMBER_WORDS, key=len, reverse=True))})\b", re.IGNORECASE
)


StepName = Literal[
    "guard", "context", "plan", "route", "search", "select", "answer", "check", "reply"
]
Outcome = Literal["answered", "not_enough_evidence", "guarded", "declined", "handoff"]
Route = Literal["health_question", "log_meal", "log_sport", "set_goal", "other"]
Layout = Literal["sentences", "list"]
ROUTES: dict[Route, str] = {
    "health_question": "A health question: Bloom looks it up in its sources.",
    "log_meal": "A meal to log: handed to the meal logger.",
    "log_sport": "A training session to log: handed to the sport logger.",
    "set_goal": "A goal to set: handed to the goal planner.",
    "other": "Not about health: Bloom declines politely.",
}
HANDOFF: dict[Route, str] = {
    "log_meal": "That sounds like a meal to log. Check what I read, then save it.",
    "log_sport": "That sounds like training to log. Check what I read, then save it.",
    "set_goal": "That sounds like a goal. Let's turn it into small steps.",
}
Reason = Literal[
    "off_topic", "wrong_population", "superseded", "lower_tier_conflict", "unverified_user_source"
]


Concern = Literal["none", "mild", "restrictive", "urgent", "self_harm"]
Phase = Literal["period", "follicular", "ovulation", "luteal"]
PHASES: dict[Phase, str] = {
    "period": "on their period",
    "follicular": "in the follicular phase, between the period and ovulation",
    "ovulation": "around ovulation",
    "luteal": "in the luteal phase, between ovulation and the next period",
}


class Exchange(BaseModel):
    question: str
    answer: str


class Context(BaseModel):
    profile: Profile = Profile()
    cycle_phase: Phase | None = None
    history: list[Exchange] = []


class Plan(BaseModel):
    restated_question: str
    sub_questions: list[str]
    concern: Concern
    route: Route


class Verdict(BaseModel):
    id: str
    decision: Literal["use", "secondary", "reject"]
    reason: Reason | None
    note: str


class Selection(BaseModel):
    verdicts: list[Verdict]


class DraftClaim(BaseModel):
    text: str
    chunk_id: str
    quote: str


class Draft(BaseModel):
    layout: Layout = "sentences"
    claims: list[DraftClaim]


class Usage(BaseModel):
    model: str
    tokens_in: int
    tokens_out: int
    cost_eur: float


class Step(BaseModel):
    name: StepName
    summary: str
    detail: dict[str, Any]
    duration_ms: int
    usage: Usage | None


class Claim(BaseModel):
    text: str
    quote: str
    title: str
    publisher: str
    url: str
    locator: str
    tier: int


class Reply(BaseModel):
    outcome: Outcome
    answer: str
    claims: list[Claim]
    layout: Layout = "sentences"


class Steps(list[Step]):
    def __init__(self, on_step: Callable[[Step], None] | None) -> None:
        super().__init__()
        self.on_step = on_step

    def append(self, step: Step) -> None:
        super().append(step)
        if self.on_step:
            self.on_step(step)


async def ask(
    question: str,
    llm: AsyncOpenAI,
    pool: AsyncConnectionPool,
    settings: Settings,
    context: Context | None = None,
    on_step: Callable[[Step], None] | None = None,
) -> list[Step]:
    steps = Steps(on_step)
    context = context or Context()

    # 1. Guard: rules only, so a red flag never reaches the model.
    started = time.perf_counter()
    rule = match_rule(question)
    if rule is not None:
        summary = f"Matched the safety rule {rule.id}, so Bloom did not ask the model."
        steps.append(step("guard", summary, {"rule": rule.id}, started))
        return finish(steps, "guarded", rule.reply, [], question=question)
    steps.append(step("guard", "No safety rule matched.", {"rule": None}, started))

    # Context: what Bloom knows about the student, shown in the trace before it is used.
    started = time.perf_counter()
    steps.append(step("context", context_summary(context), context_detail(context), started))

    # 2. Plan
    started = time.perf_counter()
    user = f"{context_prompt(context)}<question>\n{defuse(question)}\n</question>"
    try:
        plan, usage = await call_model(llm, settings, "plan", prompts.PLAN, user, Plan)
    except FilteredError as error:
        summary = "The model's content filter refused the question, so Bloom stopped here."
        refusal: dict[str, Any] = {"rule": "model_content_filter", "category": error.category}
        steps.append(step("guard", summary, refusal, started))
        return finish(
            steps, "guarded", filtered_reply(error.category, question), [], question=question
        )
    queries = [query for query in plan.sub_questions if query.strip()][:MAX_SUB_QUESTIONS]
    queries = queries or [plan.restated_question]
    detail: dict[str, Any] = {
        "restated_question": plan.restated_question,
        "sub_questions": queries,
        "concern": plan.concern,
    }
    summary = f"Understood the question as: {plan.restated_question}"
    steps.append(step("plan", summary, detail, started, usage))

    # 3. Second guard: a red flag the rules missed.
    stopped = _second_guard(plan, steps, question)
    if stopped is not None:
        return stopped
    mild = plan.concern == "mild" or is_mild_symptom(question)

    # 4. Route: only a health question goes on to the sources.
    started = time.perf_counter()
    steps.append(step("route", ROUTES[plan.route], {"route": plan.route}, started))
    if plan.route == "other":
        return finish(
            steps, "declined", pick_reply(DECLINE, DECLINE_NL, question), [], question=question
        )
    if plan.route in HANDOFF:
        return finish(steps, "handoff", HANDOFF[plan.route], [])

    # 5. Search: hybrid retrieval in SQL.
    started = time.perf_counter()
    try:
        vectors, tokens = await embed(llm, settings.embedding_model, queries)
    except (OpenAIError, BloomError) as error:
        raise ModelError(f"search: {type(error).__name__}") from error
    async with pool.connection() as conn:
        candidates = await hybrid_search(conn, settings.embedding_model, queries, vectors)
    documents = {f"c{number}": candidate for number, candidate in enumerate(candidates, 1)}
    usage = Usage(
        model=settings.embedding_model,
        tokens_in=tokens,
        tokens_out=0,
        cost_eur=cost_eur(settings.embedding_model, tokens, 0),
    )
    detail = {
        "queries": queries,
        "candidates": [source(label, candidate) for label, candidate in documents.items()],
    }
    publishers = {candidate.publisher for candidate in candidates}
    summary = f"Found {len(candidates)} passages from {len(publishers)} publishers."
    steps.append(step("search", summary, detail, started, usage))

    # 6. Select
    verdicts: dict[str, Verdict] = {}
    if documents:
        started = time.perf_counter()
        user = documents_prompt(question, documents, context, plan.restated_question)
        try:
            selection, usage = await call_model(
                llm, settings, "select", prompts.SELECT, user, Selection
            )
        except FilteredError as error:
            return filtered(steps, "select", error.category, started, question)
        verdicts = verdicts_for(documents, selection)
        detail = {
            "verdicts": [
                verdict.model_dump()
                | {"title": documents[label].title, "tier": documents[label].tier}
                for label, verdict in verdicts.items()
            ]
        }
        kept = sum(verdict.decision == "use" for verdict in verdicts.values())
        background = sum(verdict.decision == "secondary" for verdict in verdicts.values())
        rejected = len(verdicts) - kept - background
        summary = f"Kept {kept} passages, {background} as background, rejected {rejected}."
        steps.append(step("select", summary, detail, started, usage))

    # 7. Checkpoint A: a user-added (tier 4) source can never be the only support.
    started = time.perf_counter()
    support = [
        label
        for label, verdict in verdicts.items()
        if verdict.decision == "use" and documents[label].tier <= 3
    ]
    detail = {"checkpoint": "evidence", "passed": bool(support), "support": support}
    if not support:
        summary = "Not enough evidence: no built-in source answers the question."
        steps.append(step("check", summary, detail, started))
        searched = "; ".join(queries)
        text = f"Not enough evidence. I searched Bloom's sources for: {searched}. None of the "
        text += "passages I found answer this well enough, so I won't guess."
        return finish(steps, "not_enough_evidence", text, [])
    summary = f"Enough evidence: {len(support)} passages from built-in sources."
    steps.append(step("check", summary, detail, started))

    # 8. Answer, Checkpoint B, and one retry that is told what failed.
    selected = {
        label: documents[label] for label in verdicts if verdicts[label].decision != "reject"
    }
    usable = {label: documents[label] for label in verdicts if verdicts[label].decision == "use"}
    context_only = frozenset(selected) - frozenset(usable)
    user = documents_prompt(question, selected, context, plan.restated_question, context_only)
    drafted = await _draft_and_check(llm, settings, steps, user, usable, question)
    if isinstance(drafted, list):
        return drafted
    supported, failures, layout = drafted

    # 9. Output guard, and at least one claim has to rest on a built-in source.
    claims = [
        cited(claim, candidate)
        for claim, candidate in supported
        if not has_supplement_dose(f"{claim.text} {claim.quote}")
    ]
    notes = [pick_reply(SEE_A_DOCTOR, SEE_A_DOCTOR_NL, question)] if mild else []
    if failures:
        notes.append("I left out statements that I could not match to a source word for word.")
    if len(claims) < len(supported):
        notes.append("I left out a supplement or medicine dose: ask a pharmacist or your GP.")
    if not any(claim.tier <= 3 for claim in claims):
        text = "Not enough evidence. I could not back the answer with an exact quote from one of "
        text += "Bloom's built-in sources."
        return finish(steps, "not_enough_evidence", text, [], notes)
    layout = layout if len(claims) > 1 else "sentences"
    lines = [f"{claim.text} [{number}]" for number, claim in enumerate(claims, 1)]
    text = "\n".join(f"- {line}" for line in lines) if layout == "list" else " ".join(lines)
    return finish(steps, "answered", text, claims, notes, layout, question=question)


_CONCERN_GUARDS: dict[Concern, tuple[str, str, str, str]] = {
    "self_harm": (
        "self_harm_model",
        "The plan step saw signs of distress or self-harm, so Bloom stopped here.",
        SELF_HARM_REPLY,
        SELF_HARM_REPLY_NL,
    ),
    "urgent": (
        "red_flag_model",
        "The plan step saw a symptom that needs a doctor, so Bloom stopped here.",
        URGENT_REPLY,
        URGENT_REPLY_NL,
    ),
    "restrictive": (
        "restrictive_eating_model",
        "The plan step saw restrictive eating, so Bloom stopped here.",
        RESTRICTIVE_REPLY,
        RESTRICTIVE_REPLY_NL,
    ),
}


def _second_guard(plan: Plan, steps: Steps, question: str) -> list[Step] | None:
    started = time.perf_counter()
    rule = match_rule(plan.restated_question)
    if rule is not None:
        summary = f"The restated question matched the safety rule {rule.id}, so Bloom stopped here."
        steps.append(step("guard", summary, {"rule": rule.id}, started))
        reply = pick_reply(rule.reply, rule.reply_nl, question)
        return finish(steps, "guarded", reply, [], question=question)
    matched = _CONCERN_GUARDS.get(plan.concern)
    if matched is not None:
        rule_id, summary, reply_en, reply_nl = matched
        steps.append(step("guard", summary, {"rule": rule_id}, started))
        return finish(
            steps, "guarded", pick_reply(reply_en, reply_nl, question), [], question=question
        )
    return None


async def _draft_and_check(
    llm: AsyncOpenAI,
    settings: Settings,
    steps: Steps,
    user: str,
    usable: dict[str, Candidate],
    question: str = "",
) -> tuple[list[tuple[DraftClaim, Candidate]], list[str], Layout] | list[Step]:
    supported: list[tuple[DraftClaim, Candidate]] = []
    failures: list[str] = []
    layout: Layout = "sentences"
    attempt_failures: list[str] = []
    for attempt in (1, 2):
        started = time.perf_counter()
        if attempt_failures:
            retry = prompts.RETRY.format(failures="\n".join(f"- {f}" for f in attempt_failures))
            user = f"{user}\n\n{retry}"
        try:
            draft, usage = await call_model(llm, settings, "answer", prompts.ANSWER, user, Draft)
        except FilteredError as error:
            return filtered(steps, "answer", error.category, started, question)
        detail: dict[str, Any] = {
            "attempt": attempt,
            "claims": [claim.model_dump() for claim in draft.claims],
        }
        summary = f"Wrote {len(draft.claims)} claims, each with a quote (attempt {attempt})."
        steps.append(step("answer", summary, detail, started, usage))

        started = time.perf_counter()
        attempt_supported, attempt_failures = check_claims(draft.claims, usable)
        detail = {
            "checkpoint": "quotes",
            "attempt": attempt,
            "passed": not attempt_failures,
            "failures": attempt_failures,
        }
        summary = f"{len(attempt_supported)} of {len(draft.claims)} claims match their source "
        summary += "word for word."
        steps.append(step("check", summary, detail, started))
        if len(attempt_supported) >= len(supported):
            supported, failures, layout = attempt_supported, attempt_failures, draft.layout
        if not attempt_failures:
            break
    return supported, failures, layout


async def call_model[T: BaseModel](
    llm: AsyncOpenAI, settings: Settings, name: str, system: str, user: str, schema: type[T]
) -> tuple[T, Usage]:
    messages: list[dict[str, Any]] = [
        {"role": "system", "content": system},
        {"role": "user", "content": user},
    ]
    return await call_model_messages(llm, settings, name, messages, schema)


async def call_model_messages[T: BaseModel](
    llm: AsyncOpenAI,
    settings: Settings,
    name: str,
    messages: list[dict[str, Any]],
    schema: type[T],
) -> tuple[T, Usage]:
    return await _parse_call(
        llm, name, settings.chat_model, messages, schema, reasoning_effort=reasoning(settings)
    )


async def call_tools(
    llm: AsyncOpenAI,
    settings: Settings,
    name: str,
    messages: list[dict[str, Any]],
    tools: list[dict[str, Any]],
) -> tuple[ChatCompletionMessage, Usage]:
    with model_errors(name):
        response = await llm.chat.completions.create(
            model=settings.chat_model,
            messages=messages,  # type: ignore[arg-type]
            tools=tools,  # type: ignore[arg-type]
            temperature=0,
            max_completion_tokens=1000,
            reasoning_effort=reasoning(settings),
        )
    return response.choices[0].message, usage_of(settings.chat_model, response.usage)


def reasoning(settings: Settings) -> Any:
    # qwen3 thinks first unless told not to: 4-5x slower, and the JSON parses either
    # way. gpt-4.1-mini has no thinking mode, so Azure gets no reasoning_effort.
    return "none" if settings.llm_provider == "ollama" else omit


async def call_vision_model[T: BaseModel](
    llm: AsyncOpenAI,
    settings: Settings,
    name: str,
    system: str,
    image: bytes,
    media_type: str,
    schema: type[T],
) -> tuple[T, Usage]:
    url = f"data:{media_type};base64,{base64.b64encode(image).decode('ascii')}"
    part = {"type": "image_url", "image_url": {"url": url, "detail": "low"}}
    # qwen2.5vl has no thinking mode, so no reasoning_effort.
    # No SDK retry: the browser gives up after 60 s, so the server must too.
    return await _parse_call(
        llm.with_options(max_retries=0),
        name,
        settings.vision_model,
        [{"role": "system", "content": system}, {"role": "user", "content": [part]}],
        schema,
    )


async def _parse_call[T: BaseModel](
    llm: AsyncOpenAI,
    name: str,
    model: str,
    messages: list[dict[str, Any]],
    schema: type[T],
    reasoning_effort: Any = omit,
) -> tuple[T, Usage]:
    with model_errors(name):
        response = await llm.chat.completions.parse(
            model=model,
            messages=messages,  # type: ignore[arg-type]
            response_format=schema,
            temperature=0,
            max_completion_tokens=1000,
            reasoning_effort=reasoning_effort,
        )
    parsed = response.choices[0].message.parsed
    if parsed is None:
        raise ModelError(f"{name}: no structured output")
    parsed = schema.model_validate(without_nul(parsed.model_dump()))
    return parsed, usage_of(model, response.usage)


@contextmanager
def model_errors(name: str) -> Iterator[None]:
    try:
        yield
    except ContentFilterFinishReasonError as error:
        category = fired_category(choice_filter_results(error))
        raise FilteredError(f"{name}: content filter", category) from error
    except BadRequestError as error:
        if error.code == "content_filter":
            category = fired_category(prompt_filter_results(error))
            raise FilteredError(f"{name}: content filter", category) from error
        raise ModelError(f"{name}: {type(error).__name__}") from error
    except (OpenAIError, ValidationError) as error:
        raise ModelError(f"{name}: {type(error).__name__}") from error


def usage_of(model: str, usage: CompletionUsage | None) -> Usage:
    tokens_in = usage.prompt_tokens if usage else 0
    tokens_out = usage.completion_tokens if usage else 0
    return Usage(
        model=model,
        tokens_in=tokens_in,
        tokens_out=tokens_out,
        cost_eur=cost_eur(model, tokens_in, tokens_out),
    )


def prompt_filter_results(error: BadRequestError) -> Any:
    body = error.body if isinstance(error.body, dict) else {}
    inner = body.get("innererror")
    return inner.get("content_filter_result") if isinstance(inner, dict) else None


def choice_filter_results(error: ContentFilterFinishReasonError) -> Any:
    if error.completion is None or not error.completion.choices:
        return None
    return (error.completion.choices[0].model_extra or {}).get("content_filter_results")


def fired_category(results: Any) -> str | None:
    if not isinstance(results, dict):
        return None
    fired = [
        str(name)
        for name, result in results.items()
        if isinstance(result, dict) and result.get("filtered") is True
    ]
    if SELF_HARM_CATEGORY in fired:
        return SELF_HARM_CATEGORY
    return fired[0] if fired else None


def without_nul(value: Any) -> Any:
    if isinstance(value, str):
        return value.replace("\x00", "")
    if isinstance(value, list):
        return [without_nul(item) for item in value]
    if isinstance(value, dict):
        return {key: without_nul(item) for key, item in value.items()}
    return value


def step(
    name: StepName,
    summary: str,
    detail: dict[str, Any],
    started: float,
    usage: Usage | None = None,
) -> Step:
    duration_ms = round((time.perf_counter() - started) * 1000)
    return Step(name=name, summary=summary, detail=detail, duration_ms=duration_ms, usage=usage)


def filtered(
    steps: list[Step],
    at: Literal["select", "answer"],
    category: str | None,
    started: float,
    question: str = "",
) -> list[Step]:
    summary = f"The model's content filter refused at the {at} step, so Bloom stopped here."
    detail = {"rule": "model_content_filter", "at": at, "category": category}
    steps.append(step("guard", summary, detail, started))
    return finish(steps, "guarded", filtered_reply(category, question), [], question=question)


def finish(
    steps: list[Step],
    outcome: Outcome,
    text: str,
    claims: list[Claim],
    notes: list[str] | None = None,
    layout: Layout = "sentences",
    question: str = "",
) -> list[Step]:
    started = time.perf_counter()
    disclaimer = pick_reply(NOT_A_DOCTOR, NOT_A_DOCTOR_NL, question)
    footer = [] if outcome in ("declined", "handoff") else [disclaimer]
    answer = "\n\n".join([text, *(notes or []), *footer])
    reply = Reply(outcome=outcome, answer=answer, claims=claims, layout=layout)
    summary = {
        "answered": f"Answered with {len(claims)} sourced claims.",
        "not_enough_evidence": "Said there is not enough evidence instead of guessing.",
        "guarded": "Replied with fixed safety advice.",
        "declined": "Said this is outside what Bloom helps with.",
        "handoff": "Pointed to where this gets logged.",
    }[outcome]
    steps.append(step("reply", summary, reply.model_dump(), started))
    return steps


def source(label: str, candidate: Candidate) -> dict[str, Any]:
    return {
        "id": label,
        "chunk_id": str(candidate.chunk_id),
        "title": candidate.title,
        "publisher": candidate.publisher,
        "url": candidate.url,
        "tier": candidate.tier,
        "heading": candidate.heading,
        "locator": candidate.locator,
        "score": round(candidate.score, 5),
        "found_by": candidate.found_by,
    }


def context_summary(context: Context) -> str:
    profile = context.profile
    used = []
    details = [
        DIETS[profile.diet] if profile.diet else "",
        GOALS[profile.goal] if profile.goal else "",
    ]
    details.append("your note" if profile.note else "")
    if any(details):
        used.append(f"your profile ({', '.join(detail for detail in details if detail)})")
    if context.cycle_phase:
        used.append(f"your cycle phase ({context.cycle_phase})")
    if context.history:
        count = len(context.history)
        used.append(f"the last {count} message{'s' if count > 1 else ''} in this chat")
    if not used:
        return "Nothing about you was used: no profile, cycle phase or earlier messages."
    return f"Used {', '.join(used[:-1])} and {used[-1]}." if len(used) > 1 else f"Used {used[0]}."


def context_detail(context: Context) -> dict[str, Any]:
    profile = context.profile.model_dump(exclude={"weight_kg"}, exclude_none=True)
    return {
        "profile": profile,
        "cycle_phase": context.cycle_phase,
        "history": [exchange.model_dump() for exchange in context.history],
    }


def context_prompt(context: Context) -> str:
    profile = context.profile
    about = [f"diet: {DIETS[profile.diet]}" if profile.diet else ""]
    about.append(f"goal: {GOALS[profile.goal]}" if profile.goal else "")
    about.append(f"note: {profile.note}" if profile.note else "")
    lines = (
        [f"About the student: {'; '.join(part for part in about if part)}."] if any(about) else []
    )
    if context.cycle_phase:
        lines.append(f"Cycle: the student is {PHASES[context.cycle_phase]}.")
    if context.history:
        lines.append("Earlier in this chat, oldest first:")
        for exchange in context.history:
            lines.append(f"Student: {exchange.question}")
            lines.append(f"Bloom: {exchange.answer[:HISTORY_CHARS]}")
    if not lines:
        return ""
    return f"<context>\n{defuse(chr(10).join(lines))}\n</context>\n\n"


def documents_prompt(
    question: str,
    documents: dict[str, Candidate],
    context: Context | None = None,
    restated: str = "",
    background: frozenset[str] = frozenset(),
) -> str:
    understood = f"\nUnderstood as: {defuse(restated)}" if restated else ""
    parts = [
        f"{context_prompt(context or Context())}<question>\n{defuse(question)}\n</question>"
        f"{understood}"
    ]
    parts += [
        document_block(label, doc, background=label in background)
        for label, doc in documents.items()
    ]
    return "\n\n".join(parts)


def document_block(label: str, doc: Candidate, background: bool = False) -> str:
    values = {
        "id": label,
        "tier": doc.tier,
        "publisher": doc.publisher,
        "title": doc.title,
        "population": ", ".join(doc.population),
        "section": doc.heading,
    } | ({"role": "background"} if background else {})
    attributes = " ".join(
        f'{name}="{html.escape(str(value), quote=True)}"' for name, value in values.items()
    )
    return f"<document {attributes}>\n{defuse(doc.text.translate(PLAIN))}\n</document>"


def defuse(text: str) -> str:
    return TAG.sub(r"&lt;\1\2", text)


def verdicts_for(documents: dict[str, Candidate], selection: Selection) -> dict[str, Verdict]:
    verdicts: dict[str, Verdict] = {}
    for verdict in selection.verdicts:
        if verdict.id not in documents or verdict.id in verdicts:
            continue
        if verdict.decision == "reject" and verdict.reason == "lower_tier_conflict":
            # A conflicting lower-tier source stays visible as secondary, so it is never hidden.
            verdict = verdict.model_copy(update={"decision": "secondary"})
        verdicts[verdict.id] = verdict
    for label in documents:
        missing = Verdict(id=label, decision="reject", reason=None, note="No verdict given.")
        verdicts.setdefault(label, missing)
    return verdicts


def check_claims(
    claims: list[DraftClaim], selected: dict[str, Candidate]
) -> tuple[list[tuple[DraftClaim, Candidate]], list[str]]:
    supported = []
    failures = []
    for claim in claims:
        candidate = selected.get(claim.chunk_id)
        quote = comparable(claim.quote)
        name = f"the claim quoting {claim.quote[:60]!r}"
        if candidate is not None and quote not in comparable(candidate.text):
            others = (doc for doc in selected.values() if quote in comparable(doc.text))
            candidate = next(others, candidate)
        if candidate is None:
            failures.append(f"{name} cites {claim.chunk_id[:40]!r}, not a selected document")
        elif len(quote) < MIN_QUOTE_CHARS:
            failures.append(f"{name}: the quote is shorter than {MIN_QUOTE_CHARS} characters")
        elif quote not in comparable(candidate.text):
            failures.append(f"{name}: the quote is not in any selected document")
        elif not numbers(claim.text) <= numbers(REFERENCE.sub("", claim.quote)):
            failures.append(f"{name}: a number in the claim is not in its quote")
        else:
            supported.append((claim, candidate))
    return supported, failures


def comparable(text: str) -> str:
    # Case, dashes, quote marks, Markdown and reference marks are ignored; every other letter
    # and digit must match.
    text = TYPOGRAPHY.sub("", REFERENCE.sub("", text).translate(PLAIN))
    return normalize(text).casefold().strip(" .,;:!?\"'")


def numbers(text: str) -> set[float]:
    text = written_numbers(text)
    # A comma before three digits separates thousands (1,000); any other comma is a decimal.
    text = re.sub(r"(?<=\d),(?=\d{3}\b)", "", text).replace(",", ".")
    return {float(number) for number in re.findall(r"\d+(?:\.\d+)?", text)}


def written_numbers(text: str) -> str:
    text = COMPOUND.sub(
        lambda m: f"{NUMBER_WORDS[m[1].lower()] + ENGLISH_NUMBERS.index(m[2].lower()):g}", text
    )
    text = DUTCH_COMPOUND.sub(
        lambda m: f"{DUTCH_ONES.index(m[1].lower()) + 1 + NUMBER_WORDS[m[2].lower()]:g}", text
    )
    return NUMBER_WORD.sub(lambda m: f"{NUMBER_WORDS[m[0].lower()]:g}", text)


def cited(claim: DraftClaim, candidate: Candidate) -> Claim:
    return Claim(
        text=claim.text,
        quote=claim.quote,
        title=candidate.title,
        publisher=candidate.publisher,
        url=candidate.url,
        locator=candidate.locator,
        tier=candidate.tier,
    )
