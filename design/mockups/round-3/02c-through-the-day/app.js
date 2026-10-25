// Local, static mockup state. No model calls, storage or external data requests.
const root = document.documentElement;
const allowed = {
  time: ["morning", "day", "evening", "night"],
  season: ["spring", "summer", "autumn", "winter"],
  region: ["kortrijk", "valencia"],
  trace: ["read", "profile", "sources", "checked", "safety", "none"],
};
const defaults = { time: "evening", season: "autumn", region: "kortrijk", trace: "checked" };
let state = { ...defaults };
let serial = 0;
let shopping = false;
let idea = "ready";
let session = "ready";
let composing = false;

// Seasonal food examples: names and generic ingredients, never individual product prices.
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
  morning: { clock: "07:45", greeting: "Good morning, Ada", plan: "Breakfast, then a fresh start.", sky: "#c8dfed", horizon: "#f5e4bd", sunX: .3, sunY: 92 },
  day: { clock: "12:30", greeting: "A little pause, Ada", plan: "Lunch is already thought of.", sky: "#b6d9ea", horizon: "#e6eee3", sunX: .58, sunY: 36 },
  evening: { clock: "19:20", greeting: "Good evening, Ada", plan: "A little movement before dinner.", sky: "#c8c1df", horizon: "#efc7ad", sunX: .72, sunY: 102 },
  night: { clock: "23:10", greeting: "Rest easy, Ada", plan: "Nothing left to catch up on.", sky: "#303b63", horizon: "#56617e", sunX: .7, sunY: 38 },
};

// Flat, outline-free scenery. Valencia gets citrus rather than snow in winter.
function sceneSVG(time, slim = false) {
  const t = times[time];
  const w = slim ? 100 : 340;
  const id = `light-${serial++}`;
  const x = w * .79;
  const r = slim ? 17 : 28;
  const winter = state.season === "winter";
  const valencia = state.region === "valencia";
  const tree = winter && !valencia ? "" : `<g fill="var(--tree)"><ellipse cx="${x}" cy="126" rx="${r}" ry="28"/><circle cx="${x - r * .6}" cy="132" r="${r * .6}"/></g>`;
  const seasonal = {
    spring: `<g fill="#f7d5de"><circle cx="${x - 6}" cy="118" r="4"/><circle cx="${x + 8}" cy="129" r="4"/><circle cx="${x - 9}" cy="137" r="3"/></g><path d="M${w * .18} 170 v-13 h3 v13" fill="#7c997d"/><path d="M${w * .18 - 3} 153 q5 8 10 0 v8 h-10z" fill="#e9acbd"/>`,
    summer: `<path d="M${w * .38} 105 c-12 -12 -12 9 0 3 c12 6 12 -15 0 -3z" fill="#f2cf85"/><g fill="#fffaf0"><circle cx="${w * .19}" cy="168" r="4"/><circle cx="${w * .3}" cy="174" r="3"/></g>`,
    autumn: `<path d="M${w * .18} 173 v-9 h4 v9z" fill="#fff0d9"/><path d="M${w * .18 - 6} 165 q8 -15 16 0z" fill="#b88467"/><path d="M${x - 8} 154 q10 -8 15 0 q-8 8 -15 0 M${x + 8} 167 q9 -8 14 0 q-8 8 -14 0" fill="#d7ad73"/>`,
    winter: valencia ? `<g fill="#efb365"><circle cx="${x - 7}" cy="121" r="4"/><circle cx="${x + 7}" cy="138" r="4"/></g>` : `<g fill="#fffaf0"><circle cx="${w * .2}" cy="86" r="2"/><circle cx="${w * .48}" cy="113" r="2"/><path d="M0 162 Q${w * .5} 145 ${w} 162 V180 H0Z"/></g>`,
  }[state.season];
  const region = valencia
    ? `<path d="M${w * .14} 153 v-34 h8 v34 M${w * .14 - 1} 118 h10 v-5 h-10z M${w * .3} 154 v-11 c0 -16 22 -16 22 0 v11z" fill="#848ca0"/>`
    : `<path d="M${w * .12} 154 v-23 l8 -13 8 13 v23z M${w * .3} 154 v-16 l7 -11 7 11 v16z" fill="#8d8fa3"/>`;
  return `<svg viewBox="0 0 ${w} 180" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${id}" x2="0" y2="1"><stop stop-color="${t.sky}"/><stop offset="1" stop-color="${t.horizon}"/></linearGradient></defs>
    <rect width="${w}" height="180" fill="url(#${id})"/>
    <circle cx="${w * t.sunX}" cy="${t.sunY}" r="${slim ? 9 : 16}" fill="#f7dfad"/>
    ${time === "night" ? `<circle cx="${w * t.sunX + 5}" cy="${t.sunY - 4}" r="${slim ? 8 : 14}" fill="${t.sky}"/><g fill="#fffaf0"><circle cx="${w * .2}" cy="40" r="1.5"/><circle cx="${w * .45}" cy="78" r="1.3"/></g>` : `<path d="M${w * .12} 61 q-5 -9 4 -10 q6 -13 14 -2 q11 -3 12 8 q0 5 -9 5z" fill="#fffaf0" opacity=".7"/>`}
    ${region}<path d="M0 151 Q${w * .25} 136 ${w * .6} 149 T${w} 144 V180 H0Z" fill="var(--hill)"/>
    <path d="M${x - 2} 169 l2 -42 h4 l-1 42z M${x} 147 l-12 -12 3 -2 11 10z M${x + 2} 138 l11 -14 3 2 -12 16z" fill="var(--trunk)"/>${tree}${seasonal}
    <path d="M${w * .5} 0 l${w * .18} 0 l${-w * .3} 180 h${-w * .18}z" fill="#fffaf0" opacity=".07"/>
  </svg>`;
}

function mugSVG() {
  return `<svg viewBox="0 0 64 64" aria-hidden="true"><g class="steam" fill="#fffaf0"><path d="M22 29 q-6 -8 0 -15 q3 -4 0 -9 q8 7 3 13 q-4 6 0 11z M34 29 q-5 -6 1 -12 q2 -4 -1 -7 q7 5 4 10 q-5 5 -1 9z"/></g><path d="M45 37 h4 q12 0 10 10 q-1 8 -14 8 v-5 q8 0 9 -4 q1 -5 -9 -4z" fill="#fffaf0"/><path d="M12 34 h34 v21 q0 6 -7 6 h-20 q-7 0 -7 -6z" fill="#fffaf0"/><ellipse cx="29" cy="35" rx="17" ry="3" fill="#9b7d6a"/><path d="M13 42 h32 v5 h-32z" fill="#d6c8e3"/></svg>`;
}

function setText(key, value) {
  document.querySelectorAll(`[data-text="${key}"]`).forEach(node => { node.textContent = value; });
}

function writeHash() {
  const params = new URLSearchParams({ time: state.time, season: state.season, region: state.region, trace: state.trace });
  if (shopping) params.set("shopping", "open");
  if (idea !== "ready") params.set("idea", idea);
  if (session !== "ready") params.set("session", session);
  if (composing) params.set("compose", "open");
  if (location.hash.includes("check")) params.set("check", "");
  history.replaceState(null, "", `#${params}`);
}

function renderIdea() {
  const item = food[state.region][state.season];
  const titles = { ready: item.card[0], recipe: item.meals[0][0], saved: "Saved for another cozy moment", later: "We'll leave this for tomorrow", muted: "Fewer food ideas, understood" };
  const bodies = { ready: item.card[1], recipe: item.recipe, saved: "Your idea is here whenever it suits you.", later: "No reminders today. Enjoy the rest of your day.", muted: "You can switch these back on in your preferences." };
  setText("idea-title", titles[idea]);
  setText("idea-body", bodies[idea]);
  document.getElementById("try-idea").textContent = idea === "recipe" ? "Save idea" : idea === "ready" ? "Try it" : "Undo";
  document.getElementById("later-idea").hidden = !["ready", "recipe"].includes(idea);
  document.getElementById("mute-idea").hidden = !["ready", "recipe"].includes(idea);
}

function renderSession() {
  const label = document.getElementById("session-name");
  const start = document.getElementById("start-session");
  const swap = document.getElementById("swap-session");
  const names = { ready: state.time === "night" ? "Easy run · tomorrow is fine" : "Easy run · 25 min", gentle: "A gentler option · 10-minute walk", active: "Easy run · ready when you are", done: "A little movement, logged" };
  label.textContent = names[session];
  start.textContent = { ready: "Start", gentle: "Choose walk", active: "Finish", done: "Undo" }[session];
  swap.textContent = session === "gentle" ? "Keep the run" : "Not feeling it";
  swap.hidden = session === "done";
}

function render() {
  Object.assign(root.dataset, { time: state.time, season: state.season, region: state.region });
  const item = food[state.region][state.season];
  const place = state.region === "kortrijk" ? "Kortrijk" : "Valencia";
  setText("clock", times[state.time].clock);
  setText("greeting", times[state.time].greeting);
  setText("place-season", `${state.season[0].toUpperCase()}${state.season.slice(1)} in ${place}`);
  setText("pane-plan", times[state.time].plan);
  setText("treat", item.treat);
  document.querySelectorAll("[data-scene]").forEach(node => {
    const time = node.dataset.scene === "current" ? state.time : node.dataset.scene;
    node.innerHTML = sceneSVG(time, node.closest(".light-nav, .welcome-windows") !== null);
  });
  document.querySelectorAll("[data-mug]").forEach(node => { node.innerHTML = mugSVG(); });
  document.querySelectorAll(".switches input").forEach(input => { input.checked = state[input.name] === input.value; });
  document.querySelectorAll("[data-time-choice]").forEach(button => { button.setAttribute("aria-pressed", String(button.dataset.timeChoice === state.time)); });
  document.getElementById("meals").replaceChildren(...item.meals.map(([name, note]) => {
    const li = document.createElement("li");
    const div = document.createElement("div");
    const h3 = document.createElement("h3");
    h3.textContent = name;
    const p = document.createElement("p");
    p.textContent = note;
    div.append(h3, p);
    li.append(div);
    return li;
  }));
  document.getElementById("shopping-list").replaceChildren(...Object.entries(item.shops).map(([shop, items]) => {
    const section = document.createElement("section");
    section.className = "shop-group";
    const h3 = document.createElement("h3");
    h3.textContent = shop;
    const ul = document.createElement("ul");
    ul.replaceChildren(...items.map(item => { const li = document.createElement("li"); li.textContent = item; return li; }));
    section.append(h3, ul);
    return section;
  }));
  document.getElementById("meal-view").hidden = shopping;
  document.getElementById("shopping-view").hidden = !shopping;
  document.getElementById("food-title").textContent = shopping ? "Your shopping list" : "This week's food";
  document.getElementById("shopping-toggle").textContent = shopping ? "Back to the meal ideas" : "Make a shopping list";
  renderIdea();
  renderSession();
  document.getElementById("follow-up").hidden = composing;
  document.querySelector(".follow-up-form").hidden = !composing;
}

function readHash() {
  const params = new URLSearchParams(location.hash.slice(1));
  state = { ...defaults };
  for (const [name, values] of Object.entries(allowed)) if (values.includes(params.get(name))) state[name] = params.get(name);
  shopping = params.get("shopping") === "open";
  idea = ["ready", "recipe", "saved", "later", "muted"].includes(params.get("idea")) ? params.get("idea") : "ready";
  session = ["ready", "gentle", "active", "done"].includes(params.get("session")) ? params.get("session") : "ready";
  composing = params.get("compose") === "open";
  if (composing) state.trace = "none";
  document.querySelectorAll("[data-trace]").forEach(detail => { detail.open = detail.dataset.trace === state.trace; });
  render();
}

document.querySelector(".switches").addEventListener("change", event => { state[event.target.name] = event.target.value; render(); writeHash(); });
document.querySelectorAll("[data-time-choice]").forEach(button => button.addEventListener("click", () => { state.time = button.dataset.timeChoice; render(); writeHash(); }));
document.querySelectorAll("[data-trace]").forEach(detail => detail.addEventListener("toggle", () => {
  if (detail.open) state.trace = detail.dataset.trace;
  else if (!document.querySelector("[data-trace][open]")) state.trace = "none";
  writeHash();
}));
document.querySelectorAll("[data-jump]").forEach(link => link.addEventListener("click", event => {
  event.preventDefault();
  const phone = document.getElementById(link.dataset.jump);
  phone.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "nearest", inline: "center" });
  const screen = phone.querySelector(".screen");
  screen.tabIndex = -1;
  screen.focus({ preventScroll: true });
}));
document.getElementById("shopping-toggle").addEventListener("click", () => { shopping = !shopping; render(); writeHash(); });
document.getElementById("try-idea").addEventListener("click", () => { idea = idea === "ready" ? "recipe" : idea === "recipe" ? "saved" : "ready"; renderIdea(); writeHash(); });
document.getElementById("later-idea").addEventListener("click", () => { idea = "later"; renderIdea(); writeHash(); });
document.getElementById("mute-idea").addEventListener("click", () => { idea = "muted"; renderIdea(); writeHash(); });
document.getElementById("swap-session").addEventListener("click", () => { session = session === "gentle" ? "ready" : "gentle"; renderSession(); writeHash(); });
document.getElementById("start-session").addEventListener("click", () => { session = session === "ready" ? "active" : session === "done" ? "ready" : "done"; renderSession(); writeHash(); });
document.getElementById("follow-up").addEventListener("click", event => {
  composing = true;
  document.querySelectorAll("[data-trace]").forEach(detail => { detail.open = false; });
  event.target.hidden = true;
  document.querySelector(".follow-up-form").hidden = false;
  document.getElementById("follow-up-input").focus({ preventScroll: true });
  writeHash();
});
document.querySelector(".follow-up-form").addEventListener("submit", event => {
  event.preventDefault();
  composing = false;
  document.querySelector(".follow-up-form").hidden = true;
  const button = document.getElementById("follow-up");
  button.hidden = false;
  button.textContent = "Draft kept · edit question";
  writeHash();
});
document.getElementById("accept-welcome").addEventListener("click", event => {
  const accepted = event.target.dataset.accepted === "true";
  if (accepted) document.querySelector('[data-jump="today-phone"]').click();
  else {
    document.getElementById("welcome-title").textContent = "You're home, Ada.";
    event.target.textContent = "Meet your day";
    event.target.dataset.accepted = "true";
  }
});
addEventListener("hashchange", readHash);
readHash();
