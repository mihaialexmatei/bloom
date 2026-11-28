# Meal logging by photo (UC4) and suggestions by meaning: design

Date: 24 Nov 2026 · Owner: Ada · Status: approved by Ada (24 Nov 2026)
Branch: `feat/meal-photo`, started from `feat/food-tab-logging` (PR #22, stacked on Alex's `feat/chat-router`).

## Why

UC4 in Alex's flow design (`diagrams/flows.js`) has three ways into one meal card: text, photo and barcode.
Text works since PR #22. A photo is the quickest way to log a plate and is part of what the final demo
(6 Dec 2026) and the report must show, together with an evaluation on real photos.

While testing the text logging, Ada saw the card suggest foods that have nothing to do with what she typed.
The cause: when a food is not in the catalog, `closest()` in `meal_card.py` picks the three suggestions by
spelling (`SequenceMatcher`), so "pesto" can suggest "pasta". A photo of a cafeteria plate will hit unknown
foods even more often, so both parts need matching by meaning. That is Part 1; the photo is Part 2.

## Goals

- **Part 1:** the "Is it one of these?" suggestions are picked by meaning, with the embedding model the
  project already uses (`BLOOM_EMBEDDING_MODEL`). This helps text meals right away.
- **Part 2:** a "Add a photo" button in the Food tab. The photo ends in the same confirm card as a typed
  meal; nothing is saved without Save.
- Every photo parse stores a decision trace, like the text parser does.
- An evaluation on 100 Nutrition5k photos: first free with the local model, then once with GPT-4.1 mini
  after the cost is approved.
- A separate small infra PR that adds Ada as a developer who may call the Azure models from her laptop.

## Non-goals

- Barcode scanning (Open Food Facts): a separate piece of work afterwards (Ada, 24 Nov).
- A consent switch for evaluation data (see Privacy).
- A sentence typed along with the photo: the model gets the image and a fixed prompt only (Alex's design).
- Day totals, targets or the calorie-floor nudge from the UC4 chart: separate pieces.
- More catalog foods: only if the evaluation shows common misses, and then as its own small change.

## Anti-goals

- The model never gives nutrition. kcal and protein come from the catalog only.
- The photo is never stored: not on disk, not in the database, not in a trace, not in logs.
- Nothing that feels like counting: the card keeps the 3 Nov rule (numbers only inside the details).
- No paid model call without asking Ada first; a loop or evaluation run also needs Alex's approval of a
  cost estimate (AGENTS.md).

## Constraints

- Deadline 6 Dec 2026, and nothing in the project is dropped: about 3 days of work in total.
- Local development uses Ollama only (free): `qwen2.5vl` for vision (already pulled on Ada's laptop),
  `qwen3-embedding:0.6b` for embeddings. Azure (GPT-4.1 mini, text-embedding-3-small, both already in
  `infra/main.bicepparam`) comes later through the same settings.
- Ollama's OpenAI endpoint ignores `num_ctx` and cuts prompts above 4096 tokens (AGENTS.md). An image of
  1024 px plus a short prompt fits; the builder checks this with `qwen2.5vl` and creates a `-ctx8k` alias like
  the chat model's if it does not.
- No new Python dependency is needed: the photo travels as base64 in JSON (FastAPI file uploads would need
  `python-multipart`, which is not installed).
- Windows: the API runs in Docker; tests use `BLOOM_DATABASE_URL=postgresql://bloom@127.0.0.1:5432/bloom`.

## Approaches considered

For the photo (Ada chose **B**, 24 Nov):

- **A. The vision model picks catalog ids**, with the whole catalog (157 foods, about 2,600 tokens) in the
  prompt, like the text parser. Fewest new parts, but small local vision models follow a long list next to an
  image poorly, and each photo pays for the list.
- **B. The vision model describes, Bloom matches** (chosen). The model returns plain food names and gram
  estimates; Bloom matches each name to the catalog by meaning (Part 1). Follows Alex's chart ("Vision: food
  items + grams" → "Look up each item"), gives the model an easier task, needs a much shorter prompt, and the
  trace shows each step. The cost: a "close enough" threshold to tune.
- **C. Two model calls** (vision describes, the text parser matches). Dropped: twice the cost and waiting
  for little gain over B.

For the suggestions (Ada, 24 Nov): **by meaning, in this piece of work**, because a better chat model does not
fix them: whenever a food really is not in the catalog, the suggestions decide what the user sees.

For Azure access (Ada chose **A**, 24 Nov): **Ada is added as a developer in an infra PR** that Alex merges,
rather than Alex running every Azure step himself. Until it is merged and a cost is approved, everything runs
on the local models.

For evaluation data (Ada chose **A**, 24 Nov): **no consent switch**. The model's guess (in the parse trace)
and the user's final meal (in `log_entry`, linked by `trace_id`) are already stored as catalog ids and grams
only, so the comparison needs no new storage.

## Part 1: suggestions by meaning

- A small module (for example `api/src/bloom/food_match.py`) embeds every catalog food once, as text like
  `"Minced beef / Rundergehakt"`, and keeps the vectors in memory. It embeds lazily on first use, so the API
  starts even when the embedding model is down.
- `match(words) -> list[(catalog_id, score)]`: embed the words, cosine similarity against the catalog,
  best first.
- `build_card` uses it for the suggestions of an unknown food (the top 3). If the embedding model cannot be
  reached, it falls back to today's spelling match, so the card always opens.
- The text parser keeps choosing catalog ids itself; only the suggestions change.
- Cost on Azure: text-embedding-3-small at €0.0197 per 1M tokens; the catalog is about 1,500 tokens once
  per start, a food name a few tokens. Negligible.
- **Evaluation:** a small set `api/evals/suggestions_v1.yaml` of about 25 food words that are not in the
  catalog (English and Dutch, for example "pesto", "hummus", "frikandel"), each with the catalog ids that would
  be a fair suggestion. Score: share of words with a fair suggestion in the top 3, spelling vs meaning. Free
  with the local model.

## Part 2: meal by photo

### What the user sees

```
┌──────────────────────────────────────┐
│ What did you eat?                    │
│ [ pasta with salad...          ] [→] │
│ [📷 Add a photo]                     │  ← new
└──────────────────────────────────────┘
        ↓  "Looking at your photo…"
   the same meal card → correct → Save
```

- One button: `<input type="file" accept="image/*" capture="environment">` opens the camera or gallery on a
  phone and a file picker on a laptop.
- While waiting: "Looking at your photo…". The local model may take 10 to 30 seconds, so the browser waits up
  to 60 s (the text card waits 20 s).
- Card title: the matched food names joined, for example "Rice, chicken, broccoli" (there is no sentence).
- No food found: "I couldn't see a food in that photo. You can type it instead." Errors use the existing calm
  copy (503: "Bloom can't read that right now, try again in a moment.").
- Without the API (design preview) the button is disabled like the text box.

### In the browser (privacy and size)

- Draw the photo on a canvas with its longest side at most 1024 px (Alex's note suggests 1024), respecting
  the camera's rotation (`createImageBitmap(file, { imageOrientation: "from-image" })`), and export it as
  JPEG (quality about 0.85). Re-encoding through a canvas drops all EXIF, GPS included.
- Send `POST /meals/photo` with `{ "image": "<base64 JPEG>", "lang": "en" }`.

### The route: `POST /meals/photo`

- Needs a token, like every meal route. Returns the same `ParseResponse` (`card`, `trace_id`) as
  `/meals/parse`, so `POST /meals` saves it unchanged.
- Checks: the base64 decodes, the bytes start with the JPEG signature, at most 1.5 MB after decoding,
  otherwise 422. The image lives only in memory during the request and is never logged.
- 503 with the calm message when the model fails (`ModelError`), as for text.

### The photo parser

- `PhotoParser` protocol with `LlmPhotoParser` and `FakePhotoParser`, chosen by
  `BLOOM_PHOTO_PARSER=fake|model` (default `fake`, like the meal and sport parsers).
- `BLOOM_VISION_MODEL`: `qwen2.5vl` locally, `gpt-4.1-mini` on Azure.
- A fixed system prompt (no name, profile or history), in the style of `meal_parser.PROMPT`: list each food
  you can see in plain English, one entry per main ingredient of a dish (spaghetti bolognese becomes pasta,
  minced beef and tomato sauce), and an estimated weight in grams for each; never give nutrition. Structured
  output: `{ foods: [{ name: str, grams: float | null }] }`.
- The model call goes through a variant of `coach.call_model` that sends one image content part
  (`image_url` with a `data:image/jpeg;base64,...` URL, `detail: "low"` or `"high"` decided by the builder
  after a first try). Usage and cost are recorded like other calls (`PRICES_EUR_PER_MILLION` already has
  gpt-4.1-mini).
- The fake parser returns a fixed plate (for example rice, chicken, broccoli with grams) so tests and the UI
  work without a model.

### From names to the card

- Each name goes through `food_match.match`. Best score at or above the threshold: the food goes on the card
  with that catalog id. Below: the card shows it as unknown with the top 3 as suggestions, as today.
- The threshold depends on the embedding model, because qwen3-embedding and text-embedding-3-small score on
  different scales (decided by Claude, 24 Nov): one threshold per embedding model, kept in code next to the
  model name. The local one is tuned on the tuning photos for free; the Azure one is tuned on the same tuning
  photos as part of the approved Azure run (embedding cost below €0.001). The Azure run uses Azure for both
  vision and embeddings, the way the deployed app will.
- Grams from the model are clamped to `(0, MAX_GRAMS]`; a missing or impossible amount falls back to the
  catalog's normal portion (`assumed`).
- New `AmountSource` value **`estimated`** for grams the model read from a photo, next to `said`, `assumed`
  and `edited`. Old rows stay valid. The card treats it like `said` (no special label needed); the builder
  checks `meal-card.js` and `dev_meal.html` for places that list the values.
- Card building reuses `build_card` where it can: the simplest path is to turn the matched names into
  `ParsedFood`s (`words` = model name, `catalog_id` = match or null, `grams`) and give `build_card` a way to
  mark grams as `estimated`.

### The decision trace

A `log` trace with policy version `meal-photo-v1` and the same step shape as the text parser:

| Step | Summary | Detail (ids and numbers only, D20) |
|---|---|---|
| `parse` | "Saw 3 foods" | number of foods, which had grams; model usage and duration |
| `match` | "Matched 2 foods, 1 unknown" | per food: matched catalog id or null, best score |
| `amounts` | "3 estimated, 0 assumed" | per food, unknown ones included: catalog id or null, grams, amount source |
| `line` | as today | rule id |

The model's food names are not stored, the same as the user's words are not stored for text meals.

### Evaluation data from real use

The model's guess is in the trace's `amounts` step; the user's final meal is the `log_entry` row with that
`trace_id`. A documented SQL query (or a tiny script) lists, per photo meal: foods added, foods removed,
foods changed, and gram difference. That is the "edits needed per logged meal" metric from the proposal.

Decided by Claude, 24 Nov: the comparison is against the meal as it is now. A later correction through
`PUT /meals/{id}` also counts, since it is still a correction of the model's guess; no first-saved copy is
stored. An unknown food the user resolves through a suggestion counts as one edit (the `amounts` step lists
unknown foods too, so it does not look like an added food).

## Evaluation on Nutrition5k

- **Data:** Nutrition5k (Google, CC BY 4.0), overhead photos of cafeteria plates with measured total mass,
  total kcal and the mass of each ingredient. Only the 100 chosen photos are downloaded (the full dataset is
  very large), from the public bucket, into a gitignored folder. The list of dish ids (picked with a fixed
  seed) and their ground truth go into `api/evals/` so a run can be repeated.
- **Runs:** each photo goes through the whole pipeline (resize to 1024 px like the browser, parser, matching,
  card), as `eval_meals.py` does for text. Results are saved in `api/evals/results/` with model and release.
- **Split (decided by Claude, 24 Nov):** 20 tuning photos (for the match threshold and prompt changes) and
  80 test photos. Only the test photos give the reported scores.
- **Scores:** total kcal error per plate (median and mean absolute % error), reported twice: as the user sees
  it (unknown foods count as 0 kcal) and over matched foods only, so "the model missed it" and "it is not in
  our catalog" stay apart. Also total grams error, the share of foods that ended up unknown, and the share of
  failed plates (model error or invalid output; an empty result counts separately as "no food seen"). If time
  allows: food recall against a hand-made mapping of the most common Nutrition5k ingredients to catalog ids.
- **Known limit:** Nutrition5k is an American cafeteria; some foods are not in our 157-food Belgian/Dutch
  catalog. The report says so.
- **Order and cost:** first with `qwen2.5vl` (free). Then one run with GPT-4.1 mini only after Ada says yes and
  Alex approves this estimate: about 2,000 tokens in and 200 out per photo, so about €0.0011 per photo, about
  **€0.11–0.20 for 100 photos**; a second size (512 px, Alex's note) would add about the same again.

## Azure access (separate infra PR)

- `infra/modules/openai.bicep` already takes a `developerIds` list (PR #18); only `infra/main.bicep` passes
  `[postgresAdmin.objectId]`. A small PR from `main` adds Ada's Howest Entra object id
  (`22da3402-f316-45f4-ae47-5f12137c2d95`, from Ada on 24 Nov) to that list (for
  example through a `developers` param in `main.bicepparam`), with the role Cognitive Services OpenAI User
  only.
- Alex reviews and merges it; CI applies it. Nothing is deployed from a laptop; `az account show` before any
  Azure command.

## Where things change

- `api/src/bloom/food_match.py` (new), `meal_card.py` (suggestions, `estimated`), `photo_parser.py` (new),
  `meal_routes.py` (`POST /meals/photo`), `settings.py` (`photo_parser`, `vision_model`, threshold),
  `main.py` (wiring), `coach.py` or `llm.py` (image call), `meal_trace.py` (policy version constant).
- `api/src/bloom/eval_photos.py` (new) and `eval_suggestions` (new, or a flag on `eval_meals.py`);
  `api/evals/suggestions_v1.yaml`, `api/evals/nutrition5k_v1.*`.
- `web/meal-card.js` (open the card from a photo), `web/food.js` and `web/index.html` (the button, resizing),
  CSS in the existing Food tab style.
- `compose.yaml`: pass `BLOOM_PHOTO_PARSER` and `BLOOM_VISION_MODEL` like the other parser settings.
- Tests in `api/tests/`: route (401, 422 for bad image or too large, card and trace stored, no image in the
  trace), matching with a fake embedder, fallback to spelling, `estimated` saved through `POST /meals`.
- `AGENTS.md`: one paragraph on photo logging.

## Privacy (for the report)

The browser removes location and other EXIF data and shrinks the photo. The server passes it to the model
and forgets it. The model gets only the image and a fixed prompt. Traces and the evaluation comparison hold
food ids and grams only. With Azure, processing stays in the EU Data Zone.

## Left to the builder

- Exact copy and styling, within the existing Food tab look.
- The image `detail` level and JPEG quality.
- The starting match threshold.
- Whether the image call is a new function or a parameter on `call_model`.
- File names for the evaluation sets and scripts.
