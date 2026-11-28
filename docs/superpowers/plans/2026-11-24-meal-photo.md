# Meal by photo and suggestions by meaning: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Unknown foods get suggestions by meaning, and a meal photo ends in the existing confirm card,
with a decision trace and an evaluation on 100 Nutrition5k photos.

**Architecture:** A new `food_match.py` ranks catalog foods for a name, by embedding (meaning) or by spelling
(fallback and default). `/meals/parse` uses it for suggestions. A new `POST /meals/photo` sends the image to a
vision model that returns plain names and grams; the matcher turns them into `ParsedFood`s and the existing
`build_card` builds the card. The browser shrinks and re-encodes the photo (dropping EXIF) before upload.

**Tech Stack:** Python 3.13, FastAPI, Pydantic, openai SDK (Ollama locally, Azure OpenAI later), psycopg,
pytest; plain ES modules in `web/`.

**Spec:** `docs/superpowers/specs/2026-11-24-meal-photo-design.md`

## Global Constraints

- No paid model call without asking Ada first. Every task here runs on fake parsers or local Ollama
  (`qwen2.5vl`, `qwen3-embedding:0.6b`). The Azure run is **not** part of this plan; it needs Ada's yes and
  Alex's approval of the estimate (about €0.11–0.20 for 100 photos).
- The photo is never stored or logged. Traces hold catalog ids and numbers only (D20): no user words, no
  model food names, no image.
- The model never gives nutrition; kcal and protein come from `food_catalog.csv`.
- No new Python dependency (no `python-multipart`, no Pillow): the photo travels as base64 JSON.
- Default settings stay model-free: `BLOOM_FOOD_MATCHER=spelling`, `BLOOM_PHOTO_PARSER=fake`.
- Migrations: none needed. `AmountSource` gains `"estimated"` (a JSON value, old rows stay valid).
- Verification per task: `cd api && uv run ruff check && uv run ruff format --check && uv run mypy src tests && uv run pytest`
  with `BLOOM_DATABASE_URL=postgresql://bloom@127.0.0.1:5432/bloom` on Windows.
- Commit messages: subject and body only, no attribution trailer (Ada's rule).
- All code and identifiers in English; user-facing copy in English, Bloom's calm voice.

## Small changes from the spec (decided while planning)

- Card title: the model's food names ("Grilled chicken, white rice, broccoli"), which is what `build_card`
  already does with `words`. They read better than catalog names and need no new code.
- No second image size in the evaluation: Nutrition5k overhead photos are 640×480, already below 1024 px, so
  "1024 vs 512" would barely differ, and resizing in Python would need Pillow.

## Review Focus

1. **Embedding model down while `BLOOM_FOOD_MATCHER=meaning`:** the card must still open, with spelling
   suggestions, and the photo route must still match by spelling. (Test in Task 2 and Task 5.)
2. **Model output that is odd:** the same food twice, `grams` 0, negative or 99999, an empty name, or no
   foods at all (a photo of a cat). Expect clamping to `MAX_GRAMS`, the normal portion for impossible grams,
   blank names dropped, and the "couldn't see a food" message. (Tests in Task 4 and Task 5.)
3. **A photo the browser cannot decode** (HEIC on Chrome/Windows, a PDF renamed .jpg): a calm message, no
   upload. (Manual check in Task 6.)
4. **Tapping the photo button again while waiting:** controls stay disabled until the card or an error shows,
   so only one model call runs. (Manual check in Task 6.)
5. **A non-JPEG or oversized body sent straight to the API:** 422, nothing passed to the model, no trace.
   (Test in Task 5.)

---

### Task 1: Matcher by meaning and by spelling

**Files:**
- Create: `api/src/bloom/food_match.py`
- Modify: `api/src/bloom/meal_card.py` (`spelling_score`, `AmountSource`, `build_card` parameters)
- Test: `api/tests/test_food_match.py`, `api/tests/test_meal_card.py`

**Interfaces:**
- Produces (in `meal_card.py`):
  - `AmountSource = Literal["said", "assumed", "edited", "estimated"]`
  - `spelling_score(words: str, item: FoodItem) -> float` (the existing scoring inside `closest`, which now
    calls it)
  - `build_card(parsed, catalog, lang, suggestions: Mapping[str, Sequence[FoodItem]] | None = None, grams_source: AmountSource = "said") -> MealCard`:
    an unknown food uses `suggestions[food.words]` when present and non-empty, else `closest()`; grams given
    by the parser get `grams_source` instead of `"said"` (size and count words stay `"said"`).
- Produces (in `food_match.py`):
  - `class Match(NamedTuple): catalog_id: str; score: float`
  - `Embed = Callable[[list[str]], Awaitable[list[list[float]]]]`
  - `class FoodMatcher(Protocol)`: attributes `kind: Literal["meaning", "spelling"]`, `threshold: float`;
    `async def rank(self, names: Sequence[str], n: int = 3) -> list[list[Match]]` (one list per name, best
    first; raises `ModelError` when the embedder fails)
  - `SpellingMatcher(catalog: Sequence[FoodItem])`: `kind="spelling"`, `threshold=SPELLING_THRESHOLD` (0.8),
    scores with `spelling_score`
  - `EmbeddingMatcher(embed: Embed, catalog: Sequence[FoodItem], model: str)`: `kind="meaning"`,
    `threshold=MATCH_THRESHOLDS.get(model, DEFAULT_THRESHOLD)`. Catalog text per food:
    `f"{item.name_en} / {item.name_nl}"`. Catalog vectors are embedded on the first `rank` call and cached
    (an `asyncio.Lock` so two first calls embed once; a failure is not cached). Cosine similarity in plain
    Python.
  - `MATCH_THRESHOLDS: dict[str, float] = {"qwen3-embedding:0.6b": 0.6, "text-embedding-3-small": 0.5}`
    and `DEFAULT_THRESHOLD = 0.6`: starting values, retuned in Task 7.
  - `async def rank_or_spell(matcher: FoodMatcher, catalog: Sequence[FoodItem], names: Sequence[str]) -> tuple[list[list[Match]], FoodMatcher]`:
    tries `matcher`; on `ModelError` logs a warning (no names in the log) and ranks with a `SpellingMatcher`;
    returns the ranks and the matcher actually used.

- [ ] **Step 1: Write the failing tests**

`test_food_match.py` uses a fake embedder with fixed vectors per text (a dict from text to a 3-number
vector; unknown texts get a fixed vector) on a 3-food catalog slice from `load_catalog()`:
- `test_embedding_matcher_ranks_by_meaning`: "pesto" (vector close to olive oil's) ranks `olive_oil` first,
  score > 0.9, and `len(ranks[0]) == 3`.
- `test_catalog_is_embedded_once`: two `rank` calls → the fake saw the catalog texts once.
- `test_failed_embedding_is_not_cached`: first call raises → `ModelError`; second call succeeds.
- `test_rank_or_spell_falls_back`: embedder raises → returned matcher has `kind == "spelling"` and "prei"
  ranks `leek` first.
- `test_threshold_per_model`: `EmbeddingMatcher(..., model="text-embedding-3-small").threshold == 0.5`,
  unknown model → `DEFAULT_THRESHOLD`.

In `test_meal_card.py`:
- `test_suggestions_come_from_the_mapping`: unknown "pesto" with `suggestions={"pesto": [olive_oil]}` →
  the item's suggestions are `["olive_oil"]`.
- `test_estimated_grams`: `ParsedFood(words="rice", catalog_id="white_rice", grams=150)` with
  `grams_source="estimated"` → `amount_source == "estimated"`; without grams → `"assumed"`.

(Use real catalog ids; check `food_catalog.csv` for the exact rice and oil ids.)

- [ ] **Step 2: Run them, expect failures** — `uv run pytest tests/test_food_match.py tests/test_meal_card.py -v`: import errors.
- [ ] **Step 3: Implement** `food_match.py` and the `meal_card.py` changes above. `embed` errors
  (`OpenAIError`, `BloomError`) become `ModelError` inside `EmbeddingMatcher.rank`.
- [ ] **Step 4: Run the full verification** (Global Constraints). Expect all pass.
- [ ] **Step 5: Commit** — `git add api/src/bloom/food_match.py api/src/bloom/meal_card.py api/tests/test_food_match.py api/tests/test_meal_card.py`, message "Rank catalog foods by meaning, with spelling as fallback".

### Task 2: Suggestions by meaning in `/meals/parse`

**Files:**
- Modify: `api/src/bloom/settings.py`, `api/src/bloom/main.py`, `api/src/bloom/meal_routes.py`, `compose.yaml`
- Test: `api/tests/test_meal_routes.py`

**Interfaces:**
- Consumes: Task 1 (`FoodMatcher`, `EmbeddingMatcher`, `SpellingMatcher`, `rank_or_spell`, `build_card(..., suggestions=)`).
- Produces:
  - `Settings.food_matcher: Literal["spelling", "meaning"] = "spelling"`
  - `create_app(..., food_matcher: FoodMatcher | None = None)`; `app.state.food_matcher` is that, or
    `EmbeddingMatcher(lambda texts: embed(llm, settings.embedding_model, texts) [vectors only], catalog, settings.embedding_model)`
    when `food_matcher == "meaning"`, else `SpellingMatcher(catalog)`.
  - `log_steps(...)` gains `suggested_by: str`; the `match` step detail gets `"suggested_by": "meaning" | "spelling"`.

- [ ] **Step 1: Write the failing tests** in `test_meal_routes.py` (extend `client()` with a `food_matcher` argument):
  - `test_unknown_food_gets_suggestions_by_meaning`: a fake `FoodMatcher` (kind "meaning") that ranks
    `olive_oil` first for any name; parse "pesto" → item has `catalog_id None` and first suggestion
    `olive_oil`; the trace's `match` step has `detail.suggested_by == "meaning"`.
  - `test_suggestions_fall_back_to_spelling`: matcher whose `rank` raises `ModelError` → 200, suggestions
    present, `suggested_by == "spelling"`.
- [ ] **Step 2: Run them, expect failures.**
- [ ] **Step 3: Implement.** In `parse_meal`, collect the words of foods whose `catalog_id` is not in the
  catalog, call `rank_or_spell` only when there is at least one, map words → catalog items, pass to
  `build_card`. In `compose.yaml` add `BLOOM_FOOD_MATCHER: ${BLOOM_FOOD_MATCHER:-spelling}` next to the parser
  settings.
- [ ] **Step 4: Run the full verification.**
- [ ] **Step 5: Manual local check** (free): `docker compose up -d --build api` with
  `BLOOM_MEAL_PARSER=model BLOOM_FOOD_MATCHER=meaning` (plus the Windows dev override from AGENTS.md), log
  "pasta with pesto" on `/app/`: pesto's suggestions should make sense. Note what you saw in the commit body.
- [ ] **Step 6: Commit** — "Suggest unknown foods by meaning in the meal card".

### Task 3: Suggestions evaluation

**Files:**
- Create: `api/evals/suggestions_v1.yaml`, `api/src/bloom/eval_suggestions.py`
- Test: `api/tests/test_eval_suggestions.py`

**Interfaces:**
- Consumes: Task 1 matchers.
- Produces: `uv run python -m bloom.eval_suggestions [--matcher spelling|meaning]`, printing and saving
  `evals/results/<timestamp>-suggestions-<matcher>.json` with `{"cases", "hit_at_3", "matcher", "model", "git_commit", "started_at"}`.
  `score(cases, ranks) -> float` is a pure function.

- [ ] **Step 1: Write the set:** 25 food words not in the catalog (about half Dutch), each with
  `fair: [catalog ids]`, for example `{word: "pesto", fair: [olive_oil, gouda_cheese]}`,
  `{word: "frikandel", fair: [minced_beef, ...]}`. Use only ids that exist; a test loads the file and checks
  every id against `load_catalog()`, and that no word is itself a catalog name.
- [ ] **Step 2: Write failing tests:** `test_set_ids_exist`, `test_score_counts_a_fair_id_in_top_3`
  (two cases, one hit → 0.5).
- [ ] **Step 3: Implement** the module in the style of `eval_meals.py`.
- [ ] **Step 4: Run the full verification**, then run both matchers locally (free, Ollama). Expect meaning
  to beat spelling; record both numbers in the commit body.
- [ ] **Step 5: Commit** set, module, test and the two result files — "Score suggestions by spelling and by meaning".

### Task 4: Vision call and photo parser

**Files:**
- Modify: `api/src/bloom/coach.py` (share the parse call), `api/src/bloom/settings.py`
- Create: `api/src/bloom/photo_parser.py`
- Test: `api/tests/test_photo_parser.py`

**Interfaces:**
- Produces:
  - `coach.call_vision_model[T: BaseModel](llm, settings, name: str, system: str, image: bytes, media_type: str, schema: type[T]) -> tuple[T, Usage]`:
    same error mapping, NUL cleanup and `Usage` as `call_model` (pull the shared part into one private
    helper both use), model `settings.vision_model`, user message content
    `[{"type": "image_url", "image_url": {"url": f"data:{media_type};base64,...", "detail": "low"}}]`, no
    `reasoning_effort` (qwen2.5vl has no thinking mode).
  - `Settings.photo_parser: Literal["fake", "model"] = "fake"`, `Settings.vision_model: str = "qwen2.5vl"`.
  - In `photo_parser.py`: `PHOTO_PROMPT` (fixed, no catalog; text below), `class PhotoFood(BaseModel): name: str; grams: float | None`,
    `class PhotoFoods(BaseModel): foods: list[PhotoFood]`,
    `class PhotoResult(BaseModel): foods: list[PhotoFood]; usage: Usage | None; duration_ms: int`,
    `class PhotoParser(Protocol): async def parse(self, image: bytes, media_type: str) -> PhotoResult`,
    `LlmPhotoParser(llm, settings)`, `FakePhotoParser` (always white rice 150 g, grilled chicken 120 g,
    broccoli 80 g), and `cleaned(foods: list[PhotoFood]) -> list[PhotoFood]`: strips names, drops blank
    ones, merges exact duplicate names (grams added), sets grams ≤ 0 to `None`, caps at `MAX_GRAMS`, keeps at
    most `MAX_ITEMS`.

`PHOTO_PROMPT`:

```
You look at a photo of a meal and list each food you can see.
For each food give:
- name: a short, plain English name ("white rice", "grilled chicken", "broccoli").
- grams: your best estimate of the weight on the plate, or null if you cannot tell.
A mixed dish becomes one entry per main ingredient: spaghetti bolognese is pasta, minced beef and
tomato sauce. Count drinks and sauces you can see.
Never give calories, protein or any other nutrition.
If there is no food in the photo, return an empty list.
```

- [ ] **Step 1: Write failing tests:** `test_cleaned_drops_blank_and_merges_duplicates`,
  `test_cleaned_fixes_impossible_grams` (0 → None, -5 → None, 99999 → `MAX_GRAMS`),
  `test_fake_parser_gives_a_plate`, and `test_vision_call_sends_only_image_and_prompt` with a fake
  `AsyncOpenAI` (as in `test_coach.py` / `test_llm.py`) asserting the messages are exactly
  `[system PHOTO_PROMPT, user [one image_url part]]` and a `ModelError` on `APIConnectionError`.
- [ ] **Step 2: Run them, expect failures.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the full verification.**
- [ ] **Step 5: Manual local check (free):** a 10-line script in the scratchpad (not committed) that calls
  `LlmPhotoParser` on one food photo through Ollama. Confirm structured output works with `qwen2.5vl` and the
  prompt is not cut (Ollama cuts above 4096 tokens: check `usage.prompt_tokens`). If it is cut or
  structured output fails, create a `qwen2.5vl-ctx8k` alias like the chat model's and set it as the default.
- [ ] **Step 6: Commit** — "Read foods and grams from a meal photo".

### Task 5: `POST /meals/photo`

**Files:**
- Create: `api/src/bloom/photo_routes.py`
- Modify: `api/src/bloom/main.py`, `api/src/bloom/meal_trace.py`, `compose.yaml`
- Test: `api/tests/test_photo_routes.py`

**Interfaces:**
- Consumes: Task 1 (`rank_or_spell`, `build_card(..., suggestions=, grams_source="estimated")`),
  Task 4 (`PhotoParser`), `ParseResponse` and `save_log_trace` from the meal modules.
- Produces:
  - `PhotoRequest(BaseModel): image: str (max_length=2_100_000); lang: Lang = "en"`; response `ParseResponse`.
  - `MAX_PHOTO_BYTES = 1_572_864`; JPEG check: decoded bytes start with `b"\xff\xd8\xff"`.
  - `meal_trace.PHOTO_POLICY_VERSION = "meal-photo-v1"`.
  - `create_app(..., photo_parser: PhotoParser | None = None)`, `app.state.photo_parser`.
  - `photo_steps(result, ranks, matcher, card) -> list[LogStep]` with the four steps from the spec
    (`parse`: `{"foods": n, "with_grams": k}` + usage; `match`: `{"matcher": kind, "threshold": t, "foods": [{"catalog_id": id | None, "score": s}]}`;
    `amounts`: every card item incl. unknown `{"catalog_id", "grams", "amount_source"}`; `line`: rule).

Flow: decode (`base64.b64decode(..., validate=True)`, `binascii.Error` → 422), size and signature checks →
422 before any model call; `parser.parse(image, "image/jpeg")` (`ModelError` → 503 "Bloom can't read that
photo right now"); `cleaned` names → `rank_or_spell`; a name whose best score ≥ the used matcher's threshold
becomes `ParsedFood(words=name, catalog_id=best, grams=grams)`, otherwise `catalog_id=None` with its top 3 as
suggestions; `build_card(..., grams_source="estimated")`; save the trace; return. The image bytes go out of
scope at the end of the request and are never logged.

- [ ] **Step 1: Write failing tests** (a tiny valid JPEG header + padding as the image; the fake parser and
  a fake matcher):
  - `test_photo_route_needs_a_token` (401).
  - `test_photo_gives_a_card_and_a_trace`: 200, 3 items, `amount_source == "estimated"` for matched ones;
    trace `policy_version == "meal-photo-v1"`, steps `parse, match, amounts, line`; no trace output contains
    the model's names "grilled chicken" or "white rice " (with the space; catalog ids like `white_rice` are
    fine) and none contains the base64 text.
  - `test_low_score_becomes_unknown_with_suggestions`.
  - `test_bad_images_are_refused`: not base64, PNG signature, over `MAX_PHOTO_BYTES` → 422 each, and the
    trace count for the user stays 0.
  - `test_photo_matching_falls_back_to_spelling` (matcher raises `ModelError`).
  - `test_model_error_gives_503`.
  - `test_empty_plate_gives_an_empty_card`.
  - `test_saved_photo_meal_keeps_estimated`: `POST /meals` with an `estimated` item and the trace id → 201.
- [ ] **Step 2: Run them, expect failures.**
- [ ] **Step 3: Implement**, and add `BLOOM_PHOTO_PARSER: ${BLOOM_PHOTO_PARSER:-fake}` and
  `BLOOM_VISION_MODEL: ${BLOOM_VISION_MODEL:-qwen2.5vl}` to `compose.yaml`.
- [ ] **Step 4: Run the full verification.**
- [ ] **Step 5: Commit** — "Add POST /meals/photo: a meal photo becomes the confirm card".

### Task 6: The photo button in the Food tab

**Files:**
- Create: `web/photo.js`
- Modify: `web/meal-card.js`, `web/food.js`, `web/index.html`, `web/meal-card.css`, `api/src/bloom/static/dev_meal.html` (only if it lists amount sources)

**Interfaces:**
- Consumes: `POST /meals/photo` (Task 5), `post(path, body, ms)` from `web/api.js`.
- Produces:
  - `photo.js`: `export async function shrinkPhoto(file, longest = 1024) -> Promise<string>` (base64 JPEG,
    no `data:` prefix): `createImageBitmap(file, { imageOrientation: 'from-image' })`, scale so the longest
    side ≤ `longest` (never upscale), draw on a canvas, `toBlob('image/jpeg', 0.85)`. Throws on a file it
    cannot decode.
  - `meal-card.js`: `export async function openPhotoCard({ file, container, onSaved })`, sharing one private
    helper with `openMealCard` (request → card, the latest-session guard, save). Waiting text
    "Looking at your photo…", timeout 60000 ms, empty card text "I couldn't see a food in that photo. You can
    type it instead.", decode failure text "Bloom can't open this photo. Try a JPEG or a screenshot.", 503
    text as the text card.
  - `index.html`: under the text row in `#meal-form`, a label-styled button wrapping
    `<input id="meal-photo" type="file" accept="image/*" capture="environment" hidden>`, text "Add a photo".
  - `food.js`: on `change`, disable the form (as the text submit does), `openPhotoCard`, re-enable via
    `updateMealForm()`, reset the input's value so the same photo can be picked again. `updateMealForm`
    covers the new control (it loops over `mealForm.elements`).

- [ ] **Step 1: Implement** the above.
- [ ] **Step 2: Manual check** (free) with the Windows dev override from AGENTS.md and
  `BLOOM_PHOTO_PARSER=fake`: pick a photo → card with rice, chicken, broccoli → Save → it appears in Today.
  Check: the button is disabled while waiting; a `.heic` or renamed `.txt` file shows the decode text; in the
  browser's network tab the request body is a JPEG under 1.5 MB.
- [ ] **Step 3: Manual check with the local model** (free): `BLOOM_PHOTO_PARSER=model BLOOM_FOOD_MATCHER=meaning`, one real meal photo.
- [ ] **Step 4: Run the full verification** (backend untouched, but `dev_meal.html` may have changed).
- [ ] **Step 5: Commit** — "Log a meal from a photo in the Food tab".

### Task 7: Nutrition5k evaluation

**Files:**
- Create: `api/src/bloom/nutrition5k.py`, `api/src/bloom/eval_photos.py`, `api/evals/nutrition5k_v1.yaml`
- Modify: `.gitignore` (`api/evals/nutrition5k_images/`)
- Test: `api/tests/test_eval_photos.py`

**Interfaces:**
- Produces:
  - `uv run python -m bloom.nutrition5k pick`: downloads
    `https://storage.googleapis.com/nutrition5k_dataset/nutrition5k_dataset/metadata/dish_metadata_cafe1.csv`,
    shuffles dish ids with `random.Random(42)`, keeps the first 100 whose
    `.../imagery/realsense_overhead/<dish_id>/rgb.png` exists (HEAD 200), and writes
    `evals/nutrition5k_v1.yaml`: per dish `id`, `split` (first 20 `tune`, rest `test`), `total_mass_g`,
    `total_kcal`, and `ingredients: [{name, grams}]`. A plain User-Agent with no personal details.
  - `uv run python -m bloom.nutrition5k download`: fetches the 100 `rgb.png` files into
    `evals/nutrition5k_images/<id>.png` (skips existing).
  - `parse_metadata_row(row: list[str]) -> Dish` (pure; the CSV has 6 dish fields, then groups of 7 per
    ingredient: id, name, grams, kcal, fat, carb, protein).
  - `uv run python -m bloom.eval_photos [--parser fake|model] [--matcher spelling|meaning] [--split tune|test] [--threshold X]`:
    each image (PNG as is, `media_type="image/png"`; the overhead images are 640×480, already under 1024)
    → parser → `cleaned` → `rank_or_spell` → `build_card(grams_source="estimated")`. Saves
    `evals/results/<timestamp>-photos-<model>-<split>.json` with per-dish results and the summary.
  - `summarize(results) -> dict` (pure): `median_kcal_error_pct`, `mean_kcal_error_pct` (unknown = 0 kcal),
    the same two over matched foods only (`..._matched`), `median_mass_error_pct`, `unknown_share`,
    `failed_share` (model error or invalid output), `empty_share`, `cost_eur`, `mean_ms`.
  - The Azure run is refused unless `--yes-paid` is passed, and prints the estimate first:
    `n × (2000 × 0.395 + 200 × 1.58) / 1e6` EUR.

- [ ] **Step 1: Write failing tests:** `test_parse_metadata_row` (a real row copied into the test),
  `test_summarize_counts_unknown_as_zero_and_separately`, `test_empty_and_failed_are_counted`,
  `test_paid_run_needs_the_flag` (provider azure without `--yes-paid` exits non-zero before any call).
- [ ] **Step 2: Run them, expect failures.**
- [ ] **Step 3: Implement**, run `pick` and `download`, commit the YAML (not the images).
- [ ] **Step 4: Local runs (free):** `--split tune --matcher meaning --parser model` at a few thresholds
  (0.5, 0.55, 0.6, 0.65, 0.7); pick the best by `median_kcal_error_pct` and set it in `MATCH_THRESHOLDS`
  for `qwen3-embedding:0.6b`. Then one `--split test` run. Commit both result files.
- [ ] **Step 5: Run the full verification.**
- [ ] **Step 6: Commit** — "Evaluate meal photos on 100 Nutrition5k dishes".
- [ ] **Step 7: Stop.** Write Ada the cost estimate message for Alex (Azure run: tune at 2–3 thresholds on
  20 photos + 80 test photos ≈ 140 calls ≈ €0.16). Do not run it.

### Task 8: Edits metric and docs

**Files:**
- Create: `api/evals/photo_edits.sql`
- Modify: `AGENTS.md`
- Test: `api/tests/test_photo_routes.py`

**Interfaces:**
- Produces: `photo_edits.sql`, one query: for each `log_entry` of kind `meal` whose trace has
  `policy_version = 'meal-photo-v1'`, compare the trace's `amounts` step items with the saved items and
  return `meal_id, foods_added, foods_removed, foods_changed, grams_diff`. An item counts as changed when its
  catalog id is the same and the grams differ, or the guess was unknown and the user picked a catalog food.

- [ ] **Step 1: Write the failing test** `test_photo_edits_query`: photo parse (fake: rice, chicken,
  broccoli), save with rice changed to 200 g and broccoli left out → the query returns
  `foods_removed = 1, foods_changed = 1, foods_added = 0`.
- [ ] **Step 2: Run it, expect failure.**
- [ ] **Step 3: Write the query**, the test reads the file and runs it.
- [ ] **Step 4: AGENTS.md:** a paragraph after "Sport logging" on `POST /meals/photo`, `BLOOM_PHOTO_PARSER`,
  `BLOOM_VISION_MODEL`, `BLOOM_FOOD_MATCHER`, the evals, and that the photo is never stored.
- [ ] **Step 5: Run the full verification.**
- [ ] **Step 6: Commit** — "Measure edits per photo meal; document photo logging".

### Task 9: Azure access for Ada (separate branch and PR)

**Files:**
- Modify: `infra/main.bicep`, `infra/main.bicepparam`

**Interfaces:**
- Produces: `param developerIds string[]` in `main.bicep`, passed to the `openai` module as
  `developerIds: union([postgresAdmin.objectId], developerIds)`; in `main.bicepparam`
  `param developerIds = ['22da3402-f316-45f4-ae47-5f12137c2d95'] // Ada López González (Howest)`.

- [ ] **Step 1:** Make a new branch from `main`: `git switch main && git pull && git switch -c infra/ada-developer`.
  (This branch is only for the infra change, so Alex can merge it on its own.)
- [ ] **Step 2:** Make the change.
- [ ] **Step 3:** `az bicep lint --file infra/main.bicep` and
  `az bicep build-params --file infra/main.bicepparam --stdout` (local, no Azure sign-in needed). Both clean.
- [ ] **Step 4:** Commit "Let Ada call the Azure models from her laptop", push, open the PR for Alex. The
  what-if job lists one new role assignment. Then `git switch feat/meal-photo`.
