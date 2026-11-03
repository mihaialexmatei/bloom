# Food logging by text (UC4, text path): design

Date: 3 Nov 2026 · Owner: Ada · Status: approved by Ada (3 Nov 2026)

## Intent

A student types what they ate in plain words ("pasta with chicken and a yogurt") and Bloom answers with a
short, calm card they confirm before anything is saved. This is the text path of UC4 in the design site
(`diagrams/flows.js`, "UC4 Meal"). It is the first feature built on the food catalog
(`api/src/bloom/data/food_catalog.csv`) and a candidate for the 17 Nov demo.

Why it matters: logging has to feel effortless, or students stop. And the project's core rule holds: **the
model never invents numbers**. Nutrition comes from the catalog, computed in code.

## Goals

- One sentence in, one summary card out, saved only after the user confirms.
- Amounts come from what the user said, or else the catalog's normal portion (`portion_g`).
- Foods not in the catalog get three close catalog matches to tap, or "save without numbers".
- Every parse leaves a decision trace (which foods matched, which amounts were assumed and why), in line with
  the project's "How I got this" idea.
- A simple test page so Ada can try the flow end to end.

## Non-goals (this version)

- Meal photos and barcodes (later UC4 work).
- Daily totals, targets and the "you ate very little today" nudge (F18).
- The real app screen: Alex builds the final frontend on top of these API endpoints.
- Splitting a dish (for example "kapsalon") into its parts.
- Sign-in. There is no auth yet; a fixed development user is used until auth lands.

## Anti-goals (a failure even if it works)

- A nutrition number that did not come from the catalog.
- Saving anything without the user's confirmation.
- Any message that judges the meal or suggests eating less.
- Questions before the card ("how many grams?"): logging must not feel like homework.

## The card (chosen: option C, "summary first")

```
Pasta, chicken, yogurt
Good protein for after training
▸ Show foods and amounts
[Save]  Edit
```

- First line: the recognised foods, in the user's language (`name_en` or `name_nl`).
- Second line: one gentle line, **picked by rules in code, never written by the model**. A small fixed set,
  for example: lots of protein, had vegetables or fruit, a light meal, or no line at all. Never negative.
- "Show foods and amounts" opens the list: each food with **small · normal · big** buttons
  (0.5×, 1×, 1.5× of `portion_g`) and an optional grams field.
- Unknown foods show inline: *I don't know "kapsalon" yet. Is it one of these?* three catalog foods, plus
  *save without numbers*.
- Calories and protein are stored, and shown only inside the details, not on the summary.

## How it works

1. **Parse (model).** `POST /meals/parse` with the text. One structured-output call to GPT-4.1 mini (Azure
   OpenAI). The prompt lists the catalog's ids with English and Dutch names; the model returns, per food
   mentioned: `catalog_id` (or `null` if none fits), the user's own words, and an amount if the user gave one
   (grams, or a size word like small, normal, big, 2 pieces). The model returns **no nutrition**.
2. **Check (code).** Every `catalog_id` must exist in the catalog (otherwise treated as unknown). Missing
   amounts become 1 × `portion_g`, marked "assumed". Unknown foods get the three closest catalog names by
   string similarity over `name_en` and `name_nl` (for example `difflib`); no model involved.
3. **Compute (code).** kcal and protein per item = grams × value per 100 g / 100. Gentle line chosen by rules.
4. **Trace.** Write a trace with steps: model parse (model, tokens, cost, duration), catalog match, amounts
   assumed, line rule chosen. Response returns the card plus the trace id.
5. **Confirm (user).** `POST /meals` with the final items (possibly edited). Code recomputes the numbers from
   the catalog; it does not trust numbers sent by the client. Saved as a `log_entry` of kind `meal`.

## Data

Follows the architecture's data model (`diagrams/arch.js`, LOG_ENTRY): **one table for all logs**, with a
`kind` and a JSON payload validated by a Pydantic model per kind. Meals are the first kind; Alex's gym and
sport logs (UC2, UC3) reuse the same table.

New migration `002_log_entry.sql` (migrations are never edited once applied):

- `log_entry`: id, user_id → `app_user` (on delete cascade), kind (`gym`, `sport`, `meal`, `energy`,
  `cycle`), occurred_at, payload jsonb, trace_id → `trace` (nullable), created_at.
- Meal payload (Pydantic): list of items with catalog_id (null for "save without numbers"), name (only
  when catalog_id is null, see the exception below), grams (null when
  unknown), kcal, protein_g, amount_source (`said`, `assumed`, `edited`).
- Allow a trace `kind` of `'log'` (alter the check constraint in the same migration).

Privacy (decision D20: "logs carry ids and numbers only, no prompts in logs"):

- The user's sentence is sent to the model and then dropped. It is not stored in `log_entry` or in trace
  steps. Trace steps store catalog ids, amounts, rule ids, model name, tokens, cost and duration.
- **Exception (Ada's decision):** for a food saved "without numbers" (not in the catalog), the item keeps the
  food's own name as the user wrote it (for example "kapsalon"), trimmed and capped at 60 characters. Only
  that food's name, never the whole sentence. Recorded against D20 so it can be defended.
- *Builder's call:* the model's guessed grams are not stored next to the final grams yet. The UC4 flow says
  that evaluation data needs consent, which does not exist yet; add it with the consent setting later.

## Constraints

- Python 3.13 / FastAPI service in `api/`, same style as the existing code (Pydantic models, strict mypy,
  ruff, pytest against a real test database).
- Model access through managed identity, no keys in code or `.env` committed. The Azure OpenAI account comes
  from PR #2 (not merged yet), so the model call sits behind a small interface with a **fake parser** for
  tests and local work. Tests never call the paid model.
- Any evaluation run with real model calls needs a cost estimate and Alex's approval first (AGENTS.md).
- Branch from `feat/food-catalog` (PR #4), since the catalog is not on `main` yet.

## Before sign-in exists (builder's call)

- The meal routes and the test page are only switched on by a development setting (for example
  `BLOOM_DEV_ROUTES=true`), off by default, so PR previews and production never expose them without auth.
- With that setting on, the API creates one development user at startup (fixed `entra_subject`, for example
  `dev-local`) if it does not exist. No user is seeded by a migration.

## The model call (builder's call)

- The parser sits behind a small interface. Tests and local work use a fake parser.
- The real parser uses the `openai` SDK's Azure client with `azure-identity` (managed identity in Azure,
  `az login` locally). Endpoint and deployment name come from settings; the code is written now and tried
  for real once PR #2 is merged and the Azure OpenAI account exists. Cost in the trace uses the published
  GPT-4.1 mini price, kept in one constant.

## Trace writer

No code writes traces yet, and Ada doesn't think Alex has one. Build a small trace writer in its own module
(registers the release row from `git_commit` and `image_digest` at startup, writes a trace and its steps,
`policy_version` like `meal-parse-v1`), general enough for Alex's UC6 to reuse. Tell Alex about it in the PR.

## Test page

A single static HTML page served by the API in development only (for example `/dev/meal`), unstyled: a text
box, the card, the details list, Save. It exists so Ada can try the flow; it is not the app.

## Left to the builder

- Exact wording of the gentle lines and their thresholds (keep them kind and few).
- Exact prompt text and the structured-output schema.
- Size-word mapping beyond small, normal, big (for example "2 pieces", "a bowl").
- Language detection for the card (simple heuristic is fine, or follow a request parameter).
- Known limitation, write it down rather than solve it: catalog values are "as bought" (for example pasta is
  dry weight, portion 80 g), so grams a user states for cooked food are counted as if raw.
