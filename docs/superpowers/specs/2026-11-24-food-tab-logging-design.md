# Food tab logging: design

Date: 24 Nov 2026 · Owner: Ada · Status: approved by Ada (24 Nov 2026)
Branch: `feat/food-tab-logging`, started from Alex's `feat/chat-router` (includes PR #20 and #21).

## Why

The meal API works (`POST /meals/parse`, `POST /meals`, 3 Nov design), but the web app never calls it: the
Food tab keeps "cooking notes" in the browser tab only. Alex's chat router already answers a meal sentence
with "Open the Food tab to add it", so the tab has to be able to log a meal for real. It is also what the
final demo shows: type a meal, confirm the card, reload, it is still there.

This follows Alex's flow design (`diagrams/flows.js`, UC3/UC4): one confirm card with several ways in
(the Food tab, a cooked recipe, later Ask and a photo), never a second chat.

## Goals

- A "What did you eat?" box at the top of the Food tab. Sending it calls `/meals/parse` and shows the
  confirm card; Save calls `/meals`.
- "I made this" on a recipe opens the same card, filled from the recipe name.
- A "Today" list in the Food tab (and the home-page diary) with the meals saved today, read from the server,
  so it survives a reload.
- Two small new backend routes: read meals back, and delete one (Ada 24 Nov), so a wrong log can be removed.
- The example recipes, recipe pages and shopping list stay exactly as they are.

## Non-goals

- Activity / sport in the app: same pattern, separate piece of work afterwards.
- Showing the card inside Ask: waits for Alex's answer (Ask and the router are his).
- Photos (UC4 vision), barcodes, day totals or targets.

## Anti-goals

- Nothing that feels like counting: no calories on the summary or in the Today list, no totals, no
  "you still need…". Calories and protein appear only inside the card's details, as decided on 3 Nov.
- Nothing saved without the confirm card.

## Approaches considered

1. **One shared card module, two entry points in the Food tab** (chosen). A new `web/meal-card.js` renders
   the card; the Food tab box and the recipe button both use it. Ask can reuse it later.
2. A chat box inside the Food tab. Rejected: duplicates Ask, and Alex's design says one card, many ways in.
3. Keep the browser-only diary and send to the server in the background. Rejected: two sources of truth,
   and a reload would still lose the list.

For the list: **a read route on the server** (chosen, Ada 24 Nov) rather than keeping the list in the
browser, so meals survive a reload and later features (home page, weekly agent) can read them.

## The card (from the 3 Nov design, option C "summary first")

```
┌──────────────────────────────────────┐
│ Pasta, tomato sauce and salad        │  ← card.title
│ Nice, some veg or fruit in there     │  ← card.line (rules in code, may be empty)
│ ▸ Show foods and amounts             │
│   Pasta     [small][normal][big] 180 g│  ← portion_g × 0.5 / 1 / 1.5, or type grams
│   ≈ 250 kcal · 9 g protein           │  ← only in the details
│   I don't know "pesto" yet.          │
│   Is it one of these? [a] [b] [c]    │  ← suggestions; otherwise saved by name only
│                     [Cancel] [Save]  │
└──────────────────────────────────────┘
```

- Changing a size, typing grams or picking a suggestion sets `amount_source: "edited"`, exactly as
  `api/src/bloom/static/dev_meal.html` does. kcal and protein shown in the details are recomputed in the
  browser from the card's own numbers per gram; the server recomputes everything on save anyway.
- Save sends the items and the `trace_id`; afterwards the card closes and the Today list refreshes.
- Errors in Bloom's calm voice: 503 "Bloom can't read that right now, try again in a moment."; an empty
  card (no food found) says so and keeps the text in the box.

## New route: `GET /meals`

- Query: `from` and `to` (ISO date-times). The browser sends its own local midnight to midnight, so the
  server needs no time zone logic.
- Returns the signed-in user's meals in that window, oldest first: `id`, `occurred_at`, and the stored items
  with a display `name` filled from the catalog (`name_en`) for catalog foods.
- Only the owner's rows (same rule as the trace route). Window capped (for example at most 7 days) so it
  cannot be used to dump everything.
- Tests in `api/tests/` next to the existing meal route tests: own meals only, window respected, names filled,
  401 without a token.

## New route: `DELETE /meals/{id}`

- Deletes one meal of the signed-in user; answers 204. Someone else's meal looks exactly like a missing
  one (404), the same rule as the trace route.
- Only rows with `kind = 'meal'`. The parse trace stays: it records how the card was made, not the meal.
- In the Today list each meal has a quiet "Remove" button, and after removing, an "Undo" for a few seconds
  that logs the same items again (`POST /meals` with the stored items and `amount_source`).
- Tests: delete own meal, 404 for another user's or an unknown id, 401 without a token, a sport entry with
  that id is not touched.

## Where things change

- `api/src/bloom/meal_routes.py`: the `GET /meals` and `DELETE /meals/{id}` routes and their models.
- `web/meal-card.js` (new): renders the card, handles sizes, suggestions, Save.
- `web/food.js`: the "What did you eat?" box, "I made this" sends the recipe title through the card, the
  Today list (Food tab and home diary) loads from `GET /meals`, with Remove and Undo. The "Your cooking
  notes" list (kept in the browser tab only, filled by "I made this") is replaced by this Today list; the
  recipes themselves do not change.
- `web/index.html` / CSS: the box and the card, in the existing Food tab style.
- `web/api.js`: `get()` and `del()` next to `post()`.

## Without the API (design preview)

When `probe()` finds no API or no sign-in, the box stays visible but disabled with a short note
("Logging needs the Bloom server"), like the Ask preview note. Recipes and the shopping list keep working.

## Left to the builder

- Exact copy and styling, within the existing Food tab look.
- The precise cap on the `GET /meals` window.
- Whether the home diary shows only today or the last few days (default: today).

## Follow-ups (not in this piece)

- Activity tab → `/sport/parse` + `/sport` with a sport card.
- The card in Ask after the router says `log_meal` (with Alex).

## Addendum (Ada, 24 Nov): correct a meal from today's list

- Tapping a meal in the Food tab's Today list opens it in the same card, labelled "Changing a meal", with the
  details open. Save writes over the meal with `PUT /meals/{id}` (body `{items}`, checked like `POST /meals`,
  404 for someone else's meal or a non-meal row). The meal keeps its time and its parse trace.
- Every food in the card, new or saved, has a "Leave out" button. With everything left out there is no Save.
- `GET /meals` items carry `portion_g` (catalog normal portion) so the edit card can offer small / normal / big.
- Only today's meals can be corrected; browsing earlier days is not in scope. The home diary only lists.
- The Today list moved under the "What did you eat?" box, so the card opens next to the meal you tapped.
