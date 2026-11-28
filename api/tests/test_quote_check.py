from uuid import uuid4

from bloom.coach import DraftClaim, check_claims
from bloom.search import Candidate

SOURCE = (
    "Macnaughton and colleagues [85] reported that 40 g of protein raised synthesis more "
    "than 20 g [12, 14-16]. Protein intake of 1.4 g/kg per day is enough for most people."
)


def selected(text: str = SOURCE) -> dict[str, Candidate]:
    candidate = Candidate(
        chunk_id=uuid4(),
        title="Protein and exercise",
        publisher="ISSN",
        url="https://example.org/protein",
        tier=3,
        population=["adults"],
        heading="Protein",
        locator="p1",
        text=text,
        score=1.0,
        found_by=["meaning"],
    )
    return {"c1": candidate}


def failures(text: str, quote: str) -> list[str]:
    return check_claims([DraftClaim(text=text, chunk_id="c1", quote=quote)], selected())[1]


def test_a_quote_that_leaves_out_a_reference_mark_passes() -> None:
    quote = (
        "Macnaughton and colleagues reported that 40 g of protein raised synthesis more than 20 g"
    )
    assert failures("About 40 g of protein raises synthesis more than 20 g.", quote) == []


def test_a_quote_that_keeps_the_reference_marks_passes() -> None:
    quote = "Macnaughton and colleagues [85] reported that 40 g of protein raised synthesis"
    assert failures("About 40 g of protein raises synthesis.", quote) == []


def test_a_number_from_a_reference_mark_does_not_support_a_claim() -> None:
    quote = "Macnaughton and colleagues [85] reported that 40 g of protein raised synthesis"
    found = failures("Eat 85 g of protein.", quote)
    assert len(found) == 1
    assert found[0].endswith("a number in the claim is not in its quote")


def test_a_changed_word_still_fails() -> None:
    quote = "Macnaughton and colleagues reported that 40 g of protein lowered synthesis more"
    found = failures("About 40 g of protein lowers synthesis.", quote)
    assert len(found) == 1
    assert found[0].endswith("the quote is not in any selected document")


def test_a_changed_number_still_fails() -> None:
    quote = "Protein intake of 1.6 g/kg per day is enough for most people"
    assert len(failures("About 1.6 g/kg per day is enough.", quote)) == 1


def test_a_quote_joined_with_dots_still_fails() -> None:
    quote = "Macnaughton and colleagues [85] reported ... is enough for most people"
    assert len(failures("Most people get enough.", quote)) == 1


def test_a_number_written_like_a_reference_mark_in_the_claim_is_still_checked() -> None:
    quote = "Protein intake of 1.4 g/kg per day is enough for most people"
    found = failures("Eat [40] g of protein a day.", quote)
    assert len(found) == 1
    assert found[0].endswith("a number in the claim is not in its quote")


def test_a_quote_may_leave_out_a_range_of_reference_marks() -> None:
    quote = "40 g of protein raised synthesis more than 20 g. Protein intake of 1.4 g/kg per day"
    assert failures("About 1.4 g/kg per day is enough.", quote) == []


def passes(stored: str, quote: str) -> bool:
    claim = DraftClaim(text="A claim without a number.", chunk_id="c1", quote=quote)
    return check_claims([claim], selected(stored))[1] == []


def test_a_superscript_is_not_read_as_part_of_the_number() -> None:
    assert not passes(
        "The sample held 10<sup>3</sup> cells per millilitre.", "The sample held 103 cells"
    )


def test_a_bracket_next_to_a_digit_is_not_a_reference_mark() -> None:
    assert not passes(
        "The level reached 10 [5]0 units in the study.", "The level reached 100 units"
    )
    assert not passes(
        "The level reached 10[5] units in the study.", "The level reached 10 units in"
    )


def test_a_quote_matches_text_stored_with_subscript_tags() -> None:
    stored = "Eat carbohydrate before higher-intensity (≥ 70% VO<sub>2</sub>max) exercise."
    claim = DraftClaim(
        text="Eat carbohydrate before hard exercise.",
        chunk_id="c1",
        quote="Eat carbohydrate before higher-intensity (≥ 70% VO2max) exercise",
    )
    assert check_claims([claim], selected(stored))[1] == []
