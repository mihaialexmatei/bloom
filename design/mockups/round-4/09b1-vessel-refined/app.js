// Static sample content; the source trace is an inspectable mock, not a live model call.
const root = document.documentElement;
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const defaults = { time: "evening", season: "autumn", region: "kortrijk", open: "4", list: "closed" };
const places = { kortrijk: "Kortrijk", valencia: "Valencia" };
const greetings = { morning: "Morning,", day: "Hello,", evening: "Good evening,", night: "Good night," };
const options = { time: ["morning", "day", "evening", "night"], season: ["spring", "summer", "autumn", "winter"], region: ["kortrijk", "valencia"] };
const food = {
  kortrijk: {
    spring: {
      idea: ["Asparagus, an easy spring supper", "Eggs and asparagus from your shops, within your €€ budget."],
      meals: [["Asparagus and egg toast", "One pan, ten minutes."], ["Pea and mint pasta", "Frozen peas work too."], ["Rhubarb with yoghurt", "Something gently sweet."]],
      shops: [["Market", "Asparagus, rhubarb, mint"], ["Supermarket", "Eggs, bread, yoghurt"], ["Discount store", "Frozen peas, pasta"]]
    },
    summer: {
      idea: ["Warm week, three easy dinners", "Tomatoes and courgettes from your shops, within your €€ budget."],
      meals: [["Tomato and white bean salad", "A cool lunch in ten minutes."], ["Courgette and feta frittata", "Save half for tomorrow."], ["Strawberries and cream", "A little summer treat."]],
      shops: [["Market", "Tomatoes, courgettes, strawberries"], ["Supermarket", "Feta, eggs, cream"], ["Discount store", "White beans, bread"]]
    },
    autumn: {
      idea: ["Rainy week, warm bowls", "Pumpkin and leeks, picked for your tastes and €€ budget."],
      meals: [["Pumpkin and red lentil soup", "Four bowls, one pot."], ["Mushroom and leek pasta", "On the table in twenty minutes."], ["Baked apple with cinnamon", "For a slow Sunday."]],
      shops: [["Market", "Pumpkin, leeks, mushrooms, apples"], ["Supermarket", "Red lentils, stock"], ["Discount store", "Pasta, cinnamon"]]
    },
    winter: {
      idea: ["Cold week, a pot of soup", "Leeks and potatoes from your shops, within your €€ budget."],
      meals: [["Carrot stoemp and egg", "Warm and ready in 25 minutes."], ["Leek and potato soup", "Freeze a bowl for later."], ["Hot chocolate and speculoos", "A good end to a cold day."]],
      shops: [["Market", "Carrots, leeks, potatoes"], ["Supermarket", "Eggs, milk, cocoa"], ["Discount store", "Speculoos"]]
    }
  },
  valencia: {
    spring: {
      idea: ["Artichokes, one pan, two dinners", "Artichokes from the mercado, within your €€ budget."],
      meals: [["Artichoke and pea rice", "One pan, two dinners."], ["Broad bean tostada", "A quick lunch."], ["Natillas with cinnamon", "A soft, sweet finish."]],
      shops: [["Market / mercado", "Artichokes, broad beans, mint"], ["Supermarket", "Rice, milk, bread"], ["Discount store", "Peas, cinnamon"]]
    },
    summer: {
      idea: ["Hot week, a cool gazpacho", "Tomatoes from the mercado, within your €€ budget."],
      meals: [["Gazpacho with chickpeas", "A cool lunch for warm days."], ["Pisto with a fried egg", "Seasonal vegetables, one pan."], ["Horchata and fartons", "A Valencian evening treat."]],
      shops: [["Market / mercado", "Tomatoes, peppers, cucumber"], ["Supermarket", "Eggs, chickpeas"], ["Discount store", "Horchata, fartons"]]
    },
    autumn: {
      idea: ["Squash, one tray, two evenings", "Squash from the mercado, within your €€ budget."],
      meals: [["Squash with garbanzos", "Let the oven do the work."], ["Arroz al horno", "Oven rice with chickpeas."], ["Persimmon with yoghurt", "Soft and in season."]],
      shops: [["Market / mercado", "Squash, persimmons"], ["Supermarket", "Chickpeas, rice, yoghurt"], ["Discount store", "Olive oil, paprika"]]
    },
    winter: {
      idea: ["Orange season, a fresh lentil salad", "Oranges from the mercado, within your €€ budget."],
      meals: [["Orange and lentil salad", "Fennel adds a little crunch."], ["Chickpea and chard stew", "A warm bowl for later."], ["Tortilla de patatas", "Half tonight, half tomorrow."]],
      shops: [["Market / mercado", "Oranges, fennel, chard"], ["Supermarket", "Chickpeas, eggs, potatoes"], ["Discount store", "Lentils"]]
    }
  }
};

const source = {
  efsa: "https://www.efsa.europa.eu/en/press/news/120209",
  triangle: "https://www.gezondleven.be/themas/voeding/voedingsdriehoek/peulvruchten",
  who: "https://www.who.int/publications/i/item/9789240014886",
  shc: "https://www.hgr-css.be/en/report/9805-9807/food-based-dietary-guidelines-for-the-belgian-population-2025"
};
const cite = (url, label) => `<a href="${url}" target="_blank" rel="noreferrer">${label}</a>`;
let state = { ...defaults };

function readHash() {
  const params = new URLSearchParams(location.hash.slice(1));
  const next = { ...defaults };
  for (const key of ["time", "season", "region"]) {
    if (options[key].includes(params.get(key))) next[key] = params.get(key);
  }
  if (/^[1-5]$/.test(params.get("open"))) next.open = params.get("open");
  if (params.get("list") === "open") next.list = "open";
  if (["open", "saved"].includes(params.get("follow"))) next.follow = params.get("follow");
  if (["later", "muted"].includes(params.get("idea"))) next.idea = params.get("idea");
  if (params.get("session") === "gentle") next.session = "gentle";
  if (["few", "sunday", "off"].includes(params.get("pace"))) next.pace = params.get("pace");
  return next;
}

function saveHash() {
  const params = new URLSearchParams(state);
  if (location.hash.includes("check")) params.set("check", "");
  history.replaceState(null, "", `#${params}`);
}

function renderTrace() {
  const regionFact = state.region === "kortrijk" ? "Belgium" : "Spain";
  const details = {
    1: `<p class="detail-title">1. Read your question</p><p>Daily protein for lifting three times a week.</p><p>Separate an adult reference from a training target.</p>`,
    2: `<p class="detail-title">2. Used these profile facts</p><p>22 years old, 62 kg, ${regionFact}.</p><p>Lifts three times a week.</p><p>No cycle data needed.</p>`,
    3: `<p class="detail-title">3. Enabled sources only</p><ul class="source-list"><li>${cite(source.efsa, "EFSA")}: adult protein reference.</li><li>${cite(source.who, "WHO 2020")}: training context only.</li><li>${cite(source.triangle, "Gezond Leven")} and ${cite(source.shc, "SHC")}:<br>set aside, no lifting target.</li></ul>`,
    4: `<p class="detail-title">4. Quote and calculation checked</p><blockquote>“0.83 g per kg of body weight per day.”<cite>${cite(source.efsa, "[1] EFSA 2012, adults")}</cite></blockquote><p>62 × 0.83 = 51.46 g/day.</p>`,
    5: `<p class="detail-title">5. Safety and limits checked</p><p>51 g is a population reference, not a personal lifting target.</p><p>No supplement doses suggested.</p><p>General guidance, not medical care.</p>`
  };
  $$("[data-step]").forEach((button) => button.setAttribute("aria-expanded", String(button.dataset.step === state.open)));
  $("#trace-detail").innerHTML = details[state.open];
}

function renderShopping() {
  const open = state.list === "open";
  $("[data-meals]").hidden = open;
  $("[data-shopping]").hidden = !open;
  $("[data-shopping-toggle]").setAttribute("aria-expanded", String(open));
  $("[data-shopping-toggle]").textContent = open ? "Back to meal ideas" : "Make my shopping list";
  $("[data-food-title]").innerHTML = open ? "Shopping<br>list." : "This week’s<br>food.";
  $("[data-food-note]").textContent = open ? "Generic ingredients, your choice of shop." : "Room for a treat, too.";
}

function render() {
  for (const key of ["time", "season", "region"]) {
    root.dataset[key] = state[key];
    $$(`.switches button[name="${key}"]`).forEach((button) => button.setAttribute("aria-pressed", String(button.value === state[key])));
  }
  const place = places[state.region];
  const season = state.season[0].toUpperCase() + state.season.slice(1);
  const week = food[state.region][state.season];
  $("[data-greeting]").replaceChildren(document.createTextNode(greetings[state.time]), document.createElement("br"), document.createTextNode("Ada."));
  $$("[data-place], [data-food-place]").forEach((node) => node.textContent = `${season} in ${place}`);
  $$("[data-stem]").forEach((node) => node.setAttribute("href", `#stem-${state.season}`));
  $("[data-idea-title]").textContent = week.idea[0];
  $("[data-idea-body]").textContent = week.idea[1];
  $("[data-meals]").replaceChildren(...week.meals.map(([name, note]) => {
    const li = document.createElement("li");
    const div = document.createElement("div");
    const title = document.createElement("h3");
    const description = document.createElement("p");
    title.textContent = name;
    description.textContent = note;
    div.append(title, description);
    li.append(div);
    return li;
  }));
  $("[data-shopping]").id = "shopping-groups";
  $("[data-shopping]").replaceChildren(...week.shops.map(([kind, items]) => {
    const section = document.createElement("section");
    section.className = "shop-group";
    const heading = document.createElement("h3");
    const p = document.createElement("p");
    heading.textContent = kind;
    p.textContent = items;
    section.append(heading, p);
    return section;
  }));
  renderTrace();
  renderShopping();
  renderLocalStates();
}

function goTo(name) {
  const screen = $(`[data-screen="${name}"]`);
  screen.closest(".phone").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "center", inline: "center" });
  screen.tabIndex = -1;
  screen.focus({ preventScroll: true });
}

$$(".washi-tabs").forEach((nav) => {
  for (const [name, label] of [["today", "Today"], ["ask", "Ask"], ["food", "Food"], ["extra", "Pace"]]) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.dataset.go = name;
    if (name === nav.closest("[data-screen]").dataset.screen) button.setAttribute("aria-current", "page");
    nav.append(button);
  }
});
$$("[data-go]").forEach((button) => button.addEventListener("click", () => goTo(button.dataset.go)));
$(".switches").addEventListener("click", (event) => {
  const button = event.target.closest("button[name]");
  if (!button || !options[button.name]?.includes(button.value)) return;
  state[button.name] = button.value;
  saveHash();
  render();
});
$$("[data-step]").forEach((button) => button.addEventListener("click", () => { state.open = button.dataset.step; saveHash(); renderTrace(); }));
$("[data-shopping-toggle]").addEventListener("click", () => { state.list = state.list === "open" ? "closed" : "open"; saveHash(); renderShopping(); });
$("[data-try]").addEventListener("click", () => { state.list = "closed"; saveHash(); renderShopping(); goTo("food"); });
function renderLocalStates() {
  if (state.idea === "later") {
    $("[data-idea-title]").textContent = "We can leave it for later";
    $("[data-idea-body]").textContent = "Your meal ideas will still be waiting in Food.";
  } else if (state.idea === "muted") {
    $("[data-idea-title]").textContent = "Fewer food ideas, understood";
    $("[data-idea-body]").textContent = "Food suggestions are paused until you choose them again.";
  }
  const gentle = state.session === "gentle";
  $("[data-session]").textContent = gentle ? "Gentle mobility, 10 min" : "Full body, 40 min";
  $("[data-swap]").textContent = gentle ? "Undo swap" : "Not feeling it";
  $("[data-session-note]").textContent = gentle ? "A smaller option, if it helps." : "";
  $("[data-follow-up]").hidden = state.follow === "open";
  $(".follow-up-form").hidden = state.follow !== "open";
  if (state.pace) {
    $(`input[name='pace'][value='${state.pace}']`).checked = true;
    $("[data-pace-status]").textContent = state.pace === "off" ? "Saved. Quiet until you ask." : state.pace === "sunday" ? "Saved. Only on Sundays." : "Saved. A few gentle ideas each week.";
  }
}
$("[data-later]").addEventListener("click", () => { state.idea = "later"; saveHash(); renderLocalStates(); });
$("[data-dismiss]").addEventListener("click", () => { state.idea = "muted"; saveHash(); renderLocalStates(); });
$("[data-start]").addEventListener("click", () => { $("[data-session-note]").textContent = "Ready when you are. Take your time."; });
$("[data-swap]").addEventListener("click", () => { state.session = state.session === "gentle" ? "full" : "gentle"; saveHash(); renderLocalStates(); });
$("[data-follow-up]").addEventListener("click", () => { state.follow = "open"; saveHash(); renderLocalStates(); $("#follow-up-question").focus(); });
$(".follow-up-form").addEventListener("submit", (event) => { event.preventDefault(); state.follow = "saved"; saveHash(); renderLocalStates(); $("[data-follow-up]").focus(); });
$("[data-continue]").addEventListener("click", () => { state.pace = $("input[name='pace']:checked").value; saveHash(); renderLocalStates(); });
$("[data-skip]").addEventListener("click", () => { state.pace = "off"; saveHash(); renderLocalStates(); });
window.addEventListener("hashchange", () => { state = readHash(); render(); });
state = readHash();
render();
