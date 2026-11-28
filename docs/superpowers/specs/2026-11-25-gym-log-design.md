# Gym log (UC2): design

Date: 25 Nov 2026. Follow-up from `2026-11-25-activity-tab-design.md`, which moved sets, reps and
kg out of the Workout form "until the UC2 PR brings them back". Design sources: the proposal
(UC2, F5–F9, the cost section "Exercise database") and the UC2 and "Progression rule" flows in
`diagrams/flows.js`.

## Why

UC2 is the gym-goer's story: "I want to log sets quickly and say how they felt, so that the app
increases weight only when I'm ready." It is the fastest path in the app and deliberately
model-free where the answer must be exact: name matching, records, split detection and the
next-weight suggestion are plain code with unit tests. The "Why?" button on a suggestion shows
the rule that fired, which is how Bloom shows its reasoning for decisions a model didn't make.
Ada decided (24 Nov) that no use case is dropped before 6 Dec, so UC2 ships in full: everything
the proposal lists as MVP for the gym log.

## Goals

- **Exercise catalog** of about 870 exercises (proposal: "the roughly 870 exercises are a small
  table"), from free-exercise-db, with aliases from wger and a hand list.
- **Name matching** by plain text only: same name or known alias, ignoring case, spacing and
  plurals. No match: saved as the user's own exercise, no questions asked (F7).
- **Live workout screen** (F5): start from a routine, from the last workout, or blank; sets ×
  reps × kg filled in from last time; tick sets, change only what differs.
- **"How it felt"** per exercise (F6): Easy, Good, Hard, Too much, plus an "It hurt" toggle.
- **Progression rule** (F8) with rule ids and a "Why?" button, including the cycle rule (R),
  built now and switched off until cycle tracking exists.
- **Records and progress charts** per exercise (F8).
- **Split detection** (push/pull/legs, upper/lower, full body) and **sets per muscle per week**
  (F9).
- **Routines** (F5): named lists of exercises, made from scratch or from a finished workout.
- **Gym logging by sentence** in the Activity tab's "What did you do?" box: one box for sport
  and gym (Ada chose this over a separate gym box, 25 Nov).

## Non-goals

- Exercise images, instructions and videos (free-exercise-db has them; not shown).
- Weekly plans that choose today's routine: that is UC7. A routine here is started by hand.
- Cycle tracking itself: only the rule branch that will read it.
- kcal for gym workouts beyond what sport logging already does (needs body weight).
- Matching exercise names by meaning (embeddings) or by a model.

## Anti-goals

- **A silent wrong match.** Linking "DB press" to the wrong exercise corrupts records and charts.
  When in doubt, the name stays the user's own. This is why there is no fuzzy or meaning match.
- **Increasing load after pain.** Pain always wins over progression (proposal section 11).
- **Punishing a bad week.** Hard ratings are not failures; the rule holds or lightens, never
  scolds. In an expected-dip cycle phase they don't count at all.
- **A model inventing numbers.** The model only copies what the student said; the server matches
  names and computes everything else.

## Approaches considered

Where a gym sentence is logged:

- **A. One box for sport and gym (chosen).** The "What did you do?" box reads both: "ran 5 km,
  then bench 3x8 at 40, easy" gives one card with a sport part and an exercise part. The student
  never has to know which box to use, and the chat router's existing `log_sport` route covers
  both. Cost: a bigger card and one prompt doing more.
- **B. A separate gym box** in the workout screen. Simpler parsers, but the student must pick the
  right box and the chat router must tell sport from gym.

Catalog in the prompt: the sport parser lists every sport in its prompt. That doesn't scale to
870 exercises (the local model is cut at 8k tokens), and the proposal says exercise names are
matched by plain text, not by the model. So the model copies the exercise words only and the
server matches them. This is not a choice so much as the only design that fits both constraints.

## Data

### Exercise catalog

- `data/exercise_catalog/build_catalog.py` (like `data/food_catalog/`) downloads
  free-exercise-db's `dist/exercises.json` **at a pinned commit** and writes
  `api/src/bloom/data/exercise_catalog.csv`. Its README names the sources, the commit and the
  licences (free-exercise-db: Unlicense; wger: CC-BY-SA 4.0, so the alias file is CC-BY-SA and
  credited in the app's about text and the report).
- Columns: `id` (free-exercise-db id, already snake-like; normalised to the `^[a-z0-9]+(_[a-z0-9]+)*$`
  pattern the other catalogs use), `name`, `category` (strength, stretching, plyometrics,
  strongman, powerlifting, cardio, olympic weightlifting), `force` (push, pull, static or empty),
  `mechanic`, `equipment`, `level`, `primary_muscles`, `secondary_muscles` (`;`-separated, from
  free-exercise-db's 17 muscle names), and a derived `region`: `upper`, `lower`, `core` or
  `full`, from the primary muscles (table below).
- `api/src/bloom/exercise_catalog.py` validates it in the tests, like `sport_catalog.py`: unique
  ids, known muscles, known categories, every row has a region, about 870 rows (the builder
  asserts the count it got; the test pins it).

Region from primary muscles: chest, shoulders, triceps, biceps, forearms, lats, middle back,
traps, neck → upper. Quadriceps, hamstrings, glutes, calves, adductors, abductors → lower.
Abdominals, lower back → core. Primary muscles in both upper and lower → full.

### Aliases

`api/src/bloom/data/exercise_aliases.csv` with `words,exercise_id,source` (`own` or `wger`).
free-exercise-db names are long ("Barbell Bench Press - Medium Grip"), so most real gym names
only match through this file. It holds:

- a hand list of common gym names in English and Dutch, about 150 to start: "bench press",
  "bench", "bankdrukken", "squat", "deadlift", "DB press", "RDL", "OHP", "lat pulldown",
  "pull-up", "optrekken", and so on, each pointing at the one exercise a gym-goer means;
- wger aliases, only where a wger exercise's name equals a catalog name after normalising.

Like `food_synonyms.csv`: a name that could mean two exercises stays off the list, so the student
picks. Loading fails on a name that maps to two ids or an unknown id.

### Gym log entries

`log_entry` already allows `kind = 'gym'` (migration 003); no migration for logs. Payload
(Pydantic `GymPayload`):

- `note` (≤ 500 characters, blank → null), `duration_min` (optional, 1–600), `routine_id`
  (optional), `expected_dip` (bool or null: null while cycle tracking doesn't exist).
- `exercises`: 1–20, each with
  - `exercise_id` (catalog id) or `name` (the student's own exercise, ≤ 60 characters);
  - `sets`: 1–20, each `reps` (1–100), `kg` (0–500, or null for bodyweight), `done` (bool);
  - `rating`: easy, good, hard, too_much, or null;
  - `pain`: bool;
  - `suggestion`: computed by the server on save (below), never taken from the client.

An own exercise is identified by its normalised name, so later logs with the same name join it
(proposal: "later logs with that name join it").

### Routines

Migration `004_routine.sql`: `routine (id uuid, user_id → app_user on delete cascade, name text,
exercises jsonb, created_at, updated_at)`. `exercises` is a list of `{exercise_id | name, sets}`,
where `sets` is the number of sets planned (1–10). Unique `(user_id, lower(name))`.

## The progression rule

`api/src/bloom/progression.py`: a pure function, unit-tested branch by branch. Input: this
exercise's sets, rating and pain today, the previous sessions of the same exercise (rating, pain,
whether they counted as a stall), its region, whether it uses weight, and `expected_dip`. Output:
the next target (kg, reps, sets), a rule id and a one-line reason. Policy version `progression-v1`.

Checked in this order:

| Id | When | Next time |
|---|---|---|
| P | Pain today | Same or lighter (−10%), suggest rest for that exercise. Pain in 2 of the last 3 sessions of it → also "see a doctor or physio", with an NHS link. |
| R | `expected_dip` true and rated Hard or Too much | Repeat today's weight. This session doesn't count as a stall for H0. |
| N | No rating | Same numbers again. |
| E1 | Easy | Add weight: +2.5 kg upper or core, +5 kg lower or full. Bodyweight: +2 reps. Own exercise with no region: +2.5 kg. |
| G1 | Good | Double progression: +1 rep on the top set until it reaches 12, then add weight as E1 and go back to 8 reps. |
| H1 | Hard, previous session not Hard (or a dip session) | Same weight again. |
| H2 | Hard, and the previous counting session was Hard too | 10% lighter, rounded to 2.5 kg. Never up after Hard twice. |
| T1 | Too much | 10% lighter, rounded to 2.5 kg, or a rest day for that exercise. |

The increments and the 8–12 rep range are **our own choice**, labelled as such in "Why?", in
line with the ACSM 2009 position stand on progression models (2–10% load increases). The cycle
rule follows McNulty et al. 2020: the average dip is small and varies a lot, so it means "don't
punish", not "plan lower".

**Cycle rule switch.** `expected_dip` comes from one function, `cycle.expected_dip(user, day)`,
which returns null today. When cycle tracking ships, only that function changes; R's tests
already cover true, false and null.

On save (`POST /gym` and `PUT /gym/{id}`), the server runs the rule for each exercise, stores
the suggestion in the payload, and stores a `rule` trace with each exercise's inputs, rule id and
result. "Why?" reads that trace: for example "Easy last time → 42.5 kg (rule E1, our own step,
in line with ACSM 2009)". No model rephrases it.

## API (`api/src/bloom/gym_routes.py`)

All need a token, and only ever touch the user's own rows (404 for someone else's, like sport).

- `GET /gym/exercises?q=`: up to 20 catalog exercises and the user's own exercises whose name or
  alias contains the words, strength exercises first. This feeds the autocomplete: a list the
  student chooses from, which is not a silent match.
- `GET /gym/start?routine_id=` or `?repeat=last`: the exercises to start with, each filled in with
  its last suggestion (or, without one, its last numbers) plus "last time: 3 × 8 × 40 kg".
- `POST /gym`: save a workout; answers the saved exercises, their suggestions and any new
  records. `GET /gym?from=&to=` (at most 7 days), `PUT /gym/{id}` (recomputes suggestions and
  records; may move `occurred_at`; trace stays), `DELETE /gym/{id}` (204): the same rules as the
  sport routes.
- `GET /gym/history?exercise=&weeks=12`: one exercise's sessions for the chart (at most 26 weeks).
  `exercise` is a catalog id or `own:<normalised name>`.
- `GET /gym/records`: per exercise, the heaviest weight (with its reps), most reps in one set, and
  most volume (kg × reps) in one session.
- `GET /gym/summary?from=&to=`: sets per muscle for that week, and the split (below). The web
  app sends its own local Monday midnights.
- `GET/POST/PUT/DELETE /gym/routines[/{id}]`: list, make, change and remove routines.
  `POST /gym/routines` with `from_workout=<log id>` makes one from a finished workout.

### Sets per muscle

Count done sets in the week: 1 per primary muscle, 0.5 per secondary muscle (a common counting
convention; our call). Own exercises without a region aren't counted, and the summary says how
many sets that left out.

### Split detection

Looks at the gym sessions of the last 4 weeks. Each session gets a type from its done sets:

- **legs**: at least 2/3 of sets are lower region;
- **push** or **pull**: at least 2/3 are upper region, and of those at least 2/3 have that force;
- **upper**: at least 2/3 upper region, mixed force;
- **lower**: same as legs (legs is reported as "lower" inside an upper/lower split);
- **full body**: everything else with at least one upper and one lower set.

Then the split: **Push/Pull/Legs** if the sessions are mostly push, pull and legs and all three
occur; **Upper/Lower** if mostly upper and legs/lower; **Full body** if mostly full body;
otherwise **Mixed**. Fewer than 3 sessions: "Not enough workouts yet". The thresholds are our
call and are unit-tested.

## Gym by sentence

- `/sport/parse` reads both. The prompt gains: list each strength exercise the student names in
  `exercises` (their own words for the exercise, sets, reps, kg, how it felt), and never put an
  exercise also into `activities`. A bare "gym" or "weights" with no exercises stays a
  `strength_training` activity, as now. Policy version `sport-parse-v2`. The exercise list is not
  in the prompt.
- The server matches each exercise's words by name and alias. No match → own exercise, shown
  with the three closest catalog names as optional picks (like the sport card's suggestions;
  the student taps one or keeps their own name).
- Missing numbers: sets default to 1 and are marked "Bloom guessed this", like the sport card.
  Reps and kg are never guessed: without them the set row is left empty for the student.
- The fake parser (`BLOOM_SPORT_PARSER=fake`) reads `<name> <sets>x<reps> (at|@) <kg>[ kg]` and
  the four rating words, so tests and local use need no model.
- The card shows the sport part and the exercise part. Save posts the activities to `/sport` and
  the exercises to `/gym`, both with the one trace id.
- The chat route `log_sport` already sends training to the Activity tab; its wording covers gym.

## Web

- **Workout** opens the live workout screen: "Start a routine" (list), "Repeat last workout",
  or "Blank". A small "Just log minutes" link keeps today's quick form for a session without
  exercises.
- Live workout: per exercise, the name (autocomplete from `/gym/exercises`), set rows filled in
  with a tick each, "+ set", "last time: …", the four rating buttons and "It hurt". "+ exercise"
  at the bottom. An unfinished workout is kept in `sessionStorage` so a reload doesn't lose it.
- **Finish** saves and shows the result: per exercise the next-time suggestion with "Why?", and
  any new records. "Save as routine" when the workout didn't come from one.
- **Progress** section in the Activity tab: this week's sets per muscle (bars), the split with a
  one-line explanation, records, and per exercise a line chart of the heaviest set per session
  over 12 weeks. Charts are hand-drawn SVG like the rest of the app; no chart library.
- **Routines**: list, rename, change, remove.
- Gym workouts appear in "Your recent movement" alongside sport sessions.
- Without the server, as in the rest of the tab: "Logging needs the Bloom server."

## Tests

API: catalog and alias validation; name normalising (case, spaces, plurals, punctuation, accents)
and alias matching, including that an ambiguous or unknown name stays the student's own; every
progression rule and its order (P before R before the rating rules, H2 skips dip sessions, never
up after Hard twice, bodyweight and own exercises); sets per muscle; each split type and the
"not enough" case; routes (own rows only, 401 without a token, 404 rules, window limits, PUT
recomputes, suggestion never taken from the client); routine CRUD and from_workout; the fake
parser on gym sentences; `/sport/parse` with mixed sport and gym sentences. A small chat-logging
eval: about 20 hand-labelled gym sentences, % of exercise, sets, reps, kg and rating correct
(the proposal's "chat logging" evaluation, local model only; any Azure run needs Alex's approval
of the cost first).

Web: checked by hand in the browser with the fake parser.

## Left to the builder

- The exact hand alias list (start with the gym names students use most; no ambiguous names).
- How wger aliases are fetched (API or data dump), as long as the build is repeatable and
  pinned.
- The NHS page for the repeated-pain message (one already in `sources.yaml` if one fits).
- Layout details of the live workout screen and charts, in the app's existing style.
- Splitting the work into PRs; a reasonable order is catalog and matching, rule, API, sentence
  parsing, workout screen, progress and routines.

## Recognising more exercises (added 25 Nov, after Ada tried "lat pulldown 3x12 moderate")

The name matched, but the test-mode reader dropped the whole part because "moderate" isn't one of
the four rating words, so the card offered sports. Ada chose all three improvements:

1. **A forgiving test-mode reader.** Words after "3x12" no longer block a part. Effort words count
   as the nearest button: moderate, medium, ok, fine, gemiddeld → Good; light, licht, rustig →
   Easy. A unit after the reps ("2x45 min", "6x400m") still means sport intervals. The model
   prompt gets the same mapping.
2. **A known exercise name is gym, even without numbers.** A part that is exactly a catalog name
   or alias (after dropping effort words), and not a sport name, becomes an exercise with empty set
   rows: "lat pulldown, moderate". Plain table lookup; the test-mode reader gets the alias table.
3. **Suggestions by meaning for unknown names.** For an own exercise, the three closest catalog
   exercises come from embeddings (the food matcher's approach: one embedding call per sentence,
   catalog vectors computed once), with spelling as the fallback when the embedder fails.
   `BLOOM_EXERCISE_MATCHER=spelling|meaning`, default `spelling` like food. These are only
   suggestions the student taps; nothing is matched by meaning without a tap (anti-goal: no silent
   wrong match). The parse trace says which way the suggestions were found.
