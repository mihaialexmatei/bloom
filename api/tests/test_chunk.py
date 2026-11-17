from bloom.chunk import CHUNK_WORDS, OVERLAP_WORDS, chunk_sections
from bloom.extract import Section


def words(count: int) -> str:
    return " ".join(f"w{i}" for i in range(count))


def test_a_long_section_is_split_with_overlap() -> None:
    chunks = chunk_sections([Section("Iron > Women", "https://x.example/iron#women", words(700))])
    assert len(chunks) == 3
    assert all(len(chunk.text.split()) <= CHUNK_WORDS for chunk in chunks)
    for first, second in zip(chunks, chunks[1:], strict=False):
        assert first.text.split()[-OVERLAP_WORDS:] == second.text.split()[:OVERLAP_WORDS]
    assert {word for chunk in chunks for word in chunk.text.split()} == set(words(700).split())
    assert {(chunk.heading, chunk.locator) for chunk in chunks} == {
        ("Iron > Women", "https://x.example/iron#women")
    }


def test_chunking_is_deterministic() -> None:
    sections = [Section("A", "p. 1", words(450)), Section("B", "p. 2", words(800))]
    assert chunk_sections(sections) == chunk_sections(sections)


def test_short_sections_stay_whole_under_their_own_heading() -> None:
    chunks = chunk_sections([Section("A", "p. 1", "one two"), Section("B", "p. 2", "three")])
    assert [(c.heading, c.locator, c.text) for c in chunks] == [
        ("A", "p. 1", "one two"),
        ("B", "p. 2", "three"),
    ]


def test_back_matter_is_not_chunked() -> None:
    sections = [
        Section("Protein", "p. 1", "useful"),
        Section("References", "p. 2", "Smith J. 2017."),
        Section("Contributor Information > Author", "p. 3", "Jane Doe"),
    ]
    assert [chunk.text for chunk in chunk_sections(sections)] == ["useful"]
