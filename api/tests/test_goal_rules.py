from bloom.goal_models import GoalSpec, GoalStep, Measure
from bloom.goal_rules import check_ladder, stage, swap_amount, table_ladder

WALK = Measure(name="sport_minutes", sport_id="walking")
RUN = Measure(name="sport_distance", sport_id="running")
PULLUP = Measure(name="gym_reps", exercise_key="pullups")
HANG = Measure(name="gym_sets", exercise_key="own:dead hang", min_reps=1)
NEGATIVE = Measure(name="gym_sets", exercise_key="own:negative pull-up", min_reps=1)
VEG = Measure(name="food_group", food_group="vegetables")


def spec(measure: Measure, amount: float, times: int, kind: str = "habit") -> GoalSpec:
    return GoalSpec.model_validate(
        {
            "kind": kind,
            "title": "Goal",
            "measure": measure.model_dump(),
            "target_amount": amount,
            "target_times_per_week": times,
        }
    )


def steps(measure: Measure, *pairs: tuple[float, int]) -> list[GoalStep]:
    return [GoalStep(label="s", measure=measure, amount=a, times_per_week=t) for a, t in pairs]


def test_table_ladder_walk_30_min_daily() -> None:
    goal = spec(WALK, 30, 7)
    ladder = table_ladder(goal, None)
    assert [s.amount for s in ladder] == [15, 22, 30, 30, 30]
    assert [s.times_per_week for s in ladder] == [3, 4, 5, 6, 7]
    assert check_ladder(goal, ladder, None) == []


def test_check_rejects_big_minute_jump() -> None:
    reasons = check_ladder(spec(WALK, 30, 3), steps(WALK, (15, 3), (30, 3), (30, 3)), None)
    assert any("+15 > +7.5" in reason for reason in reasons)


def test_check_rejects_wrong_last_step() -> None:
    reasons = check_ladder(spec(WALK, 30, 3), steps(WALK, (15, 3), (20, 3), (25, 3)), None)
    assert "last step is not the target" in reasons


def test_check_rejects_two_steps() -> None:
    reasons = check_ladder(spec(WALK, 20, 3), steps(WALK, (15, 3), (20, 3)), None)
    assert "3 to 5 steps needed, got 2" in reasons


def test_first_step_may_start_at_current_level() -> None:
    goal = spec(WALK, 40, 3)
    assert check_ladder(goal, steps(WALK, (25, 3), (32, 3), (40, 3)), 25) == []
    assert any(
        "step 1 starts above" in r
        for r in check_ladder(goal, steps(WALK, (26, 3), (33, 3), (40, 3)), 25)
    )


def test_skill_ladder_may_change_exercise() -> None:
    goal = spec(PULLUP, 1, 2, kind="skill")
    ladder = [
        GoalStep(label="Dead hang", measure=HANG, amount=3, times_per_week=2),
        GoalStep(label="Negatives", measure=NEGATIVE, amount=3, times_per_week=2),
        GoalStep(label="Pull-up", measure=PULLUP, amount=1, times_per_week=2),
    ]
    assert check_ladder(goal, ladder, None) == []
    assert check_ladder(spec(PULLUP, 1, 2, kind="habit"), ladder, None) != []


def test_table_ladder_run_5k() -> None:
    goal = spec(RUN, 5, 2, kind="performance")
    ladder = table_ladder(goal, 3)
    assert ladder[0].amount == 3
    assert ladder[-1].amount == 5
    assert len(ladder) <= 5
    assert check_ladder(goal, ladder, 3, table=True) == []


def test_table_ladder_short_goal_still_has_three_steps() -> None:
    goal = spec(VEG, 1, 3, kind="food")
    ladder = table_ladder(goal, None)
    assert len(ladder) == 3
    assert check_ladder(goal, ladder, None) == []


def test_swap_amount() -> None:
    assert swap_amount(steps(WALK, (30, 3))[0]) == 15
    assert swap_amount(steps(VEG, (1, 3))[0]) == 1
    assert swap_amount(steps(RUN, (3, 2))[0]) == 1.5
    assert swap_amount(steps(HANG, (3, 2))[0]) == 1


def test_stage() -> None:
    assert [stage(i, 4) for i in range(4)] == ["seed", "sprout", "sprout", "bloom"]


def test_table_labels_start_with_a_capital() -> None:
    labels = [s.label for s in table_ladder(spec(VEG, 2, 7, kind="food"), None)]
    assert labels[0] == "Vegetables at 2 meals a day, 3 days a week"
    assert all(label[0].isupper() for label in labels)


def test_skill_ladder_new_exercise_still_has_caps() -> None:
    goal = spec(PULLUP, 1, 2, kind="skill")
    squat = Measure(name="gym_kg", exercise_key="barbell_squat", min_reps=1)
    jump = [
        GoalStep(label="Dead hang", measure=HANG, amount=3, times_per_week=2),
        GoalStep(label="Heavy squat", measure=squat, amount=200, times_per_week=2),
        GoalStep(label="Pull-up", measure=PULLUP, amount=1, times_per_week=2),
    ]
    assert check_ladder(goal, jump, None) != []
    big = [
        GoalStep(label="Dead hang", measure=HANG, amount=3, times_per_week=2),
        GoalStep(label="Negatives", measure=NEGATIVE, amount=12, times_per_week=2),
        GoalStep(label="Pull-up", measure=PULLUP, amount=1, times_per_week=2),
    ]
    assert any("step 2 starts above" in r for r in check_ladder(goal, big, None))


def test_extreme_targets_fail_even_table_ladders() -> None:
    extreme = spec(RUN, 100, 7)
    ladder = table_ladder(extreme, None)
    assert any("safe ceiling" in r for r in check_ladder(extreme, ladder, None, table=True))
    heavy_week = spec(RUN, 20, 5)
    assert any(
        "weekly distance" in r
        for r in check_ladder(heavy_week, table_ladder(heavy_week, None), None, table=True)
    )
