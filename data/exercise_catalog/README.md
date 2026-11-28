# Exercise catalog

`api/src/bloom/data/exercise_catalog.csv` holds the 876 exercises of
[free-exercise-db](https://github.com/yuhonas/free-exercise-db) at commit
`f00c92c7dcf1216a928a52c3706c7ce8e2f71ed5` (licence: Unlicense, public domain). Names, category,
force, mechanic, equipment, level and muscles are copied as they are; the id is lower-cased with
`_` between words, and `region` (upper, lower, core, full) is derived from the primary muscles by
`bloom.exercise_catalog.region_for`.

Rebuild from the repo root:

```sh
uv run --project api python data/exercise_catalog/build_catalog.py
```

It prints the row count; `EXERCISE_COUNT` in `api/src/bloom/exercise_catalog.py` must match it, and
`tests/test_exercise_catalog.py` checks every row.

## Aliases

`api/src/bloom/data/exercise_aliases.csv` maps the names people use in the gym to catalog ids.
Rows with source `own` are our hand list (English and Dutch). Rows with source `wger` are exercise
names from [wger](https://wger.de) (licence: CC BY-SA 4.0), so the alias file is shared under
CC BY-SA 4.0 too, and the app and the report credit wger.

One rule for every row: a name goes on the list only if it means one exercise to nearly everyone.
"curl", "db press", "lunge" or "kettlebell swing" stay off it, so the student picks from the
closest exercises instead of Bloom silently mixing two exercises' records.

Build the wger rows (after changing the `own` rows, run it again; it keeps them):

```sh
uv run --project api python data/exercise_catalog/build_wger_aliases.py
```

It links a wger exercise only when one of its English names equals a catalog name, then adds its
other English and Dutch names. Names already taken, names two wger exercises claim and the names in
`EXCLUDE` (too general) are left out. `wger_snapshot.json` holds the English and Dutch names from
the wger API, downloaded on 25 Nov 2026; `--refresh` downloads a new one.
