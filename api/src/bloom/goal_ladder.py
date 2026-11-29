"""The weekly goal rule (goal-ladder-v1): up only when it felt easy, never back to the start.

Each decision is stored as a 'rule' trace with its rule id, so the card can say why a step changed.
"""

from dataclasses import dataclass
from typing import Literal

from bloom.goal_models import Feeling

POLICY_VERSION = "goal-ladder-v1"
GoalRuleId = Literal["G-UP", "G-STAY", "G-PART", "G-DOWN"]

SUMMARIES: dict[str, str] = {
    "G-UP": "That felt easy, so here's the next step.",
    "G-STAY": "Same step for another week.",
    "G-PART": "Some of it got done. Same step, no rush.",
    "G-DOWN": "A lighter week. We'll take a smaller step.",
    "reached": "You reached your goal. It's in bloom.",
}


@dataclass(frozen=True)
class Decision:
    rule: GoalRuleId
    step_after: int
    reached: bool
    summary: str


def decide(
    current_step: int, step_count: int, count: int, times_per_week: int, feeling: Feeling | None
) -> Decision:
    if count >= times_per_week:
        if feeling != "easy":
            return Decision("G-STAY", current_step, False, SUMMARIES["G-STAY"])
        if current_step >= step_count - 1:
            return Decision("G-UP", current_step, True, SUMMARIES["reached"])
        return Decision("G-UP", current_step + 1, False, SUMMARIES["G-UP"])
    if count > 0:
        return Decision("G-PART", current_step, False, SUMMARIES["G-PART"])
    return Decision("G-DOWN", max(current_step - 1, 0), False, SUMMARIES["G-DOWN"])
