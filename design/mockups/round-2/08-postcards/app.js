// 08 Postcards, round 2: preview switches, the swipeable idea deck, the route on the back of an answer
// and the one-decision gym log.
const root = document.documentElement;
const $ = (sel, scope = document) => scope.querySelector(sel);
const el = (tag, cls, text) => Object.assign(document.createElement(tag), cls ? { className: cls } : {}, text ? { textContent: text } : {});


const DATES = {
  spring: ["Sunday 12 April", "12.04.26"],
  summer: ["Sunday 19 July", "19.07.26"],
  autumn: ["Sunday 25 October", "25.10.26"],
  winter: ["Sunday 18 January", "18.01.26"],
};

// Meal: [short name, bowl colour, topping colour, is a treat]. List: items per shop kind, 8 in total.
const REGIONS = {
  kortrijk: {
    name: "Kortrijk", postmark: "Kortrijk", country: "België",
    blossom: ["#f2b3c4", "#f6d77b"], tint: "#dfe8ec",
    shops: ["Market", "Supermarket", "Discount store"],
    seasons: {
      spring: {
        produce: "asparagus",
        idea: ["Asparagus is in: 3 easy ideas", "Egg on toast, pea pasta and a rhubarb crumble."],
        meals: [["Asparagus and egg on toast", "#efe6bf", "#f4c94e"], ["Pea and mint pasta", "#a6d07f", "#f3ead0"], ["Rhubarb crumble", "#e895ab", "#d9b47c", true]],
        list: [["asparagus", "rhubarb", "mint"], ["eggs", "bread", "frozen peas"], ["pasta", "oats"]],
      },
      summer: {
        produce: "strawberry",
        idea: ["Warm week ahead: 3 easy summer plates", "Bean salad, courgette frittata and strawberries with yoghurt."],
        meals: [["Tomato and bean salad", "#ee6d58", "#f1e8d4"], ["Courgette frittata", "#9ccb74", "#f4d36a"], ["Strawberries and yoghurt", "#ef6f7d", "#fbf3ea", true]],
        list: [["tomatoes", "courgettes", "strawberries"], ["eggs", "yoghurt", "basil"], ["white beans", "noodles"]],
      },
      autumn: {
        produce: "pumpkin",
        idea: ["Rainy week ahead: 3 cozy dinners", "Pumpkin soup, leek stoemp and an apple crumble."],
        meals: [["Pumpkin and lentil soup", "#f0a04b", "#f6e3c4"], ["Leek stoemp with an egg", "#d8e3a8", "#f6d36b"], ["Apple and pear crumble", "#e2b26a", "#d98c66", true]],
        list: [["pumpkin", "leeks", "apples"], ["eggs", "potatoes", "yoghurt"], ["red lentils", "oats"]],
      },
      winter: {
        produce: "leek",
        idea: ["Cold week ahead: 3 warming dishes", "Leek stew, witloof gratin and a waffle for Sunday."],
        meals: [["Leek and potato stew", "#e3e5b8", "#c9b48a"], ["Witloof gratin", "#f1e6b4", "#e2a44f"], ["Hot chocolate and a waffle", "#8a5a3e", "#f1d59a", true]],
        list: [["leeks", "witloof", "sprouts"], ["milk", "cheese", "potatoes"], ["chickpeas", "cocoa"]],
      },
    },
  },
  valencia: {
    name: "Valencia", postmark: "València", country: "España",
    blossom: ["#ffffff", "#f2c94c"], tint: "#fbe3c0",
    shops: ["Mercado", "Supermarket", "Discount store"],
    seasons: {
      spring: {
        produce: "artichoke",
        idea: ["Artichokes are in: 3 easy ideas", "Artichoke rice, broad beans with egg, strawberries after."],
        meals: [["Artichoke and pea rice", "#b8cf7c", "#f4dc8c"], ["Broad beans with egg", "#9fd08a", "#f6d36b"], ["Strawberries and cream", "#ee6372", "#fbf1ea", true]],
        list: [["artichokes", "broad beans", "strawberries"], ["eggs", "round rice", "cream"], ["frozen peas", "olive oil"]],
      },
      summer: {
        produce: "tomato",
        idea: ["Hot week ahead: 3 cool lunches", "Gazpacho, a peach salad and horchata in the afternoon."],
        meals: [["Gazpacho with chickpeas", "#e8564a", "#f3dfc0"], ["Tomato and peach salad", "#f29a5c", "#fbf2e1"], ["Horchata with fartons", "#f6efdc", "#e6c483", true]],
        list: [["tomatoes", "peaches", "cucumber"], ["fresh cheese", "bread", "horchata"], ["chickpeas", "olive oil"]],
      },
      autumn: {
        produce: "pomegranate",
        idea: ["Mild week ahead: 3 seasonal bowls", "Squash with chickpeas, lentil salad and warm chestnuts."],
        meals: [["Squash with chickpeas", "#f0a04b", "#e9cf97"], ["Pomegranate lentil salad", "#c93e55", "#a68a62"], ["Roasted chestnuts", "#8a5a3e", "#d8b07a", true]],
        list: [["squash", "pomegranates", "sweet potato"], ["yoghurt", "spinach", "bread"], ["lentils", "chickpeas"]],
      },
      winter: {
        produce: "orange",
        idea: ["Citrus season: 3 bright dinners", "Orange and fennel salad, baked rice and Sunday churros."],
        meals: [["Orange, fennel and lentils", "#f39a3a", "#cfe0a6"], ["Baked vegetable rice", "#e2a44f", "#b5cf7c"], ["Hot chocolate and churros", "#7a4b33", "#e8c27e", true]],
        list: [["oranges", "fennel", "cauliflower"], ["eggs", "round rice", "bread"], ["lentils", "cocoa"]],
      },
    },
  },
};

const PRODUCE = {
  asparagus: '<g stroke="#2a2a26" stroke-width="1.4"><path d="M18 52 L22 14 l3 -4 3 4 L26 52Z" fill="#eee6c4"/><path d="M28 52 L31 18 l3 -4 3 4 L35 52Z" fill="#e6dcb0"/><path d="M10 40 h34 v5 h-34Z" fill="#c95a4a"/></g>',
  strawberry: '<g stroke="#2a2a26" stroke-width="1.4"><path d="M27 52 C12 42 12 22 27 22 C42 22 42 42 27 52Z" fill="#e8505b"/><path d="M19 22 l8 -8 8 8 -8 -3Z" fill="#5f9a4e"/></g><g fill="#fbe7a0"><circle cx="22" cy="30" r="1.2"/><circle cx="31" cy="29" r="1.2"/><circle cx="26" cy="37" r="1.2"/><circle cx="33" cy="39" r="1.2"/><circle cx="21" cy="40" r="1.2"/></g>',
  pumpkin: '<g stroke="#2a2a26" stroke-width="1.4"><ellipse cx="27" cy="36" rx="18" ry="14" fill="#ee9640"/><path d="M27 22 C21 30 21 44 27 50 M27 22 C33 30 33 44 27 50" fill="none"/><path d="M26 22 l1 -8 4 2 -2 6Z" fill="#6b8a46"/></g>',
  leek: '<g stroke="#2a2a26" stroke-width="1.4"><path d="M22 52 V30 h10 V52 c0 3 -10 3 -10 0Z" fill="#f2f0dc"/><path d="M22 30 L12 8 L24 24 L27 6 L30 24 L42 8 L32 30Z" fill="#7da35c"/></g>',
  artichoke: '<g stroke="#2a2a26" stroke-width="1.4"><path d="M27 50 C12 44 12 24 27 16 C42 24 42 44 27 50Z" fill="#8fae6a"/><path d="M27 16 C22 28 22 40 27 50 M27 16 C32 28 32 40 27 50 M16 34 C22 36 32 36 38 34" fill="none"/><path d="M27 50 V58" fill="none"/></g>',
  tomato: '<g stroke="#2a2a26" stroke-width="1.4"><circle cx="27" cy="36" r="16" fill="#e2463f"/><path d="M19 22 l8 4 8 -4 -4 6 h-8Z" fill="#5f9a4e"/></g><path d="M18 32 c2 -4 5 -6 8 -6" stroke="#fff" stroke-width="2" fill="none" opacity="0.6"/>',
  pomegranate: '<g stroke="#2a2a26" stroke-width="1.4"><circle cx="27" cy="37" r="15" fill="#c93e55"/><path d="M22 22 l2 -6 3 3 3 -3 2 6Z" fill="#a8304a"/></g><g fill="#f7c0c8"><circle cx="22" cy="38" r="2"/><circle cx="28" cy="34" r="2"/><circle cx="31" cy="41" r="2"/></g>',
  orange: '<g stroke="#2a2a26" stroke-width="1.4"><circle cx="27" cy="38" r="15" fill="#f39a3a"/><path d="M27 23 C30 14 38 12 42 14 C38 20 32 22 27 23Z" fill="#4f8a46"/></g><g fill="#c86f1c"><circle cx="22" cy="36" r="0.9"/><circle cx="30" cy="42" r="0.9"/><circle cx="33" cy="34" r="0.9"/></g>',
};

// Sources visited on the route. Only EU and Belgian guidelines.
const SOURCES = [
  { id: "efsa", name: "EFSA", tint: "#f6e3b4", art: '<path d="M27 40 V12 M27 18 l-7 -5 M27 18 l7 -5 M27 26 l-7 -5 M27 26 l7 -5 M27 34 l-7 -5 M27 34 l7 -5" stroke="#6b5530" stroke-width="2" fill="none" stroke-linecap="round"/>',
    quote: "…a PRI of 0.83 g protein/kg body weight per day…", cite: "EFSA 2012, found word for word." },
  { id: "who", name: "WHO 2020", tint: "#d6e5f2", art: '<g stroke="#2d4a6a" stroke-width="2.2" fill="none" stroke-linecap="round"><circle cx="29" cy="12" r="3" fill="#2d4a6a"/><path d="M28 16 L25 26 L31 31 L30 38 M25 26 L19 34 M27 19 L34 22 M27 19 L20 21"/></g>',
    quote: "…muscle-strengthening activities … on 2 or more days a week", cite: "WHO 2020, found word for word." },
  { id: "gl", name: "Gezond Leven", tint: "#f4d9d6", art: '<path d="M27 12 L41 38 H13Z" fill="#fff" stroke="#7a3d38" stroke-width="2"/><path d="M20 26 H34 M17 32 H37" stroke="#7a3d38" stroke-width="2"/>',
    quote: "Kies vaker plantaardig (choose plant foods more often)", cite: "Gezond Leven food triangle, found word for word." },
];

// The route: one short line per stop; details open on tap, one stop at a time.
const STOPS = [
  ["Read your question", ["How much a day, and from which foods.", "No warning signs, so Bloom can answer."]],
  ["Used: 62 kg, lifts 3×/week", ["Weight only turns g per kg into grams.", "Not used: sleep, cycle, last week's meals."]],
  ["Sources: EFSA, WHO, Gezond Leven", null],
  ["Quotes checked, 3 of 3", ["Each quote was found in its source.", "Set aside: WHO advice for children."]],
  ["Safety check passed", ["No doses, no pressure words.", "Kidney condition? Ask your GP first."]],
];

const SHOP_ICONS = [
  '<svg viewBox="0 0 34 34" aria-hidden="true"><path d="M3 12 L6 4 H28 L31 12 c0 3 -4.7 3 -4.7 0 c0 3 -4.6 3 -4.6 0 c0 3 -4.7 3 -4.7 0 c0 3 -4.6 3 -4.6 0 c0 3 -4.7 3 -4.7 0 c0 3 -4.7 3 -4.7 0Z M6 15 V30 M28 15 V30 M3 30 H31" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  '<svg viewBox="0 0 34 34" aria-hidden="true"><path d="M4 13 H30 L27 29 H7Z M10 13 L15 5 M24 13 L19 5 M12 18 V24 M17 18 V24 M22 18 V24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>',
  '<svg viewBox="0 0 34 34" aria-hidden="true"><path d="M5 17 L17 5 H29 V17 L17 29Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="23.5" cy="10.5" r="2.4" fill="currentColor"/></svg>',
];

const MAILBOX = (flagUp) => `<svg viewBox="0 0 30 30" aria-hidden="true">
  <path d="M5 13 a6 6 0 0 1 12 0 V24 H5Z" fill="var(--accent)"/>
  <path d="M11 7 H21 a6 6 0 0 1 6 6 V24 H17 V13 a6 6 0 0 0 -6 -6Z" fill="color-mix(in srgb, var(--accent) 70%, #fff)"/>
  <path d="M8 15 H14" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>
  <path d="M14 24 V29" stroke="#6b5240" stroke-width="2.4"/>
  ${flagUp ? '<path d="M23 15 V6 H28 V9.5 H23" fill="var(--accent-2)" stroke="var(--accent-2)" stroke-width="1.6" stroke-linejoin="round"/>' : '<path d="M23 15 H28 V17.5 H23Z" fill="var(--accent-2)"/>'}
</svg>`;
const PLACES = [["today", "Today's card"], ["ask", "Ask Bloom"], ["food", "This week's food"], ["extra", "Workout log"]];

const GREETING = { morning: "Good morning, Ada", day: "Hi Ada", evening: "Good evening, Ada", night: "Still up, Ada?" };
const SESSION = {
  morning: "Push day, about 40 minutes",
  day: "Push day, about 40 minutes",
  evening: "Push day, still open tonight",
  night: "Push day can wait for tomorrow",
};

// Progression rule (flow "prog"): plain code, every outcome carries its rule id.
const LIFT = { sets: 3, reps: 8, kg: 40, step: 2.5 };
const RATINGS = ["Easy", "Good", "Hard", "Too much"];
function progress(rating) {
  const { sets, reps, kg, step } = LIFT;
  const at = (r, w) => `${sets} sets of ${r} at ${w} kg`;
  if (rating === "Easy") return [at(reps, kg + step), `Easy, so a small step up. Rule E1: +${step} kg.`];
  if (rating === "Good") return [at(reps + 1, kg), "Good, so one more rep first. Rule G1."];
  if (rating === "Hard") return [at(reps, kg), "One hard day is normal, so the same again. Rule H1."];
  return [`${at(reps, kg - step)}, or rest`, "Too much, so lighter or a rest day. Rule T1."];
}

function houses() {
  let svg = "";
  let x = -4;
  let i = 0;
  while (x < 316) {
    const w = 24 + ((i * 7) % 9);
    const top = 100 + ((i * 11) % 16);
    const yb = top + 16;
    const p = (f) => (x + w * f).toFixed(1);
    svg += `<path d="M${x} 158 V${yb} H${p(0.14)} V${yb - 5} H${p(0.28)} V${yb - 10} H${p(0.4)} V${top} H${p(0.6)} V${yb - 10} H${p(0.72)} V${yb - 5} H${p(0.86)} V${yb} H${x + w} V158Z" fill="var(--${i % 2 ? "brick-2" : "brick"})"/>`;
    svg += `<g fill="var(--win)"><rect x="${p(0.25)}" y="${yb + 6}" width="4" height="7"/><rect x="${p(0.6)}" y="${yb + 6}" width="4" height="7"/></g>`;
    x += w;
    i++;
  }
  $("#houses").innerHTML = svg;
}

function blossoms(colors) {
  const spots = [[14, 12], [36, 20], [52, 28], [31, 34]];
  $("#blossoms").innerHTML = spots.map(([x, y]) => `<g fill="${colors[0]}" stroke="#a07a6a" stroke-width="0.5"><circle cx="${x}" cy="${y - 3}" r="3"/><circle cx="${x + 3}" cy="${y}" r="3"/><circle cx="${x}" cy="${y + 3}" r="3"/><circle cx="${x - 3}" cy="${y}" r="3"/></g><circle cx="${x}" cy="${y}" r="1.6" fill="${colors[1]}"/>`).join("");
}

function stampFace(tint, art, label, size = 7.5) {
  return `<svg viewBox="0 0 54 66" aria-hidden="true"><rect width="54" height="66" fill="${tint}"/><g transform="translate(0 -2)">${art}</g><text x="27" y="61" text-anchor="middle" font-family="Young Serif" font-size="${size}" fill="#2a2a26">${label}</text></svg>`;
}

function mealArt([, main, side]) {
  return `<svg viewBox="0 0 82 62" aria-hidden="true"><g stroke="#2a2520" stroke-width="1.4">
    <ellipse cx="41" cy="26" rx="30" ry="8" fill="${main}"/>
    <circle cx="30" cy="23" r="5" fill="${side}"/><circle cx="47" cy="21" r="4" fill="${side}"/>
    <path d="M9 27 h64 c0 16 -14 27 -32 27 S9 43 9 27Z" fill="#fff"/>
    <path d="M17 38 h48" stroke-dasharray="3 3" fill="none"/></g>
    <path d="M30 12 c-3 -4 3 -6 0 -10 M42 12 c-3 -4 3 -6 0 -10" stroke="#2a2520" stroke-width="1.2" fill="none" opacity="0.5"/></svg>`;
}

// ---------- The route on the back of the answer ----------
let selectedSource = "efsa";

function buildRoute() {
  $("#route").replaceChildren(...STOPS.map(([label, lines], i) => {
    const li = el("li", "stop");
    const button = el("button", "", label);
    button.type = "button";
    button.setAttribute("aria-expanded", "false");
    button.addEventListener("click", () => openStop(li.dataset.open === "true" ? -1 : i));
    const detail = el("div", "detail");
    detail.hidden = true;
    if (lines) detail.append(...lines.map((line) => el("span", "", line)));
    li.append(button);
    if (!lines) {
      const stamps = el("div", "stamps");
      stamps.append(...SOURCES.map((s) => {
        const b = el("button", "src-stamp");
        b.type = "button";
        b.dataset.id = s.id;
        b.setAttribute("aria-label", `${s.name}: show the quoted passage`);
        b.innerHTML = stampFace(s.tint, s.art, "");
        b.addEventListener("click", () => { selectedSource = s.id; openStop(i); });
        return b;
      }));
      li.append(stamps);
    }
    li.append(detail);
    return li;
  }));
  const mark = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  mark.setAttribute("class", "checked-mark");
  mark.setAttribute("viewBox", "0 0 96 96");
  mark.setAttribute("aria-hidden", "true");
  mark.innerHTML = `<defs><path id="ck-ring" d="M16 48 a32 32 0 1 1 64 0 a32 32 0 1 1 -64 0"/></defs>
    <circle cx="48" cy="48" r="38" fill="none" stroke="currentColor" stroke-width="1.8"/>
    <circle cx="48" cy="48" r="24" fill="none" stroke="currentColor" stroke-width="1"/>
    <text font-family="Young Serif" font-size="10" fill="currentColor" letter-spacing="1.2"><textPath href="#ck-ring" startOffset="3%">Checked, safe to send</textPath></text>
    <path d="M37 49 l8 8 15 -17" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
  $(".stop:nth-child(3) .stamps").append(mark);
}

function openStop(index) {
  document.querySelectorAll(".stop").forEach((li, i) => {
    const open = i === index;
    li.dataset.open = String(open);
    $(":scope > button", li).setAttribute("aria-expanded", String(open));
    $(".detail", li).hidden = !open;
  });
  const source = SOURCES.find((s) => s.id === selectedSource);
  document.querySelectorAll(".src-stamp").forEach((b) => b.setAttribute("aria-pressed", String(index === 2 && b.dataset.id === selectedSource)));
  const detail = $(".stop:nth-child(3) .detail");
  const quote = el("q", "", source.quote);
  detail.replaceChildren(quote, el("span", "", source.cite));
}

// ---------- Today: the deck you swipe ----------
function sendCard(direction) {
  const card = $("#postcard");
  if (card.classList.contains("gone")) return;
  const say = {
    right: "Lovely. The recipes are in this week's food.",
    left: "Okay, this card comes back on Thursday.",
    never: "Got it. No more cards like this one.",
  }[direction];
  const dx = direction === "left" ? -420 : direction === "right" ? 420 : 0;
  card.style.translate = `${dx}px ${direction === "never" ? "-40px" : "0"}`;
  card.style.rotate = `${dx / 20}deg`;
  card.classList.add("gone");
  $("#deck").classList.add("empty");
  $("#swipe-hint").textContent = say;
  $("#not-kind").hidden = true;
}

function swipe(card) {
  let startX = null;
  let dx = 0;
  card.addEventListener("pointerdown", (e) => {
    startX = e.clientX;
    card.setPointerCapture(e.pointerId);
    card.classList.add("dragging");
  });
  card.addEventListener("pointermove", (e) => {
    if (startX === null) return;
    dx = e.clientX - startX;
    card.style.translate = `${dx}px 0`;
    card.style.rotate = `${-1 + dx / 24}deg`;
  });
  const end = () => {
    if (startX === null) return;
    startX = null;
    card.classList.remove("dragging");
    if (Math.abs(dx) > 90) sendCard(dx > 0 ? "right" : "left");
    else { card.style.translate = ""; card.style.rotate = ""; }
    dx = 0;
  };
  card.addEventListener("pointerup", end);
  card.addEventListener("pointercancel", end);
  card.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") sendCard("right");
    if (e.key === "ArrowLeft") sendCard("left");
  });
}

// ---------- Gym: one decision ----------
let rating = "Easy";
function renderLift() {
  const [next, rule] = progress(rating);
  $("#next").textContent = next;
  $("#rule").textContent = rule;
  document.querySelectorAll(".rate").forEach((b) => b.setAttribute("aria-pressed", String(b.textContent === rating)));
}

// ---------- Mailbox navigation ----------
function buildMailboxes() {
  document.querySelectorAll(".mailbox").forEach((box) => {
    box.innerHTML = MAILBOX(box.dataset.flag === "up");
    const screen = box.closest("[data-screen]");
    const menu = el("nav", "mail-menu");
    menu.hidden = true;
    menu.setAttribute("aria-label", "Bloom");
    menu.append(...PLACES.map(([id, label]) => {
      const item = el("span", "", label);
      if (id === screen.dataset.screen) item.setAttribute("aria-current", "page");
      return item;
    }));
    screen.append(menu);
    box.addEventListener("click", () => {
      const open = menu.hidden;
      menu.hidden = !open;
      box.setAttribute("aria-expanded", String(open));
    });
  });
}

function render() {
  const { time, season, region } = root.dataset;
  const place = REGIONS[region];
  const s = place.seasons[season];
  const [day, stampDate] = DATES[season];

  $("#greeting").textContent = GREETING[time];
  $("#dateline").textContent = `${day}, ${place.name}`;
  $("#idea-title").textContent = s.idea[0];
  $("#idea-text").textContent = s.idea[1];
  $("#idea-stamp").innerHTML = stampFace(place.tint, PRODUCE[s.produce], place.country);
  $("#pm-city").textContent = place.postmark;
  $("#pm-date").textContent = stampDate;
  $("#prop-country").textContent = place.country;
  if ($("#swap")) $("#session-title").textContent = SESSION[time];
  blossoms(place.blossom);
  root.style.setProperty("--prop-tint", place.tint);

  $("#week-intro").textContent = `${season[0].toUpperCase() + season.slice(1)} in ${place.name}, about €€ for the week.`;
  $("#meals").replaceChildren(...s.meals.map((m) => {
    const card = el("article", "meal");
    const wrap = el("div", "face-wrap");
    const face = el("div", "face");
    face.style.setProperty("--tint", place.tint);
    face.innerHTML = mealArt(m);
    if (m[3]) face.append(el("span", "treat-mark", "a treat"));
    wrap.append(face);
    card.append(wrap, el("h3", "", m[0]));
    return card;
  }));
  $("#shops").replaceChildren(...place.shops.map((name, i) => {
    const row = el("div", "shop");
    row.innerHTML = SHOP_ICONS[i];
    const ul = el("ul");
    ul.setAttribute("aria-label", name);
    ul.append(...s.list[i].map((item) => el("li", "", item)));
    row.append(ul);
    return row;
  }));
  document.querySelectorAll(".switches input").forEach((i) => (i.checked = root.dataset[i.name] === i.value));
}

function readHash() {
  const params = new URLSearchParams(location.hash.slice(1));
  for (const [key, allowed] of [["time", GREETING], ["season", DATES], ["region", REGIONS]]) {
    const value = params.get(key);
    if (value && value in allowed) root.dataset[key] = value;
  }
  const stop = Number(params.get("stop"));
  if (params.get("source")) selectedSource = SOURCES.some((s) => s.id === params.get("source")) ? params.get("source") : "efsa";
  openStop(stop >= 1 && stop <= STOPS.length ? stop - 1 : 2);
  const feel = params.get("feel");
  if (RATINGS.includes(feel)) { rating = feel; renderLift(); }
  if (params.get("mail") === "open") $(".p-today .mailbox").click();
}

document.querySelector(".switches").addEventListener("change", (e) => {
  root.dataset[e.target.name] = e.target.value;
  render();
  const { time, season, region } = root.dataset;
  history.replaceState(null, "", `#region=${region}&time=${time}&season=${season}`);
});

$("#not-kind").addEventListener("click", () => sendCard("never"));
$("#swap").addEventListener("click", () => {
  $("#session-title").textContent = "Ten minutes of mobility instead";
  $(".session-actions").replaceWith(el("p", "said", "Still counts. Some movement beats none."));
});
$("#rates").append(...RATINGS.map((r) => {
  const b = el("button", "rate", r);
  b.type = "button";
  b.addEventListener("click", () => { rating = r; renderLift(); });
  return b;
}));
$("#why").addEventListener("click", (e) => {
  const open = e.currentTarget.getAttribute("aria-expanded") !== "true";
  e.currentTarget.setAttribute("aria-expanded", String(open));
  $("#rule").hidden = !open;
});
$("#hurt").addEventListener("click", (e) => {
  $("#next").textContent = "Same weight or lighter, after a rest day";
  $("#rule").textContent = "Pain always comes first. Rule P1: never up after pain.";
  e.currentTarget.textContent = "Noted";
});
window.addEventListener("hashchange", () => { readHash(); render(); });

houses();
buildRoute();
buildMailboxes();
renderLift();
readHash();
render();
swipe($("#postcard"));
