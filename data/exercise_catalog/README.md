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
