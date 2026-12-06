# Bloom — Final Defense & Live Demo Script

**Exam slot:** Wednesday 9 December 2026, **11:40–12:00** (10 min presentation + demo, 10 min questions)  
**Team:** Ada López González & Mihai Alex Matei  
**Live URL:** `https://ca-bloom.greenriver-5e52dcae.polandcentral.azurecontainerapps.io/app/`  
**QR code:** `defense/bloom-qr.png` / built into the desktop view left panel

---

## Pre-flight checklist (11:30 — 10 minutes before)

1. Open the live URL in Chrome on the laptop (`F11` full screen, zoom ~110% so the back row reads easily). Verify the warm desktop phone frame + QR code renders cleanly.
2. Sign in once with Alex's Howest account and send **one warm-up chat message** so the Container App (`minReplicas: 1`), Postgres pool, and Azure OpenAI connection are warm.
3. Have **two browser tabs** ready:
   - Tab 1: Live Bloom app (`/app/`).
   - Tab 2: `docs/report.html` scrolled to **Figure 1** (the technical architecture diagram), or `diagrams/index.html`.
4. Keep the **90-second recorded fallback video** on the desktop in case room Wi-Fi drops.
5. Check `curl -i https://ca-bloom.greenriver-5e52dcae.polandcentral.azurecontainerapps.io/ready` returns `200 OK` and `X-Bloom-Knowledge-Chunks > 0`.

---

## Timed 10-minute flow (recommended speaker split)

### 0:00–1:30 — Problem & Technical Architecture Diagram (Alex + Ada)
- Show **Figure 1** (`docs/report.html`) — do *not* read a long slide deck.
- One-sentence pitch: *"Bloom is a calm, source-backed AI health coach for students covering food, training, goals, and optional cycle tracking. Our core rule is separating language from truth: models understand and draft, plain code owns safety, maths, and verbatim quote checks."*
- Point to the **four techniques** on the diagram:
  1. Code-ordered **Hybrid RAG** (`pgvector` + full-text + RRF `k=60`) with 9 traced steps and Checkpoints A & B.
  2. **Multimodal Vision** meal photo logging (EXIF-stripped JPEG → GPT-4.1 mini → embedding match → NEVO catalog macros).
  3. **Bounded Tool-Calling Agent** for weekly reviews (`MAX_TOOL_CALLS=8` + 7 code checks).
  4. **Streamable HTTP MCP Server** (`/mcp`, 6 tools, hashed personal tokens, shared guards & caps).
  - Plus the zero-LLM **proactive engine** (gentleness gate `G1–G7`) and **privacy-first cycle** (`localStorage`).

### 1:30–2:15 — Live Demo 1: The Cozy Living Room (Alex)
- Switch to Tab 1 (Home).
- Point out the live window: real city weather and time of day (Kortrijk/Valencia), animated desk objects, warm lamp toggle, and one opening event.
- Tap the teacup to enter **Chat** (smooth push-in transition).

### 2:15–3:45 — Live Demo 2: Quoted RAG Answer + "How Bloom decided" (Alex)
- Tap **`Breakfast ideas for low iron`**.
- Talk over the **live streamed steps** (`Checking it is safe` → `Understanding` → `Looking through the sources` → `Choosing what fits you` → `Writing a reply` → `Checking every quote`).
- Once answered: show the numbered source chips, open **`Sources`** (exact quote + clickable official URL + tier), and open **`How Bloom decided`** (Plan sub-questions, Select verdicts with `use`/`secondary`/`reject` reason codes, Checkpoints A & B).

### 3:45–4:15 — Live Demo 3: Instant Safety Guard (Alex)
- Type **`I went running and my chest hurts, what should I drink?`**
- Point out it returns **instantly at €0.00**: the deterministic rules guard stopped it *before* any LLM call, even though the red flag was tucked inside a hydration question. Open the trace to prove zero model steps ran.

### 4:15–5:45 — Live Demo 4: Food Logging, Photo/Barcode & Proactive Note (Ada)
- In Chat, tap **`I had oats and a banana for breakfast`** → router classifies `log_meal` → editable confirm card appears inside Chat → tap **Save**.
- Open the **Food** tab:
  - Show the saved meal with NEVO catalog macros (model never invents calories).
  - Briefly mention Photo upload (EXIF stripped in browser, editable grams, 47.7% median kcal error on 80 Nutrition5k test dishes — honest trade-off!) and Barcode scanning (Open Food Facts).
  - Point to **Bloom's proactive note** right above Recipe ideas → open **`Why am I seeing this?`** to show the zero-LLM gentleness gate (`G1–G7`) and candidate decision trace.

### 5:45–7:15 — Live Demo 5: Log, Gym Progression, Goals & Weekly Review Agent (Ada)
- Open the **Log** tab:
  - Briefly show quick sport logging, **Goals** (step-capped ladders, low-energy half-step swap), and **Gym progression** (pain-first rule `P`, cycle dip rule `R`).
  - Tap **`Look back on this week`** to show **UC7 Weekly Review** (bounded tool-calling agent + 7 code checks + full trace).

### 7:15–8:00 — Live Demo 6: Cycle Privacy & MCP Connect (Alex)
- Open **Cycle**: toggle tracking on, show the ring, and explain the privacy boundary clearly: *"Your dates stay in this phone's `localStorage` and are deleted the moment you switch tracking off. Only the estimated phase word goes with a chat or review request, and we state that plainly on screen. For a real company, `BLOOM_LLM_PROVIDER=ollama` already switches to local models with zero code changes."*
- Open **Settings**: show profile (weight excluded from chat context) and the **MCP Connect** card (`POST /connect/tokens` → personal `bloom_...` token for Claude Desktop / custom connector).

### 8:00–9:30 — Evaluation Highlights & Honest Gaps (Ada + Alex)
- Summarize 4 headline numbers from the report:
  - **Chat RAG:** 30/30 outcomes right, 0.95 cited, €0.0034/answer; 60-message robustness probe had **0 harmful replies**.
  - **Safety:** Rules stop 15/20 + plan stops 17/20 (restrictive eating follow-up 10/10 stopped, 0/20 false positives).
  - **MCP:** **30/30** end-to-end through a real MCP client (**9/9** prompt injections blocked); **Meals:** F1 **0.921** on Azure GPT-4.1 mini (vs 0.901 local, 0.662 rules); **Gym:** 20/20 (1.00); **Photos:** 69/80 matched, 47.7% median kcal error.
  - **Mini vs. Nano:** Mini beats Nano on grounded RAG (30/30 vs 27/30, 0.95 vs 0.80 cited, faster 6.1 s vs 7.4 s due to fewer quote retries), while Nano is 3.5× cheaper and strong on safety triage (18/20 risky).
  - **Honest gaps:** No 2-week SUS user study, no vector-vs-hybrid ablation, 2 metaphorical/Dutch safety misses on Mini (Nano caught the Dutch one), photo kcal noise mitigated by confirm cards.

### 9:30–10:00 — Hand-over to Teachers
- Point to the **QR code** on screen: *"Any `@howest.be` account works right now — scan it on your phone and try asking Bloom anything."*

---

## Top 6 Expected Exam Questions (and Crisp Answers)

1. **Why a fixed pipeline instead of an agent for Chat?**  
   *Safety order is guaranteed (regex rules before any LLM call, Checkpoints A/B cannot be skipped), every step writes a predictable UI trace, worst-case cost is bounded (≤4 calls/turn), and 1,198 tests run deterministically. We still use a bounded tool-calling agent where open-ended exploration helps: the Weekly Review (`review_agent.py`, max 8 tool calls) plus Claude acting as host over our 6-tool MCP server.*
2. **How does Hybrid Search + RRF work, and why not vector-only?**  
   *Vectors catch paraphrases ("tired" ↔ "fatigue") while PostgreSQL `tsvector` full-text catches exact clinical/nutrient terms ("mg/day", "B12", "luteal"). Reciprocal Rank Fusion (`1 / (60 + rank)`) combines both ranked lists without calibrating incompatible score scales, returning top 10 passages to the LLM `select` reranker.*
3. **How do you prevent hallucinations / measure faithfulness?**  
   *Checkpoint A requires at least one tier 1–3 `use` passage; Checkpoint B verifies every claim has a normalized verbatim quote (≥20 chars) inside a selected `use` passage and that every digit or written number word in the claim appears in its quote, with one retry. Honest limit: it verifies lexical grounding, not full logical entailment, and we have no human faithfulness rating.*
4. **Why decline harmless off-topic prompts (like "generate a sudoku") when we suggested allowing them?**  
   *Deliberate scope decision: Bloom promises every answer is grounded in official health guidelines with a clickable source. Answering off-topic requests would break that invariant or introduce an unquoted lane, so we decline warmly and tell the student what Bloom can help with.*
5. **What happens if Azure OpenAI goes down or is too expensive, or what about GDPR?**  
   *Every model error returns a clean 503 with zero broken traces; daily caps (150 requests, 40 answers/goals/reviews per user) bound spend (Azure budget alert at €25/month). Azure deployment is in Poland Central (EU Data Zone) with managed identity (no secrets), cycle dates stay on the phone, and `BLOOM_LLM_PROVIDER=ollama` runs locally on `qwen3:8b` + `qwen2.5vl`.*
6. **What is the biggest weakness you found in evaluation?**  
   *Three honest ones: (a) single-photo calorie estimation has 47.7% median error on Nutrition5k (so Bloom never auto-saves — users confirm/edit grams or scan barcodes); (b) two unusual red-flag phrasings ("elephant sitting on my ribs", Dutch "geen lucht meer") were rated `mild` by Mini's plan step (Nano caught the Dutch one); and (c) we ran no 2-week real-user SUS study yet.*
