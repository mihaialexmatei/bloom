// Static sample states. No network requests or model calls.
// Hash: time, season, region, open=0..5 (one seal at a time), list=open, screen=today|ask|food|extra.
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const defaults = { time: "evening", season: "autumn", region: "kortrijk", open: "4", list: "closed" };
const allowed = { time: ["morning", "day", "evening", "night"], season: ["spring", "summer", "autumn", "winter"], region: ["kortrijk", "valencia"], open: ["0", "1", "2", "3", "4", "5"], list: ["closed", "open"] };
const clocks = { morning: "08:10", day: "13:20", evening: "19:40", night: "23:30" };
const greetings = { morning: "Good morning,", day: "Hello,", evening: "Good evening,", night: "Rest easy," };
const menus = {
  kortrijk: {
    spring: { title: "Asparagus for a simple supper", body: "Market asparagus and eggs, picked for your €€ budget.", meals: [["Asparagus and egg toast", "One pan, ten minutes."], ["Pea and mint pasta", "Frozen peas work too."], ["Rhubarb yoghurt pot", "Something a little sweet."]], shops: [["Market", "Asparagus, rhubarb, mint"], ["Supermarket", "Eggs, bread, yoghurt"], ["Discount store", "Frozen peas, pasta"]] },
    summer: { title: "Three dinners for warmer days", body: "Tomatoes and courgettes, within €€.", meals: [["Tomato and bean salad", "No oven needed."], ["Courgette frittata", "Save half for tomorrow."], ["Strawberries and cream", "A summer favourite."]], shops: [["Market", "Tomatoes, courgettes, strawberries"], ["Supermarket", "Eggs, feta, cream"], ["Discount store", "White beans, bread"]] },
    autumn: { title: "Three soups for rainy evenings", body: "Pumpkin and leeks, picked for your €€ budget.", meals: [["Pumpkin and lentil soup", "Make a little extra."], ["Mushroom and leek pasta", "One pan, twenty minutes."], ["Baked cinnamon apple", "For a slow evening."]], shops: [["Market", "Pumpkin, leeks, mushrooms, apples"], ["Supermarket", "Red lentils, stock"], ["Discount store", "Pasta, cinnamon"]] },
    winter: { title: "A warm bowl for cold days", body: "Leeks and potatoes from your usual shops, within €€.", meals: [["Carrot stoemp and egg", "Ready in twenty-five minutes."], ["Leek and potato soup", "Freezes well, too."], ["Hot chocolate and speculoos", "Something warm and sweet."]], shops: [["Market", "Carrots, leeks, potatoes"], ["Supermarket", "Eggs, milk, cocoa"], ["Discount store", "Speculoos"]] }
  },
  valencia: {
    spring: { title: "Artichokes for two easy dinners", body: "Artichokes and peas from the market, within your €€ budget.", meals: [["Artichoke and pea rice", "One pan, two dinners."], ["Broad bean toast", "A quick spring lunch."], ["Cinnamon natillas", "Something soft and sweet."]], shops: [["Market", "Artichokes, broad beans, mint"], ["Supermarket", "Rice, milk, bread"], ["Discount store", "Frozen peas, cinnamon"]] },
    summer: { title: "Gazpacho for a warmer week", body: "Market tomatoes and peppers, picked for your €€ budget.", meals: [["Gazpacho and chickpeas", "No stove needed."], ["Pisto with a fried egg", "Seasonal vegetables, one pan."], ["Horchata and fartons", "A Valencian favourite."]], shops: [["Market", "Tomatoes, peppers, cucumber"], ["Supermarket", "Chickpeas, eggs"], ["Discount store", "Horchata, fartons"]] },
    autumn: { title: "One tray, two autumn dinners", body: "Squash and chickpeas from your usual shops, within €€.", meals: [["Squash and chickpea tray", "Save half for tomorrow."], ["Arroz al horno", "Oven rice with chickpeas."], ["Persimmon and yoghurt", "Soft and in season."]], shops: [["Market", "Squash, persimmons"], ["Supermarket", "Chickpeas, rice, yoghurt"], ["Discount store", "Olive oil, paprika"]] },
    winter: { title: "Orange season, a fresh lunch", body: "Market oranges and cupboard lentils, within your €€ budget.", meals: [["Orange and lentil salad", "Add a little fennel."], ["Chickpea and chard stew", "A warm bowl for later."], ["Tortilla de patatas", "Half tonight, half tomorrow."]], shops: [["Market", "Oranges, fennel, chard"], ["Supermarket", "Chickpeas, eggs, potatoes"], ["Discount store", "Lentils"]] }
  }
};

function readState() {
  const params = new URLSearchParams(location.hash.slice(1));
  return Object.fromEntries(Object.entries(defaults).map(([key, fallback]) => [key, allowed[key].includes(params.get(key)) ? params.get(key) : fallback]));
}
let state = readState();
function setState(patch) {
  state = { ...state, ...patch };
  const params = new URLSearchParams(location.hash.slice(1));
  for (const [key, value] of Object.entries(state)) params.set(key, value);
  history.replaceState(null, "", `#${params}`);
  render();
}
function openStep(number) {
  $$(".trace > li > button").forEach((button, index) => {
    const open = index + 1 === number;
    button.setAttribute("aria-expanded", String(open));
    $("#" + button.getAttribute("aria-controls")).hidden = !open;
    button.querySelector(".expand").textContent = open ? "−" : "+";
  });
}
function render() {
  for (const key of ["time", "season", "region"]) {
    document.documentElement.dataset[key] = state[key];
    $(`.switches select[name="${key}"]`).value = state[key];
  }
  $$('[data-clock]').forEach((node) => { node.textContent = clocks[state.time]; });
  $$('[data-stem]').forEach((node) => { node.setAttribute("href", `#stem-${state.season}`); });
  const place = state.region === "valencia" ? "Valencia" : "Kortrijk";
  const context = `${state.season[0].toUpperCase() + state.season.slice(1)} in ${place}`;
  $("[data-place]").textContent = context;
  $("[data-week-place]").textContent = context;
  const greeting = $("[data-greeting]");
  greeting.replaceChildren(document.createTextNode(greetings[state.time]), document.createElement("br"), document.createTextNode("Ada."));
  const menu = menus[state.region][state.season];
  $("[data-idea-title]").textContent = menu.title;
  $("[data-idea-body]").textContent = menu.body;
  $("[data-meals]").replaceChildren(...menu.meals.map(([name, note]) => {
    const li = document.createElement("li");
    const h3 = document.createElement("h3"); h3.textContent = name;
    const p = document.createElement("p"); p.textContent = note;
    li.append(h3, p); return li;
  }));
  $("[data-shops]").replaceChildren(...menu.shops.map(([kind, items]) => {
    const group = document.createElement("section");
    const h3 = document.createElement("h3"); h3.textContent = kind;
    const p = document.createElement("p"); p.textContent = items;
    group.append(h3, p); return group;
  }));
  const listOpen = state.list === "open";
  $("#meal-view").hidden = listOpen;
  $("#shopping-view").hidden = !listOpen;
  $("[data-shopping]").setAttribute("aria-expanded", String(listOpen));
  $("[data-shopping]").textContent = listOpen ? "Back to meals" : "Shopping list";
  openStep(Number(state.open));
}
$(".switches").addEventListener("change", (event) => setState({ [event.target.name]: event.target.value }));
$$(".trace > li > button").forEach((button, index) => button.addEventListener("click", () => setState({ open: button.getAttribute("aria-expanded") === "true" ? "0" : String(index + 1) })));
$("[data-shopping]").addEventListener("click", () => setState({ list: state.list === "open" ? "closed" : "open" }));
function navigate(screen) {
  document.getElementById(screen).scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center", inline: "center" });
  const target = $(`[data-screen="${screen}"]`);
  target.tabIndex = -1;
  target.focus({ preventScroll: true });
}
$$("[data-nav]").forEach((link) => link.addEventListener("click", (event) => {
  event.preventDefault();
  const params = new URLSearchParams(location.hash.slice(1)); params.set("screen", link.dataset.nav);
  history.replaceState(null, "", `#${params}`); navigate(link.dataset.nav);
}));
let toastTimer;
function notify(message) {
  clearTimeout(toastTimer); $(".toast").textContent = message; $(".toast").hidden = false;
  toastTimer = setTimeout(() => { $(".toast").hidden = true; }, 3500);
}
$("[data-try]").addEventListener("click", () => { setState({ list: "closed" }); navigate("food"); });
$("[data-later]").addEventListener("click", () => { $(".idea").hidden = true; notify("Set aside for later. No reminder today."); });
$("[data-mute]").addEventListener("click", () => { $(".idea").hidden = true; notify("Food ideas paused for this preview."); });
const dialog = $(".action-dialog");
function showDialog(html) { $("[data-dialog-content]").innerHTML = html; dialog.showModal(); }
$("[data-start]").addEventListener("click", () => {
  showDialog('<h2>Full body strength</h2><p>Start with your usual warm-up, at your own pace.</p><button type="button" data-finish>Finish preview</button>');
  $("[data-finish]").onclick = () => { dialog.close(); notify("Your session preview is complete."); };
});
$("[data-swap]").addEventListener("click", () => {
  showDialog('<h2>What would help today?</h2><button type="button" data-reason="tired">I’m tired</button><button type="button" data-reason="sore">I’m sore</button><button type="button" data-reason="busy">I’m busy</button><button type="button" data-reason="pain">I’m ill or in pain</button>');
  $$('[data-reason]').forEach((button) => { button.onclick = () => {
    const rest = button.dataset.reason === "pain";
    showDialog(rest ? '<h2>Rest today</h2><p>If symptoms persist, check with your doctor.</p><button type="button" data-accept>Choose rest</button>' : '<h2>A smaller session?</h2><p>Ten minutes of gentle mobility, or rest if you prefer.</p><button type="button" data-accept>Choose mobility</button><button type="button" data-rest>Rest today</button>');
    $("[data-accept]").onclick = () => { $("[data-session]").textContent = rest ? "A rest day, at your pace" : "Gentle mobility, 10 min"; dialog.close(); };
    if ($("[data-rest]")) $("[data-rest]").onclick = () => { $("[data-session]").textContent = "A rest day, at your pace"; dialog.close(); };
  }; });
});
$("[data-follow-up]").addEventListener("click", () => {
  showDialog('<h2>A little more context?</h2><label for="followup">Your question</label><textarea id="followup" rows="3" placeholder="What would you like to ask?"></textarea><p>This is a static study; questions aren’t sent.</p>');
});
$("[data-continue]").addEventListener("click", () => notify(`Preview choice saved: ${$('input[name="pace"]:checked').value.toLowerCase()}.`));
$("[data-skip]").addEventListener("click", () => { $('input[name="pace"][value="Keep ideas off"]').checked = true; notify("Skipped. Proactive ideas stay off."); });
window.addEventListener("hashchange", () => { state = readState(); render(); });
render();
