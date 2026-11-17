from dataclasses import dataclass

from bloom.extract import Section

CHUNK_WORDS = 300
OVERLAP_WORDS = 45
BACK_MATTER = {"references", "contributor information", "associated data", "footnotes"}


@dataclass(frozen=True)
class Chunk:
    heading: str
    locator: str
    text: str


def chunk_sections(sections: list[Section]) -> list[Chunk]:
    chunks = []
    for section in sections:
        if section.heading.split(" > ")[0].lower() in BACK_MATTER:
            continue
        words = section.text.split()
        start = 0
        while start < len(words):
            piece = " ".join(words[start : start + CHUNK_WORDS])
            chunks.append(Chunk(section.heading, section.locator, piece))
            if start + CHUNK_WORDS >= len(words):
                break
            start += CHUNK_WORDS - OVERLAP_WORDS
    return chunks
