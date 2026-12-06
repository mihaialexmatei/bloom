from pathlib import Path
from typing import Any

import pytest
from pydantic import ValidationError

from bloom.errors import IngestError
from bloom.ingest import BUNDLED, SOURCES, Source, load_sources

VALID: dict[str, Any] = {
    "id": "who-example",
    "title": "Example",
    "publisher": "World Health Organization (WHO)",
    "url": "https://www.who.int/example",
    "kind": "html",
    "tier": 2,
    "population": ["adults"],
}


def test_the_source_list_in_git_is_valid() -> None:
    sources = load_sources(SOURCES)
    assert len(sources) >= 10
    assert {source.tier for source in sources} == {1, 2, 3}
    urls = [source.url for source in sources]
    assert len(urls) == len(set(urls))


def test_a_general_stomach_ache_has_a_national_self_care_source() -> None:
    sources = {source.id: source for source in load_sources(SOURCES)}
    source = sources["healthdirect-abdominal-pain"]
    assert source.url == "https://www.healthdirect.gov.au/abdominal-pain"
    assert (source.kind, source.tier) == ("html", 2)
    assert sources["healthdirect-iron-deficiency"].tier == 2
    assert sources["healthdirect-menstruation"].tier == 2


def test_every_bundled_file_in_the_source_list_exists_and_is_of_its_kind() -> None:
    bundled = [(source, source.file) for source in load_sources(SOURCES) if source.file]
    assert bundled
    for source, file in bundled:
        data = (BUNDLED / file).read_bytes()
        assert file.endswith(f".{source.kind}")
        assert data.startswith(b"%PDF-") == (source.kind == "pdf")


def test_a_valid_source_is_accepted() -> None:
    assert Source.model_validate(VALID).id == "who-example"


@pytest.mark.parametrize(
    "change",
    [
        {"version": "2020"},
        {"tier": 0},
        {"tier": 5},
        {"kind": "docx"},
        {"population": ["students"]},
        {"population": []},
        {"url": "http://www.who.int/example"},
        {"id": "../outside"},
        {"file": "../outside.pdf"},
        {"file": "notes.txt"},
    ],
)
def test_an_invalid_source_is_rejected(change: dict[str, Any]) -> None:
    with pytest.raises(ValidationError):
        Source.model_validate({**VALID, **change})


def test_a_duplicate_id_is_rejected(tmp_path: Path) -> None:
    path = tmp_path / "sources.yaml"
    entry = (
        "  - {id: a, title: A, publisher: P, url: 'https://a.example', kind: html,"
        " tier: 1, population: [adults]}\n"
    )
    path.write_text("sources:\n" + entry + entry)
    with pytest.raises(IngestError, match="twice"):
        load_sources(path)
