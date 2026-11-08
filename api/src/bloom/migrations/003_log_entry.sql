-- One table for every kind of log; each kind's payload is validated by its own Pydantic model.
create table log_entry (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references app_user (id) on delete cascade,
    kind text not null check (kind in ('gym', 'sport', 'meal', 'energy', 'cycle')),
    occurred_at timestamptz not null,
    payload jsonb not null,
    trace_id uuid references trace (id) on delete set null,
    created_at timestamptz not null default now()
);

create index log_entry_user_occurred_idx on log_entry (user_id, occurred_at desc);

alter table trace
    drop constraint trace_kind_check,
    add constraint trace_kind_check check (kind in ('answer', 'card', 'log'));
