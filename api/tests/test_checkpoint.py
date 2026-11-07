from uuid import uuid4

from bloom.coach import DraftClaim, check_claims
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
    assert failures == ["claim 2: a number in the claim is not in its quote"]
