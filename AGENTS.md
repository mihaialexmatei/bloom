# Bloom

Howest MCT Generative AI pair project (Alex Matei + Ada López González): a cozy, calm AI health coach
for students covering training, food and, optionally, the menstrual cycle. The core is a visible
decision trace (how the system picked its sources and reached each answer) and proactive, gentle
coaching. ChatGPT / Claude over MCP is an add-on.

## Where things are

- `docs/source/`: the submitted proposal and pitch deck (4 Oct 2026).
- `diagrams/`: the interactive design site (user flows, architecture, decisions log, audit, plan).
  Open `diagrams/index.html` through any static server, for example
  `python3 -m http.server 8765 --directory diagrams`.

- `api/`: the FastAPI service (Python 3.13, uv). SQL migrations live in `api/src/bloom/migrations/`,
  numbered, and are never edited once applied (the runner refuses a changed checksum).
- `compose.yaml`: local Postgres 17 + pgvector and the API.
- Food catalog: `api/src/bloom/data/food_catalog.csv` (≈ 150 generic foods, nutrients from NEVO),
  validated by `api/src/bloom/food_catalog.py` in the tests. Built by `data/food_catalog/`, whose
  README lists the sources.
- `api/src/bloom/sources.yaml`: the guideline documents in the knowledge base, with tier and
  population tags. `uv run python -m bloom.ingest` (or `--only <id>`) fetches them, keeps raw
  snapshots in the gitignored `api/snapshots/`, and embeds the chunks through Ollama
  (`BLOOM_LLM_BASE_URL`, default `http://127.0.0.1:11434/v1`). A source with `file:` is read from
  `api/src/bloom/data/sources/` instead of downloaded (for a site Azure cannot reach); replace
  that file by hand when the document changes.
- `POST /coach/ask` runs the answer pipeline in `api/src/bloom/coach.py` (guard, plan, search,
  select, answer, checks) and stores a decision trace; `GET /coach/traces/{id}` returns it to its
  owner only. Prompts and `POLICY_VERSION` live in `prompts.py`.
- `uv run python -m bloom.eval_ask` scores the chat on the 30 messages in `api/evals/ask_v1.yaml`
  (route, how the reply ends, whether a fair source was found and cited, quote retries, cost).
  It needs the ingested knowledge base; an Azure run needs `--yes-paid` and Alex's approval first.
- `POST /proactive/today` runs the Today card engine in `api/src/bloom/proactive/` (triggers,
  gentleness gate, context, candidates, template wording, tone guard). It calls no model. Each card
  made is stored as a `card` trace. Try it at a chosen time with
  `uv run python -m bloom.proactive --now 2026-10-25T19:20`; score it with
  `uv run python -m bloom.proactive.evaluate` (sets in `api/evals/`).
- The local chat model is `qwen3:8b-ctx8k` (`BLOOM_CHAT_MODEL`). Ollama's OpenAI endpoint ignores
  `num_ctx` and cuts prompts above 4096 tokens from the front, so create the alias once:
  `curl http://127.0.0.1:11434/api/create -d '{"model":"qwen3:8b-ctx8k","from":"qwen3:8b","parameters":{"num_ctx":8192}}'`.
- `infra/`: Bicep for the Azure environment and the one-time `bootstrap.sh`; see `infra/README.md`.

## Develop

```sh
docker compose up -d db                     # local database on 127.0.0.1:5432
cd api && uv sync
uv run pytest                               # creates and migrates a fresh bloom_test database
uv run ruff check && uv run ruff format --check && uv run mypy src tests
docker compose up -d --build api            # API on http://127.0.0.1:8000
```

`/health` is liveness (no database), `/ready` checks the database, `/version` reports the build.

Every other route needs `Authorization: Bearer <token>`: an RS256 token whose issuer and audience match
`BLOOM_AUTH_ISSUER` and `BLOOM_AUTH_AUDIENCE`, signed by a key from `BLOOM_AUTH_JWKS_URL` (http or https
only; PyJWT refuses `file://`). Without those three settings every protected route answers 401. Local
tokens come from a dev issuer (keys in the gitignored `api/.dev-auth/`; only `public/` is served):

```sh
TOKEN=$(uv run python -m bloom.devtoken alice)     # creates the key pair once; 12 h token for sub "alice"
uv run python -m http.server 8001 --bind 127.0.0.1 --directory .dev-auth/public &
BLOOM_AUTH_ISSUER=bloom-dev BLOOM_AUTH_AUDIENCE=bloom-api BLOOM_AUTH_JWKS_URL=http://127.0.0.1:8001/jwks.json uv run uvicorn bloom.main:app
curl -H "Authorization: Bearer $TOKEN" http://127.0.0.1:8000/me
kill %1                                           # stop the key server
```

Users are keyed on the token `sub`, which is only unique per issuer. The dev issuer is for local
databases only; switching or adding a real issuer needs a migration to `unique (issuer, subject)`.

Meal logging: `POST /meals/parse` turns a sentence into a card (and a `log` trace), `POST /meals` saves
what the user confirms in `log_entry`. `GET /meals?from=&to=` reads a window of at most 7 days (the
web app sends its own local midnights), `PUT /meals/{id}` corrects one meal (its time and trace stay) and
`DELETE /meals/{id}` removes one. All need a token. `BLOOM_MEAL_PARSER=fake` (the default) reads
meals without a model; `model` uses the chat model above. `BLOOM_DEV_ROUTES=true` adds the test page
`/dev/meal`, where you paste a dev token.

Sport logging (UC3) works the same way: `POST /sport/parse` and `POST /sport`, `BLOOM_SPORT_PARSER=fake|model`,
test page `/dev/sport`. MET values come from `api/src/bloom/data/sport_catalog.csv` (2024 Adult Compendium
codes per intensity, validated by `sport_catalog.py`); kcal needs the optional `weight_kg` on the request.
`GET /sport?from=&to=` (at most 7 days), `PUT /sport/{id}` (may move `occurred_at`; trace stays) and
`DELETE /sport/{id}` mirror the meal routes. Activities may carry `distance_km`, a session a `note`.

Gym logging (UC2): `POST /gym` saves a workout (exercises with sets of reps, kg or null for bodyweight,
done; a rating easy|good|hard|too_much; `pain`) and answers each exercise's next-time suggestion and new
records. `GET /gym?from=&to=` (at most 7 days), `PUT /gym/{id}` and `DELETE /gym/{id}` mirror sport.
`GET /gym/exercises?q=` (autocomplete), `/gym/start?routine_id=|repeat=last`, `/gym/history?exercise=`,
`/gym/records`, `/gym/summary?from=&to=` (sets per muscle, split of the last 4 weeks) and
`/gym/routines` (CRUD, or `POST ?from_workout=<id>`). The 876 exercises come from
`api/src/bloom/data/exercise_catalog.csv` (free-exercise-db) with `exercise_aliases.csv` (our names plus
wger's, CC BY-SA); `data/exercise_catalog/README.md` says how to rebuild both. Names match by name or
alias only (`exercise_match.py`); anything else stays the user's own exercise (`own:<name>`). The rule
is `progression.py` (ids P, R, N, E1, G1, H1, H2, T1; policy `progression-v1`), stored per save as a
`rule` trace. The cycle rule R reads `expected_dip` from the request: the web app works it out on the
phone (`dipOn` in `web/cycle.js`: period days and the 3 days before the next one) and sends only that
yes/no, and only when an exercise was rated hard or too much; it is null when cycle tracking is off.
The server keeps it only when R fired. Test the date maths with `node --test "web/tests/*.test.mjs"`. `/sport/parse` also reads gym exercises from the sentence (`sport-parse-v2`); without a model it
knows "name NxM [at kg]", effort words (moderate, ok, light, rustig…) and a known exercise name on its
own. For a name the catalog doesn't know, the card offers the three closest exercises:
`BLOOM_EXERCISE_MATCHER=meaning` ranks them with the embedding model (the catalog is embedded in the
background at startup, about 17 s locally), `spelling` (the default) without one. They are only
suggestions to tap; a name is never matched by meaning on its own. Score that with
`uv run python -m bloom.eval_gym_sentences [--parser model]` (20 cases in `api/evals/`; a paid model
needs `--approved` after Alex approves the estimate it prints).

Goals (UC5): `POST /goals/draft {text}` turns a goal into a ladder of 3 to 5 steps (and a `goal` trace);
`POST /goals` saves what the user confirms (at most 5 active; an edited ladder is re-checked, 422 with the
reasons). `GET /goals?week_start=<local Monday, with offset>` lists goals with this week's days counted from
meal, sport and gym logs (`goal_count.py`); it also judges the last completed week once, as "ok", if the user
didn't check in. `POST /goals/{id}/checkin {week_start, feeling}` (easy|ok|hard, from the week's Sunday),
`POST /goals/{id}/swap {day}` (low-energy swap: half the step still counts), `PUT` and `DELETE /goals/{id}`.
`BLOOM_GOAL_PLANNER=fake` (the default) reads a few common sentences with rules and builds the table ladder;
`model` reads the goal with the chat model, searches the guidelines, drafts cited steps and falls back to the
table when the draft breaks a cap twice. Caps live in `goal_rules.py`; the weekly rule is `goal_ladder.py`
(ids G-UP, G-STAY, G-PART, G-DOWN; policy `goal-ladder-v1`), stored as a `rule` trace. Weight and body goals
are refused by `guard.match_goal_rule`. Score with `uv run python -m bloom.eval_goals [--planner model]`
(24 cases in `api/evals/goals_v1.yaml`; a paid model needs `--approved`).

Weekly review (UC7): `POST /review/week {week_start, cycle_phase?}` (a local Monday with offset; the phase only
when cycle tracking is on) runs the review agent over that week and stores one review per user and week
(`weekly_review`, a `review` trace with policy `weekly-review-v1`). Regenerating replaces a draft; once an idea is
accepted the review stands (200 with the stored one). `GET /review/week?week_start=`,
`POST /review/{id}/ideas/{index} {choice: accept|dismiss}` and `GET /review/traces/{id}` (owner only). Facts are
computed in code (`review_facts.py`), the draft is checked in code (`review_checks.py`: R-NUM, R-CITE, R-LOAD,
R-STEP, R-BODY, R-TONE, R-DOSE). `BLOOM_REVIEW_AGENT=fake|model` (`fake` is the default): `fake` uses the tools in a
fixed order with a template summary and rule ideas; `model` (`LlmReviewAgent`) lets the chat model choose the tools
(at most 8 calls), draft once and redraft once when the checks fail. What still fails is dropped or replaced by the
template, and without a model answer the fake writes the review. The checks always see the whole week, also what the
model did not read. A review counts as one answer against the daily caps and as one request.

Photo logging: `POST /meals/photo` takes a base64 JPEG in JSON (at most 1.5 MB; the browser shrinks and
re-encodes it, so EXIF/GPS is gone) and returns the same confirm card as a sentence, with a `meal-photo-v2`
trace. The photo is never stored. `BLOOM_PHOTO_PARSER=fake|model` (`fake` is the default),
`BLOOM_VISION_MODEL` (default `qwen2.5vl`) and `BLOOM_FOOD_MATCHER=spelling|meaning` choose the readers.
`uv run python -m bloom.eval_suggestions` scores the food suggestions; `uv run python -m bloom.nutrition5k
pick|download` prepares the 100 dishes; `uv run python -m bloom.eval_photos ... --limit 15` scores the
photos (local runs load the GPU heavily, so run them in batches; after the last `--limit` batch, one run
without `--limit` writes the result file from the cache, and pass `BLOOM_GIT_COMMIT=$(git rev-parse HEAD)`
so results name their code; never use `--no-cache` casually). Any Azure run needs `--yes-paid` and
Alex's approval of the cost estimate first. `api/evals/photo_edits.sql` counts, per saved photo meal, the
foods added, removed and changed against the guess.
Names in `api/src/bloom/data/food_synonyms.csv` (English and Dutch) are matched before matching by meaning,
for typed and photo meals; ambiguous names stay off the list so the user is asked.

Barcode logging: `POST /meals/barcode {code, lang}` looks a packaged product up and returns the same confirm
card, with its own label numbers (not the closest catalog food) and a `meal-barcode-v1` trace; an unknown
product, or one without kcal, answers 404 `{"detail": {"name"}}` and the app sends the user to the text box.
`BLOOM_BARCODE_LOOKUP=fake|off` (`fake`, five fixed products in `data/fake_products.json`, is the default;
`off` asks Open Food Facts from the server, never from the browser) and `BLOOM_OFF_USER_AGENT` (no personal
details). Found products are kept in the shared `product` table for 30 days; saved meals store the
`barcode` and `POST /meals`/`PUT /meals/{id}` work out kcal and protein from that row. Open Food Facts data
is ODbL, credited in the card. The scanner (`web/barcode.js`) needs the camera, so `https` or `localhost`;
it uses the browser's `BarcodeDetector` or the vendored reader in `web/vendor/` (see its README).

MCP (UC8): `POST /mcp` is a Streamable HTTP MCP server (`api/src/bloom/mcp_server.py`, stateless, JSON
replies) with the tools `ask`, `log_meal`, `log_activity`, `goals`, `week_summary` and `undo`. Each tool
calls Bloom's own routes inside the process, so the guard, the validation and the daily answer cap are the
same as in the web app; a log is saved at once and answers an undo id. It needs a personal token
(`bloom_…`), made in Settings through `POST /connect/tokens` (`GET` lists, `DELETE /connect/tokens/{id}`
removes; at most 5, only the hash is stored). A personal token opens `/mcp` only, never the other routes,
and is limited to `BLOOM_MCP_DAILY_CALLS` tool calls a day. `BLOOM_MCP_HOSTS` (a JSON list) names the public
host the endpoint answers on; other hosts get 421. In Claude: add a custom connector with the address
`…/mcp`, no sign-in, and the request header `Authorization: Bearer <token>`.
`uv run python -m bloom.eval_mcp` scores the tools through a real MCP client on the 30 cases in
`api/evals/mcp_v1.yaml` (use, guard, injection, limits); `--free` uses the rule parsers and skips the
cases that need the answer model, an Azure run needs `--yes-paid` and Alex's approval first.

On Windows, point tests at `BLOOM_DATABASE_URL=postgresql://bloom@127.0.0.1:5432/bloom`: `localhost` costs
about 5 s per connection, which makes the test suite look stuck. Running uvicorn directly on Windows fails (async psycopg can't
use Windows' default event loop; the ingest and eval commands start through `bloom.aio.run`, which picks the
selector loop, so they work as written), so on Windows run the API in Docker; the container reaches the key
server through `host.docker.internal`:

```powershell
cd api; uv run python -m bloom.devtoken ada            # copy the token it prints
uv run python -m http.server 8001 --bind 127.0.0.1 --directory .dev-auth/public   # second terminal
$env:BLOOM_DEV_ROUTES="true"; $env:BLOOM_AUTH_ISSUER="bloom-dev"; $env:BLOOM_AUTH_AUDIENCE="bloom-api"
$env:BLOOM_AUTH_JWKS_URL="http://host.docker.internal:8001/jwks.json"
docker compose up -d --build api                       # then open http://127.0.0.1:8000/dev/meal
```

## Run the web app

`web/` is the app (Home, Chat, Log, Food, Cycle, Settings). The API serves it under `/app/` and, for local work,
signs the browser in with a dev token:

```sh
cd api
BLOOM_DEV_ROUTES=true BLOOM_AUTH_ISSUER=bloom-dev BLOOM_AUTH_AUDIENCE=bloom-api \
BLOOM_AUTH_JWKS_URL=http://127.0.0.1:8000/dev/jwks.json BLOOM_WEB_DIR=../web \
uv run uvicorn bloom.main:app                # then open http://127.0.0.1:8000/app/
```

`/dev/token` and `/dev/jwks.json` exist only with `BLOOM_DEV_ROUTES` and only while the issuer is
`bloom-dev`. The chat needs the chat and embedding models (Ollama locally, or
Azure) and an ingested knowledge base.

Howest sign-in: `infra/signin.sh` keeps the "Bloom sign-in" app registration in the Howest tenant
(sign-in only, no secret) and prints the three `BLOOM_AUTH_*` settings for it. With those, the web
app signs in with a Howest account (authorization code with PKCE, `web/signin.js`) and sends the ID
token; `GET /auth/config` tells it which sign-in to use. The registered addresses include
`http://localhost:8000/app/`, so open the app on `localhost`, not `127.0.0.1`. Chat answers
and goal drafts share a cap per 24 hours (`BLOOM_DAILY_ANSWERS`, `BLOOM_DAILY_ANSWERS_PER_USER`).
Every request that calls the model (chat, goals, meals, sport, photos, the weekly review) also counts against one limit per
person a day, before the call (`BLOOM_DAILY_REQUESTS_PER_USER`, `model_usage.py`). Red flags always get
their fixed reply.

## Verification

1. `cd api && uv run ruff check && uv run ruff format --check && uv run mypy src tests && uv run pytest`
2. `docker compose up -d --build` (the image is built from the repository root), then `curl` `/health`, `/ready` and `/version` on port 8000:
   all 200. `/version` reports `dev` locally; CI and deploys bake the commit in with
   `--build-arg GIT_COMMIT=<sha>`.
3. Stop the database (`docker compose stop db`): `/ready` must return 503 while `/health` stays 200.
4. Infrastructure: `az bicep lint --file infra/main.bicep` and
   `az bicep build-params --file infra/main.bicepparam --stdout`; the PR's what-if job lists the
   changes. Never deploy from a laptop.

## Accounts (do not mix them)

- **GitHub:** `mihaialexmatei`, personal repository (not the `howest-mct` org). Commit author is set
  per repository: `mihaialexmate <mihai.matei@student.howest.be>`.
- **Azure:** the "Azure for Students" subscription (`mihai.matei@student.howest.be`). Check
  `az account show` before any Azure command; other subscriptions on the same machines belong to
  other work and must never be used here.
- **Allowed regions** (subscription policy): switzerlandnorth, italynorth, norwayeast, uksouth,
  polandcentral. Poland Central and Italy North offer EU Data Zone deployments for GPT-4.1 mini,
  GPT-4.1 nano and text-embedding-3-small (checked 23 Oct 2026).

## Working rules

- All code, comments and identifiers in English; user-facing copy may be Dutch or English.
- Infrastructure only through Bicep in a PR: what-if first, apply from CI on `main`. Alex reviews and
  merges all PRs for this project himself, infrastructure included.
- Paid model calls in a loop, batch or evaluation run get a cost estimate and Alex's approval first.
- Never commit `.env*` files or secrets. The app uses managed identity, so it should need none.

## Key dates

- Practice defense: 17 Nov 2026 (5 min presenting + 5 min questions).
- Prototype + report (about 3 pages): 6 Dec 2026 23:59.
