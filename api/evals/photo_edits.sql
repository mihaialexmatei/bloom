-- Edits per photo meal: how much did the user change what the photo guessed?
-- Run it against the database, for example: psql -f api/evals/photo_edits.sql
--
-- One row per saved meal whose trace has policy_version 'meal-photo-v1' or 'meal-photo-v2'. The guess is the trace's
-- `amounts` step; the saved meal is log_entry.payload.items. Items with the same catalog id are
-- added up per meal on both sides first (null grams count as nothing), then compared. Rules:
--   * a guessed catalog id missing from the saved meal is removed;
--   * a guessed id saved with different grams is changed (same grams: unchanged);
--   * unknown guesses (catalog_id null) are paired with saved items whose ids were not among the
--     guessed ids: min(unknown guesses, such saved items) count as changed, the rest of those saved
--     items as added, and leftover unknown guesses the user dropped as removed;
--   * grams_diff is the sum of absolute gram differences over changed items with the same id.
with meals as (
    select l.id as meal_id, l.payload, s.output -> 'detail' -> 'items' as guessed
    from log_entry l
    join trace t on t.id = l.trace_id
    join trace_step s on s.trace_id = t.id and s.step = 'amounts'
    where l.kind = 'meal' and t.policy_version in ('meal-photo-v1', 'meal-photo-v2')
),
guess_raw as (
    select m.meal_id, g.item ->> 'catalog_id' as catalog_id, (g.item ->> 'grams')::numeric as grams
    from meals m, jsonb_array_elements(m.guessed) as g (item)
),
saved_raw as (
    select m.meal_id, i.item ->> 'catalog_id' as catalog_id, (i.item ->> 'grams')::numeric as grams
    from meals m, jsonb_array_elements(m.payload -> 'items') as i (item)
),
guess as (
    select meal_id, catalog_id, sum(grams) as grams
    from guess_raw where catalog_id is not null
    group by meal_id, catalog_id
    union all
    select meal_id, catalog_id, grams from guess_raw where catalog_id is null
),
saved as (
    select meal_id, catalog_id, sum(grams) as grams
    from saved_raw where catalog_id is not null
    group by meal_id, catalog_id
    union all
    select meal_id, catalog_id, grams from saved_raw where catalog_id is null
),
known as (
    select
        m.meal_id,
        count(*) filter (where g.catalog_id is not null and sv.catalog_id is null) as removed_known,
        count(*) filter (
            where sv.catalog_id is not null and g.grams is distinct from sv.grams
        ) as changed_known,
        coalesce(sum(abs(g.grams - sv.grams)) filter (where sv.catalog_id is not null), 0) as grams_diff
    from meals m
    left join guess g on g.meal_id = m.meal_id and g.catalog_id is not null
    left join saved sv on sv.meal_id = g.meal_id and sv.catalog_id = g.catalog_id
    group by m.meal_id
),
extra as (
    select
        m.meal_id,
        (select count(*) from guess g where g.meal_id = m.meal_id and g.catalog_id is null) as unknown,
        (
            select count(*) from saved sv
            where sv.meal_id = m.meal_id
              and sv.catalog_id not in (
                  select g.catalog_id from guess g
                  where g.meal_id = m.meal_id and g.catalog_id is not null
              )
        ) as unmatched
    from meals m
)
select
    k.meal_id,
    (e.unmatched - least(e.unknown, e.unmatched))::int as foods_added,
    (k.removed_known + e.unknown - least(e.unknown, e.unmatched))::int as foods_removed,
    (k.changed_known + least(e.unknown, e.unmatched))::int as foods_changed,
    k.grams_diff::float8 as grams_diff
from known k
join extra e using (meal_id)
order by k.meal_id;
