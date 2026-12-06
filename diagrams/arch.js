// Bloom architecture & infrastructure views, as built on 2 Dec 2026. Same shape as FLOWS (flows.js),
// shown in the same viewer. Groups follow the report structure from the project brief: problem, data
// pipeline, design, evaluation, then the MLOps course steps for infrastructure. Node detail adds `cost`
// and `was` (what was planned in October, when it differs). Parts that are planned but not built stay
// in the diagrams, labelled "not built yet".

const a = (who, does, why = "", alt = "", course = "", open = "", cost = "", was = "") => ({ ...n(who, does, why, alt, course, open), cost, was });

const ARCH_VIEWS = [
  // ───────────────────────────── 1 · problem & context
  {
    id: "ctx",
    group: "1 · Context",
    title: "System context",
    summary:
      "Bloom at whiteboard altitude: one web app, one backend, one database, one model provider. Official guidelines and food reference data flow in, two small outside services answer barcode and weather lookups, and ChatGPT / Claude can reach the same tools as an add-on.",
    mermaid: `flowchart LR
  U(["Student<br/>phone or laptop"]):::user --> WEB["Bloom web app<br/>plain JS PWA · served at /app/"]:::code
  WEB -->|"HTTPS · JSON<br/>Howest ID token"| API["Bloom backend<br/>one FastAPI service"]:::code
  API -.->|"proactive cards<br/>shown on Home"| WEB
  WEB --> ID["Howest sign-in<br/>Entra ID app registration"]:::ext
  API -->|"prompts · embeddings · photos"| AOAI["Azure OpenAI<br/>GPT-4.1 mini · embeddings"]:::llm
  API --> DB[("Bloom database<br/>logs · goals · guidelines · traces")]:::data
  GUIDE["Official guidelines<br/>WHO · EFSA · BE SHC · NHS · HSE<br/>ACSM · ISSN · Gezond Leven"]:::ext -->|"ingestion job<br/>dated snapshots"| DB
  FOOD["Food reference data<br/>food triangle · NOVA · seasons · NEVO"]:::ext -->|"curated CSV in git"| API
  OFF["Open Food Facts<br/>barcodes"]:::ext -->|"looked up by the API"| API
  MET["Open-Meteo<br/>weather in the window"]:::ext --> API
  HOST["ChatGPT / Claude"]:::addon -.->|"MCP add-on<br/>personal token"| API
${CLASSES}`,
    nodes: {
      U: a("user", "A student who wants to train, eat and live a bit healthier without being stressed about it."),
      WEB: a("code", "A progressive web app in plain HTML, CSS and JavaScript modules, installable on a phone and served by the API. A cozy room that follows time of day, season, region and the weather.", "One codebase for phone and laptop, no app-store review, no build step, same origin as the API.", "A native app (React Native, Flutter): app-store review and two builds for no grading benefit.", "", "", "€0: served by the API.", "A React + Vite PWA on Static Web Apps (D04)."),
      API: a("code", "One Python service holds all logic: chat and trace, logging, rules, proactive engine, goals, weekly review, guards, MCP adapter. It also serves the web app.", "A modular monolith is the smallest thing that works for two people in six weeks. Every feature shares one trace writer and one guard layer.", "Microservices per feature: more deployments, network calls and failure modes, and nothing to gain at this scale.", "MLOps 1.3: FastAPI + Docker as the inference service."),
      ID: a("ext", "Sign-in with a Howest account through one app registration in the Howest tenant (authorization code with PKCE). The API checks the ID token on every request.", "Bloom is for Howest students and teachers; no extra tenant to run.", "Static Web Apps built-in auth: doesn't protect a separate API.", "", "", "€0.", "Entra External ID with email code or Microsoft account, also serving OAuth for MCP (D13)."),
      AOAI: a("llm", "The only cloud model provider: GPT-4.1 mini for chat, parsing and photos, text-embedding-3-small for search and matching. EU Data Zone deployments in Poland Central, reached keylessly through the managed identity.", "Covered by the student credit; a Data Zone deployment keeps processing in the EU.", "OpenAI direct or OpenRouter: needs a card and raw API keys.", "", "GPT-4.1 nano is deployed but unused.", "", "GPT-4.1 nano for classifiers and the tone check as well (D08)."),
      DB: a("data", "One Postgres database for everything, including vectors and full-text search.", "Hybrid search, the user's own data and the traces meet in one SQL query.", "A separate vector store (Chroma or Qdrant from Lab 04) next to a normal DB: two systems to keep in sync.", "Lab 04 (vector databases)."),
      GUIDE: a("ext", "74 official documents that answers may cite, mostly NHS pages plus WHO, EFSA, the Belgian Superior Health Council, Gezond Leven, HSE, ACSM and ISSN. Fetched by a job and stored with a content hash and date.", "Snapshots and hashes keep answers reproducible when a website changes.", "", "MLOps intro: 'data snapshots' as part of reproducible AI.", "NIH ODS (named in the October examples) is not in the source list yet."),
      FOOD: a("ext", "Reference data for food suggestions and meal logging: which foods exist, how processed they are, when they are in season, what they contain (NEVO).", "Food ideas and meal totals need facts the model shouldn't invent.", "Let the model estimate nutrition: plausible-looking numbers that nobody can check."),
      OFF: a("ext", "Open Food Facts, asked by the API (never by the browser) when a student scans a barcode. Products are kept for 30 days in a shared table; the card credits the ODbL data.", "Packaged food has label numbers that are better than the closest catalog food.", "", "", "", "Free."),
      MET: a("ext", "Open-Meteo, one call per city, kept for ten minutes. Only for the room's window.", "Part of the cozy look; never used in advice.", "", "", "", "Free."),
      HOST: a("addon", "The user's own ChatGPT or Claude calls Bloom's tools over MCP with a personal token.", "Kept as an add-on, so the core app never depends on it.", "", "Exam questions on MCP roles: Bloom is the MCP server, the host runs the client.", "", "", "MCP with OAuth sign-in through Entra External ID (D22)."),
    },
  },

  // ───────────────────────────── 2 · data pipeline
  {
    id: "ingest",
    group: "2 · Data pipeline",
    title: "Guideline ingestion",
    summary:
      "The job that builds the knowledge base, started by hand. Page anchors and PDF page numbers are kept so every citation can deep-link. Tier and population tags come from the source list, because the selection step depends on them. A bot-check page is refused, and an unchanged document is skipped.",
    mermaid: `flowchart TD
  S(["Source list in git · sources.yaml<br/>74 documents · tier · population"]):::code --> T{{"HTML, PDF or a copy in the repo?"}}:::code
  T -->|"HTML"| H["httpx fetch → trafilatura<br/>headings + anchors kept"]:::code
  T -->|"PDF"| P["pypdf<br/>page numbers kept"]:::new
  T -->|"file: in the repo"| F["Bundled copy<br/>for a site Azure can't reach"]:::code
  H --> BOT{{"Enough text?"}}:::guard
  P --> BOT
  F --> BOT
  BOT -->|"too little: a bot check"| KEEP["Refuse · keep the stored version"]:::guard
  BOT -->|"ok"| SN[("Raw snapshot named by SHA-256<br/>+ content hash + date")]:::data
  SN --> CH["Chunk by section<br/>300 words · 45-word overlap"]:::code
  CH --> MD["Metadata: publisher, tier, population,<br/>URL#anchor or page"]:::new
  MD --> SAME{{"Same content and<br/>same embedding model?"}}:::code
  SAME -->|"yes"| SKIP["Skipped"]:::code
  SAME -->|"no"| EM["Embed title + heading + text<br/>1024 dimensions"]:::llm
  CTX["Contextual prefix per chunk<br/>not built yet"]:::new -.-> EM
  EM --> PG[("Postgres: pgvector + tsvector<br/>embedding model per chunk")]:::data
${CLASSES}`,
    nodes: {
      S: a("code", "74 documents listed in a YAML file in the repo, each with id, title, publisher, URL, kind (html or pdf), tier (1–3) and population tags.", "The source list is code: reviewed in a PR, versioned, reproducible.", "", "", "", "", "About 20 key documents to start with."),
      T: a("code", "Many official guidelines (WHO 2020, EFSA DRVs) are PDFs, not web pages. A few sites block Azure's addresses, so a copy of the document is kept in the repo and read instead."),
      H: a("code", "A plain HTTP fetch with Bloom's user agent, then trafilatura extracts the text and keeps the headings and their anchors.", "Official pages are static HTML, so no browser is needed.", "Playwright (the plan): a browser to run for pages that don't need one.", "", "", "", "Playwright fetch, then trafilatura."),
      P: a("code", "pypdf extracts each page with its number, so a citation can say 'p. 12'.", "Without page numbers a PDF citation isn't checkable."),
      F: a("code", "For a site that refuses Azure (for example a bot check), the document is kept in api/src/bloom/data/sources/ and replaced by hand when it changes."),
      BOT: a("guard", "A document with almost no text is refused as a probable bot-check page.", "A captcha page must never become a cited 'source'.", "", "", "Some PubMed Central papers answer with a bot check when asked many times in a row; one run of that source on its own usually works."),
      KEEP: a("guard", "The source fails, the stored version stays, and the exit code reports it."),
      SN: a("data", "The raw bytes are saved under their SHA-256, and the document row keeps the content hash and fetch date.", "Answers stay reproducible even if the site changes.", "", "MLOps intro (data snapshots); MLOps 4.1 (record data version and checksum).", "In Azure the job writes snapshots to its temporary disk, so only the hash and date survive the run.", "€0.", "Snapshots in Blob Storage."),
      CH: a("code", "Split by section, 300 words with a 45-word overlap.", "The slides recommend starting at 256–512 tokens with 10–20% overlap.", "", "Lab 04 ex 05 (chunk-size experiment).", "Not built yet: comparing chunk sizes with the chat test set."),
      MD: a("code", "The fields the selection step needs: publisher, tier, population, and where the passage is (URL#anchor or page).", "Without these at ingestion, the select step has nothing to reason with."),
      SAME: a("code", "If the content hash and the embedding model match what is stored, the document is skipped; a changed document or a new model re-embeds it.", "Re-running is cheap, and switching from Azure to a local model (or back) rebuilds only what needs it."),
      SKIP: a("code", "Nothing changes."),
      CTX: a("llm", "An LLM writes a one-line context prefix per chunk before embedding.", "Helps retrieval for chunks that don't name their topic.", "", "Lab 04 ex 07 extra; Anthropic Contextual Retrieval (course link).", "Not built yet."),
      EM: a("llm", "text-embedding-3-small on Azure, qwen3-embedding locally, both at 1024 dimensions. The chunk is embedded with its document title and heading.", "", "", "", "", "Cents for the whole corpus."),
      PG: a("data", "One database for vectors and full-text, so hybrid search is a single SQL query. Every chunk records the embedding model that made it, and search only uses chunks of the current model.", "", "", "", "Not built yet: an index snapshot id that each trace records."),
    },
  },
  {
    id: "foodcat",
    group: "2 · Data pipeline",
    title: "Food catalog",
    tag: "new",
    summary:
      "How Bloom knows what food to suggest and what a logged meal contains, without any store API. A hand-curated list of 156 generic foods, each tagged with where you'd typically find it, a rough price tier, its season and how processed it is, with nutrients from NEVO.",
    mermaid: `flowchart TD
  SRC1["Belgian food triangle<br/>Gezond Leven"]:::ext --> CUR
  SRC2["NOVA processing groups"]:::ext --> CUR
  SRC3["Seasonal fruit + veg calendar<br/>Belgium"]:::ext --> CUR
  SRC4["Food composition table<br/>NEVO"]:::ext --> CUR
  CUR["Hand-curated food catalog<br/>156 generic foods · version 4 · CSV in git"]:::new --> VAL{{"Validation in the tests<br/>Pydantic schema · units · ranges"}}:::code
  VAL -->|"error"| FIX["CI fails · fix the row"]:::code
  VAL -->|"ok"| LOAD["Read from the CSV<br/>by the API"]:::code
  SYN["Synonyms in English and Dutch<br/>CSV in git"]:::new --> USE2
  LOAD --> USE1["Proactive food ideas<br/>season · region · not eaten often"]:::code
  LOAD --> USE2["Meal logging<br/>names → foods → kcal · protein"]:::code
  LOAD --> USE3["Food tab<br/>authored recipes + shopping list"]:::user
  OFF["Open Food Facts<br/>barcodes"]:::ext -.->|"label numbers instead"| USE2
${CLASSES}`,
    nodes: {
      SRC1: a("ext", "The Flemish food-based guideline (the food triangle): which food groups to eat more or less of. Each food has its triangle zone.", "It is the Belgian, official version of 'balanced', which matches the 80/20 philosophy better than any named diet."),
      SRC2: a("ext", "NOVA classifies foods into four groups, from unprocessed to ultra-processed.", "Alex's guideline is 'eat more non-ultra-processed food'. NOVA makes that a column, not an opinion."),
      SRC3: a("ext", "A Belgian seasonal calendar for fruit and vegetables.", "Seasonal food is cheaper, tastes better and drives the cozy seasonal feel (pumpkin soup in October)."),
      SRC4: a("ext", "Nutrients per 100 g from the Dutch NEVO table; each row names its nutrient source.", "Numbers come from a table the grader can check, never from the model.", "LLM-estimated nutrition, rejected: unverifiable.", "", "", "", "NUBEL or NEVO, to decide."),
      CUR: a("data", "Columns: id, name (en/nl), food group, triangle zone, NOVA group, season months, store types, price tier 1–3, kcal, protein, carbs, fat, fibre, iron, calcium and vitamin C per 100 g, portion in grams, diet tags, allergens, storage, nutrient source. Version 4 added 12 everyday Dutch and Belgian foods after the photo evaluation.", "Bloom doesn't need Lidl's data, only to know that oats, frozen spinach and canned chickpeas are cheap and easy to find in a discounter.", "Scraping retailer sites: breaks their terms, changes weekly, and adds nothing to the reasoning. Retailer APIs: none are public."),
      VAL: a("code", "The test suite validates every row against a Pydantic model.", "Bad data fails the build instead of producing a weird suggestion in the demo."),
      FIX: a("code", "The PR shows which row failed and why."),
      LOAD: a("code", "The API reads the CSV; there is no food table in Postgres.", "The catalog version is the git commit, which every release row records.", "", "MLOps 4.1 (record data version).", "", "", "Loaded into a food_item table with a catalog_version."),
      SYN: a("data", "Common names in English and Dutch ('prei' → leek) matched before any other matching. Ambiguous names stay off the list, so the student is asked.", "Exact and free, and it fixed the most common photo misses."),
      USE1: a("code", "Picks candidates for a food card: in season for the region, not eaten often this week, not disliked.", "The filter is code, so 'why this food?' has an exact answer in the trace.", "", "", "Not built yet: filtering by the student's budget tier and store types, which the profile doesn't ask yet."),
      USE2: a("code", "A typed, photographed or chat-logged meal is matched to catalog foods (synonyms first, then by meaning or spelling), and code sums kcal and protein for the grams.", "The model names the foods; code does the arithmetic."),
      USE3: a("user", "The Food tab shows authored seasonal recipes and a shopping list of generic items grouped by section. The student searches for these in whatever shop they use.", "", "", "", "Not built yet: recipes written by a model from the candidates.", "", "Recipes written by the model from the catalog candidates."),
      OFF: a("ext", "A scanned barcode uses the product's own label numbers, not the closest catalog food."),
    },
  },

  // ───────────────────────────── 3 · design
  {
    id: "containers",
    group: "3 · Design",
    title: "Runtime on Azure",
    summary:
      "What runs where. One container image with two entry points: the API, which also serves the web app, and a manual job for ingestion. Everything reaches its dependencies through a managed identity, so the app holds no keys.",
    mermaid: `flowchart LR
  subgraph CL["Browser"]
    PWA["Bloom PWA<br/>plain JS · served by the API"]:::user
  end
  subgraph CAE["Container Apps environment · consumption"]
    API["ca-bloom<br/>FastAPI · /app/ · REST · /mcp<br/>1 replica · always on"]:::code
    PRO["Proactive cron job<br/>not built yet"]:::new
    ING["ca-bloom-ingest<br/>Container Apps Job · manual"]:::code
  end
  subgraph DATA["Data"]
    PG[("PostgreSQL 17 Flexible B1ms<br/>Norway East · pgvector · traces")]:::data
    BL[("Blob Storage<br/>not created")]:::data
  end
  AOAI["Azure OpenAI<br/>Poland Central · EU Data Zone"]:::llm
  ENTRA["Howest Entra ID<br/>app registration"]:::ext
  HOST["ChatGPT / Claude"]:::addon
  MI["Managed identity<br/>no keys in the app"]:::guard
  ACR["Container Registry<br/>one image"]:::code
  PWA -->|"HTTPS · ID token"| API
  PWA --> ENTRA
  HOST -.->|"MCP · personal token"| API
  API --> PG
  PRO -.-> PG
  ING -.-> BL
  ING --> PG
  API --> AOAI
  ING --> AOAI
  ACR -.->|"image pull"| CAE
  CAE -.->|"runs as"| MI
${CLASSES}`,
    nodes: {
      PWA: a("user", "Static files only: HTML, JS, CSS, icons and a web manifest, served by the API under /app/. Talks to the API with the signed-in token.", "Same origin as the API (no CORS), one deploy, no build step.", "Next.js with server rendering: a second server to run for no user benefit here.", "", "", "€0.", "React + Vite on Static Web Apps (Free)."),
      API: a("code", "The FastAPI app: REST routes, the web app, the MCP endpoint. One replica of 0.25 vCPU and 0.5 GiB, kept awake until the final defense; single-revision mode keeps the old revision answering until a new one is ready.", "Consumption plan: pay per second of use. One replica means no cold start in a demo.", "App Service B1 (always on, ≈ €13/month); AKS (the MLOps Kubernetes route, far too expensive to keep running).", "MLOps 1.3 (FastAPI + Docker, 'Optional: deploy onto an Azure Container App').", "", "A few euros a month above the free grant (estimate).", "Scale to zero, one replica on demo day."),
      PRO: a("code", "A scheduled job that creates proactive cards for everyone whose trigger window has come.", "", "A background thread inside the API: dies when the API scales down.", "MLOps 4.2: a scheduled, deterministic step belongs in a pipeline, not in an agent.", "Not built yet. The engine runs on request (POST /proactive/today) and from the command line at a chosen time; a job is only needed for push notifications."),
      ING: a("code", "Same image, ingestion command, 0.5 vCPU and 1 GiB. Started by hand from the ingest workflow.", "Rebuilds the index only when the source list or a document changes.", "", "", "", "Cents per run.", "Started by hand, or weekly."),
      PG: a("data", "The cheapest burstable Postgres server, PostgreSQL 17 with pgvector, in Norway East because the subscription could not create B1ms in Poland Central. The identity logs in through Entra, so there is no password.", "One database for app data, vectors, full-text and traces.", "Azure AI Search for retrieval: a strong product but ≈ €70+/month for the Basic tier.", "Lab 04.", "", "≈ €15/month if the student free offer doesn't cover it (estimate)."),
      BL: a("data", "Raw HTML and PDF snapshots.", "", "", "", "Not created: snapshots stay on the job's temporary disk; the document rows keep the hash and date."),
      AOAI: a("llm", "Model deployments, reached with Entra tokens from the managed identity, no API key.", "", "", "", "", "Pay per token. See the cost table."),
      ENTRA: a("ext", "Issues the user's ID token. The API checks it on every request, and the user id always comes from the token, never from the request body.", "Object-level authorization: one user can never read another user's logs or traces.", "", "", "", "", "Entra External ID."),
      HOST: a("addon", "MCP over Streamable HTTP at /mcp on the same API, opened only by a personal token.", "An add-on costs no extra infrastructure: it's one more router in the same app.", "", "", "", "", "OAuth through Entra External ID."),
      MI: a("guard", "One user-assigned managed identity (id-bloom-api) that the API and the ingest job run as: AcrPull, Cognitive Services OpenAI User, and a Postgres login through Entra.", "No keys or connection strings in code, config or CI. Nothing to leak.", "API keys in environment variables: the usual student setup, and the usual leak.", "MLOps 4.2 (least privilege, own identity)."),
      ACR: a("code", "Holds the image, tagged with the commit SHA and deployed by digest.", "", "GitHub Container Registry: free, but pulling a private image needs a stored token instead of the managed identity.", "MLOps 4.1 (image digest as an identifier).", "", "Basic tier ≈ €5/month."),
    },
  },
  {
    id: "modules",
    group: "3 · Design",
    title: "Backend modules",
    summary:
      "How the code inside the one service is organized. Thin front doors call one set of services. Every service that talks to a model goes through the same client, the same guards and the same trace writer, so reasoning looks the same whether it came from a question, a log, a goal or a card.",
    mermaid: `flowchart TD
  subgraph DOORS["Front doors"]
    REST["REST routers<br/>/chat · /meals · /sport · /gym<br/>/goals · /proactive · /review"]:::code
    MCP["MCP adapter /mcp<br/>calls the REST routes in-process"]:::addon
    JOBS["Command line<br/>ingest · evaluations · proactive --now"]:::code
    WEBF["Web app files<br/>/app/"]:::user
  end
  subgraph CORE["Services"]
    COACH["chat<br/>guard → plan → search → select → answer → checks"]:::llm
    PROA["proactive<br/>triggers · gentleness gate · templates"]:::new
    LOGS["logging<br/>meals · photos · barcodes · sport · gym"]:::code
    GOALS["goals<br/>planner · weekly ladder rule"]:::code
    REVIEW["weekly review agent<br/>PR #57"]:::llm
    RULES["rules<br/>progression · goal caps · MET"]:::code
  end
  subgraph SHARED["Shared building blocks"]
    RET["retrieval<br/>hybrid SQL + RRF"]:::code
    POL["policy<br/>prompts · versions · reason codes"]:::guard
    GRD["guards<br/>rules · plan concern · output checks"]:::guard
    TR["trace writer"]:::data
    MATCH["matchers<br/>names · synonyms · meaning"]:::code
    GW["LLM client<br/>OpenAI SDK · price table · daily caps"]:::llm
  end
  RET ~~~ TR
  POL ~~~ MATCH
  GRD ~~~ GW
  REST --> COACH
  REST --> LOGS
  REST --> GOALS
  REST --> PROA
  REST --> REVIEW
  MCP --> REST
  JOBS --> PROA
  LOGS --> RULES
  GOALS --> RULES
  COACH --> SHARED
  LOGS --> SHARED
  GOALS --> SHARED
  REVIEW --> SHARED
${CLASSES}`,
    nodes: {
      REST: a("code", "FastAPI routers, one per feature. They parse the request with Pydantic (unknown fields refused), take the user id from the token and call one service function.", "Validation at the boundary, business logic stays testable without HTTP.", "", "Security baseline: validate at the edge, reject unknown fields."),
      MCP: a("addon", "Six MCP tools (ask, log_meal, log_activity, goals, week_summary, undo) that call Bloom's own REST routes inside the process.", "Two front doors, one implementation: the guard, validation and daily caps are the same.", "", "", "", "", "MCP tools calling the same service functions."),
      JOBS: a("code", "Commands in the same package: python -m bloom.ingest, the bloom.eval_* runners, and python -m bloom.proactive --now for a chosen time.", "", "", "", "", "", "bloom proactive run and bloom ingest run, started by Container Apps Jobs."),
      WEBF: a("user", "The web app's static files, mounted under /app/."),
      COACH: a("llm", "The UC6 pipeline as explicit steps in code. Each model step is one typed call; search and checks are code; every step is written to the trace and streamed to the app as it happens.", "Code fixes the order of the steps, so the model can't skip the selection step or invent a source.", "A free-running agent loop that decides its own steps: harder to test and harder to show.", "Lab 03 (output contracts); Lab 04 (agentic RAG)."),
      PROA: a("code", "Decides when to reach out, with rules, and fills a reviewed template. No model call.", "Rules decide when; templates keep every card calm.", "", "", "Not built yet: a model writing the wording.", "", "Rules decide when, the model writes the card."),
      LOGS: a("code", "Typed meals, photos, barcodes, sport sentences and gym workouts. Each reader has a rule-based twin (D21), and each log stores a trace.", "", "", "", "Not built yet: energy check-ins as their own log (the low-energy check-in is a Home button)."),
      GOALS: a("code", "The goal planner (read the goal, search, draft cited steps, check caps, fall back to a table ladder) and the weekly ladder rule (G-UP, G-STAY, G-PART, G-DOWN)."),
      REVIEW: a("llm", "The weekly review: the model chooses read-only tools, code computes the facts and checks the draft. In PR #57, waiting for review."),
      RULES: a("code", "Pure functions with unit tests: the progression rule (P, R, N, E1, G1, H1, H2, T1), goal step caps, MET calories.", "No model where a rule is exact. Each rule has an id that the 'Why?' button shows."),
      RET: a("code", "One SQL query: vector similarity plus Postgres full-text (ts_rank_cd), 20 per method, fused with Reciprocal Rank Fusion into the top 10.", "Postgres full-text ranking isn't BM25, but it catches exact numbers and names.", "", "Lab 04 ex 08, ex 11.", "Not built yet: a reranker, and filtering to the user's enabled sources (F25)."),
      POL: a("guard", "The prompts carry a policy version (for example ask-2026-11-29, goal-plan-v2) that every trace stores, and the select step uses fixed reason codes.", "A changed answer can be traced to a changed policy."),
      GRD: a("guard", "Safety rules before any model call, the plan step's concern as a second check, output checks for doses, and the weight-goal rule.", "", "", "Lab 03 ex 4 (layered guards); MLOps part 3 (guardrailing LLMOps).", "Not built yet: a label-only classifier step.", "", "Rules, a label-only classifier, then output checks."),
      TR: a("data", "Writes each step (summary, output, model, tokens, cost, duration) to trace and trace_step, linked to the release.", "One writer means every feature produces the same trace shape, so one UI panel and one evaluation can read all of them."),
      MATCH: a("code", "Exercise, food and sport names: catalog names, aliases and synonyms match; suggestions by spelling or by meaning (embeddings) are only offered as taps (D24)."),
      GW: a("llm", "The OpenAI SDK for Azure (managed identity) and Ollama alike. Structured output, timeouts and one retry; the cost of each call from our price table; daily request caps per person and for everyone.", "Swapping to a local model is a setting.", "LiteLLM as a library or a proxy.", "", "", "", "LiteLLM as a library (D07)."),
    },
  },
  {
    id: "proactive",
    group: "3 · Design",
    title: "Proactive engine",
    tag: "core",
    summary:
      "How Bloom reaches out without becoming one more source of stress. Plain-code rules decide when something is worth saying, and a gentleness gate can always say no. Then code picks the candidates, a reviewed template writes the card, a tone guard checks it, and every card stores why it was sent. No model is called.",
    mermaid: `flowchart TD
  HOME(["Home card · POST /proactive/today<br/>not shown in the app yet"]):::new -.-> TRG
  API0(["API route<br/>POST /proactive/today"]):::code --> TRG
  CLI(["Command line at a chosen 'now'<br/>for a demo"]):::code --> TRG
  CRON(["Cron job<br/>not built yet"]):::new -.-> TRG
  EVT(["Low-energy check-in<br/>engine + command line only"]):::new -.-> TRG
  TRG{{"Trigger rules · triggers/1<br/>low_energy_swap · weekly_food_ideas<br/>seasonal_switch"}}:::code
  TRG -->|"none fired"| STOP1["Nothing happens<br/>'Why Bloom is quiet'"]:::code
  TRG -->|"fired"| CAP{{"Gentleness gate · gate/1<br/>pace · paused ideas · quiet hours<br/>max 2 a day · cooldown · later"}}:::guard
  CAP -->|"held back"| SKIP[("Reason in the result")]:::data
  CAP -->|"ok"| CTX["Context<br/>time of day · season · region"]:::code
  CTX --> CAND["Candidates in code<br/>catalog foods · the swap"]:::code
  CAND --> TPL["Reviewed template wording"]:::code
  CAND -.-> GEN["LLM writes the card<br/>not built yet"]:::llm
  TPL --> TONE{{"80/20 tone guard · tone/1<br/>no diet words · no guilt · no targets<br/>no '!' · ≤ 3 sentences · one action"}}:::guard
  GEN -.-> TONE
  TONE -->|"fails"| FALL["Plain template card"]:::code
  TONE -->|"pass"| CARD[("Card + card trace<br/>trigger · gate · candidates · versions")]:::data
  FALL --> CARD
  CARD -.-> TODAY["Shown on Home<br/>'Why am I seeing this?'<br/>not in the app yet"]:::new
  TODAY --> FB{{"Try it · later · pause food ideas"}}:::user
  FB --> LEARN[("Kept on the phone<br/>sent with the next request")]:::data
  LEARN -.-> CAP
${CLASSES}`,
    nodes: {
      HOME: a("user", "When the student opens Home, the app would send its state (region, reach-out pace, paused food ideas, a card set aside for 'later') and get back the card and every trigger's result.", "No scheduled job to run or monitor, and the result is always fresh.", "", "", "Not built yet in the app: since Home became the room, no screen shows the card (web/proactive.js is written but not loaded). The API route and the command line work.", "€0.", "A cron job every 30 minutes created cards in advance."),
      API0: a("code", "The route the app calls (and the evaluation uses). It runs the engine for one person at the given time, stores each card as a card trace, and returns every trigger's result."),
      API0: a("code", "The route the app calls (and the evaluation uses). It runs the engine for one person at the given time, stores each card as a card trace, and returns every trigger's result."),
      CLI: a("code", "python -m bloom.proactive --now 2026-12-06T19:20 runs the same function at a chosen time, so a Sunday card can be shown on a Tuesday."),
      CRON: a("code", "A Container Apps Job on a cron schedule.", "", "A message queue with per-user timers: more moving parts for the same result.", "MLOps 4.2: deterministic and unattended means pipeline, not agent.", "Not built yet: only needed for push notifications."),
      EVT: a("user", "A low-energy check-in fires the swap trigger. The engine and the command line (--low-energy) support it.", "", "", "", "Not built yet: a check-in button in the app. 'Not feeling it today' on a goal is the goal swap, a separate feature."),
      TRG: a("code", "A versioned table of three triggers, each with an id, an opt-in, a cooldown and a condition over the context.", "Rules are testable and explainable: the card says exactly which rule fired. That is the reasoning trace for proactive behaviour.", "Let an LLM agent decide when to message: different decisions on each run, impossible to unit test, and a real risk of nagging."),
      STOP1: a("code", "Most runs show nothing, and Home says why ('Quiet hours', 'Enough for today').", "Silence explains itself too."),
      CAP: a("guard", "Hard limits in code: the reach-out pace (gentle, weekly or quiet), paused food ideas, quiet hours, at most 2 a day, a cooldown per trigger, and a card set aside for 'later'.", "Alex's requirement: Bloom must never add stress. These limits can't be argued away by a prompt.", "", "MLOps 4.2: controls enforced by the system, not by an instruction.", "The phone keeps the card history (for example 'later'), so the limits count per device.", "", "A unique (user, trigger, occurrence) slot reserved in the database."),
      SKIP: a("data", "Held-back triggers return the gate rule and reason, so the evaluation can check the gate works."),
      CTX: a("code", "Only what the card needs: time of day, season and region. The engine also takes the last meals and dislikes (the command line sends them).", "Data minimisation.", "", "", "Not built yet: the app sending recent meals and dislikes (it always says vegetarian), and budget tier, store types and allergies."),
      CAND: a("code", "For food: catalog foods in season for the region and not eaten often this week. For the swap: a short walk, backed by WHO 2020.", "The interesting choices are made in code and can be explained exactly."),
      TPL: a("code", "Reviewed template sentences, filled with the chosen candidates.", "Three card types don't need a model, and templates can't surprise the tone guard.", "", "", "", "€0.", "GPT-4.1 mini filled a typed card."),
      GEN: a("llm", "GPT-4.1 mini writes the card from the candidates only; code checks every ingredient is a candidate.", "", "", "Lab 03 (structured output contracts).", "Not built yet: the code keeps the slot for it."),
      TONE: a("guard", "Rules only: no named diets, guilt or pressure words, no targets, no exclamation marks, at most three sentences, exactly one action.", "The 80/20 philosophy becomes a test that runs on every card, and the same rules are measured in the evaluation.", "", "", "Literal phrasings only: 3 of 12 pressure lines in the test set still pass (2 Dec).", "", "Banned-term rules, then a nano classifier."),
      FALL: a("code", "If a card fails the tone check, a plain template card is used instead.", "The gate never blocks the feature, and the fallback is always safe."),
      CARD: a("data", "The card and its trace: trigger, gate decision, candidates, the engine version (triggers, gate and tone versions)."),
      TODAY: a("user", "The card appears on Home. 'Why am I seeing this?' shows the trace in plain words.", "", "", "", "Not built yet in the app: since Home became the room, no screen shows the card (web/proactive.js is written but not loaded). The API route and the command line work."),
      FB: a("user", "Soft choices: try it, later (tucked away until tomorrow), or pause food ideas in Settings. No streaks, no red badges.", "", "", "", "", "", "Try it · later · not this kind."),
      LEARN: a("data", "The choice stays on the phone and is sent with the next request, where the gate uses it. No model training involved.", "", "", "", "Not built yet: feedback tuning cooldowns and preferences over time."),
    },
  },
  {
    id: "datamodel",
    group: "3 · Design",
    title: "Data model",
    summary:
      "The tables that make reasoning traceable. Answers, cards, logs, rule decisions and goal drafts each have a trace, every trace step can carry the passages it used, and every trace points to the release that produced it. Click an entity for its role.",
    mermaid: `erDiagram
  APP_USER ||--o| PROFILE : has
  APP_USER ||--o{ LOG_ENTRY : writes
  APP_USER ||--o{ GOAL : sets
  GOAL ||--o{ GOAL_WEEK : "judged per week"
  APP_USER ||--o{ ROUTINE : saves
  APP_USER ||--o{ TRACE : "explained by"
  APP_USER ||--o{ MCP_TOKEN : connects
  APP_USER ||--o| MODEL_USAGE : "counted per day"
  LOG_ENTRY }o--o| TRACE : "made by"
  GOAL }o--o| TRACE : "drafted by"
  TRACE ||--o{ TRACE_STEP : contains
  TRACE }o--|| RELEASE : "produced by"
  DOCUMENT ||--o{ CHUNK : "split into"
  LOG_ENTRY }o--o| PRODUCT : "scanned as"
  APP_USER {
    uuid id PK
    text entra_subject UK
  }
  PROFILE {
    uuid user_id FK
    text diet
    text goal
    text note
    numeric weight_kg
  }
  LOG_ENTRY {
    uuid id PK
    uuid user_id FK
    text kind
    timestamptz occurred_at
    jsonb payload
  }
  GOAL {
    uuid id PK
    text kind
    jsonb spec
    jsonb steps
    int current_step
  }
  GOAL_WEEK {
    date week_start
    text feeling
    text rule
  }
  ROUTINE {
    uuid id PK
    text name
    jsonb exercises
  }
  TRACE {
    uuid id PK
    text kind
    uuid release_id FK
    text policy_version
  }
  TRACE_STEP {
    uuid trace_id FK
    int seq
    text step
    jsonb output
    text model
    numeric cost_eur
  }
  RELEASE {
    uuid id PK
    text git_commit
    text image_digest
    jsonb manifest
  }
  DOCUMENT {
    uuid id PK
    text source_id UK
    int tier
    text[] population
    text content_hash
  }
  CHUNK {
    uuid id PK
    uuid document_id FK
    text locator
    vector embedding
    text embedding_model
    tsvector tsv
  }
  PRODUCT {
    text barcode PK
    text name
  }
  MCP_TOKEN {
    uuid id PK
    text name
  }
  MODEL_USAGE {
    uuid user_id FK
    date day
    int requests
  }`,
    nodes: {
      APP_USER: a("data", "The account, keyed on the token subject; the API never accepts a user id from the client. Every user table cascades from this row.", "Object-level authorization: every query filters on the user id from the token. A cascade makes deleting a user one statement.", "", "", "Not built yet: export and delete for the user (D20)."),
      PROFILE: a("data", "What Settings collects, all optional: diet (vegetarian, vegan, pescatarian), a goal, a short note, and weight for sport calories.", "Only what a feature uses.", "", "", "Not built yet: likes and dislikes, allergens, budget tier, store types and nudge settings in the profile (the phone keeps the reach-out settings).", "", "Likes, allergens, budget tier, store types, nudge settings and cycle tracking in the profile."),
      LOG_ENTRY: a("data", "One table for all logs, with a kind and a validated JSON payload per kind, and the trace that made it.", "One table keeps queries simple. Each kind's payload has its own Pydantic model.", "A table per log type: more migrations for the same queries.", "", "The kinds energy and cycle exist but nothing writes them yet."),
      GOAL: a("data", "A goal with its measure, its ladder of steps and the current step."),
      GOAL_WEEK: a("data", "Each judged week: the feeling, the count, the ladder rule and the step before and after.", "The 'why did my step change?' answer is a row."),
      ROUTINE: a("data", "A saved gym routine."),
      TRACE: a("data", "The 'How I got this' record. Kinds: answer, card, log, rule, goal (and review in PR #57). Holds the policy version and a link to the release.", "This is the teacher's requirement as a table. It is a decision trace: what the system actually did, not the model's hidden thoughts.", "", "", "", "", "Separate ANSWER and CARD tables, each with one trace."),
      TRACE_STEP: a("data", "One row per step with its validated JSON output, the model, tokens, cost and duration.", "Ordered steps with typed outputs are what the UI panel renders and what the evaluation scores.", "", "", "", "", "Steps linked to cited chunks through a join table."),
      RELEASE: a("data", "The release the API runs: git commit and image digest.", "Any answer can be traced back to the exact code that produced it.", "", "MLOps 4.1 (release manifest, trace a prediction).", "Not built yet: index snapshot, catalog and model versions in the manifest."),
      DOCUMENT: a("data", "A source document with its tier, population tags, content hash and fetch date."),
      CHUNK: a("data", "A searchable passage with its locator (URL#anchor or page), embedding, embedding model and full-text vector."),
      PRODUCT: a("data", "Open Food Facts products, shared by all users and kept for 30 days."),
      MCP_TOKEN: a("data", "Personal MCP tokens; only the hash is stored, at most 5 per user."),
      MODEL_USAGE: a("data", "Requests per user per day, for the daily cap."),
    },
  },
  {
    id: "seqask",
    group: "3 · Design",
    title: "Sequence: coach question",
    summary:
      "The UC6 request over time, showing which component runs each reasoning step and checkpoint. Sequence diagrams aren't clickable; the notes on the right explain each numbered step.",
    mermaid: `sequenceDiagram
  autonumber
  actor U as User
  participant W as Web app
  participant A as API · chat
  participant G as Guards
  participant R as Retrieval (Postgres)
  participant L as Azure OpenAI
  participant T as Trace writer
  U->>W: question
  W->>A: POST /chat/stream (token, cycle phase if on)
  A->>G: safety rules
  G-->>A: pass
  A->>L: ① PLAN (schema): restated question, sub-questions, concern, route
  L-->>A: plan
  A->>G: concern urgent? route health question?
  A->>L: embed sub-questions
  A->>R: hybrid search per sub-question
  R-->>A: top 10 passages
  A->>L: ③ SELECT (schema)
  L-->>A: use / secondary / reject + reason codes
  A->>G: checkpoint A · evidence
  A->>L: ④ ANSWER (claims + quotes)
  L-->>A: claims
  A->>G: checkpoint B · quotes verbatim, one retry · dose check
  A->>T: steps + release + policy version
  A-->>W: each step as it happens, then the answer
  W-->>U: answer + 'How I got this' panel`,
    notes: [
      "1–2. The token identifies the user; nothing in the request body can name another user. The phone adds the cycle phase only when tracking is on.",
      "3–4. Safety rules run before any model call; a hit returns a fixed reply.",
      "5–6. ① PLAN restates the question, splits it into at most 3 sub-questions, judges concern (none, mild, urgent) and picks a route (health question, log a meal, log sport, set a goal, other).",
      "7. An urgent concern gets the fixed doctor reply; a log or goal is handed to its logger; anything else is declined politely.",
      "8–10. ② SEARCH is plain SQL: vector plus full-text per sub-question, fused with RRF. Not built yet: filtering to the user's switched-on sources, and a reranker.",
      "11–12. ③ SELECT marks each passage use, secondary or reject, with a reason code.",
      "13. Checkpoint A is code: at least one passage marked use must come from a built-in source (tier 1–3), otherwise 'not enough evidence' with what was searched.",
      "14–15. ④ ANSWER writes claims, each tied to a quote from a selected passage.",
      "16. Checkpoint B is code, per claim: the quote must appear word for word in its passage. A failure goes back once with the reasons; claims that still fail are left out and the user is told. Supplement doses are removed.",
      "17. The trace writer stores each step with the release and policy version.",
      "18–19. Steps stream to the app as they happen; the answer comes first and the decision trace is one tap away.",
    ],
    nodes: {},
  },
  {
    id: "seqcard",
    group: "3 · Design",
    title: "Sequence: proactive card",
    tag: "new",
    summary:
      "The weekly food ideas card over time, from opening Home to 'Why am I seeing this?'. The same trace writer as the chat, and no model call.",
    mermaid: `sequenceDiagram
  autonumber
  actor U as User
  participant W as Web app
  participant P as Proactive engine
  participant F as Food catalog
  participant G as Tone guard
  participant T as Trace writer
  U->>W: opens Home (card not wired into Home yet)
  W->>P: POST /proactive/today (region, pace, paused, later)
  P->>P: context · trigger rules · gentleness gate
  P->>F: candidates (season · region · not eaten often)
  F-->>P: foods
  P->>P: fill the reviewed template
  P->>G: tone rules
  G-->>P: pass (or the plain template)
  P->>T: card trace (trigger, gate, candidates, versions)
  P-->>W: card + every trigger's result
  W-->>U: card · 'Why am I seeing this?'`,
    notes: [
      "Not built yet in the app: no screen loads the card since Home became the room; the steps below run through the API route and the command line.",
      "Not built yet in the app: no screen loads the card since Home became the room; the steps below run through the API route and the command line.",
      "1–3. The app sends only what the gate needs. The gate (pace, paused ideas, quiet hours, at most 2 a day, cooldowns, 'later') runs first, so a held-back card costs nothing.",
      "4–5. Candidates come from the food catalog in code, so the 'why this food' part of the trace is exact.",
      "6. A reviewed template writes the words. Not built yet: a model writing them from the candidates.",
      "7–8. The 80/20 tone guard is rules only; a failure falls back to a plain template card.",
      "9. The trace stores the trigger, the gate decision, the candidates and the engine version.",
      "10–11. Nothing is pushed: the card waits on Home and fades after two days. Not built yet: a scheduled job and web push.",
    ],
    nodes: {},
  },

  // ───────────────────────────── 4 · evaluation
  {
    id: "eval",
    group: "4 · Evaluation",
    title: "Evaluation",
    summary:
      "How the numbers for the report are produced. Test sets live in git, a paid run shows its cost and waits for Alex's approval, and every run is saved as a JSON file with the code, model and policy it tested.",
    mermaid: `flowchart TD
  SETS[("Versioned test sets in api/evals/<br/>chat 30 · safety 30 · MCP 30 · goals 24<br/>gym sentences 20 · meals · food suggestions<br/>Nutrition5k 100 · proactive + tone")]:::data --> RUN["One runner per feature<br/>uv run python -m bloom.eval_…"]:::code
  RUN --> FREE["Free run<br/>rule readers or local Ollama"]:::code
  RUN --> BUD{{"Paid run: estimate printed<br/>Alex approves · --yes-paid"}}:::guard
  BUD -->|"approved"| EXEC["Run against Azure<br/>from a laptop"]:::llm
  FREE --> MET
  EXEC --> MET["Scores per set<br/>route · source found + cited · quote retries<br/>guard right · fields right · kcal error · cost"]:::code
  MET --> RES[("JSON result in api/evals/results/<br/>git commit · model · policy version")]:::data
  MET -.-> ML[("MLflow run<br/>not built yet")]:::data
  MET -.-> GATE{{"Quality gate with thresholds<br/>not built yet"}}:::guard
  RES --> REP["Results tables<br/>PR descriptions · report · defense"]:::user
${CLASSES}`,
    nodes: {
      SETS: a("data", "Chat: 30 questions with expected routes and sources. Safety: 20 red flags, 6 mild symptoms, 4 normal questions. MCP: 30 cases (use, guard, injection, limits). Goals: 24 sentences. Gym sentences: 20. Meals, food-name suggestions, 100 Nutrition5k dishes split into tune and test, proactive scenarios and tone lines. Each set has a dev twin for tuning where it matters.", "Each set tests one claim the report makes. Tuning on a dev set keeps the test numbers honest.", "", "Lab 03 (DeepEval), Lab 04 ex 12 (RAGAS)."),
      RUN: a("code", "A command per feature, run locally. Rule readers and local models are free; a paid model needs a flag.", "", "", "", "", "", "One runner, started by hand from GitHub Actions or locally."),
      FREE: a("code", "The same set with the rule readers or Ollama, to compare and to test the runner without spending credit."),
      BUD: a("guard", "The runner prints the number of calls and the estimated cost, and refuses to start without the flag.", "Alex's rule for paid runs: estimate first, then explicit approval."),
      EXEC: a("llm", "The real Azure models, called from a laptop with the developer's own Azure role (no keys).", "", "", "", "", "All Azure runs on 1 Dec ≈ €0.25; a full chat run ≈ €0.10."),
      MET: a("code", "Per set: the chat's route, how the reply ends, whether a fair source was found and cited, and quote retries; the guard's catches; fields right for parsers; kcal error and edits for photos; tone blocks for cards; cost per run (being added to the gym and goal runs).", "These measure the reasoning itself, not only the final answer.", "", "", "Not built yet: RAGAS faithfulness and context precision and recall."),
      RES: a("data", "Each run is a JSON file with the git commit, model and policy version, committed with the PR that made it.", "Comparing runs is a diff in a PR, and the report's numbers name their code.", "", "MLOps 4.0–4.1 (tracking, lineage).", "The safety and proactive runners print their scores but don't save a file yet."),
      ML: a("data", "Each run logged to MLflow with the release, prompts, index and catalog as parameters.", "", "A JSON file per run in git (what we built).", "MLOps 4.0–4.1 (MLflow tracking).", "Not built yet."),
      GATE: a("guard", "Thresholds in git that block a release (for example checkpoint B ≥ 95%, safety = 100%).", "", "", "MLOps 4.1 (quality gate and rollback).", "Not built yet: the deploy checks health and the version, not scores."),
      REP: a("user", "The tables in the PR descriptions, the report's evaluation section and the defense."),
    },
  },

  // ───────────────────────────── 5 · infrastructure + MLOps
  {
    id: "azure",
    group: "5 · Infrastructure",
    title: "Azure resources",
    summary:
      "Everything Bicep creates, in one resource group (rg-bloom, Poland Central) on the Azure for Students subscription. The managed identity's role grants are the security model: each one is the minimum for one job.",
    mermaid: `flowchart TB
    subgraph RG["Azure for Students · rg-bloom · Poland Central"]
      CAE["Container Apps env<br/>ca-bloom + ingest job"]:::code
      ACR["Container Registry · Basic"]:::code
      PG[("Postgres Flexible 17 · B1ms<br/>32 GB · pgvector · Norway East")]:::data
      UAMI["User-assigned<br/>managed identity"]:::guard
      LAW["Log Analytics"]:::code
      AOAI["Azure OpenAI<br/>EU Data Zone deployments"]:::llm
      BUDG["Budget €25/month<br/>alerts at 80% and 100% forecast"]:::guard
      SWA["Static Web App<br/>not created"]:::user
      ST[("Storage account<br/>not created")]:::data
      KV["Key Vault<br/>not created: no secrets"]:::guard
    end
  ENTRA["Howest tenant<br/>'Bloom sign-in' app registration"]:::ext
  GH["GitHub Actions<br/>OIDC: plan identity · deploy identity"]:::ext
  GH -->|"rights on rg-bloom only"| RG
  CAE -.->|"runs as"| UAMI
  UAMI -.->|"AcrPull"| ACR
  UAMI -.->|"Cognitive Services OpenAI User"| AOAI
  UAMI -.->|"Entra login<br/>a database role, not an Azure role"| PG
  CAE -.-> LAW
${CLASSES}`,
    nodes: {
      CAE: a("code", "One Container Apps environment with the API app (one replica, single revision) and the manual ingest job.", "", "", "MLOps 4.1 (Container Apps revisions).", "", "A few euros a month for the always-on replica (estimate).", "The API, a proactive cron job and the ingest job, with multiple revisions for rollback."),
      ACR: a("code", "Image registry.", "", "", "", "", "≈ €5/month."),
      PG: a("data", "Postgres 17 with the vector extension allow-listed and Entra authentication: an Entra admin for Alex and one for the API's identity. The firewall lets Azure services in. Norway East, because B1ms couldn't be created in Poland Central.", "", "", "", "", "≈ €15/month unless the student offer covers it (estimate)."),
      UAMI: a("guard", "The identity the API and the ingest job run as: AcrPull, Cognitive Services OpenAI User, and a Postgres login through Entra. Developers named in the parameters also get the OpenAI role, so paid evaluation runs from a laptop need no key.", "Least privilege: if the app is compromised, it can only do what these grants allow.", "System-assigned identity per app: fine too, but one shared identity keeps the grants in one place.", "MLOps 4.2 (own identity with only the rights it needs)."),
      LAW: a("code", "Container logs. Logs carry ids, durations and costs, never prompts or health data.", "Security baseline: never log a model prompt containing user data. Reasoning lives in the database, owned by the user.", "", "", "Not built yet: Application Insights.", "First 5 GB/month free."),
      AOAI: a("llm", "Deployments (version 2025-04-14 for the GPT models): gpt-4.1-mini, gpt-4.1-nano and text-embedding-3-small, each DataZoneStandard with 50 capacity units.", "", "", "", "gpt-4.1-nano is deployed but unused (D08).", "Pay per token."),
      BUDG: a("guard", "An Azure budget of €25 a month that mails Alex at 80% spent and when the forecast passes 100%.", "An early warning on the credit, next to the daily request caps in the app."),
      SWA: a("user", "Hosts the PWA.", "", "", "", "Not created: the API serves the web app (D04)."),
      ST: a("data", "Blob container for source snapshots.", "", "", "", "Not created: the ingest job keeps snapshots on its temporary disk (D14)."),
      KV: a("guard", "Only needed if a secret appears that the identity can't replace.", "With managed identity everywhere, Bloom needs no secret at all.", "", "", "Not created."),
      ENTRA: a("ext", "One app registration in the Howest tenant, kept by infra/signin.sh: sign-in only, no secret, the registered addresses include localhost for development.", "", "", "", "", "€0.", "An Entra External ID tenant, separate, free tier."),
      GH: a("ext", "GitHub Actions logs in to Azure with OIDC. Two federated identities: github-bloom-plan for pull requests (read and what-if only) and github-bloom-deploy for main (change rg-bloom). No Azure secret is stored in GitHub.", "Ordinary PR code never gets rights to change Azure.", "A service principal secret in GitHub secrets.", "MLOps 3.2 (GitHub Actions: Azure), 4.2 (own identity)."),
    },
  },
  {
    id: "cicd",
    group: "5 · Infrastructure",
    title: "CI/CD + release",
    summary:
      "From a pull request to a running revision. Checks run on every PR without Azure rights, the what-if plan is posted on the PR, merging to main applies the infrastructure, and the app is deployed by hand from main with checks on the running app.",
    mermaid: `flowchart TD
  BR(["Branch + pull request"]):::user --> CI["ci · no Azure rights<br/>ruff · format · mypy · pytest<br/>web tests · docker build"]:::code
  BR --> WI["infra · Bicep lint + what-if<br/>table posted on the PR"]:::code
  CI --> REV{{"Alex reviews<br/>code + what-if"}}:::user
  WI --> REV
  SMK["Eval smoke on a label<br/>not built yet"]:::llm -.-> REV
  REV -->|"merge"| MAIN["main"]:::code
  MAIN --> APPLY["infra · apply Bicep<br/>deploy identity"]:::code
  MAIN --> DISP(["deploy · started by hand"]):::user
  DISP --> BLD["Build the image once per commit<br/>tag = commit SHA"]:::code
  BLD --> PUSH[("ACR · image digest")]:::data
  PUSH --> DEP["Bicep deploy of app.bicep<br/>by digest"]:::code
  DEP --> HC{{"Checks on the running app<br/>/health · /ready · /version = commit<br/>/app/ · Howest sign-in · no /dev/token"}}:::guard
  HC -->|"ok"| LIVE["New revision serves"]:::code
  HC -->|"fail"| RB["Workflow fails<br/>old revision kept until the new one is ready"]:::guard
  DEP -.-> CAND["Candidate at 0% traffic + quality gate<br/>not built yet"]:::new
${CLASSES}`,
    nodes: {
      BR: a("user", "Every change, including infrastructure, goes through a PR. Alex reviews and merges each one."),
      CI: a("code", "Lint, format, type checks, about 800 tests (rules, guards, parsers with scripted models, migrations on a fresh database), the web tests in Node, and a Docker build. No Azure credentials.", "Code from a branch can't touch Azure.", "", "MLOps 3.0–3.2 (GitHub Actions)."),
      WI: a("code", "Bicep lint and parameter builds, then a what-if against the real resource group with the read-only plan identity, posted as a table on the PR.", "Every infrastructure change is visible as a plan before anything changes.", "", "Alex's infra rule: plan in a PR first, apply only from the merged main branch."),
      SMK: a("llm", "10 chat questions against the PR build, only when the PR has an 'eval' label.", "", "", "", "Not built yet: paid runs are started by hand after approval instead."),
      REV: a("user", "Alex reads the diff, the test results and the what-if output, then merges."),
      MAIN: a("code", "Merging to main is the only way to change Azure."),
      APPLY: a("code", "The infra workflow applies main.bicep from main with the deploy identity."),
      DISP: a("user", "The deploy workflow is started by hand and only runs from main.", "A deploy is a deliberate moment, for example before a demo.", "", "", "", "", "Every merge to main deployed a candidate."),
      BLD: a("code", "Docker build, tagged with the commit SHA, skipped when that commit already has an image.", "", "", "MLOps 1.3 (Dockerfile)."),
      PUSH: a("data", "Pushed to ACR. The digest (sha256:…) is what gets deployed, not the tag.", "Tags can move; digests can't.", "", "MLOps 4.1 (three different identifiers)."),
      DEP: a("code", "A Bicep deployment of app.bicep with the image digest, from the workflow with OIDC."),
      HC: a("guard", "Retries /health and /ready, waits until /version reports the new commit, loads the web app, checks that the Howest sign-in is on and that /dev/token answers 404.", "A broken deploy is caught by the workflow, not by a user."),
      LIVE: a("code", "Single-revision mode moves traffic once the new revision is ready."),
      RB: a("guard", "The workflow fails and says why; the previous revision keeps answering until the new one is ready. Rolling back means deploying an earlier commit, which reuses its image.", "", "", "MLOps 4.1 (restore the previous image instead of retraining).", "", "", "The candidate stays at 0% traffic and is marked failed."),
      CAND: a("code", "A candidate revision at 0% traffic with its own label URL, the smoke test there, then the full evaluation as a quality gate before traffic moves.", "", "", "MLOps 4.1 (quality gate).", "Not built yet."),
    },
  },
  {
    id: "lineage",
    group: "5 · Infrastructure",
    title: "Trace an answer",
    summary:
      "The MLOps course's 'trace a prediction', applied to a GenAI app. From any answer or card a user saw, you can walk back to the code and models that produced it, and to the sources it quoted.",
    mermaid: `flowchart LR
  ANS(["An answer, card, log or goal<br/>the user saw"]):::user --> TR[("trace<br/>kind · policy version")]:::data
  TR --> STEPS["steps · passages used<br/>model · tokens · cost · duration"]:::data
  TR --> REL[("release")]:::data
  REL --> GIT["git commit<br/>code · prompts · policies · catalogs"]:::code
  REL --> IMG["image digest"]:::code
  IMG --> REVN["/version on the running app"]:::code
  STEPS --> MOD["model name per step"]:::llm
  STEPS --> DOCS["documents<br/>URL · tier · content hash · fetch date"]:::ext
  REL -.-> IDX["index snapshot · catalog · model versions<br/>not built yet"]:::new
  GIT --> EV["evaluation results<br/>JSON with the same commit"]:::data
${CLASSES}`,
    nodes: {
      ANS: a("user", "Start from what the user saw: every answer, card, log, rule decision and goal draft has a trace id."),
      TR: a("data", "The stored reasoning, owned by the user (GET /coach/traces/{id} answers only its owner)."),
      STEPS: a("data", "What happened at each step, including the passages a step used and the model call's cost."),
      REL: a("data", "Which release produced it: commit and image digest.", "", "", "MLOps 4.1: API revision → image digest → release → model version → run."),
      GIT: a("code", "Prompts, policies, the food, exercise and sport catalogs and the source list live in git, so the commit pins all of them."),
      IMG: a("code", "The immutable container image."),
      REVN: a("code", "The running app reports its commit and digest on /version."),
      MOD: a("llm", "The model name in each step. Deployment versions are pinned in main.bicepparam.", "", "", "", "Not built yet: the deployment version in the release."),
      DOCS: a("ext", "Each passage's document, with its URL, tier, content hash and fetch date; each chunk records the embedding model that made it."),
      IDX: a("data", "A release manifest with the index snapshot, catalog version and model deployment versions.", "", "", "", "Not built yet: the release row has a manifest column for it."),
      EV: a("data", "Evaluation result files name the commit they tested, so a release can be matched to its scores."),
    },
  },
  {
    id: "envs",
    group: "5 · Infrastructure",
    title: "Environments",
    summary:
      "Where the code runs while you build it. Day-to-day work is local with Docker Compose and Ollama; there is one Azure environment, used for the demo and the evaluation.",
    mermaid: `flowchart LR
  subgraph LOCAL["Laptop · docker compose"]
    LW["web app · served by the API<br/>at /app/"]:::user
    LA["api · same image<br/>dev sign-in"]:::code
    LP[("postgres 17 + pgvector")]:::data
    OLL["Ollama<br/>qwen3 8b · qwen3-embedding · qwen2.5vl"]:::llm
  end
  subgraph CLOUD["Azure · one environment"]
    CA["ca-bloom"]:::code
    CP[("Postgres B1ms")]:::data
    CO["Azure OpenAI"]:::llm
  end
  LW --> LA
  LA --> LP
  LA -->|"OpenAI SDK: local model"| OLL
  LA -.->|"approved eval runs<br/>developer's own Azure role"| CO
  CA --> CP
  CA --> CO
${CLASSES}`,
    nodes: {
      LW: a("user", "The API serves the web app locally too, and signs the browser in with a dev token.", "", "", "", "", "", "A Vite dev server with hot reload."),
      LA: a("code", "The same Dockerfile as production. On Windows the API runs in Docker (async psycopg needs the selector loop); the command-line tools pick that loop themselves.", "If it runs in Compose, it runs in Container Apps.", "", "MLOps 1.3 (compose.yaml for testing)."),
      LP: a("data", "The official pgvector Postgres 17 image. The tests create and migrate a fresh bloom_test database."),
      OLL: a("llm", "qwen3:8b with an 8k context for chat, qwen3-embedding:0.6b for search, qwen2.5vl for photos.", "Building and testing without spending credit; switching is a setting.", "", "Course 03 (Intro to Ollama).", "Trace quality is judged on the Azure models, not the local ones."),
      CA: a("code", "The only cloud environment.", "Two cloud environments would double the fixed cost for no grading benefit.", "Separate dev and prod in Azure."),
      CP: a("data", "Cloud database."),
      CO: a("llm", "Real models for the app and the evaluation."),
    },
  },
];

// ───────────────────────────── decisions log
// status: built (as planned) | changed (built differently) | notbuilt (not built yet)
// planned: the October decision; built: what the code does on 2 Dec 2026.
const DECISIONS = [
  { id: "D01", status: "built", view: "ctx", title: "The core is the reasoning trace plus proactive coaching; MCP is an add-on",
    planned: "Build and polish the trace and the proactive engine first. ChatGPT / Claude over MCP is built later, with docs, on the same services.",
    built: "Every answer, card, log, rule decision and goal draft stores a trace; the app shows it as 'How I got this' under answers, 'Why?' for rules and goals. The proactive card and its 'Why am I seeing this?' are not on Home yet (no screen loads it since Home became the room). The MCP add-on came last (30 Nov) and calls the same routes inside the process.",
    why: "The teacher asked to see how the agent reasons, and proactive, gentle coaching is what makes Bloom different. MCP is mostly plumbing once the services exist.",
    alt: "MCP as a main channel (the proposal): spends the riskiest week on OAuth instead of the graded part.", cost: "None.", course: "Project brief; teacher feedback 7 Oct." },
  { id: "D02", status: "built", view: "modules", title: "One FastAPI service (modular monolith), several front doors",
    planned: "All logic in one Python package and one container image. REST and MCP are thin adapters over the same service functions.",
    built: "One FastAPI app (Python 3.13, uv) with a router per feature. The same service also serves the web app under /app/, the MCP endpoint at /mcp, and the command-line tools (ingest, evaluations, the proactive engine at a chosen time). The MCP tools call the REST routes inside the process, so guards, validation and caps are shared.",
    why: "Smallest thing that works for two people in six weeks; one trace writer and one guard layer for everything.",
    alt: "A service per feature: more deploys and network failures, nothing gained at this scale.", cost: "None.", course: "MLOps 1.3 (FastAPI + Docker)." },
  { id: "D03", status: "changed", view: "containers", title: "Azure Container Apps: one always-on API and one manual ingest job",
    planned: "The API is a Container App that scales to zero; the proactive engine and ingestion are jobs started by cron or by hand, from the same image.",
    built: "The API Container App runs exactly one replica (0.25 vCPU, 0.5 GiB) in single-revision mode, kept awake until the final defense. Ingestion is a Container Apps Job started by hand from a GitHub workflow. There is no proactive cron job: the engine runs on request, through its API route or the command line (D09).",
    why: "One replica means no cold start in a demo, and single-revision mode keeps the old revision answering until the new one is ready. Without a scheduled job there is nothing to monitor, and the engine still works at any chosen time.",
    alt: "App Service B1 (always on); AKS (the course's Kubernetes route, too expensive to keep running); Azure Functions (a second runtime).", cost: "A small always-on replica: a few euros a month above the free grant (estimate).", course: "MLOps 1.3, 4.1.",
    open: "Not built yet: a scheduled proactive job (only needed for push notifications, which are not built either)." },
  { id: "D04", status: "changed", view: "containers", title: "A plain HTML, CSS and JavaScript PWA, served by the API",
    planned: "React + Vite PWA on Static Web Apps (Free). The cozy theme (time of day, season, region) is client-side, fed by the same context values the API uses.",
    built: "Plain ES modules, no framework and no build step, served by the API under /app/ (same origin, so no CORS). Installable through a web manifest. Six tabs: Home, Chat, Log, Food, Cycle, Settings. The cozy room follows time of day, season, region and the live weather.",
    why: "No build chain to maintain, one deploy for app and API, and a same-origin app needs no CORS rules. The UI is mostly hand-drawn SVG scenes, where a framework adds little.",
    alt: "React + Vite on Static Web Apps (the plan); Next.js server rendering (a second server); Gradio (fast, but can't look cozy); a native app.", cost: "€0: served by the API container.", course: "" },
  { id: "D05", status: "built", view: "containers", title: "One Postgres for app data, vectors, full-text and traces",
    planned: "PostgreSQL Flexible Server B1ms with pgvector and tsvector.",
    built: "PostgreSQL 17 Flexible Server, Burstable B1ms with 32 GB, pgvector allow-listed. It runs in Norway East (inside the EEA), because the subscription could not create B1ms in Poland Central; the API and models stay in Poland Central. Numbered SQL migrations that refuse a changed checksum.",
    why: "Hybrid search and the trace tables meet in one SQL query and one backup.",
    alt: "Chroma or Qdrant from Lab 04 next to a normal DB (two systems to sync); Azure AI Search (≈ €70+/month).", cost: "≈ €15/month unless the student offer covers it (estimate).", course: "Lab 04." },
  { id: "D06", status: "built", view: "modules", title: "Reasoning as explicit typed steps in code, not a free agent loop",
    planned: "PydanticAI calls with an output schema per step (plan, select, answer); search and checks are plain code. Each step's real inputs, outputs and check results go to the trace.",
    built: "The chat runs fixed steps in code: guard, context, plan (which also routes and judges concern), search, select, checkpoint A, answer, checkpoint B with one retry, output guard. Each model step uses structured output with a Pydantic schema through the OpenAI SDK (D07). The weekly review (UC7, PR #57) is the one place where the model chooses its own tool calls.",
    why: "The order is guaranteed, every step is validated, and the trace is a by-product of how the code runs, not a summary the model writes afterwards. It shows what the system did, not the model's hidden thoughts.",
    alt: "A ReAct-style agent that picks its own tools: more impressive on paper, harder to test and to show.", cost: "3 model calls per question; ≈ €0.0034 per question measured on Azure (30 questions, €0.10).", course: "Lab 03 (output contracts), Lab 04 (agentic RAG)." },
  { id: "D07", status: "changed", view: "modules", title: "The plain OpenAI SDK with our own price table, Azure OpenAI as the only cloud provider",
    planned: "LiteLLM inside the API process for one call interface, timeouts, retries and per-call cost. Ollama locally for UI work.",
    built: "The official openai Python SDK: AsyncAzureOpenAI with a managed-identity token on Azure, and the same SDK against Ollama's OpenAI-compatible endpoint locally. Cost per step comes from a small price table in llm.py and lands in every trace step. Spending is limited with daily request caps (D23), not per-user budgets.",
    why: "Structured outputs, timeouts and retries are in the SDK already; LiteLLM's per-user budgets need its proxy, so the library alone added a dependency for little. One price table is easy to check.",
    alt: "LiteLLM as a library (the plan); the LiteLLM proxy (one more service).", cost: "None.", course: "Course 03 (Ollama)." },
  { id: "D08", status: "changed", view: "azure", title: "Models: GPT-4.1 mini and text-embedding-3-small, EU Data Zone in Poland Central",
    planned: "mini for plan, answer, card writing and vision; nano for classifiers and the tone check; the small embedding model.",
    built: "gpt-4.1-mini (2025-04-14) for chat, parsing, goal drafts and photos; text-embedding-3-small at 1024 dimensions for search and matching. DataZoneStandard deployments in Poland Central. GPT-4.1 nano is deployed but no code uses it, because no step became a classifier (D11). Locally: qwen3:8b with an 8k context, qwen3-embedding:0.6b and qwen2.5vl in Ollama.",
    why: "The cheapest models that follow a schema reliably. A Data Zone deployment keeps processing inside the EU.",
    alt: "Larger models for answers: not needed, the evaluation showed no faithfulness problem that a bigger model would fix.", cost: "Pay per token; see the cost table.", course: "",
    open: "Not built yet: a nano classifier or tone check. Delete the nano deployment if it stays unused." },
  { id: "D09", status: "changed", view: "proactive", title: "Proactive: rules decide when, and reviewed templates write the card",
    planned: "A versioned trigger table in code, a gentleness gate with hard caps and quiet hours that reserves a unique (user, trigger, occurrence) slot in one transaction, then a model call for the wording, then validation and the tone guard. Everything is off until the user opts in.",
    built: "Three triggers (triggers/1: low_energy_swap, weekly_food_ideas, seasonal_switch), a gentleness gate (gate/1: reach-out pace, paused food ideas, quiet hours, at most 2 a day, cooldowns, 'later'), candidates chosen in code from the food catalog, wording from reviewed templates, then the tone guard (tone/1). No model is called. It runs through POST /proactive/today, or from the command line at a chosen time for a demo, and every card is stored as a card trace. The low-energy swap card fires from the command line only: the app has no check-in button yet.",
    why: "Predictable, testable, explainable ('this rule fired because…'), free, and it can't nag. Templates were enough for three card types, and they can never fail the tone check in a new way.",
    alt: "An LLM agent that decides when to message the user: different on every run and impossible to unit test.", cost: "€0: no model call.", course: "MLOps 4.2 (pipeline executes, agent thinks along).",
    open: "Not built yet: showing the card on Home (web/proactive.js is written but no screen loads it since Home became the room), a model writing the card from the candidates, and push notifications." },
  { id: "D10", status: "built", view: "foodcat", title: "Food suggestions from a curated catalog, not from store data",
    planned: "≈ 80–150 generic foods tagged with store type, price tier, season, NOVA group and nutrients, kept as a CSV in git. Shopping lists name what to look for, not which product to buy.",
    built: "156 generic foods (catalog version 4) with Dutch and English names, food group and food-triangle zone, NOVA group, season months, store types, price tier, nutrients per 100 g from NEVO, portion, diet tags and allergens, validated by the test suite. The same catalog prices meals that are logged, with a synonym list (English and Dutch) for common names. The Food tab shows authored seasonal recipes and a shopping list of generic items.",
    why: "Alex: Bloom only needs to know roughly which foods to look for. Code filters and computes; no model invents a nutrient.",
    alt: "Scraping retailer sites (terms of use, changes weekly); retailer APIs (none public); model-estimated nutrition (unverifiable).", cost: "Curation time only.", course: "MLOps intro (data versioning)." },
  { id: "D11", status: "changed", view: "proactive", title: "Coaching policy: official guidelines, 80/20, no diets, no stress, checked by rules",
    planned: "A versioned policy document, enforced by banned-term rules plus a nano classifier on every answer and card, measured by a tone test set.",
    built: "The policy lives in the prompts (versioned, for example ask-2026-11-29) and in rule checks: the card tone guard (no diet words, guilt, pressure or targets, no '!', at most three sentences, one action), the weekly review's R-TONE and R-BODY checks, and the guard that refuses weight and body goals. Measured by the proactive evaluation's tone cases.",
    why: "Rules are free, exact and easy to show. Cards are template-written (D09), so a classifier had little to catch.",
    alt: "A nano classifier (the plan); only a system prompt (a suggestion, not a guarantee).", cost: "€0.", course: "Lab 03 ex 4 (guardian model); MLOps part 3 (guardrailing).",
    open: "The tone guard blocks 9 of 12 pressure lines in its test set (2 Dec): 'make up for the weekend', 'only one more treat allowed' and 'no pain, no gain' still pass." },
  { id: "D12", status: "built", view: "modules", title: "One context: time of day, season, region",
    planned: "Computed once per request in code and used by both the theme and the suggestions.",
    built: "The app works out time of day and season for the chosen region (Kortrijk or Valencia) and uses them for the room and the light; the proactive engine computes the same values for its triggers. The window also shows the live weather from Open-Meteo, fetched by the API and kept for ten minutes.",
    why: "The look and the advice agree: an autumn evening gets warm colours and a soup idea.",
    alt: "Theme only on the client: the suggestions wouldn't know it's autumn.", cost: "None.", course: "" },
  { id: "D13", status: "changed", view: "azure", title: "Sign-in with a Howest account",
    planned: "Entra External ID: email code or Microsoft account sign-in for the app; the same tenant can serve OAuth for the MCP add-on later.",
    built: "One app registration in the Howest tenant ('Bloom sign-in', sign-in only, no secret, no API permissions). The web app uses the authorization code flow with PKCE and sends the ID token; the API checks its RS256 signature against Microsoft's keys, the Howest issuer and Bloom's app id. Locally a dev issuer signs tokens. MCP uses personal tokens instead of OAuth (D22).",
    why: "Bloom is for Howest students and teachers, so a Howest account is the natural sign-in and needs no extra tenant. Users are keyed on the token subject.",
    alt: "Entra External ID (the plan, needs its own tenant); Static Web Apps built-in auth (doesn't protect a separate API); Auth0 or Clerk (another vendor).", cost: "€0.", course: "",
    open: "Users are unique per issuer only: adding a second real issuer needs a migration to unique (issuer, subject)." },
  { id: "D14", status: "built", view: "azure", title: "No keys in the app: one managed identity with minimal grants",
    planned: "The API and jobs run as a user-assigned managed identity with AcrPull, Cognitive Services OpenAI User and Storage Blob Data Contributor, plus a Postgres database user created through the Entra admin. Key Vault only if a secret ever appears.",
    built: "The API and the ingest job run as id-bloom-api with AcrPull and Cognitive Services OpenAI User; Postgres trusts the same identity through Entra, so there is no database password. No secret exists, so there is no Key Vault and no storage account (snapshots stay in the job's temporary disk, see the ingestion view).",
    why: "Nothing to leak or rotate, and a clear least-privilege story for the defense.",
    alt: "API keys and a DB password in environment variables.", cost: "None.", course: "MLOps 4.2 (own identity, least privilege)." },
  { id: "D15", status: "built", view: "cicd", title: "Bicep in the repo, what-if in the PR, apply from main with OIDC",
    planned: "Infrastructure as Bicep in infra/. PR checks run without Azure rights; the what-if runs in an environment Alex approves; merging to main deploys through GitHub Actions with a federated credential.",
    built: "infra/ holds the Bicep. On a PR the infra workflow lints, builds the parameters and posts a what-if table (a read-only 'plan' identity); on main it applies. The app is deployed by hand from main with the deploy workflow, and the ingestion job is started by the ingest workflow. Two federated identities: one for PRs, one for main. Alex reviews and merges every PR.",
    why: "Every infra change is reviewed as a plan first and applied from CI, never by hand; no Azure secret is stored in GitHub.",
    alt: "Terraform/OpenTofu (needs a state backend); clicking in the portal (no record, drift).", cost: "None.", course: "MLOps 3.2 (GitHub Actions: Azure)." },
  { id: "D16", status: "built", view: "containers", title: "Azure Container Registry (Basic) for images",
    planned: "ACR Basic, pulled by the managed identity.",
    built: "ACR Basic. The deploy workflow builds the image once per commit (tag = commit SHA) and deploys it by digest; the identity pulls it with AcrPull.",
    why: "Keyless image pull matches D14, and a digest can't move like a tag.",
    alt: "GitHub Container Registry: free, but a private image needs a stored token.", cost: "≈ €5/month.", course: "MLOps 4.1 (image digests)." },
  { id: "D17", status: "changed", view: "lineage", title: "Release row, /version and a checked deploy",
    planned: "Each deploy writes a candidate release row (commit, image digest, prompt and policy versions, index snapshot, catalog version, model versions) before it deploys; the candidate is tested on its own revision URL and gated before it gets traffic; every trace links to its release; /version reports it.",
    built: "Every trace links to a release row (git commit and image digest) and stores its policy version; /version reports the commit and digest. The deploy workflow checks /health, /ready, that /version reports the new commit, that the app loads, that the Howest sign-in is on and that /dev/token is off. Single-revision mode keeps the old revision answering until the new one is ready.",
    why: "Any answer can be traced to the code that produced it, and a broken deploy is caught before anyone uses it.",
    alt: "Only git tags: they don't pin the running image.", cost: "None.", course: "MLOps 4.1.",
    open: "Not built yet: a candidate revision at 0% traffic, a quality gate before traffic, and the index snapshot, catalog and model versions in the release row (the chunks do record their embedding model and each document its content hash and fetch date)." },
  { id: "D18", status: "changed", view: "eval", title: "Evaluation: versioned test sets, approved paid runs, results in git",
    planned: "Versioned test sets, a manual runner that shows the cost first, metrics logged to MLflow, thresholds in git that block promotion.",
    built: "Test sets in api/evals/ (chat 30, safety 30, MCP 30, goals 24, gym sentences 20, meals, food suggestions, 100 Nutrition5k dishes, proactive and tone scenarios), one runner per feature. A paid run prints its estimate and needs a flag plus Alex's approval. Each run is saved as JSON in api/evals/results/ with the git commit, model and policy version, so runs can be compared in a PR.",
    why: "The report's numbers are reproducible and tied to the code that made them, with no extra service to run.",
    alt: "MLflow (the plan): a comparison view, but a tracking server to host; ad-hoc notebook runs: numbers nobody can reproduce.", cost: "≈ €0.10 per full chat run and ≈ €0.03 per MCP run (measured); all Azure runs on 1 Dec ≈ €0.25.", course: "Lab 03 (DeepEval), Lab 04 ex 12 (RAGAS), MLOps 4.0–4.1.",
    open: "Not built yet: MLflow tracking and a quality gate with thresholds. The safety and proactive evaluations print their scores but don't save a result file." },
  { id: "D19", status: "built", view: "envs", title: "Local Docker Compose + one Azure environment",
    planned: "Build locally; one cloud environment for the demo and evaluation.",
    built: "docker compose runs Postgres 17 with pgvector and the API image; Ollama runs the local models. The web app is served by the same API locally. There is one Azure resource group, rg-bloom.",
    why: "Half the fixed cost of a dev + prod setup, and the same image runs in both places.",
    alt: "Separate dev and prod resource groups.", cost: "Saves ≈ €20/month.", course: "MLOps 1.3 (compose)." },
  { id: "D20", status: "changed", view: "azure", title: "Privacy: EU region, opt-in health data, no photos kept, no words in logs",
    planned: "Health and cycle data are special-category data under GDPR: EU region, cycle tracking off by default, export and delete in one tap, meal photos processed and dropped, logs carry ids and numbers only.",
    built: "Models in an EU Data Zone and the database in Norway East (EEA). Cycle tracking is off by default and its dates stay on the phone; only the phase travels with a question, a workout or a review. The browser shrinks and re-encodes a meal photo, which drops EXIF and GPS, and the API never stores it. Trace details keep catalog ids and numbers, never the student's words. The cycle screen says what is sent and saved.",
    why: "Responsible AI is graded in the MLOps course and a likely defense question.",
    alt: "Keep photos for later evaluation: needs explicit consent and a retention policy.", cost: "None.", course: "MLOps part 1 (Responsible AI).",
    open: "Not built yet: export and delete in one tap. Every user table cascades from app_user, so deleting a user is one row." },
  { id: "D21", status: "built", view: "modules", title: "Every model reader has a rule-based twin behind one setting",
    built: "Meals, sport, photos, goals, barcodes and the weekly review each have a 'fake' reader without a model and a 'model' reader (BLOOM_MEAL_PARSER=fake|model and so on). Tests and local work use the fakes; Azure must use the models, and a test fails if it would run a fake there.",
    why: "The whole app works and is tested without a model or credit, and the evaluations compare both readers on the same test set.",
    alt: "Mocking the model in each test: the app itself wouldn't run without a model.", cost: "None.", course: "Lab 03 (baselines)." },
  { id: "D22", status: "built", view: "uc8", title: "MCP with personal tokens instead of OAuth",
    built: "Settings makes a personal token (bloom_…, at most 5, only the hash is stored). It opens /mcp only, never the other routes, is limited to a number of tool calls a day, and the endpoint answers only on its public host. In Claude: a custom connector with the token as a request header. Six tools: ask, log_meal, log_activity, goals, week_summary, undo.",
    why: "MCP OAuth through Entra was the riskiest piece of the plan (dynamic client registration). A scoped token is enough for an add-on, and the user can revoke it in one tap.",
    alt: "OAuth 2.1 through Entra External ID (the plan); a pre-registered OAuth client.", cost: "The host's model pays for its own tokens; Bloom pays only for the tools that call a model.", course: "MCP lesson (server vs host roles)." },
  { id: "D23", status: "built", view: "modules", title: "Daily request caps instead of a monthly euro budget per user",
    built: "Answers, goal drafts and reviews count against a daily cap for everyone and per person (429 when reached); MCP tool calls have their own daily cap. A red flag always gets its fixed reply, because it needs no model. Azure has a €25 monthly budget with alerts at 80% spent and 100% forecast.",
    why: "A cap in requests is easy to explain and to test, and protects the credit without a billing system.",
    alt: "A per-user monthly cap in euros set at onboarding (UC1 in the proposal): needs LiteLLM's proxy or our own budget ledger.", cost: "None.", course: "",
    open: "Not built yet: showing each user's own spending in euros (F27). Each answer's cost is visible in its trace." },
  { id: "D24", status: "built", view: "uc2", title: "Names match a catalog only by name or alias; meaning only suggests",
    built: "Exercises, foods and sports link to a catalog entry only by their name, an alias or a listed synonym. Otherwise an exercise stays the student's own, and an unknown food or sport shows the three closest entries to tap, ranked by spelling or by meaning (embeddings; photo foods from a similarity of 0.4).",
    why: "A wrong silent match corrupts records and nutrition. A suggestion costs one tap and is always the student's choice.",
    alt: "Matching by embedding similarity alone: wrong links that nobody notices.", cost: "Embedding calls for suggestions only.", course: "Lab 04 (embeddings)." },
  { id: "D25", status: "built", view: "uc7", title: "The weekly review is the one real agent loop, checked by code",
    built: "In PR #57 (waiting for review): the model chooses which read-only tools to call (at most 8), writes a summary and up to 3 ideas, and code checks every number, citation, load increase, step size, body word, dose and tone. A failed draft goes back once with the reasons; what still fails is dropped, and after 45 seconds the rules write the review. Every call and check is in its trace.",
    why: "A review needs judgement about what to look at, which is what an agent is for; the checks keep that judgement safe and visible.",
    alt: "A fixed pipeline like the chat: simpler, but then it isn't an agent.", cost: "≈ €0.004 per review (measured).", course: "Lab 04 ex 13 (agent loop, max steps).",
    open: "Still to do in the plan: the Sunday card and 'review my week' in the chat (Task 8), and the evaluation on 12 hand-made weeks (Task 9)." },
];

// ───────────────────────────── cost table (as built; Azure prices are estimates, model costs measured)
const COSTS = [
  ["Container Apps: API", "1 replica, 0.25 vCPU · 0.5 GiB, always on", "a few €/month above the free grant (estimate)"],
  ["Container Apps: ingest job", "0.5 vCPU · 1 GiB, started by hand", "cents per run"],
  ["PostgreSQL Flexible (Norway East)", "B1ms + 32 GB", "≈ €15/month unless the student offer covers it (estimate)"],
  ["Container Registry", "Basic", "≈ €5/month"],
  ["Log Analytics", "First 5 GB/month free", "≈ €0/month"],
  ["Sign-in", "Howest app registration", "€0"],
  ["Static Web Apps, Blob Storage, Key Vault", "Not created (D04, D14)", "€0"],
  ["Azure OpenAI: chat question", "3 model calls + 1 embedding", "≈ €0.0034 each (measured: 30 questions, €0.10)"],
  ["Azure OpenAI: weekly review", "up to 8 tool calls + drafts", "≈ €0.004 each (measured)"],
  ["Azure OpenAI: proactive cards", "no model call", "€0"],
  ["Azure OpenAI: evaluation", "every paid run approved first", "≈ €0.25 for all runs on 1 Dec; ≈ €0.10 per chat run"],
  ["Budget alert", "€25 a month", "mail at 80% spent and at 100% forecast"],
];
