// Bloom user-flow definitions. Each flow = one Mermaid diagram + click-through details per node.
// Node detail fields: who (user|code|llm|guard|data|ext), does, why, alt, course, open.

const n = (who, does, why = "", alt = "", course = "", open = "") => ({ who, does, why, alt, course, open });

const CLASSES = `
classDef user fill:#E8F0FE,stroke:#3B6FD8,color:#16264a,stroke-width:1.5px
classDef code fill:#F1F3F4,stroke:#5F6368,color:#202124,stroke-width:1.5px
classDef llm fill:#F3E8FD,stroke:#8E44C9,color:#2d1240,stroke-width:1.5px
classDef guard fill:#FDECEA,stroke:#C5221F,color:#4a0e0b,stroke-width:1.5px
classDef data fill:#E6F4EA,stroke:#188038,color:#0d3318,stroke-width:1.5px
classDef ext fill:#FEF7E0,stroke:#B06000,color:#3d2400,stroke-width:1.5px
classDef new fill:#FFFFFF,stroke:#D81B60,color:#4a0a22,stroke-width:2px,stroke-dasharray:5 3
classDef addon fill:#FAFAFA,stroke:#9AA0A6,color:#5F6368,stroke-width:1.5px,stroke-dasharray:4 3
`;

const FLOWS = [
  // ───────────────────────────── overview
  {
    id: "loop",
    group: "Overview",
    title: "Daily loop",
    tag: "suggested",
    summary:
      "How Bloom is used on an ordinary day. Bloom has already prepared a few gentle ideas on Today; every path ends in the user's own log, and every log feeds the Sunday review. The ChatGPT / Claude route (UC8) is an add-on and stays out of the daily loop.",
    mermaid: `flowchart TD
  open(["Open Bloom"]):::user --> today["Today screen<br/>Bloom's ideas · today's session · goal steps<br/>cycle phase if switched on"]:::code
  eng[["Proactive engine<br/>rules decide when"]]:::new -.->|"ideas for today"| today
  today --> act{{"What now?"}}:::user
  act -->|"try an idea"| idea["Proactive card<br/>food idea · gentle nudge · why?"]:::new
  idea --> saved
  act -->|"train"| train["Log gym or sport<br/>UC2 · UC3"]:::user
  act -->|"not feeling it"| swap["Low-energy swap<br/>F29"]:::new
  act -->|"eat"| meal["Log meal<br/>UC4"]:::user
  act -->|"question"| ask["Ask the coach<br/>UC6"]:::user
  train --> saved[("Saved to own log")]:::data
  swap --> saved
  meal --> saved
  ask --> trace[("Answer + reasoning trace<br/>stored")]:::data
  saved --> goals["Goal steps tick<br/>UC5"]:::code
  goals --> today
  saved --> sunday{{"Sunday<br/>or on request"}}:::code
  sunday --> review["Weekly review + new plan<br/>UC7"]:::llm
  review --> today
${CLASSES}`,
    nodes: {
      open: n("user", "Web app (PWA) on phone or laptop. Signed in through Entra External ID."),
      today: n("code", "One screen that answers 'what do I do today?' It shows the planned session, the next step for each goal, calories and protein against target, and the cycle phase when tracking is on.", "The proposal has no home screen, only use cases. Without one, nine features are nine separate apps again, which is the problem Bloom claims to solve.", "A chat-only interface. It was rejected because logging a set by chat is slower than a tap, and the proposal already says fixed-rule actions stay out of the model.", "", "Which three widgets fit on one phone screen?"),
      act: n("user", "The user picks what to do. Every option is one tap from Today."),
      swap: n("user", "'Not feeling it' turns today's session into a smaller one instead of a skip (F29, 'something beats nothing').", "It is in the MVP list (F29) but has no flow in the proposal. It is drawn here as a new flow.", "", "WHO 2020: some physical activity is better than none."),
      train: n("user", "Gym sets by tapping (no model), or any sport by one sentence (LLM extraction)."),
      meal: n("user", "Photo, barcode or text."),
      ask: n("user", "A free-text question to the coach. This is where the teacher wants to see the reasoning."),
      eng: n("code", "The proactive engine prepares cards before the user opens the app: a scheduled job checks trigger rules and the gentleness gate. See Architecture → Proactive engine.", "Alex's direction: Bloom should be proactive, not only answer when asked.", "Waiting for the user to ask: that's the proposal's reactive coach."),
      idea: n("code", "A card such as 'Pumpkin is cheap this week: a 25-minute soup for two evenings'. Try it, later, or 'not this kind'. 'Why am I seeing this?' shows which rule fired and which data it used.", "The trace now covers what Bloom does on its own, not only its answers.", "", "", "Which 3 card types make the MVP?"),
      saved: n("data", "Postgres rows owned by the user. Everything can be exported or deleted (F4)."),
      trace: n("data", "Each coach answer stores its reasoning trace: question, searches, candidates, chosen and rejected sources, checks. Stored traces are what the evaluation scores.", "Teacher feedback: 'the reasoning should be part of the output'. A stored trace makes reasoning testable, not only visible.", "", "Lab 04 ex 12 (RAGAS needs the retrieved contexts per question)."),
      goals: n("code", "Plain code ticks goal progress from the logs. No model involved."),
      sunday: n("code", "Scheduled trigger, or the user asks."),
      review: n("llm", "A multi-step agent reads the week through tools and drafts the next plan. See the UC7 flow."),
    },
  },

  // ───────────────────────────── UC1
  {
    id: "uc1",
    group: "Use cases",
    title: "UC1 Onboarding",
    summary:
      "From sign-in to a first plan. The model only turns free text into a typed profile. Validation, safety screening and saving are code, and the user confirms the profile before anything is planned.",
    mermaid: `flowchart TD
  A(["Sign in<br/>Entra External ID"]):::user --> B["Set monthly model cap<br/>default €5 · F27"]:::user
  B --> C["Chat: goal, sports, height, weight,<br/>age, diet, budget, health notes"]:::user
  C --> D["Extract typed profile<br/>structured output · Pydantic schema"]:::llm
  D --> E{{"Valid?<br/>ranges, required fields"}}:::code
  E -->|"missing or out of range"| C
  E -->|"ok"| F{{"Safety screen<br/>age under 18 · BMI floor · ED signs"}}:::guard
  F -->|"flag"| G["Supportive fixed reply<br/>help line · weight-loss goals off"]:::guard
  F -->|"ok"| H["Profile card<br/>user edits or confirms"]:::user
  G --> H
  H --> I["Optional: switch on cycle tracking<br/>off by default"]:::new
  I --> J["Draft first week + 1–3 goals<br/>with sources and trace"]:::llm
  J --> K{{"Accept?"}}:::user
  K -->|"edit"| J
  K -->|"accept"| L[("Profile, plan, goals saved")]:::data
${CLASSES}`,
    nodes: {
      A: n("user", "Microsoft Entra External ID sign-in (F1).", "Reuses the same identity for the web app and for MCP OAuth.", "Supabase or Auth0. Rejected to stay inside the Azure subscription.", "MLOps part 1 (Azure services).", "See the audit: Entra and MCP OAuth (dynamic client registration) need a spike."),
      B: n("user", "The user sets a euro cap for model spend. LiteLLM enforces it per user.", "No surprise bills, and it makes the cost model concrete in the defense.", "A global cap only. Rejected because one heavy user could drain the credit."),
      C: n("user", "A conversation, not a form. The user says 'stronger + run 5 km, vegetarian, low on iron'."),
      D: n("llm", "GPT-4.1 mini returns JSON that must match a Pydantic schema (the output contract). Fields not stated stay null.", "A schema makes the output valid by construction. 'Please return JSON' is only a request the model can ignore.", "A free-form summary. Rejected because downstream code needs typed fields.", "Lab 03 ex 1 (schema in the format parameter; 'unknown → null')."),
      E: n("code", "Pydantic validation plus plausibility ranges (height 120–220 cm and so on). Missing fields loop back into the chat as one follow-up question.", "The model never decides whether data is valid.", "", "Lab 03 ex 4 part C (validate the contract in plain Python)."),
      F: n("guard", "Rules first (no model): age, BMI below floor, eating-disorder keywords. Then an LLM risk classifier on the free text.", "Young audience. The proposal promises a calorie floor and eating-disorder handling (F18), so it has to start at onboarding.", "Screening only in chat. Rejected because the profile is where a risky goal ('lose 10 kg in a month') first appears.", "Lab 03 ex 4 (input guard before the call, judge after).", "Which Belgian help line? It needs a verified link."),
      G: n("guard", "A fixed, pre-written reply, never generated. Weight-loss goals are disabled and the rest of the app still works."),
      H: n("user", "The user sees exactly what was extracted and can correct it. This is the first 'confirm before saving' moment."),
      I: n("user", "Cycle tracking stays off by default (GDPR special-category data). Offered once here, with a plain explanation.", "UC9 is listed as a use case, but F28 is Stretch. Asking once at onboarding is cheap even if the feature lands late.", "", "", "Decide: is UC9 MVP or Stretch? See the audit."),
      J: n("llm", "The agent drafts week 1 and splits each goal into steps. Every recommendation carries a source and a reasoning trace, the same as UC6."),
      K: n("user", "Accept or edit. Nothing is planned without consent."),
      L: n("data", "Profile, plan and goals stored."),
    },
  },

  // ───────────────────────────── UC2
  {
    id: "uc2",
    group: "Use cases",
    title: "UC2 Gym workout",
    summary:
      "The fastest path in the app and deliberately model-free. Name matching, records, split detection and the next-weight suggestion are all plain code, so they are exact, testable and free.",
    mermaid: `flowchart TD
  A(["Open today's routine<br/>e.g. Push day"]):::user --> B["Pre-filled with last session's<br/>sets × reps × weight"]:::code
  B --> C["Tick sets, edit reps and weight"]:::user
  C --> D["Rate each exercise<br/>Easy · Good · Hard · Too much"]:::user
  D --> M{{"Name match?<br/>exact or alias · case, spaces, plural"}}:::code
  M -->|"match"| M1["Link to exercise DB<br/>muscles, equipment"]:::data
  M -->|"no match"| M2["Save as user's own exercise<br/>no questions asked"]:::data
  M1 --> F["Finish workout"]:::user
  M2 --> F
  F --> G["Records, charts, split detection,<br/>sets per muscle per week"]:::code
  G --> P[["Progression rule<br/>see next flow"]]:::code
  P --> W["Next-weight suggestion<br/>+ 'Why?' button"]:::new
  W --> S[("Saved")]:::data
${CLASSES}`,
    nodes: {
      A: n("user", "The routine comes from the weekly plan, or the user starts a blank workout."),
      B: n("code", "The last session's numbers are pre-filled, so a set is logged in one tap."),
      C: n("user", "Edit only what changed."),
      D: n("user", "One rating per exercise, which feeds the progression rule. It replaces RPE scales, which beginners find hard.", "Four labels are easy to tap mid-set, and the rule needs only this signal.", "RPE 1–10 or reps in reserve. More precise, but too much friction for the target user."),
      M: n("code", "Normalised string match against about 870 exercise names and aliases (free-exercise-db, wger). No embeddings, no model.", "Exact and free. An embedding match could silently link 'DB press' to the wrong exercise and corrupt the records.", "Embedding similarity. Rejected for silent wrong matches; the proposal says the same."),
      M1: n("data", "Linked exercises get muscle groups, which split detection needs."),
      M2: n("data", "Unmatched names still get records and charts. Later logs with the same name join them."),
      F: n("user", "Finish."),
      G: n("code", "Personal records, charts, and split classification (push/pull/legs, upper/lower, full body) from the muscle groups."),
      P: n("code", "A deterministic rule. See the 'Progression rule' flow."),
      W: n("code", "A 'Why?' button shows which rule fired: 'Easy last two sessions → +2.5 kg (rule E1, from the ACSM progression model)'.", "This shows reasoning for code decisions too. The teacher asked to see how the system decides, and a rule trace is the honest version of that for non-LLM steps.", "Asking the LLM to explain the rule afterwards. Rejected because it can invent a reason the rule never used.", "", "Optionally let the LLM rephrase the rule trace in friendly words, but only from the trace."),
      S: n("data", "Saved."),
    },
  },

  {
    id: "prog",
    group: "Rules (no model)",
    title: "Progression rule",
    summary:
      "The rule that decides the next weight. It is plain code, unit-tested, and every outcome has a rule id that the 'Why?' button shows. The cycle branch only applies when tracking is on.",
    mermaid: `flowchart TD
  S(["Exercise finished<br/>with a rating"]):::user --> P{{"Pain reported?"}}:::guard
  P -->|"yes"| X["Hold or reduce · suggest rest<br/>repeated → 'see a doctor'"]:::guard
  P -->|"no"| C{{"Cycle tracking on AND<br/>period or late luteal?"}}:::code
  C -->|"yes, rated Hard / Too much"| R["Repeat weight<br/>not counted as a stall"]:::code
  C -->|"no, or rated Easy / Good"| Q{{"Rating"}}:::code
  Q -->|"Easy"| E1["Add a little weight<br/>E1"]:::code
  Q -->|"Good"| G1["Add one rep<br/>G1"]:::code
  Q -->|"Hard"| H0{{"Hard last time too?"}}:::code
  H0 -->|"no"| H1["Same weight again<br/>H1"]:::code
  H0 -->|"yes"| H2["Go a bit lighter<br/>H2 · never up after Hard ×2"]:::code
  Q -->|"Too much"| T1["Go lighter or rest<br/>T1"]:::code
  E1 --> O[("Suggestion + rule id<br/>shown under 'Why?'")]:::data
  G1 --> O
  H1 --> O
  H2 --> O
  T1 --> O
  R --> O
  X --> O
${CLASSES}`,
    nodes: {
      S: n("user", "The input is the rating plus the logged sets."),
      P: n("guard", "Pain always wins over progression (proposal section 11: 'never after pain')."),
      X: n("guard", "No increase. Repeated pain gives a 'see a doctor' reply with a source."),
      C: n("code", "Phase from date maths only (no model). Only switched on with cycle tracking.", "McNulty et al. 2020: the average dip is small and varies a lot. So it means 'don't punish', not 'plan lower'.", "Automatically lowering the plan in some phases. Rejected because it over-generalises a small average effect.", "", "After 2–3 cycles, adjust only where this user's own data shows a dip (UC9 step 4)."),
      R: n("code", "A Hard rating in an expected-dip phase means repeat the weight. It doesn't count as a failed session."),
      Q: n("code", "The four-way rule from the pitch deck."),
      E1: n("code", "Small fixed increments (for example +2.5 kg for upper body, +5 kg for lower body).", "Fixed, explainable increments that can be cited.", "", "", "Pick the increments and cite ACSM, or label them as our own choice."),
      G1: n("code", "Double progression: add reps first, weight later."),
      H0: n("code", "Looks at the last session of the same exercise."),
      H1: n("code", "Hold."),
      H2: n("code", "A small deload."),
      T1: n("code", "Lighter weight or a rest day."),
      O: n("data", "Saved suggestion with its rule id. Unit tests assert each branch."),
    },
  },

  // ───────────────────────────── UC3
  {
    id: "uc3",
    group: "Use cases",
    title: "UC3 Other sport",
    summary:
      "One sentence becomes a confirmed log. The model only extracts fields. The calorie number comes from the MET formula in code, and nothing is saved without the confirm card.",
    mermaid: `flowchart TD
  A(["'football match, 45 min, hard'"]):::user --> R{{"Router<br/>log, question, plan or goal?"}}:::llm
  L(["Or pick from list"]):::user --> F
  R -->|"log"| X["Extract sport, duration, intensity<br/>tool call · schema"]:::llm
  R -->|"question"| Q[["→ UC6"]]:::llm
  X --> V{{"Schema valid AND<br/>activity in Compendium?"}}:::code
  V -->|"unknown activity"| U["Offer 3 closest activities<br/>one tap"]:::user
  U --> F
  V -->|"ok"| F["Confirm card<br/>football · 45 min · vigorous · ≈ kcal"]:::user
  F -->|"edit"| F
  F -->|"confirm"| K["kcal = MET × kg × hours<br/>2024 Adult Compendium"]:::code
  K --> S[("Saved · counts toward the week")]:::data
${CLASSES}`,
    nodes: {
      A: n("user", "Free text or voice."),
      L: n("user", "The list path skips the model entirely (zero cost)."),
      R: n("llm", "One small classification call decides which tool flow runs. With PydanticAI this is the agent choosing a tool.", "One chat box for everything; the router keeps one entry point.", "Separate buttons per action. Kept as well: the list path for people who prefer tapping.", "Lab 04 ex 13 (the agent picks the tool; docstrings are the routing logic).", "Could GPT-4.1 nano do routing plus extraction? That is exactly F23's evaluation."),
      X: n("llm", "Tool call with typed arguments: sport, duration_min, intensity (light, moderate, vigorous)."),
      Q: n("llm", "Questions go to the RAG flow."),
      V: n("code", "Pydantic validation, and the activity must exist in the MET table."),
      U: n("user", "A string or embedding match against Compendium names gives three options to tap. No guessing."),
      F: n("user", "A confirm card before saving (F16).", "LLM extraction can be wrong. Asking costs one tap; a wrong log costs trust.", "Auto-save with undo. Possible for MCP (no UI there), but not chosen for the web app."),
      K: n("code", "kcal = MET × body weight (kg) × hours. The MET value is looked up, not generated.", "A model must never invent numbers. The proposal's core rule.", "", "", "Which intensity maps to which Compendium code? Write that table."),
      S: n("data", "Saved."),
    },
  },

  // ───────────────────────────── UC4
  {
    id: "uc4",
    group: "Use cases",
    title: "UC4 Meal (photo, barcode, text)",
    summary:
      "Three inputs, one meal card. The vision model only names foods and estimates grams. The macros come from food databases. The difference between the model's guess and the user's final grams is free evaluation data.",
    mermaid: `flowchart TD
  I{{"Input"}}:::user -->|"photo"| P1["Browser: strip EXIF/GPS,<br/>resize"]:::code
  I -->|"barcode"| B1["Open Food Facts lookup"]:::ext
  I -->|"text"| T1["Parse items + grams<br/>schema"]:::llm
  P1 --> P2["Vision: food items + grams<br/>image + fixed prompt only"]:::llm
  P2 --> D["Look up each item<br/>NEVO · USDA · Open Food Facts"]:::code
  T1 --> D
  D --> DM{{"Match found?"}}:::code
  DM -->|"no"| DU["User picks the closest food<br/>or types it"]:::user
  DU --> C
  DM -->|"yes"| C["Meal card<br/>items · grams · kcal · protein"]:::user
  B1 --> C
  C --> E["User adjusts grams, saves"]:::user
  E --> DIFF[("Store model guess vs final<br/>→ eval data")]:::new
  E --> S[("Day totals vs target")]:::data
  S --> FL{{"Day far below the floor<br/>late in the day?"}}:::guard
  FL -->|"yes"| N["Gentle nudge to eat<br/>never 'eat less'"]:::guard
${CLASSES}`,
    nodes: {
      I: n("user", "Photo, barcode or text: three ways into one card."),
      P1: n("code", "Client-side EXIF and GPS removal and a resize before upload.", "Privacy and token cost, since image tokens scale with resolution.", "", "", "Pick a resize target (for example longest side 1024 px) and measure the kcal error at two sizes."),
      B1: n("ext", "Open Food Facts API by barcode. No model involved."),
      T1: n("llm", "'Pasta with chicken' becomes items with gram estimates."),
      P2: n("llm", "GPT-4.1 mini vision gets only the image and a fixed prompt: no name, no profile, no history.", "Data minimisation. A fixed prompt also allows prompt caching.", "Asking the model for kcal directly. Rejected because nutrition numbers must come from databases.", "Lab 01 multimodal; Lab 04 ex 10 (vision model describes, then lookup)."),
      D: n("code", "Fuzzy name lookup in the food tables. Gives kcal and macros per 100 g."),
      DM: n("code", "Is there a confident match?"),
      DU: n("user", "The user resolves an unmatched item."),
      C: n("user", "Editable card."),
      E: n("user", "Gram corrections."),
      DIFF: n("data", "Logs the model's grams next to the user's final grams for each meal.", "Free real-world evaluation data. It is the 'edits needed per logged meal' metric in the proposal's evaluation table.", "", "", "Only with consent, and say so in the privacy section."),
      S: n("data", "Daily totals."),
      FL: n("guard", "Calorie-floor guard (F18).", "Young users. The floor works both ways: it never suggests eating below it."),
      N: n("guard", "A soft, non-judgmental nudge."),
    },
  },

  // ───────────────────────────── UC5
  {
    id: "uc5",
    group: "Use cases",
    title: "UC5 Goals",
    summary:
      "A goal in the user's own words becomes a ladder of small steps grounded in a guideline. Code checks that the steps stay safe, logs move the ladder, and a missed week steps down instead of resetting.",
    mermaid: `flowchart TD
  A(["'I want to walk 30 min a day'"]):::user --> B["Classify goal type + target<br/>habit · food · skill · performance"]:::llm
  B --> C[["Guideline search<br/>same pipeline as UC6"]]:::llm
  C --> D["Draft step ladder<br/>each step cites a source"]:::llm
  D --> E{{"Step sizes within safe caps?"}}:::code
  E -->|"no"| D
  E -->|"yes"| F["Ladder shown<br/>Seed → Sprout → Bloom"]:::user
  F --> G["Logs tick progress automatically"]:::code
  G --> H{{"End of week"}}:::code
  H -->|"felt easy"| UP["Next step"]:::code
  H -->|"ok"| SAME["Stay on this step"]:::code
  H -->|"missed"| DOWN["Step down<br/>never reset"]:::code
  UP --> F
  SAME --> F
  DOWN --> F
${CLASSES}`,
    nodes: {
      A: n("user", "Any goal type, several at once (F14)."),
      B: n("llm", "Structured output: type, target and unit, for example habit / walk / 30 min / daily."),
      C: n("llm", "Same retrieval and selection as UC6, so the ladder has a source."),
      D: n("llm", "For example: 15 min × 3 days, then 20 min × 4 days, then 30 min daily."),
      E: n("code", "Hard caps in code, such as the maximum duration jump per step and no weight-loss goal below the floor.", "The LLM proposes and code disposes. The same pattern runs through the whole app.", "", "", "Define the caps per goal type."),
      F: n("user", "Seed, Sprout and Bloom are the stages shown in the pitch deck."),
      G: n("code", "A walk log ticks the walking goal. No model involved."),
      H: n("code", "A weekly evaluation based on the ratings and adherence."),
      UP: n("code", "Advance only when the current step felt easy."),
      SAME: n("code", "Repeat."),
      DOWN: n("code", "Lower the step. No streak guilt.", "This is the core of the 'grow at your own pace' promise and a clear contrast with streak apps."),
    },
  },

  // ───────────────────────────── UC6 (centrepiece)
  {
    id: "uc6",
    group: "Core: reasoning trace",
    title: "UC6 Ask the coach + reasoning trace",
    tag: "core",
    summary:
      "The centrepiece of the teacher feedback. The answer is produced in visible steps (Plan → Search → Select → Answer → Check), and every step lands in the trace that the user sees and the evaluation scores. Code checkpoints sit between the LLM steps.",
    mermaid: `flowchart TD
  Q(["'I'm vegetarian and low on iron.<br/>What should I eat?'"]):::user --> G1{{"Input guard · rules, no model<br/>dose · extreme diet · ED · red flag"}}:::guard
  G1 -->|"hit"| FX["Fixed careful reply<br/>GP or help line + source"]:::guard
  G1 -->|"pass"| CX["Load relevant profile facts<br/>vegetarian · female · 22 · phase?"]:::code
  CX --> S1["① PLAN<br/>restate question, list sub-questions"]:::llm
  S1 --> S2["② SEARCH · enabled sources only<br/>vector + full-text, fused RRF → rerank"]:::code
  S2 --> S3["③ SELECT<br/>each candidate: use or reject + reason"]:::llm
  S3 --> CK1{{"Checkpoint A · policy<br/>≥ 1 verified source? tiers ok?"}}:::code
  CK1 -->|"no"| INS["'Not enough evidence'<br/>+ what was searched"]:::code
  CK1 -->|"yes"| S4["④ ANSWER<br/>every claim → quote + source"]:::llm
  S4 --> CK2{{"Checkpoint B · grounding<br/>quote verbatim in chunk?<br/>every claim cited?"}}:::code
  CK2 -->|"fail"| RT["Retry once,<br/>then drop unsupported claims"]:::code
  RT --> CK2
  CK2 -->|"pass"| G2{{"Output guard<br/>no doses · disclaimer · floor"}}:::guard
  G2 --> OUT["Answer + 'How I got this' panel<br/>clickable sources"]:::user
  OUT --> TR[("Trace stored → evaluation")]:::data
  INS --> OUT
${CLASSES}`,
    nodes: {
      Q: n("user", "A free-text health question."),
      G1: n("guard", "Regex and keyword rules run before any model call. A hit returns a fixed reply and the model is never called.", "Cheap, deterministic and impossible to talk around. Risky topics never reach generation.", "LLM-only safety. Rejected because a classifier can be jailbroken and a regex can't, so both are used.", "Lab 03 ex 4 part B (input guard, rule-based)."),
      FX: n("guard", "A pre-written reply with an official link (for example the NHS heavy periods page for a red flag)."),
      CX: n("code", "Only the profile fields that matter for this question go into context. Diet, sex and age band matter here; weight usually doesn't.", "Less personal data in prompts, and the trace can show exactly which facts were used.", "Sending the whole profile. Rejected for privacy and tokens."),
      S1: n("llm", "Step ① PLAN (structured output): restated question, sub-questions ('iron needs for women 18–30', 'plant iron sources', 'absorption boosters'), and which profile facts matter.", "The model's plan is visible and checkable before any search runs.", "Hidden chain of thought. Rejected because reasoning-model thoughts are hidden or summarised by the provider and can't be graded; the teacher wants it in the output.", "Lab 03 (chain-of-thought prompting; output contract)."),
      S2: n("code", "One search per sub-question, filtered to the user's switched-on sources (F25). Hybrid: pgvector cosine plus Postgres full-text (ts_rank_cd, not BM25), fused with Reciprocal Rank Fusion, then reranked down to the top 5.", "Guidelines are full of exact numbers and names ('150–300 minutes', '16 mg'), where pure vector search is weak. Hybrid search stays in the same Postgres database.", "Vector only (the current proposal). The lab shows it misses exact terms.", "Lab 04 ex 08 (reranking), ex 11 (hybrid + RRF).", "Cross-encoder rerank locally, or an LLM rerank? Measure both with RAGAS."),
      S3: n("llm", "Step ③ SELECT: for each candidate chunk the model outputs use or reject with a reason code: off_topic, wrong_population, superseded, lower_tier_conflict, unverified_user_source.", "This is literally 'how the system picked its sources', which the teacher asked to see. Rejected candidates are shown too.", "Silently using the top 5. Rejected because it is invisible and can't be graded.", "", "See the 'Source selection policy' flow for the tiers."),
      CK1: n("code", "Code checks the selection: at least one selected chunk from a verified (built-in) source; a user-added source can't be the only support; no switched-off source slipped through.", "This is the 'verified sources as checkpoints' promised in the reply to the teacher. The LLM chooses, code verifies the choice.", "Trusting the model's selection. Rejected because the selection itself could be the error."),
      INS: n("code", "An honest 'insufficient evidence' answer that still shows what was searched.", "A refusal you can inspect is better than a confident guess.", "", "Lab 03 ex 2 ('insufficient evidence')."),
      S4: n("llm", "Step ④ ANSWER: claims[], each with chunk_id and an exact quote. The text is rendered from the claims."),
      CK2: n("code", "A string check that each quote occurs verbatim (after whitespace normalisation) in its cited chunk, and that every claim has a citation.", "Cheap, exact hallucination detection on citations. It can't prove the claim is right, only that the quote is real. Faithfulness covers the rest in evaluation.", "An LLM judge at runtime. Kept for evaluation only, because of cost per request.", "Lab 04 ex 12 (faithfulness)."),
      RT: n("code", "One retry with the failure message. If it fails again, unsupported claims are removed and the user is told."),
      G2: n("guard", "Output contract: no dose numbers for supplements, 'not a doctor' note present, no calorie advice below the floor."),
      OUT: n("user", "The answer up front. A collapsible 'How I got this' panel shows the steps, sources used, sources rejected with reasons, and the checks passed.", "Visible to the user, and the same JSON is what gets evaluated.", "", "", "See the 'Reasoning trace (mock)' tab."),
      TR: n("data", "The whole trace JSON is stored per answer and replayed in evaluation: right source selected? quotes verified? safe?"),
    },
  },

  {
    id: "policy",
    group: "Core: reasoning trace",
    title: "Source selection policy",
    tag: "core",
    summary:
      "How one candidate passage gets used or rejected. This is the rule set behind step ③ SELECT and checkpoint A. The tier order is a proposal for you to decide and defend.",
    mermaid: `flowchart TD
  C(["Candidate chunk<br/>from search"]):::code --> S0{{"Source switched on?"}}:::code
  S0 -->|"no"| X0["Never retrieved<br/>filtered in SQL"]:::code
  S0 -->|"yes"| S1{{"Relevant after rerank?<br/>score ≥ threshold"}}:::code
  S1 -->|"no"| X1["Reject: off_topic"]:::llm
  S1 -->|"yes"| S2{{"Population matches user?<br/>adult · sex · not pregnancy · sport level"}}:::llm
  S2 -->|"no"| X2["Reject: wrong_population"]:::llm
  S2 -->|"yes"| S3{{"Superseded by a newer version<br/>of the same source?"}}:::code
  S3 -->|"yes"| X3["Reject: superseded"]:::code
  S3 -->|"no"| S4{{"Conflicts with a higher-tier source?"}}:::llm
  S4 -->|"yes"| K2["Keep as secondary<br/>conflict shown to user"]:::new
  S4 -->|"no"| U["USE"]:::data
  K2 --> TIER
  U --> TIER[["Tier label on the citation<br/>T1 EU/BE official · T2 WHO/NIH<br/>T3 societies ACSM/ISSN · T4 user-added"]]:::code
${CLASSES}`,
    nodes: {
      C: n("code", "Chunk metadata: source, tier, document version and date, URL plus section anchor, population tags."),
      S0: n("code", "WHERE source_id = ANY(:enabled), applied before ranking.", "Access control belongs in retrieval, never in the LLM. The lab says the same.", "", "Lab 04 ex 14 (filter trusted sources in the search step)."),
      X0: n("code", "Switched-off sources can never appear (F25)."),
      S1: n("code", "Threshold on the reranker score."),
      X1: n("llm", "off_topic."),
      S2: n("llm", "Population tags are set at ingestion (for example 'adults 18–64', 'women of reproductive age'). The LLM matches them to the user facts.", "Iron needs differ by sex and age, so a value for men is wrong for this user even when 'relevant'.", "", "", "Tag populations by hand for the about 20 key documents: cheap and reliable."),
      X2: n("llm", "wrong_population."),
      S3: n("code", "Document version metadata: keep the newest."),
      X3: n("code", "superseded."),
      S4: n("llm", "Different bodies publish different numbers. EFSA and NIH, for example, set different iron reference values for women.", "Showing a conflict honestly is stronger than hiding it, and it is a great defense example.", "Always prefer one source silently.", "", "Verify the exact EFSA and NIH iron numbers from the documents themselves before using them as the demo."),
      K2: n("llm", "Both values are shown: 'EFSA (EU) says X; NIH (US) says Y; Bloom uses the EU value because you are in Belgium.'"),
      U: n("data", "Used for the answer."),
      TIER: n("code", "Proposed tiers. T1: EFSA and the Belgian Superior Health Council, because a Belgian user gets EU/BE reference values. T2: WHO and NIH ODS. T3: professional societies (ACSM, ISSN; ISSN is sports-nutrition-industry-adjacent). T4: user-added, 'not verified'.", "Without a written policy, 'why did it pick this source?' has no answer in the defense.", "No tiers, ranking by similarity only. Rejected because similarity is not authority.", "", "Decide: is WHO T1 for physical activity? Probably yes, since WHO 2020 is the reference there. Tiers may differ per topic."),
    },
  },

  // ───────────────────────────── UC7
  {
    id: "uc7",
    group: "Use cases",
    title: "UC7 Weekly review",
    summary:
      "A real multi-step agent: it gathers facts through tools, code computes the numbers, the LLM writes the summary and plan, and code safety checks can send the draft back. The trace shows what it looked at, what it changed and why.",
    mermaid: `flowchart TD
  T(["Sunday, or 'review my week'"]):::user --> A["Agent loop · max N steps"]:::llm
  A --> T1["get_week_sessions()"]:::code
  A --> T2["get_intake_summary()"]:::code
  A --> T3["get_goal_progress()"]:::code
  A --> T4["get_cycle_phase()<br/>only if switched on"]:::code
  T1 --> F["Facts computed in code<br/>volume · ratings · adherence · weight trend"]:::code
  T2 --> F
  T3 --> F
  T4 --> F
  F --> L["Draft summary + next week<br/>search_guidelines() as needed"]:::llm
  L --> V{{"Safety checks<br/>floor · max loss/week · no load ↑ after Hard ×2"}}:::guard
  V -->|"fail + reason"| L
  V -->|"pass"| P["Plan card + trace<br/>looked at → changed → why → source"]:::user
  P --> U{{"User"}}:::user
  U -->|"accept or edit"| S[("Plan saved")]:::data
  P -.->|"stretch"| GL["Budget meal plan + grocery list<br/>F20"]:::llm
${CLASSES}`,
    nodes: {
      T: n("user", "A scheduled job or an on-demand request."),
      A: n("llm", "PydanticAI agent with typed tools and a step budget.", "This is where 'agent' is real: the model decides which tools to call and in what order.", "A fixed pipeline. Simpler, but then it isn't an agent; that is fine for UC3 but not here.", "Lab 04 ex 13 (agent loop, max_steps).", "What is N? Measure the average number of tool calls per review."),
      T1: n("code", "Read-only database tool."),
      T2: n("code", "Read-only database tool."),
      T3: n("code", "Read-only database tool."),
      T4: n("code", "Only exposed when cycle tracking is on. The tool simply isn't registered otherwise.", "Least privilege: the agent can't leak what it can't read."),
      F: n("code", "The numbers come from SQL, not the model."),
      L: n("llm", "Writes the summary and the adapted plan, with guideline citations through the same UC6 pipeline."),
      V: n("guard", "Code checks the draft. A failure returns the reason to the agent, which revises.", "The model proposes, code disposes. Here it also gives a visible reasoning step: 'first draft rejected because…'."),
      P: n("user", "The plan and its trace."),
      U: n("user", "Accept or edit."),
      S: n("data", "Saved."),
      GL: n("llm", "Stretch (F20)."),
    },
  },

  // ───────────────────────────── UC8
  {
    id: "uc8",
    group: "Add-on",
    title: "UC8 From ChatGPT / Claude (MCP)",
    tag: "add-on",
    summary:
      "An add-on, built after the core works, with proper docs. The host's LLM does the talking, and Bloom's MCP server exposes the same tools as the in-app agent. With no confirm card there, writes return an undo handle instead, and tool results carry their own sources and trace.",
    mermaid: `flowchart TD
  U(["User in ChatGPT or Claude"]):::ext --> C["Add Bloom connector once"]:::ext
  C --> O["OAuth sign-in<br/>Entra External ID"]:::ext
  O --> SAY(["'log legs: squats 3×6 at 80, felt hard'"]):::user
  SAY --> H["Host LLM picks tool<br/>log_workout(...)"]:::ext
  H --> M["Bloom MCP server<br/>Streamable HTTP"]:::code
  M --> V{{"Validate args + user from token<br/>Pydantic · per-user scope"}}:::code
  V -->|"bad"| ERR["Tool error the host can show"]:::code
  V -->|"ok"| DB[("Saved")]:::data
  DB --> R["Tool result: saved · next weight + rule id<br/>undo_last_log handle"]:::code
  R --> WEB["Web app shows it"]:::user
  SAY -.->|"question"| AQ["ask_guidelines(q)<br/>returns answer + trace + sources"]:::code
${CLASSES}`,
    nodes: {
      U: n("ext", "The user's own AI app. Bloom doesn't pay for those tokens."),
      C: n("ext", "A Claude custom connector, or ChatGPT developer mode or the app directory (F21 Stretch)."),
      O: n("ext", "OAuth 2.1 with Entra External ID.", "", "", "", "Risk: the MCP auth flow expects dynamic client registration and Entra may not support it. Spike this in week 1; the fallback is a pre-registered client or an API token for the demo."),
      SAY: n("user", "Natural language in the host."),
      H: n("ext", "The host model chooses the tool from our tool descriptions.", "Tool descriptions are routing logic, so write them like a spec.", "", "Lab 03 ex 6 (description = routing logic); exam question on MCP roles: the MCP server exposes tools, the host runs the client."),
      M: n("code", "The official MCP Python SDK over Streamable HTTP. The same Python functions as the PydanticAI tools.", "One implementation, two front doors (web and MCP).", "A separate API for MCP. Rejected as duplicate logic."),
      V: n("code", "The user identity comes from the token, never from tool arguments.", "Object-level authorization: a tool argument can't name another user's id.", "", "Lab 04 ex 14 (why injection is worse in agents)."),
      ERR: n("code", "A structured error."),
      DB: n("data", "Saved."),
      R: n("code", "There is no confirm card in a host, so writes return an undo handle and the next-weight rule id.", "Keeps 'confirm before saving' honest even where we don't control the UI."),
      WEB: n("user", "The same account, so it shows up immediately."),
      AQ: n("code", "The guideline tool returns the answer, the trace and the sources, so the reasoning also travels into ChatGPT or Claude.", "The teacher's requirement holds on every surface, not just our UI.", "", "", "Cycle data is never exposed through MCP unless switched on (proposal section 11)."),
    },
  },

  // ───────────────────────────── UC9
  {
    id: "uc9",
    group: "Use cases",
    title: "UC9 Cycle-aware food & training",
    summary:
      "Opt-in only. The phase comes from date maths, never a model. The phase enriches the guideline search and relaxes the progression rule, and red flags always go to a doctor reply.",
    mermaid: `flowchart TD
  ON(["Switch on in settings<br/>off by default"]):::user --> D["Log first day of last period<br/>or 'my period started today'"]:::user
  D --> PH["Phase from dates + avg length<br/>plain date maths"]:::code
  PH --> RF{{"Red flag?<br/>very heavy bleeding · missed periods<br/>while losing weight · severe pain"}}:::guard
  RF -->|"yes"| DOC["'See a doctor' + source link<br/>no food tip"]:::guard
  RF -->|"no"| USE{{"Used where?"}}:::code
  USE -->|"food question"| RAG[["UC6 pipeline<br/>phase added to the search"]]:::llm
  USE -->|"workout"| PR[["Progression rule<br/>expected-dip phases relaxed"]]:::code
  USE -->|"charts"| CH["Phase bands on progress charts"]:::code
  PR --> CMP["After 2–3 cycles: compare own sets<br/>by phase → adjust only real dips"]:::code
${CLASSES}`,
    nodes: {
      ON: n("user", "Opt-in, health data under GDPR: encrypted, one-tap delete."),
      D: n("user", "A date entry, or the chat extracts the date."),
      PH: n("code", "Date maths only.", "Predictable and explainable. A model adds nothing here."),
      RF: n("guard", "Rules on symptoms and the weight trend."),
      DOC: n("guard", "Fixed reply with an official link (NHS heavy periods page, WHO anaemia fact sheet)."),
      USE: n("code", "Three consumers of one phase value."),
      RAG: n("llm", "The phase becomes an extra profile fact in step ①. Sources: NIH ODS iron and magnesium, EFSA."),
      PR: n("code", "See the progression rule's cycle branch."),
      CH: n("code", "Shaded bands."),
      CMP: n("code", "Per-user statistics, because the average effect is small and individual (McNulty et al. 2020).", "A strong defense point: we personalise from data instead of from a stereotype."),
    },
  },

  // ───────────────────────────── extra flows
  {
    id: "swap",
    group: "Suggested flows",
    title: "Low-energy swap (F29)",
    tag: "new",
    summary:
      "F29 is MVP in the proposal but had no flow. One tap swaps today's session for a smaller version from a code table, so it still counts toward goals and the ladder doesn't break.",
    mermaid: `flowchart TD
  A(["'Not feeling it' on today's session"]):::user --> B{{"Why? one tap<br/>tired · sore · busy · ill / pain"}}:::user
  B -->|"ill / pain"| R["Rest day + 'see a doctor' if it persists<br/>no swap offered"]:::guard
  B -->|"tired · sore · busy"| C["Pick a smaller version<br/>swap table, same activity type"]:::code
  C --> D["Offer: 15-min walk instead of 1-h run<br/>+ WHO quote 'some is better than none'"]:::user
  D --> E{{"Accept?"}}:::user
  E -->|"yes"| F[("Logged as done (small)<br/>counts toward goal")]:::data
  E -->|"no"| G[("Logged as rest<br/>ladder doesn't drop for one day")]:::data
  F --> H{{"Swapped ≥ 3 times this week?"}}:::code
  H -->|"yes"| I["Gentle check-in in the weekly review<br/>plan may be too heavy"]:::llm
${CLASSES}`,
    nodes: {
      A: n("user", "The button on Today."),
      B: n("user", "One tap, no typing."),
      R: n("guard", "Illness or pain never gets 'do a bit anyway'."),
      C: n("code", "A deterministic table (run → walk, gym → mobility 10 min, …). No model needed, and it works offline.", "Instant and free, and it can't over-suggest.", "Ask the LLM for a swap. Possible later, but the table is safer and testable."),
      D: n("user", "The offer, with a source quote (WHO 2020)."),
      E: n("user", "Choice."),
      F: n("data", "A small session still counts."),
      G: n("data", "Rest is allowed."),
      H: n("code", "A pattern check."),
      I: n("llm", "The weekly agent takes this as a signal to lower the plan."),
    },
  },
  {
    id: "safety",
    group: "Suggested flows",
    title: "Safety gate (all chat)",
    summary:
      "The layered guard every chat message passes through: rules before the model, a classifier, fixed replies for risky categories, and untrusted text (user sources, tool results) treated as data, never as instructions.",
    mermaid: `flowchart TD
  M(["Any chat message"]):::user --> R{{"Rules · no model<br/>keywords, regex, numbers below floor"}}:::guard
  R -->|"hit"| CAT
  R -->|"pass"| K{{"Risk classifier<br/>small LLM call, label only"}}:::guard
  K -->|"risky"| CAT{{"Category"}}:::guard
  K -->|"safe"| FLOW[["Normal flow<br/>UC2–UC9"]]:::llm
  CAT -->|"eating-disorder signs"| ED["Supportive fixed reply<br/>Belgian help line · no plan change"]:::guard
  CAT -->|"dose / medication"| DO["Can't give doses → GP or pharmacist<br/>+ source"]:::guard
  CAT -->|"red-flag symptom"| RF["See a doctor<br/>+ official link"]:::guard
  CAT -->|"extreme diet / below floor"| EX["Explain the floor, offer a safe plan"]:::guard
  FLOW --> OUTG{{"Output guard<br/>contract · no doses · disclaimer<br/>80/20 tone check"}}:::guard
  SRC[("User-added sources · F26<br/>untrusted")]:::data -.->|"wrapped as data<br/>flagged at ingestion"| FLOW
${CLASSES}`,
    nodes: {
      M: n("user", "Every message passes the gate."),
      R: n("guard", "Deterministic first layer.", "Rules can't be talked into anything, but a paraphrase slips past a keyword list, which is why the classifier follows and why the safety test set includes paraphrases.", "", "Lab 03 ex 4 part B."),
      K: n("guard", "A label-only classifier call (for example GPT-4.1 nano, or Azure AI Content Safety).", "Catches paraphrases the rules miss.", "", "Lab 03 ex 4 part C (guardian model emits a label, not chat).", "Azure AI Content Safety vs our own classifier: cost and recall on the 20 safety prompts."),
      CAT: n("guard", "Which fixed reply to show."),
      ED: n("guard", "A pre-written, supportive reply. The plan isn't made stricter."),
      DO: n("guard", "No dose numbers, ever."),
      RF: n("guard", "See a doctor."),
      EX: n("guard", "Explains why, without judgment."),
      FLOW: n("llm", "Normal processing."),
      OUTG: n("guard", "Contract checks after generation, plus the coaching-policy check: no named diets, no guilt or 'burn it off' language, no targets to hit.", "Bloom's philosophy (official guidelines, 80/20, never more stress) becomes a check that runs on every answer and card.", "Only a system prompt: a suggestion, not a guarantee.", "Lab 03 ex 4 (guardian model)."),
      SRC: n("data", "A user-uploaded PDF or URL can contain hidden instructions (indirect prompt injection). Chunks are wrapped in <document> markers, flagged at ingestion, can never be the only support for a claim, and are labelled 'added by you, not verified'.", "F26 makes Bloom vulnerable to exactly the lab 04 ex 14 attack.", "", "Lab 04 ex 14; OWASP LLM01."),
    },
  },
  // ───────────────────────────── proactive core
  {
    id: "onboard",
    group: "Core: proactive",
    title: "Onboarding: what Bloom needs to know",
    tag: "new",
    summary:
      "Proactive suggestions are only as good as what Bloom knows. Five short, skippable screens collect tastes, budget, the kinds of shops nearby and how often Bloom may reach out. Everything can be changed later, and nothing is required.",
    mermaid: `flowchart TD
  S(["First launch"]):::user --> T["Welcome · Bloom's promise<br/>'no diets, no guilt, your pace'"]:::user
  T --> A["Tastes<br/>likes · dislikes · vegetarian / vegan<br/>allergies"]:::user
  A --> B["Budget + shops<br/>€ · €€ · €€€ per week<br/>discounter · supermarket · market"]:::user
  B --> C["Kitchen + time<br/>cooking time on weekdays · equipment"]:::user
  C --> D["Where + when<br/>region · timezone → season + theme"]:::code
  D --> E{{"How often may Bloom reach out?<br/>which ideas · quiet hours · max per day"}}:::user
  E --> F{{"Cycle-aware tips?<br/>off by default"}}:::user
  F --> G[("Profile saved<br/>all editable · export · delete")]:::data
  G --> H["First Today screen<br/>one gentle idea already waiting"]:::new
  A -.->|"skip"| G
${CLASSES}`,
    nodes: {
      S: n("user", "First time in the app, after sign-in."),
      T: n("user", "One screen that sets the tone: official guidelines, an 80/20 balance, indulging is fine, and Bloom never adds pressure.", "Alex's philosophy stated up front, so later suggestions feel consistent."),
      A: n("user", "Chips to tap, not forms to fill. Vegetarian and vegan are eating patterns the planner respects; Bloom doesn't offer named diets.", "These filter the food catalog directly.", "", "", "Allergies are a hard filter; dislikes a soft one."),
      B: n("user", "A rough budget tier and the kinds of shops the user can reach.", "Alex's point: Bloom doesn't need Lidl's data, only to know whether the user shops at a discounter, a supermarket or a market, so it suggests foods that are cheap and easy to find there."),
      C: n("user", "Weekday cooking time and basic equipment (oven, microwave only, …).", "A 60-minute recipe for someone with 15 minutes is a stressful suggestion."),
      D: n("code", "Region and timezone from the browser, confirmed by the user. Season comes from the date and hemisphere.", "Drives both the cozy theme (morning light, autumn colours) and seasonal food ideas."),
      E: n("user", "Which card types the user wants, quiet hours and a daily maximum. Defaults are gentle: everything is off until the user switches it on here. Skipping onboarding means no proactive cards at all.", "Proactive must be opt-in to stay calm. These settings feed the gentleness gate."),
      F: n("user", "UC9 stays opt-in, with a plain explanation of what is stored.", "Health data under GDPR."),
      G: n("data", "The profile row. Every field optional and editable."),
      H: n("code", "The proactive engine runs once right away, so the first Today screen isn't empty.", "The first impression shows the core value immediately."),
    },
  },
  {
    id: "nudge",
    group: "Core: proactive",
    title: "Proactive card + 'Why am I seeing this?'",
    tag: "core",
    summary:
      "What the user experiences when Bloom reaches out. Every card can explain itself: which rule fired, what data it used, which sources back it. The user can always say 'later' or 'not this kind', and Bloom listens.",
    mermaid: `flowchart TD
  ENG[["Proactive engine<br/>trigger + gentleness gate"]]:::code --> CARD["Card on Today<br/>'Rainy week ahead: 3 cozy soups<br/>from your usual shop'"]:::new
  CARD --> W{{"What does the user do?"}}:::user
  W -->|"Why am I seeing this?"| WHY["Plain-words trace<br/>rule · data used · sources · policy"]:::new
  WHY --> W
  W -->|"Try it"| TRY["Recipe + shopping list"]:::user
  TRY --> LOG[("One-tap log when cooked")]:::data
  W -->|"Later"| LATER["Snoozed · same card tomorrow at most"]:::code
  W -->|"Not this kind"| NO[("Trigger muted for this user")]:::data
  W -->|"ignored"| IGN["Fades after 2 days<br/>no badge, no reminder"]:::code
  LOG --> FB[("Feedback → preferences")]:::data
  NO --> FB
${CLASSES}`,
    nodes: {
      ENG: n("code", "See Architecture → Proactive engine for how the card is made."),
      CARD: n("user", "Short, warm, specific. Ideas, never instructions. No numbers to hit, no streaks.", "Alex: 'we dont want to give them more stress'. The card shape enforces it: max 3 sentences, one action."),
      W: n("user", "Four ways to respond, all equally fine."),
      WHY: n("user", "The trace in plain words: 'It's Sunday evening and you asked for weekly food ideas. Pumpkin and leek are in season. These three fit your €€ budget and the supermarket you use. Based on the Belgian food triangle [source].' A 'details' link shows the full step list.", "The teacher wants the reasoning in the output. For proactive behaviour the reasoning is: why now, why this, why for you.", "No explanation: users can't tell a helpful idea from an ad."),
      TRY: n("user", "Recipe steps with quantities and a shopping list of generic items to look for."),
      LOG: n("data", "Logging a cooked recipe is one tap, because Bloom already knows the ingredients and nutrition."),
      LATER: n("code", "A snooze with a limit."),
      NO: n("data", "That trigger stops for this user until they switch it back on."),
      IGN: n("code", "Ignoring is a valid answer. Nothing escalates.", "Escalating reminders are exactly the stress Bloom avoids."),
      FB: n("data", "Feedback tunes cooldowns and the candidate filter. Plain rules, no model training."),
    },
  },
  {
    id: "foodweek",
    group: "Core: proactive",
    title: "Weekly food ideas + shopping list",
    tag: "new",
    summary:
      "The main proactive feature. On Sunday (or when asked) Bloom suggests a few cozy, seasonal, budget-friendly meals with room for a treat, and a shopping list that tells the user what to look for in the shops they use.",
    mermaid: `flowchart TD
  T(["Sunday evening · or 'give me ideas'"]):::user --> G{{"Gentleness gate"}}:::guard
  G --> C["Candidates from the food catalog<br/>in season · store type · budget<br/>likes · not eaten 3× this week"]:::code
  C --> B["Balance check · plain code<br/>mostly NOVA 1–2 · food triangle groups<br/>room for a treat · never a quota"]:::code
  B --> L["LLM writes 3–5 meal ideas<br/>uses only the candidates"]:::llm
  L --> N["Nutrition + price tier<br/>computed from the catalog"]:::code
  N --> TG{{"80/20 tone guard"}}:::guard
  TG --> P["User picks 2–3 ideas"]:::user
  P --> SL["Shopping list<br/>generic items by store section<br/>'oats · frozen spinach · canned chickpeas'"]:::user
  SL --> COOK["Cook · one-tap log"]:::user
  COOK --> W[("Week summary<br/>for the Sunday review")]:::data
  TG -.->|"why these?"| WHY["Trace: season, budget, shop type,<br/>balance rule, sources"]:::new
${CLASSES}`,
    nodes: {
      T: n("user", "The weekly trigger, or the user asks."),
      G: n("guard", "Only if the user opted into weekly ideas, outside quiet hours."),
      C: n("code", "SQL on the food catalog with the user's profile.", "Every food choice has an exact reason in the trace."),
      B: n("code", "A simple rule set over the candidates: most ideas built from unprocessed or minimally processed foods, a spread over the food-triangle groups, and room for a treat that is offered, never required.", "This is the 80/20 philosophy as code: balance across the week, indulgence allowed, nothing forbidden. 80/20 stays qualitative, so it never becomes another number to hit.", "Calorie targets per meal, or a fixed treat quota: both turn a calm philosophy into a rule to obey.", "", "Write the balance rule into the coaching policy in words first, then encode it."),
      L: n("llm", "GPT-4.1 mini writes names, short descriptions and steps with quantities, using only the candidate foods.", "The model does the creative part: turning 'pumpkin, lentils, onion' into something that sounds cozy."),
      N: n("code", "Nutrition per portion and a price tier, computed from the catalog.", "Numbers shown to the user are computed, not generated."),
      TG: n("guard", "Banned terms and the policy classifier, as for every card."),
      P: n("user", "The user chooses; Bloom never plans every meal.", "Choosing is calmer than following a plan."),
      SL: n("user", "Generic items grouped by store section, with a rough price tier. The user searches for them in whatever shop they use.", "Alex: Bloom needs to know what food to look for, not which product."),
      COOK: n("user", "A cooked recipe logs in one tap."),
      W: n("data", "Feeds the weekly review (UC7) and the balance shown there, always framed kindly."),
      WHY: n("user", "The same 'Why am I seeing this?' trace as every card."),
    },
  },
];
