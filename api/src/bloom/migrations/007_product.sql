-- Packaged products looked up by barcode, shared by all users: public data, nothing about who scanned
-- what (that lives in log_entry and the trace). Kept 30 days, then looked up again.
create table product (
    barcode text primary key check (barcode ~ '^[0-9]{8,14}$'),
    name text not null,
    brand text,
    kcal_100g numeric not null check (kcal_100g >= 0),
    protein_g_100g numeric,
    carbs_g_100g numeric,
    fat_g_100g numeric,
    fibre_g_100g numeric,
    sugars_g_100g numeric,
    salt_g_100g numeric,
    serving_g numeric,
    package_g numeric,
    source text not null default 'openfoodfacts',
    fetched_at timestamptz not null default now()
);
