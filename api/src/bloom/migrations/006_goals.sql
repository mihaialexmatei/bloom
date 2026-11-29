-- Goals (UC5): a ladder of steps per goal, one judged row per week, and low-energy swap days.
create table goal (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references app_user (id) on delete cascade,
    kind text not null check (kind in ('habit', 'food', 'skill', 'performance')),
    title text not null check (char_length(title) between 1 and 60),
    spec jsonb not null,
    steps jsonb not null,
    current_step int not null default 0 check (current_step >= 0),
    status text not null default 'active' check (status in ('active', 'reached', 'archived')),
    trace_id uuid references trace (id) on delete set null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index goal_user_status_idx on goal (user_id, status);

create table goal_week (
    goal_id uuid not null references goal (id) on delete cascade,
    week_start date not null,
    feeling text check (feeling in ('easy', 'ok', 'hard')),
    count int not null check (count >= 0),
    rule text not null,
    step_before int not null,
    step_after int not null,
    trace_id uuid references trace (id) on delete set null,
    created_at timestamptz not null default now(),
    primary key (goal_id, week_start)
);

create table goal_swap (
    goal_id uuid not null references goal (id) on delete cascade,
    day date not null,
    primary key (goal_id, day)
);

alter table trace
    drop constraint trace_kind_check,
    add constraint trace_kind_check check (kind in ('answer', 'card', 'log', 'rule', 'goal'));
