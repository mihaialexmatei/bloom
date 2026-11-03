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

## Develop

```sh
docker compose up -d db                     # local database on 127.0.0.1:5432
cd api && uv sync
uv run pytest                               # creates and migrates a fresh bloom_test database
uv run ruff check && uv run ruff format --check && uv run mypy src tests
docker compose up -d --build api            # API on http://127.0.0.1:8000
```

`/health` is liveness (no database), `/ready` checks the database, `/version` reports the build.

`BLOOM_DEV_ROUTES=true` turns on meal logging (`/meals/parse`, `/meals`) and the test page `/dev/meal`
for local work only; it stays off everywhere else until sign-in exists. Without `BLOOM_OPENAI_ENDPOINT` a
free fake parser reads the meals instead of the model. Try it with
`BLOOM_DEV_ROUTES=true docker compose up -d --build api` (PowerShell: `$env:BLOOM_DEV_ROUTES="true"` first)
and open http://127.0.0.1:8000/dev/meal. Running uvicorn directly on Windows fails: async psycopg can't use
Windows' default event loop.

## Verification

1. `cd api && uv run ruff check && uv run ruff format --check && uv run mypy src tests && uv run pytest`
2. `docker compose up -d --build`, then `curl` `/health`, `/ready` and `/version` on port 8000:
   all 200. `/version` reports `dev` locally; CI and deploys bake the commit in with
   `--build-arg GIT_COMMIT=<sha>`.
3. Stop the database (`docker compose stop db`): `/ready` must return 503 while `/health` stays 200.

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
