-- Gym log (UC2): routines, and a trace kind for the progression rule's decisions.
create table routine (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references app_user (id) on delete cascade,
    name text not null check (length(name) between 1 and 60),
    exercises jsonb not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create unique index routine_user_name_idx on routine (user_id, lower(name));

alter table trace
    drop constraint trace_kind_check,
    add constraint trace_kind_check check (kind in ('answer', 'card', 'log', 'rule'));
