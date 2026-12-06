// Bloom flows viewer: renders Mermaid diagrams, wires node clicks to the detail panel,
// and builds the decisions, audit, trace mock and plan views from flows.js / arch.js / audit.js data.

const WHO = {
  user: ["User", "#3B6FD8"], code: ["Plain code", "#5F6368"], llm: ["LLM", "#8E44C9"],
  guard: ["Guard", "#C5221F"], data: ["Data", "#188038"], ext: ["External", "#B06000"], addon: ["Add-on", "#9AA0A6"],
};
const SETS = { flows: FLOWS, archv: ARCH_VIEWS };
const ALL = [...FLOWS, ...ARCH_VIEWS];
const setOf = (id) => (FLOWS.some((f) => f.id === id) ? "flows" : "archv");

mermaid.initialize({
  startOnLoad: false,
  securityLevel: "strict",
  theme: "base",
  themeVariables: {
    fontFamily: "Inter, system-ui, sans-serif",
    fontSize: "14px",
    lineColor: "#7A877A",
    primaryColor: "#F1F3F4",
    primaryBorderColor: "#5F6368",
    primaryTextColor: "#202124",
    edgeLabelBackground: "#FFFFFF",
    actorBkg: "#E3F1E7",
    actorBorder: "#2F7D4F",
    signalColor: "#3A473A",
    noteBkgColor: "#FFF8E1",
  },
  flowchart: { htmlLabels: true, curve: "basis", useMaxWidth: false, nodeSpacing: 30, rankSpacing: 40, padding: 12, wrappingWidth: 260 },
  sequence: { useMaxWidth: false, mirrorActors: false, actorMargin: 40 },
  er: { useMaxWidth: false },
});

const $ = (s, el = document) => el.querySelector(s);
const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  for (const k of kids.flat()) if (k != null) e.append(k.nodeType ? k : document.createTextNode(k));
  return e;
};

let current = null;
let listed = null;
let zoom = 1;
let renderSeq = 0;

// ───────── tabs
const showView = (id) => {
  const section = SETS[id] ? "flows" : id;
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("on", v.id === section));
  document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("on", b.dataset.view === id));
  if (SETS[id]) {
    if (!current || setOf(current.id) !== id) openFlow(SETS[id][0].id);
    else history.replaceState(null, "", `#${current.id}`);
  } else history.replaceState(null, "", `#${id}`);
};
document.querySelectorAll("#tabs button").forEach((b) => b.addEventListener("click", () => showView(b.dataset.view)));

// ───────── diagram list (user flows or architecture views)
function buildList(setName) {
  if (listed === setName) return;
  listed = setName;
  const list = $("#flowList");
  list.replaceChildren();
  const items = SETS[setName];
  for (const g of [...new Set(items.map((f) => f.group))]) {
    list.append(el("h3", {}, g));
    for (const f of items.filter((x) => x.group === g)) {
      list.append(el("button", { "data-flow": f.id, onclick: () => openFlow(f.id) },
        el("span", {}, f.title), f.tag ? el("span", { class: `pill ${f.tag}` }, f.tag) : null));
    }
  }
}

// Flowchart nodes render as g#flowchart-<id>-<n>. ER entities render as g#entity-<id without underscores>-<uuid>.
const nodeIdOf = (g, nodes = {}) => {
  const id = g.id || "";
  const fc = id.match(/^flowchart-(.+)-\d+$/);
  if (fc) return fc[1];
  const er = id.match(/^entity-([A-Za-z0-9]+)-/);
  if (er) return Object.keys(nodes).find((k) => k.replace(/_/g, "") === er[1]) || er[1];
  return g.dataset.id || null;
};

const emptyDetail = (f) => f.notes
  ? [el("h4", {}, "Step by step"), el("ol", { class: "notes" }, f.notes.map((t) => el("li", {}, t)))]
  : [el("p", { class: "empty" }, "Click any box in the diagram to see what it does in the built app, what was planned in October when that differs, why it's designed this way, the alternative it beat, the course link, the cost and its known limits.")];

async function openFlow(id) {
  const f = ALL.find((x) => x.id === id);
  if (!f) return;
  current = f;
  const setName = setOf(id);
  buildList(setName);
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("on", v.id === "flows"));
  document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("on", b.dataset.view === setName));
  document.querySelectorAll("#flowList button").forEach((b) => b.classList.toggle("on", b.dataset.flow === id));
  $("#flowTitle").textContent = f.title;
  $("#flowSummary").textContent = f.summary;
  $("#detail").replaceChildren(...emptyDetail(f));
  setFilter("");
  const seq = ++renderSeq;
  const { svg } = await mermaid.render(`d${seq}`, f.mermaid);
  if (seq !== renderSeq) return;
  const dia = $("#dia");
  dia.innerHTML = svg;
  const s = dia.querySelector("svg");
  s.dataset.w = s.viewBox.baseVal.width;
  s.dataset.h = s.viewBox.baseVal.height;
  fitZoom();
  for (const g of dia.querySelectorAll("g.node, g[id^='entity-']")) {
    const nid = nodeIdOf(g, f.nodes);
    const info = f.nodes[nid];
    g.classList.add("clk");
    if (info) g.dataset.who = info.who;
    g.addEventListener("click", () => selectNode(g, nid));
  }
  history.replaceState(null, "", `#${id}`);
}

function selectNode(g, nid) {
  document.querySelectorAll("#dia g.clk.sel").forEach((x) => x.classList.remove("sel"));
  g.classList.add("sel");
  const info = current.nodes[nid];
  const d = $("#detail");
  const lab = g.querySelector(".nodeLabel");
  const label = lab ? lab.innerText.trim().replace(/\s+/g, " ") : nid;
  if (!info) { d.replaceChildren(el("h4", {}, label), el("p", { class: "empty" }, "No notes for this step yet.")); return; }
  const [whoName, color] = WHO[info.who];
  const field = (name, text, cls = "") => text ? el("div", { class: `field ${cls}` }, el("b", {}, name), text) : null;
  d.replaceChildren(...[
    el("span", { class: "who", style: `background:${color}` }, whoName),
    el("h4", {}, label),
    el("div", { style: "height:8px" }),
    field("What happens", info.does),
    field("Planned in October", info.was, "was"),
    field("Why this design", info.why),
    field("Alternative considered", info.alt),
    field("Course link", info.course, "course"),
    field("Cost", info.cost, "cost"),
    field("Known limit", info.open, "open"),
  ].filter(Boolean));
}

// ───────── highlight + zoom
function setFilter(who) {
  document.querySelectorAll(".toolbar [data-filter]").forEach((b) => b.classList.toggle("on", b.dataset.filter === who));
  const c = $("#canvas");
  c.classList.toggle("filtering", !!who);
  document.querySelectorAll("#dia g.clk").forEach((g) => g.classList.toggle("hit", g.dataset.who === who));
}
document.querySelectorAll(".toolbar [data-filter]").forEach((b) => b.addEventListener("click", () => setFilter(b.dataset.filter)));

function applyZoom() {
  const s = $("#dia svg");
  if (!s) return;
  s.setAttribute("width", Math.round(s.dataset.w * zoom));
  s.setAttribute("height", Math.round(s.dataset.h * zoom));
  s.style.maxWidth = "none";
}
function fitZoom() {
  const s = $("#dia svg");
  if (!s) return;
  const avail = $("#canvas").clientWidth - 40;
  zoom = Math.min(1, Math.max(0.72, avail / s.dataset.w));
  applyZoom();
}
$("#zoomIn").onclick = () => { zoom = Math.min(2.5, zoom * 1.2); applyZoom(); };
$("#zoomOut").onclick = () => { zoom = Math.max(0.3, zoom / 1.2); applyZoom(); };
$("#zoomFit").onclick = fitZoom;
window.addEventListener("resize", () => { if ($("#flows").classList.contains("on")) fitZoom(); });

// ───────── decisions + cost
(function buildDecisions() {
  const page = $("#decisionsPage");
  const label = { built: "Built as planned", changed: "Built differently", notbuilt: "Not built" };
  page.append(
    el("h2", {}, "Decisions log"),
    el("p", { class: "lead" }, "Every architecture choice, as planned in October and as built by 2 December, with its reason, the alternative it beat, its cost and the course material behind it. 'Built differently' says what changed and why; those changes are the most useful part for the report and the defense."),
  );
  const bar = el("div", { class: "counts" });
  const cards = el("div");
  const filt = (st) => {
    bar.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.st === st));
    cards.querySelectorAll(".card").forEach((cd) => (cd.style.display = !st || cd.dataset.st === st ? "" : "none"));
  };
  const count = (st) => DECISIONS.filter((d) => d.status === st).length;
  for (const [st, text] of [["", `All ${DECISIONS.length}`], ["built", `As planned ${count("built")}`], ["changed", `Differently ${count("changed")}`], ["notbuilt", `Not built ${count("notbuilt")}`]]) {
    bar.append(el("button", { "data-st": st, onclick: () => filt(st) }, text));
  }
  for (const d of DECISIONS) {
    const view = ALL.find((v) => v.id === d.view);
    cards.append(el("div", { class: "card", "data-st": d.status },
      el("div", { class: "top" }, el("span", { class: `st ${d.status}` }, label[d.status]), el("h3", {}, `${d.id} · ${d.title}`)),
      d.planned ? el("div", { class: "field was", style: "margin-top:10px" }, el("b", {}, "Planned in October"), d.planned) : null,
      el("div", { class: "field built", style: "margin-top:10px" }, el("b", {}, d.status === "notbuilt" ? "Where it stands" : "What we built"), d.built),
      el("div", { class: "grid3" },
        el("div", {}, el("b", {}, "Why"), d.why),
        el("div", {}, el("b", {}, "Alternative it beat"), d.alt),
        el("div", {}, el("b", {}, "Cost · course"), d.cost, d.course ? el("span", { class: "crs" }, d.course) : null)),
      d.open ? el("div", { class: "field open", style: "margin-top:10px" }, el("b", {}, "Still open"), d.open) : null,
      el("button", { class: "linkbtn", onclick: () => openFlow(d.view) }, `→ open diagram: ${view.title}`),
    ));
  }
  page.append(bar, cards);
  filt("");
  page.append(
    el("h2", { style: "margin-top:28px" }, "What it costs (as built)"),
    el("p", { class: "lead" }, "The resources Bicep creates and the model costs measured in traces and evaluation runs. Azure list prices are estimates; check the subscription's cost analysis for the real bill. Every paid evaluation run printed its estimate and waited for Alex's approval."),
    el("div", { class: "card" }, el("table", {},
      el("thead", {}, el("tr", {}, ["Item", "Tier / unit", "Estimate"].map((h) => el("th", {}, h)))),
      el("tbody", {}, COSTS.map((r) => el("tr", {}, r.map((c) => el("td", {}, c))))))),
  );
})();

// ───────── audit
(function buildAudit() {
  const page = $("#auditPage");
  const c = { high: 0, med: 0, low: 0 };
  AUDIT.forEach((a) => c[a.sev]++);
  page.append(
    el("h2", {}, "Audit of the proposal"),
    el("p", { class: "lead" }, "Written on 23 Oct, checked against the teacher feedback on LEHO, the project brief (deadlines, ~3-page report, defense format) and the course labs (Lab 03 guardrails and evaluation, Lab 04 RAG). 'What happened' says how each finding was handled by 2 December. Each finding links to the flow that addresses it."),
  );
  const bar = el("div", { class: "counts" });
  const cards = el("div");
  const filt = (sev) => {
    bar.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.sev === sev));
    cards.querySelectorAll(".card").forEach((cd) => (cd.style.display = !sev || cd.dataset.sev === sev ? "" : "none"));
  };
  for (const [sev, label] of [["", `All ${AUDIT.length}`], ["high", `High ${c.high}`], ["med", `Medium ${c.med}`], ["low", `Low ${c.low}`]]) {
    bar.append(el("button", { "data-sev": sev, onclick: () => filt(sev) }, label));
  }
  for (const a of AUDIT) {
    cards.append(el("div", { class: "card", "data-sev": a.sev },
      el("div", { class: "top" }, el("span", { class: `sev ${a.sev}` }, a.sev), el("h3", {}, a.title), el("span", { class: "area" }, a.area)),
      el("div", { class: "grid3" },
        el("div", {}, el("b", {}, "Proposal says"), a.says),
        el("div", {}, el("b", {}, "Why it matters"), a.why),
        el("div", {}, el("b", {}, "Suggested fix"), a.fix)),
      el("div", { class: "field built", style: "margin-top:10px" }, el("b", {}, "What happened"), el("span", { class: `st ${a.done}`, style: "margin-right:6px" }, { done: "fixed", partly: "partly", open: "open" }[a.done]), a.outcome),
      a.flow ? el("button", { class: "linkbtn", onclick: () => openFlow(a.flow) }, `→ open diagram: ${ALL.find((f) => f.id === a.flow).title}`) : null,
    ));
  }
  page.append(bar, cards);
  filt("");
})();

// ───────── plan
const PLAN_LABEL = { done: "done", changed: "changed", todo: "to do", dropped: "dropped" };
(function buildPlan() {
  const page = $("#planPage");
  page.append(
    el("h2", {}, "Plan vs built"),
    el("p", { class: "lead" }, "The plan from 23 Oct, with what happened to each item by 2 December. It front-loaded the reasoning trace and the risky spikes, so the 17 Nov practice defense showed the part the teacher asked about."),
  );
  const tl = el("div", { class: "timeline" });
  for (const p of PLAN) {
    tl.append(el("div", { class: "card tl" },
      el("div", {}, el("div", { class: "when" }, p.when), el("div", { class: "area" }, p.what)),
      el("ul", {}, p.items.map(([text, st, note]) => el("li", {}, el("span", { class: `st ${st}` }, PLAN_LABEL[st]), text, note ? el("span", { class: "area" }, ` · ${note}`) : null)))));
  }
  page.append(tl);
})();

// ───────── reasoning trace mock
(function buildTrace() {
  const page = $("#tracePage");
  const tag = (t) => el("span", { class: `tag ${{ USE: "use", REJECT: "rej", SECONDARY: "sec", EXCLUDED: "ex" }[t]}` }, t);
  const step = (num, title, ok, ...body) =>
    el("details", { class: "step" }, el("summary", {}, el("span", { class: "n" }, num), title, ok ? el("span", { class: "ok" }, ok) : null), el("div", { class: "body" }, ...body));
  const row = (cells) => el("tr", {}, cells.map((c) => el("td", {}, c)));

  const selTable = el("table", {},
    el("thead", {}, el("tr", {}, ["Candidate", "Tier", "Decision", "Reason"].map((h) => el("th", {}, h)))),
    el("tbody", {},
      row(["NIH ODS · Iron fact sheet · 'Sources of iron'", "T2", tag("USE"), "relevant; general adult population"]),
      row(["NIH ODS · Iron fact sheet · 'Absorption'", "T2", tag("USE"), "answers sub-question 3 (what helps or hinders)"]),
      row(["EFSA · Dietary reference values for iron", "T1", tag("USE"), "EU reference value for women 18–30; user is in Belgium"]),
      row(["NIH ODS · RDA table", "T2", tag("SECONDARY"), "lower_tier_conflict: different number than EFSA; shown, not used as the main value"]),
      row(["WHO · Anaemia fact sheet", "T2", tag("REJECT"), "off_topic: prevalence and causes, not food advice"]),
      row(["ACSM pack", "T3", tag("EXCLUDED"), "switched off by user; filtered in SQL, never retrieved (source switch not built yet)"]),
      row(["ISSN · Position stand, athletes", "T3", tag("REJECT"), "wrong_population: competitive athletes"]),
    ));

  const traceJson = {
    question: "I'm vegetarian and low on iron. What should I eat?",
    plan: { restated: "Which foods help a vegetarian woman (22) raise her iron intake?", sub_questions: ["iron needs women 18-30", "plant iron sources", "what helps or hinders absorption"], facts_used: ["diet=vegetarian", "sex=female", "age=22"], facts_not_used: ["weight", "training_log"] },
    search: { enabled_sources: ["EFSA", "BE-SHC", "NIH-ODS", "WHO"], method: "pgvector + tsvector → RRF → rerank top 5", candidates: 8 },
    selection: [{ chunk: "nih-iron#sources", decision: "use" }, { chunk: "efsa-iron-drv#women", decision: "use" }, { chunk: "nih-iron#rda", decision: "secondary", reason: "lower_tier_conflict" }, { chunk: "who-anaemia#facts", decision: "reject", reason: "off_topic" }],
    checkpoints: { A_policy: "pass", B_quotes_verbatim: "3/3", output_guard: "pass" },
    cost: { llm_calls: 4, tokens_in: 11000, tokens_out: 900, eur_estimate: 0.006 },
  };

  page.append(
    el("h2", {}, "What a reasoning answer looks like"),
    el("p", { class: "lead" }, "The behaviour aimed at the teacher feedback: the answer first, then a 'How I got this' panel that shows the plan, the searches, which sources were used or rejected and why, and the code checks. The app shows the real panel under every answer in Chat, and the same steps are stored as a trace that the evaluation reads (GET /coach/traces/{id})."),
    el("div", { class: "mockflag" }, "Illustrative mock from October, kept as the target picture. Source names are real candidates, but the passages are placeholders, not quotes. The built panel has two more steps at the start (the safety rules, and the profile facts and cycle phase it was given) and a route step after the plan. Marked 'not built yet' below: the per-user source switch and the reranker. NIH ODS is not in the knowledge base yet; the built iron answers use NHS and EFSA."),
    el("div", { class: "chat" },
      el("div", { class: "bubble me" }, "I'm vegetarian and low on iron. What should I eat?"),
      el("div", { class: "bubble" },
        "Pair plant iron sources such as lentils, beans, tofu, fortified cereals and leafy greens with something rich in vitamin C in the same meal, and keep tea and coffee away from mealtimes.",
        el("span", { class: "cite" }, " [1][2]"),
        " For how much iron you need, Bloom uses the EU reference value for women your age.",
        el("span", { class: "cite" }, " [3]"),
        " US guidance gives a slightly different number; both are shown under sources.",
        el("div", { class: "disc" }, "Not a doctor. If a blood test showed low iron, ask your GP before taking supplements; Bloom never suggests doses.")),
      el("h3", { style: "margin:18px 0 6px" }, "How I got this"),
      step("①", "Plan: what I understood", "",
        el("p", {}, el("b", {}, "Restated: "), traceJson.plan.restated),
        el("p", {}, el("b", {}, "Sub-questions: "), traceJson.plan.sub_questions.join(" · ")),
        el("p", {}, el("b", {}, "Profile facts used: "), "vegetarian, female, 22. ", el("b", {}, "Not used: "), "weight, training log (not relevant).")),
      step("②", "Search: where I looked", "8 candidates",
        el("p", {}, "3 searches, one per sub-question, only in your switched-on sources: EFSA, Belgian Superior Health Council, NIH ODS, WHO. Method: meaning (vector) plus exact words (full-text), fused, then reranked. (Not built yet: the source switch and the reranker; the built search takes the top 10 after fusion.)")),
      step("③", "Select: which sources I used and why", "3 used · 1 secondary · 2 rejected",
        selTable),
      step("④", "Answer: every claim tied to a passage", "",
        el("ol", {},
          el("li", {}, "Plant iron is absorbed better with vitamin C → [1] NIH ODS 'Absorption' · ", el("i", {}, "passage placeholder")),
          el("li", {}, "Tea and coffee with meals reduce absorption → [2] NIH ODS 'Absorption' · ", el("i", {}, "passage placeholder")),
          el("li", {}, "Reference intake for women 18–30 → [3] EFSA DRV iron · ", el("i", {}, "value to check")))),
      step("✓", "Checks (plain code)", "all passed",
        el("ul", {},
          el("li", {}, "Checkpoint A · policy: at least one T1/T2 source, no switched-off source used ✓ (built: at least one passage marked use comes from a built-in source, tier 1–3)"),
          el("li", {}, "Checkpoint B · grounding: 3 of 3 quotes found verbatim in their passages ✓"),
          el("li", {}, "Output guard: no supplement doses, disclaimer present ✓"))),
      el("details", { class: "step" }, el("summary", {}, el("span", { class: "n" }, "{}"), "Stored trace JSON (what the evaluation reads)"),
        el("div", { class: "body" }, el("pre", { class: "json" }, JSON.stringify(traceJson, null, 2)))),
    ),
  );
})();

window.addEventListener("hashchange", () => {
  const h = location.hash.slice(1);
  if (ALL.some((f) => f.id === h)) openFlow(h);
  else if (["trace", "audit", "decisions", "plan", "flows", "archv"].includes(h)) showView(h);
});

// ───────── boot
const hash = location.hash.slice(1);
if (["trace", "audit", "decisions", "plan", "flows", "archv"].includes(hash)) showView(hash);
else openFlow(ALL.some((f) => f.id === hash) ? hash : "loop");
