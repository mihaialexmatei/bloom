// Drives the preview switches, the URL hash, the tappable trace steps and the shopping list.
// Hash keys: time, season, region, open (trace step 1-5 shown open, 0 for none), list=open.
const root = document.documentElement;
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];

const DEFAULTS = { time: "evening", season: "autumn", region: "kortrijk" };
const CLOCK = { morning: "08:10", day: "13:20", evening: "19:40", night: "23:30" };
const SHOP_LABEL = { market: (place) => place.market, supermarket: () => "Supermarket", discount: () => "Discount store" };

function readHash() {
  const params = new URLSearchParams(location.hash.slice(1));
  const state = { ...DEFAULTS };
  for (const key of Object.keys(DEFAULTS)) {
    const value = params.get(key);
    if (value && $(`input[name="${key}"][value="${value}"]`)) state[key] = value;
  }
  const open = Number(params.get("open") ?? 4);
  state.open = Number.isInteger(open) && open >= 0 && open <= 5 ? open : 4;
  state.list = params.get("list") === "open";
  return state;
}

function article(word) {
  return /^[aeiou]/.test(word) ? "An" : "A";
}

function lowerAfterFirst(items) {
  return items.map((item, i) => (i ? item[0].toLowerCase() + item.slice(1) : item)).join(", ");
}

function render() {
  const { time, season, region } = root.dataset;
  const place = BLOOM_DATA[region];
  const week = place.seasons[season];

  $$("[data-stem]").forEach((node) => node.setAttribute("href", `#stem-${season}`));
  $$("[data-flower]").forEach((node) => node.setAttribute("href", `#fl-${season}`));
  $$("[data-clock]").forEach((node) => (node.textContent = CLOCK[time]));

  $("[data-place]").textContent = `${article(season)} ${season} ${time} in ${place.name}`;
  $("[data-greet]").textContent = BLOOM_GREETING[time];
  $("[data-idea-title]").textContent = week.idea[0];
  $("[data-idea-body]").textContent = week.idea[1];

  $("[data-week-lede]").textContent = `Three ideas for ${article(season).toLowerCase()} ${season} week in ${place.name}.`;
  $("[data-meals]").replaceChildren(
    ...week.meals.map(([name, note], i) => {
      const li = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("aria-pressed", String(i < 2));
      const b = document.createElement("b");
      const span = document.createElement("span");
      b.textContent = name;
      span.textContent = note;
      button.append(b, span);
      button.addEventListener("click", () => button.setAttribute("aria-pressed", String(button.getAttribute("aria-pressed") !== "true")));
      li.append(button);
      return li;
    }),
  );

  const groups = Object.entries(week.shop);
  const count = groups.reduce((sum, [, items]) => sum + items.length, 0);
  $("[data-list-label]").textContent = `Shopping list, ${count} things`;
  $("[data-shops]").replaceChildren(
    ...groups.map(([kind, items]) => {
      const p = document.createElement("p");
      const b = document.createElement("b");
      b.textContent = SHOP_LABEL[kind](place);
      p.append(b, lowerAfterFirst(items));
      return p;
    }),
  );
}

// Trace: one step open at a time
const steps = $$(".trace > li > button");
function openStep(number) {
  steps.forEach((button, i) => {
    const open = i + 1 === number;
    button.setAttribute("aria-expanded", String(open));
    document.getElementById(button.getAttribute("aria-controls")).hidden = !open;
  });
}
steps.forEach((button, i) =>
  button.addEventListener("click", () => openStep(button.getAttribute("aria-expanded") === "true" ? 0 : i + 1)),
);

// Shopping list behind one button
const listToggle = $(".list-toggle");
function setList(open) {
  listToggle.setAttribute("aria-expanded", String(open));
  $("#shop-list").hidden = !open;
}
listToggle.addEventListener("click", () => setList(listToggle.getAttribute("aria-expanded") !== "true"));

function apply(state) {
  for (const key of Object.keys(DEFAULTS)) {
    root.dataset[key] = state[key];
    $(`input[name="${key}"][value="${state[key]}"]`).checked = true;
  }
  render();
  openStep(state.open);
  setList(state.list);
}

$(".switches").addEventListener("change", (event) => {
  root.dataset[event.target.name] = event.target.value;
  const params = new URLSearchParams(Object.keys(DEFAULTS).map((key) => [key, root.dataset[key]]));
  history.replaceState(null, "", `#${params}`);
  render();
});

window.addEventListener("hashchange", () => apply(readHash()));
apply(readHash());
