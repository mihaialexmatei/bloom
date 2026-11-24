# Food synonyms: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Common food names ("spaghetti", "tomatensaus") are matched to catalog foods automatically, before
matching by meaning, for photos and typed meals.

**Architecture:** A synonym table (CSV plus the catalog's own names) is checked first in `food_match.py`; names
it resolves get score 1.0 and kind `synonym`, the rest go through the existing `rank_or_spell`. The photo flow
(`card_from_foods`) and `/meals/parse` both call the new step, so the evaluation measures it too.

**Tech Stack:** Python 3.13, FastAPI, pytest; no new dependency.

**Spec:** `docs/superpowers/specs/2026-11-24-food-synonyms-design.md`

## Global Constraints

- No model calls except the local embedding model (`qwen3-embedding:0.6b`, light) for re-scoring; never the
  photo model, never Azure.
- The synonym list is built from general food words and the **20 tuning photos only**, never the 80 test photos.
- Ambiguous names (for example "chips", "crisps", "frites" vs "fries" across languages) stay off the list.
- Traces hold catalog ids and numbers only; no user words or model food names.
- Policy versions: `meal-parse-v2`, `meal-photo-v2`.
- Commit messages: subject and body only, no attribution trailer.
- Verification: from `api/`, `BLOOM_DATABASE_URL=postgresql://bloom@127.0.0.1:5432/bloom uv run ruff check && uv run ruff format --check && uv run mypy src tests && uv run pytest`.

## Review Focus

1. **Case, spaces and plurals:** "Spaghetti ", "TOMATO  SAUCE", "peppers" match; "pass" must not lose its
   "s" into "pas" and match something else. (Test in Task 1.)
2. **A name that is also a catalog name** ("pasta", "Pasta (wit)", "white_rice") matches without being in the CSV. (Task 1.)
3. **Embedding down:** synonym hits still match; the rest fall back to spelling. (Task 1.)
4. **Typed meal with a said amount:** "200 g spaghetti" read as unknown "spaghetti" with grams 200 keeps 200 g
   after the synonym fills in `pasta`. (Task 2.)
5. **Photo foods that merge:** "spaghetti" 150 + "pasta" 80 both become `pasta` and merge into one 230 g item. (Task 2.)

---

### Task 1: Synonym table and matching step

**Files:**
- Create: `api/src/bloom/data/food_synonyms.csv` (header `words,catalog_id`; a starter set of about 20 rows
  so the tests have real data; Task 3 grows it)
- Modify: `api/src/bloom/food_match.py`
- Test: `api/tests/test_food_match.py`

**Interfaces:**
- Produces in `food_match.py`:
  - `MatchKind = Literal["synonym", "meaning", "spelling"]`
  - `normalize(name: str) -> str`: lowercase, trim, collapse whitespace, `_` → space.
  - `load_synonyms(catalog: Sequence[FoodItem], path: Path = SYNONYMS_PATH) -> dict[str, str]`: normalized name →
    catalog id, from the CSV plus every catalog food's `id`, `name_en` and `name_nl`. Raises `ValueError` for an
    unknown id or a name mapped to two different ids.
  - `synonym_for(name: str, synonyms: Mapping[str, str]) -> str | None`: the normalized name, else the name
    without a final `es`, else without a final `s`, only when the shorter form is in the table.
  - `async def match_names(matcher: FoodMatcher, catalog: Sequence[FoodItem], synonyms: Mapping[str, str], names: Sequence[str]) -> tuple[list[list[Match]], list[MatchKind], FoodMatcher]`:
    synonym hits get `[Match(id, 1.0)]` and kind `synonym`; the others go through `rank_or_spell` in one call and
    get the used matcher's kind; returns ranks and kinds in the order of `names`, and the used matcher.

- [ ] **Step 1: Failing tests:** `test_synonym_case_spaces_and_plural` ("Spaghetti ", "TOMATO  SAUCE", "peppers"
  with "pepper" or "red pepper" in the table as listed), `test_plural_rule_needs_the_short_form_in_the_table`
  ("pass" → None), `test_catalog_names_are_synonyms` ("pasta", "Pasta (wit)" if that is a `name_nl`, "white rice"),
  `test_load_synonyms_rejects_unknown_ids_and_conflicts` (tmp CSV), `test_csv_is_valid` (the real file loads),
  `test_match_names_mixes_synonyms_and_meaning` (a fake matcher is called only with the non-synonym names),
  `test_match_names_falls_back_to_spelling` (matcher raises `ModelError`; synonym hits keep kind `synonym`).
- [ ] **Step 2: Run, expect failures.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Full verification.**
- [ ] **Step 5: Commit** — "Match common food names through a synonym list first".

### Task 2: Use it for photos and typed meals

**Files:**
- Modify: `api/src/bloom/main.py` (`app.state.synonyms = load_synonyms(catalog)`), `photo_routes.py`
  (`card_from_foods` and `photo_steps`), `meal_routes.py` (`parse_meal`, `log_steps`), `meal_trace.py`
  (versions), `eval_photos.py` (loads the synonyms and passes them to `card_from_foods`)
- Test: `api/tests/test_photo_routes.py`, `api/tests/test_meal_routes.py`

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - `card_from_foods(..., synonyms: Mapping[str, str])` (new keyword); each food in the photo `match` step detail
    gains `"by": MatchKind`.
  - `/meals/parse`: foods whose `catalog_id` is not in the catalog are run through `match_names`; a `synonym` hit
    sets the `ParsedFood.catalog_id` (amounts unchanged) before `build_card`; the others get suggestions as today.
    The `match` step detail gains `"synonym": [catalog ids filled by the list]`; `suggested_by` stays.
  - `POLICY_VERSION = "meal-parse-v2"`, `PHOTO_POLICY_VERSION = "meal-photo-v2"`. `api/evals/photo_edits.sql`
    filters `meal-photo-v1` **and** `meal-photo-v2`.

- [ ] **Step 1: Failing tests:** photo — a parser returning "spaghetti" 150 and "pasta" 80 gives one `pasta`
  item of 230 g, and the trace's match foods show `"by": "synonym"`; text — the fake parser on "200 g spaghetti"
  (or a stub parser returning words "spaghetti", grams 200, no id) gives a `pasta` item of 200 g with
  `amount_source` "said" and the trace's `synonym` list `["pasta"]`; policy versions are v2; the edits query
  still counts a v1 meal.
- [ ] **Step 2: Run, expect failures.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Full verification.**
- [ ] **Step 5: Commit** — "Fill in obvious foods from the synonym list in photo and typed meals".

### Task 3: First list and a before/after score

**Files:**
- Modify: `api/src/bloom/data/food_synonyms.csv`
- Create: new result files in `api/evals/results/`

- [ ] **Step 1: Grow the list** to about 60–100 rows: pasta shapes, rice, bread and potato words, sauces,
  meats, cheeses, vegetables, fruit and drinks, English and Dutch. Add the model names that ended up unknown on
  the **tune** dishes: read `api/evals/nutrition5k_cache/qwen2.5vl.json` only for dish ids whose `split` is
  `tune` in `api/evals/nutrition5k_v1.yaml`. Do not open the test dishes' entries. Leave ambiguous names out and
  list the ones you left out in the commit body.
- [ ] **Step 2: Full verification** (the CSV test guards ids and conflicts).
- [ ] **Step 3: Re-score from the cache** (no photo model; the local embedding model is fine), with
  `BLOOM_GIT_COMMIT=$(git rev-parse HEAD)`:
  `uv run python -m bloom.eval_photos --parser model --matcher meaning --split tune` and the same with
  `--split test`. Both must read 0 photos (all cached); stop if a run would call the photo model.
- [ ] **Step 4: Suggestions set:** run `uv run python -m bloom.eval_suggestions --matcher spelling` and note which of
  the 25 words the list now matches (report them; do not change the set).
- [ ] **Step 5: Commit** the list and the result files, with a before/after table in the body (tune and test:
  median kcal error, matched-only median, unknown share) — "Grow the synonym list and re-score the photos".
