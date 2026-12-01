create table model_usage (
    user_id uuid primary key references app_user (id) on delete cascade,
    day date not null,
    requests int not null
);
