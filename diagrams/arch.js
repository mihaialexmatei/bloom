// Bloom architecture & infrastructure views. Same shape as FLOWS (flows.js), shown in the same viewer.
// Groups follow the report structure from the project brief: problem, data pipeline, design, evaluation,
// then the MLOps course steps for infrastructure. Node detail adds an optional `cost` field.

const a = (who, does, why = "", alt = "", course = "", open = "", cost = "") => ({ ...n(who, does, why, alt, course, open), cost });

const ARCH_VIEWS = [
  // ───────────────────────────── 1 · problem & context
  {
    id: "ctx",
    group: "1 · Context",
    title: "System context",
    summary:
      "Bloom at whiteboard altitude: one web app, one backend, one database, one model provider. Two kinds of outside data flow in (official guidelines and food reference data), and ChatGPT / Claude can reach the same tools as an add-on.",
    mermaid: `flowchart LR
  U(["Student<br/>phone or laptop"]):::user --> WEB["Bloom web app<br/>cozy PWA"]:::code
  WEB -->|"HTTPS · JSON<br/>signed-in token"| API["Bloom backend<br/>one FastAPI service"]:::code
  API -.->|"proactive cards<br/>shown on Today"| WEB
  WEB --> ID["Entra External ID<br/>sign-in"]:::ext
  API -->|"prompts · embeddings · photos"| AOAI["Azure OpenAI<br/>GPT-4.1 mini · nano · embeddings"]:::llm
  API --> DB[("Bloom database<br/>logs · guidelines · food catalog · traces")]:::data
  GUIDE["Official guidelines<br/>WHO · EFSA · BE SHC · NIH ODS · ACSM · NHS"]:::ext -->|"ingestion job<br/>dated snapshots"| DB
  FOOD["Food reference data<br/>food triangle · NOVA · seasons · composition"]:::ext -->|"curated CSV in git"| DB
  HOST["ChatGPT / Claude"]:::addon -.->|"MCP add-on<br/>same tools"| API
${CLASSES}`,
    nodes: {
      U: a("user", "A student who wants to train, eat and live a bit healthier without being stressed about it."),
      WEB: a("code", "A progressive web app: installable on a phone, works in any browser. Cozy look that follows time of day, season and region.", "One codebase for phone and laptop, no app-store review, and web push works on installed PWAs.", "A native app (React Native, Flutter): app-store review and two builds for no grading benefit.", "", "", "Free on Static Web Apps."),
      API: a("code", "One Python service holds all logic: coach, logging, rules, proactive engine, food planner, guards, trace writer, MCP adapter.", "A modular monolith is the smallest thing that works for two people in six weeks. Every feature shares one trace writer and one guard layer, so the trace is consistent everywhere.", "Microservices per feature: more deployments, network calls and failure modes, and nothing to gain at this scale.", "MLOps 1.3: FastAPI + Docker as the inference service."),
      ID: a("ext", "Sign-in with email code or a Microsoft account.", "Free up to 50,000 monthly users, and the same tenant can later issue tokens for the MCP add-on.", "Static Web Apps built-in auth: simpler, but it can't act as the OAuth server for MCP.", "", "Check that an external tenant can be created from the student subscription."),
      AOAI: a("llm", "The only model provider. Chat, vision and embeddings.", "Covered by the student credit and reached keylessly through managed identity. An EU resource alone doesn't keep processing in the EU: a Global deployment may process elsewhere, so pick an EU Data Zone or regional deployment.", "OpenAI direct or OpenRouter: needs a card and raw API keys.", "", "Which models, versions and deployment types are available in the allowed EU regions? Spike in week 1."),
      DB: a("data", "One Postgres database for everything, including vectors and full-text search.", "Hybrid search, source filters and the user's own data meet in one SQL query.", "A separate vector store (Chroma or Qdrant from Lab 04) next to a normal DB: two systems to keep in sync.", "Lab 04 (vector databases)."),
      GUIDE: a("ext", "Official sources that answers may cite. Fetched by a job and stored as dated snapshots.", "Snapshots keep answers reproducible when a website changes.", "", "MLOps intro: 'data snapshots' as part of reproducible AI."),
      FOOD: a("ext", "Reference data for food suggestions: which foods exist, how processed they are, when they are in season, what they contain.", "Food ideas need facts the model shouldn't invent. Code computes nutrition from a table; the model only writes the words.", "Let the model estimate nutrition: plausible-looking numbers that nobody can check."),
      HOST: a("addon", "The user's own ChatGPT or Claude calls Bloom's tools over MCP.", "Kept as an add-on with docs, so the core app never depends on it.", "", "Exam questions on MCP roles: Bloom is the MCP server, the host runs the client."),
    },
  },

  // ───────────────────────────── 2 · data pipeline
  {
    id: "ingest",
    group: "2 · Data pipeline",
    title: "Guideline ingestion",
    summary:
      "The job that builds the knowledge base. Section and page anchors are kept so every citation can deep-link. Tiers and population tags are added here, because the source selection policy depends on them.",
    mermaid: `flowchart TD
  S(["Source list in git<br/>WHO · EFSA · BE SHC · NIH ODS · ACSM · ISSN · NHS"]):::code --> T{{"HTML or PDF?"}}:::code
  T -->|"HTML"| H["Playwright fetch → trafilatura<br/>keep headings + anchors"]:::code
  T -->|"PDF"| P["PDF parse<br/>keep page numbers + headings"]:::new
  H --> SN[("Raw snapshot + date + hash<br/>Blob Storage")]:::data
  P --> SN
  SN --> CH["Chunk by section<br/>≈ 300–500 tokens, 10–20% overlap"]:::code
  CH --> MD["Metadata: source, tier, version,<br/>population tags, URL#anchor / page"]:::new
  MD --> CTX["Optional: contextual prefix<br/>'This chunk is from …'"]:::llm
  CTX --> EM["Embed<br/>text-embedding-3-small"]:::llm
  EM --> PG[("Postgres: pgvector + tsvector<br/>stamped with index_snapshot_id")]:::data
${CLASSES}`,
    nodes: {
      S: a("code", "About 20 key documents to start with, listed in a YAML file in the repo with tier and population per source.", "The source list is code: reviewed in a PR, versioned, reproducible."),
      T: a("code", "Many official guidelines (WHO 2020, EFSA DRVs) are PDFs, not web pages.", "The proposal only mentions Playwright and trafilatura, which are HTML tools."),
      H: a("code", "Web pages."),
      P: a("code", "PDF text extraction that keeps page numbers, so a citation can say 'p. 12'.", "Without page numbers a PDF citation isn't checkable."),
      SN: a("data", "A dated snapshot with a content hash. Re-running on the same snapshot gives the same chunks.", "Answers stay reproducible even if the site changes.", "", "MLOps intro (data snapshots); MLOps 4.1 (record data version and checksum).", "", "Cents per month."),
      CH: a("code", "Split by section.", "The slides recommend starting at 256–512 tokens with 10–20% overlap.", "", "Lab 04 ex 05 (chunk-size experiment).", "Test 2–3 chunk sizes with the RAG test set."),
      MD: a("code", "The fields the selection policy needs: tier, population, version.", "Without these at ingestion, step ③ SELECT has nothing to reason with."),
      CTX: a("llm", "An LLM writes a one-line context prefix per chunk before embedding.", "Helps retrieval for chunks that don't name their topic.", "", "Lab 04 ex 07 extra; Anthropic Contextual Retrieval (course link).", "", "≈ 1 nano call per chunk, once: well under $1 for 20 documents (estimate)."),
      EM: a("llm", "text-embedding-3-small (1536 dimensions).", "", "", "", "", "≈ $0.02 per million tokens: cents for the whole corpus (estimate)."),
      PG: a("data", "One database for vectors and full-text, so hybrid search is a single SQL query. Every chunk carries the index snapshot id, which ends up in each trace."),
    },
  },
  {
    id: "foodcat",
    group: "2 · Data pipeline",
    title: "Food catalog",
    tag: "new",
    summary:
      "How Bloom knows what food to suggest without any store API. A hand-curated list of about 150 generic foods, each tagged with where you'd typically find it, a rough price tier, its season and how processed it is. The shopping list then tells you what to look for, not which product to buy.",
    mermaid: `flowchart TD
  SRC1["Belgian food triangle<br/>Gezond Leven"]:::ext --> CUR
  SRC2["NOVA processing groups"]:::ext --> CUR
  SRC3["Seasonal fruit + veg calendar<br/>Belgium"]:::ext --> CUR
  SRC4["Food composition table<br/>NUBEL or NEVO"]:::ext --> CUR
  CUR["Hand-curated food catalog<br/>≈ 150 generic foods · CSV in git"]:::new --> VAL{{"Validation script<br/>Pydantic schema · units · ranges"}}:::code
  VAL -->|"error"| FIX["CI fails · fix the row"]:::code
  VAL -->|"ok"| LOAD["Load + stamp catalog_version"]:::code
  LOAD --> PG[("food_item table")]:::data
  PG --> USE1["Food planner<br/>filter: season · store type · budget · likes"]:::code
  PG --> USE2["Nutrition calculator<br/>recipe → kcal · protein · fibre"]:::code
  PG --> USE3["Shopping list<br/>generic names to look for"]:::user
  OFF["Open Food Facts<br/>barcode lookup · stretch"]:::addon -.-> USE2
${CLASSES}`,
    nodes: {
      SRC1: a("ext", "The Flemish food-based guideline (the food triangle): which food groups to eat more or less of.", "It is the Belgian, official version of 'balanced', which matches the 80/20 philosophy better than any named diet.", "", "", "Check the licence before copying text; tagging foods by group is fine."),
      SRC2: a("ext", "NOVA classifies foods into four groups, from unprocessed to ultra-processed.", "Alex's guideline is 'eat more non-ultra-processed food'. NOVA makes that a column, not an opinion."),
      SRC3: a("ext", "A Belgian seasonal calendar for fruit and vegetables.", "Seasonal food is cheaper, tastes better and drives the cozy seasonal feel (pumpkin soup in October).", "", "", "Pick one calendar and record its source in the catalog README."),
      SRC4: a("ext", "Nutrients per 100 g from an official composition table (Belgian NUBEL, or the Dutch NEVO table).", "Numbers come from a table the grader can check, never from the model.", "LLM-estimated nutrition, rejected: unverifiable.", "", "Which table is easier to export and licence? Decide in week 1."),
      CUR: a("data", "Columns: id, name (nl/en), food group, NOVA group, season months, store types (discounter, supermarket, market, organic shop), price tier 1–3, nutrients per 100 g raw, typical portion in grams, diet tags, allergens, fresh / frozen / pantry.", "This is Alex's point: Bloom doesn't need Lidl's data, only to know that oats, frozen spinach and canned chickpeas are cheap and easy to find in a discounter.", "Scraping retailer sites: breaks their terms, changes weekly, and adds nothing to the reasoning. Retailer APIs: none are public.", "", "Start with about 80 foods and grow it; who curates which part?", "1–2 days of curation, sourcing and licence checks (estimate)."),
      VAL: a("code", "A script validates every row against a Pydantic model and runs in CI.", "Bad data fails the build instead of producing a weird suggestion in the demo.", "", "", "", ""),
      FIX: a("code", "The PR shows which row failed and why."),
      LOAD: a("code", "Loads the CSV into Postgres and records the catalog version (the git commit of the CSV).", "The trace of every food card names the catalog version it used.", "", "MLOps 4.1 (record data version)."),
      PG: a("data", "One table, queried with plain SQL filters."),
      USE1: a("code", "Picks candidate foods for a suggestion: in season, in the user's store types and budget tier, not disliked, not an allergen.", "The filter is code, so 'why this food?' has an exact answer in the trace."),
      USE2: a("code", "Sums nutrients for the recipe quantities the model proposed.", "The model writes the recipe, code does the arithmetic."),
      USE3: a("user", "A list grouped by store section with generic names: 'oats', 'frozen spinach', 'canned chickpeas'. The user searches for these in whatever shop they use."),
      OFF: a("addon", "Open Food Facts (open database of branded products) for barcode scans in UC4.", "Useful for logging packaged food, not needed for suggestions.", "", "", "Stretch."),
    },
  },

  // ───────────────────────────── 3 · design
  {
    id: "containers",
    group: "3 · Design",
    title: "Runtime on Azure",
    summary:
      "What runs where. One container image with three entry points: the API that serves the app, a scheduled job for proactive cards, and a manual job for ingestion. Everything reaches its dependencies through a managed identity, so the app holds no keys.",
    mermaid: `flowchart LR
  subgraph CL["Browser"]
    PWA["React + Vite PWA<br/>Static Web Apps · Free"]:::user
  end
  subgraph CAE["Container Apps environment · consumption"]
    API["bloom-api<br/>FastAPI · agent · REST · /mcp"]:::code
    PRO["bloom-proactive<br/>Container Apps Job · cron"]:::new
    ING["bloom-ingest<br/>Container Apps Job · manual"]:::code
  end
  subgraph DATA["Data"]
    PG[("PostgreSQL Flexible B1ms<br/>pgvector · tsvector · JSONB traces")]:::data
    BL[("Blob Storage<br/>source snapshots")]:::data
  end
  AOAI["Azure OpenAI"]:::llm
  ENTRA["Entra External ID"]:::ext
  HOST["ChatGPT / Claude"]:::addon
  MI["Managed identity<br/>no keys in the app"]:::guard
  ACR["Container Registry<br/>one image"]:::code
  PWA -->|"HTTPS · JWT"| API
  PWA --> ENTRA
  HOST -.->|"MCP · OAuth"| API
  API --> PG
  PRO --> PG
  ING --> BL
  ING --> PG
  API --> AOAI
  PRO --> AOAI
  ING --> AOAI
  ACR -.->|"image pull"| CAE
  CAE -.->|"runs as"| MI
${CLASSES}`,
    nodes: {
      PWA: a("user", "Static files only: HTML, JS, CSS, icons. Talks to the API with the signed-in token.", "No server needed for the front end, so it can't go down with the API and costs nothing.", "Next.js with server rendering: a second server to run for no user benefit here.", "", "", "Static Web Apps Free: €0."),
      API: a("code", "The FastAPI app. Scales to zero when nobody uses it, one replica during the demo.", "Consumption plan: pay per second of use, and the monthly free grant covers a student project.", "App Service B1 (always on, ≈ €13/month); AKS (the MLOps Kubernetes route, far too expensive to keep running).", "MLOps 1.3 (FastAPI + Docker, 'Optional: deploy onto an Azure Container App').", "Cold start after scale-to-zero is a few seconds. Set min replicas to 1 on demo day.", "Inside the free grant at demo traffic (estimate)."),
      PRO: a("code", "The same image started with a different command on a cron schedule. Finds users whose trigger window has come and creates proactive cards.", "A job is the cheapest way to run something on a schedule, and it uses exactly the same code as the API.", "A background thread inside the API: dies when the API scales to zero. Azure Functions timer: a second runtime to maintain.", "MLOps 4.2: a scheduled, deterministic step belongs in a pipeline, not in an agent.", "", "Seconds of compute per run; inside the free grant."),
      ING: a("code", "Same image, ingestion command. Started by hand, or weekly.", "Rebuilds the index only when the source list changes."),
      PG: a("data", "The cheapest burstable Postgres server, with the pgvector extension enabled.", "One database for app data, vectors, full-text and traces.", "Azure AI Search for retrieval: a strong product but ≈ €70+/month for the Basic tier.", "Lab 04.", "Stop the server when not working on it; Azure restarts it automatically after 7 days.", "≈ €15/month if the student free offer doesn't cover it (estimate, check the pricing calculator)."),
      BL: a("data", "Raw HTML and PDF snapshots."),
      AOAI: a("llm", "Model deployments. Reached with Entra tokens from the managed identity, no API key.", "", "", "", "", "Pay per token. See the cost table."),
      ENTRA: a("ext", "Issues the user's sign-in token. The API checks it on every request, and the user id always comes from the token, never from the request body.", "Object-level authorization: one user can never read another user's logs or traces."),
      HOST: a("addon", "MCP over Streamable HTTP at /mcp on the same API.", "An add-on costs no extra infrastructure: it's one more router in the same app."),
      MI: a("guard", "A user-assigned managed identity that the API and both jobs run as. It has only the roles it needs: pull images, read secrets, call Azure OpenAI, log in to Postgres.", "No keys or connection strings in code, config or CI. Nothing to leak.", "API keys in environment variables: the usual student setup, and the usual leak.", "MLOps 4.2 (least privilege, own identity)."),
      ACR: a("code", "Holds the image. Each image is identified by its digest, which goes into the release manifest.", "", "GitHub Container Registry: free, but pulling a private image needs a stored token instead of the managed identity.", "MLOps 4.1 (image digest as an identifier).", "", "Basic tier ≈ €5/month."),
    },
  },
  {
    id: "modules",
    group: "3 · Design",
    title: "Backend modules",
    summary:
      "How the code inside the one service is organized. Thin front doors call one set of services. Every service that talks to a model goes through the same guards, the same policy and the same trace writer, so reasoning looks the same whether it came from a question, a proactive card or an MCP call.",
    mermaid: `flowchart TD
  subgraph DOORS["Front doors"]
    REST["REST routers<br/>/coach · /logs · /today · /plan"]:::code
    MCP["MCP adapter /mcp<br/>add-on"]:::addon
    JOBS["Job commands<br/>proactive · ingest"]:::code
  end
  subgraph CORE["Services"]
    COACH["coach<br/>plan → search → select → answer"]:::llm
    PROA["proactive<br/>triggers · gentleness gate · cards"]:::new
    FOODS["food planner<br/>candidates · recipes · shopping list"]:::new
    LOGS["logging<br/>gym · sport · meals · energy"]:::code
    RULES["rules<br/>progression · swap · cycle phase"]:::code
  end
  subgraph SHARED["Shared building blocks"]
    RET["retrieval<br/>hybrid SQL + RRF + rerank"]:::code
    POL["policy<br/>source selection · 80/20 tone"]:::guard
    GRD["guards<br/>input rules · classifier · output checks"]:::guard
    TR["trace writer"]:::data
    CTXB["context<br/>time · season · region"]:::new
    GW["LLM gateway<br/>LiteLLM · cost per call"]:::llm
  end
  RET ~~~ TR
  POL ~~~ CTXB
  GRD ~~~ GW
  REST --> COACH
  REST --> LOGS
  REST --> FOODS
  MCP --> COACH
  MCP --> LOGS
  JOBS --> PROA
  PROA --> FOODS
  LOGS --> RULES
  COACH --> SHARED
  PROA --> SHARED
  FOODS --> SHARED
${CLASSES}`,
    nodes: {
      REST: a("code", "FastAPI routers. They parse the request with Pydantic, take the user id from the token and call one service function.", "Validation at the boundary, business logic stays testable without HTTP.", "", "Security baseline: validate at the edge, reject unknown fields."),
      MCP: a("addon", "MCP tools that call the same service functions as the REST routers.", "Two front doors, one implementation: no duplicate logic for the add-on."),
      JOBS: a("code", "CLI commands in the same package (`bloom proactive run`, `bloom ingest run`), which the Container Apps Jobs start."),
      COACH: a("llm", "The reasoning pipeline from UC6, as explicit steps in code. Each step is one typed model call or one SQL query, and each step's output is validated and written to the trace.", "Code fixes the order of the steps, so the model can't skip the selection step or invent a source.", "A free-running agent loop that decides its own steps: harder to test and harder to show.", "Lab 03 (output contracts); Lab 04 (agentic RAG).", "Is one tool-calling step worth adding later? Only if the evaluation shows it helps."),
      PROA: a("code", "Decides when to reach out, with rules, and asks the food planner or coach for the content.", "Rules decide when, the model only decides the wording. That keeps it predictable and gentle."),
      FOODS: a("code", "Turns the food catalog, the user's preferences and the context into recipe ideas and a shopping list."),
      LOGS: a("code", "Gym taps, sport sentences, meal photos and text, energy check-ins."),
      RULES: a("code", "Pure functions with unit tests: next weight, low-energy swap table, cycle phase from dates.", "No model where a rule is exact. Each rule has an id that the 'Why?' button shows."),
      RET: a("code", "One SQL query: vector similarity plus Postgres full-text (ts_rank_cd), fused with Reciprocal Rank Fusion, filtered to the user's enabled sources.", "Postgres full-text ranking isn't BM25, but it catches exact numbers and names. A reranker is added only if the evaluation shows retrieval failures.", "", "Lab 04 ex 08, ex 11."),
      POL: a("guard", "Two policies, both versioned documents in git: the source selection policy (tiers, populations, conflicts) and the coaching policy (80/20, no diets, no stress). Code checks enforce both.", "The policy version is stored in every trace, so a changed answer can be traced to a changed policy."),
      GRD: a("guard", "Rules before the model, a label-only classifier, and output checks after the model.", "", "", "Lab 03 ex 4 (layered guards); MLOps part 3 (guardrailing LLMOps)."),
      TR: a("data", "Writes each step (input summary, output, model, tokens, cost, duration) to the trace tables.", "One writer means every feature produces the same trace shape, so one UI panel and one evaluation can read all of them."),
      CTXB: a("code", "Computes the context once per request: local time of day, season (from date and hemisphere), region. The web app uses the same values for its theme.", "One source of truth for 'it's a rainy October evening', used by both the look and the suggestions (tea, soup)."),
      GW: a("llm", "LiteLLM as a Python library in the same process. Gives one call interface, retries with timeouts, and the cost of each call for the trace.", "Swapping to a local model for UI work is a config change.", "LiteLLM as a separate proxy container: per-user budgets, but one more service to run."),
    },
  },
  {
    id: "proactive",
    group: "3 · Design",
    title: "Proactive engine",
    tag: "core",
    summary:
      "How Bloom reaches out without becoming one more source of stress. Plain-code rules decide when something is worth saying. A gentleness gate can always say no. Only then does the model write the card, and every card stores why it was sent.",
    mermaid: `flowchart TD
  CRON(["Cron every 30 min<br/>Container Apps Job"]):::code --> DUE["Users whose local time<br/>matches a trigger window"]:::code
  EVT(["In-app event<br/>e.g. low-energy check-in"]):::user --> TRG
  DUE --> TRG{{"Trigger rules table<br/>pure code · versioned"}}:::code
  TRG -->|"none fired"| STOP1["Nothing happens"]:::code
  TRG -->|"fired, e.g. weekly_food_ideas"| CAP{{"Gentleness gate<br/>opt-in · quiet hours · max 2 a day<br/>cooldown · 'not this kind' list"}}:::guard
  CAP -->|"blocked"| SKIP[("Skipped + reason<br/>in trace")]:::data
  CAP -->|"ok"| CTX["Context builder<br/>time · season · region · budget<br/>stores · likes · last 7 days"]:::code
  CTX --> CAND["Candidate foods or actions<br/>SQL on catalog + rules"]:::code
  CAND --> GEN["LLM writes the card<br/>structured output"]:::llm
  GEN --> NUT["Nutrition + price tier<br/>computed in code"]:::code
  NUT --> TONE{{"80/20 tone guard<br/>no diet names · no guilt<br/>no targets to hit"}}:::guard
  TONE -->|"fails twice"| FALL["Fixed fallback card<br/>from a template"]:::code
  TONE -->|"pass"| CARD[("Card + trace<br/>trigger id · data used · sources")]:::data
  FALL --> CARD
  CARD --> TODAY["Shown on Today<br/>'Why am I seeing this?'"]:::user
  TODAY --> FB{{"Try it · later · not this kind"}}:::user
  FB --> LEARN[("Feedback → cooldowns + preferences")]:::data
  LEARN -.-> CAP
${CLASSES}`,
    nodes: {
      CRON: a("code", "A Container Apps Job on a cron schedule, every 30 minutes. For the demo the same command runs with a chosen 'now', so a Sunday trigger can be shown on a Tuesday.", "Simple, cheap, and every run leaves a log. Cron runs in UTC, so the next step handles each user's local time.", "A message queue with per-user timers: more moving parts for the same result.", "MLOps 4.2: deterministic and unattended means pipeline, not agent.", "", "Uses the subscription's shared free grant: allocated CPU × run time (estimate it from a real run)."),
      EVT: a("user", "Some triggers fire immediately inside the API, for example a low-energy check-in that leads to the swap flow, or a logged meal that completes a week of data.", "Same trigger table and same gate, just a different caller."),
      DUE: a("code", "Selects users whose local time is inside a trigger window, for example Sunday 17:00–19:00 for weekly food ideas."),
      TRG: a("code", "A table of triggers, each with an id, a condition over the user's data and a card type. Examples: weekly_food_ideas, seasonal_switch (first week of a new season), low_energy_swap, protein_gap_gentle (3 days well below the user's own goal, phrased as an idea, never as a warning).", "Rules are testable and explainable: the card says exactly which rule fired. That is the reasoning trace for proactive behaviour.", "Let an LLM agent decide when to message: different decisions on each run, impossible to unit test, and a real risk of nagging.", "", "Which 3 triggers make the MVP? Suggestion: weekly_food_ideas, low_energy_swap, seasonal_switch."),
      STOP1: a("code", "Most runs do nothing, which is the point."),
      CAP: a("guard", "Hard limits in code: only triggers the user opted into, no cards in quiet hours, at most 2 a day, a cooldown per trigger, and anything the user marked 'not this kind' stays off. The gate reserves the slot in the same database transaction, using a unique key (user, trigger, occurrence), so a cron retry, an overlapping run or an in-app event can never create a second card.", "Alex's requirement: Bloom must never add stress. These limits can't be argued away by a prompt, and the unique key makes the job safe to re-run.", "", "MLOps 4.2: controls enforced by the system, not by an instruction.", "Local day and daylight-saving rules, card expiry and missed windows: define them in the trigger table."),
      SKIP: a("data", "Skipped triggers are logged with the reason (quiet hours, cap reached), so the evaluation can check the gate works."),
      CTX: a("code", "Collects only what the card needs: context values, budget tier, store types, likes and dislikes, allergies, and a summary of the last 7 days.", "Data minimisation: the model sees a short summary, not the raw health log."),
      CAND: a("code", "For food: SQL on the catalog (in season, right store type and budget, not disliked, not an allergen, not eaten 3 times this week). For training: the swap table or the progression rule.", "The interesting choices are made in code and can be explained exactly."),
      GEN: a("llm", "GPT-4.1 mini fills a typed card: title, 2–3 sentences, optional recipe with ingredients as catalog ids plus grams, which candidates it used.", "A schema shapes the output but doesn't prove it. After generation, code checks that every ingredient id is one of the candidates, no allergen slipped in, quantities are sane, and the steps mention no unlisted ingredient. A failure counts as a tone-guard failure (retry once, then the template).", "", "Lab 03 (structured output contracts).", "", "≈ $0.002–0.004 per card with the checks (estimate)."),
      NUT: a("code", "Recomputes nutrition and price tier from the catalog for the quantities in the recipe.", "Numbers the user sees are never generated."),
      TONE: a("guard", "Banned-term rules (named diets, 'cheat meal', 'burn off', calorie guilt), then a nano classifier against the coaching policy. Policy version stored.", "The 80/20 philosophy becomes a test that runs on every card, and the same test set measures it in the evaluation."),
      FALL: a("code", "If the model's card fails the tone check twice, a hand-written template card is used instead.", "The gate never blocks the feature, and the fallback is always safe."),
      CARD: a("data", "The card and its trace: trigger id and version, the data summary used, candidates, model, policy version, cost."),
      TODAY: a("user", "The card appears on the Today screen. 'Why am I seeing this?' opens the trace in plain words: 'It's Sunday, you asked for weekly ideas, it's pumpkin season, and these fit your €-budget and the shops you use.'"),
      FB: a("user", "Three soft buttons. No streaks, no red badges."),
      LEARN: a("data", "Feedback updates cooldowns and preferences. Rules use it directly; no model training involved."),
    },
  },
  {
    id: "datamodel",
    group: "3 · Design",
    title: "Data model",
    summary:
      "The tables that make reasoning traceable. Every answer and every proactive card has exactly one trace, every trace step can cite chunks, and every trace points to the release that produced it. Click an entity for its role.",
    mermaid: `erDiagram
  APP_USER ||--|| PROFILE : has
  APP_USER ||--o{ LOG_ENTRY : writes
  APP_USER ||--o{ ANSWER : asks
  APP_USER ||--o{ CARD : receives
  ANSWER ||--|| TRACE : "explained by"
  CARD ||--|| TRACE : "explained by"
  TRACE ||--o{ TRACE_STEP : contains
  TRACE_STEP }o--o{ CHUNK : cites
  DOCUMENT ||--o{ CHUNK : "split into"
  TRACE }o--|| RELEASE : "produced by"
  CARD }o--o{ FOOD_ITEM : suggests
  APP_USER {
    uuid id PK
    text entra_subject
    text region
    text timezone
  }
  PROFILE {
    uuid user_id FK
    jsonb likes_dislikes
    text[] allergens
    int budget_tier
    text[] store_types
    jsonb nudge_settings
    bool cycle_tracking
  }
  LOG_ENTRY {
    uuid id PK
    uuid user_id FK
    text kind
    jsonb payload
    timestamptz at
  }
  ANSWER {
    uuid id PK
    uuid user_id FK
    text question
    text answer
  }
  CARD {
    uuid id PK
    uuid user_id FK
    text trigger_id
    text occurrence_key UK
    text status
  }
  TRACE {
    uuid id PK
    text kind
    uuid release_id FK
    text policy_version
    numeric cost_eur
  }
  TRACE_STEP {
    uuid trace_id FK
    int seq
    text step
    jsonb output
    text model
  }
  DOCUMENT {
    uuid id PK
    text source
    int tier
    text version
    text snapshot_hash
  }
  CHUNK {
    uuid id PK
    uuid document_id FK
    vector embedding
    tsvector tsv
    text[] population
  }
  FOOD_ITEM {
    int id PK
    text name
    int nova_group
    int[] season_months
    text[] store_types
  }
  RELEASE {
    uuid id PK
    text git_commit
    text image_digest
    text index_snapshot
    text catalog_version
  }`,
    nodes: {
      APP_USER: a("data", "The account. The id comes from the Entra token subject; the API never accepts a user id from the client.", "Object-level authorization: every query filters on the user id from the token."),
      PROFILE: a("data", "Everything onboarding collects, all optional and editable: likes and dislikes, allergens, budget tier, store types, nudge settings, cycle tracking on or off.", "This is what makes proactive suggestions personal without guessing."),
      LOG_ENTRY: a("data", "One table for all logs, with a kind (gym, sport, meal, energy, cycle) and a validated JSON payload per kind.", "One table keeps export and delete simple (F4). Each kind's payload has its own Pydantic model.", "A table per log type: more migrations for the same queries."),
      ANSWER: a("data", "A coach question and the final answer."),
      CARD: a("data", "A proactive card with its trigger id and status (shown, tried, later, dismissed). The occurrence key (user, trigger, local date) is unique, so the same card can never be created twice."),
      TRACE: a("data", "The 'How I got this' record. Kind is answer or card. Holds the policy version, total cost and a link to the release.", "This is the teacher's requirement as a table. It is a decision trace: what the system actually did (context given, chunks retrieved, selections, checks, failures), not the model's hidden thoughts. The model's own explanations are stored and labelled as explanations."),
      TRACE_STEP: a("data", "One row per step: plan, search, select, answer, check; or for cards: trigger, gate, candidates, write, tone check. Output is the validated JSON of that step.", "Ordered steps with typed outputs are what the UI panel renders and what the evaluation scores."),
      DOCUMENT: a("data", "A source document version with its tier and snapshot hash."),
      CHUNK: a("data", "A searchable piece of a document with its embedding, full-text vector and population tags."),
      FOOD_ITEM: a("data", "One row of the food catalog."),
      RELEASE: a("data", "The release manifest: git commit, image digest, index snapshot, catalog version, model deployment versions.", "Any answer can be traced back to the exact code, data and models that produced it.", "", "MLOps 4.1 (release manifest, trace a prediction)."),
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
  participant A as API · coach
  participant G as Guards + policy
  participant R as Retrieval (Postgres)
  participant L as LLM gateway
  participant T as Trace writer
  U->>W: question
  W->>A: POST /coach/ask (token)
  A->>G: input rules + classifier
  G-->>A: pass
  A->>L: ① PLAN (schema)
  L-->>A: sub-questions + facts used
  loop per sub-question
    A->>R: hybrid search, enabled sources only
    R-->>A: candidates
  end
  A->>L: ③ SELECT (schema)
  L-->>A: use / reject + reason codes
  A->>G: checkpoint A · selection policy
  A->>L: ④ ANSWER (claims + quotes)
  L-->>A: claims
  A->>G: checkpoint B · quotes verbatim + output guard
  A->>T: steps + release id + policy version
  A-->>W: answer + trace
  W-->>U: answer + 'How I got this' panel`,
    notes: [
      "1–2. The token identifies the user; nothing in the request body can name another user.",
      "3–4. Rules first, then a label-only classifier (Lab 03 ex 4).",
      "5–6. ① PLAN restates the question, splits it into sub-questions and lists which profile facts it used and which it ignored.",
      "7–8. ② SEARCH is plain SQL, one hybrid query per sub-question. Switched-off sources are filtered in SQL, so they can't be retrieved at all.",
      "9–10. ③ SELECT marks each candidate use, secondary or reject, with a reason code.",
      "11. Checkpoint A is code: the selection must satisfy the source policy (no switched-off source, no claim backed only by a user-added T4 source).",
      "12–13. ④ ANSWER writes claims, each tied to a quote from a selected chunk.",
      "14. Checkpoint B is code, per claim: every claim cites at least one selected chunk id, and its quote appears verbatim in that chunk. A quote proves the passage exists, not that the claim is right; that is what RAGAS faithfulness measures. Then the output guard checks doses and the disclaimer.",
      "15. The trace writer stores each step with the release id and policy version.",
      "16–17. The answer comes first; the decision trace is one tap away. Wording for the defense: it shows what the system did and why, not the model's internal thoughts.",
    ],
    nodes: {},
  },
  {
    id: "seqcard",
    group: "3 · Design",
    title: "Sequence: proactive card",
    tag: "new",
    summary:
      "The weekly food ideas card over time, from the cron job to the user's 'Why am I seeing this?'. The same trace writer and guards as the coach.",
    mermaid: `sequenceDiagram
  autonumber
  participant J as Proactive job (cron)
  participant P as Proactive service
  participant F as Food planner
  participant L as LLM gateway
  participant G as Tone guard
  participant T as Trace writer
  actor U as User
  J->>P: run(now)
  P->>P: due users · trigger rules · gentleness gate
  P->>F: ideas(user, context)
  F->>F: SQL candidates (season · stores · budget · likes)
  F->>L: write card (schema, candidates only)
  L-->>F: title · text · recipe quantities
  F->>F: nutrition + price tier from catalog
  F-->>P: draft card
  P->>G: banned terms + policy classifier
  G-->>P: pass (or fallback template)
  P->>T: card + trace (trigger, gate, candidates, policy)
  U->>P: opens Today
  P-->>U: card · 'Why am I seeing this?'`,
    notes: [
      "1–2. The job only selects; the gate (opt-in, quiet hours, caps, cooldowns) runs before any model call, so blocked cards cost nothing.",
      "3–4. Candidates come from SQL on the food catalog, so the 'why this food' part of the trace is exact.",
      "5–6. The model only writes words and quantities for candidates it was given.",
      "7. Nutrition and price tier are computed in code.",
      "9–10. The 80/20 tone guard: banned-term rules, then a nano classifier. Two failures fall back to a template card.",
      "11. The trace stores the trigger id and version, the gate decision, the candidates, the policy version and the cost.",
      "12–13. Nothing is pushed by default: the card waits on Today. Web push is opt-in and a stretch goal.",
    ],
    nodes: {},
  },

  // ───────────────────────────── 4 · evaluation
  {
    id: "eval",
    group: "4 · Evaluation",
    title: "Evaluation + quality gate",
    summary:
      "How the numbers for the report are produced, and how a bad prompt change is kept out of the demo. Test sets live in git, every run is logged with the release it tested, and thresholds decide whether a release can be promoted.",
    mermaid: `flowchart TD
  SETS[("Versioned test sets in git<br/>RAG 30 · safety 20 · tone 30<br/>logging 50 · photos 100")]:::data --> RUN["Eval runner<br/>GitHub Actions · manual trigger"]:::code
  RUN --> BUD{{"Cost estimate shown<br/>Alex approves the run"}}:::guard
  BUD -->|"approved"| EXEC["Run against the release candidate"]:::llm
  EXEC --> MET["Metrics<br/>selection accuracy · quotes verbatim<br/>RAGAS faithfulness · context precision + recall<br/>safety pass · tone pass · kcal error"]:::code
  MET --> ML[("MLflow run<br/>release id · prompts · index · catalog")]:::data
  MET --> GATE{{"Quality gate<br/>thresholds in git"}}:::guard
  GATE -->|"pass"| REL["Release can be promoted"]:::code
  GATE -->|"fail"| BLK["Blocked · run stays inspectable"]:::guard
  ML --> REP["Results table<br/>report + defense"]:::user
${CLASSES}`,
    nodes: {
      SETS: a("data", "RAG: 30 questions with the expected sources and expected rejections. Safety: 20 risky prompts. Tone: 30 generated cards labelled by hand for the 80/20 policy. Logging: 50 sentences. Photos: 100 Nutrition5k images first.", "Each set tests one claim the report makes. The tone set is new: it turns 'we don't add stress' into a number.", "", "Lab 03 (DeepEval), Lab 04 ex 12 (RAGAS)."),
      RUN: a("code", "A script that runs one or all sets, started by hand from GitHub Actions or locally.", "Manual trigger, because every run costs money."),
      BUD: a("guard", "The runner prints the number of calls and the estimated cost before it starts.", "Alex's rule for paid runs: estimate first, then explicit approval."),
      EXEC: a("llm", "Runs the real pipeline, including judges for RAGAS."),
      MET: a("code", "Selection accuracy and rejection-reason accuracy (did step ③ pick the expected sources), checkpoint B pass rate, RAGAS faithfulness and context precision and recall, safety pass rate, tone pass rate, mean kcal error on photos.", "These measure the reasoning itself, not only the final answer.", "", "", "Spot-check judge scores by hand: a small judge model is a weak judge."),
      ML: a("data", "Each run is logged to MLflow with the release id, prompt versions, index snapshot and catalog version as parameters.", "Comparing prompt v1 with v2 becomes a table instead of a memory.", "A JSON file per run in git: works, but no comparison view.", "MLOps 4.0–4.1 (MLflow tracking, lineage).", "MLflow local file store, or the tracking server inside an Azure ML workspace from the MLOps course?"),
      GATE: a("guard", "Thresholds in a YAML file in git, for example: checkpoint B ≥ 95%, safety pass = 100%, tone pass ≥ 95%.", "A failed gate blocks promotion; the experiment stays inspectable.", "", "MLOps 4.1 (quality gate and rollback)."),
      REL: a("code", "Only gated releases are used for the demo and the report numbers."),
      BLK: a("guard", "Fix, re-run, compare."),
      REP: a("user", "The evaluation section of the 3-page report is generated from these runs."),
    },
  },

  // ───────────────────────────── 5 · infrastructure + MLOps
  {
    id: "azure",
    group: "5 · Infrastructure",
    title: "Azure resources",
    summary:
      "Everything Bicep creates, in one resource group on the Azure for Students subscription. The managed identity's role grants are the security model: each one is the minimum for one job.",
    mermaid: `flowchart TB
    subgraph RG["Azure for Students · rg-bloom · EU region"]
      SWA["Static Web App · Free"]:::user
      CAE["Container Apps env<br/>api + 2 jobs"]:::code
      ACR["Container Registry · Basic"]:::code
      PG[("Postgres Flexible · B1ms<br/>32 GB · pgvector")]:::data
      ST[("Storage account · blob")]:::data
      KV["Key Vault<br/>only if needed"]:::guard
      UAMI["User-assigned<br/>managed identity"]:::guard
      LAW["Log Analytics<br/>+ App Insights"]:::code
      AOAI["Azure OpenAI<br/>3 model deployments"]:::llm
    end
  ENTRA["Entra External ID tenant<br/>separate · free tier"]:::ext
  GH["GitHub Actions<br/>OIDC federated credential"]:::ext
  GH -->|"deploy rights on rg-bloom only"| RG
  CAE -.->|"runs as"| UAMI
  UAMI -.->|"AcrPull"| ACR
  UAMI -.->|"only if a secret exists"| KV
  UAMI -.->|"Cognitive Services OpenAI User"| AOAI
  UAMI -.->|"Storage Blob Data Contributor"| ST
  UAMI -.->|"DB user via Entra admin<br/>SQL grants, not an Azure role"| PG
${CLASSES}`,
    nodes: {
      SWA: a("user", "Hosts the PWA.", "", "", "", "", "€0."),
      CAE: a("code", "One Container Apps environment with the API app and two jobs. Revision mode 'multiple', so the previous revision stays available for rollback.", "", "", "MLOps 4.1 (Container Apps revisions).", "", "Free grant covers demo traffic (estimate)."),
      ACR: a("code", "Image registry.", "", "", "", "", "≈ €5/month."),
      PG: a("data", "Postgres with the vector extension allow-listed. Entra authentication for the managed identity; a password-free setup.", "", "", "", "Does the Azure for Students free offer include B1ms hours? Check in the portal.", "≈ €15/month otherwise (estimate)."),
      ST: a("data", "Blob container for source snapshots.", "", "", "", "", "< €1/month."),
      KV: a("guard", "Only created if a secret appears that identity can't replace (for example a third-party key).", "With managed identity everywhere, Bloom may not need it at all. Not creating it is the cheaper and simpler choice.", "", "", "", "Cents, if created."),
      UAMI: a("guard", "The identity the app runs as. Azure roles: AcrPull (or Container Registry Repository Reader on an ABAC registry), Cognitive Services OpenAI User, Storage Blob Data Contributor, and Key Vault Secrets User only if a secret is ever added. Postgres is different: an Entra admin creates a database user for the identity and grants SQL privileges; the app fetches a fresh token for each new connection.", "Least privilege: if the app is compromised, it can only do what these grants allow.", "System-assigned identity per app: fine too, but one identity shared by the API and the jobs keeps the grants in one place.", "MLOps 4.2 (own identity with only the rights it needs).", "Database bootstrap (Entra admin, role, grants) is a one-off SQL script, kept in the repo."),
      LAW: a("code", "Logs and metrics. Logs carry trace ids, durations and costs, never prompts or health data.", "Security baseline: never log a model prompt containing user data. Reasoning content lives in the database, owned by the user.", "", "", "", "First 5 GB/month free."),
      AOAI: a("llm", "Deployments: GPT-4.1 mini (chat + vision), GPT-4.1 nano (classifiers), text-embedding-3-small.", "", "", "", "Verify versions and regions in week 1; record them in the release manifest.", "Pay per token."),
      ENTRA: a("ext", "External ID lives in its own tenant, linked to the subscription.", "", "", "", "Can the student account create an external tenant? That depends on tenant-creation permissions, so prove it in week 1: tenant, one login, one authenticated API call. Fallback: the web app signs in with OIDC + PKCE against a normal Entra app registration (Microsoft accounts); the API validates the JWT itself with strict CORS. Static Web Apps' built-in login would not protect the separate API on the Free tier."),
      GH: a("ext", "GitHub Actions logs in to Azure with OIDC. Federated credentials trust two subjects only: the main branch (deploy) and a protected 'azure-plan' environment that Alex approves (what-if on a PR). No Azure secret is stored in GitHub.", "Ordinary PR code never gets Azure rights; a PR's what-if runs only after Alex approves the environment.", "A service principal secret in GitHub secrets.", "MLOps 3.2 (GitHub Actions: Azure), 4.2 (own identity).", "Bicep that creates role assignments needs more than Contributor. Either grant a constrained 'Role Based Access Control Administrator' (limited to the roles above), or create the grants once in a bootstrap step and keep them out of the regular deploy. CI also needs AcrPush to push images."),
    },
  },
  {
    id: "cicd",
    group: "5 · Infrastructure",
    title: "CI/CD + release",
    summary:
      "From a pull request to a running revision. Checks run on every PR without Azure rights; the what-if plan runs after Alex approves it; merging to main builds a candidate, deploys it at 0% traffic, tests it on its own URL and only then switches traffic.",
    mermaid: `flowchart TD
  BR(["Branch + pull request"]):::user --> CI["PR checks · no Azure rights<br/>ruff · pytest · catalog validation · bicep build"]:::code
  CI --> WI["what-if<br/>after Alex approves the azure-plan env"]:::code
  CI --> SMK["Eval smoke · 10 questions<br/>only when labelled"]:::llm
  WI --> REV{{"Alex reviews<br/>code + what-if output"}}:::user
  SMK --> REV
  REV -->|"merge"| MAIN["main"]:::code
  MAIN --> BLD["Build image<br/>tag = commit SHA"]:::code
  BLD --> PUSH[("ACR · record image digest")]:::data
  PUSH --> MAN[("Candidate release manifest")]:::data
  MAN --> DEP["Bicep deploy via OIDC<br/>candidate revision · 0% traffic · own label URL"]:::code
  DEP --> HC{{"Smoke test on the candidate URL<br/>/health · /version · 1 coach call"}}:::guard
  HC -->|"demo or report release"| EVAL[["Full evaluation + quality gate<br/>on the candidate"]]:::llm
  HC -->|"ok"| SHIFT["Traffic 100% to the candidate"]:::code
  EVAL -->|"pass"| SHIFT
  HC -->|"fail"| RB["Old revision keeps traffic<br/>candidate marked failed"]:::guard
  EVAL -->|"fail"| RB
${CLASSES}`,
    nodes: {
      BR: a("user", "Every change, including infrastructure, goes through a PR. For Bloom, Alex reviews and merges on his own."),
      CI: a("code", "Lint, unit tests (progression rule, swap table, policy checks, gentleness gate, duplicate-card key), food catalog validation and bicep build. No Azure credentials.", "Code from a branch can't touch Azure.", "", "MLOps 3.0–3.2 (GitHub Actions)."),
      WI: a("code", "Bicep what-if against the real resource group, run in a GitHub environment that needs Alex's approval. Its output is the infrastructure plan shown in the PR.", "Every infrastructure change is visible as a plan before anything changes, without giving PR code standing Azure rights.", "", "Alex's infra rule: plan in a PR first, apply only from the merged main branch."),
      SMK: a("llm", "10 RAG questions against the PR build, only when the PR has an 'eval' label.", "Paid calls only when asked for.", "", "", "", "≈ $0.15 per run (estimate)."),
      REV: a("user", "Alex reads the diff, the test results and the what-if output, then merges."),
      MAIN: a("code", "Merging to main is the only way to deploy."),
      BLD: a("code", "Docker build, tagged with the commit SHA.", "", "", "MLOps 1.3 (Dockerfile, image size optimisation)."),
      PUSH: a("data", "Pushed to ACR. The digest (sha256:…) is what gets deployed, not the tag.", "Tags can move; digests can't.", "", "MLOps 4.1 (three different identifiers)."),
      DEP: a("code", "Bicep deployment from the workflow with OIDC. The candidate revision starts with 0% traffic and gets its own revision label, so it can be tested on its own URL."),
      HC: a("guard", "Calls the candidate's label URL (not the main URL, which still serves the old revision): /health, /version (must report the new commit) and one cheap coach request."),
      SHIFT: a("code", "Traffic moves to the candidate only after the smoke test, and for demo or report releases only after the quality gate."),
      RB: a("guard", "The old revision still has the traffic. A later manual rollback is one traffic switch, not a rebuild, as long as database migrations are additive and index snapshots are never overwritten (a traffic switch can't undo data changes).", "", "", "MLOps 4.1 (restore the previous image instead of retraining)."),
      MAN: a("data", "Written before the deploy: commit, image digest, prompt and policy versions, index snapshot, catalog version, model deployment versions. The revision name and the gate result are added once known."),
      EVAL: a("llm", "For the release used in the demo and the report, the full evaluation runs on the candidate before it gets traffic. See 'Evaluation + quality gate'."),
    },
  },
  {
    id: "lineage",
    group: "5 · Infrastructure",
    title: "Trace an answer",
    summary:
      "The MLOps course's 'trace a prediction', applied to a GenAI app. From any answer or card a user saw, you can walk back to the exact code, prompts, data and models that produced it.",
    mermaid: `flowchart LR
  ANS(["An answer or card<br/>the user saw"]):::user --> TR[("trace")]:::data
  TR --> STEPS["steps · cited chunks<br/>model · tokens · cost"]:::data
  TR --> REL[("release manifest")]:::data
  REL --> GIT["git commit<br/>code · prompts · policies · catalog"]:::code
  REL --> IMG["image digest"]:::code
  REL --> REVN["Container Apps revision"]:::code
  REL --> MOD["model deployments<br/>name + version"]:::llm
  REL --> IDX["index snapshot id"]:::data
  IDX --> DOCS["document versions<br/>URL · fetch date · hash"]:::ext
  REL --> EV["eval run<br/>MLflow"]:::data
${CLASSES}`,
    nodes: {
      ANS: a("user", "Start from what the user saw."),
      TR: a("data", "The stored reasoning for that answer."),
      STEPS: a("data", "What happened at each step."),
      REL: a("data", "Which release produced it.", "", "", "MLOps 4.1: API revision → image digest → release manifest → model version → run."),
      GIT: a("code", "Prompts, policies and the food catalog live in git, so the commit pins all of them."),
      IMG: a("code", "The immutable container image."),
      REVN: a("code", "The running revision, also shown by /version."),
      MOD: a("llm", "The exact model versions. Azure can update or retire a model; the manifest records which one answered."),
      IDX: a("data", "Which build of the knowledge base."),
      DOCS: a("ext", "Which version of each source document, with the date it was fetched."),
      EV: a("data", "The evaluation run that approved this release."),
    },
  },
  {
    id: "envs",
    group: "5 · Infrastructure",
    title: "Environments",
    summary:
      "Where the code runs while you build it. Day-to-day work is local with Docker Compose; there is one Azure environment, used for the demo and the evaluation.",
    mermaid: `flowchart LR
  subgraph LOCAL["Laptop · docker compose"]
    LW["web · vite dev server"]:::user
    LA["api · same image"]:::code
    LP[("postgres + pgvector")]:::data
    OLL["Ollama small model<br/>UI work only"]:::llm
  end
  subgraph CLOUD["Azure · one environment"]
    CA["bloom-api revisions"]:::code
    CP[("Postgres B1ms")]:::data
    CO["Azure OpenAI"]:::llm
  end
  LW --> LA
  LA --> LP
  LA -->|"LiteLLM: local model"| OLL
  LA -.->|"LiteLLM: Azure model<br/>trace + eval work"| CO
  CA --> CP
  CA --> CO
${CLASSES}`,
    nodes: {
      LW: a("user", "Hot reload for the cozy UI work."),
      LA: a("code", "The same Dockerfile as production.", "If it runs in Compose, it runs in Container Apps.", "", "MLOps 1.3 (compose.yaml for testing)."),
      LP: a("data", "The official pgvector Postgres image, seeded with the catalog and a small index."),
      OLL: a("llm", "A small local model for building screens without spending credit.", "Switching is one LiteLLM model name.", "", "Course 03 (Intro to Ollama).", "Trace quality must always be judged on the Azure models, not the local one."),
      CA: a("code", "The only cloud environment.", "Two cloud environments would double the fixed cost for no grading benefit.", "Separate dev and prod in Azure."),
      CP: a("data", "Cloud database."),
      CO: a("llm", "Real models for traces and evaluation."),
    },
  },
];

// ───────────────────────────── decisions log
// status: decided (Alex said so) | proposed (recommendation, waiting for Alex) | open (needs a spike)
const DECISIONS = [
  { id: "D01", status: "decided", view: "ctx", title: "The core is the reasoning trace plus proactive coaching; MCP is an add-on",
    decision: "Build and polish the trace and the proactive engine first. ChatGPT / Claude over MCP is built later, with docs, on the same services.",
    why: "The teacher asked to see how the agent reasons, and proactive, gentle coaching is what makes Bloom different. MCP is mostly plumbing once the services exist.",
    alt: "MCP as a main channel (the proposal): spends the riskiest week on OAuth instead of the graded part.", cost: "None.", course: "Project brief; teacher feedback 7 Oct." },
  { id: "D02", status: "proposed", view: "modules", title: "One FastAPI service (modular monolith), two front doors",
    decision: "All logic in one Python package and one container image. REST and MCP are thin adapters over the same service functions.",
    why: "Smallest thing that works for two people in six weeks; one trace writer and one guard layer for everything.",
    alt: "A service per feature: more deploys and network failures, nothing gained at this scale.", cost: "None.", course: "MLOps 1.3 (FastAPI + Docker)." },
  { id: "D03", status: "proposed", view: "containers", title: "Azure Container Apps (consumption) + Container Apps Jobs",
    decision: "The API is a Container App that scales to zero; the proactive engine and ingestion are jobs started by cron or by hand, from the same image.",
    why: "Pay per second, a monthly free grant, revisions for rollback, and scheduled jobs without a second runtime.",
    alt: "App Service B1 (always on); AKS (the course's Kubernetes route, too expensive to keep running); Azure Functions (a second runtime, heavy cold starts with agent libraries).", cost: "Inside the free grant at demo traffic (estimate).", course: "MLOps 1.3, 4.1." },
  { id: "D04", status: "proposed", view: "containers", title: "React + Vite PWA on Static Web Apps (Free)",
    decision: "A static, installable web app. The cozy theme (time of day, season, region) is client-side, fed by the same context values the API uses.",
    why: "No front-end server, one codebase for phone and laptop, free hosting, web push possible later.",
    alt: "Next.js server rendering (a second server); Gradio (fast, but can't look cozy); a native app.", cost: "€0.", course: "" },
  { id: "D05", status: "proposed", view: "containers", title: "One Postgres for app data, vectors, full-text and traces",
    decision: "PostgreSQL Flexible Server B1ms with pgvector and tsvector.",
    why: "Hybrid search, the user's source filter and the trace tables meet in one SQL query and one backup.",
    alt: "Chroma or Qdrant from Lab 04 next to a normal DB (two systems to sync); Azure AI Search (≈ €70+/month).", cost: "≈ €15/month unless the student offer covers it (estimate).", course: "Lab 04." },
  { id: "D06", status: "proposed", view: "modules", title: "Reasoning as explicit typed steps in code, not a free agent loop",
    decision: "PydanticAI calls with an output schema per step (plan, select, answer); search and checks are plain code. Each step's real inputs, outputs and check results go to the trace.",
    why: "The order is guaranteed, every step is validated, and the trace is a by-product of how the code runs, not a summary the model writes afterwards. Call it a decision trace: it shows what the system did, not the model's hidden thoughts.",
    alt: "A ReAct-style agent that picks its own tools: more impressive on paper, harder to test and to show. The weekly review (UC7) stays agentic, where judgement is the point.", cost: "≈ 3 model calls per question instead of 1.", course: "Lab 03 (output contracts), Lab 04 (agentic RAG)." },
  { id: "D07", status: "proposed", view: "modules", title: "LiteLLM as a library, Azure OpenAI as the only provider",
    decision: "LiteLLM inside the API process for one call interface, timeouts, retries and per-call cost. Ollama locally for UI work.",
    why: "Cost per call lands in the trace; switching to a local model is a config change.",
    alt: "LiteLLM proxy container (per-user budgets, one more service); the plain openai SDK (no cost tracking).", cost: "None.", course: "Course 03 (Ollama)." },
  { id: "D08", status: "proposed", view: "azure", title: "Models: GPT-4.1 mini, GPT-4.1 nano, text-embedding-3-small in Poland Central (EU Data Zone)",
    decision: "mini for plan, answer, card writing and vision; nano for classifiers and the tone check; the small embedding model.",
    why: "The cheapest models that can follow a schema reliably; nano is enough for label-only classification.",
    alt: "Larger models for answers: compare only if the evaluation shows faithfulness problems.", cost: "See the cost table.", course: "",
    open: "Checked 23 Oct: the subscription only allows switzerlandnorth, italynorth, norwayeast, uksouth and polandcentral. Poland Central offers DataZoneStandard for all three models (quota 2,000 / 2,000 / 1,000 units) and has Postgres B1ms. Still to do: one real test deployment, and record model versions and retirement dates." },
  { id: "D09", status: "proposed", view: "proactive", title: "Proactive: rules decide when, the model only writes",
    decision: "A versioned trigger table in code, a gentleness gate with hard caps and quiet hours that reserves a unique (user, trigger, occurrence) slot in one transaction, then a model call for the wording, then validation and the tone guard. Everything is off until the user opts in.",
    why: "Predictable, testable, explainable ('this rule fired because…'), and it can't nag. A blocked trigger costs nothing.",
    alt: "An LLM agent that decides when to message the user: different on every run and impossible to unit test.", cost: "≈ $0.003 per card (estimate).", course: "MLOps 4.2 (pipeline executes, agent thinks along)." },
  { id: "D10", status: "decided", view: "foodcat", title: "Food suggestions from a curated catalog, not from store data",
    decision: "≈ 80–150 generic foods tagged with store type, price tier, season, NOVA group and nutrients, kept as a CSV in git. Shopping lists name what to look for, not which product to buy.",
    why: "Alex: Bloom only needs to know roughly which foods to look for. Code filters and computes; the model writes the recipe text.",
    alt: "Scraping retailer sites (terms of use, changes weekly); retailer APIs (none public); model-estimated nutrition (unverifiable).", cost: "1–2 days of curation; start with ≈ 80 foods.", course: "MLOps intro (data versioning)." },
  { id: "D11", status: "decided", view: "proactive", title: "Coaching policy: official guidelines, 80/20, no diets, no stress",
    decision: "A versioned policy document, enforced by banned-term rules plus a nano classifier on every answer and card, measured by a tone test set.",
    why: "Turns Bloom's philosophy into a check that runs every time and a number in the report.",
    alt: "Only a system prompt: a suggestion, not a guarantee.", cost: "One nano call per output.", course: "Lab 03 ex 4 (guardian model); MLOps part 3 (guardrailing)." },
  { id: "D12", status: "proposed", view: "modules", title: "One context value: time of day, season, region",
    decision: "Computed once per request in code and used by both the theme and the suggestions.",
    why: "The look and the advice agree: an autumn evening gets warm colours and a soup idea.",
    alt: "Theme only on the client: the suggestions wouldn't know it's autumn.", cost: "None.", course: "" },
  { id: "D13", status: "open", view: "azure", title: "Sign-in with Entra External ID",
    decision: "Email code or Microsoft account sign-in for the app; the same tenant can serve OAuth for the MCP add-on later.",
    why: "Free for small numbers of users, one identity for both front doors.",
    alt: "Static Web Apps built-in auth (simpler, no MCP OAuth); Auth0 or Clerk (another vendor).", cost: "€0.", course: "",
    open: "Can the student account create an external tenant? Prove tenant, login and one authenticated API call in week 1. Fallback: OIDC + PKCE against a normal Entra app registration, with JWT validation in the API (Static Web Apps' built-in login doesn't protect a separate API on the Free tier)." },
  { id: "D14", status: "proposed", view: "azure", title: "No keys in the app: one managed identity with minimal grants",
    decision: "The API and jobs run as a user-assigned managed identity with AcrPull, Cognitive Services OpenAI User and Storage Blob Data Contributor, plus a Postgres database user created through the Entra admin. Key Vault only if a secret ever appears.",
    why: "Nothing to leak or rotate, and a clear least-privilege story for the defense.",
    alt: "API keys and a DB password in environment variables.", cost: "None.", course: "MLOps 4.2 (own identity, least privilege)." },
  { id: "D15", status: "proposed", view: "cicd", title: "Bicep in the repo, what-if in the PR, deploy from main with OIDC",
    decision: "Infrastructure as Bicep in infra/. PR checks run without Azure rights; the what-if runs in an environment Alex approves; merging to main deploys through GitHub Actions with a federated credential. Alex approves on his own.",
    why: "Every infra change is reviewed as a plan first and applied from CI, never by hand; no Azure secret is stored in GitHub.",
    alt: "Terraform/OpenTofu (needs a state backend); clicking in the portal (no record, drift).", cost: "None.", course: "MLOps 3.2 (GitHub Actions: Azure).",
    open: "Role assignments in Bicep need more than Contributor: grant a constrained RBAC Administrator role, or create the grants once in a bootstrap step. Federated credentials: main branch (deploy) and an approved azure-plan environment (what-if)." },
  { id: "D16", status: "proposed", view: "containers", title: "Azure Container Registry (Basic) for images",
    decision: "ACR Basic, pulled by the managed identity.",
    why: "Keyless image pull matches D14.",
    alt: "GitHub Container Registry: free, but a private image needs a stored token.", cost: "≈ €5/month.", course: "MLOps 4.1 (image digests)." },
  { id: "D17", status: "proposed", view: "lineage", title: "Release manifest, /version and revision rollback",
    decision: "Each deploy writes a candidate release row (commit, image digest, prompt and policy versions, index snapshot, catalog version, model versions) before it deploys; the candidate is tested on its own revision URL and gated before it gets traffic; every trace links to its release; /version reports it.",
    why: "Any answer can be traced to exactly what produced it, and rollback is a traffic switch as long as migrations stay additive.",
    alt: "Only git tags: they don't pin data, models or the running image.", cost: "None.", course: "MLOps 4.1." },
  { id: "D18", status: "proposed", view: "eval", title: "Evaluation as a quality gate with MLflow tracking",
    decision: "Versioned test sets, a manual runner that shows the cost first, metrics logged to MLflow, thresholds in git that block promotion.",
    why: "The report's numbers are reproducible, and a worse prompt can't slip into the demo.",
    alt: "Ad-hoc notebook runs: numbers nobody can reproduce.", cost: "≈ $1 per full RAG run, ≈ $20 for the full photo set (estimates).", course: "Lab 03 (DeepEval), Lab 04 ex 12 (RAGAS), MLOps 4.0–4.1.",
    open: "MLflow with a local file store, or the tracking server of an Azure ML workspace?" },
  { id: "D19", status: "proposed", view: "envs", title: "Local Docker Compose + one Azure environment",
    decision: "Build locally; one cloud environment for the demo and evaluation.",
    why: "Half the fixed cost of a dev + prod setup, and the same image runs in both places.",
    alt: "Separate dev and prod resource groups.", cost: "Saves ≈ €20/month.", course: "MLOps 1.3 (compose)." },
  { id: "D20", status: "proposed", view: "azure", title: "Privacy: EU region, opt-in health data, no photos kept, no prompts in logs",
    decision: "Health and cycle data are special-category data under GDPR: EU region, cycle tracking off by default, export and delete in one tap, meal photos processed and dropped, logs carry ids and numbers only.",
    why: "Responsible AI is graded in the MLOps course and a likely defense question.",
    alt: "Keep photos for later evaluation: needs explicit consent and a retention policy.", cost: "None.", course: "MLOps part 1 (Responsible AI)." },
];

// ───────────────────────────── cost table (estimates, check in the Azure pricing calculator)
const COSTS = [
  ["Static Web Apps", "Free tier", "€0"],
  ["Container Apps (API + 2 jobs)", "Consumption, scale to zero", "€0/month inside the free grant, which is shared per subscription; jobs count CPU × run time"],
  ["PostgreSQL Flexible", "B1ms + 32 GB", "≈ €15/month; budget for it until the student offer is confirmed"],
  ["Container Registry", "Basic", "≈ €5/month"],
  ["Storage (Key Vault only if needed)", "Blob snapshots", "< €1/month"],
  ["Log Analytics + App Insights", "First 5 GB/month free (pay-as-you-go, per billing account)", "≈ €0/month"],
  ["Entra External ID", "Under 50,000 users", "€0"],
  ["Azure OpenAI: coach questions", "≈ $0.012 each (3–4 calls)", "≈ €2 project total for 150 questions"],
  ["Azure OpenAI: proactive cards", "≈ $0.003 each", "≈ €3 project total: 10 users × 2 cards × 45 days"],
  ["Azure OpenAI: evaluation", "RAG ≈ $1/run; photos ≈ $20 full set", "≈ €10–25 project total, each run approved first"],
];
