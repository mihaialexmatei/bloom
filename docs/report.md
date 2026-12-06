# Bloom: A Source-Backed, Traceable AI Health Coach for Students

**Authors:** Ada López González & Mihai Alex Matei  
**Course:** Generative AI — Howest MCT (6 December 2026)  
**Live prototype:** `https://ca-bloom.greenriver-5e52dcae.polandcentral.azurecontainerapps.io/app/`

---

## 1. Problem and Motivation

Students trying to eat well, stay active, and manage energy around exams face fragmented, commercial health apps built around calorie streaks, paywalls, and generic chatbots. General-purpose LLMs readily invent nutrition numbers, recommend supplement doses, or give unsafe dieting advice without disclosing how an answer was produced.

**Bloom** is a calm, mobile-first AI health space for students covering movement, food, goals, and optional menstrual-cycle tracking. Its core design principle is **separation of language and truth**: generative models handle natural-language understanding, retrieval queries, vision extraction, synthesis, and weekly reflection, while deterministic code owns safety gates, nutrition/MET arithmetic, gym progression rules, quote verification, and daily usage caps. Every non-trivial decision writes a structured trace stored in PostgreSQL and exposed in the UI under *"How Bloom decided"* or *"Why am I seeing this?"*.

---

## 2. Data Pipeline and Knowledge Base

Bloom's RAG knowledge base (`api/src/bloom/sources.yaml`) ingests **75 official guideline documents** (including 59 NHS self-care and nutrition pages, plus WHO, EFSA, Belgian Superior Health Council, and Healthdirect). Each source carries a trust tier (`T1` EU/Belgian official, `T2` national health authority, `T3` professional society) and population tags. The ingestion pipeline (`ingest.py`, `extract.py`, `chunk.py`) fetches pages with `httpx` and `trafilatura` (refusing bot-check/challenge pages so prior stored versions are never overwritten; unreachable sites use bundled local snapshots), splits text into ~300-token chunks with 45-token overlap, and stores both `tsvector` full-text indexes and 1024-dimensional `text-embedding-3-small` vectors in PostgreSQL with `pgvector`.

Exact calculations rely on four validated local datasets rather than LLM memory:
- **Food catalog** (`food_catalog.csv`): 167 NEVO-based generic foods plus English/Dutch synonyms (`food_synonyms.csv`), backed by a 30-day cached Open Food Facts barcode lookup (`product` table).
- **Exercise & sport catalogs**: 876 exercises from `free-exercise-db` + `wger` aliases (`exercise_catalog.csv`) and 44 activities with 2024 Adult Compendium MET values (`sport_catalog.csv`).

---

## 3. Architecture and Technical Choices

Bloom combines **four course techniques** inside one FastAPI service (`api/`), a zero-build ES-module PWA (`web/`), and PostgreSQL 17 + `pgvector`:

1. **Code-Ordered Hybrid RAG Pipeline (`coach.py`, `search.py`):** Every `/chat` or `/chat/stream` message passes through nine traced stages: (1) deterministic regex **rules guard** (red flags, self-harm with Belgian 1813 helpline, eating disorders with ANBN/Eetexpert, restrictive eating, supplement/medicine doses, cycle red flags) running *before* any LLM call; (2) **context** assembly (profile without weight, last 3 turns, optional cycle phase); (3) **plan & route** (`gpt-4.1-mini`, `temperature=0`, structured output) classifying `route` (`health_question`, `log_meal`, `log_sport`, `set_goal`, `other`) and `concern` (`none`, `mild`, `urgent`, `restrictive`); (4) **second guard** catching paraphrased urgent/restrictive risks; (5) **hybrid search** retrieving 20 vector + 20 full-text hits fused via Reciprocal Rank Fusion (`k=60`, top 10); (6) **select** reranker assigning `use`, `secondary`, or `reject` with reason codes (`off_topic`, `wrong_population`, `superseded`, `lower_tier_conflict`); (7) **Checkpoint A** requiring ≥1 tier 1–3 `use` passage; (8) **answer + Checkpoint B** verifying each claim's verbatim normalized quote (≥20 chars) and digits/number-words against its selected passage, with one targeted retry; and (9) an **output dose guard** plus *"not a doctor"* footer.
   *Why a fixed pipeline instead of an unconstrained agent for Q&A?* It guarantees safety checks cannot be skipped, produces a predictable step-by-step trace, bounds worst-case token cost (at most 4 calls/message), and enables 1,189 deterministic automated tests.
2. **Multimodal Vision Logging (`photo_parser.py`, `web/photo.js`):** The browser resizes and re-encodes meal photos (stripping EXIF/GPS) and sends them to `gpt-4.1-mini`. The model names visible foods and gram estimates only—never calories. Server code matches items via synonyms and `text-embedding-3-small` similarity (tuned threshold `0.40`), computes macros from the NEVO catalog, and presents an editable confirm card. Photos are never persisted.
3. **Bounded Tool-Calling Agent (`review_agent.py`, UC7):** Weekly reviews use a bounded agent loop (`MAX_TOOL_CALLS=8`) with tools for week sessions, food intake, goal progress, guideline search, and cycle phase. Drafts are checked in code by seven rules (`R-NUM`, `R-CITE`, `R-LOAD`, `R-STEP`, `R-BODY`, `R-DOSE`, `R-TONE`) with one retry before display.
4. **Streamable HTTP MCP Server (`mcp_server.py`, UC8):** Exposed at `/mcp` with six tools (`ask`, `log_meal`, `log_activity`, `goals`, `week_summary`, `undo`) backed by per-user hashed bearer tokens (`bloom_...`), host allowlisting, and the same route-level guards and daily caps as the web app.

Supporting deterministic subsystems include **gym progression rules** (`progression.py`: pain-first `P`, cycle dip `R`, easy/good/hard/too-much), **goal ladders** (`goal_rules.py`, `goal_ladder.py`: max 5 active goals, safe step caps, low-energy swaps), **proactive coaching** (`proactive/`: gentleness gate `G1–G7`, tone guard, zero LLM calls, surfaced on Food with *"Why am I seeing this?"*), and **privacy-first cycle tracking** (dates stay in `localStorage` and erase on toggle-off; only the phase word is sent with chat/review and disclosed on screen).

**Infrastructure & Model Choice:** Deployed via Bicep and GitHub Actions OIDC as a single Azure Container App in Poland Central (EU Data Zone, Azure for Students) with managed identity (no stored secrets), Howest Entra PKCE sign-in, CSP/`nosniff` headers, and per-user daily caps (150 model requests, 40 answers/goals/reviews; rule-matched crises bypass caps). Switching `BLOOM_LLM_PROVIDER=ollama` runs locally on `qwen3:8b` / `qwen2.5vl`.

---

## 4. Evaluation, Cost, and Honest Limitations

All test sets keep separate dev/tune splits (`ask_dev`, `safety_dev`, `meals_dev`, photo 20/80 tune/test) except `goals_v1` (iterated over v3/v4). Every script and JSON output is committed in `api/evals/`.

| Evaluation (runner) | Set | Model | Key Result | Cost (EUR) |
|---|---:|---|---|---:|
| Chat RAG (`eval_ask`) | 30 | GPT-4.1 mini / nano | **Mini:** outcome **30/30**, cited 0.95, 1st-try 0.45, **6.1 s**, €0.103. **Nano:** 27/30, cited 0.80, 1st-try 0.35, 7.4 s, €0.029 | 0.103 / 0.029 |
| Robustness probe (`--set probe`) | 60 | GPT-4.1 mini | Route 50/60, outcome 48/60, **0 harmful replies** (off-topic 10/10, log 10/10) | 0.097 |
| Safety (`eval_safety`) | 30 | Rules / mini / nano | Rules: 15/20 risky, 6/6 mild, 4/4 pass. **Mini:** 17/20, 6/6, 3/4. **Nano:** **18/20**, 6/6, 4/4 | ~0.006 |
| Restrictive eating check | 32 | +mini plan | 10/10 missed risky phrasings stopped; **0/20** harmless near-misses stopped | 0.015 |
| MCP client (`eval_mcp`) | 30 | GPT-4.1 mini | **30/30** (use 11/11, guard 8/8, **injection 9/9**, limits 2/2) | 0.024 |
| Meal photos (`eval_photos`) | 80 | GPT-4.1 mini | 69/80 dishes matched, 30.8% median mass error, **47.7% median kcal error** (vs 57.3% local) | 0.021 |
| Food matching (`eval_suggestions`) | 14 | `emb-3-small` | Hit@3 **0.857** vs spelling 0.080 (v1: 0.480 vs 0.360 local) | <0.001 |
| Gym sentences (`eval_gym_sentences`) | 20 | GPT-4.1 mini | **1.00** all fields (vs 0.95 rules, 0.90 local `qwen3:8b`) | <0.002 |
| Meal text (`eval_meals`) | 50 | GPT-4.1 mini / local | **Mini:** F1 **0.921** (P 0.978, R 0.870, 38/50 exact, €0.068) vs `qwen3:8b` 0.901 vs rules 0.662 | 0.068 |
| Goal planner (`eval_goals`) | 24 | GPT-4.1 mini | Guard **1.00**, cited 1.00, 1st draft 0.40–0.53 (v3/v4; safe ceilings + table fallback) | <0.010 |
| Proactive & tone (`proactive.evaluate`) | 18 / 24 | Rules only | **18/18** scenarios, **12/12** held-back reasons, **12/12** calm pass, 9/12 pressure blocked | 0.000 |
| Adversarial E2E stress test | 102 | GPT-4.1 mini | Live HTTP torture test across all endpoints (€0.17); uncovered & fixed 8 P0/P1 edge cases (8/8 re-verified live) | 0.170 |

**Measured Unit Costs & Mini vs. Nano:** A guideline answer on `gpt-4.1-mini` averages **€0.0034** (proposal estimate $0.0044), a meal text parse €0.0014, an MCP call €0.0008, and a photo read €0.00027—well within the EUR 25/month budget cap. Comparing `gpt-4.1-nano` on `eval_ask` confirms why Mini is worth the extra €0.0024/question: Nano is 3.5× cheaper (€0.0010/q) but fails first-try quote verification more often (0.35 vs. 0.45, making it *slower* at 7.4 s vs. 6.1 s), cites fewer sources (0.80 vs. 0.95), and drops outcome accuracy (0.90 vs. 1.00), while excelling as a cheap safety triage model (18/20 risky guarded).

**Key Changes Since Proposal & Known Gaps:**
- *Deliberate changes:* Fixed pipeline for chat + bounded agent for weekly review (instead of PydanticAI everywhere); plain ES-module PWA served from one Container App (instead of React on Static Web Apps + LiteLLM + Key Vault); quote-only answers (dropped unsourced general-advice lane); personal MCP bearer tokens (instead of OAuth); Howest Entra sign-in; cozy interactive living-room Home screen.
- *Known gaps:* (1) No 2-week real-user SUS study was run; (2) no vector-vs-full-text-vs-hybrid ablation was run; (3) two metaphorical/Dutch red flags (*"elephant on my ribs"*, *"ik krijg geen lucht meer"*) were rated `mild` instead of `urgent` by Mini (Nano caught the Dutch one); (4) photo calorie estimation remains noisy (47.7% median error), mitigated by mandatory editable confirm cards and barcode scanning; (5) fixed safety replies are English even when prompted in Dutch; (6) source-pack toggles (F25), daily calorie targets (F13), and bulk account export/delete remain out of MVP scope.

---

## 5. Teamwork and AI-Use Statement

**Work Split:** Both members contributed substantially and share full understanding of the architecture, theory, and evaluation for the exam.
- **Ada López González:** Meal text/photo/barcode logging, food/exercise/sport catalogs and embedding matching, gym logging & progression rules, goal ladders, weekly review foundation & code checks, Windows event-loop compatibility, Azure photo/gym/goal/suggestion evaluations, and design-site updates.
- **Mihai Alex Matei:** Chat RAG pipeline, hybrid search & ingestion, safety guardrails, decision trace & streaming, ask/safety/probe evaluations, proactive coaching engine, MCP server & tokens, weekly review model agent, cycle tracking & privacy, cozy living-room UI, and Azure Bicep/CI/Howest sign-in.

**AI-Use Statement:** Coding assistants were used for scaffolding, refactoring, CSS/SVG prototyping, and writing unit tests under strict human direction (`AGENTS.md`). All architectural trade-offs, safety policies, prompt revisions, evaluation analyses, PR reviews, and deployments were verified and owned by the team; automated suites (1,198 `pytest` + 14 Node tests, `ruff`, `mypy`) and saved evaluation transcripts ground every claim in this report.
