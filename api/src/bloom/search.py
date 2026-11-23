import re
from dataclasses import dataclass
from uuid import UUID

import psycopg

PER_METHOD = 20
RRF_K = 60
LIMIT = 10


@dataclass(frozen=True)
class Candidate:
    chunk_id: UUID
    title: str
    publisher: str
    url: str
    tier: int
    population: list[str]
    heading: str
    locator: str
    text: str
    score: float
    found_by: list[str]


async def vector_ranking(
    conn: psycopg.AsyncConnection, model: str, vector: list[float]
) -> list[UUID]:
    cursor = await conn.execute(
        "select id from chunk where embedding_model = %s"
        " order by embedding <=> %s::vector limit %s",
        (model, str(vector), PER_METHOD),
    )
    return [chunk_id for (chunk_id,) in await cursor.fetchall()]


async def text_ranking(conn: psycopg.AsyncConnection, model: str, query: str) -> list[UUID]:
    # websearch_to_tsquery joins words with AND, so a whole question matches no chunk at all.
    # With OR between the words, ts_rank_cd ranks the chunks that match more of them higher.
    words = " or ".join(re.findall(r"\w+", query))
    cursor = await conn.execute(
        "select c.id from chunk c, websearch_to_tsquery('english', %s) query"
        " where c.embedding_model = %s and c.tsv @@ query"
        " order by ts_rank_cd(c.tsv, query) desc, c.id limit %s",
        (words, model, PER_METHOD),
    )
    return [chunk_id for (chunk_id,) in await cursor.fetchall()]


async def hybrid_search(
    conn: psycopg.AsyncConnection, model: str, queries: list[str], vectors: list[list[float]]
) -> list[Candidate]:
    scores: dict[UUID, float] = {}
    found_by: dict[UUID, list[str]] = {}
    for query, vector in zip(queries, vectors, strict=True):
        rankings = [
            ("vector", await vector_ranking(conn, model, vector)),
            ("full_text", await text_ranking(conn, model, query)),
        ]
        # Reciprocal Rank Fusion: every list a chunk appears in adds 1 / (k + rank).
        for method, ranking in rankings:
            for rank, chunk_id in enumerate(ranking, start=1):
                scores[chunk_id] = scores.get(chunk_id, 0.0) + 1 / (RRF_K + rank)
                if method not in found_by.setdefault(chunk_id, []):
                    found_by[chunk_id].append(method)
    top = sorted(scores, key=lambda chunk_id: scores[chunk_id], reverse=True)[:LIMIT]
    cursor = await conn.execute(
        "select c.id, d.title, d.publisher, d.url, d.tier, d.population, c.heading, c.locator,"
        " c.text from chunk c join document d on d.id = c.document_id where c.id = any(%s)",
        (top,),
    )
    rows = {row[0]: row for row in await cursor.fetchall()}
    candidates = []
    for chunk_id in top:
        # A re-ingest between the two queries can delete a ranked chunk.
        if chunk_id not in rows:
            continue
        _, title, publisher, url, tier, population, heading, locator, text = rows[chunk_id]
        candidates.append(
            Candidate(
                chunk_id=chunk_id,
                title=title,
                publisher=publisher,
                url=url,
                tier=tier,
                population=population,
                heading=heading,
                locator=locator,
                text=text,
                score=scores[chunk_id],
                found_by=found_by[chunk_id],
            )
        )
    return candidates
