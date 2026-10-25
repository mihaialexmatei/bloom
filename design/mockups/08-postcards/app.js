// 08 Postcards: preview switches, city content, the route on the back of an answer, and the gym log rules.
const root = document.documentElement;
const $ = (sel, scope = document) => scope.querySelector(sel);
const el = (tag, cls, text) => Object.assign(document.createElement(tag), cls ? { className: cls } : {}, text ? { textContent: text } : {});

const DATES = {
  spring: ["Sunday 12 April", "12.04.26"],
  summer: ["Sunday 19 July", "19.07.26"],
  autumn: ["Sunday 25 October", "25.10.26"],
  winter: ["Sunday 18 January", "18.01.26"],
};

const REGIONS = {
  kortrijk: {
    name: "Kortrijk", postmark: "Kortrijk", country: "België", lives: "lives in Belgium",
    caption: "Kortrijk, the Broel towers on the Leie", blossom: ["#f2b3c4", "#f6d77b"], tint: "#dfe8ec",
    breakfast: "Breakfast was oats with apple.",
    shops: ["Market", "Supermarket", "Discount store"],
    seasons: {
      spring: {
        produce: "asparagus",
        idea: ["White asparagus is in: 3 easy ideas from your usual shop", "Asparagus and egg on toast, pea and mint pasta, radishes with white beans."],
        meals: [["Asparagus and egg on toast", "Ten minutes, at its best now.", "#efe6bf", "#f4c94e"], ["Pea and mint pasta", "Frozen peas work just as well.", "#a6d07f", "#f3ead0"], ["Radish and white bean salad", "Still good for tomorrow's lunch.", "#e9758f", "#efe7d6"], ["Rhubarb crumble", "Something sweet for Sunday.", "#e895ab", "#d9b47c", true]],
        list: [["white asparagus", "radishes", "rhubarb", "fresh mint"], ["eggs", "wholegrain bread", "frozen peas", "yoghurt"], ["pasta", "tinned white beans", "oats", "flour"]],
      },
      summer: {
        produce: "strawberry",
        idea: ["Warm week ahead: 3 no-cook lunches from your usual shop", "Tomato and white bean salad, cold noodles with cucumber, a courgette frittata."],
        meals: [["Tomato and white bean salad", "No cooking, five minutes.", "#ee6d58", "#f1e8d4"], ["Courgette frittata", "Warm tonight, cold tomorrow.", "#9ccb74", "#f4d36a"], ["Cold noodles with cucumber", "Keeps well in a lunch box.", "#e8d39a", "#8ccf9b"], ["Strawberries with yoghurt", "Or an ice cream in the park.", "#ef6f7d", "#fbf3ea", true]],
        list: [["tomatoes", "courgettes", "strawberries", "basil"], ["eggs", "cucumber", "yoghurt", "wholegrain bread"], ["noodles", "tinned white beans", "peanuts", "olive oil"]],
      },
      autumn: {
        produce: "pumpkin",
        idea: ["Rainy week ahead: 3 cozy soups from your usual shop", "Pumpkin and red lentil, leek and potato, and a mushroom barley stew."],
        meals: [["Pumpkin and red lentil soup", "Four bowls, so lunch is sorted.", "#f0a04b", "#f6e3c4"], ["Leek stoemp with an egg", "A Flemish classic for very little.", "#d8e3a8", "#f6d36b"], ["Mushroom and barley stew", "Even better on day two.", "#a57a5a", "#e9dcc4"], ["Apple and pear crumble", "For a rainy Sunday.", "#e2b26a", "#d98c66", true]],
        list: [["pumpkin", "leeks", "mushrooms", "apples and pears"], ["eggs", "potatoes", "yoghurt", "wholegrain bread"], ["red lentils", "pearl barley", "oats", "stock cubes"]],
      },
      winter: {
        produce: "leek",
        idea: ["Cold days ahead: 3 warming one-pot dinners", "Leek and potato stew, Brussels sprouts with chickpeas, a witloof gratin."],
        meals: [["Leek and potato stew", "Cheap, filling, in season.", "#e3e5b8", "#c9b48a"], ["Sprouts and chickpea traybake", "One tray, one dish to wash.", "#86b46a", "#e7c27a"], ["Witloof gratin", "The bitter edge goes soft.", "#f1e6b4", "#e2a44f"], ["Hot chocolate and a waffle", "For a grey afternoon.", "#8a5a3e", "#f1d59a", true]],
        list: [["leeks", "Brussels sprouts", "witloof", "carrots"], ["milk", "grated cheese", "potatoes", "eggs"], ["tinned chickpeas", "cocoa", "rice", "frozen spinach"]],
      },
    },
  },
  valencia: {
    name: "Valencia", postmark: "València", country: "España", lives: "lives in Spain, so EU values",
    caption: "València, the Micalet and the Serranos towers", blossom: ["#ffffff", "#f2c94c"], tint: "#fbe3c0",
    breakfast: "Breakfast was toast with grated tomato.",
    shops: ["Mercado (market)", "Supermarket", "Discount store"],
    seasons: {
      spring: {
        produce: "artichoke",
        idea: ["Artichokes are in at the mercado: 3 easy ideas", "Artichoke and pea rice, broad beans with egg, spinach with chickpeas."],
        meals: [["Artichoke and pea rice", "No paella pan needed.", "#b8cf7c", "#f4dc8c"], ["Broad beans with egg", "Young beans need a few minutes.", "#9fd08a", "#f6d36b"], ["Spinach with chickpeas", "Ready in twenty minutes.", "#6fa35e", "#e9cf97"], ["Strawberries with cream", "At their sweetest now.", "#ee6372", "#fbf1ea", true]],
        list: [["artichokes", "broad beans", "strawberries", "spinach"], ["eggs", "yoghurt", "round rice", "bread"], ["tinned chickpeas", "frozen peas", "olive oil", "garlic"]],
      },
      summer: {
        produce: "tomato",
        idea: ["Hot week ahead: 3 cool lunches from the mercado", "Gazpacho with chickpeas, tomato and peach salad, stuffed peppers for a cooler evening."],
        meals: [["Gazpacho with chickpeas", "Cold, quick, very July.", "#e8564a", "#f3dfc0"], ["Tomato and peach salad", "Sweet and salty, no stove.", "#f29a5c", "#fbf2e1"], ["Stuffed peppers with rice", "Bake two, keep one.", "#e2463f", "#9cc76f"], ["Horchata with fartons", "A cold treat on a hot day.", "#f6efdc", "#e6c483", true]],
        list: [["tomatoes", "peaches", "peppers", "cucumber"], ["fresh cheese", "bread", "yoghurt", "horchata"], ["tinned chickpeas", "rice", "olive oil", "vinegar"]],
      },
      autumn: {
        produce: "pomegranate",
        idea: ["Mild, sunny week: 3 bowls with what's in season", "Roasted squash with chickpeas, pomegranate and lentil salad, roast sweet potato."],
        meals: [["Squash with chickpeas", "Roast once, eat twice.", "#f0a04b", "#e9cf97"], ["Pomegranate and lentil salad", "Bright and good for lunch boxes.", "#c93e55", "#a68a62"], ["Roast sweet potato", "Boniato season, the oven does it.", "#e3824a", "#fbf3ea"], ["Roasted chestnuts", "Warm from the street stall.", "#8a5a3e", "#d8b07a", true]],
        list: [["squash", "pomegranates", "sweet potatoes", "persimmons"], ["yoghurt", "eggs", "spinach", "bread"], ["lentils", "tinned chickpeas", "rice", "olive oil"]],
      },
      winter: {
        produce: "orange",
        idea: ["Citrus season: 3 bright winter dinners", "Orange, fennel and lentil salad, cauliflower stew, a baked vegetable rice."],
        meals: [["Orange, fennel and lentils", "Oranges from down the road.", "#f39a3a", "#cfe0a6"], ["Cauliflower and chickpea stew", "Warm for a chilly evening.", "#efe6c8", "#e1b35a"], ["Baked vegetable rice", "Arròs al forn, one dish.", "#e2a44f", "#b5cf7c"], ["Hot chocolate with churros", "A Sunday treat.", "#7a4b33", "#e8c27e", true]],
        list: [["oranges", "fennel", "cauliflower", "mandarins"], ["eggs", "bread", "yoghurt", "round rice"], ["lentils", "tinned chickpeas", "cocoa", "olive oil"]],
      },
    },
  },
};

const PRODUCE = {
  asparagus: '<g stroke="#2a2a26" stroke-width="1.4"><path d="M18 52 L22 14 l3 -4 3 4 L26 52Z" fill="#eee6c4"/><path d="M28 52 L31 18 l3 -4 3 4 L35 52Z" fill="#e6dcb0"/><path d="M10 40 h34 v5 h-34Z" fill="#c95a4a"/></g>',
  strawberry: '<g stroke="#2a2a26" stroke-width="1.4"><path d="M27 52 C12 42 12 22 27 22 C42 22 42 42 27 52Z" fill="#e8505b"/><path d="M19 22 l8 -8 8 8 -8 -3Z" fill="#5f9a4e"/></g><g fill="#fbe7a0"><circle cx="22" cy="30" r="1.2"/><circle cx="31" cy="29" r="1.2"/><circle cx="26" cy="37" r="1.2"/><circle cx="33" cy="39" r="1.2"/><circle cx="21" cy="40" r="1.2"/></g>',
  pumpkin: '<g stroke="#2a2a26" stroke-width="1.4"><ellipse cx="27" cy="36" rx="18" ry="14" fill="#ee9640"/><path d="M27 22 C21 30 21 44 27 50 M27 22 C33 30 33 44 27 50" fill="none"/><path d="M26 22 l1 -8 4 2 -2 6Z" fill="#6b8a46"/></g>',
  leek: '<g stroke="#2a2a26" stroke-width="1.4"><path d="M22 52 V30 h10 V52 c0 3 -10 3 -10 0Z" fill="#f2f0dc"/><path d="M22 30 L12 8 L24 24 L27 6 L30 24 L42 8 L32 30Z" fill="#7da35c"/></g>',
  artichoke: '<g stroke="#2a2a26" stroke-width="1.4"><path d="M27 50 C12 44 12 24 27 16 C42 24 42 44 27 50Z" fill="#8fae6a"/><path d="M27 16 C22 28 22 40 27 50 M27 16 C32 28 32 40 27 50 M16 34 C22 36 32 36 38 34" fill="none"/><path d="M27 50 V58" fill="none"/></g>',
  tomato: '<g stroke="#2a2a26" stroke-width="1.4"><circle cx="27" cy="36" r="16" fill="#e2463f"/><path d="M19 22 l8 4 8 -4 -4 6 h-8Z" fill="#5f9a4e"/></g><path d="M18 32 c2 -4 5 -6 8 -6" stroke="#fff" stroke-width="2" fill="none" opacity="0.6"/>',
  pomegranate: '<g stroke="#2a2a26" stroke-width="1.4"><circle cx="27" cy="37" r="15" fill="#c93e55"/><path d="M22 22 l2 -6 3 3 3 -3 2 6Z" fill="#a8304a"/></g><g fill="#f7c0c8"><circle cx="22" cy="38" r="2"/><circle cx="28" cy="34" r="2"/><circle cx="31" cy="41" r="2"/></g>',
  orange: '<g stroke="#2a2a26" stroke-width="1.4"><circle cx="27" cy="38" r="15" fill="#f39a3a"/><path d="M27 23 C30 14 38 12 42 14 C38 20 32 22 27 23Z" fill="#4f8a46"/></g><g fill="#c86f1c"><circle cx="22" cy="36" r="0.9"/><circle cx="30" cy="42" r="0.9"/><circle cx="33" cy="34" r="0.9"/></g>',
};

const SOURCES = [
  { id: "efsa", name: "EFSA", tint: "#f6e3b4", art: '<path d="M17 30 V6 M17 12 l-6 -4 M17 12 l6 -4 M17 19 l-6 -4 M17 19 l6 -4 M17 26 l-6 -4 M17 26 l6 -4" stroke="#6b5530" stroke-width="2" fill="none" stroke-linecap="round"/>',
    quote: "…a PRI of 0.83 g protein/kg body weight per day…", cite: "1. EFSA, Dietary Reference Values for protein (2012). First pick: you live in the EU." },
  { id: "who", name: "WHO 2020", tint: "#d6e5f2", art: '<g stroke="#2d4a6a" stroke-width="2.2" fill="none" stroke-linecap="round"><circle cx="19" cy="6" r="3" fill="#2d4a6a"/><path d="M18 10 L15 20 L21 25 L20 31 M15 20 L9 28 M17 13 L24 16 M17 13 L10 15"/></g>',
    quote: "Adults should also do muscle-strengthening activities … on 2 or more days a week", cite: "2. WHO guidelines on physical activity and sedentary behaviour (2020)." },
  { id: "gl", name: "Gezond Leven", tint: "#f4d9d6", art: '<path d="M17 5 L31 30 H3Z" fill="#fff" stroke="#7a3d38" stroke-width="2"/><path d="M10 18 H24 M7 24 H27" stroke="#7a3d38" stroke-width="2"/>',
    quote: "Kies vaker plantaardig (choose plant foods more often)", cite: "3. Gezond Leven, the food triangle." },
  { id: "hgr", name: "Hoge Gezondheids­raad", tint: "#e0ead3", art: '<path d="M4 10 C10 7 14 8 17 11 C20 8 24 7 30 10 V28 C24 25 20 26 17 29 C14 26 10 25 4 28Z M17 11 V29" fill="#fff" stroke="#3f5a33" stroke-width="2"/>',
    quote: "Eat legumes at least once a week.", cite: "4. Superior Health Council, food-based dietary guidelines for Belgium (2019)." },
];

const SHOP_ICONS = [
  '<svg viewBox="0 0 34 34" aria-hidden="true"><path d="M3 12 L6 4 H28 L31 12 c0 3 -4.7 3 -4.7 0 c0 3 -4.6 3 -4.6 0 c0 3 -4.7 3 -4.7 0 c0 3 -4.6 3 -4.6 0 c0 3 -4.7 3 -4.7 0 c0 3 -4.7 3 -4.7 0Z M6 15 V30 M28 15 V30 M3 30 H31" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  '<svg viewBox="0 0 34 34" aria-hidden="true"><path d="M4 13 H30 L27 29 H7Z M10 13 L15 5 M24 13 L19 5 M12 18 V24 M17 18 V24 M22 18 V24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>',
  '<svg viewBox="0 0 34 34" aria-hidden="true"><path d="M5 17 L17 5 H29 V17 L17 29Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="23.5" cy="10.5" r="2.4" fill="currentColor"/></svg>',
];

const GREETING = { morning: "Good morning, Ada", day: "Hi Ada", evening: "Good evening, Ada", night: "Still up, Ada?" };
const SESSION = {
  morning: "Bench press, overhead press, lateral raises. Last week's numbers are filled in.",
  day: "Bench press, overhead press, lateral raises. Last week's numbers are filled in.",
  evening: "Still open for tonight if you feel like it. Last week's numbers are filled in.",
  night: "It's late, so this can wait until tomorrow. Sleep counts as training too.",
};

// Progression rule (flow "prog"): plain code, every outcome carries its rule id.
const LIFTS = {
  bench: { sets: 3, reps: 8, kg: 40, step: 2.5, lastHard: false, rating: "Easy" },
  ohp: { sets: 3, reps: 8, kg: 22.5, step: 2.5, lastHard: false, rating: "Good" },
  raise: { sets: 2, reps: 12, kg: 6, step: 1, lastHard: true, rating: "Hard" },
};
const RATINGS = ["Easy", "Good", "Hard", "Too much"];
function progress(lift) {
  const { sets, reps, kg, step, lastHard, rating } = lift;
  const at = (s, r, w) => `${s} sets of ${r} at ${w} kg`;
  if (rating === "Easy") return [at(sets, reps, kg + step), kg + step, `Easy again, so a little more weight. Rule E1, small fixed steps from the ACSM progression model.`];
  if (rating === "Good") return [at(sets, reps + 1, kg), kg, `Good, so one more rep first and weight later. Rule G1, double progression.`];
  if (rating === "Hard" && !lastHard) return [at(sets, reps, kg), kg, `One hard day is normal, so the same weight again. Rule H1.`];
  if (rating === "Hard") return [at(sets, reps, kg - step), kg - step, `Hard twice in a row, so a bit lighter. Rule H2: never up after two hard sessions.`];
  return [`${at(sets, reps, kg - step)}, or rest`, kg - step, `That was too much, so go lighter or take a rest day. Rule T1.`];
}

function houses() {
  let svg = "";
  let x = -4;
  let i = 0;
  while (x < 316) {
    const w = 24 + ((i * 7) % 9);
    const top = 100 + ((i * 11) % 16);
    const yb = top + 16;
    const p = (f) => (x + w * f).toFixed(1);
    svg += `<path d="M${x} 158 V${yb} H${p(0.14)} V${yb - 5} H${p(0.28)} V${yb - 10} H${p(0.4)} V${top} H${p(0.6)} V${yb - 10} H${p(0.72)} V${yb - 5} H${p(0.86)} V${yb} H${x + w} V158Z" fill="var(--${i % 2 ? "brick-2" : "brick"})"/>`;
    svg += `<g fill="var(--win)"><rect x="${p(0.25)}" y="${yb + 6}" width="4" height="7"/><rect x="${p(0.6)}" y="${yb + 6}" width="4" height="7"/><rect x="${p(0.42)}" y="${top + 4}" width="4" height="6"/></g>`;
    x += w;
    i++;
  }
  $("#houses").innerHTML = svg;
}

function blossoms(colors) {
  const spots = [[14, 12], [36, 20], [52, 28], [66, 34], [31, 34]];
  $("#blossoms").innerHTML = spots.map(([x, y]) => `<g fill="${colors[0]}" stroke="#a07a6a" stroke-width="0.5"><circle cx="${x}" cy="${y - 3}" r="3"/><circle cx="${x + 3}" cy="${y}" r="3"/><circle cx="${x}" cy="${y + 3}" r="3"/><circle cx="${x - 3}" cy="${y}" r="3"/></g><circle cx="${x}" cy="${y}" r="1.6" fill="${colors[1]}"/>`).join("");
}

function stampFace(tint, art, label) {
  return `<svg viewBox="0 0 54 66" aria-hidden="true"><rect width="54" height="66" fill="${tint}"/><g transform="translate(0 -2)">${art}</g><text x="27" y="62" text-anchor="middle" font-family="Young Serif" font-size="7.5" fill="#2a2a26">${label}</text></svg>`;
}

function mealArt([, , main, side]) {
  return `<svg viewBox="0 0 82 62" aria-hidden="true"><g stroke="#2a2520" stroke-width="1.4">
    <ellipse cx="41" cy="26" rx="30" ry="8" fill="${main}"/>
    <circle cx="30" cy="23" r="5" fill="${side}"/><circle cx="47" cy="21" r="4" fill="${side}"/>
    <path d="M9 27 h64 c0 16 -14 27 -32 27 S9 43 9 27Z" fill="#fff"/>
    <path d="M17 38 h48" stroke-dasharray="3 3" fill="none"/></g>
    <path d="M30 12 c-3 -4 3 -6 0 -10 M42 12 c-3 -4 3 -6 0 -10" stroke="#2a2520" stroke-width="1.2" fill="none" opacity="0.5"/></svg>`;
}

function selectSource(id) {
  document.querySelectorAll(".src-stamp").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.id === id)));
  const s = SOURCES.find((x) => x.id === id);
  const box = $("#passage");
  box.replaceChildren(el("q", "", s.quote), el("small", "", `${s.cite} Found word for word in the source.`));
}

function render() {
  const { time, season, region } = root.dataset;
  const place = REGIONS[region];
  const s = place.seasons[season];
  const [day, stampDate] = DATES[season];

  $("#greeting").textContent = GREETING[time];
  $("#dateline").textContent = `${day}, ${place.name}`;
  $("#front-caption").textContent = place.caption;
  $("#idea-title").textContent = s.idea[0];
  $("#idea-text").textContent = s.idea[1];
  $("#idea-stamp").innerHTML = stampFace(place.tint, PRODUCE[s.produce], place.country);
  $("#pm-city").textContent = place.postmark;
  $("#pm-date").textContent = stampDate;
  $("#addr-city").textContent = place.name;
  $("#session-text").textContent = SESSION[time];
  $("#food-today").textContent = `${place.breakfast} Lunch and dinner are still open, and there's room for something sweet.`;
  $("#profile-city").textContent = place.lives;
  blossoms(place.blossom);

  $("#week-date").textContent = day;
  $("#week-intro").textContent = `${season[0].toUpperCase() + season.slice(1)} in ${place.name}. Four ideas for the shops you use, about €€ for the week. Keep the ones you like.`;
  $("#meals").replaceChildren(...s.meals.map((m) => {
    const card = el("article", "meal");
    const stamp = el("div", "stamp");
    const face = el("div", "face");
    face.style.setProperty("--tint", place.tint);
    face.innerHTML = mealArt(m);
    if (m[4]) face.append(el("span", "treat-mark", "a treat"));
    stamp.append(face);
    card.append(stamp, el("h3", "", m[0]), el("p", "", m[1]));
    return card;
  }));
  $("#shops").replaceChildren(...place.shops.map((name, i) => {
    const row = el("div", "shop");
    row.innerHTML = SHOP_ICONS[i];
    const body = el("div");
    const ul = el("ul");
    ul.append(...s.list[i].map((item) => el("li", "", item)));
    body.append(el("h4", "", name), ul);
    row.append(body);
    return row;
  }));
  document.querySelectorAll(".switches input").forEach((i) => (i.checked = root.dataset[i.name] === i.value));
}

function renderLift(card) {
  const lift = LIFTS[card.dataset.ex];
  const [text, next, rule] = progress(lift);
  $(".sugg", card).textContent = text;
  $(".rule", card).textContent = rule;
  card.querySelectorAll(".rate").forEach((b) => b.setAttribute("aria-pressed", String(b.textContent === lift.rating)));
  if (card.dataset.ex === "bench") $("#bench-next-label").textContent = String(next);
}

function readHash() {
  const params = new URLSearchParams(location.hash.slice(1));
  for (const [key, allowed] of [["time", GREETING], ["season", DATES], ["region", REGIONS]]) {
    const value = params.get(key);
    if (value && value in allowed) root.dataset[key] = value;
  }
}

document.querySelector(".switches").addEventListener("change", (e) => {
  root.dataset[e.target.name] = e.target.value;
  render();
  const { time, season, region } = root.dataset;
  history.replaceState(null, "", `#region=${region}&time=${time}&season=${season}`);
});

document.querySelectorAll("[data-say]").forEach((b) => b.addEventListener("click", () => ($(".feedback").textContent = b.dataset.say)));

$("#swap").addEventListener("click", (e) => {
  $("#session-title").textContent = "Ten minutes of mobility instead";
  $("#session-text").textContent = "Still counts toward your goal. WHO 2020: some physical activity is better than none.";
  e.currentTarget.parentElement.replaceChildren(el("small", "", "Swapped. Rest is fine too."));
});

$("#src-stamps").replaceChildren(...SOURCES.map((s) => {
  const b = el("button", "src-stamp");
  b.type = "button";
  b.dataset.id = s.id;
  b.setAttribute("aria-label", `${s.name.replace("­", "")}: read the quoted passage`);
  const face = el("span", "face");
  face.style.setProperty("--tint", s.tint);
  face.innerHTML = `<svg viewBox="0 0 34 34" aria-hidden="true">${s.art}</svg>`;
  face.append(el("span", "", s.name));
  b.append(face);
  b.addEventListener("click", () => selectSource(s.id));
  return b;
}));

document.querySelectorAll(".lift").forEach((card) => {
  const rates = $(".rates", card);
  rates.append(...RATINGS.map((r) => {
    const b = el("button", "rate", r);
    b.type = "button";
    b.addEventListener("click", () => { LIFTS[card.dataset.ex].rating = r; renderLift(card); });
    return b;
  }));
  card.querySelectorAll(".set").forEach((s) => s.addEventListener("click", () => s.setAttribute("aria-pressed", String(s.getAttribute("aria-pressed") !== "true"))));
  $(".why", card).addEventListener("click", (e) => {
    const open = e.currentTarget.getAttribute("aria-expanded") !== "true";
    e.currentTarget.setAttribute("aria-expanded", String(open));
    $(".rule", card).hidden = !open;
  });
  renderLift(card);
});
$("#finish").addEventListener("click", () => ($("#finish-note").textContent = "Saved to your log. Next time's numbers are ready for you."));
$("#hurt").addEventListener("click", () => ($("#finish-note").textContent = "Thanks for saying. Next time stays at the same weight or lighter, with a rest day first. If it keeps hurting, a doctor or physio is the right next step."));
// Show one rule open so the "Why?" is visible on the board.
$('.lift[data-ex="bench"] .why').click();

window.addEventListener("hashchange", () => { readHash(); render(); });
houses();
readHash();
render();
selectSource("efsa");
