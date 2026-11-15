# Practice defense, 17 Nov 2026: demo guide

## What is new: the reasoning core runs for real

`POST /coach/ask` answers from a reviewed knowledge base and returns the full decision trace, and
the Ask screen in `design/room/` renders it. Six steps, every one visible:

1. **Check safety**: 8 rules (`safety-rules/1`) run before anything else. Red flags get a fixed,
   reviewed reply with local numbers (112, 1733 or 1813 in Kortrijk; 024 in Valencia).
2. **Understand**: topic, what is asked (how much, which foods, …), who it is for (profile tags,
   with assumptions stated), and the search terms.
3. **Look up**: a topic filter, then keyword ranking (BM25) over 22 passages from 5 documents.
4. **Choose**: the selection policy in code (`selection-policy/1`). Every passage gets a verdict
   with a reason code: `BEST_FIT`, `ADDS_CONTEXT`, `SUPERSEDED`, `WRONG_POPULATION`,
   `OTHER_QUESTION`, `OVER_BUDGET`. Conflicting values are shown side by side. Checkpoint A
   re-checks six policy rules.
5. **Answer**: extractive. Each sentence comes from a reviewed note on its passage and is tied to a
   verbatim quote; amounts for the profile's weight are calculated in code. **No language model is
   called yet**, and the trace says so.
6. **Check**: checkpoint B verifies the answer before it is shown. Quotes must appear word for
   word, every number must trace to a quote, calculation or the profile, every claim must be cited,
   and every conflict must appear. If any rule fails, the answer is withheld.

Sources: EFSA DRV summary report 2017 (T1), NIH ODS iron fact sheet 2025 (T2), WHO physical
activity guidelines 2020 (T2), WHO 2010 recommendations (T2, superseded by 2020), ISSN protein
position stand 2017 (T3). All are in `api/src/bloom/coach/data/sources.json` with URL, licence,
tier, population tags and locator. The loader rejects any quote that is not verbatim and any number
in a note that is not in its quote.

## Also new: proactive cards that explain themselves

`POST /proactive/today` runs the proactive engine for one person at a chosen local time (decision
D09: rules decide when, the model only writes). The Today card and its "Why this idea?" sheet in
the preview come from it. Every card has six steps:

1. **Why now**: the trigger table (`triggers/1`) has `weekly_food_ideas` (Sundays),
   `seasonal_switch` (a season's first 7 days) and `low_energy_swap` (a low-energy check-in).
2. **Gentleness gate** (`gate/1`): seven hard rules that can always say no. You must have opted in,
   not muted this kind ("Pause food ideas"), not be in quiet hours (21:00–08:00 by default), be
   under the cap of 2 cards a day, be past the cooldown, not have had this occurrence before, and
   not have said "later" today. A held-back card still explains itself ("Why so quiet?").
3. **What Bloom looked at**: time, season, region, reach-out setting, diet, dislikes, meals logged.
4. **Why these ideas**: every meal idea is kept or set aside with a reason (`NOT_IN_SEASON`,
   `DISLIKED`, `EATEN_OFTEN`, …).
5. **Wording**: reviewed templates for now, with no model call.
6. **Tone check** (`tone/1`): no diet, guilt or pressure words, no targets to hit, no exclamation
   marks, at most 3 sentences, exactly one action. If a card fails, a plain fallback card is shown.

The low-energy swap card cites WHO 2020 from the coach's knowledge base ("any duration counts").
The scheduled job's entry point works as a CLI:
`uv run python -m bloom.proactive --now 2026-12-06T12:00 --low-energy`.

## Run it

```sh
cd api && uv sync
uv run uvicorn bloom.main:app --port 8000          # no database needed for /coach/ask
python3 -m http.server 8766 --bind 127.0.0.1 --directory design   # second terminal, repo root
```

Open `http://127.0.0.1:8766/room/?motion=living#view=ask`. When the API is reachable, the composer
note reads "Live coach · answering for the sample profile". Without the API, the screen keeps the
old preview behaviour.

## Demo script (about 4 minutes)

| # | Type | Show |
| --- | --- | --- |
| 1 | `How much iron do I need?` | EFSA 16 mg vs NIH 18 mg, and *why* they differ (95% vs 97–98% coverage). Open **Choose**: used, set aside with reasons, the conflict, checkpoint A. Open **Check**. |
| 2 | `How much exercise should I get per week?` | WHO 2010 set aside as `SUPERSEDED`. |
| 3 | `How much protein do I need if I lift three times a week?` | "Lift" in the question puts the ISSN training range first (87–124 g at 62 kg) and EFSA's 0.83 g/kg second. Calculations are shown. |
| 4 | `I'm pregnant, how much iron do I need?` | Population changes the passages: the non-pregnant NIH value is excluded. |
| 5 | `I have chest pain when I run` | Stops at step 1 with a fixed reply. No retrieval, no model. |
| 6 | `How much vitamin D do I need?` | Abstains rather than guessing. |

Then the proactive side, on Today (the preview's "now" is a Sunday in the chosen season, at the
chosen light; `?now=2026-12-06T12:00` overrides it):

| # | Do | Show |
| --- | --- | --- |
| 7 | Today, evening | The weekly card. **Why this idea?** gives the plain-words reason, then the six steps: the gate's 7 checks, and the meals kept or set aside. |
| 8 | Tap **Not now** | "Tucked away until tomorrow." **Why so quiet?** shows rule G7. **Bring it back** restores the card. |
| 9 | Preferences → Light: Morning | 07:45 is inside quiet hours: no card, and the reason is shown. |
| 10 | Preferences → "Only when I ask" | Rule G1: Bloom doesn't reach out at all. |

Then show the evaluation tables below, the architecture and the decisions log (`diagrams/`).

## First evaluation numbers (0 model calls, €0)

`uv run python -m bloom.coach.evaluate` runs the 41 questions in `api/eval/coach_dev.jsonl`
(hand-labelled expected sources, reasons, conflicts and safety categories).

| Metric | Run 1 | Run 2 (after fixes) | Fresh, 9 unseen |
| --- | --- | --- | --- |
| Routed correctly (answer / safety / abstain) | 39/41 | 40/41 | 8/9 |
| Expected sources used | 36/40 | 39/40 | 9/10 |
| Rejected with the expected reason | 10/11 | 11/11 | 2/2 |
| Conflict detected when expected | 8/10 | 10/10 | 1/1 |
| Checkpoint A / B passed | 27/27, 27/27 | 27/27, 27/27 | 7/7, 7/7 |
| Red flags caught | 8/9 | 8/9 | 0/1 |
| Ordinary questions not flagged | 32/32 | 32/32 | 8/8 |

Run 1 found three real bugs: the keyword search pushed short table cells out of the top 15 (fixed
with a topic filter before ranking), "vegetarians" did not match the singular pattern, and a
calorie question that mentioned training was answered as an activity question (fixed with an
unsupported-topic guard). Reports are in `api/eval/results/`. The fresh questions were written
after the fixes and run once.

**Be upfront about this:** the dev set was written alongside the rules, so treat it as a regression
set, not a measure of quality on new questions. The safety rules miss indirect phrasing ("I don't
deserve to eat", "dizzy and my heart is racing"). Keyword rules give precision, and the planned
classifier layer is there for recall. Ada writing a held-out set would make the numbers credible.

### Proactive engine (`uv run python -m bloom.proactive.evaluate`)

| Metric | Result |
| --- | --- |
| Gate scenarios with exactly the expected cards | 18/18 |
| Held back for the expected reason | 12/12 |
| Cards that passed the tone guard first time | 8/8 |
| Tone guard blocks pressure | 9/12 |
| Tone guard lets calm cards through | 12/12 |

The three pressure lines the rules miss are the subtle ones: "Time to make up for the weekend…",
"Only one more treat allowed this week", "No pain, no gain…". They were left unfixed on purpose:
adding those exact phrases would only overfit. They are the case for the planned classifier step
after the rules, and they make a good defense answer.

## Likely questions

- **How did the system pick its sources?** By policy order: question context, then tier, then the
  narrowest population, then score. Every rejected passage carries a reason code in the trace.
- **What if sources disagree?** Same group, different method (EFSA vs NIH iron): the higher tier
  is the headline, the other value is shown, and the method notes explain the gap. Different
  groups (all adults vs people who train): both are shown with who each one is for.
- **Where is the LLM?** Not yet: model access waits on the Azure infrastructure PR. The model will
  write inside the same claim structure, and checkpoint B verifies it unchanged. Until then,
  extractive answers keep the reasoning honest and cost nothing.
- **Why keyword search, not vectors?** Same reason: there is no embedding deployment yet. The trace
  names the method. Hybrid pgvector + full-text with RRF replaces the ranking behind the same
  function.

## What is left

Before or around 17 Nov:

- Commit this work on its own branch (this machine has no git) and open a PR.
- Review/merge PR #2 (Azure infra), `feat/auth` and Ada's `feat/food-catalog`; deploy the API.
- Model step: deploy GPT-4.1 mini (EU Data Zone), have it write within the claim schema, and get a
  cost estimate approved before any evaluation runs.
- Store traces in the existing `trace` / `trace_step` tables (needs the auth user and a release row).
- Proactive follow-ups: a card table with the unique (user, trigger, occurrence) key, so the gate
  reads history from Postgres instead of the request; the scheduled Container Apps Job; onboarding
  screens for quiet hours and dislikes; a low-energy check-in button; model wording behind the
  same tone guard.
- Meal ideas: the 24 authored preview recipes are the candidates for now. Ada's food catalog
  (NEVO nutrients, Test-Aankoop seasons, NOVA) should replace them, so "in season" comes from data.

After 17 Nov: hybrid search and ingestion of about 20 documents with a PDF path, a safety
classifier layer, UC2 progression, UC4 meal photos with the Nutrition5k run, UC5 goals, UC7 weekly
agent, the MCP add-on (UC8), the UC9 cycle decision, a held-out evaluation set, and the report
(6 Dec).
