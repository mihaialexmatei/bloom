import pytest
from pydantic import ValidationError

from bloom.goal_models import GoalSpec, GoalStep, Measure


def test_measure_requires_its_field() -> None:
    with pytest.raises(ValidationError):
        Measure(name="gym_reps")
    assert Measure(name="gym_reps", exercise_key="pullups").exercise_key == "pullups"
    with pytest.raises(ValidationError):
        Measure(name="food_group", food_group="vegetables", sport_id="walking")
    with pytest.raises(ValidationError):
        Measure(name="gym_sets", exercise_key="own:dead hang")  # sets need min_reps


def test_goal_spec_round_trips() -> None:
    spec = GoalSpec(
        kind="habit",
        title="Walk 30 minutes a day",
        measure=Measure(name="sport_minutes", sport_id="walking"),
        target_amount=30,
        target_times_per_week=7,
    )
    assert GoalSpec.model_validate(spec.model_dump()) == spec
    step = GoalStep(label="Walk 15 min", measure=spec.measure, amount=15, times_per_week=3)
    assert GoalStep.model_validate(step.model_dump()) == step
