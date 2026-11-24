# Food Tab Logging Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Food tab logs real meals: a sentence or a cooked recipe becomes the confirm card, Save stores it,
and a Today list read from the server shows, removes and restores meals.

**Architecture:** Two new routes in `meal_routes.py` (`GET /meals`, `DELETE /meals/{id}`) next to the existing
parse and confirm routes. In the web app, a new `meal-card.js` renders the card for any entry point;
`food.js` owns the "What did you eat?" box, the Today list (Food tab and home diary) and the recipe button.

**Tech Stack:** FastAPI + psycopg (async) + pytest on Postgres; static ES modules in `web/` (no build step,
no JS test runner: the web tasks are verified in the browser).

**Spec:** `docs/superpowers/specs/2026-11-24-food-tab-logging-design.md`

## Global Constraints

- No calories or protein on the card summary or in the Today list; only inside the card's details.
- Nothing is saved without the confirm card (Save button).
- Recipes, recipe pages and the shopping list keep working, with or without the API.
- Someone else's meal looks exactly like a missing one (404), same rule as the trace route.
- Card language: `lang: "en"` (the app's copy is English).
- All code, comments and identifiers in English. Commit messages: no attribution lines.
- Windows: tests use `BLOOM_DATABASE_URL=postgresql://bloom@127.0.0.1:5432/bloom`; the API runs in Docker.

## Review Focus

1. A meal logged at 23:30 local time must appear in that day's list, not tomorrow's: the browser sends its
   own local midnight as an ISO string with offset. Test in Task 1 (`test_list_window_uses_the_given_offset`).
2. A card where every food is unknown and the user picks nothing: Save must still work (items saved by
   name only) and the Today list must show those names. Test in Task 1 (`test_list_shows_unknown_foods_by_name`).
3. An empty card ("No food found", zero items): Save must be hidden, because `POST /meals` rejects zero items.
   Checked in Task 3, step 4.
4. Double-clicking Save must not log the meal twice: disable Save while the request is in flight. Task 3.
5. Typing `0`, a negative number or more than 5000 g in a grams field must not reach the API (it answers
   422): ignore the change and keep the previous value. Task 3.

---

### Task 1: `GET /meals` reads a window of the user's meals

**Files:**
- Modify: `api/src/bloom/meal_routes.py`
- Test: `api/tests/test_meal_routes.py`

**Interfaces:**
- Produces: `GET /meals?from=<iso datetime>&to=<iso datetime>` → `200 MealList`

  ```python
  class ListedItem(StoredItem):
      display_name: str          # catalog name_en for catalog foods, the stored name otherwise

  class ListedMeal(BaseModel):
      id: UUID
      occurred_at: datetime
      items: list[ListedItem]

  class MealList(BaseModel):
      meals: list[ListedMeal]    # oldest first
  ```
- Rules: `from` and `to` required and timezone-aware (naive → 422); `to` must be after `from` and at most
  `MAX_WINDOW = timedelta(days=7)` later (else 422); only `kind = 'meal'` rows of the signed-in user with
  `from <= occurred_at < to`. A catalog id that has left the catalog falls back to the id as `display_name`.

- [ ] **Step 1: Write the failing tests** in `test_meal_routes.py`, reusing `client`, `auth` and a helper
  `save(c, headers, items, occurred_at)` that posts to `/meals`:
  - `test_list_needs_a_token`: `GET /meals?from=…&to=…` without headers → 401.
  - `test_list_returns_own_meals_in_the_window`: user A saves meals at `2026-11-24T08:00+01:00` and
    `2026-11-25T08:00+01:00`, user B saves one at `2026-11-24T09:00+01:00`; A asks
    `from=2026-11-24T00:00:00+01:00&to=2026-11-25T00:00:00+01:00` → exactly one meal, A's first, with
    `items[0].display_name == "Pasta"` (whatever `name_en` the catalog has for `pasta`; read it from the
    catalog rather than hard-coding if it differs).
  - `test_list_window_uses_the_given_offset`: a meal at `2026-11-24T23:30:00+01:00` is in the window
    `2026-11-24T00:00+01:00 … 2026-11-25T00:00+01:00` and not in `2026-11-25T00:00+01:00 … 2026-11-26T00:00+01:00`.
  - `test_list_shows_unknown_foods_by_name`: saved item `{"name": "kapsalon", "amount_source": "assumed"}`
    lists with `display_name == "kapsalon"`, `grams is None`, `kcal is None`.
  - `test_list_rejects_bad_windows`: `to` before `from` → 422; 8-day window → 422; `from=2026-11-24T00:00:00`
    (no offset) → 422.
  - `test_list_ignores_other_kinds`: insert a `kind='sport'` row for the user directly with psycopg (copy the
    insert from `test_sport_routes.py` or post to `/sport`) → not listed.

- [ ] **Step 2: Run and see them fail**

  Run: `cd api; $env:BLOOM_DATABASE_URL="postgresql://bloom@127.0.0.1:5432/bloom"; uv run pytest tests/test_meal_routes.py -k list -v`
  Expected: FAIL with 405 Method Not Allowed (no GET route yet).

- [ ] **Step 3: Implement `list_meals(request, user, from_: datetime = Query(alias="from"), to: datetime) -> MealList`**
  in `meal_routes.py`. One `select id, occurred_at, payload from log_entry where user_id = %s and kind = 'meal'
  and occurred_at >= %s and occurred_at < %s order by occurred_at`; parse each payload with `MealPayload`,
  then fill `display_name` from `state.catalog`.

- [ ] **Step 4: Run the tests and see them pass**

  Run: `uv run pytest tests/test_meal_routes.py -v`
  Expected: all PASS, old tests included.

- [ ] **Step 5: Lint, type check, commit**

  Run: `uv run ruff check; uv run ruff format --check; uv run mypy src tests` → clean.
  ```
  git add api/src/bloom/meal_routes.py api/tests/test_meal_routes.py
  git commit -m "Add GET /meals to read back a day of logged meals"
  ```

### Task 2: `DELETE /meals/{id}` removes one meal

**Files:**
- Modify: `api/src/bloom/meal_routes.py`
- Test: `api/tests/test_meal_routes.py`

**Interfaces:**
- Produces: `DELETE /meals/{meal_id}` → `204` (no body); `404` when the id is unknown, belongs to someone
  else, or is not a meal.
- The meal's parse trace is not deleted.

- [ ] **Step 1: Write the failing tests**
  - `test_delete_needs_a_token` → 401.
  - `test_delete_removes_own_meal`: save, delete → 204; `GET /meals` for that day no longer lists it; the
    `trace` row it pointed to still exists (`select count(*) from trace where id = %s` → 1).
  - `test_delete_hides_other_users_meals`: B deletes A's meal id → 404; A's meal is still listed.
  - `test_delete_unknown_id`: random uuid → 404.
  - `test_delete_leaves_other_kinds`: a `kind='sport'` row's id → 404 and the row still exists.

- [ ] **Step 2: Run and see them fail**

  Run: `uv run pytest tests/test_meal_routes.py -k delete -v`
  Expected: FAIL with 405.

- [ ] **Step 3: Implement `delete_meal(meal_id: UUID, request, user) -> Response`** with
  `delete from log_entry where id = %s and user_id = %s and kind = 'meal' returning id`; no row → 404
  `"unknown meal"`; else `Response(status_code=204)`. Decorator: `@router.delete("/meals/{meal_id}", status_code=204)`.

- [ ] **Step 4: Run the full API suite and see it pass**

  Run: `uv run pytest`
  Expected: all PASS.

- [ ] **Step 5: Lint, type check, commit**

  ```
  git add api/src/bloom/meal_routes.py api/tests/test_meal_routes.py
  git commit -m "Add DELETE /meals/{id} so a wrong log can be removed"
  ```

### Task 3: The meal card and the "What did you eat?" box

**Files:**
- Modify: `web/api.js` (add `get`, `del`)
- Create: `web/meal-card.js`
- Modify: `web/food.js`, `web/index.html` (Food view, line ~121), `web/style.css` or a new `web/meal-card.css`
  linked from `index.html`

**Interfaces:**
- Consumes: `POST /meals/parse {text, lang}` → `{card: {title, line, items: CardItem[]}, trace_id}`;
  `POST /meals {items, trace_id}` → `201 {id, items}` (see `meal_routes.py`, `meal_card.py`).
- Produces in `web/api.js`:
  - `export async function get(path, ms = 10000)` → parsed JSON; throws `Error('Bloom answered <status>')`
    like `post`.
  - `export async function del(path, ms = 10000)` → `undefined` on 204; throws otherwise.
  - `export function isOnline()` → `boolean`, true once `probe()` has returned true.
- Produces in `web/meal-card.js`:
  - `export async function openMealCard({ text, container, onSaved })`: parses `text`, renders the card into
    `container` (replacing its children), and on a successful Save calls `onSaved(savedMeal)` and clears the
    container. Throws nothing; errors render inside the card.

Card behaviour (spec, "The card"):
- Summary: `card.title` and `card.line` (skip the line when null). A `<details>` "Show foods and amounts".
- Catalog item: name, three buttons small / normal / big (`portion_g × 0.5 / 1 / 1.5`), a grams `<input type=number min=1 max=5000>`,
  and `≈ <kcal> kcal · <protein> g protein` computed as `item.kcal / item.grams × grams` (same for protein),
  rounded; any change sets `amount_source = "edited"`. Values `<= 0`, `> 5000` or non-numbers are ignored and
  the input is reset to the previous grams.
- Unknown item: `I don't know "<name>" yet. Is it one of these?` plus one button per suggestion (choosing one
  turns it into a catalog item with `grams = portion_g`, `amount_source = "edited"`, and kcal/protein left
  unknown until saved: show "≈ … after saving" instead of numbers), and the note "Otherwise saved by name."
- Save sends `{catalog_id, name (only when no catalog_id), grams (only with catalog_id), amount_source}` and
  `trace_id`; Save is disabled while the request runs. Cancel clears the container.
- Empty card (zero items): "I couldn't find a food in that. Try naming what was on the plate." No Save button.
- Errors: 503 → "Bloom can't read that right now, try again in a moment."; anything else → "Something went
  wrong. Your text is still here." The box keeps the typed text on any error.

Food tab box (in `food.js`, markup in `index.html` at the top of the Food view, before `#meal-list`):
- A `<form id="meal-form">` with a label "What did you eat?", a single-line input (`maxlength=500`) and a send
  button, then `<div id="meal-card" class="meal-card" hidden>`.
- When `isOnline()` is false: input and button disabled, note "Logging needs the Bloom server." (call
  `probe()` once when the Food view opens if not yet online, then enable).
- Submit with empty text → "Write what you ate first." and no request.

- [ ] **Step 1: Add `get`, `del`, `isOnline` to `web/api.js`.**
- [ ] **Step 2: Write `web/meal-card.js` per the behaviour above.**
- [ ] **Step 3: Add the box and card container to the Food view, wire it in `food.js`, style it in the
  existing Food look (cards, `primary` and `quiet-link` buttons).** For now `onSaved` shows "Saved to today." in a status line; Task 4 refreshes the list.
- [ ] **Step 4: Run the app and check by hand** (see "Running the app" at the end):
  - "pasta with chicken and a yoghurt" → card with 3 foods, a gentle line or none; sizes change the grams;
    details show kcal only inside; Save → status "Saved to today."
  - Check with PowerShell that it was stored: `docker compose exec db psql -U bloom -c "select kind, payload from log_entry order by created_at desc limit 1"`.
  - "kapsalon" → unknown-food suggestions; Save without picking works.
  - "asdf" → the empty-card message, no Save button.
  - Grams `0` and `9999` are refused and reset. Double-clicking Save stores one row.
  - Stop the API container: the box shows the server note after reload; recipes still open.
- [ ] **Step 5: Commit**
  ```
  git add web/api.js web/meal-card.js web/food.js web/index.html web/*.css
  git commit -m "Log a meal from the Food tab through the confirm card"
  ```

### Task 4: The Today list with Remove and Undo

**Files:**
- Modify: `web/food.js` (replace `refreshLogs`, `removeEntry`, the `sessionStorage` cooking-notes code)
- Modify: `web/index.html` only if the `#food-log` / `#diary-meals` containers need a heading change

**Interfaces:**
- Consumes: `GET /meals?from&to` → `{meals: [{id, occurred_at, items: [{display_name, …}]}]}` (Task 1),
  `DELETE /meals/{id}` (Task 2), `POST /meals` (for Undo), `get`, `del`, `post`, `isOnline` (Task 3).
- Produces in `food.js`: `async function loadToday()` that fetches today's window and renders both
  `#food-log` and `#diary-meals`; the `initFood` return value keeps `{ isSelected, refreshLogs }`, where
  `refreshLogs` now calls `loadToday`.

Behaviour:
- Window: local midnight today to local midnight tomorrow, sent as ISO strings **with the local offset**
  (build them from `Date` parts and `getTimezoneOffset()`, not `toISOString()`, which converts to UTC).
- Heading "Today" (Food tab) and "From your kitchen" (diary, as now). Each row: the item names joined with
  ", " (from `display_name`), the time ("8:05 AM", `toLocaleTimeString('en', {hour: 'numeric', minute: '2-digit'})`),
  and a quiet "Remove" button with `aria-label="Remove <names>"`. No calories.
- Remove → `DELETE`, the row disappears, status "Removed. Undo" with an Undo button for 8 seconds. Undo posts
  the removed meal's items back (`catalog_id`, `name` for unknown foods, `grams`, `amount_source`) with its
  `occurred_at`, then reloads the list.
- Empty day: the containers stay hidden (as today's code does).
- Offline: the containers stay hidden; nothing is read from `sessionStorage` any more. Delete the `logKey`
  storage code.
- After a Save in Task 3, `onSaved` calls `loadToday()`.

- [ ] **Step 1: Replace the cooking-notes code in `food.js` with `loadToday` and the Remove/Undo flow.**
- [ ] **Step 2: Check by hand:** log two meals → both listed under "Today" and in the home diary; reload →
  still there; Remove → gone, Undo → back with the same time; a meal logged yesterday (insert one with
  `occurred_at = now() - interval '1 day'` via psql) is not listed.
- [ ] **Step 3: Commit**
  ```
  git add web/food.js web/index.html
  git commit -m "Show today's meals from the server, with remove and undo"
  ```

### Task 5: "I made this" goes through the card; docs

**Files:**
- Modify: `web/food.js` (`showRecipe`: the `made` / `confirmation` / `save` / `undo` handlers)
- Modify: `web/README.md` (the "Useful food ideas" bullet and the file list), `AGENTS.md` (meal logging
  paragraph: add `GET /meals` and `DELETE /meals/{id}`)

**Interfaces:**
- Consumes: `openMealCard({ text, container, onSaved })` (Task 3), `loadToday()` (Task 4).

Behaviour:
- "I made this" calls `openMealCard({ text: recipe.title, container: <a card container inside the recipe
  dialog>, onSaved })`. `onSaved` shows "Saved to today." in `#recipe-status` and calls `loadToday()`.
- Remove the old local confirmation block ("Keep a cooking note?"), `entryToday`, `updateMadeButton`'s
  "In your diary ✓" state and the recipe-level Undo; Remove in the Today list replaces them.
- Offline: "I made this" is disabled with the note "Logging needs the Bloom server."
- The recipe content, shopping toggle and note "Example recipe · quantities make the whole recipe." stay.

- [ ] **Step 1: Rewire "I made this" and remove the old local confirmation code.**
- [ ] **Step 2: Check by hand:** open "Pumpkin and red lentil soup" → I made this → card → Save → listed
  under Today; offline → button disabled; shopping list toggle still works.
- [ ] **Step 3: Update `web/README.md` and `AGENTS.md`.**
- [ ] **Step 4: Full verification**

  Run: `cd api; uv run ruff check; uv run ruff format --check; uv run mypy src tests; uv run pytest`
  Expected: all clean, all PASS.
- [ ] **Step 5: Commit**
  ```
  git add web/food.js web/README.md AGENTS.md
  git commit -m "Log a cooked recipe through the meal card"
  ```

## Running the app (for the hand checks)

From the repository root in PowerShell, with a scratch override file (not committed) that mounts `web/`:

```yaml
# <scratchpad>\compose.web.yaml
services:
  api:
    environment:
      BLOOM_WEB_DIR: /web
    volumes:
      - C:/Users/Ada/Documents/uni/2026-2027/GenerativeAI/bloom/web:/web:ro
```

```powershell
$env:BLOOM_DEV_ROUTES="true"; $env:BLOOM_AUTH_ISSUER="bloom-dev"; $env:BLOOM_AUTH_AUDIENCE="bloom-api"
$env:BLOOM_AUTH_JWKS_URL="http://127.0.0.1:8000/dev/jwks.json"
docker compose -f compose.yaml -f <scratchpad>\compose.web.yaml up -d --build
# open http://127.0.0.1:8000/app/#view=food ; web changes need only a browser reload,
# API changes need the up command again
```

The meal parser stays `fake` (no model needed). Stop with `docker compose down`.
