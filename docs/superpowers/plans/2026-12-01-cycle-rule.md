# Cycle Rule R Switched On — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the gym progression rule R fire: when cycle tracking is on and a workout falls on
period days or the days just before, a *hard* / *too much* rating keeps the same weight instead of
counting as a stall.

**Architecture:** The cycle dates never leave the phone. `web/cycle.js` works out, by date maths,
whether a dip is expected on the workout's day and sends only `expected_dip: true | false | null`
with `POST /gym` and `PUT /gym/{id}`. The server takes that value instead of calling
`cycle.expected_dip()` (which always returned `None`), and `bloom/cycle.py` is removed. The rule in
`progression.py` is unchanged; it is already built and tested for true, false and null.

**Tech Stack:** FastAPI + Pydantic (Python 3.13, uv, pytest), plain ES modules in `web/`,
`node --test` (Node 24, no dependencies) for the one date-maths test.

**Spec:** `docs/superpowers/specs/2026-11-25-gym-log-design.md`, section "Cycle rule switch" and
the anti-goal "Punishing a bad week". Choice made 1 Dec 2026 (Ada): **option 2**, the phone
computes the dip and sends only a boolean, so the server never learns the phase or the dates.

## Global Constraints

- Code, comments and identifiers in English; user-facing copy may be Dutch or English.
- The phase comes from date maths only, never a model (gym design, `diagrams/flows.js`).
- Cycle tracking is opt-in and off by default; off means `expected_dip` is `null`, never `false`.
- Dip window: cycle days 1–5 (the period, the same 5 days `phaseEnds` already uses) **or** the
  last 3 days of the cycle (`day > length - 3`). Name the 3 `DIP_DAYS_BEFORE`.
- Nothing about the cycle other than the boolean reaches the server, the trace or the logs.
- No migration: `expected_dip` is already a field of the stored `GymPayload` and of the rule trace.
- Branch from `main` after #46 is merged: `feat/cycle-rule`. One PR; Alex reviews and merges.

## Review Focus

1. **Editing an old workout** (`PUT /gym/{id}`): the dip must be computed for that workout's own
   date, not today. Test in Task 2 (the web passes `state.editing.occurred_at`); checked by hand.
2. **A workout before the saved period start** (date maths gives a negative day): `null`, not a
   guess. Test in Task 1.
3. **Tracking switched off, or on without a start date:** `null`, so rule R stays off and H1/H2
   behave as before. Test in Task 1.
4. **A client that sends no `expected_dip`** (MCP tools, old cached web app, the undo path):
   saves fine and behaves as `null`. Test in Task 2.
5. **A non-boolean value** (`"yes"`, `1`): 422, never coerced into turning rule R on. Test in Task 2.

---

### Task 1: The dip from date maths, on the phone

**Files:**
- Modify: `web/cycle.js` (new export, next to `currentPhase`)
- Create: `web/tests/cycle.test.mjs`

**Interfaces:**
- Produces: `export function dipOn(when = new Date(), saved = read())` → `true | false | null`.
  `when` is a `Date` or an ISO string; `saved` is the stored `{ on, start, length }` (passed in by
  the test, read from `localStorage` otherwise). `null` when `!saved.on`, no `saved.start`, or
  `cycleToday` returns `null`. Uses `cycleToday(…, new Date(when).getTime())` and
  `saved.length || 28`, like `currentPhase`.
- Also export `DIP_DAYS_BEFORE = 3`.

- [ ] **Step 1: Write the failing tests** in `web/tests/cycle.test.mjs` with `node:test` and
  `node:assert/strict`, importing `../cycle.js`. With `saved = { on: true, start: '2026-11-01', length: 28 }`:
  - `dipOn('2026-11-01T10:00', saved) === true` (day 1) and `dipOn('2026-11-05T10:00', saved) === true` (day 5)
  - `dipOn('2026-11-06T10:00', saved) === false` (day 6) and `dipOn('2026-11-25T10:00', saved) === false` (day 25)
  - `dipOn('2026-11-26T10:00', saved) === true` (day 26) and `dipOn('2026-11-28T10:00', saved) === true` (day 28)
  - `dipOn('2026-11-29T10:00', saved) === true` (day 1 of the next cycle)
  - with `length: 35`: `dipOn('2026-12-03T10:00', …) === true` (day 33) and `dipOn('2026-12-02T10:00', …) === false` (day 32)
  - `dipOn('2026-10-31T10:00', saved) === null` (before the start)
  - `dipOn('2026-11-01T10:00', { ...saved, on: false }) === null` and `dipOn('2026-11-01T10:00', { on: true }) === null`

- [ ] **Step 2: Run** `node --test web/tests/` — Expected: FAIL, `dipOn` is not exported.

- [ ] **Step 3: Implement `dipOn`** in `web/cycle.js` (comment: the dates stay on this device;
  only this yes/no goes with a workout, for rule R).

- [ ] **Step 4: Run** `node --test web/tests/` — Expected: all pass.

- [ ] **Step 5: Commit**
  ```sh
  git add web/cycle.js web/tests/cycle.test.mjs
  git commit -m "Work out on the phone whether a dip is expected on a workout's day"
  ```

### Task 2: The server takes the dip from the request

**Files:**
- Modify: `api/src/bloom/gym_models.py` (`WorkoutBody`, the `GymPayload.expected_dip` comment)
- Modify: `api/src/bloom/gym_routes.py:230` (`build_payload`)
- Delete: `api/src/bloom/cycle.py`
- Modify: `api/tests/test_progression.py` (remove `test_expected_dip_is_off_until_cycle_tracking` and its import)
- Test: `api/tests/test_gym_routes.py`

**Interfaces:**
- Produces: `WorkoutBody.expected_dip: StrictBool | None = None` (so `ConfirmWorkout` and
  `UpdateWorkout` inherit it). `build_payload` uses `body.expected_dip`; the stored payload and the
  rule trace step keep the field name `expected_dip`.

- [ ] **Step 1: Write the failing tests** in `test_gym_routes.py`, using the existing `save`,
  `bench`, `auth` helpers (first save a `bench("hard")` so there is history, as in the rule tests):
  - `test_expected_dip_turns_rule_r_on`: second `save(c, h, bench("hard"), expected_dip=True)` →
    `exercises[0]["suggestion"]["rule_id"] == "R"`, target kg 40; the rule trace
    (`GET /gym` trace as in `test_rule_trace_is_stored_without_words`) step detail has
    `"expected_dip": True`.
  - `test_no_dip_keeps_the_hard_rules`: the same with `expected_dip=False`, and once without the
    field → rule id is `"H2"` in both (as in `test_cycle_rule_needs_true`), and the rule trace step's
    `expected_dip` is `False` resp. `None`.
  - `test_put_uses_the_dip_it_is_sent`: save hard twice without the field, then
    `PUT /gym/{id}` the second with `expected_dip: True` → 200 and rule `"R"`.
  - `test_expected_dip_must_be_a_boolean`: `POST /gym` with `expected_dip: "yes"` and with `1` → 422.

- [ ] **Step 2: Run** `uv run pytest tests/test_gym_routes.py -k dip` — Expected: FAIL (422 on the
  unknown field, because `WorkoutBody` forbids extras).

- [ ] **Step 3: Implement**: add the field (comment: "from the phone's cycle tracking; null when it
  is off or unknown"), use it in `build_payload`, remove the `cycle` import and `cycle.py`, drop
  the old test, and change the `GymPayload` comment to "null when cycle tracking is off".

- [ ] **Step 4: Run** the full check from `api/`:
  `uv run ruff check && uv run ruff format --check && uv run mypy src tests && uv run pytest`
  — Expected: all pass. (Windows: `BLOOM_DATABASE_URL=postgresql://bloom@127.0.0.1:5432/bloom`.)

- [ ] **Step 5: Commit**
  ```sh
  git add -A api/src/bloom/gym_models.py api/src/bloom/gym_routes.py api/src/bloom/cycle.py api/tests
  git commit -m "Take the expected dip from the workout request, so rule R can fire"
  ```

### Task 3: Every gym save sends it, and the docs say so

**Files:**
- Modify: `web/workout.js:84` (`workoutBody`) and `:285` (the finish button)
- Modify: `web/activity.js:202` (undo of a removed workout)
- Modify: `web/sport-card.js:361` (gym exercises saved from a sentence)
- Modify: `AGENTS.md:94` (the sentence about rule R)

**Interfaces:**
- Consumes: `dipOn(when)` from Task 1; the `expected_dip` request field from Task 2.
- Produces: `workoutBody(exercises, note, when = new Date())` adds `expected_dip: dipOn(when)`.

- [ ] **Step 1: Wire it up**
  - `workout.js` finish: `workoutBody(state.exercises, state.note, state.editing?.occurred_at ?? new Date())`.
  - `activity.js` undo: pass `entry.occurred_at` as `when`.
  - `sport-card.js` `saveGym`: add `expected_dip: dipOn()` to the body.
  - `AGENTS.md`: "The cycle rule R reads `expected_dip` from the request: the web app works it out
    on the phone (`dipOn` in `web/cycle.js`: period days and the 3 days before) and sends only that
    yes/no; it is null when cycle tracking is off. Test the date maths with `node --test web/tests/`."

- [ ] **Step 2: Check by hand** in Docker with the dev sign-in (see AGENTS.md, Windows block),
  in the browser at `http://127.0.0.1:8000/app/`:
  1. Cycle tracking off: log bench 3×8 at 40 rated Hard twice → the second "Why?" is not rule R.
  2. Switch tracking on with today's date as the period start: log it Hard again → "Why?" says
     "Hard in a phase where a dip is normal, so the same weight again… (rule R)".
  3. Set the start to 10 days ago, edit that last workout and save → no longer rule R (the dip is
     worked out for the workout's own day).
  4. DevTools → Network: the request body has `expected_dip` and no dates or phase.

- [ ] **Step 3: Commit**
  ```sh
  git add web/workout.js web/activity.js web/sport-card.js AGENTS.md
  git commit -m "Send the expected dip with every gym save"
  ```

## Done when

- `node --test web/tests/` and the API lint/test line pass; the four browser checks above hold.
- One PR `feat/cycle-rule`, with in its description: the dip window (days 1–5 and the last 3), that
  only a boolean leaves the phone, that MCP saves send none (rule R off there), and that
  `node --test web/tests/` is not in CI yet.
- For the report: one sentence that rule R is live and based on McNulty et al. 2020 ("don't punish",
  not "plan lower").
