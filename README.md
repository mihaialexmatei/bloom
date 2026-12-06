# Bloom

A calm, source-backed AI health coach for students covering movement, food, goals, and optional menstrual-cycle tracking.  
**Howest MCT — Generative AI pair project** by Ada López González & Mihai Alex Matei.

- **Live prototype (Howest sign-in):** https://ca-bloom.greenriver-5e52dcae.polandcentral.azurecontainerapps.io/app/
- **Project report (3 pages):** [docs/report.pdf](docs/report.pdf) ([Markdown](docs/report.md) · [HTML](docs/report.html))
- **Requirements & promise coverage:** [docs/COVERAGE.md](docs/COVERAGE.md)
- **Final defense demo script (9 Dec 2026):** [docs/demo-script.md](docs/demo-script.md)
- **Interactive design & architecture diagrams:** `python3 -m http.server 8765 --directory diagrams`

---

## Architecture at a glance

Bloom separates **language** (handled by models) from **truth and safety** (handled by plain code):

| Subsystem | What it does | Where |
|---|---|---|
| **Hybrid RAG chat pipeline** | 9 traced stages: regex rules guard → context → plan/route → second guard → hybrid pgvector + FTS search (RRF `k=60`) → select reranker → Checkpoint A (built-in tier 1–3 support) → answer + Checkpoint B (verbatim quote & number check, 1 retry) → output dose filter | `api/src/bloom/coach.py`, `guard.py`, `search.py`, `prompts.py` |
| **Multimodal & text logging** | Meal text, EXIF-stripped shrunk meal photos (GPT-4.1 mini + embedding match at `0.40` + NEVO catalog macros), Open Food Facts barcode lookup, sport MET logging, and gym logging with deterministic progression rules | `meal_*.py`, `photo_*.py`, `barcode*.py`, `sport_*.py`, `gym_*.py`, `progression.py` |
| **Goals & Weekly Review Agent** | Safe step-capped goal ladders (max 5 active) and a bounded tool-calling weekly review agent (`MAX_TOOL_CALLS=8`) checked by 7 code rules | `goal_*.py`, `review_agent.py`, `review_checks.py` |
| **MCP server (Streamable HTTP)** | 6 tools (`ask`, `log_meal`, `log_activity`, `goals`, `week_summary`, `undo`) at `/mcp` using hashed personal bearer tokens (`bloom_...`) | `api/src/bloom/mcp_server.py`, `mcp_tokens.py` |
| **Proactive coach** | Zero-LLM rule engine with gentleness gate (`G1–G7`), tone guard, and *"Why am I seeing this?"* trace | `api/src/bloom/proactive/` |
| **Cozy mobile-first PWA** | Plain ES modules (zero build step), interactive living-room Home scene driven by real clock & weather, on-device cycle tracking (`localStorage`, deleted on toggle-off), desktop phone emulator with QR code | `web/` |
| **Infrastructure** | Single Azure Container App + PostgreSQL 17/`pgvector` + Azure OpenAI (Poland Central EU Data Zone) + Howest Entra PKCE sign-in via Bicep & GitHub Actions OIDC | `infra/`, `.github/workflows/` |

---

## Quickstart (local development)

Requires Docker, Python 3.13 + [`uv`](https://docs.astral.sh/uv/), and Node.js 20+ (for web unit tests).

```sh
# 1. Start PostgreSQL 17 + pgvector
docker compose up -d db

# 2. Install API dependencies and apply migrations
cd api && uv sync
uv run python -m bloom.migrate

# 3. Run the API + web app with local dev sign-in (free/offline rule parsers by default)
BLOOM_DEV_ROUTES=true \
BLOOM_AUTH_ISSUER=bloom-dev \
BLOOM_AUTH_AUDIENCE=bloom-api \
BLOOM_AUTH_JWKS_URL=http://127.0.0.1:8000/dev/jwks.json \
BLOOM_WEB_DIR=../web \
uv run uvicorn bloom.main:app --host 127.0.0.1 --port 8000
```

Open **http://127.0.0.1:8000/app/** (add `?live=0#view=today&time=morning&season=spring` to preview any mood).  
To run chat answers against a local Ollama model instead of Azure, set `BLOOM_LLM_PROVIDER=ollama`, create the 8k-context alias described in `AGENTS.md`, and ingest the 75 guidelines with `uv run python -m bloom.ingest`.

Health endpoints: `/health` (liveness), `/ready` (DB connectivity + `X-Bloom-Knowledge-Chunks` header), `/version` (git commit & digest).

---

## Verification & Reproducible Evaluations

```sh
# Linting, formatting, static types, and full Python test suite (fresh bloom_test DB)
cd api
uv run ruff check
uv run ruff format --check
uv run mypy src tests
uv run pytest

# Web unit tests (cycle date math & gym dip logic)
cd .. && node --test "web/tests/*.test.mjs"
```

### Evaluations (`api/evals/`)

All evaluation datasets, runners, and saved JSON outputs live in `api/evals/` and `api/evals/results/`.

- **Free / offline evaluations (no API spend):**
  ```sh
  cd api
  uv run python -m bloom.eval_safety           # 30-case rules safety set
  uv run python -m bloom.proactive.evaluate    # 18 scenarios + 24 tone cases
  uv run python -m bloom.eval_mcp --free       # MCP client flow (rule parsers)
  uv run python -m bloom.eval_meals            # 50-case meal parser (rules)
  ```
- **Paid Azure OpenAI evaluations** print a cost estimate and require explicit confirmation (`--yes-paid` or `--approved`):
  `eval_ask`, `eval_ask --set probe`, `eval_safety --model`, `eval_mcp`, `eval_photos`, `eval_gym_sentences --parser model`, `eval_goals --planner model`, `eval_suggestions`.

---

## Team & License

Built by **Ada López González** and **Mihai Alex Matei** for the Howest MCT Generative AI course (2026). See [docs/report.md](docs/report.md) for the full work split, methodology, evaluation results, and AI-use disclosure.
