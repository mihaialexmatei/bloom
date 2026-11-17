"""The proactive engine: trigger → gentleness gate → context → candidates → wording → tone guard.

Runs for one person at a chosen local time. The scheduled job (python -m bloom.proactive) and
the API call the same function, so a Sunday card can be demonstrated on any day. Every trigger
leaves a result, including those that did not fire or were held back, so "why so quiet?" has an
answer too.
"""

import uuid
from datetime import datetime, timedelta
from typing import Any

from bloom.proactive import cards
from bloom.proactive.gate import GATE_VERSION, gentleness_gate
from bloom.proactive.models import TodayRequest
from bloom.proactive.tone import TONE_VERSION, tone_guard
from bloom.proactive.triggers import TIMEZONES, TRIGGERS, TRIGGERS_VERSION, make_context

ENGINE_VERSION = f"{TRIGGERS_VERSION} · {GATE_VERSION} · {TONE_VERSION}"
CARD_LIFETIME = timedelta(days=2)  # an ignored card fades; nothing escalates
WRITE_NOTE = (
    "Reviewed template wording filled with the chosen candidates. No language model was called."
)


def local_now(request: TodayRequest) -> datetime:
    tz = TIMEZONES[request.region]
    if request.now is None:
        return datetime.now(tz)
    return (
        request.now.replace(tzinfo=tz) if request.now.tzinfo is None else request.now.astimezone(tz)
    )


def label(now: datetime, region: str) -> str:
    """'Sunday 25 October, 19:20 in Kortrijk'."""
    return f"{now:%A} {now.day} {now:%B}, {now:%H:%M} in {cards.REGION_NAMES[region]}"


def evaluate_trigger(
    trigger: dict[str, Any], ctx: dict[str, Any], request: TodayRequest, made: int
) -> dict[str, Any]:
    steps: list[dict[str, Any]] = []

    def add_step(name: str, title: str, summary: str, details: dict[str, Any]) -> None:
        steps.append(
            {
                "seq": len(steps),
                "name": name,
                "title": title,
                "summary": summary,
                "details": details,
            }
        )

    def result(outcome: str, summary: str, card: dict[str, Any] | None = None) -> dict[str, Any]:
        return {
            "trigger_id": trigger["id"],
            "outcome": outcome,
            "summary": summary,
            "steps": steps,
            "card": card,
        }

    # 1. Why now: does the trigger's rule fire?
    fired, reason, occurrence = trigger["check"](ctx)
    add_step(
        "trigger",
        "Why now",
        reason,
        {
            "trigger_id": trigger["id"],
            "version": TRIGGERS_VERSION,
            "fired": fired,
            "rule": trigger["rule"],
            "reason": reason,
            "occurrence": occurrence,
        },
    )
    if not fired:
        return result("not_due", reason)

    # 2. Gentleness gate: seven rules, any of which can say no.
    gate = gentleness_gate(trigger, occurrence, ctx, request, made)
    blocked = [r for r in gate["rules"] if not r["passed"]]
    summary = (
        f"Held back: {blocked[0]['detail']}"
        if blocked
        else f"All {len(gate['rules'])} gentleness checks passed."
    )
    add_step("gate", "Gentleness gate", summary, {"gate_version": GATE_VERSION, "checkpoint": gate})
    if blocked:
        return result("blocked", summary)

    # 3. What Bloom looked at.
    meals_week = sum(1 for m in request.recent_meals if m.date > ctx["today"] - timedelta(days=7))
    diet = "vegetarian" if request.vegetarian else "no diet set"
    add_step(
        "context",
        "What Bloom looked at",
        f"{ctx['season'].capitalize()} in {cards.REGION_NAMES[ctx['region']]}, "
        f"{ctx['part_of_day']}; {diet}; {meals_week} meal(s) logged this week.",
        {
            "local_time": label(ctx["now"], ctx["region"]),
            "season": ctx["season"],
            "part_of_day": ctx["part_of_day"],
            "region": ctx["region"],
            "pace": request.settings.pace,
            "vegetarian": request.vegetarian,
            "dislikes": request.dislikes,
            "meals_last_7_days": meals_week,
        },
    )

    # 4. Why these ideas: candidates chosen in code.
    if trigger["kind"] == "food_ideas":
        decisions, kept = cards.food_candidates(ctx, request)
        source = f"meal ideas catalog ({cards.meal_ideas()['version']})"
    else:
        decisions, kept = cards.SWAPS, []
        source = "swap table v1"
    used = [d for d in decisions if d["verdict"] == "use"]
    add_step(
        "candidates",
        "Why these ideas",
        f"{len(used)} of {len(decisions)} fit; the rest are set aside with a reason.",
        {"source": source, "considered": len(decisions), "decisions": decisions},
    )
    if not used:
        return result("no_candidates", "Nothing fits right now, so no card.")

    # 5. Wording, from a reviewed template.
    card = cards.food_card(trigger["id"], ctx, request, kept) if kept else cards.swap_card()
    add_step(
        "write",
        "Wording",
        "Filled from a reviewed template. No model call.",
        {"mode": "template", "model": None, "note": WRITE_NOTE},
    )

    # 6. Tone guard: a card that fails is replaced by the plain fallback.
    tone = tone_guard(card["title"], card["body"], actions=1)
    if not tone["passed"]:
        card = cards.FALLBACK
    summary = (
        f"All {len(tone['rules'])} tone checks passed."
        if tone["passed"]
        else "Failed; a plain fallback card is shown."
    )
    add_step(
        "tone", "Tone check", summary, {"checkpoint": tone, "fallback_used": not tone["passed"]}
    )

    card = {
        **card,
        "id": str(uuid.uuid4()),
        "trigger_id": trigger["id"],
        "occurrence": f"{trigger['id']}:{occurrence}",
        "kind": trigger["kind"],
        "created_at": ctx["now"].isoformat(),
        "expires_at": (ctx["now"] + CARD_LIFETIME).isoformat(),
        "model": None,
        "cost_eur": 0.0,
    }
    return result("card", f"Card ready: {card['title']}", card)


def run_today(request: TodayRequest) -> dict[str, Any]:
    now = local_now(request)
    ctx = make_context(now, request.region, list(request.events))
    results: list[dict[str, Any]] = []
    made: list[dict[str, Any]] = []
    for trigger in TRIGGERS:
        outcome = evaluate_trigger(trigger, ctx, request, made=len(made))
        results.append(outcome)
        if outcome["card"]:
            made.append(outcome["card"])
    return {
        "local_time": now.isoformat(),
        "local_label": label(now, request.region),
        "engine_version": ENGINE_VERSION,
        "results": results,
        "cards": made,
    }
