"""The progression rule: what to lift next time, from today's sets and how they felt.

Plain code, no model. Every outcome has a rule id that the "Why?" button shows. Pain is checked
first, then the cycle rule, then the rating. The steps (+2.5 / +5 kg, 8-12 reps, 10% lighter) are
our own choice, in line with the ACSM 2009 position stand on progression models.
"""

import math
from collections.abc import Sequence
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from bloom.exercise_catalog import Region

Rating = Literal["easy", "good", "hard", "too_much"]
RuleId = Literal["P", "R", "N", "E1", "G1", "H1", "H2", "T1"]
POLICY_VERSION = "progression-v1"
PAIN_SOURCE = "https://www.nhs.uk/conditions/sprains-and-strains/"

STEP_SMALL = 2.5
STEP_LARGE = 5.0
BODYWEIGHT_STEP = 2
REP_FLOOR = 8
REP_CEILING = 12
LIGHTER = 0.9
PLATE = 2.5


class SetLog(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reps: int = Field(ge=1, le=100)
    kg: float | None = Field(default=None, ge=0, le=500)
    done: bool = True


class PastSession(BaseModel):
    rating: Rating | None
    pain: bool
    # True when that session's suggestion was rule R: it doesn't count when looking back.
    dip: bool


class Target(BaseModel):
    sets: int
    reps: int
    kg: float | None


class Suggestion(BaseModel):
    rule_id: RuleId
    target: Target
    reason: str
    rest: bool = False
    see_doctor: bool = False


def lighter(kg: float) -> float:
    """About 10% lighter, rounded down to a 2.5 kg plate, and always below kg unless kg is 0."""
    result = math.floor(kg * LIGHTER / PLATE) * PLATE
    if result >= kg:
        result = kg - PLATE
    return max(result, 0.0)


def _kg(kg: float | None) -> str:
    return f"{kg:g}"


def _top(sets: Sequence[SetLog]) -> tuple[SetLog, int]:
    """The heaviest done set (then the most reps), and how many sets were done.

    With nothing ticked, the planned sets stand in for the done ones.
    """
    done = [s for s in sets if s.done] or list(sets)
    top = max(done, key=lambda s: (s.kg if s.kg is not None else -1.0, s.reps))
    return top, len(done)


def _step(region: Region | None) -> float:
    return STEP_LARGE if region in ("lower", "full") else STEP_SMALL


def suggest(
    sets: Sequence[SetLog],
    rating: Rating | None,
    pain: bool,
    history: Sequence[PastSession],
    region: Region | None,
    weighted: bool,
    expected_dip: bool | None,
) -> Suggestion:
    """The next target for one exercise. history is the earlier sessions of it, newest first."""
    top, count = _top(sets)
    kg = top.kg if weighted else None
    reps = top.reps

    def target(new_reps: int, new_kg: float | None) -> Target:
        return Target(sets=count, reps=new_reps, kg=new_kg if weighted else None)

    def fewer() -> int:
        return max(reps - BODYWEIGHT_STEP, 1)

    def amount(new_kg: float | None, new_reps: int) -> str:
        return f"{_kg(new_kg)} kg" if new_kg is not None else f"{new_reps} reps"

    if pain:
        new_kg = lighter(kg) if kg is not None else None
        reason = (
            f"It hurt last time, so no increase: {amount(new_kg, reps)}"
            " and a rest if it still hurts (rule P)."
        )
        see_doctor = any(past.pain for past in history[:2])
        if see_doctor:
            reason += f" It hurt twice in a row now: please see a doctor or physio ({PAIN_SOURCE})."
        return Suggestion(
            rule_id="P",
            target=target(reps, new_kg),
            reason=reason,
            rest=True,
            see_doctor=see_doctor,
        )
    if expected_dip is True and rating in ("hard", "too_much"):
        return Suggestion(
            rule_id="R",
            target=target(reps, kg),
            reason="Hard in a phase where a dip is normal, so the same weight again."
            " It doesn't count as a stall (rule R).",
        )
    if rating is None:
        return Suggestion(
            rule_id="N",
            target=target(reps, kg),
            reason="No rating, so the same numbers again (rule N).",
        )
    if rating == "easy":
        if kg is None:
            new = target(reps + BODYWEIGHT_STEP, None)
        else:
            new = target(reps, kg + _step(region))
        return Suggestion(
            rule_id="E1",
            target=new,
            reason=f"Easy last time → {amount(new.kg, new.reps)}"
            " (rule E1: our own step, in line with ACSM 2009).",
        )
    if rating == "good":
        if kg is not None and reps >= REP_CEILING:
            new_kg = kg + _step(region)
            return Suggestion(
                rule_id="G1",
                target=target(REP_FLOOR, new_kg),
                reason=f"Good at {REP_CEILING} reps → {_kg(new_kg)} kg"
                f" for {REP_FLOOR} reps (rule G1).",
            )
        return Suggestion(
            rule_id="G1",
            target=target(reps + 1, kg),
            reason=f"Good last time → {reps + 1} reps (rule G1: reps first, then weight).",
        )
    if rating == "hard":
        previous = next((past for past in history if not past.dip), None)
        if previous is None or previous.rating != "hard":
            return Suggestion(
                rule_id="H1",
                target=target(reps, kg),
                reason="Hard last time, so the same weight again (rule H1).",
            )
        new = target(reps, lighter(kg)) if kg is not None else target(fewer(), None)
        return Suggestion(
            rule_id="H2",
            target=new,
            reason=f"Hard twice in a row → a bit lighter, {amount(new.kg, new.reps)} (rule H2).",
        )
    new = target(reps, lighter(kg)) if kg is not None else target(fewer(), None)
    return Suggestion(
        rule_id="T1",
        target=new,
        reason=f"Too much last time → {amount(new.kg, new.reps)}, or rest this exercise (rule T1).",
        rest=True,
    )
