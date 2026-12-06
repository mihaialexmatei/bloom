import asyncio
import hashlib
from collections.abc import Iterator
from pathlib import Path

import httpx
import psycopg
import pytest

from bloom import ingest
from bloom.errors import IngestError
from bloom.ingest import Source, ingest_source, remove_unlisted

FIXTURES = Path(__file__).parent / "fixtures"
PAGE = (FIXTURES / "iron.html").read_bytes()
MODEL = "fake-embedder"
SOURCE = Source(
    id="test-iron",
    title="Iron",
    publisher="Example health service",
    url="https://example.org/iron",
    kind="html",
    tier=2,
    population=["women"],
)


@pytest.fixture(autouse=True)
def clean(database_url: str) -> Iterator[None]:
    with psycopg.connect(database_url, autocommit=True) as conn:
        conn.execute("delete from document")
    yield


def run(
    database_url: str,
    snapshots: Path,
    body: bytes,
    content_type: str = "text/html; charset=utf-8",
    model: str = MODEL,
) -> tuple[str, int, int]:
    embedded: list[str] = []

    async def fake_embed(texts: list[str]) -> list[list[float]]:
        embedded.extend(texts)
        return [[1.0] + [0.0] * 1023 for _ in texts]

    def respond(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, content=body, headers={"content-type": content_type})

    async def go() -> tuple[str, int]:
        async with (
            httpx.AsyncClient(transport=httpx.MockTransport(respond)) as http,
            await psycopg.AsyncConnection.connect(database_url, autocommit=True) as conn,
        ):
            return await ingest_source(conn, http, fake_embed, model, SOURCE, snapshots)

    status, count = asyncio.run(go())
    return status, count, len(embedded)


def chunks(db: psycopg.Connection) -> list[tuple[str, int, str, str, str, str]]:
    return db.execute(
        "select c.id::text, c.seq, c.heading, c.locator, c.text, c.embedding_model"
        " from chunk c join document d on d.id = c.document_id"
        " where d.source_id = 'test-iron' order by c.seq"
    ).fetchall()


def test_first_run_writes_document_chunks_and_snapshot(
    database_url: str, db: psycopg.Connection, tmp_path: Path
) -> None:
    assert run(database_url, tmp_path, PAGE) == ("added", 4, 4)
    rows = chunks(db)
    assert [(seq, heading, locator) for _, seq, heading, locator, _, _ in rows] == [
        (0, "Iron", "https://example.org/iron"),
        (1, "Iron > Key points", "https://example.org/iron#sec1"),
        (2, "Iron > Iron for women", "https://example.org/iron#women"),
        (3, "Iron > Iron for women > Key points", "https://example.org/iron#sec2"),
    ]
    assert {row[5] for row in rows} == {MODEL}
    document = db.execute(
        "select title, tier, population, snapshot_sha256 from document"
        " where source_id = 'test-iron'"
    ).fetchone()
    sha256 = hashlib.sha256(PAGE).hexdigest()
    assert document == ("Iron", 2, ["women"], sha256)
    assert (tmp_path / "test-iron" / f"{sha256}.html").read_bytes() == PAGE


def test_rerun_on_the_same_content_changes_nothing(
    database_url: str, db: psycopg.Connection, tmp_path: Path
) -> None:
    run(database_url, tmp_path, PAGE)
    before = chunks(db)
    assert run(database_url, tmp_path, PAGE) == ("skipped", 4, 0)
    assert chunks(db) == before


def test_a_page_that_only_changes_a_nonce_is_not_embedded_again(
    database_url: str, db: psycopg.Connection, tmp_path: Path
) -> None:
    run(database_url, tmp_path, PAGE)
    assert run(database_url, tmp_path, PAGE.replace(b"NONCE", b"OTHER")) == ("skipped", 4, 0)


def test_changed_content_replaces_the_chunks(
    database_url: str, db: psycopg.Connection, tmp_path: Path
) -> None:
    run(database_url, tmp_path, PAGE)
    old_ids = {row[0] for row in chunks(db)}
    changed = PAGE.replace(b"lose iron every month", b"lose iron with every period")
    assert run(database_url, tmp_path, changed) == ("updated", 4, 4)
    rows = chunks(db)
    assert old_ids.isdisjoint(row[0] for row in rows)
    assert "lose iron with every period" in rows[2][4]
    assert db.execute("select count(*) from document").fetchone() == (1,)


def test_a_new_embedding_model_embeds_again(
    database_url: str, db: psycopg.Connection, tmp_path: Path
) -> None:
    run(database_url, tmp_path, PAGE)
    assert run(database_url, tmp_path, PAGE, model="other-embedder") == ("updated", 4, 4)
    assert {row[5] for row in chunks(db)} == {"other-embedder"}


def test_full_text_search_finds_the_chunks(
    database_url: str, db: psycopg.Connection, tmp_path: Path
) -> None:
    run(database_url, tmp_path, PAGE)
    found = db.execute(
        "select heading from chunk where tsv @@ websearch_to_tsquery('english', %s) order by seq",
        ("menstruating women",),
    ).fetchall()
    assert found == [("Iron > Iron for women",)]


def test_a_response_of_the_wrong_kind_is_refused(
    database_url: str, db: psycopg.Connection, tmp_path: Path
) -> None:
    with pytest.raises(IngestError, match="expected html"):
        run(database_url, tmp_path, b'{"challenge": true}', content_type="application/json")
    assert db.execute("select count(*) from document").fetchone() == (0,)


def test_a_challenge_page_is_refused_and_the_stored_version_kept(
    database_url: str, db: psycopg.Connection, tmp_path: Path
) -> None:
    # What PubMed Central sends instead of the article when it suspects a bot.
    challenge = (
        b"<html><head><title>Preparing to download ...</title></head><body><p>Checking your"
        b" browser before accessing pmc.ncbi.nlm.nih.gov ... Click here if you are not"
        b" automatically redirected after 5 seconds.</p></body></html>"
    )
    run(database_url, tmp_path, PAGE)
    before = chunks(db)
    with pytest.raises(IngestError, match="too little text"):
        run(database_url, tmp_path, challenge)
    assert chunks(db) == before
    assert len(list((tmp_path / "test-iron").iterdir())) == 1


def test_a_download_over_the_size_limit_is_refused(
    database_url: str, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(ingest, "MAX_BYTES", 100)
    with pytest.raises(IngestError, match="larger than"):
        run(database_url, tmp_path, PAGE)


def test_sources_removed_from_the_list_are_deleted(
    database_url: str, db: psycopg.Connection, tmp_path: Path
) -> None:
    run(database_url, tmp_path, PAGE)

    async def go(sources: list[Source]) -> list[str]:
        async with await psycopg.AsyncConnection.connect(database_url, autocommit=True) as conn:
            return await remove_unlisted(conn, sources)

    assert asyncio.run(go([SOURCE])) == []
    assert asyncio.run(go([])) == ["test-iron"]
    assert db.execute("select count(*) from chunk").fetchone() == (0,)


def test_a_source_with_a_bundled_file_is_read_without_a_download(
    database_url: str, db: psycopg.Connection, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    bundled = tmp_path / "bundled"
    bundled.mkdir()
    (bundled / "iron.html").write_bytes(PAGE)
    monkeypatch.setattr(ingest, "BUNDLED", bundled)
    source = SOURCE.model_copy(update={"file": "iron.html"})

    async def fake_embed(texts: list[str]) -> list[list[float]]:
        return [[1.0] + [0.0] * 1023 for _ in texts]

    def refuse(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectTimeout("unreachable", request=request)

    async def go() -> tuple[str, int]:
        async with (
            httpx.AsyncClient(transport=httpx.MockTransport(refuse)) as http,
            await psycopg.AsyncConnection.connect(database_url, autocommit=True) as conn,
        ):
            return await ingest_source(conn, http, fake_embed, MODEL, source, tmp_path / "snap")

    status, count = asyncio.run(go())
    assert status == "added"
    assert count > 0
    assert db.execute("select url from document").fetchone() == (SOURCE.url,)
