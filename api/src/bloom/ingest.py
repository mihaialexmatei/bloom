import argparse
import hashlib
import json
import sys
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime
from pathlib import Path
from typing import Literal

import httpx
import psycopg
import yaml
from pydantic import BaseModel, ConfigDict, Field

from bloom import aio
from bloom.chunk import Chunk, chunk_sections
from bloom.db import connect_kwargs
from bloom.errors import IngestError
from bloom.extract import extract_html, extract_pdf
from bloom.llm import embed, make_client
from bloom.settings import Settings

SOURCES = Path(__file__).parent / "sources.yaml"
BUNDLED = Path(__file__).parent / "data" / "sources"
MAX_BYTES = 20 * 1024 * 1024
USER_AGENT = "BloomIngest/0.1"
# A bot check or error page ("Checking your browser ...") is a sentence or two; the shortest
# real source is over 1,000 characters. Below this the page is refused and the stored one kept.
MIN_TEXT_CHARS = 300

Population = Literal[
    "adults", "older-adults", "children", "women", "men", "pregnancy", "athletes", "vegetarians"
]
Embed = Callable[[list[str]], Awaitable[list[list[float]]]]


class Source(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    id: str = Field(pattern=r"^[a-z0-9-]+$")
    title: str = Field(min_length=1)
    publisher: str = Field(min_length=1)
    url: str = Field(pattern=r"^https://")
    kind: Literal["html", "pdf"]
    # A copy kept in data/sources, for a site the app's host cannot reach.
    file: str | None = Field(default=None, pattern=r"^[a-z0-9-]+\.(html|pdf)$")
    tier: int = Field(ge=1, le=4)
    population: list[Population] = Field(min_length=1)


class SourceList(BaseModel):
    model_config = ConfigDict(extra="forbid")

    sources: list[Source]


def load_sources(path: Path) -> list[Source]:
    sources = SourceList.model_validate(yaml.safe_load(path.read_text())).sources
    ids = [source.id for source in sources]
    if len(ids) != len(set(ids)):
        raise IngestError(f"{path.name} lists a source id twice")
    return sources


async def fetch(http: httpx.AsyncClient, source: Source) -> bytes:
    body = bytearray()
    async with http.stream("GET", source.url) as response:
        response.raise_for_status()
        async for part in response.aiter_bytes():
            body += part
            if len(body) > MAX_BYTES:
                raise IngestError(f"larger than {MAX_BYTES} bytes")
    content_type = response.headers.get("content-type", "")
    is_pdf = body.startswith(b"%PDF-")
    if (source.kind == "pdf") != is_pdf or (source.kind == "html" and "html" not in content_type):
        raise IngestError(f"expected {source.kind}, got {content_type or 'no content type'}")
    return bytes(body)


def content_hash(title: str, chunks: list[Chunk]) -> str:
    # The hash covers what gets embedded, not the raw bytes: pages that only change
    # a nonce or a timestamp are not embedded again.
    rows = [[title, chunk.heading, chunk.locator, chunk.text] for chunk in chunks]
    return hashlib.sha256(json.dumps(rows).encode()).hexdigest()


async def ingest_source(
    conn: psycopg.AsyncConnection,
    http: httpx.AsyncClient,
    embed: Embed,
    embedding_model: str,
    source: Source,
    snapshot_dir: Path,
) -> tuple[str, int]:
    data = (BUNDLED / source.file).read_bytes() if source.file else await fetch(http, source)
    if source.kind == "pdf":
        sections = extract_pdf(data)
    else:
        sections = extract_html(data.decode("utf-8", errors="replace"), source.url)
    chunks = chunk_sections(sections)
    if not chunks:
        raise IngestError("no text extracted")
    characters = sum(len(chunk.text) for chunk in chunks)
    if characters < MIN_TEXT_CHARS:
        raise IngestError(f"too little text ({characters} characters), probably a bot check")
    digest = content_hash(source.title, chunks)
    snapshot_sha256 = hashlib.sha256(data).hexdigest()
    snapshot = snapshot_dir / source.id / f"{snapshot_sha256}.{source.kind}"
    snapshot.parent.mkdir(parents=True, exist_ok=True)
    snapshot.write_bytes(data)
    metadata = (source.title, source.publisher, source.url, source.tier, source.population)

    cursor = await conn.execute(
        "select d.content_hash, c.embedding_model from document d"
        " join chunk c on c.document_id = d.id where d.source_id = %s limit 1",
        (source.id,),
    )
    current = await cursor.fetchone()
    if current == (digest, embedding_model):
        await conn.execute(
            "update document set title = %s, publisher = %s, url = %s, tier = %s,"
            " population = %s where source_id = %s",
            (*metadata, source.id),
        )
        return "skipped", len(chunks)

    vectors = await embed([f"{source.title}\n{chunk.heading}\n\n{chunk.text}" for chunk in chunks])
    async with conn.transaction():
        cursor = await conn.execute(
            "insert into document (title, publisher, url, tier, population,"
            " source_id, content_hash, snapshot_sha256, fetched_at)"
            " values (%s, %s, %s, %s, %s, %s, %s, %s, %s)"
            " on conflict (source_id) do update set title = excluded.title,"
            " publisher = excluded.publisher, url = excluded.url, tier = excluded.tier,"
            " population = excluded.population, content_hash = excluded.content_hash,"
            " snapshot_sha256 = excluded.snapshot_sha256, fetched_at = excluded.fetched_at"
            " returning id",
            (*metadata, source.id, digest, snapshot_sha256, datetime.now(UTC)),
        )
        row = await cursor.fetchone()
        if row is None:
            raise IngestError("document upsert returned no row")
        await conn.execute("delete from chunk where document_id = %s", (row[0],))
        async with conn.cursor() as insert:
            await insert.executemany(
                "insert into chunk (document_id, seq, heading, locator, text, embedding,"
                " embedding_model) values (%s, %s, %s, %s, %s, %s::vector, %s)",
                [
                    (
                        row[0],
                        seq,
                        chunk.heading,
                        chunk.locator,
                        chunk.text,
                        str(vector),
                        embedding_model,
                    )
                    for seq, (chunk, vector) in enumerate(zip(chunks, vectors, strict=True))
                ],
            )
    return ("added" if current is None else "updated"), len(chunks)


async def remove_unlisted(conn: psycopg.AsyncConnection, sources: list[Source]) -> list[str]:
    cursor = await conn.execute(
        "delete from document where source_id <> all(%s) returning source_id",
        ([source.id for source in sources],),
    )
    return [source_id for (source_id,) in await cursor.fetchall()]


async def run(settings: Settings, only: str | None) -> int:
    sources = load_sources(SOURCES)
    selected = [source for source in sources if only in (None, source.id)]
    if not selected:
        print(f"no source with id {only}")
        return 1
    failed = 0
    headers = {"User-Agent": USER_AGENT}
    async with (
        make_client(settings) as client,
        httpx.AsyncClient(timeout=30, follow_redirects=True, headers=headers) as http,
        await psycopg.AsyncConnection.connect(
            settings.database_url,
            autocommit=True,
            connect_timeout=10,
            **connect_kwargs(settings),
        ) as conn,
    ):

        async def embed_texts(texts: list[str]) -> list[list[float]]:
            vectors, _ = await embed(client, settings.embedding_model, texts)
            return vectors

        for source in selected:
            try:
                status, count = await ingest_source(
                    conn, http, embed_texts, settings.embedding_model, source, settings.snapshot_dir
                )
            # One broken source must not stop the others; the exit code still reports it.
            except Exception as error:
                failed += 1
                print(f"{source.id}: failed ({type(error).__name__}: {error})")
                continue
            print(f"{source.id}: {count} chunks, {status}")
        if only is None:
            for source_id in await remove_unlisted(conn, sources):
                print(f"{source_id}: removed (no longer in {SOURCES.name})")
    return 1 if failed else 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser(prog="python -m bloom.ingest")
    parser.add_argument("--only", metavar="ID", help="ingest one source from sources.yaml")
    args = parser.parse_args()
    sys.exit(aio.run(run(Settings(), args.only)))
