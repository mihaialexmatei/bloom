create table profile (
    user_id uuid primary key references app_user (id) on delete cascade,
    diet text check (diet in ('vegetarian', 'vegan', 'pescatarian')),
    goal text check (goal in ('energy', 'eat_better', 'stronger', 'event')),
    note text check (char_length(note) <= 200),
    weight_kg numeric(4, 1) check (weight_kg between 30 and 250),
    updated_at timestamptz not null default now()
);
