create extension if not exists vector;

create table document (
    id uuid primary key default gen_random_uuid(),
    source_id text not null unique,
    title text not null,
    publisher text not null,
    url text not null,
    tier smallint not null check (tier between 1 and 4),
    population text[] not null,
    content_hash text not null,
    snapshot_sha256 text not null,
    fetched_at timestamptz not null
);

create table chunk (
    id uuid primary key default gen_random_uuid(),
    document_id uuid not null references document (id) on delete cascade,
    seq integer not null check (seq >= 0),
    heading text not null,
    locator text not null,
    text text not null,
    tsv tsvector generated always as (to_tsvector('english', heading || ' ' || text)) stored,
    embedding vector(1024) not null,
    embedding_model text not null,
    unique (document_id, seq)
);

create index chunk_tsv_idx on chunk using gin (tsv);
create index chunk_embedding_idx on chunk using hnsw (embedding vector_cosine_ops);
