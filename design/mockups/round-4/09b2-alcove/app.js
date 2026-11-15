// Static prototype only: all choices stay in this page; no model or storage calls.
const root = document.documentElement;
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const defaults = { time: "evening", season: "autumn", region: "kortrijk", open: "4", list: "closed", action: "idea", session: "planned", follow: "closed", pace: "off", saved: "no" };
const options = {
  time: ["morning", "day", "evening", "night"], season: ["spring", "summer", "autumn", "winter"],
  region: ["kortrijk", "valencia"], open: ["1", "2", "3", "4", "5"], list: ["closed", "open"],
  action: ["idea", "later", "dismiss"], session: ["planned", "start", "swap", "tired", "busy", "pain", "rest"],
  follow: ["closed", "open"], pace: ["few", "sunday", "off"], saved: ["no", "yes"]
};
const places = { kortrijk: "Kortrijk", valencia: "Valencia" };
const greetings = { morning: "Good morning,", day: "Hello,", evening: "Good evening,", night: "Rest easy," };
const light = { morning: "A little room to begin.", day: "A pause in your day.", evening: "The light is slowing down.", night: "We can take it slowly." };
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
      idea: ["Rainy week, a cozy soup", "Pumpkin and leeks from your shops, within your €€ budget."],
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
  who: "https://www.who.int/publications/i/item/9789240014886",
  triangle: "https://www.gezondleven.be/themas/voeding/voedingsdriehoek/peulvruchten",
  shc: "https://www.hgr-css.be/en/report/9805-9807/food-based-dietary-guidelines-for-the-belgian-population-2025"
};
const cite = (key, text) => `<a href="${source[key]}" target="_blank" rel="noreferrer">${text}</a>`;
let state;
function readHash() {
  const params = new URLSearchParams(location.hash.slice(1));
  const next = { ...defaults };
  for (const [key, values] of Object.entries(options)) if (values.includes(params.get(key))) next[key] = params.get(key);
  return next;
}
function update(patch) {
  Object.assign(state, patch);
  const params = new URLSearchParams(state);
  if (location.hash.includes("check")) params.set("check", "");
  history.replaceState(null, "", `#${params}`);
  render();
}
function renderTrace() {
  const detail = {
    1: `<h4>1. Read your question</h4><p>Protein needs for three lifting days.</p><p>Find an adult reference, then check its limits for training.</p>`,
    2: `<h4>2. Used relevant profile facts</h4><p>Age 22, 62 kg; lifts 3×/week.</p><p>EU reference for ${places[state.region]}.</p><p>No cycle data used.</p>`,
    3: `<h4>3. Your enabled sources only</h4><p class="source-row">${cite("efsa", "EFSA")}: adult protein reference.</p><p class="source-row">${cite("who", "WHO 2020")}: activity context.</p><p class="source-row muted">${cite("triangle", "Gezond Leven")}, ${cite("shc", "SHC")}: food; set aside.</p>`,
    4: `<h4>4. Protein passage verified</h4><blockquote>“0.83 g per kg of body weight per day”<cite>${cite("efsa", "[1] EFSA, adult reference")}</cite></blockquote><p>62 × 0.83 = 51.46 g/day.</p>`,
    5: `<h4>5. Safety and limits checked</h4><p>WHO covers activity, not protein.</p><p>These sources don’t set a lifting target.</p><p>General guidance, not medical care.</p>`
  };
  $("#trace-detail").innerHTML = detail[state.open];
  $$("[data-step]").forEach((button) => button.setAttribute("aria-expanded", String(button.dataset.step === state.open)));
}
function renderFood() {
  const week = food[state.region][state.season];
  const open = state.list === "open";
  $("[data-meals]").hidden = open;
  $("[data-shopping]").hidden = !open;
  $("[data-list]").textContent = open ? "Back to meal ideas" : "Make my shopping list";
  $("[data-list]").setAttribute("aria-expanded", String(open));
  $("[data-food-title]").innerHTML = open ? "Shopping<br>list." : "This week’s<br>food.";
  $("[data-meals]").innerHTML = week.meals.map(([name, note]) => `<li><div><h3>${name}</h3><p>${note}</p></div></li>`).join("");
  $("[data-shopping]").innerHTML = week.shops.map(([kind, items]) => `<section class="shop-group"><h3>${kind === "Market / mercado" ? "Market" : kind}</h3><p>${items}</p></section>`).join("");
}
function renderSession() {
  const views = {
    planned: `<p class="meta">Today’s session</p><h3>Full body, 40 min</h3><div class="session-actions"><button class="quiet" type="button" data-session="start">Start session</button><button class="quiet" type="button" data-session="swap">Not feeling it</button></div>`,
    start: `<p class="meta">Today’s session</p><h3>Ready when you are.</h3><div class="session-actions"><button class="quiet" type="button" data-session="planned">Back to today</button></div>`,
    swap: `<p class="meta">What’s making today harder?</p><div class="session-actions"><button class="quiet" type="button" data-session="tired">Tired</button><button class="quiet" type="button" data-session="busy">Busy</button><button class="quiet" type="button" data-session="pain">Ill or in pain</button></div><button class="quiet" type="button" data-session="planned">Cancel</button>`,
    tired: `<p class="meta">A smaller option, if it helps</p><h3>Gentle mobility, 10 min</h3><div class="session-actions"><button class="quiet" type="button" data-session="rest">Rest today</button><button class="quiet" type="button" data-session="planned">Keep my session</button></div>`,
    busy: `<p class="meta">A smaller option, if it helps</p><h3>Gentle mobility, 10 min</h3><div class="session-actions"><button class="quiet" type="button" data-session="rest">Rest today</button><button class="quiet" type="button" data-session="planned">Keep my session</button></div>`,
    pain: `<p class="meta">Rest is a good choice.</p><h3>Give yourself today off.</h3><p>If pain persists, speak to a doctor.</p>`,
    rest: `<p class="meta">Today’s session</p><h3>A rest day it is.</h3><button class="quiet" type="button" data-session="planned">Undo</button>`
  };
  $(".session").innerHTML = views[state.session];
}
function render() {
  for (const key of ["time", "season", "region"]) {
    root.dataset[key] = state[key];
    $(`select[name="${key}"]`).value = state[key];
  }
  const season = state.season[0].toUpperCase() + state.season.slice(1);
  $$("[data-place]").forEach((node) => node.textContent = `${season} in ${places[state.region]}`);
  $$("[data-stem]").forEach((node) => node.setAttribute("href", `#stem-${state.season}`));
  $("[data-greeting]").replaceChildren(document.createTextNode(greetings[state.time]), document.createElement("br"), document.createTextNode("Ada."));
  $("[data-light]").textContent = light[state.time];
  const idea = food[state.region][state.season].idea;
  $("[data-idea-title]").textContent = state.action === "later" ? "Here whenever you want it" : state.action === "dismiss" ? "Fewer food ideas, understood" : idea[0];
  $("[data-idea-body]").textContent = state.action === "later" ? "Your meal ideas will be waiting in Food." : state.action === "dismiss" ? "This kind of idea is paused until you choose it again." : idea[1].replace("€€", "€\u2060€");
  renderTrace(); renderFood(); renderSession();
  $("[data-follow-up]").hidden = state.follow === "open";
  $(".follow-up-form").hidden = state.follow !== "open";
  $(`input[name="pace"][value="${state.pace}"]`).checked = true;
  $("[data-pace-status]").textContent = state.saved !== "yes" ? "Nothing arrives until you choose." : state.pace === "off" ? "Saved. Ideas stay quiet until you ask." : state.pace === "sunday" ? "Saved. We’ll keep it to Sundays." : "Saved. A few gentle ideas each week.";
}
function goTo(name) {
  const screen = $(`[data-screen="${name}"]`);
  screen.closest(".phone").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "center", inline: "center" });
  screen.tabIndex = -1;
  screen.focus({ preventScroll: true });
  screen.classList.remove("panel-arrival");
  void screen.offsetWidth;
  screen.classList.add("panel-arrival");
}
$$(".shoji").forEach((nav) => {
  for (const [name, label] of [["today", "Today"], ["ask", "Ask"], ["food", "Food"], ["extra", "Pace"]]) {
    const button = document.createElement("button");
    button.type = "button"; button.dataset.go = name;
    button.innerHTML = `<i class="door" aria-hidden="true" data-fit-ignore></i><span>${label}</span>`;
    if (name === nav.closest("[data-screen]").dataset.screen) button.setAttribute("aria-current", "page");
    nav.append(button);
  }
});
$(".switches").addEventListener("change", (event) => { if (options[event.target.name]) update({ [event.target.name]: event.target.value }); });
document.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.dataset.go) goTo(button.dataset.go);
  if (button.dataset.step) update({ open: button.dataset.step });
  if (button.dataset.session) update({ session: button.dataset.session });
  if (button.hasAttribute("data-list")) update({ list: state.list === "open" ? "closed" : "open" });
  if (button.dataset.action === "try") { update({ list: "closed" }); goTo("food"); }
  if (["later", "dismiss"].includes(button.dataset.action)) update({ action: button.dataset.action });
  if (button.hasAttribute("data-follow-up")) { update({ follow: "open" }); $("#follow-up").focus(); }
  if (button.hasAttribute("data-continue")) update({ saved: "yes" });
  if (button.hasAttribute("data-skip")) update({ pace: "off", saved: "yes" });
});
$(".pace-options").addEventListener("change", (event) => update({ pace: event.target.value, saved: "no" }));
$(".follow-up-form").addEventListener("submit", (event) => { event.preventDefault(); update({ follow: "closed" }); $("[data-follow-up]").focus(); });
window.addEventListener("hashchange", () => { state = readHash(); render(); });
state = readHash();
render();
