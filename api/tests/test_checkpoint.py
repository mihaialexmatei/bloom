from uuid import uuid4

import pytest

from bloom.coach import DraftClaim, check_claims, numbers
from bloom.search import Candidate

PASSAGE = "The PRI for iron is 11 mg/day for men and 16 mg/day for premenopausal women."


def candidate() -> Candidate:
    return Candidate(
        chunk_id=uuid4(),
        title="Dietary Reference Values",
        publisher="EFSA",
        url="https://example.test",
        tier=1,
        population=["adult"],
        heading="4.6. Iron",
        locator="p. 32",
        text=PASSAGE,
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
