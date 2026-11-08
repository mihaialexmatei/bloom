# Sport logging by text (UC3): design

Date: 8 Nov 2026 · Owner: Ada · Status: decisions by Ada (8 Nov 2026), builder's calls marked

## Intent

A student types what they did ("football match, 45 min, hard") and Bloom answers with a calm card they
confirm before anything is saved. This is "UC3 Other sport" in the design site (`diagrams/flows.js`), and
part of the 17 Nov demo slice. Gym sessions by tapping sets stay UC2.

The project's core rule holds: **the model never invents numbers**. It reads the sport, minutes and
intensity; the MET value comes from the 2024 Adult Compendium of Physical Activities and kcal is computed
in code: `kcal = MET × body weight (kg) × hours`.

## Goals

- One sentence in, one card out, saved only after the user confirms.
- Every sport on the card maps to a Compendium code, per intensity (light, moderate, vigorous).
- Unknown sports get the three closest list entries to tap, or "save without numbers".
- Every parse leaves a decision trace (sports matched, what was assumed, which Compendium codes were used).
- A test page `/dev/sport` to try the flow, like `/dev/meal`.

## Non-goals (this version)

- The router in front of the chat box (log, question, plan or goal). Sport has its own endpoint for now.
- Weekly totals and "counts toward the week" views.
- Storing body weight in the profile (onboarding isn't built yet).
- Gym sets and progression (UC2).

## Anti-goals

- A MET or kcal number that did not come from the sport list and the formula.
- Saving without the user's confirmation.
- Any message that judges the effort or links sport to "earning" food.
- Questions before the card: missing minutes or intensity are assumed and shown as assumed.

## Decisions (Ada, 8 Nov)

- **Body weight on the request.** `weight_kg` is an optional field on parse and save. Without it the
  card has no kcal; everything else works. Moves to the profile once onboarding exists.
- **kcal hidden in the details**, as with meals. The summary reads "Football · 45 min · hard"; kcal, MET
  and the Compendium code show only when the details are opened.
- **UC3 is Ada's.** The PR tells Alex.
- **The sport list is the builder's pick**: about 40 sports students do, from the 2024 Compendium.

## How it works

1. **Parse (model).** `POST /sport/parse` with `text`, `lang` and optional `weight_kg`. One structured
   call to the shared chat model. The prompt lists the sport ids with their English and Dutch names. Per
   activity it returns: the user's words, `sport_id` (or null), `duration_min` and `intensity` only if said.
2. **Check (code).** Unknown ids count as unknown. Missing minutes become 30 and missing intensity becomes
   moderate, both marked `assumed` (*builder's call*: one tap to fix, no question first). Unknown sports
   get the three closest names and aliases by string similarity.
3. **Compute (code).** Look up the Compendium code and MET for the sport and intensity; kcal only when a
   weight is given.
4. **Trace.** Steps: `parse` (model, tokens, cost, time), `match`, `defaults`, `met` (codes used, and
   whether kcal was computed). Ids and numbers only, never the user's words (D20).
5. **Confirm (user).** `POST /sport` with the final activities. Code recomputes MET and kcal from the list
   and never trusts numbers from the client. Saved as a `log_entry` of kind `sport`.

## Data

- `api/src/bloom/data/sport_catalog.csv`: id, English and Dutch names, aliases, and a Compendium code plus
  MET per intensity. Validated in the tests by `sport_catalog.py` (5-digit codes, MET in range, MET never
  drops from light to vigorous).
- Where the Compendium has one row for a sport, all three intensities use it. **Padel is not in the
  Compendium**; it uses the tennis doubles and singles codes, written in the row's `note`.
- Payload per activity: `sport_id` (null when unknown), `name` (only when unknown, capped at 60
  characters, the same exception as meals), `duration_min`, `intensity`, `compendium_code`, `met`,
  `kcal`, and the sources (`said`, `assumed`, `edited`) for minutes and intensity. The payload keeps
  `weight_kg` so the kcal can be explained later. No migration is needed: `log_entry` already allows
  `sport`.

## Constraints

Same as meal logging: Python 3.13 / FastAPI, strict mypy, ruff, pytest against a real database. A fake
parser (`BLOOM_SPORT_PARSER=fake`, the default) for tests and local work. Tests never call a paid model.

## Known limitations

- MET values describe an average adult; kcal is an estimate and the card says "≈".
- Durations are taken as active time; a 90-minute match with breaks is counted as 90 minutes.
