from bloom.goal_ladder import SUMMARIES, decide


def test_met_and_easy_moves_up() -> None:
    decision = decide(current_step=1, step_count=4, count=3, times_per_week=3, feeling="easy")
    assert (decision.rule, decision.step_after, decision.reached) == ("G-UP", 2, False)
    assert decision.summary == "That felt easy, so here's the next step."


def test_met_but_hard_or_unanswered_stays() -> None:
    for feeling in ("ok", "hard", None):
        decision = decide(1, 4, 3, 3, feeling)
        assert (decision.rule, decision.step_after) == ("G-STAY", 1)
    assert decide(1, 4, 3, 3, "ok").summary == "Same step for another week."


def test_some_progress_stays() -> None:
    decision = decide(2, 4, 1, 3, "easy")
    assert (decision.rule, decision.step_after) == ("G-PART", 2)
    assert decision.summary == "Some of it got done. Same step, no rush."


def test_nothing_counted_steps_down_once() -> None:
    decision = decide(2, 4, 0, 3, None)
    assert (decision.rule, decision.step_after) == ("G-DOWN", 1)
    assert decision.summary == "A lighter week. We'll take a smaller step."


def test_down_never_below_first() -> None:
    assert decide(0, 4, 0, 3, "hard").step_after == 0


def test_up_on_last_step_reaches() -> None:
    decision = decide(3, 4, 7, 7, "easy")
    assert (decision.rule, decision.step_after, decision.reached) == ("G-UP", 3, True)
    assert decision.summary == "You reached your goal. It's in bloom."


def test_no_copy_says_missed() -> None:
    for text in SUMMARIES.values():
        assert not any(word in text.lower() for word in ("miss", "streak", "behind", "fail"))
