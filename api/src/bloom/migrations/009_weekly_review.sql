-- Weekly review (UC7): one review per user and local week, and a trace kind for the agent's steps.
-- Numbered 009 because 008 is the MCP tokens migration (PR #45).
create table weekly_review (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references app_user (id) on delete cascade,
    week_start date not null,
    created_at timestamptz not null default now(),
    facts jsonb not null,
    summary text not null,
    ideas jsonb not null,
    sources jsonb not null,
    accepted int[] not null default '{}',
    dismissed int[] not null default '{}',
    status text not null default 'draft' check (status in ('draft', 'accepted')),
    trace_id uuid not null references trace (id),
    unique (user_id, week_start)
);

alter table trace
    drop constraint trace_kind_check,
    add constraint trace_kind_check
        check (kind in ('answer', 'card', 'log', 'rule', 'goal', 'review'));
