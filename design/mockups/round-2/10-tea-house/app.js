// Drives the preview switches, the URL hash, the seasonal tiles and the tappable recipe steps.
// Hash keys: time, season, region, open (recipe step 1-5 shown open, 0 for none).
const root = document.documentElement;
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];

const DEFAULTS = { time: "evening", season: "autumn", region: "kortrijk" };
const CLOCK = { morning: "08:10", day: "13:20", evening: "19:40", night: "23:30" };
const MENU_NAME = { morning: "This morning's menu", day: "Today's menu", evening: "Tonight's menu", night: "The late menu" };
const DRINK_LABEL = { morning: "Drink of the morning", day: "Drink of the day", evening: "Drink of the evening", night: "Before bed" };
const DRINKS = {
  morning: { spring: "Fresh mint tea", summer: "Iced coffee", autumn: "Cinnamon coffee", winter: "Hot milk and honey" },
  day: { spring: "Elderflower water", summer: "Cucumber water", autumn: "Apple ginger tea", winter: "Rooibos and orange" },
  evening: { spring: "Chamomile and lemon", summer: "Iced hibiscus tea", autumn: "Chamomile and honey", winter: "Spiced apple juice" },
  night: { spring: "Lemon balm tea", summer: "A glass of cool water", autumn: "Cinnamon milk", winter: "Warm milk and honey" },
};
const SHOPS = {
  market: { icon: "basket", label: (place) => `At the ${place.market.toLowerCase()}` },
  supermarket: { icon: "bag", label: () => "At the supermarket" },
  discount: { icon: "bag", label: () => "At the discount store" },
};

function readHash() {
  const params = new URLSearchParams(location.hash.slice(1));
  const state = { ...DEFAULTS };
  for (const key of Object.keys(DEFAULTS)) {
    const value = params.get(key);
    if (value && $(`input[name="${key}"][value="${value}"]`)) state[key] = value;
  }
  const open = Number(params.get("open") ?? 4);
  state.open = Number.isInteger(open) && open >= 0 && open <= 5 ? open : 4;
  return state;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function svgUse(id, viewBox) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", viewBox);
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS(ns, "use");
  use.setAttribute("href", `#${id}`);
  svg.append(use);
  return svg;
}

function lowerAfterFirst(items) {
  return items.map((item, i) => (i ? item[0].toLowerCase() + item.slice(1) : item)).join(", ");
}

function render() {
  const { time, season, region } = root.dataset;
  const place = BLOOM_DATA[region];
  const week = place.seasons[season];

  $$("[data-clock]").forEach((node) => (node.textContent = CLOCK[time]));
  $("[data-menu-name]").textContent = MENU_NAME[time];
  $("[data-greet]").textContent = BLOOM_GREETING[time];
  $("[data-drink-label]").textContent = DRINK_LABEL[time];
  $("[data-drink]").textContent = DRINKS[time][season];
  $("[data-idea-title]").textContent = week.idea[0];
  $("[data-idea-body]").textContent = week.idea[1];
  $("[data-dinner]").textContent = week.meals[0][0];
  $("[data-dinner-dish]").setAttribute("href", `#dish-${week.meals[0][2]}`);

  const seasonName = season[0].toUpperCase() + season.slice(1);
  $("[data-week-sub]").textContent = `${seasonName} in ${place.name}. Pick two or three.`;
  $("[data-dishes]").replaceChildren(
    ...week.meals.map(([name, note, dish], i) => {
      const tile = el("div", i === 0 ? "tile dish-big" : "tile");
      const button = el("button", "dish");
      button.type = "button";
      button.setAttribute("aria-pressed", String(i < 2));
      button.addEventListener("click", () => button.setAttribute("aria-pressed", String(button.getAttribute("aria-pressed") !== "true")));
      button.append(svgUse(`dish-${dish}`, "0 0 60 44"), el("b", "", name), el("span", "", note));
      tile.append(button);
      return tile;
    }),
  );
  $("[data-bags]").replaceChildren(
    ...Object.entries(week.shop).map(([kind, items]) => {
      const li = el("li");
      const text = el("p");
      text.append(el("b", "", SHOPS[kind].label(place)), el("span", "", lowerAfterFirst(items)));
      li.append(svgUse(SHOPS[kind].icon, "0 0 40 44"), text);
      return li;
    }),
  );
}

// Recipe card: one step open at a time
const steps = $$(".method > li > button");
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

function apply(state) {
  for (const key of Object.keys(DEFAULTS)) {
    root.dataset[key] = state[key];
    $(`input[name="${key}"][value="${state[key]}"]`).checked = true;
  }
  render();
  openStep(state.open);
}

$(".switches").addEventListener("change", (event) => {
  root.dataset[event.target.name] = event.target.value;
  const params = new URLSearchParams(Object.keys(DEFAULTS).map((key) => [key, root.dataset[key]]));
  history.replaceState(null, "", `#${params}`);
  render();
});

window.addEventListener("hashchange", () => apply(readHash()));
apply(readHash());
