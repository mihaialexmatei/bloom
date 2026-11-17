# Food logging by text: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A student types what they ate; the API returns a calm summary card built from the food catalog,
and saves the meal only after confirmation, with a decision trace.

**Architecture:** Pure card-building code (`meal_card.py`) turns a parsed meal into a card using only catalog
numbers. A parser interface (`meal_parser.py`) has a fake for tests and an Azure OpenAI version. A small trace
writer (`traces.py`) records each parse. Routes (`meal_routes.py`) and a dev test page are switched on only by
`BLOOM_DEV_ROUTES`. Meals are saved in one shared `log_entry` table.

**Tech Stack:** Python 3.13, FastAPI, psycopg 3 (async pool), Pydantic 2, Postgres 17, `openai` + `azure-identity`.

**Spec:** `docs/superpowers/specs/2026-11-03-food-text-logging-design.md`

## Global Constraints

- Work on branch `feat/food-text-logging`, created from `feat/food-catalog`.
- All code, comments and identifiers in English; card copy in English or Dutch (`lang` = `en` | `nl`).
- No nutrition number may come from the model: kcal and protein are always `grams × value_per_100g / 100` from the catalog.
- The user's sentence is never stored (not in `log_entry`, not in trace steps). Only exception: the name of a food saved "without numbers", trimmed, max 60 characters.
- Gentle lines are chosen by rules in code, never negative, never about eating less.
- Migrations are new numbered files; `001_traces.sql` is never edited.
- Tests never call the paid model. Real model calls in a loop need a cost estimate and Alex's approval.
- No `.env` files or secrets committed. Model access by `DefaultAzureCredential`.
- Commit messages: subject and body only, no Co-Authored-By trailer.
- Every task ends green on: `uv run ruff check && uv run ruff format --check && uv run mypy src tests && uv run pytest` (run in `api/`, database up with `docker compose up -d db`). On Windows the `/ready` async test may fail locally only; that is known.

## Review Focus

1. Text with no recognisable food ("hello there") → 200 with a card with no items and no line; nothing saved. (Task 5)
2. Model returns a `catalog_id` that is not in the catalog → that food is treated as unknown with 3 suggestions, never crashes. (Task 2)
3. Client sends a confirm with a `catalog_id` that does not exist, or a known food without grams → 422; any kcal the client sends is ignored and recomputed. (Task 5)
4. Unknown food name that is blank, or longer than 60 characters → blank gives 422, long is trimmed to 60. (Task 5)
5. Model call fails or times out → 503 with `{"detail": "parser_unavailable"}`, no trace and nothing saved. (Task 5)

---

### Task 1: Branch, migration `002_log_entry.sql`

**Files:**
- Modify: `.gitignore` (add `.superpowers/`)
- Create: `api/src/bloom/migrations/002_log_entry.sql`
- Test: `api/tests/test_schema.py`

**Interfaces:**
- Produces: table `log_entry(id uuid pk default gen_random_uuid(), user_id uuid not null → app_user on delete cascade, kind text not null check in ('gym','sport','meal','energy','cycle'), occurred_at timestamptz not null, payload jsonb not null, trace_id uuid null → trace on delete set null, created_at timestamptz not null default now())`, index on `(user_id, occurred_at desc)`. Trace kind check now allows `'answer','card','log'`.

- [ ] **Step 1:** `git switch feat/food-catalog && git switch -c feat/food-text-logging`, add `.superpowers/` to `.gitignore`, commit the spec and this plan: `git add .gitignore docs/superpowers && git commit -m "Add the design and plan for food logging by text"`.
- [ ] **Step 2: Write failing tests** in `test_schema.py` (reuse `make_trace`):
  - `test_log_trace_kind_is_allowed`: `make_trace(db, kind="log")` does not raise.
  - `test_deleting_a_user_deletes_their_logs`: insert a `log_entry` (kind `meal`, payload `'{}'`, occurred_at `now()`) for the user, delete the user, `select count(*) from log_entry` == `(0,)`.
  - `test_unknown_log_kind_is_rejected`: kind `'mood'` raises `psycopg.errors.CheckViolation`.
  - `test_deleting_a_trace_keeps_the_log`: log with `trace_id`, delete the trace, the log remains with `trace_id is null`.
- [ ] **Step 3:** Run `uv run pytest tests/test_schema.py -v`. Expected: the 4 new tests FAIL.
- [ ] **Step 4:** Write `002_log_entry.sql`. The trace constraint from 001 is named `trace_kind_check`: `alter table trace drop constraint trace_kind_check, add constraint trace_kind_check check (kind in ('answer', 'card', 'log'));`
- [ ] **Step 5:** Run the full check from Global Constraints. Expected: all pass.
- [ ] **Step 6:** `git add api/src/bloom/migrations/002_log_entry.sql api/tests/test_schema.py && git commit -m "Add one log table for all kinds and allow log traces"`

### Task 2: Card building (pure code, no database, no model)

**Files:**
- Create: `api/src/bloom/meal_card.py`
- Test: `api/tests/test_meal_card.py`

**Interfaces:**
- Consumes: `FoodItem`, `load_catalog()` from `bloom.food_catalog`.
- Produces:
  - `Lang = Literal["en", "nl"]`, `SizeWord = Literal["small", "normal", "big"]`, `SIZE_FACTORS = {"small": 0.5, "normal": 1.0, "big": 1.5}`, `AmountSource = Literal["said", "assumed", "edited"]`
  - `class ParsedFood(BaseModel)`: `words: str`, `catalog_id: str | None`, `grams: float | None` (> 0), `size: SizeWord | None`, `count: int | None` (≥ 1)
  - `class ParsedMeal(BaseModel)`: `foods: list[ParsedFood]`
  - `class CardItem(BaseModel)`: `catalog_id: str | None`, `name: str`, `grams: float | None`, `amount_source: AmountSource`, `kcal: float | None`, `protein_g: float | None`, `suggestions: list[str]` (catalog ids; only filled when `catalog_id` is None)
  - `class MealCard(BaseModel)`: `title: str`, `line: str | None`, `line_rule: str | None`, `items: list[CardItem]`
  - `resolve_amount(food: ParsedFood, item: FoodItem) -> tuple[float, AmountSource]`
  - `nutrition(item: FoodItem, grams: float) -> tuple[float, float]` (kcal rounded to whole, protein to 1 decimal)
  - `closest(words: str, catalog: Sequence[FoodItem], n: int = 3) -> list[FoodItem]`
  - `gentle_line(foods: Sequence[tuple[FoodItem, float]], lang: Lang) -> tuple[str, str] | None` (rule id, text)
  - `build_card(parsed: ParsedMeal, catalog: Mapping[str, FoodItem], lang: Lang) -> MealCard`

- [ ] **Step 1: Write failing tests** using the real catalog (`{i.id: i for i in load_catalog()}`):
  - `test_said_grams_win`: `ParsedFood(words="pasta", catalog_id="pasta", grams=100)` → `(100, "said")`.
  - `test_size_word_scales_the_portion`: pasta, `size="big"` → `(120, "said")` (portion 80 × 1.5); `count=2`, no size → `(160, "said")`.
  - `test_missing_amount_uses_the_normal_portion`: pasta, nothing → `(80, "assumed")`.
  - `test_nutrition_comes_from_the_catalog`: pasta at 80 g → `(285, 9.8)` (356 × 0.8, 12.3 × 0.8).
  - `test_closest_finds_dutch_names`: `closest("prei", ...)` first id is `"leek"`; any input returns exactly 3 items.
  - `test_unknown_id_from_model_becomes_unknown`: `catalog_id="unicorn_steak"` → item with `catalog_id None`, `kcal None`, `grams None`, 3 suggestions, `name == words`.
  - `test_card_example`: pasta, chicken_breast, yoghurt with no amounts, `lang="en"` → title `"Pasta, chicken, yogurt"` (the user's words, joined with ", ", first letter capitalised), `line_rule == "protein"`, 3 items all `"assumed"`.
  - `test_no_line_for_a_light_meal`: only `rice_cakes` 20 g → `line is None`.
  - `test_empty_meal`: `ParsedMeal(foods=[])` → `MealCard(title="", line=None, line_rule=None, items=[])`.
- [ ] **Step 2:** Run `uv run pytest tests/test_meal_card.py -v`. Expected: FAIL (module missing).
- [ ] **Step 3:** Implement `meal_card.py`. Approaches: amounts in the order grams → size/count (`portion_g × factor × count`) → portion; `closest` uses `difflib.SequenceMatcher` ratio of the lowercased words against each item's `id`, `name_en` and `name_nl`, taking each item's best score. Gentle line rules, first match wins, copy fixed here:
  - `protein` when total protein ≥ 25 g: en "Good protein in there", nl "Lekker veel eiwit"
  - `plants` when any item is in food group `vegetables` or `fruit`: en "Nice, some veg or fruit in there", nl "Fijn, er zit groente of fruit bij"
  - otherwise no line.
- [ ] **Step 4:** Run the full check. Expected: all pass.
- [ ] **Step 5:** `git add api/src/bloom/meal_card.py api/tests/test_meal_card.py && git commit -m "Build the meal card from the catalog with amounts, matches and a gentle line"`

### Task 3: Parser interface, fake parser, Azure parser

**Files:**
- Create: `api/src/bloom/meal_parser.py`
- Modify: `api/pyproject.toml` (add `openai`, `azure-identity` via `uv add openai azure-identity`)
- Modify: `api/src/bloom/errors.py` (add `class ParserError(BloomError)`)
- Test: `api/tests/test_meal_parser.py`

**Interfaces:**
- Consumes: `ParsedMeal`, `ParsedFood` from Task 2; `FoodItem`.
- Produces:
  - `class ParseResult(BaseModel)`: `meal: ParsedMeal`, `model: str`, `tokens_in: int`, `tokens_out: int`, `cost_eur: float`, `duration_ms: int`
  - `class MealParser(Protocol)`: `async def parse(self, text: str, catalog: Sequence[FoodItem]) -> ParseResult` (raises `ParserError` on any model failure)
  - `class FakeMealParser`: splits the text on `,`, ` and `, ` en `, ` met `, ` with ``; strips a leading `a `, `an `, `een `; matches an item whose `id` equals the part first (so "pasta" is `pasta`, not `wholewheat_pasta`), else the first catalog item whose `id`, `name_en` or `name_nl` contains the part (case-insensitive), else `catalog_id=None`; no amounts; `model="fake"`, zeros for tokens, cost and duration.
  - `class AzureMealParser(endpoint: str, deployment: str)`: `openai.AsyncAzureOpenAI` with `azure_ad_token_provider=get_bearer_token_provider(DefaultAzureCredential(), "https://cognitiveservices.azure.com/.default")` (from `azure.identity.aio`), `client.chat.completions.parse(..., response_format=ParsedMeal, timeout=15)`.
  - `PROMPT: str` and `PRICE_EUR_PER_MILLION_IN` / `PRICE_EUR_PER_MILLION_OUT` constants (from the Azure pricing page for the GPT-4.1 mini Data Zone deployment, with the date checked in a comment).

- [ ] **Step 1: Write failing tests:**
  - `test_fake_parser_splits_and_matches`: `"pasta with chicken and a yoghurt"` → catalog ids `["pasta", "chicken_breast", "yoghurt"]`, words `["pasta", "chicken", "yoghurt"]`.
  - `test_fake_parser_leaves_unknown_food_unmatched`: `"kapsalon"` → one food, `catalog_id is None`.
  - `test_prompt_lists_every_catalog_id`: the built system message (`build_messages(text, catalog)` → list of dicts) contains every catalog id, and says the model must not give nutrition.
- [ ] **Step 2:** Run `uv run pytest tests/test_meal_parser.py -v`. Expected: FAIL.
- [ ] **Step 3:** Implement. The prompt tells the model: list each food mentioned, pick the best `catalog_id` from the given list or null, copy the user's words, fill grams/size/count only if the user said them, never estimate nutrition. Catalog lines in the prompt: `id: name_en / name_nl`. Any `openai` exception or timeout is wrapped in `ParserError`. `AzureMealParser` is not called in tests (no paid calls); mypy must pass on it.
- [ ] **Step 4:** Run the full check. Expected: all pass.
- [ ] **Step 5:** `git add api/pyproject.toml api/uv.lock api/src/bloom/meal_parser.py api/src/bloom/errors.py api/tests/test_meal_parser.py && git commit -m "Add the meal parser with a fake for tests and an Azure OpenAI version"`

### Task 4: Trace writer

**Files:**
- Create: `api/src/bloom/traces.py`
- Test: `api/tests/test_traces.py`

**Interfaces:**
- Produces:
  - `class TraceStep(BaseModel)`: `step: str`, `output: dict[str, Any]`, `model: str | None = None`, `tokens_in: int | None = None`, `tokens_out: int | None = None`, `cost_eur: float | None = None`, `duration_ms: int | None = None`
  - `async def ensure_release(conn: AsyncConnection, git_commit: str, image_digest: str | None) -> UUID` (returns the existing row for the same build)
  - `async def write_trace(conn: AsyncConnection, *, user_id: UUID, release_id: UUID, kind: Literal["answer", "card", "log"], policy_version: str, steps: Sequence[TraceStep]) -> UUID` (steps get `seq` 0, 1, 2… in order)

- [ ] **Step 1: Write failing tests** (async connection to `database_url`, run with `asyncio.run` inside sync tests to avoid a new plugin; on Windows use `asyncio.SelectorEventLoop` via `loop_factory`):
  - `test_ensure_release_is_idempotent`: two calls with `("abc", None)` return the same id.
  - `test_write_trace_stores_steps_in_order`: 2 steps → `select step, seq from trace_step where trace_id = …` returns them with seq 0, 1, and `model`/`tokens_in` set on the first.
- [ ] **Step 2:** Run `uv run pytest tests/test_traces.py -v`. Expected: FAIL.
- [ ] **Step 3:** Implement. `ensure_release`: `insert … on conflict (git_commit, image_digest) do nothing returning id`, then `select` if nothing returned. Insert steps with `executemany`, `output` as `psycopg.types.json.Jsonb`.
- [ ] **Step 4:** Run the full check. Expected: all pass.
- [ ] **Step 5:** `git add api/src/bloom/traces.py api/tests/test_traces.py && git commit -m "Add a small trace writer for releases, traces and their steps"`

### Task 5: Settings, dev user and the meal routes

**Files:**
- Modify: `api/src/bloom/settings.py` (add `dev_routes: bool = False`, `openai_endpoint: str | None = None`, `openai_deployment: str = "gpt-4.1-mini"`)
- Create: `api/src/bloom/meal_routes.py`
- Modify: `api/src/bloom/main.py` (`create_app(settings: Settings | None = None, parser: MealParser | None = None)`; include the router only when `settings.dev_routes`; default parser = `AzureMealParser` when `openai_endpoint` is set, else `FakeMealParser`)
- Modify: `AGENTS.md` (one line under Develop: `BLOOM_DEV_ROUTES=true` turns on `/meals` and `/dev/meal` locally, off everywhere else until sign-in exists)
- Test: `api/tests/test_meal_routes.py`

**Interfaces:**
- Consumes: Tasks 2–4.
- Produces:
  - `meal_router(settings: Settings, pool: AsyncConnectionPool, parser: MealParser, catalog: Mapping[str, FoodItem]) -> APIRouter`
  - `DEV_SUBJECT = "dev-local"`: the dev user is upserted lazily on the first request (not at startup, so `/health` stays database-free); release id and user id cached after the first lookup.
  - `POST /meals/parse` body `{"text": str (1–500 chars), "lang": "en" | "nl" = "en"}` → 200 `{"card": MealCard, "trace_id": UUID}`. Trace kind `log`, policy `meal-parse-v1`, steps: `parse` (model, tokens, cost, duration; output = list of `{catalog_id, amount_given: bool}`, no words), `match` (output = `{matched: [ids], unknown: count}`), `amounts` (output = `[{catalog_id, grams, amount_source}]`), `line` (output = `{rule}`).
  - `POST /meals` body `{"occurred_at": datetime | None, "trace_id": UUID | None, "items": [{"catalog_id": str | None, "name": str | None, "grams": float | None, "amount_source": AmountSource}]}` (1–30 items; extra fields ignored) → 201 `{"id": UUID, "items": [CardItem]}` with kcal/protein recomputed. `occurred_at` defaults to now.
  - `ParserError` → 503 `{"detail": "parser_unavailable"}`.

- [ ] **Step 1: Write failing tests** (client built with `Settings(database_url=…, dev_routes=True)` and `FakeMealParser()` unless stated):
  - `test_meal_routes_are_off_by_default`: default settings → `POST /meals/parse` is 404.
  - `test_parse_returns_a_card_and_a_trace`: `"pasta with chicken and a yoghurt"` → 200, 3 items, trace row exists with kind `log` and 4 steps; no step's `output` (as text) contains `"with"` or `"\"chicken\""` (the user's own word for `chicken_breast`): outputs hold catalog ids and numbers only.
  - `test_parse_without_food_gives_an_empty_card`: `"hello there"` → 200, `items == []`, `line is None`.
  - `test_parser_failure_is_503_and_saves_nothing`: a parser whose `parse` raises `ParserError` → 503 `{"detail": "parser_unavailable"}`, trace count unchanged.
  - `test_confirm_recomputes_numbers`: items `[{"catalog_id": "pasta", "grams": 80, "amount_source": "assumed", "kcal": 1}]` → 201, saved payload kcal 285, `log_entry.kind == "meal"`.
  - `test_confirm_rejects_unknown_catalog_id`: `catalog_id "unicorn_steak"` → 422.
  - `test_confirm_needs_grams_for_known_food`: pasta with `grams None` → 422.
  - `test_unknown_food_keeps_only_its_name`: `{"catalog_id": None, "name": "  " + "k"*80, …}` → 201, stored name is 60 `k`s; `name "   "` → 422.
  - `test_confirm_does_not_store_the_sentence`: after parse + confirm, the saved `payload` has no key other than `items`, and items carry `name` only when `catalog_id` is null.
- [ ] **Step 2:** Run `uv run pytest tests/test_meal_routes.py -v`. Expected: FAIL.
- [ ] **Step 3:** Implement the router and wire it into `create_app`. Stored payload model `MealPayload(items: list[StoredItem])` with `StoredItem(catalog_id, name, grams, kcal, protein_g, amount_source)`, validated before insert.
- [ ] **Step 4:** Run the full check. Expected: all pass.
- [ ] **Step 5:** `git add AGENTS.md api/src/bloom api/tests && git commit -m "Add the meal parse and confirm routes behind the dev setting"`

### Task 6: Dev test page

**Files:**
- Create: `api/src/bloom/static/dev_meal.html`
- Modify: `api/src/bloom/meal_routes.py` (`GET /dev/meal` returns the file as HTML)
- Test: `api/tests/test_meal_routes.py`

**Interfaces:**
- Consumes: the two routes from Task 5.

- [ ] **Step 1: Write failing test** `test_dev_page_is_served`: with `dev_routes=True`, `GET /dev/meal` is 200, `text/html`, contains `"/meals/parse"`; with defaults it is 404.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Write the page: plain HTML + vanilla JS, no build step, no styling beyond defaults. Text box + language select → card (title, line, "Show foods and amounts" toggle with small · normal · big buttons and a grams field per item, unknown foods with their 3 suggestions and "save without numbers") → Save posts to `/meals` and shows "Saved". On 503 show "Bloom can't read that right now, try again in a moment." Changing an amount sets `amount_source` to `edited`.
- [ ] **Step 4:** Run the full check, then by hand: `BLOOM_DEV_ROUTES=true uv run uvicorn bloom.main:app` with `BLOOM_DATABASE_URL=postgresql://bloom@127.0.0.1:5432/bloom`, open `http://127.0.0.1:8000/dev/meal`, log "pasta with chicken and a yoghurt", change pasta to big, save. Expected: "Saved", and `select kind, payload from log_entry` shows the meal.
- [ ] **Step 5:** `git add api/src/bloom/static api/src/bloom/meal_routes.py api/tests/test_meal_routes.py && git commit -m "Add a dev page to try food logging by hand"`
