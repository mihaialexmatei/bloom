from datetime import date
from uuid import uuid4

import pytest

from bloom.cycle import expected_dip
from bloom.progression import PAIN_SOURCE, PastSession, SetLog, Target, lighter, suggest

BENCH = [SetLog(reps=8, kg=40), SetLog(reps=8, kg=40), SetLog(reps=7, kg=40)]
SQUAT = [SetLog(reps=5, kg=60)] * 3
PUSH_UPS = [SetLog(reps=10, kg=None)] * 3
HARD = PastSession(rating="hard", pain=False, dip=False)
GOOD = PastSession(rating="good", pain=False, dip=False)


def test_easy_adds_2_5_upper() -> None:
    s = suggest(BENCH, "easy", False, [], "upper", True, None)
    assert (s.rule_id, s.target) == ("E1", Target(sets=3, reps=8, kg=42.5))
    assert s.reason == "Easy last time → 42.5 kg (rule E1: our own step, in line with ACSM 2009)."


def test_easy_adds_5_lower_and_full() -> None:
    assert suggest(SQUAT, "easy", False, [], "lower", True, None).target.kg == 65
    assert suggest(SQUAT, "easy", False, [], "full", True, None).target.kg == 65


def test_easy_on_an_own_exercise_adds_2_5() -> None:
    assert suggest(SQUAT, "easy", False, [], None, True, None).target.kg == 62.5


def test_good_adds_a_rep() -> None:
    s = suggest(BENCH, "good", False, [], "upper", True, None)
    assert (s.rule_id, s.target) == ("G1", Target(sets=3, reps=9, kg=40))
    assert s.reason == "Good last time → 9 reps (rule G1: reps first, then weight)."


def test_good_at_12_reps_adds_weight_and_goes_back_to_8() -> None:
    s = suggest([SetLog(reps=12, kg=40)] * 3, "good", False, [], "upper", True, None)
    assert (s.rule_id, s.target) == ("G1", Target(sets=3, reps=8, kg=42.5))
    assert s.reason == "Good at 12 reps → 42.5 kg for 8 reps (rule G1)."


def test_hard_once_holds() -> None:
    s = suggest(BENCH, "hard", False, [GOOD], "upper", True, None)
    assert (s.rule_id, s.target) == ("H1", Target(sets=3, reps=8, kg=40))
    assert s.reason == "Hard last time, so the same weight again (rule H1)."


def test_hard_twice_goes_lighter() -> None:
    s = suggest(BENCH, "hard", False, [HARD], "upper", True, None)
    assert (s.rule_id, s.target.kg) == ("H2", 35.0)
    assert s.reason == "Hard twice in a row → a bit lighter, 35 kg (rule H2)."


def test_never_up_after_hard_twice() -> None:
    for kg in (2.5, 5, 7.5, 20, 41, 100):
        s = suggest([SetLog(reps=8, kg=kg)], "hard", False, [HARD], "lower", True, None)
        assert s.target.kg is not None and s.target.kg < kg


def test_dip_session_is_skipped_when_looking_back() -> None:
    dip = PastSession(rating="hard", pain=False, dip=True)
    assert suggest(BENCH, "hard", False, [dip, GOOD], "upper", True, None).rule_id == "H1"
    assert suggest(BENCH, "hard", False, [dip, HARD], "upper", True, None).rule_id == "H2"


def test_too_much_is_lighter_and_rest() -> None:
    s = suggest(BENCH, "too_much", False, [], "upper", True, None)
    assert (s.rule_id, s.target.kg, s.rest) == ("T1", 35.0, True)
    assert s.reason == "Too much last time → 35 kg, or rest this exercise (rule T1)."


def test_pain_beats_everything() -> None:
    s = suggest(BENCH, "easy", True, [], "upper", True, True)
    assert (s.rule_id, s.target.kg, s.rest, s.see_doctor) == ("P", 35.0, True, False)
    assert s.reason == (
        "It hurt last time, so no increase: 35 kg and a rest if it still hurts (rule P)."
    )


def test_pain_twice_says_see_a_doctor() -> None:
    sore = PastSession(rating="good", pain=True, dip=False)
    s = suggest(BENCH, "good", True, [GOOD, sore], "upper", True, None)
    assert s.see_doctor
    assert s.reason.endswith(
        f" It hurt twice in a row now: please see a doctor or physio ({PAIN_SOURCE})."
    )
    long_ago = suggest(BENCH, "good", True, [GOOD, GOOD, sore], "upper", True, None)
    assert not long_ago.see_doctor


@pytest.mark.parametrize(("dip", "rule"), [(None, "H2"), (False, "H2"), (True, "R")])
def test_cycle_rule_needs_true(dip: bool | None, rule: str) -> None:
    s = suggest(BENCH, "hard", False, [HARD], "upper", True, dip)
    assert s.rule_id == rule


def test_cycle_rule_repeats_the_weight() -> None:
    s = suggest(BENCH, "too_much", False, [], "upper", True, True)
    assert (s.rule_id, s.target) == ("R", Target(sets=3, reps=8, kg=40))
    assert s.reason == (
        "Hard in a phase where a dip is normal, so the same weight again."
        " It doesn't count as a stall (rule R)."
    )


def test_cycle_rule_leaves_easy_alone() -> None:
    assert suggest(BENCH, "easy", False, [], "upper", True, True).rule_id == "E1"


def test_no_rating_repeats() -> None:
    s = suggest(BENCH, None, False, [HARD], "upper", True, None)
    assert (s.rule_id, s.target) == ("N", Target(sets=3, reps=8, kg=40))
    assert s.reason == "No rating, so the same numbers again (rule N)."


def test_bodyweight_moves_reps() -> None:
    easy = suggest(PUSH_UPS, "easy", False, [], "upper", False, None)
    assert easy.target == Target(sets=3, reps=12, kg=None)
    assert "None" not in easy.reason and "12 reps" in easy.reason
    good = suggest([SetLog(reps=15, kg=None)], "good", False, [], "upper", False, None)
    assert good.target.reps == 16
    hard = suggest(PUSH_UPS, "hard", False, [HARD], "upper", False, None)
    assert hard.target == Target(sets=3, reps=8, kg=None)
    assert "None" not in hard.reason
    too_much = suggest([SetLog(reps=2, kg=None)], "too_much", False, [], "core", False, None)
    assert too_much.target.reps == 1
    assert "None" not in suggest(PUSH_UPS, "good", True, [], "upper", False, None).reason


def test_top_set_is_the_heaviest_then_most_reps() -> None:
    sets = [SetLog(reps=10, kg=30), SetLog(reps=6, kg=45), SetLog(reps=8, kg=45)]
    s = suggest(sets, "hard", False, [], "upper", True, None)
    assert (s.target.kg, s.target.reps) == (45, 8)


def test_only_done_sets_count() -> None:
    sets = [SetLog(reps=8, kg=40), SetLog(reps=8, kg=50, done=False)]
    s = suggest(sets, "hard", False, [], "upper", True, None)
    assert (s.target.sets, s.target.kg) == (1, 40)


def test_no_done_sets_uses_planned_sets() -> None:
    sets = [SetLog(reps=8, kg=40, done=False)] * 3
    s = suggest(sets, None, False, [], "upper", True, None)
    assert s.target == Target(sets=3, reps=8, kg=40)


@pytest.mark.parametrize(
    ("kg", "result"), [(2.5, 0.0), (5, 2.5), (40, 35.0), (41, 35.0), (100, 90.0), (0, 0.0)]
)
def test_lighter(kg: float, result: float) -> None:
    assert lighter(kg) == result


def test_expected_dip_is_off_until_cycle_tracking() -> None:
    assert expected_dip(uuid4(), date(2026, 11, 25)) is None
