# Goals (UC5): design

Date: 26 Nov 2026. Owner: Ada. Branch `feat/goals`, made from a merge of `feat/gym-log` (#30) and
`feat/profile-memory` (#31), because goals read Ada's logs and live in Alex's app shell.

## Why

The proposal (UC5, F14, F29) promises that a student can keep several small goals at once and grow
each at their own pace: "walk 30 minutes a day", "my first pull-up", "vegetables with every meal".
Bloom's answer to streak apps is that nothing resets: the next step comes only when the current one
felt easy, and a missed week steps down one rung instead of starting over. Each ladder is grounded in
a guideline, and every change to it can be explained from the trace.

## Goals

- Several active goals of the four kinds in the proposal: habit, food, skill, performance.
- A goal in the student's own words becomes a ladder of 3 to 5 steps (Seed → Sprout → Bloom), each
  step citing a guideline from the knowledge base.
- Logs tick the current step without a model: meals, sport and gym entries already hold what is needed.
- A weekly one-tap check-in ("easy / ok / hard") decides, together with the logs, whether the step
  goes up, stays or goes down.
- Low-energy swap (F29): "not feeling it" turns today's step into a smaller one that still counts.
- Every ladder made and every step change is stored as a trace.

## Non-goals

- No weight, body measurement or calorie-deficit goals (see Safety).
- No deadlines or fixed timelines: the proposal says progress differs per person.
- No push notifications. The check-in waits on the goal card.
- "Follow the food plan for a week" needs the weekly plan from UC7; until UC7 exists, food goals
  count food groups, and the plan measure is added with UC7.

## Anti-goals (it fails even if it works when...)

- It nags, guilts or counts streaks. Copy never says "you missed", "streak" or "behind".
- A step jumps by more than the caps allow, or the model's draft reaches the student unchecked.
- A goal can only be created when the model is up: the table fallback must always give a ladder.
- The student can't tell why a step changed.

## Approaches (picked: C)

- **A. The model writes the ladder**, code checks caps and asks again. Most generative, but a model that
  fails twice leaves the student without a ladder.
- **B. Code builds the ladder from a table per measure**; the model only reads the sentence and the
  search attaches a source. Safe and testable, but the model does almost nothing in a GenAI project.
- **C. (picked by Ada)** The model reads the goal and drafts the ladder from retrieved guidelines; code
  checks the caps; if the draft fails twice, the table from B gives the steps. The trace says which.
  `BLOOM_GOAL_PLANNER=fake|model` (default `fake`) like the other readers: `fake` reads the sentence
  with rules and always uses the table, so tests and local runs need no model.

## How it works

### 1. Making a goal

`POST /goals/draft {"text"}` → a draft card (not saved yet) and a `goal` trace with these steps:

1. **guard**: `match_rule` from `guard.py`, plus a goals rule that catches weight-loss and body goals
   ("lose 5 kg", "get skinny", "drop to 50 kg") and answers with a fixed, kind reply that offers a
   habit goal instead. No model call.
2. **read**: the model (structured output) turns the sentence into a `GoalSpec`: kind, title, and
   the measure with its target (below). Context from the profile (#31) is passed the same way as chat.
   If the sentence can't be read into a measure Bloom can count, the card asks the student to pick one.
3. **search**: `hybrid_search` with one or two queries made from the spec (for example "physical
   activity walking beginners minutes per week"), same tiers and filters as chat.
4. **draft**: the model drafts 3 to 5 steps, each with a short label, the step's target and the id of
   the document it relies on. Uncited steps are dropped.
5. **check**: code checks every step against the caps (below), the start against the floor, and the
   last step against the target. A failing draft is sent back once with the reasons; a second failure
   uses the table ladder, with the best retrieved document as its source. The trace records
   `ladder_source: model | table` and every cap that failed.

The card shows the ladder with Seed / Sprout / Bloom stages, the source chip per step, and lets the
student change the target, drop a step or rename the goal. `POST /goals` saves what they confirm, with
the trace id, the same pattern as meals.

### 2. Measures (what a log ticks)

A step is `{measure, amount, times_per_week}`. Measures, all counted by code from `log_entry`:

| Measure | Counts | Example step |
|---|---|---|
| `sport_minutes` (sport id or "any") | days with ≥ amount minutes of that sport | walk ≥ 15 min, 3 days |
| `sport_distance` (sport id) | sessions with ≥ amount km | run ≥ 3 km, 2 times |
| `gym_sets` (exercise key, min reps) | days with ≥ amount done sets of that exercise | 3 sets of dead hang |
| `gym_reps` (exercise key) | days with a done set of ≥ amount reps | 1 pull-up |
| `gym_kg` (exercise key, min reps) | days with a done set at ≥ amount kg | squat 40 kg × 5 |
| `food_group` (catalog food group) | days with ≥ amount meals containing that group | vegetables at 2 meals |

Food groups are the catalog's `food_group` values (vegetables, fruit, legumes, fish, grains_potatoes,
nuts_seeds, milk_alternatives, …); a meal item without a `catalog_id` doesn't count toward a group.
Exercise keys are the gym log's (`pullups` or `own:<name>`), so a dead hang or negative that the
catalog lacks is an own exercise, matched by `exercise_match.py` as everywhere else.

Weeks run Monday to Sunday in the student's local time; the web app sends its local week start, as it
does for meal windows. `GET /goals` returns each goal with this week's count against the step.

### 3. Caps (code, `goal_rules.py`)

- First step at most: 15 min, 3 days a week, 2 km, 3 sets, 2 meals a day, or the student's own current
  level read from the last 4 weeks of logs if that is higher.
- Step to step: minutes +10 or +50 % (whichever is smaller), days +1, distance +10 %, kg +5 %,
  reps +2, food-group meals +1.
- At most 5 steps; the last step equals the target. Minutes per day at most 120, days at most 7.
- These numbers are the builder's starting values; each is a named constant with a test.

### 4. The weekly check-in and step changes (rule `goal-ladder-v1`)

From the last day of the week (Sunday) the card asks "How did this step feel? easy / ok / hard". The
answer and the week's count decide, with rule ids like the gym rule:

| Rule | When | Result |
|---|---|---|
| G-UP | step met, felt easy | next step (on the last step: the goal is reached, "in bloom") |
| G-STAY | step met, felt ok or hard | same step |
| G-PART | some progress, not met | same step |
| G-DOWN | nothing counted all week | one step down, never below the first |

A week with no check-in is judged when the next week's card first loads, as "ok". Each decision is
stored as a `rule` trace, so the card can show "Why this step?". Copy for G-DOWN is gentle: "A lighter
week. We'll take a smaller step." (`POST /goals/{id}/checkin {"week_start", "feeling"}`.)

### 5. Low-energy swap (F29)

On a goal card, "Not feeling it today" turns today's amount into a smaller one from a code table
(half the minutes, km, sets or meals, at least one), shown as today's step. A log that meets the
smaller amount counts as a done day. Stored on the goal per date; no model.

### 6. Screens (Ada's call, check with Alex)

- **Log screen (the book)**: a "Your goals" section above "Last 7 days": one card per goal with the
  ladder, this week's dots (days done), the check-in when due and "Not feeling it today". "New goal"
  opens the draft card in a sheet, styled by `soft.css` like the meal and sport cards.
- **Chat**: the router gains a `set_goal` route that hands off to the goal sheet with the text filled
  in, the same way logging messages hand off today.
- The profile's `goal` pick list (#31) stays the general direction; the empty "Your goals" section
  suggests one starter goal that matches it.

### 7. Data

Migration `006_goals.sql`: table `goal` (id, user_id, kind, title, spec jsonb, steps jsonb,
current_step, status active|reached|archived, trace_id, created_at, updated_at) and `goal_week`
(goal_id, week_start, feeling, count, rule, trace_id; unique on goal and week). `trace_kind_check`
adds `'goal'`. Up to 5 active goals per student. Edit, archive and delete like the other logs.

### 8. Evaluation

`api/evals/goals.jsonl`: about 20 hand-written goal sentences across the four kinds, with the expected
kind and measure, plus a few weight-loss sentences that must be guarded.
`uv run python -m bloom.eval_goals [--planner model]` scores: kind and measure right, ladders that
pass the caps on the first draft, share of steps with a citation, guard hits. Model runs on Azure need
Alex's approval of the printed estimate first.

## Left to the builder

- Prompt wording for read and draft (in `prompts.py`, with a policy version).
- The query wording for the search, and how the table ladder picks its source.
- Exact card layout and copy within the soft style, keeping the anti-goals.
- Whether `/proactive/today` gets a goal check-in card (nice to have, after the rest works).
- The cycle phase is not used by goals yet; a later rule can treat a low-energy week like the gym's
  expected dip.
