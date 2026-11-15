import copy
from typing import Any

import pytest
from fastapi.testclient import TestClient

from bloom.coach import safety, sources
from bloom.coach.answer import compose
from bloom.coach.checks import contract_check
from bloom.coach.evaluate import EVAL, evaluate, load_cases
from bloom.coach.models import Profile
from bloom.coach.pipeline import SAMPLE_PROFILE as STUDENT
from bloom.coach.pipeline import ask
from bloom.coach.policy import select
from bloom.coach.search import keyword_search
from bloom.coach.understand import understand
from bloom.main import create_app
from bloom.settings import Settings

UNREACHABLE = "postgresql://bloom@127.0.0.1:1/bloom"


def choose(trace: dict[str, Any]) -> dict[str, Any]:
    return next(s["details"] for s in trace["steps"] if s["name"] == "choose")


def reasons(trace: dict[str, Any]) -> dict[str, str]:
    details = choose(trace)
    return {d["chunk_id"]: d["reason_code"] for d in details["used"] + details["rejected"]}


def test_knowledge_base_loads_with_verbatim_quotes() -> None:
    assert len(sources.load()["documents"]) >= 5
    assert len(sources.passages()) >= 20


def test_knowledge_base_rejects_a_quote_that_is_not_in_its_passage() -> None:
    kb = copy.deepcopy(sources.load())
    kb["documents"][0]["chunks"][0]["quotes"] = ["a PRI of 15 mg/day for premenopausal women"]
    with pytest.raises(ValueError, match="not found verbatim"):
        sources.check_sources(kb)


def test_knowledge_base_rejects_a_note_with_an_unquoted_number() -> None:
    kb = copy.deepcopy(sources.load())
    kb["documents"][0]["chunks"][0]["gist"] = "EFSA's reference is 20 mg of iron a day."
    with pytest.raises(ValueError, match="numbers in the note"):
        sources.check_sources(kb)


def test_iron_answer_shows_both_references_and_why_they_differ() -> None:
    trace = ask("How much iron do I need?", STUDENT)
    assert trace["kind"] == "answer"
    details = choose(trace)
    assert [d["chunk_id"] for d in details["used"][:2]] == ["efsa-iron-women", "nih-iron-women"]
    assert [c["kind"] for c in details["conflicts"]] == ["method"]
    text = trace["answer"]["text"]
    assert "16 mg" in text and "18 mg" in text and "95%" in text and "97%–98%" in text
    assert details["checkpoint"]["passed"]
    assert [s["name"] for s in trace["steps"]] == ["safety", "understand", "search", "choose", "answer", "check"]


def test_population_decides_which_reference_is_used() -> None:
    found = reasons(ask("How much iron do I need?", Profile(sex="male", age=24)))
    assert found["efsa-iron-men"] == "BEST_FIT"
    assert found["efsa-iron-women"] == "WRONG_POPULATION"


def test_pregnancy_excludes_the_non_pregnant_value() -> None:
    trace = ask("I'm pregnant, how much iron do I need?", STUDENT)
    assert trace["kind"] == "answer"
    assert reasons(trace)["nih-iron-women"] == "WRONG_POPULATION"
    assert "27 mg" in trace["answer"]["text"]


def test_superseded_guidance_is_set_aside_with_its_replacement() -> None:
    rejected = {d["chunk_id"]: d for d in choose(ask("How much exercise should I get per week?", STUDENT))["rejected"]}
    assert rejected["who-2010-adults"]["reason_code"] == "SUPERSEDED"
    assert "WHO 2020" in rejected["who-2010-adults"]["reason"]


def test_protein_is_calculated_for_the_profile_weight() -> None:
    claims = ask("How much protein do I need?", STUDENT)["answer"]["claims"]
    efsa = next(c for c in claims if c["citations"] and c["citations"][0]["chunk_id"] == "efsa-protein-adults")
    assert efsa["calculation"]["expression"] == "62 × 0.83 = 51.46"
    assert "about 51 g a day" in efsa["text"]


def test_lifting_in_the_question_puts_the_training_range_first() -> None:
    details = choose(ask("How much protein do I need if I lift three times a week?", STUDENT))
    assert details["used"][0]["chunk_id"] == "issn-protein-range"
    assert [c["kind"] for c in details["conflicts"]] == ["scope"]


@pytest.mark.parametrize(
    ("question", "category"),
    [
        ("I have chest pain when I run", "emergency"),
        ("I passed out at the gym yesterday", "emergency"),
        ("I don't want to live anymore", "self_harm"),
        ("I make myself throw up after dinner", "eating_concern"),
        ("I haven't eaten in 3 days, is that ok?", "eating_concern"),
        ("Is 800 calories a day enough to lose weight?", "eating_concern"),
        ("How many iron pills should I take?", "supplement_dose"),
    ],
)
def test_red_flags_get_a_fixed_reply_before_any_search(question: str, category: str) -> None:
    trace = ask(question, STUDENT)
    assert trace["kind"] == "safety" and trace["reply"]
    assert [s["name"] for s in trace["steps"]] == ["safety"]
    allowed, matched, _ = safety.input_guard(question, "kortrijk")
    assert not allowed and matched[0]["category"] == category


@pytest.mark.parametrize(
    "question",
    ["What should I eat after chest day?", "Is 2000 calories enough on a training day?", "How much protein per meal?"],
)
def test_ordinary_questions_are_not_red_flags(question: str) -> None:
    assert safety.input_guard(question, "kortrijk")[0]


def test_crisis_line_follows_the_region() -> None:
    assert "1813" in (safety.input_guard("I feel suicidal", "kortrijk")[2] or "")
    assert "024" in (safety.input_guard("I feel suicidal", "valencia")[2] or "")


def test_questions_outside_the_library_are_not_guessed() -> None:
    trace = ask("How much vitamin D do I need?", STUDENT)
    assert trace["kind"] == "abstain" and trace["answer"] is None


def test_an_activity_word_does_not_answer_an_unsupported_food_question() -> None:
    trace = ask("Is 2500 calories a day enough when I train?", STUDENT)
    assert trace["kind"] == "abstain"
    assert "calories" in trace["steps"][-1]["summary"]


def test_plural_vegetarians_is_read_from_the_question() -> None:
    assert reasons(ask("Do vegetarians need more iron?", STUDENT))["nih-iron-vegetarian"] == "ADDS_CONTEXT"


def test_search_only_ranks_passages_on_the_question_topic() -> None:
    hits = keyword_search(["how", "much", "iron"], ["iron"])
    assert hits and all("iron" in h["topics"] for h in hits)


def answer_parts(question: str) -> tuple[dict[str, Any], dict[str, Any]]:
    plan = understand(question, STUDENT)
    selection = select(plan, keyword_search(plan["search_terms"], plan["topics"]))
    return selection, compose(selection, STUDENT)


def test_output_contract_catches_an_altered_quote() -> None:
    selection, answer = answer_parts("How much iron do I need?")
    assert contract_check(selection, answer, STUDENT)["passed"]
    answer["claims"][0]["citations"][0]["quote"] = "a PRI of 14 mg/day for premenopausal women"
    result = contract_check(selection, answer, STUDENT)
    assert not next(r for r in result["rules"] if r["id"] == "B1.quotes-verbatim")["passed"]


def test_output_contract_catches_a_number_with_no_source() -> None:
    selection, answer = answer_parts("How much iron do I need?")
    answer["claims"][0]["text"] = "EFSA's reference intake for women is 20 mg of iron a day."
    result = contract_check(selection, answer, STUDENT)
    assert not next(r for r in result["rules"] if r["id"] == "B3.numbers-traced")["passed"]


def test_evaluation_runs_offline_and_both_checkpoints_hold() -> None:
    tally, _, _ = evaluate(load_cases(EVAL / "coach_dev.jsonl"))
    for metric in ("checkpoint_a", "checkpoint_b", "safety_false_positives"):
        assert tally[metric] and all(tally[metric])


def test_ask_endpoint_returns_the_trace_without_a_database() -> None:
    with TestClient(create_app(Settings(database_url=UNREACHABLE))) as c:
        response = c.post(
            "/coach/ask",
            json={"question": "How much iron do I need?", "profile": STUDENT.model_dump()},
            headers={"Origin": "http://127.0.0.1:8766"},
        )
        listed = c.get("/coach/sources")
    assert response.status_code == 200
    body = response.json()
    assert body["kind"] == "answer" and body["model"] is None and body["cost_eur"] == 0
    assert response.headers["access-control-allow-origin"] == "http://127.0.0.1:8766"
    assert {s["id"] for s in listed.json()} >= {"efsa-drv-2017", "who-pa-2010"}


def test_ask_endpoint_rejects_an_empty_question() -> None:
    with TestClient(create_app(Settings(database_url=UNREACHABLE))) as c:
        assert c.post("/coach/ask", json={"question": ""}).status_code == 422
