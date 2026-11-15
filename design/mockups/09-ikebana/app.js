// Drives the preview switches, the URL hash and the one-card-at-a-time Today carousel.
const root = document.documentElement;
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];

const DEFAULTS = { time: "evening", season: "autumn", region: "kortrijk" };
const CLOCK = { morning: "08:10", day: "13:20", evening: "19:40", night: "23:30" };
const TIME_WORD = { morning: "morning", day: "day", evening: "evening", night: "night" };
const HUSH = {
  morning: "One thing at a time. Swipe when you're ready.",
  day: "Bloom set a few things aside for today. One at a time.",
  evening: "A slow end to the day. One thing at a time.",
  night: "Nothing needs doing now. These will keep until morning.",
};
const BREAKFAST = {
  kortrijk: { spring: "Oats with yoghurt and rhubarb", summer: "Oats with yoghurt and strawberries", autumn: "Oats with yoghurt and a pear", winter: "Warm porridge with an apple" },
  valencia: { spring: "Tostada with tomato and a yoghurt", summer: "Yoghurt with watermelon", autumn: "Tostada with tomato and a persimmon", winter: "Tostada with tomato and an orange" },
};
const SHOP_LABEL = { market: (r) => `At the ${r.market.toLowerCase()}`, supermarket: () => "At the supermarket", discount: () => "At the discount store" };
const CARD_NAMES = ["Rainy week ahead", "Full body strength, 40 minutes", "Two small next steps", "Food today"];

function readHash() {
  const params = new URLSearchParams(location.hash.slice(1));
  const state = { ...DEFAULTS };
  for (const key of Object.keys(DEFAULTS)) {
    const value = params.get(key);
    if (value && $(`input[name="${key}"][value="${value}"]`)) state[key] = value;
  }
  state.card = Math.min(4, Math.max(1, Number(params.get("card")) || 1));
  return state;
}

function article(word) {
  return /^[aeiou]/.test(word) ? "An" : "A";
}

function render() {
  const { time, season, region } = root.dataset;
  const place = BLOOM_DATA[region];
  const week = place.seasons[season];

  $$("[data-stem]").forEach((el) => el.setAttribute("href", `#stem-${season}`));
  $$("[data-flower]").forEach((el) => el.setAttribute("href", `#fl-${season}`));
  $$("[data-clock]").forEach((el) => (el.textContent = CLOCK[time]));

  $("[data-place]").textContent = `${article(season)} ${season} ${TIME_WORD[time]} in ${place.name}`;
  $("[data-greet]").textContent = BLOOM_GREETING[time];
  $("[data-hush]").textContent = HUSH[time];
  $("[data-idea-title]").textContent = week.idea[0];
  $("[data-idea-body]").textContent = week.idea[1];
  $("[data-breakfast]").textContent = BREAKFAST[region][season];
  $("[data-dinner]").textContent = week.meals[0][0];
  CARD_NAMES[0] = week.idea[0].split(":")[0];

  $("[data-week-lede]").textContent =
    `Four ideas for ${article(season).toLowerCase()} ${season} week in ${place.name}. Pick two or three.`;
  $("[data-meals]").replaceChildren(
    ...week.meals.map(([name, note], i) => {
      const li = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("aria-pressed", String(i < 2));
      button.innerHTML = "<b></b><span></span>";
      button.querySelector("b").textContent = name;
      button.querySelector("span").textContent = note;
      button.addEventListener("click", () => button.setAttribute("aria-pressed", String(button.getAttribute("aria-pressed") !== "true")));
      li.append(button);
      return li;
    }),
  );
  $("[data-shops]").replaceChildren(
    ...Object.entries(week.shop).map(([kind, items]) => {
      const p = document.createElement("p");
      p.innerHTML = "<b></b><span></span>";
      p.querySelector("b").textContent = SHOP_LABEL[kind](place);
      p.querySelector("span").textContent = items.map((item, i) => (i ? item[0].toLowerCase() + item.slice(1) : item)).join(", ");
      return p;
    }),
  );
  updatePager(currentCard());
}

// One card at a time on Today
const track = $("#track");
const buds = $$(".buds button");

function currentCard() {
  return Math.round(track.scrollLeft / track.clientWidth);
}

function updatePager(index) {
  buds.forEach((bud, i) => bud.setAttribute("aria-current", String(i === index)));
  $("[data-next]").textContent = index < 3 ? `Next: ${CARD_NAMES[index + 1]}` : "That's all for today.";
}

buds.forEach((bud, i) => bud.addEventListener("click", () => track.scrollTo({ left: i * track.clientWidth })));
track.addEventListener("scroll", () => updatePager(currentCard()), { passive: true });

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

window.addEventListener("hashchange", () => apply(readHash()));

const initial = readHash();
apply(initial);
track.style.scrollBehavior = "auto";
track.scrollLeft = (initial.card - 1) * track.clientWidth;
track.style.scrollBehavior = "";
updatePager(initial.card - 1);

// Verification helper: #scroll=end shows the bottom of every phone screen.
if (new URLSearchParams(location.hash.slice(1)).get("scroll") === "end") {
  document.querySelectorAll(".screen").forEach((screen) => (screen.scrollTop = screen.scrollHeight));
}
