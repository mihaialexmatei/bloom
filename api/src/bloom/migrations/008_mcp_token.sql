create table mcp_token (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references app_user (id) on delete cascade,
    name text not null check (char_length(name) between 1 and 40),
    token_hash bytea not null unique,
    created_at timestamptz not null default now(),
    last_used_at timestamptz
);
create index mcp_token_user_idx on mcp_token (user_id);

create table mcp_usage (
    user_id uuid primary key references app_user (id) on delete cascade,
    day date not null,
    calls int not null
);
