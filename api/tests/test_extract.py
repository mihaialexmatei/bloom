from pathlib import Path

import pytest

from bloom import extract
from bloom.errors import IngestError
from bloom.extract import extract_html, extract_pdf

FIXTURES = Path(__file__).parent / "fixtures"
URL = "https://example.org/iron"


def test_html_keeps_heading_paths_and_anchors() -> None:
    sections = extract_html((FIXTURES / "iron.html").read_text(), URL)
    assert [(section.heading, section.locator) for section in sections] == [
        ("Iron", URL),
        ("Iron > Key points", f"{URL}#sec1"),
        ("Iron > Iron for women", f"{URL}#women"),
        ("Iron > Iron for women > Key points", f"{URL}#sec2"),
    ]
    assert sections[2].text.startswith("Women who menstruate lose iron")


def test_html_drops_navigation_and_footer() -> None:
    text = " ".join(s.text for s in extract_html((FIXTURES / "iron.html").read_text(), URL))
    assert "About" not in text
    assert "Copyright" not in text


def test_pdf_keeps_page_numbers_and_outline_headings() -> None:
    # Pages 11 and 12 of the WHO 2020 physical activity guidelines, with one outline entry.
    data = (FIXTURES / "who-physical-activity-2020-pages-11-12.pdf").read_bytes()
    sections = extract_pdf(data)
    assert [(section.heading, section.locator) for section in sections] == [
        ("", "p. 1"),
        ("Adults (aged 18–64 years)", "p. 2"),
    ]
    assert "CHILDREN AND ADOLESCENTS" in sections[0].text
    assert "All adults should undertake regular physical activity" in " ".join(
        sections[1].text.split()
    )


def test_pdf_over_the_page_limit_is_refused(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(extract, "MAX_PDF_PAGES", 1)
    data = (FIXTURES / "who-physical-activity-2020-pages-11-12.pdf").read_bytes()
    with pytest.raises(IngestError, match="limit"):
        extract_pdf(data)
