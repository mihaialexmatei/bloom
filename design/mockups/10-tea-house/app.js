// Drives the preview switches, the URL hash and the seasonal menu content.
const root = document.documentElement;
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];

const DEFAULTS = { time: "evening", season: "autumn", region: "kortrijk" };
const CLOCK = { morning: "08:10", day: "13:20", evening: "19:40", night: "23:30" };
const MENU_NAME = { morning: "This morning's menu", day: "Today's menu", evening: "Tonight's menu", night: "The late menu" };
const DRINK_LABEL = { morning: "Drink of the morning", day: "Drink of the afternoon", evening: "Drink of the evening", night: "Before bed" };
const DRINKS = {
  morning: { spring: "Fresh mint tea", summer: "Iced coffee with milk", autumn: "A milky coffee with cinnamon", winter: "Hot milk with a little honey" },
  day: { spring: "Elderflower water", summer: "Water with cucumber and mint", autumn: "Apple and ginger tea", winter: "Rooibos with a slice of orange" },
  evening: { spring: "Chamomile with lemon", summer: "Iced hibiscus tea", autumn: "Chamomile with a spoon of honey", winter: "Warm spiced apple juice" },
  night: { spring: "Lemon balm tea", summer: "A glass of cool water", autumn: "Warm milk with cinnamon", winter: "Warm milk with honey" },
};
const BREAKFAST = {
  kortrijk: { spring: "Oats with yoghurt and rhubarb", summer: "Oats with yoghurt and strawberries", autumn: "Oats with yoghurt and a pear", winter: "Warm porridge with an apple" },
  valencia: { spring: "Tostada with tomato and a yoghurt", summer: "Yoghurt with watermelon", autumn: "Tostada with tomato and a persimmon", winter: "Tostada with tomato and an orange" },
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
  $("[data-breakfast]").textContent = BREAKFAST[region][season];
  $("[data-dinner]").textContent = week.meals[0][0];
  $("[data-dinner-dish]").setAttribute("href", `#dish-${week.meals[0][2]}`);

  const seasonName = season[0].toUpperCase() + season.slice(1);
  $("[data-week-sub]").textContent = `${seasonName} in ${place.name}. Pick two or three, the rest of the week is yours.`;
  $("[data-dishes]").replaceChildren(
    ...week.meals.map(([name, note, dish], i) => {
      const button = el("button");
      button.type = "button";
      button.setAttribute("aria-pressed", String(i < 2));
      button.addEventListener("click", () => button.setAttribute("aria-pressed", String(button.getAttribute("aria-pressed") !== "true")));
      const text = el("div");
      text.append(el("b", "", name), el("span", "", note));
      button.append(svgUse(`dish-${dish}`, "0 0 60 44"), text);
      const li = el("li");
      li.append(button);
      return li;
    }),
  );
  renderBags();
}

function renderBags() {
  const place = BLOOM_DATA[root.dataset.region];
  const week = place.seasons[root.dataset.season];
  const forTwo = $(".for-two").getAttribute("aria-pressed") === "true";
  $("[data-bags]").replaceChildren(
    ...Object.entries(week.shop).map(([kind, items]) => {
      const row = el("div");
      const text = el("p");
      text.append(el("b", "", SHOPS[kind].label(place)), el("span", "", lowerAfterFirst(items) + (forTwo ? ", all twice" : "")));
      row.append(svgUse(SHOPS[kind].icon, "0 0 40 44"), text);
      return row;
    }),
  );
}

function apply(state) {
  for (const key of Object.keys(DEFAULTS)) {
    root.dataset[key] = state[key];
    $(`input[name="${key}"][value="${state[key]}"]`).checked = true;
  }
  render();
}

$(".switches").addEventListener("change", (event) => {
  root.dataset[event.target.name] = event.target.value;
  const params = new URLSearchParams(Object.keys(DEFAULTS).map((key) => [key, root.dataset[key]]));
  history.replaceState(null, "", `#${params}`);
  render();
});

$(".for-two").addEventListener("click", (event) => {
  const button = event.currentTarget;
  button.setAttribute("aria-pressed", String(button.getAttribute("aria-pressed") !== "true"));
  renderBags();
});

window.addEventListener("hashchange", () => apply(readHash()));
apply(readHash());

// Verification helper: #scroll=end shows the bottom of every phone screen.
if (new URLSearchParams(location.hash.slice(1)).get("scroll") === "end") {
  document.querySelectorAll(".screen").forEach((screen) => (screen.scrollTop = screen.scrollHeight));
}
