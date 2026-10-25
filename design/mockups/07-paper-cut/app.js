// 07 Paper cut: preview switches, regional food content and the small interactions.
const root = document.documentElement;
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const REGIONS = {
  kortrijk: {
    name: "Kortrijk",
    country: "Belgium",
    breakfast: "Oats with apple this morning.",
    shops: ["Market", "Supermarket", "Discount store"],
    seasons: {
      spring: {
        idea: ["White asparagus is in: 3 easy ideas from your usual shop", "Asparagus and egg on toast, pea and mint pasta, and radishes with white beans."],
        meals: [
          ["Asparagus and egg on toast", "Ten minutes, and the asparagus is at its best now.", "#efe6bf", "#f4c94e"],
          ["Pea and mint pasta", "Frozen peas work just as well as fresh.", "#a6d07f", "#f3ead0"],
          ["Radish and white bean salad", "Crunchy, and still good for tomorrow's lunch.", "#e9758f", "#efe7d6"],
          ["Rhubarb crumble", "Something sweet for Sunday. Enjoy it.", "#e895ab", "#d9b47c", true],
        ],
        list: [["white asparagus", "radishes", "rhubarb", "fresh mint"], ["eggs", "wholegrain bread", "frozen peas", "yoghurt"], ["pasta", "tinned white beans", "oats", "flour"]],
      },
      summer: {
        idea: ["Warm week ahead: 3 no-cook lunches from your usual shop", "Tomato and white bean salad, cold noodles with cucumber, and a courgette frittata."],
        meals: [
          ["Tomato and white bean salad", "No cooking, ready in five minutes.", "#ee6d58", "#f1e8d4"],
          ["Courgette frittata", "Eat it warm tonight, cold tomorrow.", "#9ccb74", "#f4d36a"],
          ["Cold noodles with cucumber and peanuts", "Keeps well in a lunch box.", "#e8d39a", "#8ccf9b"],
          ["Strawberries with yoghurt", "Or an ice cream in the park. Both count as summer.", "#ef6f7d", "#fbf3ea", true],
        ],
        list: [["tomatoes", "courgettes", "strawberries", "basil"], ["eggs", "cucumber", "yoghurt", "wholegrain bread"], ["noodles", "tinned white beans", "peanuts", "olive oil"]],
      },
      autumn: {
        idea: ["Rainy week ahead: 3 cozy soups from your usual shop", "Pumpkin and red lentil, leek and potato, and a mushroom barley stew. Each makes four bowls."],
        meals: [
          ["Pumpkin and red lentil soup", "Makes four bowls, so lunch tomorrow is sorted.", "#f0a04b", "#f6e3c4"],
          ["Leek and potato stoemp with an egg", "A Flemish classic that costs very little.", "#d8e3a8", "#f6d36b"],
          ["Mushroom and barley stew", "Cozy, filling, and better on day two.", "#a57a5a", "#e9dcc4"],
          ["Apple and pear crumble", "For a rainy Sunday. Room for this is part of the plan.", "#e2b26a", "#d98c66", true],
        ],
        list: [["pumpkin", "leeks", "mushrooms", "apples and pears"], ["eggs", "potatoes", "yoghurt", "wholegrain bread"], ["red lentils", "pearl barley", "oats", "stock cubes"]],
      },
      winter: {
        idea: ["Cold days ahead: 3 warming one-pot dinners", "Leek and potato stew, Brussels sprouts with chickpeas, and a witloof gratin."],
        meals: [
          ["Leek and potato stew", "Cheap, filling and in season.", "#e3e5b8", "#c9b48a"],
          ["Brussels sprouts and chickpea traybake", "One tray, one dish to wash.", "#86b46a", "#e7c27a"],
          ["Witloof gratin with cheese", "The bitter edge goes soft in the oven.", "#f1e6b4", "#e2a44f"],
          ["Hot chocolate and a waffle", "For a grey afternoon. Enjoy every bite.", "#8a5a3e", "#f1d59a", true],
        ],
        list: [["leeks", "Brussels sprouts", "witloof", "carrots"], ["milk", "grated cheese", "potatoes", "eggs"], ["tinned chickpeas", "cocoa", "rice", "frozen spinach"]],
      },
    },
  },
  valencia: {
    name: "Valencia",
    country: "Spain",
    breakfast: "Toast with grated tomato this morning.",
    shops: ["Mercado (market)", "Supermarket", "Discount store"],
    seasons: {
      spring: {
        idea: ["Artichokes are in at the mercado: 3 easy ideas", "Artichoke and pea rice, broad beans with egg, and a spinach and chickpea stew."],
        meals: [
          ["Artichoke and pea rice", "A weeknight rice, no paella pan needed.", "#b8cf7c", "#f4dc8c"],
          ["Broad beans with egg and mint", "Young beans need only a few minutes.", "#9fd08a", "#f6d36b"],
          ["Spinach and chickpea stew", "Espinacas con garbanzos, ready in twenty minutes.", "#6fa35e", "#e9cf97"],
          ["Strawberries with cream", "They're at their sweetest now. Enjoy them.", "#ee6372", "#fbf1ea", true],
        ],
        list: [["artichokes", "broad beans", "strawberries", "spinach"], ["eggs", "yoghurt", "round rice", "bread"], ["tinned chickpeas", "frozen peas", "olive oil", "garlic"]],
      },
      summer: {
        idea: ["Hot week ahead: 3 cool lunches from the mercado", "Gazpacho with chickpeas, tomato and peach salad, and stuffed peppers for a cooler evening."],
        meals: [
          ["Gazpacho with chickpeas", "Cold, quick and very Valencian summer.", "#e8564a", "#f3dfc0"],
          ["Tomato and peach salad with fresh cheese", "Sweet and salty, no stove.", "#f29a5c", "#fbf2e1"],
          ["Stuffed peppers with rice", "Bake two trays and keep one for later.", "#e2463f", "#9cc76f"],
          ["Horchata with fartons", "A cold treat on a hot afternoon.", "#f6efdc", "#e6c483", true],
        ],
        list: [["tomatoes", "peaches", "peppers", "cucumber"], ["fresh cheese", "bread", "yoghurt", "horchata"], ["tinned chickpeas", "rice", "olive oil", "vinegar"]],
      },
      autumn: {
        idea: ["Mild, sunny week: 3 bowls with what's in season", "Roasted squash with chickpeas, pomegranate and lentil salad, and roast sweet potato."],
        meals: [
          ["Roasted squash with chickpeas", "Roast once, eat twice.", "#f0a04b", "#e9cf97"],
          ["Pomegranate and lentil salad", "Bright, filling, good for lunch boxes.", "#c93e55", "#a68a62"],
          ["Roast sweet potato with yoghurt", "Boniato season. The oven does the work.", "#e3824a", "#fbf3ea"],
          ["Roasted chestnuts", "Warm from the street stall. A small joy.", "#8a5a3e", "#d8b07a", true],
        ],
        list: [["squash", "pomegranates", "sweet potatoes", "persimmons"], ["yoghurt", "eggs", "spinach", "bread"], ["lentils", "tinned chickpeas", "rice", "olive oil"]],
      },
      winter: {
        idea: ["Citrus season: 3 bright winter dinners", "Orange, fennel and lentil salad, cauliflower and chickpea stew, and a baked vegetable rice."],
        meals: [
          ["Orange, fennel and lentil salad", "Fresh oranges from down the road.", "#f39a3a", "#cfe0a6"],
          ["Cauliflower and chickpea stew", "Warm and cheap for a chilly evening.", "#efe6c8", "#e1b35a"],
          ["Baked rice with vegetables", "Arròs al forn without the meat, one dish.", "#e2a44f", "#b5cf7c"],
          ["Hot chocolate with churros", "A Sunday treat. Enjoy it.", "#7a4b33", "#e8c27e", true],
        ],
        list: [["oranges", "fennel", "cauliflower", "mandarins"], ["eggs", "bread", "yoghurt", "round rice"], ["lentils", "tinned chickpeas", "cocoa", "olive oil"]],
      },
    },
  },
};

const GREETING = { morning: "Good morning, Ada", day: "Hi Ada", evening: "Good evening, Ada", night: "Still up, Ada?" };
const LIGHT = { morning: "morning", day: "afternoon", evening: "evening", night: "night" };
const SESSION = {
  morning: "Bench press, overhead press and lateral raises. Last week's weights are filled in.",
  day: "Bench press, overhead press and lateral raises. Last week's weights are filled in.",
  evening: "Still open for tonight if you feel like it. Last week's weights are filled in.",
  night: "It's late, so this can wait until tomorrow. Sleep counts as training too.",
};

const $ = (sel) => document.querySelector(sel);
const el = (tag, cls, text) => Object.assign(document.createElement(tag), cls ? { className: cls } : {}, text ? { textContent: text } : {});

function bowl([, , main, side]) {
  return `<svg viewBox="0 0 76 60" aria-hidden="true">
    <ellipse cx="38" cy="26" rx="30" ry="9" fill="${main}"/>
    <circle cx="28" cy="23" r="5" fill="${side}"/><circle cx="44" cy="21" r="4" fill="${side}"/><circle cx="51" cy="27" r="3" fill="#fff" opacity="0.7"/>
    <path d="M6 28 h64 c0 16 -14 26 -32 26 S6 44 6 28Z" fill="var(--paper)"/>
    <path d="M14 40 c8 4 40 4 48 0" stroke="var(--petal)" stroke-width="3" fill="none" stroke-linecap="round"/>
  </svg>`;
}

function miniHead(title) {
  return `<svg viewBox="0 0 374 112" preserveAspectRatio="none" aria-hidden="true">
    <rect width="374" height="112" fill="var(--sky-back)"/>
    <g filter="url(#cut)"><path d="M-10 54 C80 36 170 62 250 46 S350 40 384 50 V120 H-10Z" fill="var(--sky-mid)"/></g>
    <g filter="url(#cut)"><path d="M-10 92 C70 70 140 76 200 88 C270 100 320 74 384 82 V120 H-10Z" fill="var(--hill-far)"/></g>
    <g filter="url(#cut)"><path d="M-10 106 C90 92 200 104 280 98 C330 95 360 100 384 96 V120 H-10Z" fill="var(--hill-near)"/></g>
    <g filter="url(#cut-soft)" fill="var(--petal)"><circle cx="330" cy="80" r="5"/><circle cx="339" cy="84" r="5"/><circle cx="334" cy="91" r="5"/><circle cx="325" cy="88" r="5"/><circle cx="332" cy="86" r="3" fill="var(--petal-2)"/></g>
    <rect width="374" height="112" style="fill:var(--shade);opacity:var(--shade-alpha)"/>
  </svg><h2>${title}</h2>`;
}

function wheel() {
  // Phase arcs on a 28-day cycle: period 1-5, building up 6-13, middle 14-16, second half 17-28.
  const c = 2 * Math.PI * 48;
  const parts = [[0, 5, "#efa3b5"], [5, 13, "#f6d77b"], [13, 16, "#a6d5b6"], [16, 28, "#b9b0e0"]];
  let svg = '<circle cx="68" cy="68" r="62" fill="var(--paper)"/>';
  for (const [from, to, color] of parts) {
    const len = ((to - from) / 28) * c - 3;
    svg += `<circle cx="68" cy="68" r="48" fill="none" stroke="${color}" stroke-width="20" stroke-dasharray="${len} ${c}" stroke-dashoffset="${-(from / 28) * c}" transform="rotate(-90 68 68)" filter="url(#cut-soft)"/>`;
  }
  const a = ((21.5 / 28) * 360 - 90) * (Math.PI / 180);
  svg += `<circle cx="${68 + 48 * Math.cos(a)}" cy="${68 + 48 * Math.sin(a)}" r="9" fill="var(--paper)" stroke="var(--ink)" stroke-width="2.5" filter="url(#cut-soft)"/>`;
  svg += '<text x="68" y="66" text-anchor="middle" font-family="Sniglet" font-size="22" fill="var(--ink)">22</text><text x="68" y="83" text-anchor="middle" font-size="11" fill="var(--ink-soft)">of about 28</text>';
  $("#wheel").innerHTML = svg;
}

function render() {
  const { time, season, region } = root.dataset;
  const place = REGIONS[region];
  const s = place.seasons[season];
  $("#greeting").textContent = GREETING[time];
  $("#weather").textContent = `A soft ${season} ${LIGHT[time]} in ${place.name}.`;
  $("#idea-title").textContent = s.idea[0];
  $("#idea-text").textContent = s.idea[1];
  $("#session-text").textContent = SESSION[time];
  $("#food-text").textContent = `${place.breakfast} Lunch and dinner are still open, and there's room for something sweet.`;
  document.querySelectorAll("[data-region-name]").forEach((n) => (n.textContent = place.country === "Belgium" ? "Belgium" : "Spain, in the EU"));

  $("#week-intro").textContent = `${season[0].toUpperCase() + season.slice(1)} in ${place.name}. Four ideas from the shops you use, about €€ for the week. Pick the ones you like.`;
  $("#meals").replaceChildren(...s.meals.map((m) => {
    const card = el("article", `slip meal${m[4] ? " treat" : ""}`);
    card.innerHTML = bowl(m);
    card.append(el("h3", "", m[0]), el("p", "", m[1]));
    return card;
  }));
  $("#bags").replaceChildren(...place.shops.map((shop, i) => {
    const bag = el("section", "bag slip");
    const ul = el("ul");
    ul.append(...s.list[i].map((item) => el("li", "", item)));
    bag.append(el("h3", "", shop), ul);
    return bag;
  }));
  document.querySelectorAll(`.switches input`).forEach((i) => (i.checked = root.dataset[i.name] === i.value));
}

function readHash() {
  const params = new URLSearchParams(location.hash.slice(1));
  for (const [key, allowed] of [["time", GREETING], ["season", REGIONS.kortrijk.seasons], ["region", REGIONS]]) {
    const value = params.get(key);
    if (value && value in allowed) root.dataset[key] = value;
  }
  if (params.get("cycle") === "off") setCycle(false);
}

function writeHash() {
  const { time, season, region } = root.dataset;
  history.replaceState(null, "", `#time=${time}&season=${season}&region=${region}`);
}

function setCycle(on) {
  $("#cycle-toggle").setAttribute("aria-checked", String(on));
  $("#cycle-on").hidden = !on;
  $("#cycle-off").hidden = on;
  $("#cycle-state").textContent = on
    ? "Off unless you switch it on. You turned it on on 3 October."
    : "Off. Bloom doesn't ask about or use your cycle.";
}

// Parallax-lite: paper layers shift by depth with the pointer and with scrolling.
function parallax(screen) {
  const layers = [...screen.querySelectorAll(".layer")];
  let px = 0, py = 0;
  const apply = () => {
    const scroll = screen.scrollTop;
    for (const layer of layers) {
      const d = Number(layer.dataset.depth);
      layer.style.transform = `translate(${px * d * 14}px, ${py * d * 6 + scroll * d * 0.25}px)`;
    }
  };
  screen.addEventListener("pointermove", (e) => {
    const r = screen.getBoundingClientRect();
    px = (e.clientX - r.left) / r.width - 0.5;
    py = (e.clientY - r.top) / r.height - 0.5;
    apply();
  });
  screen.addEventListener("pointerleave", () => { px = 0; py = 0; apply(); });
  screen.addEventListener("scroll", apply, { passive: true });
}

document.querySelector(".switches").addEventListener("change", (e) => {
  root.dataset[e.target.name] = e.target.value;
  render();
  writeHash();
});

document.querySelectorAll("[data-head]").forEach((head) => {
  head.removeAttribute("aria-hidden");
  head.innerHTML = miniHead(head.dataset.head);
});

document.querySelectorAll(".idea [data-say]").forEach((b) =>
  b.addEventListener("click", () => ($(".idea .feedback").textContent = b.dataset.say)),
);

$("#swap").addEventListener("click", (e) => {
  $("#session-title").textContent = "Ten minutes of mobility instead";
  const text = $("#session-text");
  text.textContent = "Still counts toward your goal. WHO 2020: some physical activity is better than none.";
  text.classList.add("swapped");
  e.currentTarget.replaceWith(el("span", "", "Swapped. Rest is fine too."));
});

document.querySelectorAll(".layer-step button").forEach((b) =>
  b.addEventListener("click", () => {
    const open = b.getAttribute("aria-expanded") !== "true";
    b.setAttribute("aria-expanded", String(open));
    b.nextElementSibling.hidden = !open;
    b.querySelector(".peel").textContent = open ? "Lay down" : "Lift";
  }),
);

$("#cycle-toggle").addEventListener("click", (e) => setCycle(e.currentTarget.getAttribute("aria-checked") !== "true"));
window.addEventListener("hashchange", () => { readHash(); render(); });

wheel();
readHash();
render();
if (!reduceMotion) document.querySelectorAll("[data-parallax]").forEach(parallax);
