// 07 Paper cut, round 2: preview switches, regional food content and the small interactions.
const root = document.documentElement;
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Meal: [name, one short line, bowl colour, topping colour, is a treat].
const REGIONS = {
  kortrijk: {
    name: "Kortrijk",
    country: "Belgium",
    shops: ["Market", "Supermarket", "Discount store"],
    seasons: {
      spring: {
        idea: ["Asparagus is in: 3 easy ideas", "Egg on toast, pea pasta and a rhubarb crumble."],
        meals: [
          ["Asparagus and egg on toast", "Ten minutes, and at its best now.", "#efe6bf", "#f4c94e"],
          ["Pea and mint pasta", "Frozen peas work just as well.", "#a6d07f", "#f3ead0"],
          ["Rhubarb crumble", "Something sweet for Sunday.", "#e895ab", "#d9b47c", true],
        ],
        list: [["asparagus", "rhubarb", "mint"], ["eggs", "bread", "frozen peas"], ["pasta", "oats"]],
      },
      summer: {
        idea: ["Warm week ahead: 3 easy summer plates", "Bean salad, courgette frittata and strawberries with yoghurt."],
        meals: [
          ["Tomato and white bean salad", "No cooking, ready in five minutes.", "#ee6d58", "#f1e8d4"],
          ["Courgette frittata", "Warm tonight, cold tomorrow.", "#9ccb74", "#f4d36a"],
          ["Strawberries with yoghurt", "Or an ice cream in the park.", "#ef6f7d", "#fbf3ea", true],
        ],
        list: [["tomatoes", "courgettes", "strawberries"], ["eggs", "yoghurt", "basil"], ["white beans", "noodles"]],
      },
      autumn: {
        idea: ["Rainy week ahead: 3 cozy dinners", "Pumpkin soup, leek stoemp and an apple crumble."],
        meals: [
          ["Pumpkin and red lentil soup", "Four bowls, so lunch is sorted.", "#f0a04b", "#f6e3c4"],
          ["Leek stoemp with an egg", "A Flemish classic for very little.", "#d8e3a8", "#f6d36b"],
          ["Apple and pear crumble", "For a rainy Sunday.", "#e2b26a", "#d98c66", true],
        ],
        list: [["pumpkin", "leeks", "apples"], ["eggs", "potatoes", "yoghurt"], ["red lentils", "oats"]],
      },
      winter: {
        idea: ["Cold week ahead: 3 warming dishes", "Leek stew, witloof gratin and a waffle for Sunday."],
        meals: [
          ["Leek and potato stew", "Cheap, filling and in season.", "#e3e5b8", "#c9b48a"],
          ["Witloof gratin", "The bitter edge goes soft.", "#f1e6b4", "#e2a44f"],
          ["Hot chocolate and a waffle", "For a grey afternoon.", "#8a5a3e", "#f1d59a", true],
        ],
        list: [["leeks", "witloof", "sprouts"], ["milk", "cheese", "potatoes"], ["chickpeas", "cocoa"]],
      },
    },
  },
  valencia: {
    name: "Valencia",
    country: "Spain",
    shops: ["Mercado", "Supermarket", "Discount store"],
    seasons: {
      spring: {
        idea: ["Artichokes are in: 3 easy ideas", "Artichoke rice, broad beans with egg, strawberries after."],
        meals: [
          ["Artichoke and pea rice", "No paella pan needed.", "#b8cf7c", "#f4dc8c"],
          ["Broad beans with egg", "Young beans need a few minutes.", "#9fd08a", "#f6d36b"],
          ["Strawberries with cream", "At their sweetest now.", "#ee6372", "#fbf1ea", true],
        ],
        list: [["artichokes", "broad beans", "strawberries"], ["eggs", "round rice", "cream"], ["frozen peas", "olive oil"]],
      },
      summer: {
        idea: ["Hot week ahead: 3 cool lunches", "Gazpacho, a peach salad and horchata in the afternoon."],
        meals: [
          ["Gazpacho with chickpeas", "Cold, quick and very July.", "#e8564a", "#f3dfc0"],
          ["Tomato and peach salad", "Sweet and salty, no stove.", "#f29a5c", "#fbf2e1"],
          ["Horchata with fartons", "A cold treat on a hot day.", "#f6efdc", "#e6c483", true],
        ],
        list: [["tomatoes", "peaches", "cucumber"], ["fresh cheese", "bread", "horchata"], ["chickpeas", "olive oil"]],
      },
      autumn: {
        idea: ["Mild week ahead: 3 seasonal bowls", "Squash with chickpeas, lentil salad and warm chestnuts."],
        meals: [
          ["Squash with chickpeas", "Roast once, eat twice.", "#f0a04b", "#e9cf97"],
          ["Pomegranate and lentil salad", "Bright, and good for lunch boxes.", "#c93e55", "#a68a62"],
          ["Roasted chestnuts", "Warm from the street stall.", "#8a5a3e", "#d8b07a", true],
        ],
        list: [["squash", "pomegranates", "sweet potato"], ["yoghurt", "spinach", "bread"], ["lentils", "chickpeas"]],
      },
      winter: {
        idea: ["Citrus season: 3 bright dinners", "Orange and fennel salad, baked rice and Sunday churros."],
        meals: [
          ["Orange, fennel and lentils", "Oranges from down the road.", "#f39a3a", "#cfe0a6"],
          ["Baked vegetable rice", "Arròs al forn, in one dish.", "#e2a44f", "#b5cf7c"],
          ["Hot chocolate with churros", "A Sunday treat.", "#7a4b33", "#e8c27e", true],
        ],
        list: [["oranges", "fennel", "cauliflower"], ["eggs", "round rice", "bread"], ["lentils", "cocoa"]],
      },
    },
  },
};

const GREETING = { morning: "Good morning, Ada", day: "Hi Ada", evening: "Good evening, Ada", night: "Still up, Ada?" };
const LIGHT = { morning: "soft", day: "bright", evening: "calm", night: "quiet" };
const PART = { morning: "morning", day: "afternoon", evening: "evening", night: "night" };
const SESSION = {
  morning: "Push day, about 40 minutes",
  day: "Push day, about 40 minutes",
  evening: "Push day, still open tonight",
  night: "Push day can wait for tomorrow",
};

// The decision trace: one line per step, the details open on tap (one at a time).
const STEPS = [
  ["Read your question", ["How much a day, and from which foods.", "No warning signs, so Bloom can answer."]],
  ["Used: 62 kg, lifts 3×/week", ["Weight only turns g per kg into grams.", "Not used: sleep, cycle, last week's meals."]],
  ["Sources: EFSA, WHO, Gezond Leven", ["Only the sources you switched on.", "EFSA first: EU values apply in {country}.", "Set aside: WHO advice for children."]],
  ["Quotes checked, 3 of 3", ["<q>…a PRI of 0.83 g protein/kg body weight per day…</q>", "EFSA 2012, found word for word."]],
  ["Safety check passed", ["No doses, no pressure words.", "Kidney condition? Ask your GP first."]],
];

const SHEETS = [["today", "Today"], ["ask", "Ask"], ["food", "Food"], ["more", "More"]];

const $ = (sel, scope = document) => scope.querySelector(sel);
const el = (tag, cls, text) => Object.assign(document.createElement(tag), cls ? { className: cls } : {}, text ? { textContent: text } : {});

function bowl([, , main, side]) {
  return `<svg viewBox="0 0 76 60" aria-hidden="true">
    <ellipse cx="38" cy="26" rx="30" ry="9" fill="${main}"/>
    <circle cx="28" cy="23" r="5" fill="${side}"/><circle cx="44" cy="21" r="4" fill="${side}"/><circle cx="51" cy="27" r="3" fill="#fff" opacity="0.7"/>
    <path d="M6 28 h64 c0 16 -14 26 -32 26 S6 44 6 28Z" fill="var(--paper)"/>
    <path d="M14 40 c8 4 40 4 48 0" stroke="var(--petal)" stroke-width="3" fill="none" stroke-linecap="round"/>
  </svg>`;
}

function miniSky() {
  return `<svg viewBox="0 0 374 92" preserveAspectRatio="none" aria-hidden="true">
    <rect width="374" height="92" fill="var(--sky-back)"/>
    <g filter="url(#cut)"><path d="M-10 46 C80 30 170 52 250 38 S350 34 384 42 V100 H-10Z" fill="var(--sky-mid)"/></g>
    <g filter="url(#cut)"><path d="M-10 74 C70 56 140 60 200 70 C270 80 320 58 384 64 V100 H-10Z" fill="var(--hill-far)"/></g>
    <g filter="url(#cut-soft)" fill="var(--petal)"><circle cx="330" cy="52" r="4"/><circle cx="337" cy="56" r="4"/><circle cx="333" cy="62" r="4"/><circle cx="325" cy="58" r="4"/><circle cx="331" cy="57" r="2.5" fill="var(--petal-2)"/></g>
    <rect width="374" height="92" style="fill:var(--shade);opacity:var(--shade-alpha)"/>
  </svg>`;
}

// Each screen is a pile of four sheets. The open one lies in front; the others sit a little higher
// behind it, so only their folder tabs and top edges show.
function buildDecks() {
  document.querySelectorAll(".deck").forEach((deck) => {
    const active = deck.dataset.active;
    const slot = SHEETS.findIndex(([id]) => id === active);
    const front = $(".sheet.front", deck);
    front.dataset.sheet = active;
    front.style.setProperty("--slot", slot);
    const tab = el("span", "ftab", SHEETS[slot][1]);
    tab.setAttribute("aria-hidden", "true");
    front.prepend(tab);
    const others = SHEETS.map((s, i) => [s, i]).filter(([, i]) => i !== slot)
      .sort(([, a], [, b]) => Math.abs(a - slot) - Math.abs(b - slot) || a - b);
    others.forEach(([[id, label], i], depth) => {
      const back = el("div", "sheet back");
      back.dataset.sheet = id;
      back.setAttribute("aria-hidden", "true");
      back.style.setProperty("--slot", i);
      back.style.setProperty("--d", depth + 1);
      back.append(el("span", "ftab", label));
      deck.prepend(back);
    });
  });
}

function buildSteps() {
  $("#steps").replaceChildren(...STEPS.map(([label], i) => {
    const li = el("li", "step");
    const button = el("button");
    button.type = "button";
    button.setAttribute("aria-expanded", "false");
    button.append(el("span", "num", String(i + 1)), el("span", "label", label));
    const detail = el("div", "detail");
    detail.hidden = true;
    li.append(button, detail);
    button.addEventListener("click", () => openStep(li.dataset.open === "true" ? -1 : i));
    return li;
  }));
}

function openStep(index) {
  document.querySelectorAll(".step").forEach((li, i) => {
    const open = i === index;
    li.dataset.open = String(open);
    $("button", li).setAttribute("aria-expanded", String(open));
    $(".detail", li).hidden = !open;
  });
}

function fillStepDetails(country) {
  document.querySelectorAll(".step").forEach((li, i) => {
    $(".detail", li).innerHTML = STEPS[i][1].map((line) => `<span>${line.replace("{country}", country)}</span>`).join("");
  });
}

function render() {
  const { time, season, region } = root.dataset;
  const place = REGIONS[region];
  const s = place.seasons[season];
  $("#greeting").textContent = GREETING[time];
  $("#weather").textContent = `A ${LIGHT[time]} ${season} ${PART[time]} in ${place.name}.`;
  $("#idea-title").textContent = s.idea[0];
  $("#idea-text").textContent = s.idea[1];
  if ($("#swap")) $("#session-title").textContent = SESSION[time];
  fillStepDetails(place.country);

  $("#week-intro").textContent = `${season[0].toUpperCase() + season.slice(1)} in ${place.name}, about €€ for the week.`;
  $("#meals").replaceChildren(...s.meals.map((m) => {
    const card = el("article", `slip meal${m[4] ? " treat" : ""}`);
    card.innerHTML = bowl(m);
    const text = el("div");
    text.append(el("h3", "", m[0]), el("p", "", m[1]));
    card.append(text);
    return card;
  }));
  $("#bag").replaceChildren(...place.shops.flatMap((shop, i) => [el("dt", "", shop), el("dd", "", s.list[i].join(", "))]));
  document.querySelectorAll(".switches input").forEach((i) => (i.checked = root.dataset[i.name] === i.value));
}

function readHash() {
  const params = new URLSearchParams(location.hash.slice(1));
  for (const [key, allowed] of [["time", GREETING], ["season", REGIONS.kortrijk.seasons], ["region", REGIONS]]) {
    const value = params.get(key);
    if (value && value in allowed) root.dataset[key] = value;
  }
  const step = Number(params.get("step"));
  openStep(step >= 1 && step <= STEPS.length ? step - 1 : 2);
  setCycle(params.get("cycle") === "on");
}

function writeHash() {
  const { time, season, region } = root.dataset;
  history.replaceState(null, "", `#time=${time}&season=${season}&region=${region}`);
}

function setCycle(on) {
  $("#cycle-toggle").setAttribute("aria-checked", String(on));
  $(".extra").classList.toggle("cycle-on", on);
  $("#cycle-state").textContent = on ? "On since 3 October. Today is day 22." : "Off. Bloom doesn't use your cycle.";
}

// Parallax-lite: paper layers shift by depth with the pointer.
function parallax(screen) {
  const layers = [...screen.querySelectorAll(".layer")];
  const apply = (px, py) => {
    for (const layer of layers) {
      const d = Number(layer.dataset.depth);
      layer.style.transform = `translate(${px * d * 14}px, ${py * d * 6}px)`;
    }
  };
  screen.addEventListener("pointermove", (e) => {
    const r = screen.getBoundingClientRect();
    apply((e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5);
  });
  screen.addEventListener("pointerleave", () => apply(0, 0));
}

// A tapped answer replaces its row of buttons with one quiet line, so the card keeps its height.
function replaceWithLine(row, text) {
  row.replaceWith(el("p", "said", text));
}

document.querySelector(".switches").addEventListener("change", (e) => {
  root.dataset[e.target.name] = e.target.value;
  render();
  writeHash();
});

document.querySelectorAll("[data-sky]").forEach((sky) => (sky.innerHTML = miniSky()));

document.querySelectorAll(".idea [data-say]").forEach((b) =>
  b.addEventListener("click", () => replaceWithLine($(".idea-actions"), b.dataset.say)),
);

$("#swap").addEventListener("click", () => {
  $("#session-title").textContent = "Ten minutes of mobility instead";
  replaceWithLine($(".session-actions"), "Still counts. Some movement beats none.");
});

$("#cycle-toggle").addEventListener("click", (e) => setCycle(e.currentTarget.getAttribute("aria-checked") !== "true"));
$("#cycle-delete").addEventListener("click", (e) => {
  setCycle(false);
  e.currentTarget.textContent = "Cycle data deleted";
});
window.addEventListener("hashchange", () => { readHash(); render(); });

buildDecks();
buildSteps();
readHash();
render();
if (!reduceMotion) document.querySelectorAll("[data-parallax]").forEach(parallax);
