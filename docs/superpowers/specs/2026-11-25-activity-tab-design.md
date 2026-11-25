# Activity tab logging: design

Date: 25 Nov 2026. Follow-up from `2026-11-24-food-tab-logging-design.md` ("Activity tab →
`/sport/parse` + `/sport` with a sport card"). Same pattern as the Food tab: one confirm card,
several ways in, logs kept on the server.

## Problem

The Activity tab keeps its entries in `sessionStorage`, so they vanish with the browser tab, make
no trace and give the later features (goals, weekly review) nothing to read. The sport API
(`POST /sport/parse`, `POST /sport`) exists, but only the dev page `/dev/sport` calls it, and there
is no way to list, change or remove a saved activity.

## Decisions (agreed with Ada, 25 Nov)

- **Exercises (sets, reps, kg) move to UC2.** They belong to the gym log with its progression
  rule (`kind = 'gym'`). This piece logs whole activities only; the Workout form loses its
  exercise rows until the UC2 PR brings them back.
- **Distance and note are kept.** The API stores an optional `distance_km` per activity and an
  optional `note` per session. Neither goes into a trace.

## API (`api/src/bloom/sport_routes.py`)

- `ConfirmActivity` and `StoredActivity` gain `distance_km: float | None` (0 < km <= 1000).
- `ConfirmRequest` and `SportPayload` gain `note: str | None` (at most 500 characters; blank
  becomes null). Payloads saved before this change still read: both default to null.
- `GET /sport?from=&to=`: the user's sport sessions with from <= occurred_at < to, oldest first.
  Same rules as `GET /meals`: both need an offset, the window is at most 7 days. Each activity
  carries a `display_name` (the English sport name, or the name the user kept).
- `PUT /sport/{id}`: replaces the activities and the note; the numbers are looked up again. An
  optional `occurred_at` moves the session (the tap form lets you change the day). The trace stays.
- `DELETE /sport/{id}`: 204. The parse trace stays.
- PUT and DELETE answer 404 for someone else's session, an unknown id and a non-sport row.

## Web

- **"What did you do?" box** at the top of the tab. A sentence goes to `/sport/parse` and opens
  the **sport card** (`web/sport-card.js`, styled like the meal card): a summary title, then
  "Show time and effort" with, per activity, minutes, easy / moderate / hard, a distance for
  sports that have one, and "Leave out". Values Bloom filled in itself are marked "Bloom guessed
  this". MET, Compendium code and kcal (only when a weight is known, so not yet) appear in the
  details; after a change they read "Numbers update after saving". An unknown sport offers the
  three closest sports. Save calls `POST /sport` with the trace id.
- **Walk, Run, Workout** keep their quick form (minutes, day, effort, distance for walk and run,
  note) and save straight to `POST /sport` without a model: walk → `walking`, run → `running`,
  workout → `strength_training`. Both minutes and effort count as `said`. Easy / moderate / hard
  map to `light` / `moderate` / `vigorous`. A past day is saved at 12:00 local time, today at the
  current time.
- **Something else** focuses the sentence box: typing "swimming 40 min" finds the sport and its
  MET, which a free-text name could not.
- **Your recent movement** lists the last 7 days from the server, newest first, with the day,
  time and effort. Edit reopens a session in the sport card (Save calls PUT); Remove deletes it,
  with Undo for 8 seconds (posts it again at its old time).
- Without the server, the box and the buttons are disabled with "Logging needs the Bloom server."
  Entries left in `sessionStorage` from before are no longer read.
- The 7-day window starts at local midnight 6 days ago and ends at the next midnight; if a clock
  change makes that longer than 7 days, it starts an hour later.

## Not in this piece

- Gym sets and the progression rule (UC2, next).
- Body weight from onboarding, so kcal can be shown.
- Activities in the home diary.

## Tests

API: list window rules, only the user's own sessions, display names, note and distance stored,
old payloads still listed, PUT recomputes and keeps the trace, PUT can move the day, 404 rules for
PUT and DELETE, 401 without a token. Web: checked by hand in the browser with the fake parser.
