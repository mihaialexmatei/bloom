// 05 Seed packets: preview switches and the seasonal, regional content.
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
  morning: { hello: "Good morning", clock: "8:12", net: "Net wt. one day" },
  day: { hello: "Hi", clock: "13:05", net: "Net wt. one day" },
  evening: { hello: "Good evening", clock: "19:40", net: "Half a day left" },
  night: { hello: "Still up", clock: "23:48", net: "Sleep is part of it" },
};

function el(tag, props = {}, ...kids) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
}

function icon(id) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 30 30");
  svg.setAttribute("aria-hidden", "true");
  for (const layer of ["tint-layer", "ink-layer"]) {
    const use = document.createElementNS(ns, "use");
    use.setAttribute("href", `#${id}`);
    use.setAttribute("class", layer);
    svg.append(use);
  }
  return svg;
}

function render() {
  const { time, season, region } = root.dataset;
  const place = REGIONS[region];
  const food = FOOD[region][season];
  const t = TIMES[time];

  document.querySelectorAll(".clock").forEach((node) => { node.textContent = t.clock; });
  document.getElementById("greeting").textContent = time === "night" ? "Still up, Ada?" : `${t.hello}, Ada`;
  document.getElementById("place").textContent = `A soft ${season} ${time} in ${place.name}.`;
  document.getElementById("net").textContent = t.net;
  document.getElementById("idea-title").textContent = food.idea[0];
  document.getElementById("idea-text").textContent = food.idea[1];
  document.getElementById("session-when").textContent = time === "night" ? "moved to tomorrow, no harm" : "third lift this week";

  const rows = [
    ["Breakfast", food.today[0], true],
    ["Lunch", time === "morning" ? "still open" : food.today[1], time !== "morning"],
    ["Dinner", time === "evening" || time === "night" ? food.meals[0][0] : "still open", time === "evening" || time === "night"],
  ];
  document.getElementById("food-today").replaceChildren(...rows.map(([meal, what, done]) =>
    el("li", {}, el("em", { textContent: meal }), el("span", { textContent: what, className: done ? "" : "open" }))));
  document.getElementById("food-note").textContent = time === "night"
    ? "A good day of food. A small snack before bed is fine if you're hungry."
    : "Protein so far: a good start. No numbers to hit today.";

  document.getElementById("week-where").textContent = `${season}, ${place.name}`;
  const plan = [
    ["Mon", food.meals[0], "i-bowl", "planted"],
    ["Tue", ["Leftovers from Monday", "cook once, eat twice"], "i-leaf", ""],
    ["Wed", food.meals[1], "i-pan", "planted"],
    ["Thu", ["Your own pick", "whatever you feel like"], "i-sprout", ""],
    ["Fri", food.meals[2], "i-bowl", "planted"],
    ["Sat", ["Out with friends?", "this plot stays open"], "i-heart", ""],
    ["Sun", food.meals[3], "i-bloom", "treat"],
  ];
  document.getElementById("bed").replaceChildren(...plan.map(([day, [name, note], ic, tag], i) => {
    const plot = el("div", { className: `plot${tag ? "" : " soil"}${i === 6 ? " wide" : ""}` },
      el("span", { className: "day", textContent: day }), icon(ic),
      el("b", { textContent: name }), el("small", { textContent: note }));
    if (tag === "treat") plot.append(el("span", { className: "stake", textContent: "room for a treat" }));
    return plot;
  }));

  document.getElementById("shops").replaceChildren(...Object.entries(food.list).map(([kind, items]) =>
    el("section", { className: "shop" },
      el("h3", {}, place.shops[kind], el("small", { textContent: `${items.length} things` })),
      el("ul", {}, ...items.map((item) => el("li", { textContent: item }))))));

  document.getElementById("review-food").textContent =
    `Two planted meals made it to your table. The ${food.meals[0][0].toLowerCase()} became Tuesday's lunch too.`;
}

function readHash() {
  const params = new URLSearchParams(location.hash.slice(1));
  for (const name of ["time", "season", "region"]) {
    const value = params.get(name);
    if (value && document.querySelector(`input[name="${name}"][value="${value}"]`)) root.dataset[name] = value;
  }
  for (const name of ["time", "season", "region"]) {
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

readHash();
render();
