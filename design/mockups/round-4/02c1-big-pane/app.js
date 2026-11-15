// Local presentation state only. No model calls or persistent health data.
const root = document.documentElement;
const defaults = { time: "evening", season: "autumn", region: "kortrijk", trace: "checked", shopping: "closed", object: "none", idea: "ready", session: "ready", compose: "closed", welcome: "new" };
const allowed = {
  time: ["morning", "day", "evening", "night"], season: ["spring", "summer", "autumn", "winter"],
  region: ["kortrijk", "valencia"], trace: ["read", "profile", "sources", "checked", "safety", "none"],
  shopping: ["open", "closed"], object: ["none", "week"], idea: ["ready", "recipe", "saved", "later", "muted"],
  session: ["ready", "choose", "gentle", "rest", "rested", "active", "done"], compose: ["open", "closed"], welcome: ["new", "home"],
};
let state = { ...defaults };
let serial = 0;
const food = {
  kortrijk: {
    spring: {
      card: ["Spring dinners, already thought of", "Asparagus and peas make three easy dinners."],
      meals: [["Asparagus and egg toast", "Fifteen minutes, one pan."], ["Pea and ricotta pasta", "Frozen peas work beautifully."], ["Radish and bean salad", "A crunchy lunch with bread."]],
      treat: "Room for rhubarb crumble, too.",
      shops: { Market: ["Asparagus", "Radishes", "Rhubarb"], Supermarket: ["Eggs", "Ricotta", "White beans"], "Discount store": ["Frozen peas", "Pasta"] },
      recipe: "Cook asparagus, then serve on toast with an egg.",
    },
    summer: {
      card: ["Warm days, three easy dinners", "Tomatoes and courgettes keep things simple."],
      meals: [["Tomato and white bean salad", "Just add your favourite bread."], ["Courgette and feta traybake", "One tray, dinner sorted."], ["Green bean and potato salad", "Lovely warm or cold."]],
      treat: "Room for strawberry ice cream, too.",
      shops: { Market: ["Tomatoes", "Courgettes", "Green beans"], Supermarket: ["Feta", "White beans", "Potatoes"], "Discount store": ["Bread", "Olive oil"] },
      recipe: "Toss tomatoes and beans with olive oil; serve with bread.",
    },
    autumn: {
      card: ["Rainy week, three cozy soups", "Pumpkin and lentils can sort tomorrow's lunch."],
      meals: [["Pumpkin and lentil soup", "Make enough for tomorrow."], ["Leek and potato soup", "A bowl to come home to."], ["Mushroom and barley soup", "One pot, half an hour."]],
      treat: "Room for apple crumble, too.",
      shops: { Market: ["Pumpkin", "Leeks", "Mushrooms"], Supermarket: ["Lentils", "Potatoes", "Stock"], "Discount store": ["Barley", "Oats"] },
      recipe: "Simmer pumpkin, lentils and stock for 25 minutes, then blend.",
    },
    winter: {
      card: ["Cold days, three warm dinners", "Leeks and parsnips are waiting at the market."],
      meals: [["Leek and white bean stew", "Good with a slice of toast."], ["Carrot and parsnip soup", "Warm lunch for two days."], ["Sprout and chickpea traybake", "Let the oven do the work."]],
      treat: "Room for hot chocolate, too.",
      shops: { Market: ["Leeks", "Parsnips", "Brussels sprouts"], Supermarket: ["Carrots", "White beans", "Chickpeas"], "Discount store": ["Bread", "Stock"] },
      recipe: "Soften leeks, add white beans and stock, then simmer.",
    },
  },
  valencia: {
    spring: {
      card: ["Artichokes, three ways into spring", "A few mercado finds for easy dinners."],
      meals: [["Artichoke and pea rice", "Spring in one pan."], ["Broad bean and mint salad", "Fresh lunch with bread."], ["Spring onion tortilla", "Save half for tomorrow."]],
      treat: "Room for strawberries and cream, too.",
      shops: { Mercado: ["Artichokes", "Broad beans", "Spring onions"], Supermarket: ["Eggs", "Frozen peas", "Mint"], "Discount store": ["Rice", "Potatoes"] },
      recipe: "Soften artichokes, stir in rice and peas, then simmer in stock.",
    },
    summer: {
      card: ["Hot days, three cool dinners", "Gazpacho and bean salads, with very little cooking."],
      meals: [["Gazpacho with chickpeas", "Cold, quick, lunch sorted."], ["Tomato, peach and bean salad", "Sweet, salty, simple."], ["Pan con tomate and eggs", "Boil the eggs ahead."]],
      treat: "Room for a glass of horchata, too.",
      shops: { Mercado: ["Tomatoes", "Cucumbers", "Peaches"], Supermarket: ["Chickpeas", "White beans", "Eggs"], "Discount store": ["Bread", "Garlic"] },
      recipe: "Blend tomatoes, cucumber and garlic; serve cold with chickpeas.",
    },
    autumn: {
      card: ["Squash season, three cozy ideas", "A warm dinner from your usual mercado."],
      meals: [["Roast squash and chickpeas", "One tray, a little paprika."], ["Lentil and pumpkin stew", "Even better tomorrow."], ["Sweet potato and spinach rice", "Cozy, simple, one pot."]],
      treat: "Room for persimmon and yoghurt, too.",
      shops: { Mercado: ["Squash", "Sweet potatoes", "Persimmons"], Supermarket: ["Lentils", "Chickpeas", "Spinach"], "Discount store": ["Rice", "Paprika"] },
      recipe: "Roast squash and chickpeas with olive oil and paprika.",
    },
    winter: {
      card: ["Orange season, three bright dinners", "Oranges and fennel bring a little winter sunshine."],
      meals: [["Orange, fennel and lentil salad", "Fresh crunch, warm lentils."], ["Cauliflower and chickpea stew", "A warm bowl after class."], ["Spinach and white bean rice", "One pot, half an hour."]],
      treat: "Room for orange and chocolate, too.",
      shops: { Mercado: ["Oranges", "Fennel", "Cauliflower"], Supermarket: ["Lentils", "Chickpeas", "White beans"], "Discount store": ["Rice", "Spinach"] },
      recipe: "Toss warm lentils with sliced fennel, orange and olive oil.",
    },
  },
};

const times = {
  morning: { clock: "07:45", label: "Morning", short: "Eat", greeting: "Good morning, Ada", plan: "Breakfast, then a fresh start.", sky: "#c9dfe9", horizon: "#fae3b9", sun: [82, 180] },
  day: { clock: "12:30", label: "Midday", short: "Lunch", greeting: "A little pause, Ada", plan: "Lunch is already thought of.", sky: "#b7d8e9", horizon: "#e7ead7", sun: [204, 68] },
  evening: { clock: "19:20", label: "Evening", short: "Move", greeting: "Good evening, Ada", plan: "A little movement before dinner.", sky: "#aca7cf", horizon: "#f1c5b0", sun: [245, 194] },
  night: { clock: "23:10", label: "Night", short: "Rest", greeting: "Rest easy, Ada", plan: "Nothing left to catch up on.", sky: "#2b3559", horizon: "#6a7191", sun: [240, 75] },
};
const cards = {
  kortrijk: { spring: "Three easy spring dinners", summer: "Three dinners for warm days", autumn: "Three soups for the rain", winter: "Three warm winter dinners" },
  valencia: { spring: "Three ideas from the market", summer: "Three dinners to keep cool", autumn: "Three cozy squash dinners", winter: "Three bright winter dinners" },
};
const qs = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const text = (key, value) => all(`[data-text="${key}"]`).forEach(node => { node.textContent = value; });

function weatherLabel() {
  if (state.region === "valencia") return `Valencia, ${state.season === "winter" ? "a clear winter sky" : `a little ${state.season} warmth`}`;
  return { spring: "Kortrijk, a fresh spring sky", summer: `Kortrijk, a warm summer ${state.time === "night" ? "night" : "day"}`, autumn: "Kortrijk, a little autumn rain", winter: "Kortrijk, a dusting of snow" }[state.season];
}

// A near-square view gives the weather, rooftops and tree room to be read.
function sceneSVG(time) {
  const t = times[time];
  const id = `sky-${serial++}`;
  const valencia = state.region === "valencia";
  const winter = state.season === "winter";
  const night = time === "night";
  const rain = !valencia && state.season === "autumn";
  const sky = valencia && time === "evening" ? "#b7a2c7" : t.sky;
  const horizon = valencia && time !== "night" ? "#f7d6aa" : t.horizon;
  const ground = night ? "#7c8b8f" : winter && !valencia ? "#e9edf0" : "#b2b696";
  const roof = night ? "#555c7b" : "#8c88a1";
  const house = night ? "#858397" : "#d6c7c2";
  const canopy = night ? "#7f8c8c" : { spring: "#a5bd99", summer: "#8fae8d", autumn: "#d8ad6e", winter: "#a5b295" }[state.season];
  let sunY = winter && !night ? Math.max(t.sun[1], 174) : t.sun[1];
  const stars = night ? [[52, 42], [120, 82], [173, 40], [291, 116], [89, 138]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.5" fill="#fff5d9"/>`).join("") : "";
  const sun = `<circle cx="${t.sun[0]}" cy="${sunY}" r="${night ? 18 : 23}" fill="#f7deac"/>${night ? `<circle cx="${t.sun[0] + 8}" cy="${sunY - 6}" r="16" fill="${sky}"/>` : ""}`;
  const cloud = !night ? `<path d="M44 98 c-10 -2 -8 -17 3 -18 c-2 -18 24 -22 30 -7 c14 -8 28 4 23 15 c9 0 10 10 1 10z" fill="#fffaf0" opacity=".65"/><path d="M182 131 c-6 -10 7 -17 14 -10 c3 -13 22 -12 23 1 c11 -3 16 11 5 13 h-38z" fill="#fffaf0" opacity=".55"/>` : "";
  const buildings = valencia
    ? `<g fill="${house}"><path d="M0 215 V163 h48 v52 M49 224 V176 h56 v48 M113 219 V153 h52 v66 M170 224 V182 h53 v42"/><path d="M81 209 v-75 h12 v75 M80 134 v-8 h14 v8 M84 126 v-9 h6 v9"/></g><g fill="#c49b87"><path d="M0 159 h48 v7 H0z M110 150 h58 v7 h-58z M47 173 h60 v7 H47z"/></g><g fill="${roof}"><path d="M17 183 h9 v16 h-9z M66 191 h9 v17 h-9z M131 171 h10 v20 h-10z M184 197 h12 v18 h-12z"/></g>`
    : `<g fill="${house}"><path d="M-9 227 v-53 l29 -30 29 30 v53 M50 227 v-37 l24 -32 24 32 v37 M102 229 v-49 l23 -29 23 29 v49 M151 229 v-32 l28 -32 28 32 v32"/></g><g fill="${roof}"><path d="M-15 174 l35 -39 35 39 h-9 l-26 -28 -26 28z M44 190 l30 -40 30 40 h-9 l-21 -29 -21 29z M96 180 l29 -37 29 37 h-8 l-21 -27 -21 27z M145 197 l34 -40 34 40 h-9 l-25 -30 -25 30z"/><path d="M29 151 v-20 h7 v28 M134 166 v-25 h7 v34 M192 180 v-24 h7 v32"/></g><g fill="${night ? "#f5dba4" : "#8a879d"}"><path d="M13 184 h10 v16 H13z M68 198 h10 v16 H68z M119 190 h10 v16 h-10z M171 204 h10 v15 h-10z"/></g>${winter ? `<g fill="#fffaf0"><path d="M-11 169 l31 -34 31 34 -4 4 -27 -29 -27 29z M48 185 l26 -35 26 35 -4 4 -22 -30 -22 30z M99 175 l26 -32 26 32 -4 4 -22 -24 -22 24z"/></g>` : ""}`;
  const tree = valencia
    ? `<path d="M276 278 q-8 -63 -2 -113 h7 q-7 63 3 113z" fill="#a88774"/><g fill="${canopy}"><path d="M278 167 q-48 -38 -69 -7 q36 -9 69 7 M278 167 q39 -38 65 -5 q-33 -9 -65 5 M278 167 q-20 -54 -47 -35 q28 11 47 35 M278 167 q18 -54 48 -33 q-28 9 -48 33 M278 167 q-36 0 -44 27 q24 -14 44 -27 M278 167 q31 0 45 28 q-28 -17 -45 -28"/></g>${winter ? `<g fill="#e8b46f"><circle cx="237" cy="259" r="5"/><circle cx="247" cy="267" r="4"/></g>` : ""}`
    : `<path d="M270 286 l-2 -93 h8 l2 93 M271 230 l-32 -26 4 -5 30 23 M273 213 l26 -30 5 4 -28 32z" fill="#a18675"/>${winter ? `<path d="M271 201 l-4 -27 h5 l4 30 M245 210 l-21 -23 4 -3 22 23 M297 190 l13 -23 4 2 -13 26 M266 179 l-18 -16 3 -3 18 15z" fill="#a18675"/>` : `<g fill="${canopy}"><ellipse cx="269" cy="180" rx="35" ry="42"/><circle cx="241" cy="197" r="25"/><circle cx="297" cy="194" r="27"/></g>`}`;
  const season = {
    spring: `${!valencia ? `<g fill="#f2cbd7"><circle cx="250" cy="177" r="4"/><circle cx="279" cy="155" r="4"/><circle cx="292" cy="198" r="4"/></g>` : ""}<path d="M36 266 v-19 h3 v19 M52 266 v-19 h3 v19" fill="#8ca187"/><path d="M30 237 l7 6 7 -6 v9 q-7 7 -14 0z M46 237 l7 6 7 -6 v9 q-7 7 -14 0z" fill="#e9b4c6"/>`,
    summer: `<path d="M202 137 c-17 -16 -22 8 0 4 c22 4 17 -20 0 -4z" fill="#f3d493"/><g fill="#fffaf0"><circle cx="34" cy="302" r="4"/><circle cx="47" cy="311" r="3"/><circle cx="57" cy="301" r="3"/></g>`,
    autumn: `<path d="M36 267 v-12 h5 v12 M55 268 v-8 h3 v8" fill="#f7ebd5"/><path d="M27 257 q12 -21 24 0z M49 261 q8 -14 16 0z" fill="#bb8e75"/><path d="M233 254 q13 -9 20 -1 q-9 9 -20 1 M292 264 q13 -9 20 -1 q-9 9 -20 1" fill="#d3ac73"/>`,
    winter: valencia ? `<path d="M35 309 v-27 h4 v27" fill="#a18675"/><ellipse cx="37" cy="271" rx="22" ry="29" fill="${canopy}"/><g fill="#efb46f"><circle cx="26" cy="265" r="4"/><circle cx="45" cy="277" r="5"/><circle cx="40" cy="256" r="4"/></g>` : `<g fill="#fffaf0"><circle cx="57" cy="101" r="2.5"/><circle cx="182" cy="157" r="2"/><circle cx="298" cy="78" r="2"/><circle cx="225" cy="244" r="2.5"/><path d="M0 279 q100 -10 174 0 t166 -4 v55 H0z"/></g><g transform="translate(264 251)"><ellipse rx="9" ry="7" fill="#a18675"/><circle cx="-7" cy="-5" r="5" fill="#a18675"/><ellipse cx="-4" cy="1" rx="5" ry="5" fill="#d6a184"/><path d="M-12 -6 l-5 2 5 1z" fill="#615e73"/></g>`,
  }[state.season];
  const rainMarks = rain ? `<g fill="#fffaf0" opacity=".60">${[[30, 34], [118, 125], [177, 74], [305, 132], [72, 240], [237, 98], [317, 244]].map(([x, y]) => `<path d="M${x} ${y} l-5 18 h2 l5 -18z"/>`).join("")}</g><g fill="#fffaf0" opacity=".4"><path d="M87 81 q-6 9 0 10 q6 -1 0 -10 M201 191 q-5 8 0 9 q5 -1 0 -9"/></g>` : "";
  return `<svg viewBox="0 0 340 330" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${sky}"/><stop offset="1" stop-color="${horizon}"/></linearGradient></defs><rect width="340" height="330" fill="url(#${id})"/>${stars}${sun}${cloud}${buildings}<path d="M0 240 q91 -20 180 -7 t160 -8 v105 H0z" fill="${ground}"/><path d="M0 271 q89 -10 181 0 t159 -4 v13 q-72 10 -159 0 t-181 0z" fill="${night ? "#9ba3b3" : "#c2cfcd"}"/>${tree}${season}${rainMarks}<path d="M20 330 L161 0 h25 L45 330z" fill="#fffaf0" opacity=".05"/></svg>`;
}

function miniScene(time) {
  const t = times[time];
  return `<svg viewBox="0 0 60 90" preserveAspectRatio="none" aria-hidden="true"><rect width="60" height="90" fill="${t.sky}"/><circle cx="${time === "morning" ? 15 : 41}" cy="${time === "day" || time === "night" ? 22 : 48}" r="9" fill="#f7deac"/>${time === "night" ? `<circle cx="45" cy="19" r="8" fill="${t.sky}"/>` : ""}<path d="M0 72 v-14 l11 -14 11 14 v14 M24 74 v-10 l9 -11 9 11 v10" fill="#9291a8"/><path d="M0 74 q30 -12 60 0 v16 H0z" fill="${state.season === "winter" && state.region === "kortrijk" ? "#edf0ed" : "#acb399"}"/></svg>`;
}

function objectSVG(kind) {
  const drawings = {
    mug: `<g class="steam" fill="#fffaf0" opacity=".8"><path d="M26 26 q-6 -7 0 -13 q3 -3 0 -8 q8 7 3 12 q-4 4 0 9 M39 27 q-5 -6 0 -11 q3 -3 0 -7 q7 5 3 10 q-3 4 0 8"/></g><ellipse cx="37" cy="60" rx="29" ry="3" fill="#33364c15"/><path d="M52 34 h6 q13 0 11 11 q-2 10 -17 9 v-5 q10 0 11 -6 q1 -5 -11 -4z" fill="#fffaf0"/><path d="M15 30 h38 v22 q0 8 -9 8 H24 q-9 0 -9 -8z" fill="#fffaf0"/><ellipse cx="34" cy="31" rx="19" ry="4" fill="#a28a74"/><path d="M16 40 h36 v6 H16z" fill="#d1c9e3"/><path d="M48 31 l4 15 h6 v8 h-8 v-8z" fill="#eee9dc"/>`,
    book: `<ellipse cx="41" cy="60" rx="32" ry="3" fill="#33364c15"/><path d="M14 15 l41 -7 13 46 -43 8z" fill="#5f6880"/><path d="M19 17 l33 -5 11 40 -34 7z" fill="#fffaf0"/><path d="M14 15 l36 -6 13 43 -38 8z" fill="#9ba99f"/><path d="M25 60 L12 17 l5 -1 13 43z" fill="#6c8178"/><path d="M39 42 l-5 -19 h3 l5 18z" fill="#fffaf0"/><path d="M35 29 q-11 -5 -10 -13 q11 3 10 13 M39 36 q-1 -11 9 -14 q1 10 -9 14" fill="#fffaf0"/><path d="M49 52 l4 15 5 -12z" fill="#d6b181"/>`,
    calendar: `<ellipse cx="39" cy="60" rx="30" ry="3" fill="#33364c15"/><path d="M17 14 h39 l10 46 H8z" fill="#a18675"/><rect x="14" y="13" width="43" height="45" rx="3" fill="#fffaf0"/><path d="M14 13 h43 v12 H14z" fill="#d1c9e3"/><path d="M23 9 h4 v10 h-4 M45 9 h4 v10 h-4" fill="#7e7b92"/><text x="35" y="47" text-anchor="middle" font-family="Lexend, sans-serif" font-size="22" fill="#33364c">25</text>`,
  };
  return `<svg viewBox="0 0 80 68" aria-hidden="true">${drawings[kind]}</svg>`;
}

function writeHash() {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(state)) if (value !== defaults[key] || ["time", "season", "region"].includes(key)) params.set(key, value);
  if (new URLSearchParams(location.hash.slice(1)).has("check")) params.set("check", "");
  history.replaceState(null, "", `#${params}`);
}

function renderIdea() {
  const item = food[state.region][state.season];
  const titles = { ready: cards[state.region][state.season], recipe: item.meals[0][0], saved: "Saved for another day", later: "Tomorrow is fine", muted: "Fewer food ideas, understood" };
  const bodies = { ready: item.card[1], recipe: item.recipe, saved: "Your idea is here whenever it suits you.", later: "No more food ideas today.", muted: "You can change this in your preferences." };
  text("idea-title", titles[state.idea]);
  text("idea-body", bodies[state.idea]);
  qs("#try-idea").textContent = { ready: "Try it", recipe: "Save idea", saved: "Undo", later: "Undo", muted: "Undo" }[state.idea];
  qs("#later-idea").hidden = !["ready", "recipe"].includes(state.idea);
  qs("#mute-idea").hidden = !["ready", "recipe"].includes(state.idea);
}

function renderSession() {
  const labels = { ready: state.time === "night" ? "Easy run, tomorrow is fine" : "Easy run, 25 min", choose: "Easy run, 25 min", gentle: "A smaller option: a 10-minute walk", rest: "Rest today. Your plan can wait.", rested: "Rest day, saved for today", active: "Easy run, ready when you are", done: "A little movement, logged" };
  qs("#session-name").textContent = labels[state.session];
  qs("#start-session").textContent = { ready: "Start", choose: "Start", gentle: "Choose walk", rest: "Keep rest day", rested: "Undo", active: "Finish", done: "Undo" }[state.session];
  qs("#swap-session").textContent = ["gentle", "rest"].includes(state.session) ? "Keep the run" : "Not feeling it";
  qs("#swap-session").hidden = ["done", "rested"].includes(state.session);
  qs("#daily-note").hidden = state.object === "week" || state.session === "choose";
  qs("#week-note").hidden = state.object !== "week";
  qs("#swap-note").hidden = state.object === "week" || state.session !== "choose";
}

function renderFood() {
  const item = food[state.region][state.season];
  qs("#meals").replaceChildren(...item.meals.map(([name, note]) => {
    const li = document.createElement("li");
    const title = document.createElement("h3"); title.textContent = name;
    const p = document.createElement("p"); p.textContent = note;
    li.append(title, p); return li;
  }));
  qs("#shopping-list").replaceChildren(...Object.entries(item.shops).map(([shop, items]) => {
    const section = document.createElement("section"); section.className = "shop-group";
    const title = document.createElement("h3"); title.textContent = shop;
    const list = document.createElement("ul");
    list.replaceChildren(...items.map(name => { const li = document.createElement("li"); li.textContent = name; return li; }));
    section.append(title, list); return section;
  }));
  const open = state.shopping === "open";
  qs("#meal-view").hidden = open;
  qs("#shopping-view").hidden = !open;
  qs("#food-title").textContent = open ? "Your shopping list" : "This week's food";
  qs("#shopping-toggle").textContent = open ? "Back to meal ideas" : "Make a shopping list";
  qs("#shopping-toggle").setAttribute("aria-expanded", String(open));
}

function render() {
  Object.assign(root.dataset, { time: state.time, season: state.season, region: state.region });
  const place = state.region === "kortrijk" ? "Kortrijk" : "Valencia";
  const season = state.season[0].toUpperCase() + state.season.slice(1);
  text("clock", times[state.time].clock); text("greeting", times[state.time].greeting);
  text("weather", weatherLabel()); text("place-season", `${season} in ${place}`);
  text("plan", times[state.time].plan); text("treat", food[state.region][state.season].treat);
  qs(".other-panes").innerHTML = Object.keys(times).filter(time => time !== state.time).map(time => `<button type="button" data-time-choice="${time}" aria-label="${times[time].label}: ${times[time].short}"><span class="mini-view">${miniScene(time)}</span><span class="mini-label">${times[time].label}<small>${times[time].short}</small></span></button>`).join("");
  all("[data-scene]").forEach(node => { node.innerHTML = sceneSVG(state.time); });
  qs(".big-window .view").setAttribute("aria-label", `${weatherLabel()}, ${times[state.time].label.toLowerCase()}`);
  all("[data-object]").forEach(node => { node.innerHTML = objectSVG(node.dataset.object); });
  all(".switches input").forEach(input => { input.checked = state[input.name] === input.value; });
  all("[data-trace]").forEach(detail => { detail.open = detail.dataset.trace === state.trace; });
  qs("#week-toggle").setAttribute("aria-expanded", String(state.object === "week"));
  qs("#question").hidden = state.compose === "open";
  qs(".ask").dataset.compose = state.compose;
  qs("#compose-view").hidden = state.compose !== "open";
  qs("#follow-up").textContent = state.compose === "open" ? "Keep as draft" : "Ask a follow-up";
  qs("#welcome-title").innerHTML = state.welcome === "home" ? "You're home,<br>Ada." : "Make yourself<br>at home.";
  qs("#accept-welcome").textContent = state.welcome === "home" ? "Meet your day" : "Sounds good";
  renderIdea(); renderSession(); renderFood();
}

function update(changes) { Object.assign(state, changes); render(); writeHash(); }
function readHash() {
  const params = new URLSearchParams(location.hash.slice(1)); state = { ...defaults };
  for (const [key, values] of Object.entries(allowed)) if (values.includes(params.get(key))) state[key] = params.get(key);
  render();
}

qs(".switches").addEventListener("change", event => update({ [event.target.name]: event.target.value }));
qs(".other-panes").addEventListener("click", event => { const button = event.target.closest("[data-time-choice]"); if (button) update({ time: button.dataset.timeChoice }); });
all("[data-trace]").forEach(detail => detail.addEventListener("toggle", () => {
  const open = qs("[data-trace][open]");
  state.trace = open ? open.dataset.trace : "none";
  writeHash();
}));
all("[data-jump]").forEach(link => link.addEventListener("click", event => {
  event.preventDefault();
  const phone = document.getElementById(link.dataset.jump);
  phone.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "nearest", inline: "center" });
  const screen = phone.querySelector(".screen"); screen.tabIndex = -1; screen.focus({ preventScroll: true });
}));
qs("#week-toggle").addEventListener("click", () => update({ object: state.object === "week" ? "none" : "week" }));
qs("#close-week").addEventListener("click", () => update({ object: "none" }));
qs("#shopping-toggle").addEventListener("click", () => update({ shopping: state.shopping === "open" ? "closed" : "open" }));
qs("#try-idea").addEventListener("click", () => update({ idea: state.idea === "ready" ? "recipe" : state.idea === "recipe" ? "saved" : "ready" }));
qs("#later-idea").addEventListener("click", () => update({ idea: "later" }));
qs("#mute-idea").addEventListener("click", () => update({ idea: "muted" }));
qs("#swap-session").addEventListener("click", () => update({ session: ["gentle", "rest"].includes(state.session) ? "ready" : "choose" }));
qs("#cancel-swap").addEventListener("click", () => update({ session: "ready" }));
all("[data-reason]").forEach(button => button.addEventListener("click", () => update({ session: button.dataset.reason === "ill" ? "rest" : "gentle" })));
qs("#start-session").addEventListener("click", () => update({ session: state.session === "ready" ? "active" : ["done", "rested"].includes(state.session) ? "ready" : state.session === "rest" ? "rested" : "done" }));
qs("#follow-up").addEventListener("click", () => {
  const open = state.compose !== "open";
  update({ compose: open ? "open" : "closed" });
  if (open) qs("#draft").focus({ preventScroll: true });
  else qs("#follow-up").textContent = "Draft kept. Edit question";
});
qs("#accept-welcome").addEventListener("click", () => {
  if (state.welcome === "home") qs('[data-jump="today-phone"]').click();
  else update({ welcome: "home" });
});
addEventListener("hashchange", readHash);
readHash();

