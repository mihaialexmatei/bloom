// 06 Lantern evening, round 2: preview switches and the seasonal, regional content of the threads.
const root = document.documentElement;

const REGIONS = {
  kortrijk: { name: "Kortrijk", shops: { market: "Market", super: "Supermarket", discount: "Discount store" } },
  valencia: { name: "Valencia", shops: { market: "Mercado", super: "Supermarket", discount: "Discount store" } },
};

// Per region and season: the proactive idea, three meal ideas, a short shopping list by shop kind, and food so far today.
const FOOD = {
  kortrijk: {
    spring: {
      idea: ["Asparagus is in: 3 quick dinners", "Asparagus with egg, a pea pasta and a white bean stew."],
      meals: [["Asparagus and egg on toast", "15 min, two portions"], ["Pea and mint pasta", "frozen peas work fine"], ["White bean and spring onion stew", "makes two evenings"]],
      list: { market: ["asparagus", "spring onions", "mint"], super: ["eggs", "bread", "frozen peas"], discount: ["pasta", "white beans"] },
      today: "oats with rhubarb, bread and egg",
    },
    summer: {
      idea: ["Warm week: 3 no-cook dinners", "A bean salad, cold noodles and a frittata for the fridge."],
      meals: [["Tomato and white bean salad", "no cooking at all"], ["Courgette frittata", "keeps for two lunches"], ["Cold noodles with cucumber", "10 min, crunchy"]],
      list: { market: ["tomatoes", "courgettes", "cucumber"], super: ["eggs", "feta"], discount: ["white beans", "noodles"] },
      today: "yoghurt with strawberries, a bean salad",
    },
    autumn: {
      idea: ["Rainy week: 3 cozy soups", "Pumpkin, leek and lentil, each pot good for two evenings."],
      meals: [["Pumpkin and red lentil soup", "one pot, four bowls"], ["Leek and potato stoemp", "with a fried egg on top"], ["Mushroom and barley stew", "slow and cozy"]],
      list: { market: ["pumpkin", "leeks", "mushrooms"], super: ["red lentils", "eggs"], discount: ["potatoes", "onions", "barley"] },
      today: "oats with apple, pumpkin soup",
    },
    winter: {
      idea: ["Cold week: 3 warm stews", "Leek stew, a sprout traybake and carrot stoemp. All reheat well."],
      meals: [["Leek and potato stew", "one pot, four bowls"], ["Sprout and chickpea traybake", "one tray, no fuss"], ["Carrot stoemp with an egg", "Belgian comfort"]],
      list: { market: ["leeks", "sprouts", "carrots"], super: ["eggs"], discount: ["potatoes", "chickpeas", "onions"] },
      today: "pear oats, leek and potato stew",
    },
  },
  valencia: {
    spring: {
      idea: ["Artichokes are in: 3 quick dinners", "Artichoke rice, a broad bean tortilla and spinach with chickpeas."],
      meals: [["Artichoke and pea rice", "one pan, two evenings"], ["Broad bean tortilla", "keeps for lunch"], ["Spinach with chickpeas", "a Valencian classic"]],
      list: { market: ["artichokes", "broad beans", "spinach"], super: ["eggs", "rice", "peas"], discount: ["chickpeas", "olive oil"] },
      today: "toast with tomato, artichoke rice",
    },
    summer: {
      idea: ["Hot week: 3 no-cook dinners", "Gazpacho with chickpeas, pisto and a watermelon salad."],
      meals: [["Gazpacho with chickpeas", "blend, chill, done"], ["Pisto with an egg", "keeps for two days"], ["Watermelon and feta salad", "cool and quick"]],
      list: { market: ["tomatoes", "peppers", "watermelon"], super: ["eggs", "feta"], discount: ["chickpeas", "olive oil"] },
      today: "yoghurt with peach, gazpacho",
    },
    autumn: {
      idea: ["Cooler week: 3 cozy pots", "Lentil stew, roasted squash and a mushroom rice."],
      meals: [["Lentejas, slow lentil stew", "one pot, four bowls"], ["Roasted squash with garbanzos", "one tray"], ["Mushroom rice", "uses the last squash"]],
      list: { market: ["squash", "mushrooms", "carrots"], super: ["lentils", "rice"], discount: ["chickpeas", "onions"] },
      today: "yoghurt with persimmon, lentil stew",
    },
    winter: {
      idea: ["Orange season: 3 bright dinners", "Orange and lentil salad, cauliflower stew and a baked rice."],
      meals: [["Orange and lentil salad", "fresh and filling"], ["Cauliflower and chickpea stew", "one pot"], ["Arroz al horno", "baked rice, three evenings"]],
      list: { market: ["oranges", "fennel", "cauliflower"], super: ["lentils", "rice"], discount: ["chickpeas", "tomatoes"] },
      today: "toast and an orange, cauliflower stew",
    },
  },
};

const TIMES = {
  morning: { hello: "Good morning, Ada", clock: "7:52", mood: "A soft {season} dawn in {place}.", session: "Upper body, 40 min, today at 16:00.", go: "Start session" },
  day: { hello: "Hi Ada", clock: "13:05", mood: "A bright {season} day in {place}.", session: "Upper body, 40 min, today at 16:00.", go: "Start session" },
  evening: { hello: "Good evening, Ada", clock: "20:10", mood: "A calm {season} evening in {place}.", session: "Upper body, 40 min, tonight if you still feel like it.", go: "Start session" },
  night: { hello: "Still up, Ada?", clock: "23:48", mood: "A quiet {season} night in {place}.", session: "Upper body, 40 min, moved to tomorrow at 16:00.", go: "See you tomorrow" },
};

const LATE_IDEA = ["Studying late? Warm oats with pear", "Oats, milk and half a pear, ready in five minutes."];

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

function lantern(lit) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  node.setAttribute("viewBox", "0 0 34 44");
  node.setAttribute("aria-hidden", "true");
  node.setAttribute("class", `lantern${lit ? " lit" : ""}`);
  node.innerHTML = LANTERN;
  return node;
}

function render() {
  const { time, season, region } = root.dataset;
  const place = REGIONS[region];
  const food = FOOD[region][season];
  const t = TIMES[time];

  document.querySelectorAll(".clock").forEach((node) => { node.textContent = t.clock; });
  document.getElementById("greeting").textContent = t.hello;
  document.getElementById("place").textContent = t.mood.replace("{season}", season).replace("{place}", place.name);
  const idea = time === "night" ? LATE_IDEA : food.idea;
  document.getElementById("idea-title").textContent = idea[0];
  document.getElementById("idea-text").textContent = idea[1];
  document.getElementById("session-text").textContent = t.session;
  document.getElementById("session-go").textContent = t.go;
  document.getElementById("earlier").textContent = { night: "See you tomorrow at 16:00.", evening: "Tonight's session is still open." }[time] || "Your session is at 16:00.";
  document.getElementById("food-line").textContent = `Food so far: ${food.today}.`;

  document.getElementById("week-lede").textContent = `Three ${season} ideas for this week. The other evenings are yours.`;
  // A lit lantern means the meal is picked for the week; tap to light or put it out.
  document.getElementById("meals").replaceChildren(...food.meals.map(([name, note], i) => {
    const row = el("li", { tabIndex: 0, role: "button" });
    const set = (lit) => {
      row.setAttribute("aria-pressed", String(lit));
      row.replaceChildren(lantern(lit), el("div", {}, el("b", { textContent: name }), el("small", { textContent: note })));
    };
    row.addEventListener("click", () => set(row.getAttribute("aria-pressed") !== "true"));
    set(i !== 1);
    return row;
  }));
  document.getElementById("stalls").replaceChildren(...Object.entries(food.list).map(([kind, items]) =>
    el("div", {}, el("dt", { textContent: place.shops[kind] }), el("dd", { textContent: items.join(", ") }))));
}

function readHash() {
  const params = new URLSearchParams(location.hash.slice(1));
  for (const name of ["time", "season", "region"]) {
    const value = params.get(name);
    if (value && document.querySelector(`input[name="${name}"][value="${value}"]`)) root.dataset[name] = value;
    document.querySelector(`input[name="${name}"][value="${root.dataset[name]}"]`).checked = true;
  }
  // Preview aid: #step=N opens lantern N of the coach answer.
  const step = Number(params.get("step"));
  const steps = document.querySelectorAll(".mid details");
  if (step && steps[step - 1]) steps.forEach((node, i) => { node.open = i === step - 1; });
}

document.querySelector(".switches").addEventListener("change", (event) => {
  root.dataset[event.target.name] = event.target.value;
  const { time, season, region } = root.dataset;
  history.replaceState(null, "", `#time=${time}&season=${season}&region=${region}`);
  render();
});
window.addEventListener("hashchange", () => { readHash(); render(); });

document.querySelectorAll("[data-lantern]").forEach((node) => { node.innerHTML = LANTERN; });
readHash();
render();
