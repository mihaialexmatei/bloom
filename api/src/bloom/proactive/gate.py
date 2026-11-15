"""The gentleness gate: hard limits that can always say no, checked before any card is written.

A held-back trigger costs nothing and leaves its reason in the trace.
"""

from datetime import datetime, time, timedelta
from typing import Any

from bloom.proactive.models import TodayRequest, rule

GATE_VERSION = "gate/1"
MAX_PER_DAY = 2

PACE_OPT_INS = {
    "gentle": {"weekly_ideas", "seasonal", "low_energy"},
    "weekly": {"weekly_ideas"},
    "quiet": set(),
}
PACE_LABELS = {
    "gentle": "A few times a week",
    "weekly": "Only on Sundays",
    "quiet": "Only when I ask",
}
OPT_IN_LABELS = {
    "weekly_ideas": "weekly food ideas",
    "seasonal": "seasonal ideas",
    "low_energy": "gentle swaps on low-energy days",
}


def in_quiet_hours(moment: time, start: time, end: time) -> bool:
    """True inside [start, end); handles hours that wrap past midnight, like 21:00–08:00."""
    if start <= end:
        return start <= moment < end
    return moment >= start or moment < end


def gentleness_gate(
    trigger: dict[str, Any],
    occurrence: str | None,
    ctx: dict[str, Any],
    request: TodayRequest,
    made: int,
) -> dict[str, Any]:
    """Seven rules; the card may be written only if all pass. `made` = cards created this run."""
    s, now = request.settings, ctx["now"]

    def local(moment: datetime) -> datetime:
        return moment.replace(tzinfo=now.tzinfo) if moment.tzinfo is None else moment

    history = request.history
    shown_today = [
        c for c in history if local(c.created_at).date() == ctx["today"] and c.status != "later"
    ]
    same = [c for c in history if c.trigger_id == trigger["id"] and c.status != "later"]
    too_recent = [
        c for c in same if now - local(c.created_at) < timedelta(days=trigger["cooldown_days"])
    ]
    sent_before = [c for c in same if c.occurrence == occurrence]
    snoozed = [
        c
        for c in history
        if c.trigger_id == trigger["id"]
        and c.occurrence == occurrence
        and c.status == "later"
        and local(c.created_at).date() == ctx["today"]
    ]
    opted_in = trigger["opt_in"] in PACE_OPT_INS[s.pace]
    quiet = in_quiet_hours(now.time(), s.quiet_from, s.quiet_until)
    hours = f"{s.quiet_from:%H:%M}–{s.quiet_until:%H:%M}"
    pace, kind = PACE_LABELS[s.pace], OPT_IN_LABELS[trigger["opt_in"]]
    count = len(shown_today) + made

    rules = [
        rule(
            "G1.opted-in",
            [] if opted_in else [f"You chose “{pace}”, which leaves out {kind}."],
            f"You chose “{pace}”, which includes {kind}.",
        ),
        rule(
            "G2.not-muted",
            ["You paused this kind of idea."] if trigger["id"] in s.muted else [],
            "You haven't said “not this kind”.",
        ),
        rule(
            "G3.quiet-hours",
            [f"It's {now:%H:%M}, inside your quiet hours ({hours})."] if quiet else [],
            f"It's {now:%H:%M}, outside your quiet hours ({hours}).",
        ),
        rule(
            "G4.daily-cap",
            [f"{count} of at most {MAX_PER_DAY} ideas today."] if count >= MAX_PER_DAY else [],
            f"{count} of at most {MAX_PER_DAY} ideas today.",
        ),
        rule(
            "G5.cooldown",
            [
                f"This kind waits {trigger['cooldown_days']} day(s) between cards. "
                "The last one is too recent."
            ]
            if too_recent
            else [],
            f"This kind waits {trigger['cooldown_days']} day(s) between cards.",
        ),
        rule(
            "G6.once-per-occurrence",
            ["Already sent for this occurrence."] if sent_before else [],
            "Not sent before.",
        ),
        rule(
            "G7.snooze",
            ["You said “later” today; it can come back tomorrow at most."] if snoozed else [],
            "Not snoozed.",
        ),
    ]
    return {"name": "Gentleness gate", "passed": all(r["passed"] for r in rules), "rules": rules}
