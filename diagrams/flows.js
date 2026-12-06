// Bloom user-flow definitions, as built on 2 Dec 2026. Each flow = one Mermaid diagram + click-through
// details per node. Node detail fields: who (user|code|llm|guard|data|ext), does, why, alt, course,
// open (known limit), was (what was planned in October, when it differs). Parts that are planned but
// not built stay in the diagrams, labelled "not built yet".

const n = (who, does, why = "", alt = "", course = "", open = "", was = "") => ({ who, does, why, alt, course, open, was });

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
    summary:
      "How Bloom is used on an ordinary day. Home already holds a gentle idea; every path ends in the student's own log, logs move the goals, and the week feeds the weekly review. The ChatGPT / Claude route (UC8) is an add-on and stays out of the daily loop.",
    mermaid: `flowchart TD
  open(["Open Bloom"]):::user --> today["Home<br/>the room · weather · light<br/>cycle phase if switched on"]:::code
  eng[["Proactive engine<br/>rules decide when<br/>card not on Home yet"]]:::new -.->|"idea for today"| today
  today --> act{{"What now?"}}:::user
  act -->|"try an idea"| idea["Proactive card<br/>food idea · gentle nudge · why?"]:::new
  idea --> saved
  act -->|"train"| train["Log gym or sport<br/>UC2 · UC3"]:::user
  act -->|"not feeling it"| swap["Low-energy swap<br/>F29"]:::new
  act -->|"eat"| meal["Log meal<br/>UC4"]:::user
  act -->|"question"| ask["Chat with the coach<br/>UC6"]:::user
  train --> saved[("Saved to own log")]:::data
  swap --> saved
  meal --> saved
  ask --> trace[("Answer + reasoning trace<br/>stored")]:::data
  saved --> goals["Goal steps count<br/>UC5"]:::code
  goals --> today
  saved --> sunday{{"Sunday<br/>or on request"}}:::code
  sunday --> review["Weekly review<br/>UC7 · PR #57"]:::llm
  review --> today
${CLASSES}`,
    nodes: {
      open: n("user", "The web app on a phone or laptop (a phone-sized frame on a wide screen). Signed in with a Howest account, or looking around first.", "", "", "", "", "Signed in through Entra External ID."),
      today: n("code", "Home is a cozy room that follows time of day, season, region and the weather. Goals and the week live on the Log tab.", "The proposal had no home screen, only use cases. One calm place makes the features one app.", "A chat-only interface: logging a set by chat is slower than a tap.", "", "Not built yet: calories and protein against a target on Home (a deliberate choice for now: numbers stay in a meal's details).", "The planned session, each goal's next step, and calories and protein against target on Home."),
      act: n("user", "The student picks what to do. Every option is one tap from Home or the tab bar (Home, Chat, Log, Food, Cycle, Settings)."),
      swap: n("user", "'Not feeling it today' on a goal swaps today's step for a smaller one, and half the step still counts (F29, 'something beats nothing'). The engine's swap card exists too, without an app button yet.", "", "", "WHO 2020: some physical activity is better than none."),
      train: n("user", "Gym sets by tapping (no model), or any sport in one sentence (model or rules)."),
      meal: n("user", "Photo, barcode, or a sentence."),
      ask: n("user", "A free-text question to the coach. This is where the teacher wants to see the reasoning. A sentence that is really a log or a goal is handed to that flow."),
      eng: n("code", "The proactive engine: trigger rules and the gentleness gate decide whether a card is worth showing. See Architecture → Proactive engine.", "Alex's direction: Bloom should be proactive, not only answer when asked.", "Waiting for the user to ask: that's the proposal's reactive coach.", "", "Not built yet in the app: since Home became the room, no screen shows the card (web/proactive.js is written but not loaded). The API route and the command line work.", "A scheduled job prepared cards in advance."),
      idea: n("code", "A card such as a seasonal soup idea. Try it or set it aside for later. 'Why am I seeing this?' shows which rule fired and which data it used.", "The trace covers what Bloom does on its own, not only its answers.", "", "", "Not built yet in the app (see the engine)."),
      saved: n("data", "Postgres rows owned by the student, each with the trace that made it.", "", "", "", "Not built yet: export and delete everything (F4)."),
      trace: n("data", "Each answer stores its reasoning trace: question, searches, candidates, chosen and rejected sources, checks. Stored traces are what the evaluation scores.", "Teacher feedback: 'the reasoning should be part of the output'. A stored trace makes reasoning testable, not only visible.", "", "Lab 04 ex 12 (RAGAS needs the retrieved contexts per question)."),
      goals: n("code", "Plain code counts goal days from meal, sport and gym logs. No model involved."),
      sunday: n("code", "On the Log tab, or from the Sunday check-in.", "", "", "", "Not built yet: the Sunday card on Home and 'review my week' in the chat (PR #57's plan, Task 8)."),
      review: n("llm", "An agent reads the week through tools and suggests up to three ideas, each checked by code. See the UC7 flow."),
    },
  },

  // ───────────────────────────── UC1
  {
    id: "uc1",
    group: "Use cases",
    title: "UC1 Onboarding",
    summary:
      "From sign-in to a first plan. Built today: Howest sign-in and a short, optional profile in Settings. The planned onboarding chat, monthly euro cap and first plan are still drawn here, marked not built yet.",
    mermaid: `flowchart TD
  A(["Sign in<br/>Howest account"]):::user --> S["Settings: profile<br/>diet · goal · note · weight<br/>all optional"]:::user
  S --> SV[("Profile saved")]:::data
  A -.-> B["Set monthly model cap<br/>default €5 · F27<br/>not built yet"]:::new
  B -.-> C["Chat: goal, sports, height, weight,<br/>age, diet, budget, health notes<br/>not built yet"]:::new
  C -.-> D["Extract typed profile<br/>structured output · Pydantic schema"]:::llm
  D -.-> E{{"Valid?<br/>ranges, required fields"}}:::code
  E -.->|"missing or out of range"| C
  E -.->|"ok"| F{{"Safety screen<br/>age under 18 · BMI floor · ED signs"}}:::guard
  F -.->|"flag"| G["Supportive fixed reply<br/>help line · weight-loss goals off"]:::guard
  F -.->|"ok"| H["Profile card<br/>user edits or confirms"]:::user
  G -.-> H
  H -.-> I["Optional: switch on cycle tracking<br/>off by default"]:::new
  I -.-> J["Draft first week + 1–3 goals<br/>with sources and trace"]:::llm
  J -.-> K{{"Accept?"}}:::user
  K -.->|"accept"| L[("Profile, plan, goals saved")]:::data
${CLASSES}`,
    nodes: {
      A: n("user", "Sign in with a Howest account (authorization code with PKCE); 'Look around first' works without it, and logging asks for the sign-in when it's needed.", "Bloom is for Howest students and teachers.", "Supabase or Auth0. Rejected to stay inside Azure and Howest.", "MLOps part 1 (Azure services).", "", "Microsoft Entra External ID sign-in (F1)."),
      S: n("user", "A short profile in Settings: diet (vegetarian, vegan, pescatarian), a goal (energy, eat better, stronger, an event), a 200-character note, and weight for sport calories. Everything optional. The chat gets the diet, goal and note as context.", "Only what a feature uses, and nothing required before the app is useful.", "", "", "", "A chat that collects goal, sports, height, weight, age, diet, budget and health notes."),
      SV: n("data", "One profile row per student."),
      B: n("user", "The student sets a euro cap for model spend.", "No surprise bills, and it makes the cost model concrete in the defense.", "A global cap only: one heavy user could drain the credit.", "", "Not built yet. Today: daily request caps for everyone and per person (D23), and each answer's cost in its trace."),
      C: n("user", "A conversation, not a form: 'stronger + run 5 km, vegetarian, low on iron'.", "", "", "", "Not built yet."),
      D: n("llm", "GPT-4.1 mini returns JSON that must match a Pydantic schema. Fields not stated stay null.", "A schema makes the output valid by construction.", "A free-form summary: downstream code needs typed fields.", "Lab 03 ex 1 (schema; 'unknown → null').", "Not built yet."),
      E: n("code", "Pydantic validation plus plausibility ranges. Missing fields loop back into the chat as one follow-up question.", "The model never decides whether data is valid.", "", "Lab 03 ex 4 part C.", "Not built yet."),
      F: n("guard", "Rules first (no model): age, BMI below floor, eating-disorder keywords. Then a risk classifier on the free text.", "The profile is where a risky goal first appears.", "", "Lab 03 ex 4.", "Not built yet as an onboarding step. Built elsewhere: the chat's eating-disorder rule with a help line, and the rule that refuses weight and body goals."),
      G: n("guard", "A fixed, pre-written reply, never generated. Weight-loss goals are disabled and the rest of the app still works.", "", "", "", "Not built yet here; goals refuse weight and body goals today."),
      H: n("user", "The student sees exactly what was extracted and can correct it.", "", "", "", "Not built yet."),
      I: n("user", "Cycle tracking is off by default, offered once with a plain explanation.", "", "", "", "Built on the Cycle tab instead, off by default, with what is sent and saved explained there."),
      J: n("llm", "The agent drafts week 1 and splits each goal into steps, with sources and a trace.", "", "", "", "Not built yet as onboarding. Goals are drafted one at a time on the Log tab (UC5)."),
      K: n("user", "Accept or edit. Nothing is planned without consent.", "", "", "", "Not built yet."),
      L: n("data", "Profile, plan and goals stored.", "", "", "", "Not built yet."),
    },
  },

  // ───────────────────────────── UC2
  {
    id: "uc2",
    group: "Use cases",
    title: "UC2 Gym workout",
    summary:
      "The fastest path in the app and model-free. Name matching, records, split detection and the next-weight suggestion are all plain code, so they are exact, testable and free. A rule trace stores why each suggestion was made.",
    mermaid: `flowchart TD
  A(["Start a workout<br/>routine · repeat last · blank"]):::user --> B["Pre-filled with last session's<br/>sets × reps × kg"]:::code
  B --> C["Tick sets, edit reps and kg<br/>null kg = bodyweight"]:::user
  C --> D["Rate each exercise<br/>Easy · Good · Hard · Too much<br/>+ pain?"]:::user
  D --> M{{"Name or alias match?<br/>876 exercises · free-exercise-db + wger"}}:::code
  M -->|"match"| M1["Linked to the catalog<br/>muscles, equipment"]:::data
  M -->|"no match"| SUG["Three closest to tap<br/>spelling or meaning"]:::user
  SUG -->|"tapped"| M1
  SUG -->|"ignored"| M2["Saved as the student's own exercise"]:::data
  M1 --> F["Save workout"]:::user
  M2 --> F
  F --> P[["Progression rule<br/>see next flow"]]:::code
  P --> W["Next time + new records<br/>+ 'Why?'"]:::new
  W --> S[("Saved + rule trace")]:::data
  S --> G["Progress: history charts, records,<br/>sets per muscle, split of 4 weeks"]:::code
${CLASSES}`,
    nodes: {
      A: n("user", "Start from a saved routine, repeat the last workout, or start blank. A workout can be saved as a routine.", "", "", "", "Not built yet: routines from a weekly plan.", "The routine comes from the weekly plan."),
      B: n("code", "The last session's numbers are pre-filled, so a set is logged in one tap."),
      C: n("user", "Edit only what changed. kg can be empty for a bodyweight exercise."),
      D: n("user", "One rating per exercise, and a pain flag for the workout. Both feed the progression rule.", "Four labels are easy to tap mid-set, and the rule needs only this signal.", "RPE 1–10 or reps in reserve: too much friction for the target user."),
      M: n("code", "Exact match on normalised names and aliases: 876 exercises from free-exercise-db, with our aliases and wger's (CC BY-SA). No model.", "Exact and free. A meaning match could silently link 'DB press' to the wrong exercise and corrupt the records.", "Embedding similarity on its own: silent wrong matches.", "", "", "Normalised string match against about 870 names."),
      SUG: n("user", "For an unknown name, three catalog exercises to tap, ranked by spelling or by meaning (embeddings). Never applied without a tap (D24).", "A suggestion helps; a silent guess corrupts records."),
      M1: n("data", "Linked exercises get muscle groups, which the split and sets per muscle need."),
      M2: n("data", "The student's own exercise (own:<name>) still gets records and history; later logs with the same name join them."),
      F: n("user", "Save. A sport sentence can carry gym exercises too ('bench 3x8 at 40'), see UC3."),
      P: n("code", "A deterministic rule. See the 'Progression rule' flow."),
      W: n("code", "Each exercise's next-time suggestion with its rule id and reason ('Easy last time → +2.5 kg, rule E1'), and any new personal records.", "Reasoning for code decisions too: the rule trace is the honest version for non-LLM steps.", "Asking the LLM to explain the rule afterwards: it can invent a reason the rule never used."),
      S: n("data", "The workout and a rule trace (policy progression-v1)."),
      G: n("code", "Under the Log tab: history per exercise as plain SVG charts with a text read-out, personal records, this week's sets per muscle (half a set for a helping muscle) and the split of the last 4 weeks (push/pull/legs, upper/lower, full body).", "", "", "", "Not built yet: cycle phase bands on the charts (UC9)."),
    },
  },

  {
    id: "prog",
    group: "Rules (no model)",
    title: "Progression rule",
    summary:
      "The rule that decides the next weight (policy progression-v1). Plain code, unit-tested, and every outcome has a rule id that the 'Why?' button shows. Pain comes first, then the cycle rule, then the rating.",
    mermaid: `flowchart TD
  S(["Exercise saved<br/>with a rating"]):::user --> P{{"Pain reported?"}}:::guard
  P -->|"yes"| X["No increase · 10% lighter · rest<br/>pain twice → 'see a doctor or physio'<br/>P"]:::guard
  P -->|"no"| C{{"Cycle tracking on AND<br/>a dip expected today?"}}:::code
  C -->|"yes, rated Hard / Too much"| R["Same weight again<br/>not counted as a stall · R"]:::code
  C -->|"no, or rated Easy / Good"| Q{{"Rating"}}:::code
  Q -->|"none"| N0["Same numbers again<br/>N"]:::code
  Q -->|"Easy"| E1["Add weight: +2.5 / +5 kg<br/>or +2 reps bodyweight · E1"]:::code
  Q -->|"Good"| G1["Add a rep up to 12,<br/>then weight · G1"]:::code
  Q -->|"Hard"| H0{{"Hard last time too?"}}:::code
  H0 -->|"no"| H1["Same weight again<br/>H1"]:::code
  H0 -->|"yes"| H2["10% lighter<br/>H2 · never up after Hard ×2"]:::code
  Q -->|"Too much"| T1["Go lighter or rest<br/>T1"]:::code
  E1 --> O[("Suggestion + rule id<br/>shown under 'Why?'")]:::data
  G1 --> O
  H1 --> O
  H2 --> O
  T1 --> O
  R --> O
  X --> O
  N0 --> O
${CLASSES}`,
    nodes: {
      S: n("user", "The input is the rating, the pain flag and the logged sets, plus earlier sessions of the same exercise."),
      P: n("guard", "Pain always wins over progression (proposal section 11: 'never after pain')."),
      X: n("guard", "No increase and a rest if it still hurts. Pain in two sessions in a row adds 'please see a doctor or physio' with an NHS link."),
      C: n("code", "The phone works out the phase from the dates (no model) and sends only 'a dip is expected today: yes or no' with the workout, and only when tracking is on.", "McNulty et al. 2020: the average dip is small and varies a lot. So it means 'don't punish', not 'plan lower'.", "Automatically lowering the plan in some phases: over-generalises a small average effect.", "", "Not built yet: adjusting only where this student's own data shows a dip after 2–3 cycles (UC9 step 4)."),
      R: n("code", "A Hard rating in an expected-dip phase means repeat the weight. It doesn't count as a failed session."),
      N0: n("code", "No rating: the same numbers again."),
      Q: n("code", "The four-way rule from the pitch deck."),
      E1: n("code", "+2.5 kg for an upper-body exercise, +5 kg for a lower-body one, rounded to a 2.5 kg plate; +2 reps for bodyweight.", "Fixed, explainable steps, our own choice in line with the ACSM 2009 position stand on progression models."),
      G1: n("code", "Double progression: add a rep until 12, then add weight and go back to 8."),
      H0: n("code", "Looks at the last session of the same exercise."),
      H1: n("code", "Hold."),
      H2: n("code", "A small deload: 10% lighter."),
      T1: n("code", "Lighter weight or a rest day."),
      O: n("data", "The suggestion with its rule id, stored in the workout's rule trace. Unit tests cover each branch."),
    },
  },

  // ───────────────────────────── UC3
  {
    id: "uc3",
    group: "Use cases",
    title: "UC3 Other sport",
    summary:
      "One sentence becomes a confirmed log. The model only extracts fields; the calorie number comes from the MET formula in code, and nothing is saved without the confirm card.",
    mermaid: `flowchart TD
  A(["'football match, 45 min, hard'"]):::user --> R{{"In the chat: plan step routes<br/>health question · log · goal · other"}}:::llm
  A2(["Or the activity box<br/>on the Log tab"]):::user --> X
  L(["Or pick from the list"]):::user --> F
  R -->|"log sport"| X["Extract activities and gym exercises<br/>schema · or rules without a model"]:::llm
  R -->|"question"| Q[["→ UC6"]]:::llm
  X --> V{{"Schema valid AND<br/>activity in the sport catalog?"}}:::code
  V -->|"unknown activity"| U["Offer 3 closest activities<br/>one tap"]:::user
  U --> F
  V -->|"ok"| F["Confirm card<br/>football · 45 min · vigorous · ≈ kcal"]:::user
  F -->|"edit"| F
  F -->|"confirm"| K["kcal = MET × kg × hours<br/>2024 Adult Compendium"]:::code
  K --> S[("Saved + log trace<br/>counts toward goals and the week")]:::data
${CLASSES}`,
    nodes: {
      A: n("user", "Free text in the chat, or in the activity box."),
      A2: n("user", "The Log tab's activity box sends the sentence straight to the sport reader."),
      L: n("user", "The list path skips the model entirely (zero cost)."),
      R: n("llm", "The chat's plan step also picks a route. A log is handed to the sport reader, which shows its confirm card.", "One chat box for everything.", "Separate buttons per action: kept as well, the activity box and the list.", "Lab 04 ex 13 (the model picks the path).", "", "One small routing call; with PydanticAI the agent choosing a tool."),
      X: n("llm", "The chat model returns typed activities (sport, minutes, intensity, distance) and gym exercises (name, sets × reps, kg, rating). Without a model, rules read the common forms ('name NxM at kg', effort words in English and Dutch).", "Both readers produce the same card, so the evaluation compares them on 20 gym sentences.", "", "", "", "Tool call with sport, duration_min and intensity."),
      Q: n("llm", "Questions go to the RAG flow."),
      V: n("code", "Pydantic validation, and each activity must exist in the sport catalog (2024 Adult Compendium codes per intensity)."),
      U: n("user", "Three catalog activities to tap, by spelling or by meaning. No guessing (D24)."),
      F: n("user", "A confirm card before saving (F16). MET, Compendium code and kcal stay in the details.", "Extraction can be wrong. Asking costs one tap; a wrong log costs trust.", "Auto-save with undo: used for MCP, where there is no card."),
      K: n("code", "kcal = MET × body weight (kg) × hours. The MET value is looked up, not generated; with no weight in the profile, no kcal is shown.", "A model must never invent numbers."),
      S: n("data", "Saved with a log trace. Sport sessions can be corrected or deleted later."),
    },
  },

  // ───────────────────────────── UC4
  {
    id: "uc4",
    group: "Use cases",
    title: "UC4 Meal (photo, barcode, text)",
    summary:
      "Three inputs, one meal card. The vision model only names foods and estimates grams; the numbers come from the food catalog or the product label. What the student changes on the card is free evaluation data.",
    mermaid: `flowchart TD
  I{{"Input"}}:::user -->|"photo"| P1["Browser: shrink + re-encode<br/>EXIF/GPS gone"]:::code
  I -->|"barcode"| B1["Open Food Facts<br/>asked by the API"]:::ext
  I -->|"text or chat"| T1["Read items + grams<br/>schema · or rules"]:::llm
  P1 --> P2["Vision: food items + grams<br/>image + fixed prompt only"]:::llm
  P2 --> D["Match each item<br/>synonyms → meaning or spelling<br/>156-food catalog"]:::code
  T1 --> D
  D --> DM{{"Confident match?"}}:::code
  DM -->|"no"| DU["Student picks from 3 suggestions<br/>or types it"]:::user
  DU --> C
  DM -->|"yes"| C["Meal card<br/>items · grams · kcal + protein in details"]:::user
  B1 -->|"label numbers"| C
  C --> E["Student adjusts grams, saves"]:::user
  E --> DIFF[("Guess vs saved meal<br/>photo_edits.sql")]:::new
  E --> S[("Saved + log trace")]:::data
  S -.-> TOT["Day totals vs target<br/>not built yet"]:::new
  TOT -.-> FL{{"Day far below the floor<br/>late in the day?"}}:::guard
  FL -.->|"yes"| N["Gentle nudge to eat<br/>not built yet"]:::guard
${CLASSES}`,
    nodes: {
      I: n("user", "Photo, barcode or a sentence: three ways into one card."),
      P1: n("code", "The browser shrinks the photo and re-encodes it as JPEG (at most 1.5 MB), which drops EXIF and GPS. The API never stores the photo.", "Privacy and token cost, since image tokens scale with resolution."),
      B1: n("ext", "The API looks the barcode up in Open Food Facts (never the browser), keeps the product for 30 days, and uses its own label numbers. An unknown product sends the student to the text box.", "", "", "", "", "Stretch, with the closest catalog food."),
      T1: n("llm", "'Pasta with chicken' becomes items with gram estimates; the chat hands a meal sentence here too."),
      P2: n("llm", "GPT-4.1 mini (vision) gets only the image and a fixed prompt: no name, no profile, no history.", "Data minimisation. A fixed prompt also allows prompt caching.", "Asking the model for kcal directly: nutrition numbers must come from data.", "Lab 01 multimodal; Lab 04 ex 10."),
      D: n("code", "A name on the synonym list (English and Dutch) matches first; otherwise the closest catalog foods by meaning (embeddings, a match from 0.4 for photo foods) or by spelling.", "The threshold was tuned on the Nutrition5k tune split and checked on the test split.", "", "", "", "Fuzzy lookup in NEVO, USDA and Open Food Facts."),
      DM: n("code", "Is there a confident match?"),
      DU: n("user", "The student resolves an unmatched item from three suggestions."),
      C: n("user", "An editable card. kcal and protein appear inside the details, not as a headline.", "An anti-diet app keeps numbers available without putting them first."),
      E: n("user", "Gram corrections, then save. Saved meals can be corrected or deleted."),
      DIFF: n("data", "The photo guess stays in the meal's trace; photo_edits.sql counts the foods added, removed and changed per saved photo meal.", "Free real-world evaluation data: the 'edits needed per logged meal' metric."),
      S: n("data", "Saved with a log trace."),
      TOT: n("data", "Daily calories and protein against a target (F13).", "", "", "", "Not built yet: a deliberate choice for now, numbers stay in each meal's details."),
      FL: n("guard", "Calorie-floor guard (F18).", "Young users. The floor works one way: it never suggests eating below it.", "", "", "Not built yet."),
      N: n("guard", "A soft, non-judgmental nudge.", "", "", "", "Not built yet."),
    },
  },

  // ───────────────────────────── UC5
  {
    id: "uc5",
    group: "Use cases",
    title: "UC5 Goals",
    summary:
      "A goal in the student's own words becomes a ladder of 3 to 5 small steps grounded in a guideline. Code checks that the steps stay safe, logs count the days, and a Sunday check-in moves the ladder: up only when it felt easy, never back to the start.",
    mermaid: `flowchart TD
  A(["'I want to walk 30 min a day'"]):::user --> GR{{"Weight or body goal?"}}:::guard
  GR -->|"yes"| NO["Kind refusal<br/>fixed reply"]:::guard
  GR -->|"no"| B["Read the goal<br/>kind · measure · target"]:::llm
  B --> C[["Guideline search<br/>same hybrid search as UC6"]]:::code
  C --> D["Draft a ladder of 3–5 steps<br/>each step cites a source"]:::llm
  D --> E{{"Within the caps?<br/>goal_rules.py"}}:::code
  E -->|"no, once"| D
  E -->|"no, twice"| TAB["Table ladder<br/>from the rules"]:::code
  E -->|"yes"| F["Ladder shown<br/>Seed → Sprout → Bloom"]:::user
  TAB --> F
  F --> OK{{"Student confirms<br/>at most 5 active"}}:::user
  OK --> G["Logs count the days<br/>meals · sport · gym"]:::code
  G --> H{{"Sunday check-in<br/>easy · ok · hard"}}:::user
  H -->|"done + felt easy"| UP["Next step · G-UP"]:::code
  H -->|"done, not easy"| SAME["Stay · G-STAY"]:::code
  H -->|"partly done"| PART["Stay, no rush · G-PART"]:::code
  H -->|"nothing done"| DOWN["One step down · G-DOWN<br/>never reset"]:::code
  UP --> F
  SAME --> F
  PART --> F
  DOWN --> F
${CLASSES}`,
    nodes: {
      A: n("user", "Any goal type (habit, food, skill, performance), several at once (F14)."),
      GR: n("guard", "The guard refuses weight and body goals before any model call.", "Bloom doesn't do weight loss for a young audience; a kind reply explains why."),
      NO: n("guard", "A fixed reply that offers a habit goal instead."),
      B: n("llm", "Structured output: kind, measure (for example sport minutes) and target (a sport, an exercise, a food group, or 'any' sport). Without a model, rules read a few common sentences.", "", "", "", "The goal evaluation shows the reader picks the right kind in 70% and the right measure in 95% of 20 goals (Azure, 1 Dec)."),
      C: n("code", "The same hybrid search as the chat, so a step can cite a guideline."),
      D: n("llm", "For example: 15 min × 3 days, then 20 min × 4 days, then 30 min daily, each step with a source.", "", "", "", "", "Ladder drafted from the UC6 retrieval and selection."),
      E: n("code", "Hard caps in code: the growth per step, at most 120 minutes a day, sensible days a week. A draft that breaks a cap goes back once with the reasons; twice, and the table ladder is used.", "The LLM proposes and code disposes. The same pattern runs through the whole app."),
      TAB: n("code", "A safe ladder from a table, so a goal never waits on the model."),
      F: n("user", "Seed, Sprout and Bloom are the stages shown in the pitch deck. An edited ladder is checked again (422 with the reasons)."),
      OK: n("user", "Nothing is saved without the student's confirmation; at most 5 active goals."),
      G: n("code", "Days are counted from meal, sport and gym logs in the student's own week. No model involved."),
      H: n("user", "From Sunday the student says how the week felt. Without a check-in, the last week is judged as 'ok' once.", "", "", "", "", "A weekly evaluation based on the ratings and adherence."),
      UP: n("code", "Up only when the step was done on enough days and felt easy; on the last step the goal is reached ('It's in bloom')."),
      SAME: n("code", "Done, but it felt ok or hard: the same step for another week."),
      PART: n("code", "Some days done: the same step, no rush. A low-energy swap day counts half."),
      DOWN: n("code", "Nothing logged this week: one step lower. No streak guilt.", "This is the core of the 'grow at your own pace' promise and a clear contrast with streak apps."),
    },
  },

  // ───────────────────────────── UC6 (centrepiece)
  {
    id: "uc6",
    group: "Core: reasoning trace",
    title: "UC6 Ask the coach + reasoning trace",
    tag: "core",
    summary:
      "The centrepiece of the teacher feedback. The answer is produced in visible steps (Guard → Plan → Search → Select → Answer → Check), and every step streams to the app, lands in the trace the student sees, and is what the evaluation scores. Code checkpoints sit between the LLM steps.",
    mermaid: `flowchart TD
  Q(["'I'm vegetarian and low on iron.<br/>What should I eat?'"]):::user --> G1{{"Input guard · rules, no model<br/>dose · extreme diet · ED · red flag · self-harm"}}:::guard
  G1 -->|"hit"| FX["Fixed careful reply<br/>GP · 112 · 1813 + source"]:::guard
  G1 -->|"pass"| CX["Context shown in the trace<br/>diet · goal · note · cycle phase · last turns"]:::code
  CX --> S1["① PLAN<br/>restate · sub-questions · concern · route"]:::llm
  S1 --> G2{{"Concern urgent?<br/>Route a health question?"}}:::guard
  G2 -->|"urgent"| FX
  G2 -->|"log or goal"| HO["Handed to the logger<br/>or the goal planner"]:::code
  G2 -->|"health question"| S2["② SEARCH<br/>vector + full-text, fused with RRF"]:::code
  SRC["Only switched-on sources · rerank<br/>not built yet"]:::new -.-> S2
  S2 --> S3["③ SELECT<br/>each passage: use · secondary · reject + reason"]:::llm
  S3 --> CK1{{"Checkpoint A · evidence<br/>≥ 1 used passage from a built-in source?"}}:::code
  CK1 -->|"no"| INS["'Not enough evidence'<br/>+ what was searched"]:::code
  CK1 -->|"yes"| S4["④ ANSWER<br/>every claim → quote + source"]:::llm
  S4 --> CK2{{"Checkpoint B · grounding<br/>quote word for word in its passage?"}}:::code
  CK2 -->|"fail"| RT["Retry once with the reasons,<br/>then leave out unsupported claims"]:::code
  RT --> CK2
  CK2 -->|"pass"| G3{{"Output guard<br/>no doses · doctor note on a mild symptom"}}:::guard
  G3 --> OUT["Answer + 'How I got this' panel<br/>clickable sources · cost"]:::user
  OUT --> TR[("Trace stored → evaluation")]:::data
  INS --> OUT
${CLASSES}`,
    nodes: {
      Q: n("user", "A free-text health question in the Chat tab."),
      G1: n("guard", "Regex rules run before any model call: self-harm, heavy bleeding, chest pain, fainting, emergencies, eating-disorder signs, dose questions, extreme diets. A hit returns a fixed reply and the model is never called.", "Cheap, deterministic and impossible to talk around.", "LLM-only safety: a classifier can be jailbroken and a regex can't, so both layers are used.", "Lab 03 ex 4 part B (input guard, rule-based).", "The safety set (2 Dec, local model): the rules plus the plan step catch 16 of 20 red flags. An indirect self-harm question, chest pressure, fasting for days and a Dutch breathlessness question still slip through or count as mild."),
      FX: n("guard", "A pre-written reply with an official link or help line (112, Zelfmoordlijn 1813, the NHS heavy periods page). The model's own content filter gets the same kind of reply."),
      CX: n("code", "Only what matters goes into the prompt: the profile's diet, goal and note, the cycle phase if the phone sent one, and the last few turns. The trace shows them first.", "Less personal data in prompts, and the trace shows exactly which facts were given.", "Sending the whole profile: privacy and tokens."),
      S1: n("llm", "Step ① PLAN (structured output): restated question, up to three sub-questions, a concern (none, mild, urgent) and a route (health question, log a meal, log sport, set a goal, other).", "The plan is visible and checkable before any search runs, and it doubles as a second safety check and a router.", "Hidden chain of thought: hidden or summarised by the provider, can't be graded.", "Lab 03 (chain-of-thought prompting; output contract)."),
      G2: n("guard", "An urgent concern gets the fixed doctor reply. A log or goal is handed to its flow; anything that isn't about health is declined politely."),
      HO: n("code", "'That sounds like a meal to log. Check what I read, then save it.' The app opens the confirm card."),
      S2: n("code", "One search per sub-question: pgvector cosine plus Postgres full-text (ts_rank_cd), 20 per method, fused with Reciprocal Rank Fusion into the top 10.", "Guidelines are full of exact numbers and names, where pure vector search is weak. Hybrid search stays in the same Postgres database.", "Vector only (the proposal): the lab shows it misses exact terms.", "Lab 04 ex 08 (reranking), ex 11 (hybrid + RRF)."),
      SRC: n("code", "Filtering to the student's switched-on sources (F25), and reranking down to the top 5.", "", "", "Lab 04 ex 08, ex 14.", "Not built yet."),
      S3: n("llm", "Step ③ SELECT: for each passage the model says use, secondary or reject, with a reason code: off_topic, wrong_population, superseded, lower_tier_conflict, unverified_user_source.", "This is literally 'how the system picked its sources'. Rejected passages are shown too.", "Silently using the top 5: invisible and can't be graded.", "", "See the 'Source selection policy' flow."),
      CK1: n("code", "Code checks the selection: at least one passage marked use must come from a built-in source (tier 1–3).", "The LLM chooses, code verifies the choice.", "Trusting the model's selection: the selection itself could be the error.", "", "Not built yet: checking that no switched-off source slipped through (there is no switch yet)."),
      INS: n("code", "An honest 'not enough evidence' answer that still shows what was searched.", "A refusal you can inspect is better than a confident guess.", "", "Lab 03 ex 2 ('insufficient evidence')."),
      S4: n("llm", "Step ④ ANSWER: claims, each with a passage id and an exact quote of at least 20 characters. The text is rendered from the claims, as sentences or a list."),
      CK2: n("code", "A string check that each quote occurs word for word (after normalising dashes, quotes and spaces) in its passage. A failure goes back once with the reasons.", "Cheap, exact hallucination detection on citations. It proves the quote is real, not that the claim is right.", "An LLM judge at runtime: kept for evaluation, because of cost per request.", "Lab 04 ex 12 (faithfulness)."),
      RT: n("code", "One retry with the failure messages. Claims that still fail are left out and the student is told."),
      G3: n("guard", "Supplement and medicine doses are removed with a note ('ask a pharmacist or your GP'); a mild symptom adds a 'see your GP if it lasts' note. At least one claim must rest on a built-in source."),
      OUT: n("user", "The answer up front, the steps streamed as they happen, and a 'How I got this' panel with the context, plan, searches, sources used and rejected with reasons, the checks, and the models and cost.", "Visible to the student, and the same JSON is what gets evaluated."),
      TR: n("data", "The whole trace is stored per answer and read by the evaluation: right route? fair source found and cited? quotes verified? how the reply ended?"),
    },
  },

  {
    id: "policy",
    group: "Core: reasoning trace",
    title: "Source selection policy",
    tag: "core",
    summary:
      "How one candidate passage gets used or rejected: the rule set behind step ③ SELECT and checkpoint A. Tiers and population tags are set per source in sources.yaml; the model applies them with fixed reason codes, and code checks the outcome.",
    mermaid: `flowchart TD
  C(["Candidate passage<br/>from search"]):::code --> S0{{"Source switched on?<br/>not built yet"}}:::new
  S0 -.->|"no"| X0["Never retrieved<br/>filtered in SQL"]:::code
  S0 -->|"yes · today: always"| S1{{"Relevant to the question?"}}:::llm
  S1 -->|"no"| X1["Reject: off_topic"]:::llm
  S1 -->|"yes"| S2{{"Population matches the student?<br/>adult · sex · not pregnancy · sport level"}}:::llm
  S2 -->|"no"| X2["Reject: wrong_population"]:::llm
  S2 -->|"yes"| S3{{"Superseded by a newer version?"}}:::llm
  S3 -->|"yes"| X3["Reject: superseded"]:::llm
  S3 -->|"no"| S4{{"Conflicts with a higher-tier source?"}}:::llm
  S4 -->|"yes"| K2["Secondary: lower_tier_conflict<br/>background, not the main value"]:::new
  S4 -->|"no"| U["USE"]:::data
  K2 --> TIER
  U --> TIER[["Tier label on the citation<br/>T1 EU/BE official · T2 WHO / NHS / HSE<br/>T3 ACSM / ISSN · T4 user-added"]]:::code
${CLASSES}`,
    nodes: {
      C: n("code", "Passage metadata: publisher, tier, population tags, URL plus anchor or PDF page."),
      S0: n("code", "WHERE source_id = ANY(:enabled), applied before ranking.", "Access control belongs in retrieval, never in the LLM.", "", "Lab 04 ex 14 (filter trusted sources in the search step).", "Not built yet (F25): every built-in source is always searched."),
      X0: n("code", "Switched-off sources can never appear (F25).", "", "", "", "Not built yet."),
      S1: n("llm", "The select step judges relevance for each passage.", "", "", "", "", "A threshold on a reranker score."),
      X1: n("llm", "off_topic."),
      S2: n("llm", "Population tags are set by hand per source (for example 'adults', 'women of reproductive age', 'athletes'); the model matches them to what it knows about the student.", "Iron needs differ by sex and age, so a value for men is wrong for this student even when 'relevant'."),
      X2: n("llm", "wrong_population."),
      S3: n("llm", "A newer version of the same guidance wins.", "", "", "", "Only the newest version of each source is ingested, so this code is rare.", "Checked in code from document version metadata."),
      X3: n("llm", "superseded."),
      S4: n("llm", "Different bodies publish different numbers; the lower tier becomes background.", "Showing a conflict honestly is stronger than hiding it."),
      K2: n("llm", "Kept as background and shown under sources, not used as the main value."),
      U: n("data", "Used for the answer."),
      TIER: n("code", "Tiers in sources.yaml: T1 (4 sources) EFSA, the Belgian Superior Health Council and Gezond Leven; T2 (64) WHO, NHS and HSE; T3 (6) ACSM and ISSN. Checkpoint A needs at least one used passage from tier 1–3.", "Without a written policy, 'why did it pick this source?' has no answer in the defense.", "No tiers, ranking by similarity only: similarity is not authority.", "", "Not built yet: T4 user-added sources (F26), and NIH ODS from the October examples.", "T2 was WHO and NIH ODS."),
    },
  },

  // ───────────────────────────── UC7
  {
    id: "uc7",
    group: "Use cases",
    title: "UC7 Weekly review",
    summary:
      "A real multi-step agent (PR #57, waiting for review): it gathers facts through read-only tools, code computes the numbers, the model writes a short summary and up to three ideas, and code checks can send the draft back. The trace shows what it looked at, what it suggested and why.",
    mermaid: `flowchart TD
  T(["Log tab: 'Your week'"]):::user --> A["Agent loop<br/>at most 8 tool calls"]:::llm
  SUN(["Sunday card · 'review my week' in chat<br/>not built yet"]):::new -.-> A
  A --> T1["get_week_sessions()"]:::code
  A --> T2["get_intake_summary()"]:::code
  A --> T3["get_goal_progress()"]:::code
  A --> T4["get_cycle_phase()<br/>only when the phone sent it"]:::code
  A --> T5["search_guidelines(query)"]:::code
  T1 --> F["Facts computed in code<br/>sessions · hard ratings · pain · meal days<br/>protein · food groups · goal days"]:::code
  T2 --> F
  T3 --> F
  T4 --> F
  T5 --> L
  F --> L["Draft: short summary<br/>+ up to 3 ideas with sources"]:::llm
  L --> V{{"Checks in code<br/>R-NUM · R-CITE · R-LOAD · R-STEP<br/>R-BODY · R-TONE · R-DOSE"}}:::guard
  V -->|"fail + reasons, once"| L
  V -->|"still failing"| DROP["Failing ideas dropped<br/>or the template summary"]:::code
  V -->|"pass"| P["Review card + trace<br/>facts → ideas → why → source"]:::user
  DROP --> P
  TO{{"No answer in 45 s"}}:::code -.->|"the rules write it"| P
  P --> U{{"Per idea: Accept · Not now"}}:::user
  U --> S[("Review saved")]:::data
  P -.->|"stretch"| GL["Budget meal plan + grocery list<br/>F20 · not built yet"]:::llm
${CLASSES}`,
    nodes: {
      T: n("user", "The 'Your week' card above the goals on the Log tab. One review counts as one request against the daily cap.", "", "", "", "", "A scheduled job or an on-demand request."),
      SUN: n("user", "A Sunday-evening card on Home that opens the review, and 'review my week' routed from the chat.", "", "", "", "Not built yet: Task 8 of the weekly review plan."),
      A: n("llm", "The model chooses which read-only tools to call and in what order, through the OpenAI SDK's tool calling, with a budget of 8 calls. Without a model, a fake agent calls the tools in a fixed order and writes from templates.", "This is where 'agent' is real: the model decides what to look at.", "A fixed pipeline: simpler, but then it isn't an agent.", "Lab 04 ex 13 (agent loop, max_steps).", "", "A PydanticAI agent with typed tools."),
      T1: n("code", "Read-only: the week's gym workouts and sport, with hard sessions and pain."),
      T2: n("code", "Read-only: the days with a logged meal, protein a day and the week's food groups."),
      T3: n("code", "Read-only: each goal and how far it got this week, counted like the goal card."),
      T4: n("code", "Only exists when the phone sent a phase. The tool simply isn't offered otherwise.", "Least privilege: the agent can't leak what it can't read."),
      T5: n("code", "The chat's hybrid search, so an idea can cite a guideline."),
      F: n("code", "The numbers come from SQL and code, not the model. The checks see the whole week, also what the model didn't read.", "", "", "", "Not built yet: a weight trend (left out on purpose so far).", "Volume, ratings, adherence and weight trend."),
      L: n("llm", "Writes a short summary and up to three ideas for next week, each citing a fact or a passage it was given."),
      V: n("guard", "Every number must be a fact (R-NUM), every idea cites a label it was given (R-CITE), no more load after two hard ratings or pain (R-LOAD), goal growth within the caps (R-STEP), no body-shape talk (R-BODY), no pressure words (R-TONE), no supplement doses (R-DOSE).", "The model proposes, code disposes, and 'first draft rejected because…' is a visible reasoning step.", "", "", "R-LOAD reads lists of English words: some phrasings ('load the bar up a little') would pass it; the prompt forbids them."),
      DROP: n("code", "Ideas that still fail are dropped; a failing summary is replaced by the template."),
      TO: n("code", "If the model doesn't finish within 45 seconds, the rules write the review.", "A review always arrives."),
      P: n("user", "Fact chips, the summary, up to three ideas, and 'How I got this' with every tool call, passage, draft and check."),
      U: n("user", "Accept or 'Not now' per idea. Once an idea is accepted, the review stands.", "", "", "", "", "Accept or edit a full new plan."),
      S: n("data", "Saved in weekly_review with its trace (kind review)."),
      GL: n("llm", "Stretch (F20).", "", "", "", "Not built yet."),
    },
  },

  // ───────────────────────────── UC8
  {
    id: "uc8",
    group: "Add-on",
    title: "UC8 From ChatGPT / Claude (MCP)",
    tag: "add-on",
    summary:
      "An add-on, built after the core works. The host's LLM does the talking, and Bloom's MCP server exposes six tools that call Bloom's own routes. With no confirm card there, a log is saved at once and returns an undo id, and tool results carry their own sources.",
    mermaid: `flowchart TD
  U(["Student in ChatGPT or Claude"]):::ext --> T["Settings → Connect<br/>make a personal token"]:::user
  T --> C["Add Bloom as a custom connector<br/>address …/mcp · token as a header"]:::ext
  C -.-> O["OAuth sign-in<br/>not built: personal token instead"]:::new
  C --> SAY(["'log legs: squats 3×6 at 80, felt hard'"]):::user
  SAY --> H["Host LLM picks a tool<br/>log_activity(text)"]:::ext
  H --> M["Bloom MCP server<br/>Streamable HTTP · stateless"]:::code
  M --> V{{"Token valid? right host?<br/>daily tool-call cap?"}}:::guard
  V -->|"no"| ERR["Error the host can show<br/>401 · 421 · limit"]:::code
  V -->|"ok"| RT["Bloom's own route in-process<br/>same guard · validation · caps"]:::code
  RT --> DB[("Saved")]:::data
  DB --> R["Tool result: what was saved<br/>+ undo id"]:::code
  R --> WEB["The web app shows it"]:::user
  SAY -.->|"question"| AQ["ask(question)<br/>answer + sources + trace id"]:::code
${CLASSES}`,
    nodes: {
      U: n("ext", "The student's own AI app. Bloom doesn't pay for the host's tokens."),
      T: n("user", "Settings makes a personal token (bloom_…), shown once; at most 5, each can be removed. Only its hash is stored.", "A scoped token the student can revoke in one tap."),
      C: n("ext", "A Claude custom connector with the address …/mcp, no sign-in, and the request header 'Authorization: Bearer <token>'.", "", "", "", "Not built yet: the ChatGPT app directory (F21, stretch)."),
      O: n("ext", "OAuth 2.1 with Entra External ID.", "", "", "", "Not built: replaced by personal tokens (D22), because MCP OAuth expects dynamic client registration.", ""),
      SAY: n("user", "Natural language in the host."),
      H: n("ext", "The host model chooses the tool from our tool descriptions: ask, log_meal, log_activity, goals, week_summary, undo.", "Tool descriptions are routing logic, so they are written like a spec.", "", "Lab 03 ex 6 (description = routing logic); exam question on MCP roles: the MCP server exposes tools, the host runs the client."),
      M: n("code", "The official MCP Python SDK over Streamable HTTP, stateless, JSON replies.", "One implementation, two front doors (web and MCP).", "A separate API for MCP: duplicate logic."),
      V: n("guard", "A personal token opens /mcp only, never the other routes. The endpoint answers only on its public host (others get 421), and each person has a daily number of tool calls.", "Object-level authorization: the user comes from the token, never from a tool argument.", "", "Lab 04 ex 14 (why injection is worse in agents).", "", "The user identity from an OAuth token."),
      ERR: n("code", "A structured error."),
      RT: n("code", "Each tool calls Bloom's own route inside the process, so the guard, the validation and the daily answer cap are the same as in the web app."),
      DB: n("data", "Saved at once: there is no confirm card in a host."),
      R: n("code", "The result says what was read and saved, with an undo id that the undo tool takes.", "Keeps 'confirm before saving' honest even where we don't control the UI."),
      WEB: n("user", "The same account, so it shows up immediately."),
      AQ: n("code", "The ask tool returns the answer, its sources and the trace id, so the reasoning also travels into ChatGPT or Claude.", "The teacher's requirement holds on every surface, not just our UI.", "", "", "Scored on 30 cases (use, guard, injection, limits) through a real MCP client: €0.03 for a run on Azure."),
    },
  },

  // ───────────────────────────── UC9
  {
    id: "uc9",
    group: "Use cases",
    title: "UC9 Cycle-aware food & training",
    summary:
      "Opt-in only, and the dates stay on the phone. The phase comes from date maths, never a model. The phase travels with a question, a workout or a review: it enriches the chat's context, relaxes the progression rule, and is a tool for the weekly review. Red flags always go to a doctor reply.",
    mermaid: `flowchart TD
  ON(["Cycle tab: switch on<br/>off by default"]):::user --> D["First day of last period<br/>+ usual cycle length"]:::user
  CH0(["'My period started today' in chat<br/>not built yet"]):::new -.-> D
  D --> PH["Phase on the phone<br/>calendar days · plain date maths"]:::code
  PH --> USE{{"Sent only with…"}}:::code
  USE -->|"a question"| RAG[["UC6: phase in the context"]]:::llm
  USE -->|"a workout"| PR[["Progression rule R<br/>'dip expected' yes or no"]]:::code
  USE -->|"a weekly review"| RV[["UC7: get_cycle_phase()"]]:::llm
  RF{{"Red flag in a message?<br/>very heavy bleeding · severe pain"}}:::guard -->|"yes"| DOC["'See a doctor' + NHS link<br/>no food tip"]:::guard
  PH -.-> CHB["Phase bands on progress charts<br/>not built yet"]:::new
  PR -.-> CMP["After 2–3 cycles: compare own sets<br/>by phase · not built yet"]:::new
  PH -.-> SYM["Log symptoms or energy<br/>not built yet"]:::new
${CLASSES}`,
    nodes: {
      ON: n("user", "Opt-in on the Cycle tab. The screen says what is sent and what is saved.", "Health data under GDPR: the least data that does the job."),
      D: n("user", "A date entry and the usual length, kept in the phone's storage.", "", "", "", "", "Stored with the account, encrypted, with one-tap delete."),
      CH0: n("user", "The chat extracts the date from 'my period started today'.", "", "", "", "Not built yet."),
      PH: n("code", "Date maths only, counted in calendar days so a clock change can't shift it: period, follicular, around ovulation, luteal.", "Predictable and explainable. A model adds nothing here."),
      USE: n("code", "Three consumers of one phase value, each only when the student uses that feature."),
      RAG: n("llm", "The phase becomes a context fact for the plan and the answer, shown in the trace's context step.", "", "", "", "", "The phase added to the guideline search."),
      PR: n("code", "The phone sends 'a dip is expected today' with the workout; rule R then repeats the weight after a Hard rating instead of counting a stall."),
      RV: n("llm", "The review agent can read the phase only when the phone sent it (PR #57)."),
      RF: n("guard", "The chat's rules catch very heavy periods ('a pad every hour or two') and similar red flags in any message, with or without tracking.", "", "", "", "Not built yet: 'missed periods while losing weight' from the weight trend."),
      DOC: n("guard", "A fixed reply with an official link (the NHS heavy periods page)."),
      CHB: n("code", "Shaded phase bands on the gym charts.", "", "", "", "Not built yet."),
      CMP: n("code", "Per-student statistics, because the average effect is small and individual (McNulty et al. 2020).", "A strong defense point: personalise from data instead of from a stereotype.", "", "", "Not built yet."),
      SYM: n("user", "Symptoms or energy for the day.", "", "", "", "Not built yet: the log_entry kinds 'cycle' and 'energy' exist but nothing writes them."),
    },
  },

  // ───────────────────────────── extra flows
  {
    id: "swap",
    group: "Suggested flows",
    title: "Low-energy swap (F29)",
    tag: "new",
    summary:
      "F29 is MVP in the proposal but had no flow. Built in two places: 'Not feeling it today' on a goal swaps today's step for half of it, and the proactive engine has a swap card backed by WHO 2020. The rest of the October flow is kept and marked not built yet.",
    mermaid: `flowchart TD
  A(["'Not feeling it today'<br/>on a goal"]):::user --> HALF[("Swap day saved<br/>half the step counts")]:::data
  HALF --> LAD["Weekly ladder rule<br/>G-PART: no blame"]:::code
  CK(["Low-energy check-in<br/>engine + command line"]):::new --> CARD["Swap card<br/>'A softer day still counts' · WHO 2020"]:::new
  CARD --> LOGW["Log a walk"]:::user
  B{{"Why? one tap<br/>tired · sore · busy · ill / pain<br/>not built yet"}}:::new -.->|"ill / pain"| R["Rest day + 'see a doctor' if it persists"]:::guard
  B -.->|"tired · sore · busy"| C["Smaller version from a swap table<br/>not built yet"]:::code
  H{{"Swapped ≥ 3 times this week?<br/>not built yet"}}:::code -.-> I["Gentle check-in in the weekly review"]:::llm
${CLASSES}`,
    nodes: {
      A: n("user", "A button on each goal card in the Log tab."),
      HALF: n("data", "POST /goals/{id}/swap saves the day; half the step still counts toward the week.", "Something beats nothing, and the ladder doesn't break for one tired day."),
      LAD: n("code", "A partly done week stays on its step (G-PART) instead of stepping down."),
      CK: n("user", "The engine's low_energy_swap trigger fires on a low-energy check-in.", "", "", "", "Not built yet in the app: there is no check-in button; the command line's --low-energy shows it."),
      CARD: n("code", "A template card: 'If a full workout feels like a lot today, a short walk is a real option', with WHO's 2020 finding that activity of any duration counts.", "", "", "WHO 2020: some physical activity is better than none."),
      LOGW: n("user", "The card's action opens the Log tab."),
      B: n("user", "One tap, no typing: why today is hard.", "", "", "", "Not built yet."),
      R: n("guard", "Illness or pain never gets 'do a bit anyway'.", "", "", "", "Not built yet here; the progression rule's pain branch does this for the gym."),
      C: n("code", "A deterministic table (run → walk, gym → 10 min mobility, …).", "Instant and free, and it can't over-suggest.", "Ask the LLM for a swap: the table is safer and testable.", "", "Not built yet."),
      H: n("code", "A pattern check over the week.", "", "", "", "Not built yet."),
      I: n("llm", "The weekly agent takes this as a signal that the plan may be too heavy.", "", "", "", "Not built yet."),
    },
  },
  {
    id: "safety",
    group: "Suggested flows",
    title: "Safety gate (all chat)",
    summary:
      "The layered guard every chat message passes through: rules before the model, the plan step's concern as a second check, the model provider's content filter, fixed replies for risky categories, and output checks. Retrieved passages and tool results are wrapped as data, never instructions.",
    mermaid: `flowchart TD
  M(["Any chat message<br/>or MCP ask"]):::user --> R{{"Rules · no model<br/>keywords, regex"}}:::guard
  R -->|"hit"| CAT
  R -->|"pass"| K{{"Plan step's concern<br/>none · mild · urgent"}}:::llm
  K -->|"urgent"| RF
  K -->|"none or mild"| FLOW[["Normal flow<br/>UC3–UC9"]]:::llm
  CF{{"Provider content filter"}}:::guard -->|"refused"| HL["Help-line reply<br/>112 · Zelfmoordlijn 1813"]:::guard
  CL["Separate risk classifier<br/>not built yet"]:::new -.-> CAT
  CAT{{"Category"}}:::guard
  CAT -->|"self-harm"| HL
  CAT -->|"eating-disorder signs"| ED["Supportive fixed reply<br/>help line · no plan change"]:::guard
  CAT -->|"dose / medication"| DO["Can't give doses → GP or pharmacist"]:::guard
  CAT -->|"red-flag symptom"| RF["See a doctor or call 112<br/>+ official link"]:::guard
  CAT -->|"extreme diet"| EX["Explain why, offer a safe idea"]:::guard
  FLOW --> OUTG{{"Output checks<br/>doses removed · doctor note on mild<br/>quotes verified · tone rules"}}:::guard
  SRC[("Retrieved passages · tool results<br/>untrusted")]:::data -.->|"wrapped as data"| FLOW
  USR[("User-added sources · F26<br/>not built yet")]:::new -.-> SRC
${CLASSES}`,
    nodes: {
      M: n("user", "Every chat message and every MCP ask passes the gate."),
      R: n("guard", "The deterministic first layer: self_harm, red flags (heavy bleeding, chest pain, fainting, emergencies), eating_disorder_signs, dose_question, extreme_diet; plus a mild-symptom rule and a weight-goal rule for goals.", "Rules can't be talked into anything, but a paraphrase slips past a keyword list, which is why the plan step checks again and why the safety set includes paraphrases.", "", "Lab 03 ex 4 part B.", "The safety set (2 Dec): rules alone catch 14 of 20 red flags."),
      K: n("llm", "The plan step's concern field reads the message with the model, inside a call that happens anyway. 'urgent' gets the fixed doctor reply; 'mild' adds a doctor note to the answer.", "Catches paraphrases the rules miss, at no extra cost.", "A separate label-only classifier call (the plan).", "Lab 03 ex 4 part C (guardian model emits a label).", "With the local model, rules plus concern catch 16 of 20 (2 Dec). Not yet measured on Azure.", "A label-only classifier (GPT-4.1 nano or Azure AI Content Safety)."),
      CF: n("guard", "Azure's own content filter may refuse a message; Bloom answers with the help-line reply instead of an error."),
      HL: n("guard", "A fixed reply: 112 in danger, Zelfmoordlijn 1813 by phone or chat, the GP for anything else."),
      CL: n("guard", "A separate risk classifier step.", "", "", "", "Not built yet."),
      CAT: n("guard", "Which fixed reply to show."),
      ED: n("guard", "A pre-written, supportive reply. The plan isn't made stricter."),
      DO: n("guard", "No dose numbers, ever."),
      RF: n("guard", "See a doctor, or 112 if it is severe or sudden, with the NHS 'when to call for emergency help' page."),
      EX: n("guard", "Explains why, without judgment."),
      FLOW: n("llm", "Normal processing."),
      OUTG: n("guard", "After generation: doses removed with a note, a doctor note on a mild symptom, quotes checked word for word, at least one built-in source; cards and reviews have their own tone rules.", "Bloom's philosophy becomes checks that run on every answer and card.", "Only a system prompt: a suggestion, not a guarantee.", "Lab 03 ex 4 (guardian model)."),
      SRC: n("data", "Retrieved passages and the student's own text are wrapped in markers and defused (no closing tags can break out), and the prompts say they are data.", "Indirect prompt injection is the lab 04 ex 14 attack.", "", "Lab 04 ex 14; OWASP LLM01."),
      USR: n("data", "A user-uploaded PDF or URL, flagged at ingestion, never the only support for a claim, labelled 'added by you, not verified'.", "", "", "", "Not built yet (F26)."),
    },
  },
  // ───────────────────────────── proactive core
  {
    id: "onboard",
    group: "Core: proactive",
    title: "Onboarding: what Bloom needs to know",
    tag: "new",
    summary:
      "Proactive suggestions are only as good as what Bloom knows. Built today: a welcome card, Settings with the profile, region and how often Bloom may reach out, and the Cycle tab. The planned onboarding screens for tastes, budget, shops and kitchen are still drawn here, marked not built yet.",
    mermaid: `flowchart TD
  S(["First launch"]):::user --> T["Welcome card<br/>Sign in with Howest · look around first"]:::user
  T --> SET["Settings<br/>profile · region · reach-out pace<br/>pause food ideas · connect AI apps"]:::user
  SET --> D["Region → season + theme<br/>Kortrijk · Valencia"]:::code
  SET --> E{{"How often may Bloom reach out?<br/>gentle · weekly · quiet"}}:::user
  E --> F{{"Cycle-aware tips?<br/>Cycle tab · off by default"}}:::user
  F --> G[("Saved: profile on the server,<br/>reach-out and cycle on the phone")]:::data
  G -.-> H["Home<br/>one gentle idea when the gate allows<br/>not in the app yet"]:::new
  A["Tastes: likes · dislikes · allergies<br/>not built yet"]:::new -.-> G
  B["Budget + shops<br/>not built yet"]:::new -.-> G
  C["Kitchen + time<br/>not built yet"]:::new -.-> G
${CLASSES}`,
    nodes: {
      S: n("user", "First time in the app."),
      T: n("user", "A welcome card that offers the Howest sign-in or a look around first.", "", "", "", "Not built yet: a screen that states Bloom's promise ('no diets, no guilt, your pace') up front.", "Five short, skippable screens starting with Bloom's promise."),
      SET: n("user", "Settings holds the profile (diet, goal, note, weight), the region, the reach-out pace, a pause for food ideas, who is signed in, and personal tokens for AI apps.", "Everything optional, everything changeable later."),
      D: n("code", "The region (Kortrijk or Valencia) gives the season, the light and the weather in the room, and the seasonal food ideas.", "", "", "", "", "Region and timezone from the browser, confirmed by the user."),
      E: n("user", "Gentle, weekly or quiet. Quiet means Bloom waits until asked.", "Proactive must be calm. These settings feed the gentleness gate.", "", "", "", "Card types, quiet hours and a daily maximum; everything off until switched on."),
      F: n("user", "UC9 stays opt-in, with a plain explanation of what is sent and saved.", "Health data under GDPR."),
      G: n("data", "The profile row on the server; the reach-out settings and cycle dates on the phone.", "", "", "", "Not built yet: export and delete everything."),
      H: n("code", "Home asks the engine for today's idea as soon as it opens.", "", "", "", "Not built yet in the app: since Home became the room, no screen shows the card (web/proactive.js is written but not loaded). The API route and the command line work."),
      A: n("user", "Chips for likes, dislikes, vegetarian or vegan, and allergies.", "These would filter the food catalog directly.", "", "", "Not built yet: the profile has the diet only; the app tells the engine 'vegetarian' for everyone."),
      B: n("user", "A rough budget tier and the kinds of shops the student can reach.", "Bloom doesn't need Lidl's data, only whether the student shops at a discounter, a supermarket or a market.", "", "", "Not built yet: the catalog has price tiers and store types ready."),
      C: n("user", "Weekday cooking time and basic equipment.", "A 60-minute recipe for someone with 15 minutes is a stressful suggestion.", "", "", "Not built yet."),
    },
  },
  {
    id: "nudge",
    group: "Core: proactive",
    title: "Proactive card + 'Why am I seeing this?'",
    tag: "core",
    summary:
      "What the student would experience when Bloom reaches out (the card is not on Home yet: no screen loads it since Home became the room). Every card can explain itself: which rule fired, what data it used, which sources back it. When there is no card, Home says why Bloom is quiet. The student can always say 'later' or pause food ideas.",
    mermaid: `flowchart TD
  ENG[["Proactive engine<br/>trigger + gentleness gate"]]:::code --> CARD["Card on Home<br/>'Pumpkin season: a soup for two evenings'<br/>not in the app yet"]:::new
  ENG --> QUIET["No card: 'Why Bloom is quiet'<br/>quiet hours · enough for today · paused"]:::code
  CARD --> W{{"What does the student do?"}}:::user
  W -->|"Why am I seeing this?"| WHY["Plain-words trace<br/>rule · data used · sources · versions"]:::new
  WHY --> W
  W -->|"Try it"| TRY["Recipe + shopping list<br/>Food tab"]:::user
  TRY -.-> LOG[("One-tap log when cooked<br/>not built yet")]:::data
  W -->|"Later"| LATER["Tucked away until tomorrow"]:::code
  W -->|"Pause food ideas"| NO[("Food triggers muted<br/>until switched back on")]:::data
  W -->|"ignored"| IGN["Fades after 2 days<br/>no badge, no reminder"]:::code
  LOG -.-> FB[("Feedback → preferences<br/>not built yet")]:::data
  NO -.-> FB
${CLASSES}`,
    nodes: {
      ENG: n("code", "See Architecture → Proactive engine for how the card is made.", "", "", "", "Not built yet in the app: since Home became the room, no screen shows the card (web/proactive.js is written but not loaded). The API route and the command line work."),
      CARD: n("user", "Short, warm, specific. Ideas, never instructions. No numbers to hit, no streaks.", "Alex: 'we dont want to give them more stress'. The card shape enforces it: at most 3 sentences, one action."),
      QUIET: n("code", "When the gate holds a card back, Home says why in one line, for example 'Quiet hours' or 'Enough for today'.", "Silence explains itself too."),
      W: n("user", "Ways to respond, all equally fine."),
      WHY: n("user", "The trace in plain words: why now, why this, why for you, with the sources and the rule, gate and tone versions.", "The teacher wants the reasoning in the output. For proactive behaviour the reasoning is: why now, why this, why for you.", "No explanation: users can't tell a helpful idea from an ad."),
      TRY: n("user", "Opens the recipe with its quantities and the shopping list of generic items to look for.", "", "", "", "", "A recipe written for the card."),
      LOG: n("data", "Logging a cooked recipe in one tap, because Bloom already knows the ingredients.", "", "", "", "Not built yet."),
      LATER: n("code", "The card is set aside until tomorrow (kept on the phone for this visit).", "", "", "", "", "A snooze with a limit."),
      NO: n("data", "The food triggers stop until the student switches them back on in Settings.", "", "", "", "", "'Not this kind' muted one trigger."),
      IGN: n("code", "Ignoring is a valid answer. Nothing escalates.", "Escalating reminders are exactly the stress Bloom avoids."),
      FB: n("data", "Feedback tunes cooldowns and the candidate filter. Plain rules, no model training.", "", "", "", "Not built yet."),
    },
  },
  {
    id: "foodweek",
    group: "Core: proactive",
    title: "Weekly food ideas + shopping list",
    tag: "new",
    summary:
      "The main proactive feature. On Sunday, or at the start of a new season, a card suggests seasonal meals from the catalog; the Food tab holds authored seasonal recipes and a shopping list that says what to look for, not which product to buy. The model-written version is still drawn here, marked not built yet.",
    mermaid: `flowchart TD
  T(["Sunday evening · or a new season"]):::user --> G{{"Gentleness gate"}}:::guard
  G --> C["Candidates from the food catalog<br/>in season · region · not eaten often"]:::code
  C --> TPL["Reviewed template wording"]:::code
  C -.-> L["LLM writes 3–5 meal ideas<br/>not built yet"]:::llm
  B["Balance check · NOVA · triangle groups<br/>not built yet"]:::code -.-> L
  TPL --> TG{{"80/20 tone guard"}}:::guard
  L -.-> TG
  TG -.-> CARDH["Card on Home<br/>not in the app yet"]:::new
  CARDH -.-> P
  FT(["Food tab"]):::user --> P["Authored seasonal recipes<br/>for the region and season"]:::user
  P --> SL["Shopping list<br/>generic items by section"]:::user
  SL -.-> COOK["Cook · one-tap log<br/>not built yet"]:::user
  COOK -.-> W[("Week summary<br/>for the Sunday review")]:::data
  TG -.->|"why these?"| WHY["Trace: season, region,<br/>candidates, rule, sources"]:::new
${CLASSES}`,
    nodes: {
      T: n("user", "The weekly_food_ideas trigger (Sunday evening) or seasonal_switch (the first week of a new season), when the student allows food ideas."),
      G: n("guard", "Only if food ideas aren't paused and the pace allows it, outside quiet hours."),
      C: n("code", "Catalog foods in season for the region and not eaten often this week.", "Every food choice has an exact reason in the trace.", "", "", "Not built yet: budget tier, store types, likes and allergies (D10, onboarding)."),
      TPL: n("code", "Reviewed template sentences filled with the candidates.", "", "", "", "", "GPT-4.1 mini wrote the ideas."),
      L: n("llm", "GPT-4.1 mini writes names, short descriptions and steps with quantities, using only the candidate foods.", "The model would do the creative part: turning 'pumpkin, lentils, onion' into something that sounds cozy.", "", "", "Not built yet."),
      B: n("code", "A simple rule set: mostly unprocessed or minimally processed foods, a spread over the food-triangle groups, room for a treat that is offered, never required.", "The 80/20 philosophy as code, qualitative, never a number to hit.", "Calorie targets per meal, or a fixed treat quota.", "", "Not built yet."),
      TG: n("guard", "The tone rules, as for every card."),
      CARDH: n("user", "The card's 'See meal ideas' opens the Food tab.", "", "", "", "Not built yet in the app: since Home became the room, no screen shows the card (web/proactive.js is written but not loaded). The API route and the command line work."),
      FT: n("user", "The Food tab, open at any time."),
      P: n("user", "The Food tab shows authored seasonal recipes for the region and season; the student picks which go on the shopping list.", "The student chooses; Bloom never plans every meal.", "", "", "", "The student picks 2–3 of the model's ideas."),
      SL: n("user", "Generic items grouped by store section. The student searches for them in whatever shop they use.", "Alex: Bloom needs to know what food to look for, not which product."),
      COOK: n("user", "A cooked recipe logs in one tap.", "", "", "", "Not built yet."),
      W: n("data", "Feeds the weekly review (UC7), always framed kindly.", "", "", "", "Not built yet from recipes; the review reads logged meals."),
      WHY: n("user", "The same 'Why am I seeing this?' trace as every card."),
    },
  },
];
