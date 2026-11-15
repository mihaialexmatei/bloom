// Static mockup state. All interactions are local; no model calls.
const food = {
  kortrijk: {
    spring: {
      card: ["Three easy spring dinners", "Asparagus and peas make three easy dinners."],
      meals: [["Asparagus and egg toast", "Fifteen minutes, one pan."], ["Pea and ricotta pasta", "Frozen peas work beautifully."], ["Radish and bean salad", "A crunchy lunch with bread."]],
      treat: "Room for rhubarb crumble, too.",
      shops: { Market: ["Asparagus", "Radishes", "Rhubarb"], Supermarket: ["Eggs", "Ricotta", "White beans"], "Discount store": ["Frozen peas", "Pasta"] },
      recipe: "Cook asparagus, then serve on toast with an egg.",
    },
    summer: {
      card: ["Three easy summer dinners", "Tomatoes and courgettes keep things simple."],
      meals: [["Tomato and white bean salad", "Just add your favourite bread."], ["Courgette and feta traybake", "One tray, dinner sorted."], ["Green bean potato salad", "Lovely warm or cold."]],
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
      card: ["Three warm winter dinners", "Leeks and parsnips are waiting at the market."],
      meals: [["Leek and white bean stew", "Good with a slice of toast."], ["Carrot and parsnip soup", "Warm lunch for two days."], ["Sprout and chickpea traybake", "Let the oven do the work."]],
      treat: "Room for hot chocolate, too.",
      shops: { Market: ["Leeks", "Parsnips", "Brussels sprouts"], Supermarket: ["Carrots", "White beans", "Chickpeas"], "Discount store": ["Bread", "Stock"] },
      recipe: "Soften leeks, add white beans and stock, then simmer.",
    },
  },
  valencia: {
    spring: {
      card: ["Three spring dinners", "A few mercado finds for easy dinners."],
      meals: [["Artichoke and pea rice", "Spring in one pan."], ["Broad bean and mint salad", "Fresh lunch with bread."], ["Spring onion tortilla", "Save half for tomorrow."]],
      treat: "Room for strawberries and cream, too.",
      shops: { Mercado: ["Artichokes", "Broad beans", "Spring onions"], Supermarket: ["Eggs", "Frozen peas", "Mint"], "Discount store": ["Rice", "Potatoes"] },
      recipe: "Soften artichokes, stir in rice and peas, then simmer in stock.",
    },
    summer: {
      card: ["Three cool summer dinners", "Gazpacho and bean salads, with very little cooking."],
      meals: [["Gazpacho with chickpeas", "Cold, quick, lunch sorted."], ["Tomato and peach bean salad", "Sweet, salty, simple."], ["Pan con tomate and eggs", "Boil the eggs ahead."]],
      treat: "Room for a glass of horchata, too.",
      shops: { Mercado: ["Tomatoes", "Cucumbers", "Peaches"], Supermarket: ["Chickpeas", "White beans", "Eggs"], "Discount store": ["Bread", "Garlic"] },
      recipe: "Blend tomatoes, cucumber and garlic; serve cold with chickpeas.",
    },
    autumn: {
      card: ["Three cozy squash dinners", "A warm dinner from your usual mercado."],
      meals: [["Roast squash and chickpeas", "One tray, a little paprika."], ["Lentil and pumpkin stew", "Even better tomorrow."], ["Sweet potato and spinach rice", "Cozy, simple, one pot."]],
      treat: "Room for persimmon and yoghurt, too.",
      shops: { Mercado: ["Squash", "Sweet potatoes", "Persimmons"], Supermarket: ["Lentils", "Chickpeas", "Spinach"], "Discount store": ["Rice", "Paprika"] },
      recipe: "Roast squash and chickpeas with olive oil and paprika.",
    },
    winter: {
      card: ["Three bright winter dinners", "Oranges and fennel bring a little winter sunshine."],
      meals: [["Orange and lentil salad", "Fresh crunch, warm lentils."], ["Cauliflower chickpea stew", "A warm bowl after class."], ["Spinach and white bean rice", "One pot, half an hour."]],
      treat: "Room for orange and chocolate, too.",
      shops: { Mercado: ["Oranges", "Fennel", "Cauliflower"], Supermarket: ["Lentils", "Chickpeas", "White beans"], "Discount store": ["Rice", "Spinach"] },
      recipe: "Toss warm lentils with sliced fennel, orange and olive oil.",
    },
  },
};

const root = document.documentElement;
const times = {
  morning: { label: "Morning", clock: "07:45", greeting: "Good morning, Ada", centre: 204 },
  day: { label: "Midday", clock: "12:30", greeting: "A little pause, Ada", centre: 468 },
  evening: { label: "Evening", clock: "19:20", greeting: "Good evening, Ada", centre: 732 },
  night: { label: "Night", clock: "23:10", greeting: "Rest easy, Ada", centre: 996 },
};
const defaults = { time: "evening", season: "autumn", region: "kortrijk", trace: "checked", idea: "ready", session: "ready", object: "none", shopping: "closed", compose: "closed", welcome: "new" };
const allowed = {
  time: Object.keys(times), season: ["spring", "summer", "autumn", "winter"], region: ["kortrijk", "valencia"],
  trace: ["read", "profile", "sources", "checked", "safety", "none"],
  idea: ["ready", "recipe", "saved", "later", "muted"], session: ["ready", "gentle", "active", "done"],
  object: ["none", "week"], shopping: ["open", "closed"], compose: ["open", "closed"], welcome: ["new", "accepted"],
};
let state = { ...defaults };
let serial = 0;
let moving = false;
let scrollTimer;
let moveTimer;
const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const setText = (key, value) => document.querySelectorAll(`[data-text="${key}"]`).forEach(node => { node.textContent = value; });

// A single 1200px landscape, shared by every view. The light never restarts at a pane edge.
function landscape(mode) {
  const id = `view-${serial++}`;
  const valencia = state.region === "valencia";
  const winter = state.season === "winter";
  const season = {
    spring: { leaf: "#b0c79c", lawn: "#b6c7a0", far: "#a8b6a0" },
    summer: { leaf: "#79a285", lawn: "#a2bd93", far: "#a2b398" },
    autumn: { leaf: "#d6ac6b", lawn: "#b9ba94", far: "#a5ad98" },
    winter: { leaf: valencia ? "#8fa885" : "#d5dbe1", lawn: valencia ? "#b4bd9a" : "#e7e9ed", far: valencia ? "#a3b09d" : "#bdc6d1" },
  }[state.season];
  const houses = Array.from({ length: 16 }, (_, i) => {
    const x = i * 79 - 12;
    const h = [36, 50, 42, 56, 38][i % 5];
    const y = 220 - h;
    const wall = ["#a7a2b2", "#b9b1b8", "#b7b7ba", "#aca9b6"][i % 4];
    return valencia
      ? `<path d="M${x} ${y} h58 v${h} h-58z" fill="${["#e1c2a4", "#d5b9ae", "#d9cbb3"][i % 3]}"/><path d="M${x - 3} ${y - 5} h64 v7 h-64z" fill="#c2a691"/><path d="M${x + 12} ${y + 14} h9 v14 h-9z m25 0 h9 v14 h-9z" fill="#9b9fa5"/>`
      : `<path d="M${x} 220 v-${h} l29 -25 29 25 v${h}z" fill="${wall}"/><path d="M${x - 4} ${y} l33 -29 33 29 h-7 l-26 -22 -26 22z" fill="#7c8298"/><path d="M${x + 39} ${y - 19} v-12 h7 v18z" fill="#7c8298"/><path d="M${x + 12} ${y + 16} h9 v12 h-9z m22 0 h9 v12 h-9z" fill="${i > 8 ? "#f1d798" : "#d3d2d7"}"/>${winter ? `<path d="M${x - 3} ${y - 2} l32 -28 32 28 h-7 l-25 -21 -25 21z" fill="#f7f7f1"/>` : ""}`;
  }).join("");
  const trees = [64, 322, 584, 850, 1130].map((x, i) => {
    if (valencia && i % 2 === 0) return `<path d="M${x - 5} 278 q8 -46 0 -84 h8 q8 42 -1 84z" fill="#ab9278"/><path d="M${x} 201 q-34 -33 -46 -8 q27 -8 46 8 q-18 -38 5 -46 q-3 28 -5 46 q31 -36 47 -10 q-29 -7 -47 10 q26 -4 32 19 q-16 -13 -32 -19z" fill="#819981"/>`;
    const bare = winter && !valencia;
    return `<path d="M${x - 4} 286 l3 -90 h7 l2 90z" fill="#a38c77"/>${bare ? `<path d="M${x} 230 l-22 -28 5 -3 20 27z M${x + 2} 218 l20 -31 5 3 -20 33z" fill="#a38c77"/>` : `<ellipse cx="${x}" cy="190" rx="29" ry="39" fill="${season.leaf}"/><circle cx="${x - 20}" cy="204" r="20" fill="${season.leaf}"/>`}${state.season === "spring" ? `<g fill="#f4d8df"><circle cx="${x - 14}" cy="178" r="4"/><circle cx="${x + 11}" cy="199" r="4"/><circle cx="${x - 7}" cy="211" r="3"/></g>` : ""}${winter && valencia ? `<g fill="#edb465"><circle cx="${x - 13}" cy="188" r="5"/><circle cx="${x + 10}" cy="211" r="5"/></g>` : ""}`;
  }).join("");
  const details = state.season === "spring"
    ? `<g fill="#efc2d2"><path d="M283 290 q-8 -12 2 -14 q10 -1 7 14z M812 294 q-8 -13 2 -14 q10 -1 7 14z"/></g><path d="M287 300 v-12 h3 v12 M816 303 v-11 h3 v11" fill="#7c997f"/>`
    : state.season === "summer" ? `<g fill="#fffaf1"><circle cx="281" cy="294" r="4"/><circle cx="290" cy="299" r="3"/><circle cx="811" cy="290" r="4"/></g><path d="M515 125 c-13 -13 -15 9 0 2 c14 7 12 -15 0 -2z" fill="#f4d89d"/>`
    : state.season === "autumn" ? `<path d="M290 290 v10 h4 v-10z" fill="#fffaf1"/><path d="M282 292 q10 -17 20 0z" fill="#af8b79"/><path d="M574 283 q12 -10 17 0 q-10 8 -17 0 M867 293 q12 -8 15 1 q-8 7 -15 -1" fill="#d5ae71"/>` : "";
  const rain = !valencia && ["autumn", "spring"].includes(state.season)
    ? `<g stroke="#f8f6f1" stroke-width="1.5" opacity=".55">${Array.from({ length: 28 }, (_, i) => { const x = 18 + i * 43; const y = 18 + ((i * 43) % 180); return `<path d="M${x} ${y} l-5 15"/>`; }).join("")}</g>` : "";
  const snow = !valencia && winter ? `<g fill="#fffaf1" opacity=".9">${Array.from({ length: 18 }, (_, i) => `<circle cx="${22 + i * 67}" cy="${32 + (i * 41) % 190}" r="${i % 3 === 0 ? 2.5 : 1.5}"/>`).join("")}</g>` : "";
  // This overview is drawn at its own proportions, so the long view never squeezes the objects.
  if (mode === "whole") {
    const miniHouses = [8, 58, 111, 171, 223, 282].map((x, i) => valencia
      ? `<path d="M${x} 190 v-36 h42 v36z" fill="${i % 2 ? "#d6bcab" : "#dcc8ab"}"/><path d="M${x - 2} 150 h46 v5 h-46z" fill="#bdac9a"/><path d="M${x + 9} 164 h7 v12 h-7z m18 0 h7 v12 h-7z" fill="#a5a6ae"/>`
      : `<path d="M${x} 190 v-35 l21 -22 21 22 v35z" fill="${i % 2 ? "#b5b2c0" : "#bcbcc5"}"/><path d="M${x - 3} 156 l24 -25 24 25 h-6 l-18 -18 -18 18z" fill="${winter ? "#f7f7f1" : "#8e91a5"}"/><path d="M${x + 10} 166 h7 v10 h-7z m16 0 h7 v10 h-7z" fill="${i > 3 ? "#ebd59f" : "#dddadc"}"/>`).join("");
    const miniTrees = valencia ? `<path d="M42 235 q5 -25 0 -56 h5 q5 29 0 56z" fill="#a48d78"/><path d="M45 184 q-25 -28 -35 -6 q19 -6 35 6 q-7 -34 9 -35 q-2 24 -9 35 q25 -22 34 -3 q-20 -4 -34 3z" fill="#8b9f88"/>`
      : `<path d="M36 235 l2 -47 h5 l1 47z" fill="#a48d78"/>${winter ? '<path d="M40 211 l-15 -16 3 -2 13 13 13 -23 3 2 -15 27z" fill="#a48d78"/>' : `<ellipse cx="40" cy="182" rx="19" ry="29" fill="${season.leaf}"/>`}`;
    return `<svg viewBox="0 0 342 256" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${id}-mini"><stop stop-color="#ecd0b4"/><stop offset=".35" stop-color="#c5dce4"/><stop offset=".66" stop-color="#c7bad8"/><stop offset="1" stop-color="#394467"/></linearGradient><linearGradient id="${id}-mini-shade"><stop offset=".4" stop-color="#2e3355" stop-opacity="0"/><stop offset="1" stop-color="#2e3355" stop-opacity=".35"/></linearGradient></defs><rect width="342" height="256" fill="url(#${id}-mini)"/><circle cx="53" cy="117" r="13" fill="#f5d49d"/><circle cx="139" cy="56" r="13" fill="#fce7ad"/><circle cx="225" cy="123" r="14" fill="#f3d0ae"/><path d="M302 46 a14 14 0 1 0 14 21 a13 13 0 0 1 -14 -21z" fill="#f2e9cc"/><g fill="#fff4d5"><circle cx="280" cy="79" r="1.5"/><circle cx="323" cy="34" r="1.5"/></g><path d="M0 187 Q70 169 135 185 T267 184 T342 184 V256 H0Z" fill="${season.far}"/>${miniHouses}<path d="M0 217 Q90 191 180 216 T342 211 V256 H0Z" fill="${season.lawn}"/>${miniTrees}<path d="M0 246 Q85 223 172 241 T342 241 V256 H0Z" fill="${valencia ? "#c6bda0" : "#bacbd0"}"/><rect width="342" height="256" fill="url(#${id}-mini-shade)"/>${!valencia && state.season === "autumn" ? '<g stroke="#fffaf1" opacity=".5"><path d="M22 44 l-3 10 M74 91 l-3 10 M168 29 l-3 10 M205 74 l-3 10 M267 106 l-3 10 M321 127 l-3 10"/></g>' : ""}</svg>`;
  }
  const viewBox = mode === "full" ? "0 0 1200 314" : `${times[state.time].centre - 171} 40 342 274`;
  return `<svg viewBox="${viewBox}" preserveAspectRatio="none" aria-hidden="true"><defs>
    <linearGradient id="${id}-sky"><stop stop-color="#efceb1"/><stop offset=".25" stop-color="${valencia ? "#b8d8e5" : "#c5d9df"}"/><stop offset=".43" stop-color="${valencia ? "#a8cfdc" : "#bfd6df"}"/><stop offset=".64" stop-color="#c8bbd8"/><stop offset=".76" stop-color="#a3a4c6"/><stop offset="1" stop-color="#303b60"/></linearGradient>
    <linearGradient id="${id}-haze" x2="0" y2="1"><stop stop-color="#fffaf1" stop-opacity="0"/><stop offset="1" stop-color="#fff0d3" stop-opacity=".32"/></linearGradient>
    <linearGradient id="${id}-shade"><stop offset=".43" stop-color="#292c51" stop-opacity="0"/><stop offset="1" stop-color="#292c51" stop-opacity=".56"/></linearGradient>
  </defs><rect width="1200" height="314" fill="url(#${id}-sky)"/><rect width="1200" height="314" fill="url(#${id}-haze)"/>
    <circle cx="204" cy="${winter ? 154 : 114}" r="25" fill="#f8d69d"/><circle cx="468" cy="${winter ? 108 : 48}" r="25" fill="#fff0bd"/><circle cx="732" cy="${winter ? 158 : 120}" r="29" fill="#f4d2ac"/>
    <circle cx="1010" cy="66" r="18" fill="#f2e9c9"/><circle cx="1018" cy="59" r="17" fill="#596486"/>
    <g fill="#fff8de"><circle cx="935" cy="35" r="1.7"/><circle cx="1090" cy="102" r="1.6"/><circle cx="1140" cy="46" r="2"/><path d="M1078 37 l2 -5 2 5 5 2 -5 2 -2 5 -2 -5 -5 -2z"/></g>
    <g fill="#fffaf1" opacity=".57"><path d="M120 68 q-8 -14 9 -18 q12 -16 25 0 q22 -3 23 13 q0 8 -15 8 h-35z M393 91 q-8 -14 8 -17 q14 -19 29 -2 q21 -3 21 14 q0 8 -16 8 h-33z"/></g>
    <path d="M0 213 Q200 169 360 207 T740 202 T1200 204 V314 H0Z" fill="${season.far}"/>
    ${houses}<path d="M0 253 Q220 215 409 250 T780 240 T1200 244 V314 H0Z" fill="${season.lawn}"/>
    ${!valencia ? `<path d="M0 279 Q210 267 395 281 T780 281 T1200 276 V314 H0Z" fill="#b5c6cd"/><path d="M0 293 Q220 278 430 296 T810 294 T1200 288" fill="none" stroke="#e6e8df" stroke-width="3"/>` : `<path d="M0 300 Q225 266 420 298 T840 297 T1200 280 V314 H0Z" fill="#c9bea2"/>`}
    ${trees}${details}<rect width="1200" height="314" fill="url(#${id}-shade)"/>${rain}${snow}
  </svg>`;
}

const objects = {
  mug: `<svg viewBox="0 0 80 72" aria-hidden="true"><g class="steam" fill="#fffaf1"><path d="M27 29 q-8 -9 0 -18 q5 -5 0 -10 q11 7 6 15 q-7 8 0 13z M42 29 q-6 -7 0 -13 q5 -5 0 -10 q10 7 6 12 q-6 7 -1 11z"/></g><ellipse cx="35" cy="66" rx="30" ry="4" fill="#33354a1a"/><path d="M55 39 h7 q15 0 13 13 q-1 11 -20 11 v-7 q12 0 12 -6 q1 -5 -12 -5z" fill="#fffaf1"/><path d="M12 35 h44 v23 q0 8 -9 8 h-26 q-9 0 -9 -8z" fill="#fffaf1"/><ellipse cx="34" cy="35" rx="22" ry="4" fill="#97796b"/><path d="M13 44 h42 v6 h-42z" fill="#c8c1de"/></svg>`,
  book: `<svg viewBox="0 0 80 72" aria-hidden="true"><ellipse cx="39" cy="66" rx="34" ry="4" fill="#33354a1a"/><path d="M7 29 q16 -7 31 0 q19 -8 34 0 l4 33 q-18 -6 -38 1 q-16 -7 -34 0z" fill="#8a9c90"/><path d="M9 26 q16 -7 29 1 q18 -8 32 -1 l3 31 q-20 -6 -35 2 q-15 -8 -32 -2z" fill="#fffaf1"/><path d="M38 27 v32 q5 -6 8 -5 l-3 -29z" fill="#e9dfcb"/><path d="M16 35 h14 v3 h-14z m0 7 h15 v2 h-15z m1 6 h13 v2 h-13z" fill="#c4b4a1"/><ellipse cx="56" cy="41" rx="9" ry="7" fill="#ddc997"/><path d="M55 40 q-5 -9 4 -10 q3 8 -4 10z" fill="#93a58b"/></svg>`,
  calendar: `<svg viewBox="0 0 80 72" aria-hidden="true"><ellipse cx="40" cy="66" rx="28" ry="4" fill="#33354a1a"/><path d="M17 15 h46 l7 49 h-56z" fill="#d5c0ab"/><path d="M17 14 h44 v47 h-44z" fill="#fffaf1"/><path d="M17 14 h44 v12 h-44z" fill="#b6aecb"/><path d="M26 9 h4 v11 h-4z m20 0 h4 v11 h-4z" fill="#7c7893"/><g fill="#a29ab3"><circle cx="27" cy="35" r="2"/><circle cx="39" cy="35" r="2"/><circle cx="51" cy="35" r="2"/><circle cx="27" cy="47" r="2"/><circle cx="39" cy="47" r="2"/><circle cx="51" cy="47" r="2"/></g><circle cx="39" cy="35" r="5" fill="#33354a"/><circle cx="39" cy="35" r="2" fill="#fffaf1"/></svg>`,
};
document.querySelectorAll("[data-object]").forEach(node => { node.innerHTML = objects[node.dataset.object]; });

function writeHash() {
  const params = new URLSearchParams({ time: state.time, season: state.season, region: state.region });
  for (const key of Object.keys(defaults).slice(3)) if (state[key] !== defaults[key]) params.set(key, state[key]);
  if (new URLSearchParams(location.hash.slice(1)).has("check")) params.set("check", "");
  history.replaceState(null, "", `#${params}`);
}

function centrePanorama(animate = false) {
  const scroller = document.querySelector(".panorama-scroll");
  moving = true;
  clearTimeout(moveTimer);
  scroller.scrollTo({ left: times[state.time].centre - scroller.clientWidth / 2, behavior: animate && !reducedMotion() ? "smooth" : "instant" });
  moveTimer = setTimeout(() => { moving = false; }, animate && !reducedMotion() ? 600 : 100);
}

function renderIdea() {
  const item = food[state.region][state.season];
  const titles = { ready: item.card[0], recipe: item.meals[0][0], saved: "Saved for another moment", later: "We'll leave it for tomorrow", muted: "Fewer food ideas, understood" };
  const bodies = { ready: item.card[1], recipe: item.recipe, saved: "Your idea is here whenever it suits you.", later: "No reminders today. Take your time.", muted: "You can switch these back on anytime." };
  setText("idea-title", titles[state.idea]); setText("idea-body", bodies[state.idea]);
  document.getElementById("try-idea").textContent = state.idea === "ready" ? "Try it" : state.idea === "recipe" ? "Save idea" : "Undo";
  document.getElementById("later-idea").hidden = !["ready", "recipe"].includes(state.idea);
  document.getElementById("mute-idea").hidden = !["ready", "recipe"].includes(state.idea);
}

function renderSession() {
  const names = { ready: state.time === "night" ? "Easy run, tomorrow is fine" : "Easy run, 25 min", gentle: "A gentler option: 10-minute walk", active: "Easy run, ready when you are", done: "A little movement, logged" };
  document.getElementById("session-name").textContent = names[state.session];
  document.getElementById("start-session").textContent = { ready: "Start", gentle: "Choose walk", active: "Finish", done: "Undo" }[state.session];
  document.getElementById("swap-session").textContent = state.session === "gentle" ? "Keep the run" : "Not feeling it";
  document.getElementById("swap-session").hidden = state.session === "done";
}

function render(animate = false) {
  Object.assign(root.dataset, { time: state.time, season: state.season, region: state.region });
  const item = food[state.region][state.season];
  const place = state.region === "kortrijk" ? "Kortrijk" : "Valencia";
  const season = state.season[0].toUpperCase() + state.season.slice(1);
  const weather = state.region === "valencia" ? `${season} light in Valencia` : state.season === "winter" ? "Winter snow in Kortrijk" : ["spring", "autumn"].includes(state.season) ? `${season} rain in Kortrijk` : "Summer light in Kortrijk";
  setText("clock", times[state.time].clock); setText("greeting", times[state.time].greeting);
  setText("place-season", `${season} in ${place}`); setText("weather", weather); setText("treat", item.treat);
  document.querySelectorAll("[data-panorama]").forEach(node => { node.innerHTML = landscape(node.dataset.panorama); });
  document.querySelectorAll(".switches input").forEach(input => { input.checked = state[input.name] === input.value; });
  document.querySelectorAll("[data-time-choice]").forEach(button => { button.setAttribute("aria-pressed", String(button.dataset.timeChoice === state.time)); });
  document.querySelectorAll("[data-moment]").forEach(moment => { moment.setAttribute("aria-current", String(moment.dataset.moment === state.time)); });
  document.querySelectorAll("[data-trace]").forEach(detail => { detail.open = state.compose !== "open" && detail.dataset.trace === state.trace; });
  document.getElementById("meals").innerHTML = item.meals.map(([name, note]) => `<li><h3>${name}</h3><p>${note}</p></li>`).join("");
  document.getElementById("shopping-list").innerHTML = Object.entries(item.shops).map(([shop, items]) => `<section class="shop-group"><h3>${shop}</h3><p>${items.join(", ")}</p></section>`).join("");
  document.getElementById("meal-view").hidden = state.shopping === "open";
  document.getElementById("shopping-view").hidden = state.shopping !== "open";
  document.getElementById("food-title").textContent = state.shopping === "open" ? "Your shopping list" : "This week's food";
  document.getElementById("shopping-toggle").textContent = state.shopping === "open" ? "Back to meal ideas" : "Make a shopping list";
  document.getElementById("today-view").hidden = state.object === "week";
  document.getElementById("week-view").hidden = state.object !== "week";
  document.getElementById("open-week").setAttribute("aria-expanded", String(state.object === "week"));
  document.getElementById("follow-up").hidden = state.compose === "open";
  document.querySelector(".follow-up-form").hidden = state.compose !== "open";
  document.getElementById("welcome-title").innerHTML = state.welcome === "accepted" ? "You're home,<br>Ada." : "A little room<br>for your day.";
  document.getElementById("accept-welcome").textContent = state.welcome === "accepted" ? "Meet your day" : "Sounds good";
  renderIdea(); renderSession(); centrePanorama(animate);
}

function readHash() {
  const params = new URLSearchParams(location.hash.slice(1));
  state = { ...defaults };
  for (const [key, values] of Object.entries(allowed)) if (values.includes(params.get(key))) state[key] = params.get(key);
  if (state.compose === "open") state.trace = "none";
  render();
}
function update(key, value, animate = false) { state[key] = value; render(animate); writeHash(); }

document.querySelector(".switches").addEventListener("change", event => update(event.target.name, event.target.value));
document.querySelectorAll("[data-time-choice]").forEach(button => button.addEventListener("click", () => update("time", button.dataset.timeChoice, true)));
document.querySelectorAll("[data-trace]").forEach(detail => detail.addEventListener("toggle", () => {
  const open = document.querySelector("[data-trace][open]");
  state.trace = open ? open.dataset.trace : "none";
  writeHash();
}));
document.querySelectorAll("[data-jump]").forEach(link => link.addEventListener("click", event => {
  event.preventDefault();
  const phone = document.getElementById(link.dataset.jump);
  phone.scrollIntoView({ behavior: reducedMotion() ? "instant" : "smooth", block: "nearest", inline: "center" });
  const screen = phone.querySelector("[data-screen]"); screen.tabIndex = -1; screen.focus({ preventScroll: true });
}));
document.getElementById("open-week").addEventListener("click", () => update("object", state.object === "week" ? "none" : "week"));
document.getElementById("close-week").addEventListener("click", () => update("object", "none"));
document.getElementById("shopping-toggle").addEventListener("click", () => update("shopping", state.shopping === "open" ? "closed" : "open"));
document.getElementById("try-idea").addEventListener("click", () => update("idea", state.idea === "ready" ? "recipe" : state.idea === "recipe" ? "saved" : "ready"));
document.getElementById("later-idea").addEventListener("click", () => update("idea", "later"));
document.getElementById("mute-idea").addEventListener("click", () => update("idea", "muted"));
document.getElementById("swap-session").addEventListener("click", () => update("session", state.session === "gentle" ? "ready" : "gentle"));
document.getElementById("start-session").addEventListener("click", () => update("session", state.session === "ready" ? "active" : state.session === "done" ? "ready" : "done"));
document.getElementById("follow-up").addEventListener("click", () => { state.trace = "none"; update("compose", "open"); document.getElementById("question-draft").focus({ preventScroll: true }); });
document.querySelector(".follow-up-form").addEventListener("submit", event => { event.preventDefault(); update("compose", "closed"); document.getElementById("follow-up").textContent = "Edit your question draft"; });
document.getElementById("accept-welcome").addEventListener("click", () => { if (state.welcome === "accepted") document.querySelector('[data-jump="today-phone"]').click(); else update("welcome", "accepted"); });

const scroller = document.querySelector(".panorama-scroll");
scroller.addEventListener("scroll", () => {
  if (moving) return;
  clearTimeout(scrollTimer);
  scrollTimer = setTimeout(() => {
    const centre = scroller.scrollLeft + scroller.clientWidth / 2;
    const closest = Object.keys(times).reduce((best, time) => Math.abs(times[time].centre - centre) < Math.abs(times[best].centre - centre) ? time : best, "morning");
    if (closest !== state.time) update("time", closest);
  }, 160);
}, { passive: true });
scroller.addEventListener("keydown", event => {
  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
  event.preventDefault();
  const keys = Object.keys(times); const index = keys.indexOf(state.time);
  const next = event.key === "Home" ? 0 : event.key === "End" ? 3 : Math.max(0, Math.min(3, index + (event.key === "ArrowRight" ? 1 : -1)));
  update("time", keys[next], true);
});
let drag;
scroller.addEventListener("pointerdown", event => {
  if (event.pointerType !== "mouse") return;
  moving = false; drag = { x: event.clientX, left: scroller.scrollLeft };
  scroller.setPointerCapture(event.pointerId); scroller.style.scrollSnapType = "none";
});
scroller.addEventListener("pointermove", event => { if (drag) scroller.scrollLeft = drag.left - (event.clientX - drag.x); });
function endDrag() { if (drag) { drag = null; scroller.style.scrollSnapType = ""; scroller.dispatchEvent(new Event("scroll")); } }
scroller.addEventListener("pointerup", endDrag); scroller.addEventListener("pointercancel", endDrag);
addEventListener("hashchange", readHash);
readHash();

