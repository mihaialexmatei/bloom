import re
from collections.abc import Iterator
from dataclasses import dataclass
from html.parser import HTMLParser
from io import BytesIO
from typing import Any

import trafilatura
from pypdf import PdfReader

from bloom.errors import IngestError

MAX_PDF_PAGES = 300
HEADING_TAGS = {"h1", "h2", "h3", "h4", "h5", "h6"}
MARKDOWN_HEADING = re.compile(r"(#{1,6}) +(.+)")


@dataclass(frozen=True)
class Section:
    heading: str
    locator: str
    text: str


def normalize(text: str) -> str:
    return " ".join(text.split())


class HeadingAnchors(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.headings: list[tuple[str, str | None]] = []
        self.section_id: str | None = None
        self.heading_id: str | None = None
        self.heading_text: list[str] | None = None

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        element_id = dict(attrs).get("id")
        if tag in HEADING_TAGS:
            # PMC puts the id on the <section> that directly wraps the heading.
            self.heading_id = element_id or self.section_id
            self.heading_text = []
        self.section_id = element_id if tag == "section" else None

    def handle_data(self, data: str) -> None:
        if self.heading_text is not None:
            self.heading_text.append(data)

    def handle_endtag(self, tag: str) -> None:
        if tag in HEADING_TAGS and self.heading_text is not None:
            self.headings.append((normalize("".join(self.heading_text)), self.heading_id))
            self.heading_text = None


def extract_html(html: str, url: str) -> list[Section]:
    markdown = trafilatura.extract(
        html, output_format="markdown", include_comments=False, include_tables=True
    )
    parser = HeadingAnchors()
    parser.feed(html)
    found = parser.headings
    position = 0
    path: list[tuple[int, str, str | None]] = []
    body: list[str] = []
    sections: list[Section] = []
    for line in (markdown or "").splitlines():
        match = MARKDOWN_HEADING.fullmatch(line)
        if match is None:
            body.append(line)
            continue
        sections.append(html_section(path, body, url))
        level, title = len(match[1]), normalize(match[2])
        anchor = None
        # Headings repeat ("Key points"), so match them in document order.
        for index in range(position, len(found)):
            if found[index][0] == title:
                anchor, position = found[index][1], index + 1
                break
        path = [entry for entry in path if entry[0] < level] + [(level, title, anchor)]
        body = []
    sections.append(html_section(path, body, url))
    return [section for section in sections if section.text]


def html_section(path: list[tuple[int, str, str | None]], body: list[str], url: str) -> Section:
    anchors = [anchor for _, _, anchor in path if anchor]
    locator = f"{url}#{anchors[-1]}" if anchors else url
    heading = " > ".join(title for _, title, _ in path)
    return Section(heading, locator, "\n".join(body).strip())


def extract_pdf(data: bytes) -> list[Section]:
    reader = PdfReader(BytesIO(data))
    if len(reader.pages) > MAX_PDF_PAGES:
        raise IngestError(f"PDF has {len(reader.pages)} pages, the limit is {MAX_PDF_PAGES}")
    starts = sorted(outline(reader, reader.outline), key=lambda start: start[0])
    sections = []
    for index, page in enumerate(reader.pages):
        heading = next((title for first, title in reversed(starts) if first <= index), "")
        sections.append(Section(heading, f"p. {index + 1}", page.extract_text().strip()))
    return [section for section in sections if section.text]


def outline(reader: PdfReader, items: list[Any]) -> Iterator[tuple[int, str]]:
    for item in items:
        if isinstance(item, list):
            yield from outline(reader, item)
            continue
        page = reader.get_destination_page_number(item)
        if page is not None:
            yield page, normalize(item.title)
