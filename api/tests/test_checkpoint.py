from uuid import uuid4

import pytest

from bloom.coach import DraftClaim, check_claims, numbers
from bloom.search import Candidate

PASSAGE = "The PRI for iron is 11 mg/day for men and 16 mg/day for premenopausal women."


def candidate(text: str = PASSAGE) -> Candidate:
    return Candidate(
        chunk_id=uuid4(),
        title="Dietary Reference Values",
        publisher="EFSA",
        url="https://example.test",
        tier=1,
        population=["adult"],
        heading="4.6. Iron",
        locator="p. 32",
        text=text,
        score=1.0,
        found_by=["vector"],
    )


def test_a_claim_with_a_number_that_is_not_in_its_quote_fails() -> None:
    quote = "16 mg/day for premenopausal women"
    claims = [
        DraftClaim(text="Women need 16 mg of iron a day.", chunk_id="c1", quote=quote),
        DraftClaim(text="Women need 7 mg of iron a day.", chunk_id="c1", quote=quote),
    ]
    supported, failures = check_claims(claims, {"c1": candidate()})
    assert [claim.text for claim, _ in supported] == ["Women need 16 mg of iron a day."]
    assert failures == [f"the claim quoting {quote!r}: a number in the claim is not in its quote"]


def test_a_quote_matches_despite_typography_and_a_wrong_document_id() -> None:
    page = candidate()
    stored = (
        "- try to relax \u2013 stress can make headaches worse - one large study \\[89\\] agrees"
    )
    other = Candidate(
        **{**page.__dict__, "chunk_id": uuid4(), "text": stored, "title": "Headaches"}
    )
    claims = [
        DraftClaim(
            text="Relax.", chunk_id="c1", quote="Try to relax - stress can make headaches worse"
        ),
        DraftClaim(text="A study agrees.", chunk_id="c2", quote="one large study [89] agrees"),
        DraftClaim(text="Sleep more.", chunk_id="c2", quote="sleeping more makes headaches better"),
    ]
    supported, failures = check_claims(claims, {"c1": page, "c2": other})
    assert [(claim.text, found.title) for claim, found in supported] == [
        ("Relax.", "Headaches"),
        ("A study agrees.", "Headaches"),
    ]
    assert len(failures) == 1


def test_failures_echo_only_a_short_piece_of_the_model_output() -> None:
    claim = DraftClaim(text="Iron.", chunk_id="c" * 500, quote="q" * 500)
    _, [failure] = check_claims([claim], {"c1": candidate()})
    assert failure == f"the claim quoting {'q' * 60!r} cites {'c' * 40!r}, not a selected document"


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("Aim for 1,000 kcal", {1000}),
        ("Aim for 1000 kcal", {1000}),
        ("Eat 2.0 g per kg", {2}),
        ("Eat 2 g per kg", {2}),
        ("Eat 1.4–2.0 g per kg", {1.4, 2}),
        ("About 20% of women", {20}),
        ("Eet 1,4 g per kg", {1.4}),
    ],
)
def test_numbers_are_compared_by_value(text: str, expected: set[float]) -> None:
    assert numbers(text) == expected


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("Drink two litres", {2}),
        ("Twenty-five minutes", {25}),
        ("twenty five minutes", {25}),
        ("Twenty-one days", {21}),
        ("Drink zero or ninety", {0, 90}),
        ("Drink een glas, twee liter, of één kop", {2}),
        ("Vijfentwintig minuten of tweeëntwintig", {25, 22}),
        ("Een halve liter, dertig gram, honderd keer", {30}),
        ("Beweeg ten minste 150 minuten", {150}),
        ("One of the best ways", set()),
        ("Neem het in acht", set()),
        ("An elf, half an hour, one hundred grams", set()),
    ],
)
def test_number_words_are_read_as_numbers(text: str, expected: set[float]) -> None:
    assert numbers(text) == expected


@pytest.mark.parametrize(
    ("stored", "text", "quote", "passes"),
    [
        ("Adults should drink 2 litres a day.", "Drink 2 litres.", "drink 2 litres a day", True),
        ("Adults should drink 2 litres a day.", "Drink two litres.", "drink 2 litres a day", True),
        (
            "Adults should drink two litres a day.",
            "Drink 2 litres.",
            "drink two litres a day",
            True,
        ),
        (
            "Adults should drink 2 litres a day.",
            "Drink three litres.",
            "drink 2 litres a day",
            False,
        ),
        (
            "Adults should drink two litres a day.",
            "Drink 3 litres.",
            "drink two litres a day",
            False,
        ),
        (
            "Rest for half an hour after eating.",
            "Rest 30 minutes.",
            "half an hour after eating",
            False,
        ),
        (
            "Beweeg minstens 150 minuten per week.",
            "Beweeg ten minste 150 minuten per week.",
            "minstens 150 minuten per week",
            True,
        ),
        (
            "Red meat is a rich source of iron.",
            "One of the best sources of iron is red meat.",
            "red meat is a rich source of iron",
            True,
        ),
        (
            "Let op je ijzerinname bij een vegetarisch dieet.",
            "Neem je ijzerinname in acht.",
            "let op je ijzerinname bij een vegetarisch dieet",
            True,
        ),
        (
            "Eat 100 g of vegetables a day.",
            "Eat one hundred grams of vegetables.",
            "eat 100 g of vegetables a day",
            True,
        ),
        (
            "Walk for 30 minutes a day.",
            "Walk for half an hour.",
            "walk for 30 minutes a day",
            True,
        ),
    ],
)
def test_a_number_written_as_a_word_is_checked_against_its_quote(
    stored: str, text: str, quote: str, passes: bool
) -> None:
    claim = DraftClaim(text=text, chunk_id="c1", quote=quote)
    assert (check_claims([claim], {"c1": candidate(stored)})[1] == []) is passes
