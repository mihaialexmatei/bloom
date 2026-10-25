// 06 Lantern evening: preview switches and the seasonal, regional content.
const root = document.documentElement;

const REGIONS = {
  kortrijk: {
    name: "Kortrijk",
    usual: "your usual supermarket",
    shops: { market: "Market", super: "Supermarket", discount: "Discount store" },
  },
  valencia: {
    name: "Valencia",
    usual: "the mercado",
    shops: { market: "Mercado", super: "Supermarket", discount: "Discount store" },
  },
};

// Per region and season: the proactive idea, four planted meals, and the shopping list by shop kind.
const FOOD = {
  kortrijk: {
    spring: {
      idea: ["Asparagus is in season: 3 quick dinners with it", "Asparagus with egg, a pea pasta and a white bean stew. All under 30 minutes."],
      meals: [["Asparagus and egg on toast", "15 min, two portions"], ["Pea and mint pasta", "frozen peas work fine"], ["White bean and spring onion stew", "makes two evenings"], ["Rhubarb yoghurt pots", "a sweet one, just because"]],
      list: { market: ["white asparagus", "rhubarb", "spring onions"], super: ["eggs", "wholegrain bread", "frozen peas", "yoghurt"], discount: ["pasta", "canned white beans"] },
      today: ["Oats with yoghurt and rhubarb", "Bread, egg and cucumber"],
    },
    summer: {
      idea: ["Warm week ahead: 3 no-cook dinners from your usual shop", "Tomato and bean salad, cold noodles, a frittata for the fridge."],
      meals: [["Tomato and white bean salad", "no cooking at all"], ["Courgette frittata", "keeps for two lunches"], ["Cold noodles with cucumber", "10 min, crunchy"], ["Strawberries with yoghurt", "a sweet one, just because"]],
      list: { market: ["tomatoes", "courgettes", "strawberries", "cucumber"], super: ["eggs", "yoghurt", "feta"], discount: ["canned white beans", "noodles"] },
      today: ["Yoghurt with strawberries", "Tomato and bean salad"],
    },
    autumn: {
      idea: ["Rainy week ahead: 3 cozy soups from your usual shop", "Pumpkin, leek and lentil. Each pot makes two evenings."],
      meals: [["Pumpkin and red lentil soup", "one pot, four bowls"], ["Leek and potato stoemp", "with a fried egg on top"], ["Mushroom and barley stew", "slow and cozy"], ["Apple and oat crumble", "a sweet one, just because"]],
      list: { market: ["pumpkin", "leeks", "apples", "mushrooms"], super: ["red lentils", "oats", "yoghurt", "eggs"], discount: ["potatoes", "onions", "pearl barley"] },
      today: ["Oats with grated apple", "Leftover pumpkin soup"],
    },
    winter: {
      idea: ["Cold week ahead: 3 warm stews from your usual shop", "Leek and potato, a sprout traybake and a kale soup. Each one reheats well."],
      meals: [["Leek and potato stew", "one pot, four bowls"], ["Sprouts and chickpea traybake", "one tray, no fuss"], ["Carrot stoemp with an egg", "Belgian comfort"], ["Pear and chocolate oats", "a sweet one, just because"]],
      list: { market: ["leeks", "Brussels sprouts", "carrots", "pears"], super: ["eggs", "oats", "dark chocolate"], discount: ["potatoes", "canned chickpeas", "frozen spinach"] },
      today: ["Pear and chocolate oats", "Leek and potato stew"],
    },
  },
  valencia: {
    spring: {
      idea: ["Artichokes are in at the mercado: 3 quick dinners", "Artichoke and pea rice, a broad bean tortilla, spinach with chickpeas."],
      meals: [["Artichoke and pea rice", "one pan, two evenings"], ["Broad bean tortilla", "keeps for lunch"], ["Spinach with chickpeas", "a Valencian classic"], ["Strawberries with yoghurt", "a sweet one, just because"]],
      list: { market: ["artichokes", "broad beans", "strawberries", "fresh spinach"], super: ["eggs", "rice", "yoghurt"], discount: ["canned chickpeas", "olive oil"] },
      today: ["Toast with tomato", "Artichoke rice from yesterday"],
    },
    summer: {
      idea: ["Hot week ahead: 3 no-cook dinners from the mercado", "Gazpacho with chickpeas, a watermelon salad and pisto for the fridge."],
      meals: [["Gazpacho with chickpeas", "blend, chill, done"], ["Pisto with an egg", "keeps for two days"], ["Watermelon and feta salad", "cool and quick"], ["Horchata and fartons", "a sweet one, just because"]],
      list: { market: ["tomatoes", "peppers", "courgettes", "watermelon"], super: ["eggs", "feta", "bread"], discount: ["canned chickpeas", "olive oil"] },
      today: ["Yoghurt with peach", "Gazpacho with chickpeas"],
    },
    autumn: {
      idea: ["Cooler week ahead: 3 cozy pots from the mercado", "Lentil stew, roasted squash with garbanzos and a mushroom rice."],
      meals: [["Lentejas, slow lentil stew", "one pot, four bowls"], ["Roasted squash with garbanzos", "one tray"], ["Mushroom rice", "with what's left of the squash"], ["Persimmon yoghurt bowl", "a sweet one, just because"]],
      list: { market: ["squash", "persimmons", "mushrooms", "pomegranate"], super: ["lentils", "rice", "yoghurt"], discount: ["canned chickpeas", "onions"] },
      today: ["Yoghurt with persimmon", "Lentil stew from Sunday"],
    },
    winter: {
      idea: ["Orange season at the mercado: 3 bright dinners", "Orange and lentil salad, cauliflower stew and a baked rice."],
      meals: [["Orange, fennel and lentil salad", "fresh and filling"], ["Cauliflower and chickpea stew", "one pot"], ["Arroz al horno", "baked rice for three evenings"], ["Oranges with dark chocolate", "a sweet one, just because"]],
      list: { market: ["oranges", "fennel", "cauliflower", "chard"], super: ["lentils", "rice", "dark chocolate"], discount: ["canned chickpeas", "canned tomatoes"] },
      today: ["Toast with tomato and an orange", "Cauliflower stew"],
    },
  },
};

const TIMES = {
  morning: { hello: "Good morning, Ada", clock: "7:52", mood: "A soft {season} dawn in {place}." },
  day: { hello: "Hi Ada", clock: "13:05", mood: "A bright {season} afternoon in {place}." },
  evening: { hello: "Good evening, Ada", clock: "20:10", mood: "A calm {season} evening in {place}." },
  night: { hello: "Still up, Ada?", clock: "23:48", mood: "A quiet {season} night in {place}. Nothing needs doing now." },
};

const LATE_IDEA = ["Studying late? A warm bowl of oats with pear makes an easy, cozy snack", "Oats, milk or soy drink, half a pear. Five minutes, one pan."];

// Meal log estimate: grams guessed from the photo, values per 100 g from the NEVO food table.
const PLATE = [
  { name: "Pasta, cooked", source: "NEVO: pasta, cooked", grams: 180, kcal: 158, protein: 5.8 },
  { name: "Tomato sauce", source: "NEVO: tomato sauce", grams: 120, kcal: 50, protein: 1.6 },
  { name: "Spinach", source: "NEVO: spinach, cooked", grams: 60, kcal: 23, protein: 2.9 },
  { name: "Feta", source: "NEVO: feta", grams: 30, kcal: 264, protein: 14 },
];

const LANTERN = `<circle class="halo" cx="17" cy="23" r="24"/>
  <rect class="cap" x="11" y="4" width="12" height="4" rx="1.5"/>
  <path class="body" d="M17 7.5 C1 7.5 1 38.5 17 38.5 C33 38.5 33 7.5 17 7.5Z"/>
  <path class="ribs" d="M6 14 Q17 16.5 28 14 M3.6 20 Q17 22.5 30.4 20 M3.6 26 Q17 28.5 30.4 26 M6 32 Q17 34.5 28 32"/>
  <rect class="cap" x="12" y="37.5" width="10" height="3" rx="1.2"/>
  <path class="ribs" d="M17 40.5 v3.5" style="opacity:1"/>`;

function el(tag, props = {}, ...kids) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
}

function svg(markup, viewBox, className = "") {
  const node = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  node.setAttribute("viewBox", viewBox);
  node.setAttribute("aria-hidden", "true");
  if (className) node.setAttribute("class", className);
  node.innerHTML = markup;
  return node;
}

function lantern(lit) {
  return svg(LANTERN, "0 0 34 44", `lantern${lit ? " lit" : ""}`);
}

// A moon phase drawn as a lit disc with a shadow disc sliding across it.
function moon(phase) {
  const offset = Math.round((phase - 0.5) * 40);
  return svg(`<circle cx="15" cy="15" r="11" fill="var(--moon)"/>
    <circle cx="${15 + offset}" cy="15" r="11.5" fill="var(--surface-2)" opacity="${Math.abs(offset) > 20 ? 0 : 0.92}"/>
    <circle cx="15" cy="15" r="11" fill="none" stroke="var(--line)"/>`, "0 0 30 30");
}

function renderItems() {
  const list = document.getElementById("items");
  list.replaceChildren(...PLATE.map((item, i) => {
    const out = el("output", { textContent: `${item.grams} g` });
    const step = (delta) => el("button", {
      type: "button", textContent: delta < 0 ? "\u2212" : "+",
      ariaLabel: `${delta < 0 ? "Less" : "More"} ${item.name.toLowerCase()}`,
      onclick: () => { item.grams = Math.max(0, item.grams + delta); item.changed = true; renderItems(); },
    });
    return el("li", { className: `item${item.changed ? " changed" : ""}` },
      el("div", {}, el("b", { textContent: item.name }), el("small", { textContent: item.source })),
      el("div", { className: "grams" }, step(-10), out, step(10)));
  }));
  const kcal = PLATE.reduce((sum, item) => sum + (item.grams * item.kcal) / 100, 0);
  const protein = PLATE.reduce((sum, item) => sum + (item.grams * item.protein) / 100, 0);
  document.getElementById("total").textContent = `About ${Math.round(kcal / 10) * 10} kcal and ${Math.round(protein)} g protein`;
}

function render() {
  const { time, season, region } = root.dataset;
  const place = REGIONS[region];
  const food = FOOD[region][season];
  const t = TIMES[time];
  const dark = time === "evening" || time === "night";

  document.querySelectorAll(".clock").forEach((node) => { node.textContent = t.clock; });
  document.getElementById("greeting").textContent = t.hello;
  document.getElementById("place").textContent = t.mood.replace("{season}", season).replace("{place}", place.name);
  document.getElementById("scene-lantern").classList.toggle("lit", dark);
  const idea = time === "night" ? LATE_IDEA : food.idea;
  document.getElementById("idea-title").textContent = idea[0];
  document.getElementById("idea-text").textContent = idea[1];
  document.getElementById("session-when").textContent = time === "night" ? "Tomorrow at 16:00, moved from tonight" : time === "evening" ? "Tonight, if you still feel like it" : "Today at 16:00";
  document.getElementById("session-go").textContent = time === "night" ? "See you tomorrow" : "Start session";

  const meals = [
    [food.today[0], true],
    [time === "morning" ? "Lunch still open" : food.today[1], time !== "morning"],
    [dark ? "Pasta with spinach and feta" : "Dinner still open", dark],
  ];
  document.getElementById("food-today").replaceChildren(...meals.map(([text, done]) =>
    el("li", { textContent: text, className: done ? "" : "open" })));

  document.getElementById("week-where").textContent = `${season}, ${place.name}`;
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const planned = { 0: 0, 2: 1, 4: 2, 6: 3 };
  document.getElementById("moons").replaceChildren(...days.map((day, i) =>
    el("li", { className: i in planned ? "has" : "" }, moon(0.15 + i * 0.1), day, el("b", { textContent: i in planned ? "\u2022" : "" }))));
  document.getElementById("ideas").replaceChildren(...food.meals.map(([name, note], i) => {
    const day = days[Object.keys(planned)[i]];
    const row = el("div", { className: `washi idea-row${i === 3 ? " treat" : ""}` });
    const pick = el("button", { type: "button", className: "btn" });
    const set = (lit) => {
      row.replaceChildren(lantern(lit), el("div", {}, el("b", { textContent: name }), el("small", { textContent: i === 3 ? "a sweet one, just because" : note })), pick);
      pick.textContent = lit ? "Picked" : "Pick";
      pick.className = lit ? "btn main lit" : "btn";
      pick.setAttribute("aria-pressed", String(lit));
      pick.setAttribute("aria-label", `${lit ? "Picked" : "Pick"} ${name} for ${day}`);
    };
    pick.onclick = () => set(pick.getAttribute("aria-pressed") !== "true");
    set(i === 0 || i === 2);
    return row;
  }));
  document.getElementById("stalls").replaceChildren(...Object.entries(food.list).map(([kind, items]) =>
    el("section", { className: "stall" },
      el("header", {}, place.shops[kind], el("small", { textContent: `${items.length} things` })),
      el("ul", {}, ...items.map((item) => el("li", { textContent: item }))))));
}

function readHash() {
  const params = new URLSearchParams(location.hash.slice(1));
  for (const name of ["time", "season", "region"]) {
    const value = params.get(name);
    if (value && document.querySelector(`input[name="${name}"][value="${value}"]`)) root.dataset[name] = value;
    document.querySelector(`input[name="${name}"][value="${root.dataset[name]}"]`).checked = true;
  }
}

document.querySelector(".switches").addEventListener("change", (event) => {
  root.dataset[event.target.name] = event.target.value;
  const { time, season, region } = root.dataset;
  history.replaceState(null, "", `#time=${time}&season=${season}&region=${region}`);
  render();
});
window.addEventListener("hashchange", () => { readHash(); render(); });

document.querySelectorAll("[data-lantern]").forEach((node) => { node.innerHTML = LANTERN; });
document.querySelectorAll(".mode").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".mode").forEach((other) => {
      const on = other === button;
      other.setAttribute("aria-pressed", String(on));
      other.querySelector(".lantern").classList.toggle("lit", on);
    });
  });
});
readHash();
render();
renderItems();
