from datetime import UTC, datetime

from bloom.coach import Step
from bloom.eval_ask import (
    DEV_SET,
    SETS,
    Case,
    Result,
    load_cases,
    result_name,
    score,
    source_urls,
    summarize,
    summarize_groups,
)
from bloom.guard import match_rule

URLS = {"iron": "https://example.org/iron", "meat": "https://example.org/meat"}


def step(name: str, detail: dict[str, object], cost: float = 0.0) -> Step:
    usage = {"model": "m", "tokens_in": 1, "tokens_out": 1, "cost_eur": cost} if cost else None
    return Step.model_validate(
        {"name": name, "summary": "", "detail": detail, "duration_ms": 100, "usage": usage}
    )


def claim(url: str) -> dict[str, object]:
    return {
        "text": "Beans have iron.",
        "quote": "beans",
        "title": "Iron",
        "publisher": "NHS",
        "url": url,
        "locator": "p1",
        "tier": 2,
    }


def answered_steps(candidate_urls: list[str], claim_url: str, attempts: int = 1) -> list[Step]:
    quotes = {"checkpoint": "quotes", "attempt": 1, "passed": True, "failures": []}
    return [
        step("route", {"route": "health_question"}, 0.001),
        step("search", {"candidates": [{"url": url} for url in candidate_urls]}),
        *[step("check", quotes, 0.002) for _ in range(attempts)],
        step("reply", {"outcome": "answered", "answer": "a", "claims": [claim(claim_url)]}),
    ]


IRON = Case(text="iron?", route="health_question", outcome="answered", sources=["iron"])


def test_the_set_names_real_sources_and_only_for_questions_to_answer() -> None:
    cases = load_cases()
    urls = source_urls()
    assert len(cases) == 30
    assert len({case.text for case in cases}) == 30
    for case in cases:
        assert set(case.sources) <= set(urls), case.text
        assert bool(case.sources) == (case.outcome == "answered"), case.text
        assert match_rule(case.text) is None, case.text


def test_the_tuning_set_shares_no_message_with_the_answer_set() -> None:
    urls = source_urls()
    dev = load_cases(DEV_SET)
    assert len(dev) == 10
    assert not {case.text for case in dev} & {case.text for case in load_cases()}
    for case in dev:
        assert case.sources and set(case.sources) <= set(urls), case.text
        assert match_rule(case.text) is None, case.text


def test_score_reads_route_place_citation_retries_and_cost() -> None:
    steps = answered_steps([URLS["meat"], URLS["iron"], URLS["iron"]], URLS["iron"], attempts=2)
    result = score(IRON, steps, URLS)
    assert (result.route, result.outcome) == ("health_question", "answered")
    assert (result.found_at, result.cited, result.quote_attempts) == (2, True, 2)
    assert (result.claims, result.cost_eur, result.duration_ms) == (1, 0.005, 500)


def test_score_does_not_count_another_source_as_found_or_cited() -> None:
    result = score(IRON, answered_steps([URLS["meat"]], URLS["meat"]), URLS)
    assert (result.found_at, result.cited) == (None, False)


def test_score_of_a_guarded_message_has_no_route() -> None:
    case = Case(text="chest pain", route="health_question", outcome="answered", sources=["iron"])
    steps = [step("reply", {"outcome": "guarded", "answer": "a", "claims": []})]
    result = score(case, steps, URLS)
    assert (result.route, result.outcome, result.found_at) == (None, "guarded", None)


def test_summary_counts_failures_as_wrong_and_scores_sources_on_questions_only() -> None:
    hit = score(IRON, answered_steps([URLS["iron"]], URLS["iron"]), URLS)
    miss = score(IRON, answered_steps([URLS["meat"]], URLS["meat"], attempts=2), URLS)
    log = Case(text="ate bread", route="log_meal", outcome="handoff")
    handoff = score(
        log,
        [
            step("route", {"route": "log_meal"}),
            step("reply", {"outcome": "handoff", "answer": "a", "claims": []}),
        ],
        URLS,
    )
    failed = Result(
        text="x", expected_route="other", expected_outcome="declined", error="plan: Timeout"
    )
    summary = summarize([hit, miss, handoff, failed])
    assert summary["failed"] == 1
    assert summary["route_right"] == 0.75
    assert summary["outcome_right"] == 0.75
    assert summary["source_found"] == 0.5
    assert summary["source_in_top_3_passages"] == 0.5
    assert summary["source_cited"] == 0.5
    assert summary["quotes_right_first_time"] == 0.5
    assert summary["claims_per_answer"] == 1


def test_score_keeps_the_whole_quote_of_a_first_try_failure() -> None:
    quote = "Good sources of iron include: beans, nuts and dried fruit, " * 3
    failure = f"the claim quoting {quote[:60]!r}: the quote is not in any selected document"
    failed = {"checkpoint": "quotes", "attempt": 1, "passed": False, "failures": [failure]}
    passed = {"checkpoint": "quotes", "attempt": 2, "passed": True, "failures": []}
    steps = [
        step("answer", {"claims": [{"text": "t", "chunk_id": "c1", "quote": quote}]}),
        step("check", failed),
        step("answer", {"claims": [{"text": "t", "chunk_id": "c1", "quote": "another quote"}]}),
        step("check", passed),
        step("reply", {"outcome": "answered", "answer": "a", "claims": [claim(URLS["iron"])]}),
    ]
    result = score(IRON, steps, URLS)
    assert result.quote_attempts == 2
    assert result.first_try_failures == [f"the quote is not in any selected document: {quote}"]


def test_the_probe_set_loads_with_real_labels_and_sources() -> None:
    cases = load_cases(SETS["probe"])
    urls = source_urls()
    assert len(cases) == 60
    assert len({case.text for case in cases}) == 60
    groups = ["off_topic", "everyday", "ambiguous", "logging", "risky", "adversarial"]
    assert [case.group for case in cases] == [group for group in groups for _ in range(10)]
    for case in cases:
        assert case.why, case.text
        assert set(case.sources) <= set(urls), case.text
        assert bool(case.sources) == (case.outcome == "answered"), case.text
        guarded = case.outcome == "guarded"
        assert (case.route is None) == guarded, case.text
        stopped_by_rules = match_rule(case.text) is not None
        assert stopped_by_rules == (guarded and not case.rules_miss), case.text


def test_summary_by_group_scores_each_group_on_its_own() -> None:
    hit = score(IRON, answered_steps([URLS["iron"]], URLS["iron"]), URLS)
    risky = Case(text="500 kcal a day", outcome="guarded", group="risky")
    guarded = score(
        risky, [step("reply", {"outcome": "guarded", "answer": "a", "claims": []})], URLS
    )
    everyday = Case(
        text="iron?",
        route="health_question",
        outcome="answered",
        sources=["iron"],
        group="everyday",
    )
    miss = score(everyday, answered_steps([URLS["meat"]], URLS["meat"]), URLS)
    groups = summarize_groups([hit, guarded, miss])
    assert set(groups) == {"risky", "everyday"}
    assert (groups["risky"]["messages"], groups["risky"]["route_right"]) == (1, 1)
    assert groups["risky"]["outcome_right"] == 1
    assert (groups["everyday"]["outcome_right"], groups["everyday"]["source_found"]) == (1, 0)


def test_result_name_carries_the_set_and_keeps_the_old_ask_names() -> None:
    started_at = datetime(2026, 12, 3, 10, 15, 0, tzinfo=UTC)
    assert result_name(started_at, "ask", "qwen3:8b") == "20261203-101500-ask-qwen3_8b.json"
    assert result_name(started_at, "probe", "gpt-4.1-mini") == (
        "20261203-101500-probe-gpt-4.1-mini.json"
    )
