# Weekly review (UC7): design

Status: draft for Ada and Alex, 1 Dec 2026. Source: proposal UC7, `diagrams/flows.js` (flow `uc7`),
`diagrams/arch.js` (UC7 stays agentic "where judgement is the point").

## What the student sees

On Sunday (or any day, from "Review my week" on the Log screen, or "review my week" in the chat) Bloom
looks back on the local week Monday to Sunday and shows one review card:

- **The week in numbers**: gym workouts and how they felt, sport minutes, meals logged, goal steps ticked.
  Every number comes from code.
- **A short summary** (2 to 4 sentences), kind and specific, with no "missed", "behind", "streak" or "failed".
- **Up to 3 ideas for next week**, each with its source (a guideline, or the student's own logs) and an
  Accept / Not now choice. Accepted ideas are shown at the top of the Log screen for that week.
- **"How I got this"**: the trace. Which tools the agent called and in what order, the facts, a draft the
  checks sent back and why, and the sources.

A review never moves a goal step (that stays `goal-ladder-v1` and the check-in) and never changes a weight
or calorie target (weight goals are refused everywhere in Bloom).

## How it works

1. **Agent loop** (model mode). The chat model gets a short system prompt, the week's dates and a set of
   tools, and decides which to call and in what order, up to `MAX_TOOL_CALLS = 8`:
   `get_week_sessions`, `get_intake_summary`, `get_goal_progress`, `search_guidelines(query)`, and
   `get_cycle_phase` **only when the browser sent a phase** (cycle dates stay on the device; a tool that
   isn't registered can't leak anything). Tools are read-only and scoped to the caller's user id in code.
2. **Facts in code.** Each tool returns numbers computed by SQL and Python (`review_facts.py`), never by the
   model. Each fact has an id (`gym.workouts`, `gym.hard_in_a_row.<exercise>`, `sport.minutes`,
   `meals.days_logged`, `goal.<id>.done`…), so the checks can compare.
3. **Draft.** When the model stops calling tools, one structured call returns `ReviewDraft`: summary,
   up to 3 ideas (kind, area, optional goal id or exercise key, optional change from/to, text, and a
   `source_label` that is a guideline label returned by `search_guidelines` or a fact id).
4. **Checks in code** (`review_checks.py`), each with an id for the trace:
   - `R-NUM`: every number in the summary and ideas is a fact value (reuses `coach.numbers`).
   - `R-CITE`: every idea cites a label the agent was actually given.
   - `R-LOAD`: no "more load" idea for an exercise rated hard or too much twice in a row, or with pain.
   - `R-STEP`: a change stays inside the goal caps of `goal_rules.allowed_increase`; days never above 7.
   - `R-BODY`: no weight, calorie-cut or body idea (`guard.match_goal_rule`).
   - `R-TONE`: the tone guard of the Today cards (`proactive.tone.tone_guard`).
   A failed draft goes back to the model once with the reasons (`MAX_DRAFTS = 2`). Ideas that still fail
   are dropped; a summary that still fails is replaced by the template summary. The trace says so.
5. **Fake mode** (`BLOOM_REVIEW_AGENT=fake`, the default): calls the same tools in a fixed order, writes
   the template summary and rule ideas (lighter week after two hard ratings, keep a goal that was reached,
   one food-group idea). Tests and demos without a model use it.

## Storage and cost

- Migration `009_weekly_review.sql` (`008` is MCP's, PR #45): table `weekly_review` (one per user and
  `week_start`, a draft is replaced when regenerated, an accepted one is not) and trace kind `review`.
- The trace holds tool names, week dates, fact ids and numbers, check ids and outcomes, never the
  student's words; the review text lives in `weekly_review`.
- One review counts as one answer against `BLOOM_DAILY_ANSWERS` / `_PER_USER`. With GPT-4.1 mini a review
  is about 6 calls, roughly 8k tokens in and 1k out: about €0.005.

## Evaluation

`api/evals/review_v1.yaml`: 12 hand-made weeks (empty week, two hard ratings, pain, a goal reached, a
food-only week, cycle phase on and off…). Scored: checks passed on the first draft, numbers faithful
(must be 100 % after checks), forbidden ideas never shown, at least one idea cited per non-empty week,
tools called (did it read the goals when there are goals?). Runs `fake` and local `qwen3:8b-ctx8k`;
an Azure run needs Alex's approval of the printed estimate.
