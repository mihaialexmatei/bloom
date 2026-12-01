from uuid import uuid4

from bloom.review_checks import check_draft, keep_passing, summary_failed
from bloom.review_models import Change, Fact, Idea, ReviewDraft

FACTS = [
    Fact(id="gym.workouts", value=3, label="gym workouts"),
    Fact(id="gym.pain", value=0, label="pain"),
    Fact(id="sport.minutes", value=45, label="sport minutes"),
    Fact(id="meals.days_logged", value=5, label="days with a meal logged"),
    Fact(id="meals.group_days.legumes", value=1, label="days with legumes"),
]
HARD_SQUAT = Fact(id="gym.hard_in_a_row.barbell_squat", value=2, label="Barbell Squat: hard")
PAIN = Fact(id="gym.pain", value=1, label="pain")
GOAL = uuid4()


def step_amount(amount: float) -> Fact:
    return Fact(id=f"goal.{GOAL}.amount", value=amount, label="amount of the current step")


def idea(**changes: object) -> Idea:
    fields: dict[str, object] = {
        "kind": "food",
        "area": "food",
        "text": "Add beans or lentils to a meal on two days.",
        "source_label": "S1",
    }
    return Idea.model_validate(fields | changes)


def checks(
    draft: ReviewDraft, facts: list[Fact] = FACTS, labels: set[str] | None = None
) -> list[str]:
    return [r.check for r in check_draft(draft, facts, {"S1"} if labels is None else labels)]


GOOD = ReviewDraft(
    summary="Three gym workouts and 45 minutes of sport this week. Meals were logged on 5 days.",
    ideas=[
        idea(),
        idea(kind="keep", area="gym", text="Keep your 3 workouts.", source_label="gym.workouts"),
    ],
)


def test_good_draft_passes() -> None:
    assert check_draft(GOOD, FACTS, {"S1"}) == []


def test_invented_number_fails() -> None:
    draft = ReviewDraft(summary="You ran 12 km this week.", ideas=[])
    results = check_draft(draft, FACTS, set())
    assert [(r.check, r.idea) for r in results] == [("R-NUM", None)]
    assert "12" in results[0].reason


def test_seven_days_is_always_allowed() -> None:
    assert checks(ReviewDraft(summary="Over the 7 days you moved on most.", ideas=[])) == []


def test_number_in_a_goal_title_is_allowed() -> None:
    goal = Fact(id=f"goal.{uuid4()}.done", value=2, label="days that met the goal 'Walk 30 min'")
    draft = ReviewDraft(summary="Your Walk 30 min goal met its step on 2 days.", ideas=[])
    assert checks(draft, [*FACTS, goal]) == []


def test_idea_may_use_its_own_change_numbers() -> None:
    change = Change(measure="sport_minutes", before=20, after=25)  # goal step is 20
    more = idea(
        kind="more",
        area="sport",
        text="Walk 25 minutes instead of 20, 5 more.",
        change=change,
        goal_id=GOAL,
        source_label="sport.minutes",
    )
    assert checks(ReviewDraft(summary="", ideas=[more]), [*FACTS, step_amount(20)]) == []


def test_more_load_after_two_hard_fails() -> None:
    more = idea(
        kind="more",
        area="gym",
        text="Add a little weight to your squats.",
        exercise_key="barbell_squat",
        source_label="S1",
    )
    results = check_draft(ReviewDraft(summary="", ideas=[more]), [*FACTS, HARD_SQUAT], {"S1"})
    assert [(r.check, r.idea) for r in results] == [("R-LOAD", 0)]


def test_more_load_on_another_exercise_is_fine() -> None:
    more = idea(
        kind="more",
        area="gym",
        text="Add a set of rows.",
        exercise_key="bent_over_row",
        source_label="S1",
    )
    assert checks(ReviewDraft(summary="", ideas=[more]), [*FACTS, HARD_SQUAT]) == []


def test_more_load_with_pain_fails() -> None:
    more = idea(
        kind="more",
        area="gym",
        text="Add a set of rows.",
        exercise_key="bent_over_row",
        source_label="S1",
    )
    facts = [f for f in FACTS if f.id != "gym.pain"] + [PAIN]
    assert checks(ReviewDraft(summary="", ideas=[more]), facts) == ["R-LOAD"]


def test_step_above_cap_fails() -> None:
    change = Change(measure="sport_minutes", before=20, after=40)  # cap is +10
    more = idea(
        kind="more",
        area="sport",
        text="Walk 40 minutes instead of 20.",
        change=change,
        goal_id=GOAL,
        source_label="sport.minutes",
    )
    assert checks(ReviewDraft(summary="", ideas=[more]), [*FACTS, step_amount(20)]) == ["R-STEP"]


def test_minutes_above_day_max_fails() -> None:
    change = Change(measure="sport_minutes", before=115, after=125)
    more = idea(
        kind="more",
        area="sport",
        text="Ride 125 minutes instead of 115.",
        change=change,
        goal_id=GOAL,
        source_label="sport.minutes",
    )
    assert checks(ReviewDraft(summary="", ideas=[more]), [*FACTS, step_amount(115)]) == ["R-STEP"]


def test_uncited_idea_fails() -> None:
    assert checks(ReviewDraft(summary="", ideas=[idea(source_label="S9")])) == ["R-CITE"]


def test_weight_idea_fails() -> None:
    body = idea(text="Skip snacks to lose weight before summer.")
    assert checks(ReviewDraft(summary="", ideas=[body])) == ["R-BODY"]


def test_pressure_word_fails() -> None:
    draft = ReviewDraft(summary="You missed two gym sessions.", ideas=[])
    assert checks(draft) == ["R-TONE"]


def test_exclamation_fails() -> None:
    assert checks(ReviewDraft(summary="Great week!", ideas=[])) == ["R-TONE"]


def test_keep_passing_drops_only_failed_ideas() -> None:
    bad = idea(source_label="S9")
    draft = ReviewDraft(summary="You missed a lot.", ideas=[GOOD.ideas[0], bad, GOOD.ideas[1]])
    failures = check_draft(draft, FACTS, {"S1"})
    kept = keep_passing(draft, failures)
    assert kept.ideas == [GOOD.ideas[0], GOOD.ideas[1]]
    assert kept.summary == draft.summary
    assert summary_failed(failures)


def test_change_without_a_goal_step_fails() -> None:
    change = Change(measure="sport_minutes", before=60, after=70)
    more = idea(kind="more", area="sport", text="Run 70 minutes next week.", change=change)
    assert sorted(checks(ReviewDraft(summary="", ideas=[more]))) == ["R-NUM", "R-STEP"]


def test_change_not_from_the_current_step_fails() -> None:
    change = Change(measure="sport_minutes", before=60, after=70)
    more = idea(
        kind="more", area="goal", text="Run 70 minutes next week.", change=change, goal_id=GOAL
    )
    facts = [*FACTS, step_amount(20)]
    assert sorted(checks(ReviewDraft(summary="", ideas=[more]), facts)) == ["R-NUM", "R-STEP"]


def test_gym_change_on_a_goal_after_two_hard_fails() -> None:
    change = Change(measure="gym_kg", before=40, after=42)
    more = idea(
        kind="more", area="goal", text="Squat 42 kg next week.", change=change, goal_id=GOAL
    )
    facts = [*FACTS, step_amount(40), HARD_SQUAT]
    assert checks(ReviewDraft(summary="", ideas=[more]), facts) == ["R-LOAD"]


def test_body_shape_fails() -> None:
    for text in ("Burn some fat with an extra run.", "Tone your belly with planks."):
        assert checks(ReviewDraft(summary="", ideas=[idea(text=text)])) == ["R-BODY"], text


def test_cite_reason_holds_no_label() -> None:
    draft = ReviewDraft(summary="", ideas=[idea(source_label="own:grandma lift")])
    (result,) = check_draft(draft, FACTS, {"S1"})
    assert result.check == "R-CITE"
    assert "grandma" not in result.reason
