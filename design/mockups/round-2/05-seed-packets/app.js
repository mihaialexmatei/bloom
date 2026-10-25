// 05 Seed packets, round 2: preview switches and the seasonal, regional content.
const root = document.documentElement;

const REGIONS = {
  kortrijk: { name: "Kortrijk", shops: { market: "Market", super: "Supermarket", discount: "Discount store" } },
  valencia: { name: "Valencia", shops: { market: "Mercado", super: "Supermarket", discount: "Discount store" } },
};

// Per region and season: the proactive idea, three meal ideas, and a short shopping list by shop kind.
const FOOD = {
  kortrijk: {
    spring: {
      idea: ["Asparagus is in: 3 quick dinners", "Asparagus with egg, a pea pasta and a white bean stew."],
      meals: [["Asparagus and egg on toast", "15 min, two portions"], ["Pea and mint pasta", "frozen peas work fine"], ["White bean and spring onion stew", "makes two evenings"]],
      list: { market: ["asparagus", "spring onions", "mint"], super: ["eggs", "bread", "frozen peas"], discount: ["pasta", "white beans"] },
    },
    summer: {
      idea: ["Warm week: 3 no-cook dinners", "A bean salad, cold noodles and a frittata for the fridge."],
      meals: [["Tomato and white bean salad", "no cooking at all"], ["Courgette frittata", "keeps for two lunches"], ["Cold noodles with cucumber", "10 min, crunchy"]],
      list: { market: ["tomatoes", "courgettes", "cucumber"], super: ["eggs", "feta"], discount: ["white beans", "noodles"] },
    },
    autumn: {
      idea: ["Rainy week: 3 cozy soups", "Pumpkin, leek and lentil, each pot good for two evenings."],
      meals: [["Pumpkin and red lentil soup", "one pot, four bowls"], ["Leek and potato stoemp", "with a fried egg on top"], ["Mushroom and barley stew", "slow and cozy"]],
      list: { market: ["pumpkin", "leeks", "mushrooms"], super: ["red lentils", "eggs"], discount: ["potatoes", "onions", "barley"] },
    },
    winter: {
      idea: ["Cold week: 3 warm stews", "Leek stew, a sprout traybake and carrot stoemp. All reheat well."],
      meals: [["Leek and potato stew", "one pot, four bowls"], ["Sprout and chickpea traybake", "one tray, no fuss"], ["Carrot stoemp with an egg", "Belgian comfort"]],
      list: { market: ["leeks", "sprouts", "carrots"], super: ["eggs"], discount: ["potatoes", "chickpeas", "onions"] },
    },
  },
  valencia: {
    spring: {
      idea: ["Artichokes are in: 3 quick dinners", "Artichoke rice, a broad bean tortilla and spinach with chickpeas."],
      meals: [["Artichoke and pea rice", "one pan, two evenings"], ["Broad bean tortilla", "keeps for lunch"], ["Spinach with chickpeas", "a Valencian classic"]],
      list: { market: ["artichokes", "broad beans", "spinach"], super: ["eggs", "rice", "peas"], discount: ["chickpeas", "olive oil"] },
    },
    summer: {
      idea: ["Hot week: 3 no-cook dinners", "Gazpacho with chickpeas, pisto and a watermelon salad."],
      meals: [["Gazpacho with chickpeas", "blend, chill, done"], ["Pisto with an egg", "keeps for two days"], ["Watermelon and feta salad", "cool and quick"]],
      list: { market: ["tomatoes", "peppers", "watermelon"], super: ["eggs", "feta"], discount: ["chickpeas", "olive oil"] },
    },
    autumn: {
      idea: ["Cooler week: 3 cozy pots", "Lentil stew, roasted squash and a mushroom rice."],
      meals: [["Lentejas, slow lentil stew", "one pot, four bowls"], ["Roasted squash with garbanzos", "one tray"], ["Mushroom rice", "uses the last squash"]],
      list: { market: ["squash", "mushrooms", "carrots"], super: ["lentils", "rice"], discount: ["chickpeas", "onions"] },
    },
    winter: {
      idea: ["Orange season: 3 bright dinners", "Orange and lentil salad, cauliflower stew and a baked rice."],
      meals: [["Orange and lentil salad", "fresh and filling"], ["Cauliflower and chickpea stew", "one pot"], ["Arroz al horno", "baked rice, three evenings"]],
      list: { market: ["oranges", "fennel", "cauliflower"], super: ["lentils", "rice"], discount: ["chickpeas", "tomatoes"] },
    },
  },
};

const TIMES = {
  morning: { hello: "Good morning, Ada", clock: "8:12", mood: "A soft {season} morning in {place}.", when: "Today at 16:00" },
  day: { hello: "Hi Ada", clock: "13:05", mood: "A bright {season} day in {place}.", when: "Today at 16:00" },
  evening: { hello: "Good evening, Ada", clock: "19:40", mood: "A calm {season} evening in {place}.", when: "Tonight, if you feel like it" },
  night: { hello: "Still up, Ada?", clock: "23:48", mood: "A quiet {season} night in {place}.", when: "Moved to tomorrow, 16:00" },
};

// The bed has eight plots: seven days and the shopping list. Three days hold Bloom's ideas.
const WEEK = [["Mon", 0, "i-bowl"], ["Tue", "Leftovers"], ["Wed", 1, "i-pan"], ["Thu", "Your pick"], ["Fri", 2, "i-leaf"], ["Sat", "Open"], ["Sun", "Room for a treat"]];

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
  document.getElementById("greeting").textContent = t.hello;
  document.getElementById("place").textContent = t.mood.replace("{season}", season).replace("{place}", place.name);
  document.getElementById("idea-title").textContent = food.idea[0];
  document.getElementById("idea-text").textContent = food.idea[1];
  document.getElementById("session-when").textContent = t.when;

  document.getElementById("week-lede").textContent = `Three ${season} ideas. The rest is yours.`;
  const count = Object.values(food.list).flat().length;
  const plots = WEEK.map(([day, meal, ic]) => {
    if (typeof meal === "string") return el("div", { className: "plot open" }, el("span", { className: "day", textContent: day }), el("b", { textContent: meal }));
    const [name, note] = food.meals[meal];
    return el("div", { className: "plot" }, el("span", { className: "day", textContent: day }), icon(ic),
      el("b", { textContent: name }), el("small", { textContent: note }));
  });
  const list = el("button", { type: "button", className: "plot list" },
    el("span", { className: "day", textContent: "Shopping list" }), el("small", { textContent: `${count} things` }));
  list.addEventListener("click", () => decks.get(list.closest("[data-deck]")).show(1));
  document.getElementById("bed").replaceChildren(...plots, list);
  document.getElementById("list-count").textContent = `${count} things from three kinds of shop.`;
  document.getElementById("shops").replaceChildren(...Object.entries(food.list).map(([kind, items]) =>
    el("div", {}, el("dt", { textContent: place.shops[kind] }), el("dd", { textContent: items.join(", ") }))));
}

// Each deck shows one packet; the sliver on the right is the next one. Swipe, or tap the sliver.
const decks = new Map();
document.querySelectorAll("[data-deck]").forEach((deck) => {
  const cards = [...deck.querySelectorAll(":scope > .card")];
  const pager = deck.nextElementSibling;
  const peek = deck.querySelector(".peek");
  let current = 0;
  const show = (n) => {
    current = (n + cards.length) % cards.length;
    cards.forEach((card, i) => { card.hidden = i !== current; });
    pager.replaceChildren(...cards.map((_, i) => el("i", { className: i === current ? "on" : "" })));
  };
  peek.addEventListener("click", () => show(current + 1));
  let startX = null;
  deck.addEventListener("pointerdown", (event) => { startX = event.clientX; });
  deck.addEventListener("pointerup", (event) => {
    if (startX === null) return;
    const dx = event.clientX - startX;
    startX = null;
    if (Math.abs(dx) > 40) show(current + (dx < 0 ? 1 : -1));
  });
  decks.set(deck, { show });
  show(0);
});

// Tap a packet to turn it over. Taps on buttons and trace steps do their own thing.
document.querySelectorAll(".flippable").forEach((card) => {
  card.addEventListener("click", (event) => {
    const turn = event.target.closest(".turn");
    if (!turn && event.target.closest("button, summary, details > *, a")) return;
    card.classList.toggle("flipped");
  });
});

function readHash() {
  const params = new URLSearchParams(location.hash.slice(1));
  for (const name of ["time", "season", "region"]) {
    const value = params.get(name);
    if (value && document.querySelector(`input[name="${name}"][value="${value}"]`)) root.dataset[name] = value;
    document.querySelector(`input[name="${name}"][value="${root.dataset[name]}"]`).checked = true;
  }
  // Preview aids: #step=N opens trace step N on the coach packet, #look=N on the review packet.
  const open = (selector, n) => {
    const steps = document.querySelectorAll(selector);
    if (n && steps[n - 1]) steps.forEach((step, i) => { step.open = i === n - 1; });
  };
  open("#steps details", Number(params.get("step")));
  open("#look details", Number(params.get("look")));
  // #card=N shows packet N in every deck; #flip toggles every turnable packet.
  const card = Number(params.get("card"));
  if (card) decks.forEach((deck) => deck.show(card - 1));
  if (params.has("flip")) document.querySelectorAll(".flippable").forEach((node) => node.classList.toggle("flipped"));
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
