# Meal logging by barcode (UC4) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A student scans a packaged product in the Food tab (or types its number), and the usual meal card opens with the product and its Open Food Facts label numbers, ready to correct and save.

**Architecture:** Pure code first: `barcode.py` checks and normalises codes, and `product_lookup.py` turns an Open Food Facts answer into a `Product` (`off` calls the API with `httpx`, `fake` reads a fixture). Migration `007_product.sql` adds a shared `product` cache, read and written by `product_store.py`. Meal items get a third kind (`barcode`), whose numbers `stored_item` works out from the cached row. `POST /meals/barcode` ties these together and stores a `meal-barcode-v1` trace. In the browser, `web/barcode.js` runs a live viewfinder sheet on `BarcodeDetector` (native, or the vendored `barcode-detector` polyfill) with a typed-number field, and opens the card through `meal-card.js`.

**Tech Stack:** FastAPI, Pydantic v2, httpx, psycopg 3 async, Postgres 17; plain ES modules in `web/`; `barcode-detector` (MIT, zxing-wasm) vendored; pytest with the `bloom_test` database.

**Spec:** `docs/superpowers/specs/2026-11-26-barcode-scan-design.md`

## Global Constraints

- Branch `feat/barcode`, made from `feat/goals`. Never edit an applied migration; this plan adds `007_product.sql`.
- `BLOOM_BARCODE_LOOKUP=fake|off`, default `fake`. No test reaches the real Open Food Facts; `OffLookup` tests use `httpx.MockTransport`.
- `BLOOM_OFF_USER_AGENT` default `Bloom/1.0 (student project)`; no personal details in the default.
- kcal and protein are always worked out on the server from the `product` row; numbers sent by the browser are never used.
- Camera frames never leave the device; only the barcode number is sent. No CDN at runtime: the library and its `.wasm` are served from `web/vendor/`.
- Open Food Facts is called only by the server: 5 s timeout, no retry. Found products are cached 30 days; not-found products are not stored.
- Card details say "Product data: Open Food Facts (ODbL)". Product numbers only inside the details, never on the card face.
- Copy (exact): not found → "Bloom doesn't know this product yet. You can type what it was."; lookup down → "Bloom can't look that up right now, try again in a moment."; no camera → "The camera isn't available here. You can type the number under the barcode."; bad typed code → "That number doesn't look right"; viewfinder → "Point at the barcode"; waiting → "Looking it up…".
- Code, comments and identifiers in English. Commit messages as written here, with no attribution lines.
- Verification for every task: `cd api && uv run ruff check && uv run ruff format --check && uv run mypy src tests` plus the task's tests, with `BLOOM_DATABASE_URL=postgresql://bloom@127.0.0.1:5432/bloom`.

## Review Focus

1. **A UPC-A scanned on one phone and an EAN-13 on another for the same product** (`012345678905` vs `0012345678905`): one `product` row and one cache hit. Test in Task 1 (normalising) and Task 5 (second lookup is `cache`).
2. **A product with kJ only, or with absurd values** (kcal 3700 per 100 g, a 9 kg serving): kcal from kJ / 4.184, absurd values treated as missing, so a missing kcal becomes the 404 "type what it was" path, never a card with nonsense. Tests in Task 2 and Task 5.
3. **A saved product meal corrected later after its cached row refreshed**: `PUT /meals/{id}` with the barcode recomputes from the current row and does not 422. A barcode with no row (never looked up) does 422. Test in Task 4.
4. **Open Food Facts down while a stale row exists**: the stale row is used (`stale: true` in the trace), not a 503. Test in Task 5.
5. **The scanner closed mid-scan** (Cancel, Escape, back gesture, or a code read): every camera track is stopped, so the camera light goes off. Checked by hand in Task 6 (no JS test runner in the project).

---

### Task 1: Barcode codes (`barcode.py`)

**Files:**
- Create: `api/src/bloom/barcode.py`
- Test: `api/tests/test_barcode.py`

**Interfaces:**
- Produces:
  - `def gtin_ok(code: str) -> bool`: digits only, length 8, 12, 13 or 14, valid GS1 check digit (mod 10, weights 3/1 from the right, excluding the check digit).
  - `def upce_to_upca(code: str) -> str | None`: expands an 8-digit UPC-E (number system 0 or 1) to 12-digit UPC-A, or `None` when it isn't valid UPC-E.
  - `def normalise(code: str) -> str | None`: strips spaces; a UPC-A (12) becomes EAN-13 with a leading `0`; an 8-digit code that is a valid EAN-8 stays as is; else, if it expands as UPC-E to a valid UPC-A, it becomes that EAN-13; a 14-digit GTIN starting with `0` becomes its last 13. `None` when the code isn't valid.

- [ ] **Step 1: Write failing tests**: `test_gtin_ok` (`5411188112709` True, `5411188112708` False, `96385074` True EAN-8, `12a4567890128` False, `123` False), `test_upca_becomes_ean13` (`normalise("012345678905") == "0012345678905"`), `test_upce_expands` (`upce_to_upca("04252614") == "042100005264"` and `normalise` of an 8-digit code that fails EAN-8 but expands gives the 13-digit form), `test_gtin14_with_leading_zero` (`normalise("05411188112709") == "5411188112709"`), `test_bad_codes_are_none` (wrong check digit, letters, 9 digits).
- [ ] **Step 2: Run** `uv run pytest tests/test_barcode.py -q`. Expected: FAIL (import error).
- [ ] **Step 3: Implement** the three functions in `api/src/bloom/barcode.py`.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Check and normalise product barcodes"`

### Task 2: Product lookup (`product_lookup.py`) and settings

**Files:**
- Create: `api/src/bloom/product_lookup.py`, `api/src/bloom/data/fake_products.json`
- Modify: `api/src/bloom/settings.py` (add `barcode_lookup: Literal["fake", "off"] = "fake"` and `off_user_agent: str = "Bloom/1.0 (student project)"`, with a comment line each like the other readers), `api/src/bloom/main.py` (`create_app(..., product_lookup: ProductLookup | None = None)`; `app.state.product_lookup = product_lookup or (OffLookup(settings.off_user_agent) if settings.barcode_lookup == "off" else FakeLookup())`), `compose.yaml` (`BLOOM_BARCODE_LOOKUP: ${BLOOM_BARCODE_LOOKUP:-fake}` beside `BLOOM_PHOTO_PARSER`)
- Test: `api/tests/test_product_lookup.py`

**Interfaces:**
- Produces:
  - `class Product(BaseModel)`: `barcode: str`, `name: str`, `brand: str | None`, `kcal_100g: float | None`, `protein_g_100g`, `carbs_g_100g`, `fat_g_100g`, `fibre_g_100g`, `sugars_g_100g`, `salt_g_100g` (all `float | None`), `serving_g: float | None`, `package_g: float | None`, `source: str = "openfoodfacts"`.
  - `class LookupResult(BaseModel)`: `product: Product | None` (`None` = not found), `duration_ms: int`.
  - `class ProductLookupError(Exception)`: the lookup could not be reached, timed out or answered 5xx.
  - `class ProductLookup(Protocol)`: `kind: str`; `async def lookup(self, barcode: str, lang: Lang) -> LookupResult`.
  - `def product_from_off(barcode: str, data: Mapping[str, Any], lang: Lang) -> Product | None`: `None` when `status` isn't 1 or there is no name.
  - `class OffLookup` (`kind = "openfoodfacts"`): `__init__(self, user_agent: str, transport: httpx.AsyncBaseTransport | None = None)`.
  - `class FakeLookup` (`kind = "fake"`): reads `api/src/bloom/data/fake_products.json` (shipped with the app, so local work without internet also scans). Five entries, keyed by normalised barcode: complete (`5411188112709`, "Alpro Soya Plain", brand "Alpro", kcal 39, protein 3.0, serving 250, package 1000), no serving (`8710398500366`, package 400), kJ only (`5400141000016`, `energy-kj_100g` 1600), no kcal and no kJ (`5410041001204`, name "Mystery crackers"), and anything else not found.
- Constants: `URL = "https://world.openfoodfacts.org/api/v2/product/{code}.json"`, `FIELDS = "code,product_name,product_name_en,product_name_nl,brands,nutriments,serving_quantity,product_quantity"`, `TIMEOUT_S = 5.0`, `MAX_KCAL_100G = 900`, `MAX_SERVING_G = 2000`.
- Reading rules (`product_from_off`): name = `product_name_<lang>`, then `product_name`, stripped, at most 80 characters; brand = first of the comma-separated `brands`, stripped; kcal = `energy-kcal_100g`, else `energy-kj_100g / 4.184` rounded to 1 decimal; nutrient keys `proteins_100g`, `carbohydrates_100g`, `fat_100g`, `fiber_100g`, `sugars_100g`, `salt_100g`; any value that is not a number, is negative, kcal above 900, or another nutrient above 100 g per 100 g becomes `None`; `serving_quantity` and `product_quantity` (numbers or numeric strings) above 2000 g or ≤ 0 become `None`.
- `FakeLookup` stores the raw fixture in the Open Food Facts answer shape and runs it through `product_from_off`, so both share the reading rules.

- [ ] **Step 1: Write failing tests**: `test_reads_a_complete_answer` (name, brand "Alpro", kcal 39.0, serving 250.0), `test_prefers_the_name_in_the_users_language` (`product_name_nl` used for `lang="nl"`), `test_kj_becomes_kcal` (1600 kJ → 382.4), `test_absurd_values_are_dropped` (kcal 3700 → `None`; serving "9000" → `None`; protein -1 → `None`), `test_status_0_is_not_found`, `test_off_lookup_sends_the_url_fields_and_user_agent` (MockTransport asserts path `/api/v2/product/5411188112709.json`, `fields` query equal to `FIELDS`, `User-Agent` header equal to the setting), `test_off_lookup_404_is_not_found` (Open Food Facts answers 404 with `{"status": 0}` → `product is None`), `test_off_lookup_5xx_and_timeout_raise` (500 and `httpx.ReadTimeout` both raise `ProductLookupError`), `test_fake_lookup_knows_its_five_cases`.
- [ ] **Step 2: Run** `uv run pytest tests/test_product_lookup.py -q`. Expected: FAIL (import error).
- [ ] **Step 3: Implement** `product_lookup.py`, the fixture, the settings and the `create_app` wiring.
- [ ] **Step 4: Run** the same command, then the full suite. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Look products up in Open Food Facts, with a fake lookup for tests"`

### Task 3: Product cache (`007_product.sql`, `product_store.py`)

**Files:**
- Create: `api/src/bloom/migrations/007_product.sql` (the table in the spec, verbatim, plus `check (kcal_100g >= 0)`), `api/src/bloom/product_store.py`
- Test: `api/tests/test_product_store.py`, `api/tests/test_migrate.py`

**Interfaces:**
- Consumes: `Product` (Task 2).
- Produces:
  - `FRESH_FOR = timedelta(days=30)`
  - `class CachedProduct(BaseModel)`: `product: Product`, `fetched_at: datetime`; `def fresh(self, now: datetime) -> bool`.
  - `async def read_products(conn: psycopg.AsyncConnection, barcodes: Sequence[str]) -> dict[str, CachedProduct]`: one query (`where barcode = any(%s)`).
  - `async def save_product(conn: psycopg.AsyncConnection, product: Product) -> None`: upsert on `barcode`, sets every column and `fetched_at = now()`. Only products with `kcal_100g` are saved (the caller checks; the column is `not null`).

- [ ] **Step 1: Write failing tests**: in `test_migrate.py`, `test_product_table_exists` (insert with a 13-digit barcode works; barcode `"abc"` violates the check). In `test_product_store.py`: `test_save_then_read` (round trip equals), `test_save_twice_updates` (second save with a new name replaces it and moves `fetched_at`), `test_fresh_is_30_days` (`fetched_at` 29 days ago fresh, 31 days ago not), `test_read_missing_is_absent`.
- [ ] **Step 2: Run** `uv run pytest tests/test_product_store.py tests/test_migrate.py -q`. Expected: FAIL.
- [ ] **Step 3: Implement** the migration and `product_store.py`.
- [ ] **Step 4: Run** the same command, then the full suite. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Keep looked-up products in a shared cache table"`

### Task 4: Products as meal items

**Files:**
- Modify: `api/src/bloom/meal_card.py`, `api/src/bloom/meal_routes.py` (`stored_item`, `confirm_meal`, `update_meal`, `listed_item`, `list_meals`)
- Test: `api/tests/test_meal_card.py`, `api/tests/test_meal_routes.py`

**Interfaces:**
- Consumes: `Product` (Task 2), `read_products`, `save_product` (Task 3).
- Produces:
  - `CardItem`, `ConfirmItem`, `StoredItem` gain `barcode: str | None = None`; `CardItem` gains `source: str | None = None`. `ListedItem` inherits `barcode`.
  - `AmountRule = Literal["serving", "package", "100g"]`; `PACKAGE_MAX_G = 250`.
  - In `meal_card.py`: `def product_amount(product: Product) -> tuple[float, AmountRule]` (serving if known; else package if ≤ 250 g; else 100 g), `def product_nutrition(product: Product, grams: float) -> tuple[float, float | None]` (kcal rounded to a whole number, protein to 1 decimal or `None` when unknown), `def product_name(product: Product) -> str` (`"Name (Brand)"`, or the name alone), `def product_card(product: Product, lang: Lang) -> tuple[MealCard, AmountRule]` (title `product_name`, one item with `catalog_id=None`, `barcode`, `grams`, `amount_source="assumed"`, kcal and protein, `portion_g` = rounded grams from `product_amount`, `source="Open Food Facts (ODbL)"`; the line is `protein` when the item's protein ≥ `PROTEIN_LINE_G`, otherwise none).
  - In `meal_routes.py`: `stored_item(item: ConfirmItem, catalog: Mapping[str, FoodItem], products: Mapping[str, Product]) -> StoredItem`; `async def products_for(conn, items: Sequence[ConfirmItem]) -> dict[str, Product]` reads the barcodes of the request (normalised with `barcode.normalise`) in one query. `confirm_meal` and `update_meal` open the connection first, call `products_for`, then `stored_item`.
- Rules in `stored_item`: an item with `barcode` and `catalog_id` → 422 `"an item is either a catalog food or a product"`; a barcode that doesn't normalise or has no row → 422 `"unknown product <code>"`; no grams → 422 `"<code> needs grams"`; else numbers from `product_nutrition`, `name=None`.
- `listed_item(item, catalog, products)`: a product's `display_name` is `product_name`, `portion_g` its `product_amount` grams; a product whose row has gone shows `item.barcode`. `list_meals` reads the products of the listed meals in one query.

- [ ] **Step 1: Write failing tests**: in `test_meal_card.py`, `test_product_amount_rules` (serving 30 → (30, "serving"); no serving and package 200 → (200, "package"); package 400 → (100, "100g")), `test_product_card` (title "Alpro Soya Plain (Alpro)", one item with the barcode, 250 g, kcal 98, `amount_source` "assumed", `source` set). In `test_meal_routes.py` (seed a row with `save_product` through a sync helper): `test_confirm_product_recomputes_numbers` (browser sends kcal 1 → stored kcal from the row), `test_confirm_rejects_unknown_product`, `test_confirm_rejects_catalog_and_barcode_together`, `test_product_needs_grams`, `test_list_shows_product_name_and_portion`, `test_update_product_meal_uses_the_current_row` (save at 250 g, change the row's kcal with `save_product`, `PUT` at 125 g → the new row's kcal), `test_old_meals_without_barcode_still_list` (insert a payload JSON without the `barcode` key; `GET /meals` lists it).
- [ ] **Step 2: Run** `uv run pytest tests/test_meal_card.py tests/test_meal_routes.py -q`. Expected: FAIL.
- [ ] **Step 3: Implement** the card helpers and the route changes. Keep `photo_routes.py` and `/meals/parse` unchanged except where `stored_item`'s new parameter has to be passed.
- [ ] **Step 4: Run** the same command, then the full suite (the photo and goal tests read meals too). Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Save packaged products in meals, with numbers from the product table"`

### Task 5: `POST /meals/barcode` and its trace

**Files:**
- Create: `api/src/bloom/barcode_routes.py`
- Modify: `api/src/bloom/meal_trace.py` (`BARCODE_POLICY_VERSION = "meal-barcode-v1"`; `LogStepName` adds `"lookup"` and `"card"`), `api/src/bloom/main.py` (`include_router(barcode_router)` after `photo_router`), `infra/app.bicep` (`{ name: 'BLOOM_BARCODE_LOOKUP', value: 'off' }` beside `BLOOM_PHOTO_PARSER`)
- Test: `api/tests/test_barcode_routes.py`

**Interfaces:**
- Consumes: `normalise` (Task 1), `ProductLookup`, `ProductLookupError` (Task 2), `read_products`, `save_product`, `CachedProduct.fresh` (Task 3), `product_card` (Task 4), `ParseResponse` from `meal_routes`.
- Produces: `class BarcodeRequest(BaseModel)`: `code: str = Field(min_length=8, max_length=14, pattern=r"^[0-9]+$")`, `lang: Lang = "en"`. Route `POST /meals/barcode` → `ParseResponse`; responses 404 `{"detail": {"name": str | None}}`, 422, 503.
- Flow: normalise (422 `"not a valid barcode"`); read the row; fresh → use it (`from: "cache"`). Otherwise `lookup`; on `ProductLookupError` use a stale row if any (`from: "cache", stale: true`), else 503 `"Bloom can't look that up right now"`. Found with kcal → `save_product`, card. Found without kcal, or not found → trace, then 404 with `{"name": <name or None>}`.
- Trace steps (`save_log_trace(..., policy_version=BARCODE_POLICY_VERSION)`): `lookup` (summary `"Found in the cache"`, `"Found in Open Food Facts"`, `"Not found"` or `"Found, but without kcal"`; detail `{"barcode", "from": "cache"|<lookup.kind>, "found": bool, "stale": bool}`, `duration_ms` from the lookup or 0), and on a card `card` (summary `"<grams> g by the <rule> rule"`; detail `{"barcode", "grams", "kcal", "protein_g", "rule"}`).

- [ ] **Step 1: Write failing tests** (client built like `tests/test_photo_routes.py`, with a `CountingLookup` wrapping `FakeLookup` that counts calls and can be set to raise): `test_barcode_route_needs_a_token`, `test_found_product_gives_a_card_and_a_trace` (card title, `trace.policy_version == "meal-barcode-v1"`, steps `["lookup", "card"]`, `from == "fake"`), `test_second_scan_uses_the_cache` (UPC-A then its EAN-13 form: one lookup call, second trace `from == "cache"`), `test_stale_row_is_refreshed` (set `fetched_at` 31 days back: lookup called again), `test_stale_row_used_when_lookup_is_down` (200, `stale: true`), `test_lookup_down_without_a_row_is_503`, `test_not_found_is_404_with_no_name` and `test_no_kcal_is_404_with_the_name` (`detail == {"name": "Mystery crackers"}`, and no `product` row stored), `test_kj_only_product_gets_a_card` (kcal from kJ), `test_bad_codes_are_422` (`"5411188112708"`, `"12ab"`), `test_scanned_meal_saves_and_lists` (`POST /meals` with the card's item and `trace_id` → 201; `GET /meals` shows "Alpro Soya Plain (Alpro)").
- [ ] **Step 2: Run** `uv run pytest tests/test_barcode_routes.py -q`. Expected: FAIL.
- [ ] **Step 3: Implement** the route, the trace constants, the router wiring and the Bicep setting. Run `az bicep lint --file infra/main.bicep`.
- [ ] **Step 4: Run** the same command, then the full suite. Expected: PASS; lint clean.
- [ ] **Step 5: Commit** `git commit -m "Add POST /meals/barcode: a barcode becomes the confirm card"`

### Task 6: The scanner in the Food tab

**Files:**
- Create: `web/barcode.js`, `web/vendor/barcode-detector/` (the polyfill's ES module build and its `zxing_reader.wasm`), `web/vendor/README.md` (library, exact version, licence, source URL, how to update)
- Modify: `web/meal-card.js` (`openBarcodeCard`; `withRates` and `payload` handle `barcode`; the details show `item.source` as "Product data: Open Food Facts (ODbL)"), `web/food.js` (button wiring; not-found fills and focuses the text box), `web/index.html` (the "Scan a barcode" button next to "Add a photo"; a `<dialog id="barcode-dialog" class="sheet barcode-sheet" aria-labelledby="barcode-title">`), `web/meal-card.css` or a new `web/barcode.css` linked from `index.html`

**Interfaces:**
- Consumes: `POST /meals/barcode` (Task 5); `openDialog` pattern from `web/app.js`; `post` from `web/api.js` (its error carries `status` and `detail`).
- Produces:
  - `web/barcode.js`: `export function gtinOk(code)` (same rule as `barcode.gtin_ok`), `export async function openScanner({ opener, onCode })`: opens the sheet, calls `onCode(code)` once with a code read twice in a row or typed and checked, and stops every camera track whenever the sheet closes.
  - `web/meal-card.js`: `export function openBarcodeCard({ code, container, onSaved, onNotFound })`: waiting "Looking it up…", `post('/meals/barcode', { code, lang: 'en' }, 10000)`; on 404 it closes the card and calls `onNotFound(error.detail?.name ?? null)`; 503 shows the lookup-down copy.
- Reader choice: `'BarcodeDetector' in window` and `(await BarcodeDetector.getSupportedFormats()).includes('ean_13')` → native; otherwise `await import('./vendor/barcode-detector/…')` with the wasm location set to `web/vendor/barcode-detector/` (the library's `setZXingModuleOverrides({ locateFile })`). Formats `['ean_13', 'ean_8', 'upc_a', 'upc_e']`. Detect on a timer every 200 ms, not every frame.
- Camera: `getUserMedia({ video: { facingMode: 'environment' } })`. On any failure, or without `navigator.mediaDevices` (no secure context), hide the video and show the no-camera line above the typed field.
- On a read: stop the tracks, `navigator.vibrate?.(60)`, close the sheet, then `onCode`.
- `withRates`: an item is known when `(item.catalog_id || item.barcode) && item.grams > 0 && item.kcal !== null`. `payload`: `barcode: item.barcode ?? null`, and grams kept when `catalog_id || barcode`.
- Without the API the button is disabled, exactly like the photo button (`updateMealForm`).

- [ ] **Step 1: Vendor the library**: add `barcode-detector` (pin an exact version released at least two weeks ago) and its wasm into `web/vendor/barcode-detector/`, and write `web/vendor/README.md`. Check that it is served: `curl -I http://localhost:8000/app/vendor/barcode-detector/zxing_reader.wasm` answers 200 with `application/wasm` (add the media type to the static route if it doesn't).
- [ ] **Step 2: Build** `barcode.js`, the dialog markup and styles, `openBarcodeCard`, the `withRates`/`payload` changes and the `food.js` wiring, with the exact copy from Global Constraints.
- [ ] **Step 3: Check by hand on `http://localhost:8000/app/`** (API in Docker with `BLOOM_BARCODE_LOOKUP=fake`, then once with `off`): type `5411188112709` → card "Alpro Soya Plain (Alpro)", 250 g, save, appears in today's list, edit to 125 g and save; type `5411188112708` → "That number doesn't look right"; type `5410041001204` → sheet closes, the text box holds "Mystery crackers" and has focus; with `off`, scan a real product with the laptop camera; deny the camera permission → only the typed field with the no-camera line; Cancel, Escape and a successful read each turn the camera light off; Firefox (polyfill path) and Chrome (native or polyfill) both read a code; keyboard only: open, type, submit, close.
- [ ] **Step 4: Run** the full API verification (Task 4 and 5 tests still pass; the web app has no test runner).
- [ ] **Step 5: Commit** `git commit -m "Scan a barcode in the Food tab, with a typed number as fallback"`

### Task 7: Documentation and the hand check for the report

**Files:**
- Modify: `AGENTS.md` (a "Barcode logging" paragraph after "Photo logging": `POST /meals/barcode {code, lang}`, `BLOOM_BARCODE_LOOKUP=fake|off`, `BLOOM_OFF_USER_AGENT`, the `product` cache and its 30 days, ODbL, camera needs `https` or `localhost`), `web/README.md` (the scanner and `web/vendor/`)
- Create: `api/evals/results/<date>-barcode-hand-check.md`

- [ ] **Step 1: Write the docs** above.
- [ ] **Step 2: Hand check (Ada)**: on the deployed app (after the PR is merged and deployed) or on `localhost` with `BLOOM_BARCODE_LOOKUP=off`, scan about 10 products from home. Record per product: found, had kcal, had a serving size, the amount rule used, and whether the name was right. Write the counts and the list in the results file with the commit (`git rev-parse HEAD`).
- [ ] **Step 3: Run** the full verification from AGENTS.md (ruff, format, mypy, pytest; `docker compose up -d --build`, then `/health`, `/ready`, `/version`).
- [ ] **Step 4: Commit** `git commit -m "Document barcode logging and record the hand check"`
