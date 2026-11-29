# Meal logging by barcode (UC4): design

Date: 26 Nov 2026 · Owner: Ada · Status: approved by Ada (26 Nov 2026)
Branch: `feat/barcode`, started from `feat/goals` (PR #33), the newest branch, which already holds the Food
tab, the photo button and the meal card.

## Why

UC4 in Alex's flow design (`diagrams/flows.js`) has three ways into one meal card: text, photo and barcode.
Text (PR #22) and photo (PR #23) work. Barcode is the last one. The proposal promises it, and Ada decided
on 24 Nov that no use case is dropped before 6 Dec.

Packaged food is where the generic catalog (about 150 NEVO foods) fits worst: a protein bar, a branded
yoghurt or a ready meal matches no catalog food most of the time. Ada (26 Nov): "I don't want it to depend
only on the foods we already have, because it's not gonna match 90% of the time." So a scanned product keeps
**its own label numbers** from Open Food Facts. It is not mapped to the closest generic food.

## Goals

- A "Scan a barcode" button in the Food tab opens a live camera viewfinder. When a barcode is read, the
  usual meal card opens with the product, its amount and its label numbers. Nothing is saved until Save is
  pressed.
- It works on Android Chrome (the browser's own `BarcodeDetector`) and on iPhone Safari and desktop browsers
  (a library copied into `web/`). The same code reads frames on both.
- A "type the number" field is always in the scanner, for a damaged barcode, a denied camera or a laptop
  without a camera.
- The server looks the product up in Open Food Facts and keeps it in a shared `product` table. kcal and
  protein are always worked out on the server from that table, never taken from the browser.
- Every barcode lookup stores a `log` trace (policy `meal-barcode-v1`), like text and photo do.
- Saved product meals show up in today's list, can be corrected (`PUT /meals/{id}`) and removed, like any
  other meal.

## Non-goals

- Scanning from the chat. Only the Food tab has the scanner.
- More than one product per scan. One scan gives one item. The user can scan again for a second product.
  Adding a product to a meal already on the card is out of scope.
- Products counting toward food-group goals (UC5 "vegetables on 4 days"). `goal_count.py` reads the
  catalog's food group, and a product has none. Packaged products rarely are the vegetables or fruit those
  goals are about. Their kcal and protein do count wherever totals are used.
- The card's kind line ("plants") for products. The protein line uses the product's protein like any food.
- A formal evaluation set. A manual check of about 10 products Ada has at home is enough for the report
  (see Testing).
- Adding missing products to Open Food Facts from Bloom.
- Typing a missing product's label values into Bloom (Ada, 26 Nov: keep the text-box fallback for now; a
  "copy it from the label" form could come later).

## Anti-goals

- Camera frames never leave the device. Only the barcode number goes to the server.
- No Open Food Facts call from the browser. The server makes the call, so the numbers it saves come from a
  source it trusts, and the user's IP address is not sent to a third party.
- The product's numbers are not shown on the card face, only inside the details, like other foods (the 3 Nov
  rule: nothing that feels like counting).
- No CDN at runtime. The scanning library and its WebAssembly file are served from `web/`, like everything
  else in the app.

## Constraints

- Deadline 6 Dec 2026. UC7 and the report still need time, so this should take about 2 days.
- The camera (`getUserMedia`) only works in a secure context: `https://` (the Azure deploy) or
  `http://localhost`. Testing on a phone over the local network over plain `http://` will not open the
  camera. Test the camera on a laptop on `localhost` or on the deployed app. The typed field works anywhere.
- Open Food Facts asks for a `User-Agent` that names the app. It is sent as `Bloom/<version> (student
  project)` from a setting, `BLOOM_OFF_USER_AGENT`, so a contact can be added later without a code change.
  No personal details are in the default.
- Open Food Facts data is under the ODbL. The card's details say "Product data: Open Food Facts (ODbL)".
- No new Python dependency: `httpx` is already installed.
- Windows: the API runs in Docker. Tests use `BLOOM_DATABASE_URL=postgresql://bloom@127.0.0.1:5432/bloom`.

## Approaches considered

What a scanned product becomes (Ada chose **A**, 26 Nov):

- **A. Its own label numbers** (chosen). A new `product` table filled by the server from Open Food Facts,
  and a third item kind next to catalog foods and name-only foods. Accurate for packaged food, needs one
  migration.
- **B. The closest generic catalog food.** Reuses everything, but loses the brand and the label values, and
  most packaged products have no close catalog food.

How the barcode is read (Ada chose **1**, 26 Nov):

- **1. Live scan: the browser's `BarcodeDetector`, with a library as backup** (chosen). Feels like a real
  scanner on every device. Costs one library kept in `web/vendor/` and a viewfinder screen.
- **2. `BarcodeDetector` only, typing as the fallback.** No library, but iPhone users would type 13 digits.
- **3. A photo, decoded on the server.** Reuses the photo upload, works everywhere, but it is "snap, wait,
  try again" rather than a live scan, and blurry close-ups often fail.

## What the user sees

```
┌──────────────────────────────────────┐
│ What did you eat?                    │
│ [ pasta with salad...          ] [→] │
│ [Add a photo]  [Scan a barcode]      │  ← new button
└──────────────────────────────────────┘
               ↓
┌──────────────────────────────────────┐
│  ┌────────────────────────────────┐  │
│  │        camera picture          │  │
│  │      ┌──────────────┐          │  │
│  │      │  ║│║║│║│║║│  │  ← frame │  │
│  │      └──────────────┘          │  │
│  └────────────────────────────────┘  │
│  Point at the barcode                │
│  Or type the number: [__________] [→]│
│                            [Cancel]  │
└──────────────────────────────────────┘
               ↓  read (short vibration where supported)
   "Looking it up…" → the same meal card → correct → Save
```

- The scanner is a sheet over the Food tab, in the app's existing sheet style. Cancel, Escape and the
  Android back gesture close it and stop the camera.
- The back camera is asked for (`facingMode: "environment"`). If the camera is refused, missing or not
  allowed (no secure context), the sheet shows only the typed field, with a calm line: "The camera isn't
  available here. You can type the number under the barcode."
- When a code is read, the camera stops at once (the light goes off), the phone vibrates briefly if it can
  (`navigator.vibrate`), and the lookup starts. A code is accepted when the same value is read twice in a
  row, which avoids misreads.
- Card title: the product name with its brand, for example "Alpro Soya Plain (Alpro)". The amount control
  works as for catalog foods: small / normal / big around the product's serving, or grams.
- Product not found, or found without kcal per 100 g: "Bloom doesn't know this product yet. You can type
  what it was." The sheet closes and the text box gets focus. If the name is known but kcal is missing, the
  name is put in the text box.
- Errors use the existing calm copy. Open Food Facts down or too slow (503): "Bloom can't look that up right
  now, try again in a moment."
- Without the API (design preview) the button is disabled, like the photo button.

## In the browser

- New `web/barcode.js` with the sheet, the camera and the reader, and a few rules in an existing or new CSS
  file.
- The reader: if `'BarcodeDetector' in window` and `BarcodeDetector.getSupportedFormats()` includes
  `ean_13`, use it. Otherwise load the vendored polyfill. The builder's preferred library is
  `barcode-detector` (the BarcodeDetector polyfill built on `zxing-wasm`, MIT), so both paths call the same
  `detect(video)`. It is loaded lazily, only when the native reader is missing, with the WebAssembly file
  pointed at `web/vendor/` instead of its default CDN. A different library is fine if it meets the same rules
  (vendored, lazy, MIT or similar, iPhone Safari works). The exact version and licence go in
  `web/vendor/README.md`.
- Formats: EAN-13, EAN-8, UPC-A and UPC-E. Read about 5 frames per second, not every frame, to spare the
  battery.
- The typed field accepts digits only (`inputmode="numeric"`, 8 to 14 digits) and checks the check digit
  before sending, with "That number doesn't look right" when it fails.
- Then `POST /meals/barcode` and open the card through the same `openMealCard` path the text and photo use.

## The route: `POST /meals/barcode`

- Body `{ "code": "5411188112709", "lang": "en" }`. Needs a token, like every meal route. Returns the same
  `ParseResponse` (`card`, `trace_id`) as `/meals/parse` and `/meals/photo`.
- Checks: 8, 12, 13 or 14 digits with a valid GS1 check digit, otherwise 422. UPC-A (12) is stored as its
  13-digit EAN form (a leading 0), and UPC-E is expanded to UPC-A first, so one product has one key.
- Steps:
  1. Read the `product` table. A row younger than 30 days is used as is.
  2. Otherwise ask the lookup (below). A product found is upserted into `product`. A product not found is
     not stored, so a product added to Open Food Facts later is found next time.
  3. Not found, or no kcal per 100 g: answer 404 with `{ "name": <product name or null> }`, so the browser
     can show the "type what it was" line. A trace is still stored.
  4. Found: build a card with one product item and store the trace.
- Lookup failure (timeout after 5 s, network error, a 5xx from Open Food Facts): 503 with the calm message,
  as for a model failure. If a stale row (older than 30 days) exists, use it instead of failing.

## The lookup

- A `ProductLookup` protocol with `OffLookup` and `FakeLookup`, chosen by `BLOOM_BARCODE_LOOKUP=fake|off`.
  The default is `fake`, like the other readers, so tests and offline work make no network calls. The
  deployed app sets `off`.
- `OffLookup` calls
  `GET https://world.openfoodfacts.org/api/v2/product/{code}.json?fields=code,product_name,product_name_en,product_name_nl,brands,nutriments,serving_quantity,product_quantity`
  with `httpx`, a 5 s timeout, the `User-Agent` above and no retry.
- From the answer: the name (`product_name_<lang>`, then `product_name`), the first brand, and per 100 g
  `energy-kcal_100g`, `proteins_100g`, `carbohydrates_100g`, `fat_100g`, `fiber_100g`, `sugars_100g`,
  `salt_100g`. If `energy-kcal_100g` is missing but `energy-kj_100g` is there, kcal = kJ / 4.184. Also
  `serving_quantity` and `product_quantity` in grams when present. Values outside sane ranges (kcal above 900
  per 100 g, a negative value, a serving above 2000 g) are treated as missing.
- `FakeLookup` knows about five products from a small fixture: one complete, one without a serving size, one
  with only kJ, one without kcal, and one unknown code.

## Storage

Migration `007_product.sql` (`006` is goals):

```sql
create table product (
    barcode text primary key check (barcode ~ '^[0-9]{8,14}$'),
    name text not null,
    brand text,
    kcal_100g numeric not null,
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
```

- The table is shared by all users: it holds public product data and nothing about who scanned what. Who
  ate what lives in `log_entry` and the trace, as for other meals.
- The trace kind is already `log`, so no change to `trace_kind_check` is needed.

## The meal item

A meal item becomes one of three kinds: a catalog food (`catalog_id`), a **product** (`barcode`), or a name
only.

- `CardItem`, `ConfirmItem`, `StoredItem` and `ListedItem` get `barcode: str | None = None`. Old saved meals
  have no `barcode` key in their JSON payload. The default `None` reads them unchanged, so `log_entry` needs
  no migration.
- `stored_item` in `meal_routes.py`: when `barcode` is set, read the row from `product` (422 if there is
  none), require grams, and work out kcal and protein from the row, exactly as for a catalog food. The
  browser's numbers are never used. An item with both `catalog_id` and `barcode` is a 422.
  `stored_item` then needs the products of the request, read in one query before the items are checked.
- `ListedItem.display_name` for a product is "name (brand)". Its `portion_g` is the serving, so the edit
  card offers small, normal and big as for catalog foods.
- The amount on a new card: the serving size if known (`amount_source = "assumed"`), else the whole package
  if it is 250 g or less, else 100 g. Small / normal / big are 0.5×, 1× and 1.5× the serving, as for catalog
  foods.
- `CardItem` gets `source: str | None` so the details can say "Product data: Open Food Facts (ODbL)".

## Trace

`meal-barcode-v1`, stored with `save_log_trace` like the photo:

- `lookup`: where the product came from (`cache`, `openfoodfacts` or `fake`), found or not, whether the row
  was stale, how long the call took, and the barcode.
- `card`: the product's id and the grams chosen, kcal and protein, and which amount rule picked the grams
  (serving, package or 100 g).

The trace stores the barcode and product name, as the other meal traces store catalog ids. It is the user's
own trace, shown only to them (`GET /coach/traces/{id}`).

## Testing

- Unit: check-digit and UPC-E/UPC-A normalising (with known good and bad codes), reading an Open Food Facts
  answer (complete, kJ only, missing kcal, absurd values), the amount rule, `stored_item` with a product.
- Route tests with `FakeLookup` and the test database: found, cached, stale cache with lookup down, not
  found (404 with name and without), bad code (422), lookup down (503), then save, list, correct and remove a
  product meal.
- `OffLookup` against a mocked transport (`httpx.MockTransport`): the URL, the fields, the `User-Agent`,
  the timeout and a 5xx. No test reaches the real Open Food Facts.
- By hand, before the PR: scan about 10 products from Ada's kitchen on a phone (deployed app) and on a laptop
  on `localhost`, note how many were found and how many had a serving size. That number goes into the report
  next to the photo results.
- Verification as in AGENTS.md: ruff, format, mypy, pytest, and the container `/health` and `/ready`.

## Left to the builder

- The sheet's exact markup and styles, within the app's soft style (`soft.css`, `meal-card.css`).
- Which file holds the check-digit code, and whether the browser and server share a test list of codes.
- The fixture format for `FakeLookup`.
- Whether `getSupportedFormats()` is checked once per page load or per opening of the sheet.
