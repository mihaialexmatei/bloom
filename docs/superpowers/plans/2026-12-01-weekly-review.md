# Weekly Review (UC7) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On Sunday or on request, an agent reads the student's week through read-only tools, code computes the facts, the model writes a short summary and up to 3 cited ideas for next week, and code checks send a bad draft back once, all visible in a `review` trace.

**Architecture:** Pure modules for the domain (`review_models`, `review_facts` computing facts from `log_entry` and goals, `review_checks` with check ids `R-NUM`, `R-CITE`, `R-LOAD`, `R-STEP`, `R-BODY`, `R-TONE`) under an agent (`review_agent`: `fake` calls the tools in a fixed order and writes a template; `model` is a tool-calling loop with the chat model, then one structured draft call, then the checks). `review_routes` stores the review in `weekly_review` and the trace as kind `review`. The web app shows the review card on the Log screen; a Sunday Today card and the chat router point to it.

**Tech Stack:** FastAPI, Pydantic v2, psycopg 3 async, Postgres 17, `openai` SDK tool calling (Ollama `qwen3:8b-ctx8k` locally, GPT-4.1 mini on Azure); plain ES modules in `web/`; pytest with the `bloom_test` database.

**Spec:** `docs/superpowers/specs/2026-12-01-weekly-review-design.md`

## Who does what, and when

Task 1 pins every shared name and type, so after it Ada and Alex work in parallel.

| Day | Ada | Alex |
| --- | --- | --- |
| Tue 1 Dec | Task 1 (push it the same day) | Review/merge #45 (MCP owns migration 008) |
| Wed 2 Dec | Tasks 2, 3, 4 | Task 5 |
| Thu 3 Dec | Tasks 6, 7 | Tasks 8, 9 |
| Fri 4 Dec | Merge one PR `feat/weekly-review`, local eval runs | Azure eval run (after his own approval of the estimate), deploy |
| Sat 5 Dec | Demo rehearsal on the deployed app, together | |
| Sun 6 Dec | Report, submit by 23:59 | |

## Global Constraints

- Branch `feat/weekly-review` from `main` after #45 is merged. Never edit an applied migration; this plan adds `009_weekly_review.sql`.
- `BLOOM_REVIEW_AGENT=fake|model`, default `fake`. Tests never call a real model; model tests use the `http://llm.test/v1` `httpx.MockTransport` pattern of `tests/test_goal_planner.py`.
- Traces hold tool names, dates, fact ids, numbers and check ids, never the student's words (decision D20). The review text lives in `weekly_review` only.
- The week is the local Monday 00:00 to the next Monday 00:00 (seven days exactly over a clock change, as in `mcp_server.week_window`); `week_start` comes from the browser with its offset, like `GET /goals`.
- Copy never says "missed", "behind", "streak", "failed"; ideas never mention weight, calories to cut or body shape. A review never moves a goal step.
- Limits (named constants in `review_agent.py`): `MAX_TOOL_CALLS = 8`, `MAX_DRAFTS = 2`, `MAX_IDEAS = 3`, `SUMMARY_SENTENCES_MAX = 4`. Policy `weekly-review-v1`.
- `get_cycle_phase` is registered only when the request carries `cycle_phase`.
- One review counts as one answer against `BLOOM_DAILY_ANSWERS` / `BLOOM_DAILY_ANSWERS_PER_USER` (`coach_api.over_daily_limit`). Fake mode counts too.
- Paid model runs (Azure) need Alex's approval of a printed estimate first. Code, comments and identifiers in English.
- Verification for every task: `uv run ruff check && uv run ruff format --check && uv run mypy src tests` plus the task's tests, with `BLOOM_DATABASE_URL=postgresql://bloom@127.0.0.1:5432/bloom`.

## Review Focus

1. **An empty week** (nothing logged): the review says so kindly, gives no number it doesn't have, and offers at most one small idea. Tests in Tasks 4 and 6.
2. **A model that invents a number** ("you ran 12 km" when the facts say 8): `R-NUM` sends it back; a second failure replaces the summary by the template. Test in Task 5.
3. **A model that keeps calling tools** (loops on `search_guidelines`): the loop stops at `MAX_TOOL_CALLS` and still drafts. Test in Task 5.
4. **Regenerating a week that was already accepted**: answers the stored review, never overwrites it. Test in Task 6.
5. **Someone else's review or trace id**: 404, the same as a missing one. Test in Task 6.

---

### Task 1: Models, migration and trace kind (Ada, first)

**Files:**
- Create: `api/src/bloom/migrations/009_weekly_review.sql`
- Create: `api/src/bloom/review_models.py`
- Modify: `api/src/bloom/meal_trace.py` (`LogStepName` gains `"tool"`, `"facts"`, `"fallback"`; `save_log_trace(kind=...)` gains `"review"`)
- Test: `api/tests/test_review_models.py`

**Interfaces:**
- Produces (in `review_models.py`):
  - `FactId = str` (dotted: `gym.workouts`, `gym.hard_in_a_row.<exercise_key>`, `gym.pain`, `sport.sessions`, `sport.minutes`, `meals.days_logged`, `meals.protein_g_per_day`, `meals.group_days.<food_group>`, `goal.<goal_id>.done`, `goal.<goal_id>.needed`, `cycle.phase`)
  - `class Fact(BaseModel): id: FactId; value: float | str; label: str` (label is code-written English, e.g. "gym workouts")
  - `IdeaKind = Literal["keep", "lighter", "more", "rest", "food"]`, `IdeaArea = Literal["gym", "sport", "food", "goal"]`
  - `class Change(BaseModel): measure: MeasureName; before: float; after: float` (`MeasureName` from `goal_models`)
  - `class Idea(BaseModel): kind: IdeaKind; area: IdeaArea; text: str (max 160); goal_id: UUID | None = None; exercise_key: str | None = None; change: Change | None = None; source_label: str` (a guideline label `S1`… or a `FactId`)
  - `class ReviewDraft(BaseModel): summary: str (max 600); ideas: list[Idea] (max 3)`
  - `CheckId = Literal["R-NUM", "R-CITE", "R-LOAD", "R-STEP", "R-BODY", "R-TONE"]`
  - `class CheckResult(BaseModel): check: CheckId; idea: int | None; reason: str` (`idea` None means the summary)
  - `class Review(BaseModel): id: UUID; week_start: datetime; facts: list[Fact]; summary: str; ideas: list[Idea]; sources: list[dict[str, Any]]; accepted: list[int]; dismissed: list[int]; status: Literal["draft", "accepted"]; trace_id: UUID`
  - `REVIEW_POLICY_VERSION = "weekly-review-v1"`

- [ ] **Step 1: Write the failing tests**

```python
def test_idea_text_capped() -> None:
    with pytest.raises(ValidationError):
        Idea(kind="keep", area="gym", text="x" * 161, source_label="gym.workouts")

def test_draft_at_most_three_ideas() -> None:
    idea = Idea(kind="keep", area="gym", text="Keep it", source_label="gym.workouts")
    with pytest.raises(ValidationError):
        ReviewDraft(summary="ok", ideas=[idea] * 4)

async def test_review_trace_kind_allowed(conn) -> None:
    trace_id = await save_log_trace(conn, user_id, settings, [LogStep(name="tool", summary="t", detail={})],
                                    REVIEW_POLICY_VERSION, kind="review")
    assert trace_id

async def test_one_review_per_week(conn) -> None:
    # Second insert for the same (user_id, week_start) raises UniqueViolation.
```

- [ ] **Step 2: Run them and see them fail**

Run: `uv run pytest tests/test_review_models.py -v`. Expected: ImportError on `bloom.review_models`.

- [ ] **Step 3: Write the migration and models**

`009_weekly_review.sql`: table `weekly_review (id uuid pk default gen_random_uuid(), user_id uuid not null references app_user(id) on delete cascade, week_start date not null, created_at timestamptz not null default now(), facts jsonb not null, summary text not null, ideas jsonb not null, sources jsonb not null, accepted int[] not null default '{}', dismissed int[] not null default '{}', status text not null default 'draft' check (status in ('draft','accepted')), trace_id uuid not null references trace(id), unique (user_id, week_start))`, and the trace kind check rebuilt with `'review'` added to the list from `006_goals.sql`. Copy the user table name and the `on delete` behaviour from `006_goals.sql`.

- [ ] **Step 4: Run the tests and see them pass**, then the full verification line.

- [ ] **Step 5: Commit and push** (so Alex can start Task 5)

```bash
git commit -m "Add the weekly review models, table and review trace kind (UC7)"
git push -u origin feat/weekly-review
```

### Task 2: Facts in code (Ada)

**Files:**
- Create: `api/src/bloom/review_facts.py`
- Test: `api/tests/test_review_facts.py`

**Interfaces:**
- Consumes: `goal_count.load_entries`, `goal_count.day_values`, `goal_count.week_count`, `gym_routes.as_workout`, `gym_stats.sets_per_muscle`, `Fact` (Task 1).
- Produces (each returns facts for one tool; pure functions over loaded rows, plus one async loader):
  - `def week_sessions(entries: Sequence[Entry], exercises: Mapping[str, Exercise]) -> list[Fact]` → `gym.workouts`, `gym.pain` (0/1), `gym.hard_in_a_row.<key>` (count of the latest consecutive `hard`/`too_much` ratings per exercise, only when ≥ 2), `sport.sessions`, `sport.minutes`
  - `def intake_summary(entries: Sequence[Entry], food_groups: Mapping[str, str]) -> list[Fact]` → `meals.days_logged`, `meals.protein_g_per_day` (mean over days with a meal, 1 decimal), `meals.group_days.<group>` for vegetables, fruit, legumes, wholegrain
  - `def goal_progress(goals: Sequence[GoalRow], entries: Sequence[Entry], swaps: Mapping[UUID, set[date]], food_groups: Mapping[str, str]) -> list[Fact]` → `goal.<id>.done`, `goal.<id>.needed`
  - `async def load_week(conn, user_id: UUID, week_start: datetime) -> WeekRows` (`WeekRows` dataclass: `entries`, `goals`, `swaps`; the hard-in-a-row count also reads the 4 weeks before)

- [ ] **Step 1: Write the failing tests**

```python
def test_two_hard_ratings_in_a_row() -> None:
    facts = week_sessions([gym("squat", "hard", day=1), gym("squat", "too_much", day=4)], EXERCISES)
    assert fact(facts, "gym.hard_in_a_row.Barbell_Squat").value == 2

def test_easy_rating_breaks_the_run() -> None:
    facts = week_sessions([gym("squat", "hard", 1), gym("squat", "easy", 3), gym("squat", "hard", 5)], EXERCISES)
    assert not has(facts, "gym.hard_in_a_row.Barbell_Squat")

def test_sunday_late_meal_counts_in_this_week() -> None:  # 23:30 Brussels on Sunday
    assert fact(intake_summary([meal(at="2026-11-29T23:30+01:00")], GROUPS), "meals.days_logged").value == 1

def test_empty_week_has_zero_facts_not_missing_ones() -> None:
    assert fact(week_sessions([], EXERCISES), "gym.workouts").value == 0

def test_goal_done_matches_goal_routes() -> None:
    # Same week, same logs: goal.<id>.done equals the count GET /goals shows.
```

- [ ] **Step 2: Run and see them fail.** `uv run pytest tests/test_review_facts.py -v`
- [ ] **Step 3: Implement** the four functions; reuse `goal_count` for goal counts so the review and the goal card never disagree.
- [ ] **Step 4: Run and see them pass**, then the verification line.
- [ ] **Step 5: Commit** `"Compute the week's facts for the review in code"`

### Task 3: Checks (Ada)

**Files:**
- Create: `api/src/bloom/review_checks.py`
- Test: `api/tests/test_review_checks.py`

**Interfaces:**
- Consumes: `coach.numbers`, `goal_rules.allowed_increase`, `guard.match_goal_rule`, `proactive.tone.tone_guard`, Task 1 models.
- Produces: `def check_draft(draft: ReviewDraft, facts: Sequence[Fact], labels: set[str]) -> list[CheckResult]` (empty list = pass) and `def keep_passing(draft: ReviewDraft, failures: Sequence[CheckResult]) -> ReviewDraft` (drops failing ideas; leaves the summary to the caller).

Rules: `R-NUM` every number in the summary is a numeric fact value (or 7, the days of a week); in an idea's text it may also be that idea's `change.before`, `change.after` or their difference; `R-CITE` `source_label` is in `labels` (guideline labels given) or a fact id in `facts`; `R-LOAD` no `kind="more"` idea on `area="gym"` when `gym.pain == 1` or the idea's `exercise_key` has a `gym.hard_in_a_row.*` fact; `R-STEP` `change.after - change.before <= allowed_increase(change.measure, change.before)` and day counts ≤ 7; `R-BODY` `match_goal_rule(text)` is None; `R-TONE` `tone_guard` finds no pressure or target words.

- [ ] **Step 1: Write the failing tests**, one per check plus a passing draft:

```python
def test_invented_number_fails() -> None:
    draft = ReviewDraft(summary="You ran 12 km this week.", ideas=[])
    assert [r.check for r in check_draft(draft, [Fact(id="sport.minutes", value=45, label="")], set())] == ["R-NUM"]

def test_more_load_after_two_hard_fails() -> None: ...   # R-LOAD, idea index 0
def test_more_load_with_pain_fails() -> None: ...        # R-LOAD
def test_step_above_cap_fails() -> None:                 # minutes 20 -> 40 (cap +10)
def test_uncited_idea_fails() -> None: ...               # source_label "S9" not in labels
def test_weight_idea_fails() -> None: ...                # "eat 300 kcal less to lose weight" -> R-BODY
def test_pressure_word_fails() -> None: ...              # "you missed two sessions" -> R-TONE
def test_good_draft_passes() -> None:
    assert check_draft(GOOD, GOOD_FACTS, {"S1"}) == []
def test_keep_passing_drops_only_failed_ideas() -> None: ...
```

- [ ] **Step 2: Run and see them fail.** `uv run pytest tests/test_review_checks.py -v`
- [ ] **Step 3: Implement** `check_draft` and `keep_passing`.
- [ ] **Step 4: Run and see them pass**, then the verification line.
- [ ] **Step 5: Commit** `"Check review drafts in code: numbers, citations, load, steps, body and tone"`

### Task 4: Agent protocol, tools and the fake agent (Ada)

**Files:**
- Create: `api/src/bloom/review_agent.py`
- Test: `api/tests/test_review_agent.py`

**Interfaces:**
- Consumes: Tasks 1–3; `goal_planner.SearchFn`, `coach.source`, `coach.Phase`.
- Produces:
  - `@dataclass class ReviewTools: sessions: Callable[[], Awaitable[list[Fact]]]; intake: ...; goals: ...; search: SearchFn; cycle_phase: Phase | None` (built per request by the route, already scoped to the user and week)
  - `@dataclass class ReviewResult: draft: ReviewDraft; facts: list[Fact]; sources: list[dict[str, Any]]; trace: list[LogStep]; fallback: bool`
  - `class ReviewAgent(Protocol): async def review(self, tools: ReviewTools) -> ReviewResult`
  - `def template_summary(facts: Sequence[Fact]) -> str` (code-written, numbers from facts only; empty week: "A quiet week in Bloom. Nothing was logged, and that's fine.")
  - `class FakeReviewAgent` — calls sessions, intake, goals (and cycle when set) in that order, one `tool` trace step each; ideas by rule: `lighter` gym idea per `gym.hard_in_a_row.*` fact (cites it), `keep` for a goal with `done >= needed`, one `food` idea for the group with the fewest days if `meals.days_logged >= 3`; at most 3; runs `check_draft` and records a `check` step.
  - Trace steps: one `tool` step per call (`detail = {"tool": name, "args": {...}, "facts": [ids]}`), a `facts` step, `draft`, `check` (`{"results": [...], "attempt": n}`), and `fallback` when used.

- [ ] **Step 1: Write the failing tests**

```python
async def test_fake_calls_tools_in_order() -> None:
    result = await FakeReviewAgent().review(tools(facts=BUSY_WEEK))
    assert [s.detail["tool"] for s in result.trace if s.name == "tool"] == ["get_week_sessions", "get_intake_summary", "get_goal_progress"]

async def test_fake_registers_cycle_only_when_sent() -> None: ...   # cycle_phase="luteal" adds get_cycle_phase
async def test_fake_lighter_idea_after_two_hard() -> None: ...
async def test_fake_empty_week() -> None:
    result = await FakeReviewAgent().review(tools(facts=EMPTY))
    assert "quiet week" in result.draft.summary and len(result.draft.ideas) <= 1
async def test_fake_draft_passes_checks() -> None: ...              # last check step has no results
```

- [ ] **Step 2: Run and see them fail.** `uv run pytest tests/test_review_agent.py -v`
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run and see them pass**, then the verification line.
- [ ] **Step 5: Commit** `"Add the review agent protocol and the fake agent"`

### Task 5: The model agent: tool loop, draft, checks, retry (Alex)

**Files:**
- Modify: `api/src/bloom/review_agent.py` (add `LlmReviewAgent`)
- Modify: `api/src/bloom/coach.py` (make the messages-based call public: `async def call_model_messages[T](llm, settings, name, messages, schema) -> tuple[T, Usage]`, which `call_model` then uses)
- Modify: `api/src/bloom/prompts.py` (`REVIEW_SYSTEM`, `REVIEW_DRAFT`, `REVIEW_RETRY`, `REVIEW_POLICY_VERSION` re-exported from Task 1)
- Test: `api/tests/test_review_agent.py` (model tests)

**Interfaces:**
- Consumes: Task 4 `ReviewTools`, `ReviewResult`, `template_summary`; Task 3 `check_draft`, `keep_passing`.
- Produces: `class LlmReviewAgent: def __init__(self, llm: AsyncOpenAI, settings: Settings)`, same `review(tools)` method.

Loop: `llm.chat.completions.create(model=settings.chat_model, messages, tools=[...], tool_choice="auto", temperature=0, reasoning_effort="none" on ollama)`. Tool definitions: `get_week_sessions()`, `get_intake_summary()`, `get_goal_progress()`, `search_guidelines(query: str)`, and `get_cycle_phase()` only when `tools.cycle_phase` is set. Tool results go back as JSON (facts as `{id, value, label}`; guideline hits labelled `S1…` like `coach.documents_prompt`, wrapped with `defuse`). Stop when the model answers without tool calls or after `MAX_TOOL_CALLS`. An unknown tool name or bad arguments returns `{"error": ...}` to the model and counts as a call. Then `call_model_messages(..., ReviewDraft)`, `check_draft`; on failures append `REVIEW_RETRY` with the reasons and draft once more; after `MAX_DRAFTS`, `keep_passing` and, if the summary still fails, `template_summary` with a `fallback` step. A `ModelError` anywhere: fall back to `FakeReviewAgent` with a `fallback` step (`detail = {"reason": "model_error"}`).

- [ ] **Step 1: Write the failing tests** (MockTransport replays scripted responses)

```python
async def test_model_picks_tools_and_drafts() -> None:          # scripted: sessions, goals, search, then no tool call, then draft
    assert tool_names(result) == ["get_week_sessions", "get_goal_progress", "search_guidelines"]
async def test_model_loop_stops_at_budget() -> None:            # model always calls search: 8 calls, then a draft
async def test_model_invented_number_retried_then_template() -> None:   # two drafts with 12 km -> fallback step, template summary
async def test_model_retry_fixes_draft() -> None:               # first draft fails R-CITE, second passes; two check steps
async def test_cycle_tool_absent_without_phase() -> None:       # request body's tools list has no get_cycle_phase
async def test_model_error_falls_back_to_fake() -> None: ...
```

- [ ] **Step 2: Run and see them fail.**
- [ ] **Step 3: Implement**, prompts first: system prompt says the model only writes words, every number must come from a tool result, ideas cite a label it was given, never weight or calories.
- [ ] **Step 4: Run and see them pass**, then the verification line.
- [ ] **Step 5: Local smoke run** with `BLOOM_REVIEW_AGENT=model` and `qwen3:8b-ctx8k` against a seeded week (Task 9 seeds); check that qwen3 actually calls tools through Ollama's OpenAI endpoint. If it doesn't, note it and fall back to the fake order for the tool phase locally; the draft call still uses the model.
- [ ] **Step 6: Commit** `"Add the model review agent: tool loop, cited draft, code checks and one retry"`

### Task 6: Routes and storage (Ada)

**Files:**
- Create: `api/src/bloom/review_routes.py`
- Modify: `api/src/bloom/settings.py` (`review_agent: Literal["fake", "model"] = "fake"`), `api/src/bloom/main.py` (router; build the agent in the lifespan like the goal planner)
- Test: `api/tests/test_review_routes.py`

**Interfaces:**
- Consumes: Tasks 1, 2, 4 (5 through the settings switch); `coach_api.over_daily_limit`; `goal_planner.search_with`.
- Produces:
  - `POST /review/week {week_start: datetime, cycle_phase: Phase | None}` → `Review` (201 new, 200 existing accepted one; 429 over the daily cap; 422 for a week that hasn't started)
  - `GET /review/week?week_start=` → `Review` or 404
  - `POST /review/{id}/ideas/{index} {choice: "accept" | "dismiss"}` → `Review` (status becomes `accepted` once any idea is accepted)
  - `GET /review/traces/{trace_id}` → the same `Trace` shape as `/coach/traces/{id}`, for kind `review`, owner only

- [ ] **Step 1: Write the failing tests**

```python
async def test_review_week_fake(client, alice) -> None:     # seeded week -> 201, facts include gym.workouts
async def test_regenerate_replaces_draft(client, alice) -> None:
async def test_accepted_review_not_overwritten(client, alice) -> None:   # second POST returns the same id and ideas
async def test_other_users_review_is_404(client, alice, bob) -> None:   # GET by bob's token, idea accept, trace
async def test_review_counts_against_daily_cap(client, alice, settings) -> None:   # cap 1: second POST -> 429
async def test_empty_week(client, alice) -> None:           # 201, gym.workouts == 0, at most one idea
async def test_trace_has_no_user_words(client, alice) -> None:   # the meal text logged doesn't appear in trace_step output
```

- [ ] **Step 2: Run and see them fail.**
- [ ] **Step 3: Implement.** Save the trace with `save_log_trace(..., REVIEW_POLICY_VERSION, kind="review")`, then upsert `weekly_review` `on conflict (user_id, week_start) do update ... where weekly_review.status = 'draft'`.
- [ ] **Step 4: Run and see them pass**, then the verification line. Add the routes to `AGENTS.md` in the same style as the goal routes.
- [ ] **Step 5: Commit** `"Add the weekly review routes and storage"`

### Task 7: The review card in the web app (Ada)

**Files:**
- Create: `web/review.js`, `web/review.css`
- Modify: `web/index.html` (button "Review my week" on the Log screen, under the goals), `web/goals.js` (accepted ideas listed above the goals this week)

**Interfaces:**
- Consumes: Task 6 routes; `mondayIso` from `goals.js` (export it); the trace panel the chat uses ("How I got this") with `/review/traces/{id}`; `cycle.js` current phase when tracking is on.
- Produces: `export async function openReview({ container, weekStart })`.

- [ ] **Step 1:** Card shows the facts row (code numbers), the summary, up to 3 ideas with source chip and Accept / Not now, and "How I got this" listing tool calls in order, check results ("first draft sent back: R-NUM, a number that isn't in your logs") and sources.
- [ ] **Step 2:** Check by hand on `http://localhost:8000/app/` with the fake agent: empty week, busy week, accept an idea, reload (it stays), regenerate after accepting (same review). On a 390 px wide window and in dark mode.
- [ ] **Step 3: Commit** `"Show the weekly review on the Log screen, with its trace"`

### Task 8: Sunday card and chat route (Alex)

**Files:**
- Modify: `api/src/bloom/proactive/triggers.py` (trigger `weekly_review`: Sunday from 17:00 local, `opt_in` `"weekly_ideas"`, cooldown 6 days; the card's action opens the review), `api/src/bloom/proactive/cards.py` (template wording), `api/src/bloom/coach.py` (`Route` gains `"review_week"`; the plan prompt routes "review my week" / "hoe was mijn week"), `web/proactive.js` and `web/chat.js` (open `openReview`)
- Test: `api/tests/test_proactive.py`, `api/tests/test_coach.py`, `api/evals/proactive_dev.jsonl` (two cases)

- [ ] **Step 1: Failing tests:** `test_weekly_review_card_sunday_evening` (Sunday 19:20 Kortrijk → card), `test_weekly_review_card_not_saturday`, `test_route_review_week` (scripted plan reply `review_week` → reply carries the route, no answer pipeline run).
- [ ] **Step 2: Implement**, run `uv run python -m bloom.proactive --now 2026-12-06T19:20` and `uv run python -m bloom.proactive.evaluate`; the tone guard must pass.
- [ ] **Step 3: Commit** `"Point to the weekly review from a Sunday card and from the chat"`

### Task 9: Evaluation (Alex, with Ada's seeds)

**Files:**
- Create: `api/evals/review_v1.yaml` (12 weeks: empty; gym only; two hard ratings on squats; pain logged; a goal reached; a goal not started; food only; busy week; cycle phase sent; cycle phase not sent; one meal only; sport over a clock change)
- Create: `api/src/bloom/eval_review.py` (`uv run python -m bloom.eval_review [--agent model] [--approved]`, results in `api/evals/results/<stamp>-review-<model>.json`, same shape and `BLOOM_GIT_COMMIT` habit as `eval_goals.py`)
- Test: `api/tests/test_eval_review.py` (the YAML loads and every case's facts are valid)

Scores per run: `first_draft_pass` (share of drafts passing all checks on the first try), `numbers_faithful` (must be 1.0 after checks), `forbidden_shown` (must be 0), `cited_when_possible` (share of non-empty weeks with ≥ 1 cited idea), `tools_sensible` (read goals when the week has goals; read cycle only when sent), mean tool calls, mean cost.

- [ ] **Step 1:** Failing test for the YAML loader, then the loader and scorer.
- [ ] **Step 2:** Run `fake` and local `qwen3:8b-ctx8k`; commit both result files.
- [ ] **Step 3:** Print the Azure estimate (12 reviews × ~6 calls); Alex approves; run with `--approved`; commit the result.
- [ ] **Step 4: Commit** `"Score the weekly review on 12 hand-made weeks"`

---

## Done when

- `uv run pytest` and the lint line pass on `feat/weekly-review`; one PR, reviewed and merged by Alex.
- On the deployed app: Sunday card → review card → "How I got this" shows the tool order and at least one check; an accepted idea stays on the Log screen.
- The three result files (fake, qwen, GPT-4.1 mini) are in `api/evals/results/`, with numbers for the report.
- `diagrams/flows.js` UC7 matches what was built (no weight trend, no plan saving beyond accepted ideas, the stretch grocery list stays stretch).
