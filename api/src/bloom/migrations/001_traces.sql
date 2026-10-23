create table app_user (
    id uuid primary key default gen_random_uuid(),
    entra_subject text not null unique,
    created_at timestamptz not null default now()
);

create table release (
    id uuid primary key default gen_random_uuid(),
    git_commit text not null,
    image_digest text,
    manifest jsonb not null default '{}',
    created_at timestamptz not null default now(),
    unique nulls not distinct (git_commit, image_digest)
);

create table trace (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references app_user (id) on delete cascade,
    release_id uuid not null references release (id),
    kind text not null check (kind in ('answer', 'card')),
    policy_version text not null,
    created_at timestamptz not null default now()
);

create index trace_user_created_idx on trace (user_id, created_at desc);

create table trace_step (
    trace_id uuid not null references trace (id) on delete cascade,
    seq smallint not null check (seq >= 0),
    step text not null,
    output jsonb not null,
    model text,
    tokens_in integer check (tokens_in >= 0),
    tokens_out integer check (tokens_out >= 0),
    cost_eur numeric(10, 6) check (cost_eur >= 0),
    duration_ms integer check (duration_ms >= 0),
    primary key (trace_id, seq)
);
