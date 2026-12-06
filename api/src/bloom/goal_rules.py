"""Safety caps for goal ladders, and the table ladder used when the model's draft breaks them.

The model proposes a ladder and this code decides whether it may reach the student. Every number
here is a named constant so a test pins it.
"""

import math
from typing import Literal

from bloom.goal_models import MAX_STEPS, MIN_STEPS, GoalSpec, GoalStep, Measure, MeasureName

# The most a first step may ask, unless the student already does more (their current level).
FIRST_MAX: dict[MeasureName, float | None] = {
    "sport_minutes": 15,
    "sport_distance": 2.0,
    "gym_sets": 3,
    "gym_reps": 1,
    "gym_kg": None,  # no safe absolute start: the current level, or KG_START_SHARE of the target
    "food_group": 2,
}
KG_START_SHARE = 0.8
FIRST_DAYS_MAX = 3

# The most one step may add to the step before it.
MINUTES_STEP_MAX = 10
MINUTES_STEP_RATIO = 0.5
DAYS_STEP_MAX = 1
DISTANCE_STEP_RATIO = 0.10
KG_STEP_RATIO = 0.05
REPS_STEP_MAX = 2
SETS_STEP_MAX = 1
MEALS_STEP_MAX = 1
MINUTES_DAY_MAX = 120

# Realistic upper ceilings per measure so extreme targets ("run 100 km every day") are guarded.
TARGET_MAX: dict[MeasureName, float] = {
    "sport_minutes": 120,
    "sport_distance": 42.2,
    "gym_sets": 15,
    "gym_reps": 50,
    "gym_kg": 250,
    "food_group": 6,
}
WEEKLY_DISTANCE_MAX = 70.0
EXTREME_GOAL_REPLY = (
    "That target is beyond what Bloom can safely build a step-by-step ladder for. "
    "Try a smaller first milestone, or work with a qualified coach to plan it safely."
)
EXTREME_GOAL_REPLY_NL = (
    "Dat doel ligt veel hoger dan wat Bloom veilig stap voor stap kan opbouwen. "
    "Kies een kleinere eerste mijlpaal, of bespreek dit met een gekwalificeerde coach."
)

# The smallest amount each measure moves in.
UNIT: dict[MeasureName, float] = {
    "sport_minutes": 1,
    "sport_distance": 0.1,
    "gym_sets": 1,
    "gym_reps": 1,
    "gym_kg": 0.5,
    "food_group": 1,
}
SWAP_UNIT: dict[MeasureName, float] = UNIT | {"gym_kg": 2.5}
EPSILON = 1e-6
# A skill ladder may move through easier exercises, counted only as sets or reps.
SKILL_MEASURES = ("gym_sets", "gym_reps")

Stage = Literal["seed", "sprout", "bloom"]


def floor_unit(value: float, unit: float) -> float:
    return round(math.floor(value / unit + EPSILON) * unit, 2)


def allowed_increase(name: MeasureName, previous: float) -> float:
    match name:
        case "sport_minutes":
            return min(MINUTES_STEP_MAX, MINUTES_STEP_RATIO * previous)
        case "sport_distance":
            return DISTANCE_STEP_RATIO * previous
        case "gym_kg":
            return KG_STEP_RATIO * previous
        case "gym_reps":
            return REPS_STEP_MAX
        case "gym_sets":
            return SETS_STEP_MAX
        case "food_group":
            return MEALS_STEP_MAX


def first_cap(measure: Measure, target: float, current: float | None) -> float:
    cap = FIRST_MAX[measure.name]
    if cap is None:
        cap = floor_unit(target * KG_START_SHARE, UNIT[measure.name])
    return max(cap, current) if current is not None else cap


def unit_word(name: MeasureName) -> str:
    return {
        "sport_minutes": "min",
        "sport_distance": "km",
        "gym_sets": "sets",
        "gym_reps": "reps",
        "gym_kg": "kg",
        "food_group": "meals",
    }[name]


def target_reasons(spec: GoalSpec) -> list[str]:
    reasons: list[str] = []
    limit = TARGET_MAX[spec.measure.name]
    if spec.target_amount > limit + EPSILON:
        unit = unit_word(spec.measure.name)
        reasons.append(f"target {spec.target_amount:g} {unit} exceeds safe ceiling of {limit:g}")
    if (
        spec.measure.name == "sport_distance"
        and spec.target_amount * spec.target_times_per_week > WEEKLY_DISTANCE_MAX + EPSILON
    ):
        weekly = spec.target_amount * spec.target_times_per_week
        reasons.append(
            f"weekly distance {weekly:g} km exceeds safe ceiling of {WEEKLY_DISTANCE_MAX:g} km"
        )
    return reasons


def check_ladder(
    spec: GoalSpec, steps: list[GoalStep], current: float | None, *, table: bool = False
) -> list[str]:
    """Every reason the ladder may not reach the student; an empty list means it may.

    `table=True` is only for the table ladder's spread case, where a far target is reached in
    MAX_STEPS even steps: it skips the step-to-step caps but keeps every other check.
    """
    reasons = target_reasons(spec)
    if not MIN_STEPS <= len(steps) <= MAX_STEPS:
        reasons.append(f"{MIN_STEPS} to {MAX_STEPS} steps needed, got {len(steps)}")
    if not steps:
        return reasons
    last = steps[-1]
    if (
        last.measure != spec.measure
        or abs(last.amount - spec.target_amount) > EPSILON
        or last.times_per_week != spec.target_times_per_week
    ):
        reasons.append("last step is not the target")

    first = steps[0]
    level = current if first.measure == spec.measure else None
    cap = first_cap(first.measure, spec.target_amount, level)
    if first.amount > cap + EPSILON:
        shown = "none" if level is None else f"{level:g}"
        reasons.append(f"step 1 starts above {cap:g} (current level {shown})")
    if first.times_per_week > FIRST_DAYS_MAX:
        reasons.append(f"step 1 asks {first.times_per_week} days > {FIRST_DAYS_MAX}")

    for number, step in enumerate(steps, start=1):
        if spec.kind != "skill" and step.measure != spec.measure:
            reasons.append(f"step {number}: counts something other than the goal")
        if spec.kind == "skill" and step.measure.name not in SKILL_MEASURES:
            reasons.append(f"step {number}: a skill counts sets or reps")
        if step.measure.name == "sport_minutes" and step.amount > MINUTES_DAY_MAX:
            reasons.append(f"step {number}: over {MINUTES_DAY_MAX} minutes a day")

    for number, (before, after) in enumerate(zip(steps, steps[1:], strict=False), start=2):
        if after.times_per_week < before.times_per_week:
            reasons.append(f"step {number}: fewer days than step {number - 1}")
        elif not table and after.times_per_week - before.times_per_week > DAYS_STEP_MAX:
            more_days = after.times_per_week - before.times_per_week
            reasons.append(f"step {number}: days +{more_days} > +{DAYS_STEP_MAX}")
        if after.measure != before.measure:
            # A skill ladder moving to the next exercise starts it like a first step.
            cap = first_cap(after.measure, after.amount, None)
            if after.amount > cap + EPSILON:
                reasons.append(f"step {number} starts above {cap:g} for a new exercise")
            continue
        if after.amount < before.amount - EPSILON:
            reasons.append(f"step {number}: asks less than step {number - 1}")
            continue
        added = after.amount - before.amount
        limit = allowed_increase(after.measure.name, before.amount)
        if not table and added > limit + EPSILON:
            word = unit_word(after.measure.name)
            reasons.append(f"step {number}: {word} +{added:g} > +{limit:g}")
    return reasons


def step_label(measure: Measure, amount: float, times: int) -> str:
    what = (measure.sport_id or measure.exercise_key or measure.food_group or "").removeprefix(
        "own:"
    )
    what = what.replace("_", " ")
    days = f"{times} {'day' if times == 1 else 'days'} a week"
    match measure.name:
        case "sport_minutes":
            text = f"{amount:g} min of {'any sport' if what == 'any' else what}, {days}"
        case "sport_distance":
            text = f"{amount:g} km of {what}, {times} times a week"
        case "gym_sets":
            text = f"{amount:g} sets of {what}, {days}"
        case "gym_reps":
            text = f"{amount:g} {what} in one set, {days}"
        case "gym_kg":
            text = f"{what} at {amount:g} kg × {measure.min_reps}, {days}"
        case "food_group":
            text = f"{what} at {amount:g} {'meal' if amount == 1 else 'meals'} a day, {days}"
    return (text[:1].upper() + text[1:])[:80]


def table_ladder(spec: GoalSpec, current: float | None) -> list[GoalStep]:
    """The plain code ladder: the largest allowed steps from a safe start to the target."""
    measure, target, unit = spec.measure, spec.target_amount, UNIT[spec.measure.name]
    start = min(first_cap(measure, target, current), target)
    start_days = min(FIRST_DAYS_MAX, spec.target_times_per_week)

    amounts = [start]
    while amounts[-1] < target - EPSILON and len(amounts) <= MAX_STEPS:
        added = floor_unit(allowed_increase(measure.name, amounts[-1]), unit)
        if added <= 0:
            amounts = [target] * (MAX_STEPS + 1)  # can't grow in whole units: spread instead
            break
        amounts.append(min(round(amounts[-1] + added, 2), target))
    days = list(range(start_days, spec.target_times_per_week + 1))

    count = max(len(amounts), len(days))
    if count > MAX_STEPS:
        # Too far for the caps in MAX_STEPS steps: even steps, checked with table=True.
        count = MAX_STEPS
        span = MAX_STEPS - 1
        amounts = [floor_unit(start + (target - start) * i / span, unit) for i in range(count)]
        amounts[-1] = target
        reach = spec.target_times_per_week - start_days
        days = [start_days + round(reach * i / span) for i in range(count)]
    amounts += [amounts[-1]] * (count - len(amounts))
    days += [days[-1]] * (count - len(days))

    # A goal close to where the student starts still gets MIN_STEPS: add easier steps in front.
    while len(amounts) < MIN_STEPS:
        amounts.insert(0, easier(measure.name, amounts[0]))
        days.insert(0, max(1, days[0] - 1))

    return [
        GoalStep(label=step_label(measure, a, d), measure=measure, amount=a, times_per_week=d)
        for a, d in zip(amounts, days, strict=True)
    ]


def easier(name: MeasureName, amount: float) -> float:
    """The largest amount below `amount` that the step-to-step caps allow to grow into it."""
    unit = UNIT[name]
    match name:
        case "sport_minutes":
            low = max(amount / (1 + MINUTES_STEP_RATIO), amount - MINUTES_STEP_MAX)
        case "sport_distance":
            low = amount / (1 + DISTANCE_STEP_RATIO)
        case "gym_kg":
            low = amount / (1 + KG_STEP_RATIO)
        case "gym_reps":
            low = amount - REPS_STEP_MAX
        case "gym_sets":
            low = amount - SETS_STEP_MAX
        case "food_group":
            low = amount - MEALS_STEP_MAX
    return max(unit, round(math.ceil(low / unit - EPSILON) * unit, 2))


def swap_amount(step: GoalStep) -> float:
    """Low-energy swap (F29): half of today's step, in whole units, never less than one unit."""
    unit = SWAP_UNIT[step.measure.name]
    return max(unit, floor_unit(step.amount / 2, unit))


def stage(index: int, count: int) -> Stage:
    if index == 0:
        return "seed"
    return "bloom" if index >= count - 1 else "sprout"
