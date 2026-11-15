// Direction 03, round 2: one pot dead centre per page. Draws the plants, the stalks to the
// leaf buttons, the roots of the trace, and handles the switches.

const root = document.documentElement;
const $ = (id) => document.getElementById(id);
const clocks = { morning: "08:10", day: "13:25", evening: "19:40", night: "23:15" };
const greetings = {
  morning: ["Good morning, Ada", "Take the morning slowly."],
  day: ["Hi, Ada", "Halfway there. You're doing fine."],
  evening: ["Good evening, Ada", "Time to wind down a little."],
  night: ["Still up, Ada?", "Rest counts too."],
};
// One short line per meal, so a label never runs past two lines beside the stem.
const shortNotes = {
  "Asparagus and egg on toast": "White asparagus, a soft egg.",
  "Pea and mint pasta": "Frozen peas work fine.",
  "Radish, potato and herb salad": "New potatoes and chives.",
  "Tomato and white bean salad": "With a lot of basil.",
  "Courgette and feta pasta": "Ten minutes, one pan.",
  "Cucumber and dill potato salad": "Keeps two days.",
  "Pumpkin and red lentil soup": "Four bowls, lunch sorted.",
  "Leek stoemp with an egg": "Mash, the Flemish way.",
  "Mushroom and barley stew": "Slow, warm, easy.",
  "Leek and potato stew": "Better on day two.",
  "Witloof and cheese gratin": "Belgian endive, baked soft.",
  "Red cabbage with apple and lentils": "Sweet, sour, filling.",
  "Artichoke and pea rice": "One pan, very Valencian.",
  "Broad bean and egg salad": "Habas, egg and mint.",
  "Spinach with chickpeas": "Ready in 15 minutes.",
  "Gazpacho with chickpeas": "Cold, quick, filling.",
  "Pisto with an egg": "Slow-cooked vegetables.",
  "Tomato, peach and bean salad": "Tastes like summer.",
  "Roasted squash with garbanzos": "One tray in the oven.",
  "Mushroom and rice soup": "Thick, warm, easy.",
  "Lentils with pumpkin": "Cozy and cheap.",
  "Orange, fennel and lentil salad": "Oranges from the mercado.",
  "Cauliflower with chickpeas": "Roasted with paprika.",
  "Chard and white bean stew": "Lasts two evenings.",
};
const picked = new Set([0, 1]);

// ---------- drawing ----------

const LINE = `stroke="var(--line)"`;

function leafPath(l) {
  return `M0 0 C${l * 0.3} ${-l * 0.34} ${l * 0.74} ${-l * 0.3} ${l} 0 C${l * 0.74} ${l * 0.24} ${l * 0.3} ${l * 0.27} 0 0Z`;
}

function leaf(x, y, angle, len, { cls = "", fill = "var(--leaf)" } = {}) {
  return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${angle})"><g class="${cls}">
    <path d="${leafPath(len)}" fill="${fill}" ${LINE} stroke-width="1.1"/>
    <path d="M2 0 Q${len * 0.5} ${-len * 0.04} ${len * 0.88} 0" ${LINE} stroke-width=".7" fill="none" opacity=".7"/>
  </g></g>`;
}

function flower(x, y, season, s = 1) {
  const petal = (a) => `<ellipse cx="0" cy="-7" rx="4.6" ry="7" transform="rotate(${a})" fill="var(--blossom)" ${LINE} stroke-width=".9"/>`;
  let inner;
  if (season === "spring") {
    inner = `<path d="M0 2 C-7 -4 -5 -14 0 -20 C5 -14 7 -4 0 2Z" fill="var(--blossom)" ${LINE} stroke-width="1"/>
      <path d="M0 2 c-6 -1 -8 -5 -8 -8 M0 2 c6 -1 8 -5 8 -8" stroke="var(--leaf-deep)" stroke-width="1.4" fill="none"/>`;
  } else if (season === "summer" || season === "autumn") {
    inner = `${[0, 72, 144, 216, 288].map(petal).join("")}<circle r="4" fill="${season === "summer" ? "#e9b44c" : "#b07a4a"}" ${LINE} stroke-width=".9"/>`;
  } else {
    // winter: a closed, sleeping bud
    inner = `<ellipse cx="0" cy="-7" rx="4.5" ry="8" fill="var(--blossom)" ${LINE} stroke-width="1"/>
      <path d="M-4 -2 q4 -4 8 0" stroke="var(--leaf-deep)" stroke-width="1.4" fill="none"/>`;
  }
  return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s})">${inner}</g>`;
}

function pot(cx, base, w, h, season) {
  const top = base - h;
  const band = season === "winter"
    ? `<path d="M${cx - w * 0.44} ${top + 22} ${Array.from({ length: 9 }, () => `l${(w * 0.88) / 18} 4 l${(w * 0.88) / 18} -4`).join(" ")}" ${LINE} stroke-width="1" fill="none"/>`
    : root.dataset.region === "valencia"
      ? Array.from({ length: Math.floor(w / 16) }, (_, i) => {
          const x = cx - w * 0.36 + i * 16 + 4;
          return `<path d="M${x} ${top + 18} l5 5 l-5 5 l-5 -5z" fill="var(--tile)" ${LINE} stroke-width=".7"/><circle cx="${x}" cy="${top + 23}" r="1.3" fill="var(--pot)"/>`;
        }).join("")
      : `<path d="M${cx - w * 0.44} ${top + 24} H${cx + w * 0.44}" stroke="var(--pot-band)" stroke-width="5"/>`;
  return `<ellipse cx="${cx}" cy="${base + 1}" rx="${w * 0.6}" ry="4" fill="var(--line)" opacity=".08"/>
    <path d="M${cx - w / 2} ${top + 10} L${cx - w * 0.38} ${base} H${cx + w * 0.38} L${cx + w / 2} ${top + 10}Z" fill="var(--pot)" ${LINE} stroke-width="1.3"/>
    ${band}
    <rect x="${cx - w / 2 - 5}" y="${top}" width="${w + 10}" height="12" rx="3" fill="var(--pot)" ${LINE} stroke-width="1.3"/>
    <ellipse cx="${cx}" cy="${top + 2}" rx="${w / 2}" ry="3" fill="#6b5442"/>`;
}

// A pot with a stem. Returns the svg and a function that finds the stem's x at a height.
function plant({ cx, base, w, h, stem, sway = 0, leaves = 0, t0 = 0.12, t1 = 0.85, size = 40, season, bloom, fresh, flowerScale = 1 }) {
  const x0 = cx, y0 = base - h, x2 = cx + sway, y2 = y0 - stem, x1 = cx - sway * 0.8, y1 = y0 - stem * 0.5;
  const at = (t) => [
    (1 - t) ** 2 * x0 + 2 * (1 - t) * t * x1 + t * t * x2,
    (1 - t) ** 2 * y0 + 2 * (1 - t) * t * y1 + t * t * y2,
  ];
  const xAt = (y) => {
    let best = [x0, y0];
    for (let t = 0; t <= 1; t += 0.01) { const p = at(t); if (Math.abs(p[1] - y) < Math.abs(best[1] - y)) best = p; }
    return best[0];
  };
  let out = `<path d="M${x0} ${y0} Q${x1} ${y1} ${x2} ${y2}" stroke="var(--leaf-deep)" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
  for (let i = 0; i < leaves; i++) {
    const t = t0 + (i / Math.max(leaves - 1, 1)) * (t1 - t0);
    const [x, y] = at(t);
    const right = i % 2 === 0;
    const len = size - i * ((size * 0.35) / Math.max(leaves, 1));
    const fill = season === "autumn" && i === 1 ? "var(--amber)" : "var(--leaf)";
    out += leaf(x, y, right ? -28 - i * 3 : -152 + i * 3, len, { cls: fresh && i === leaves - 1 ? "grow" : "", fill });
  }
  const svg = pot(cx, base, w, h, season) + out + (bloom ? flower(x2, y2, season, flowerScale) : "");
  return { svg, xAt };
}

// A short stalk from the stem to a leaf button, with a tiny leaf bud at the joint.
function stalk(xStem, y, toX) {
  const dir = Math.sign(toX - xStem);
  return `<path d="M${xStem.toFixed(1)} ${y} C${(xStem + dir * 6).toFixed(1)} ${y - 4}, ${(toX - dir * 6).toFixed(1)} ${y - 2}, ${toX} ${y}" stroke="var(--leaf-deep)" stroke-width="1.6" fill="none" stroke-linecap="round"/>`;
}

// The neighbouring pages' pots peek in at the edges: you swipe from pot to pot.
function peek(side, base, season) {
  const cx = side === "l" ? -14 : 388;
  const p = plant({ cx, base, w: 58, h: 40, stem: 54, sway: side === "l" ? 4 : -4, leaves: 2, t0: 0.4, t1: 0.8, size: 24, season });
  return p.svg;
}

// ---------- pages ----------

function renderToday() {
  const season = root.dataset.season;
  const walk = BLOOM_DATA.goals[0];
  const p = plant({ cx: 187, base: 420, w: 104, h: 70, stem: 228, sway: 4, leaves: walk.leaves, t0: 0.06, t1: 0.36, size: 46, season, bloom: true, flowerScale: 1.5 });
  // leaf buttons: top + half their height; left ones end at x 170, right ones start at x 204
  const stalks = [[181, 170], [207, 204], [239, 170]].map(([y, to]) => stalk(p.xAt(y), y, to)).join("");
  $("today-plant").innerHTML = p.svg + stalks;
  $("today-peek").innerHTML = peek("r", 420, season);
  $("tally").textContent = `Walking: ${walk.leaves} leaves, ${walk.done} of ${walk.of} walks this week`;
}

function renderFood() {
  const { region, season } = root.dataset;
  const place = BLOOM_DATA.regions[region];
  const s = place.seasons[season];
  $("idea-title").textContent = s.idea[0];
  $("idea-text").textContent = s.idea[1].replace(/, (each|both) .*$/, ".");
  $("food-intro").textContent = `${season[0].toUpperCase() + season.slice(1)} in ${place.name}, on a €€ budget.`;

  const tops = [44, 172, 300];
  const p = plant({ cx: 187, base: 488, w: 92, h: 62, stem: 400, sway: -3, season, bloom: true, flowerScale: 1.2 });
  let art = p.svg;
  tops.forEach((top, i) => {
    const y = top + 26, left = i % 2 === 0, x = p.xAt(y);
    // the meal's own leaf points at it and fills in when picked; a small leaf balances it
    art += leaf(x, y, left ? 188 : -8, 24, { fill: picked.has(i) ? "var(--leaf)" : "var(--wall)" });
    art += leaf(p.xAt(y + 44), y + 44, left ? -24 : -156, 20);
  });
  $("food-plant").innerHTML = art;
  $("food-peek").innerHTML = peek("l", 488, season) + peek("r", 488, season);
  $("meals").innerHTML = s.meals.slice(0, 3).map(([name, note], i) => `
    <button type="button" class="meal ${i % 2 === 0 ? "l" : "r"}" style="top:${tops[i]}px" data-meal="${i}" aria-pressed="${picked.has(i)}">
      <h3>${name}</h3><p>${shortNotes[name] ?? note}</p></button>`).join("");

  $("treat").textContent = `Room for a treat: ${s.treat}.`;
  const lists = Object.entries(s.list);
  $("list-count").textContent = `${lists.reduce((n, [, items]) => n + items.length, 0)} things`;
  $("shops").innerHTML = lists.map(([kind, items]) => `
    <div class="shop"><h4>${place.shops[kind]}</h4><ul>${items.map((it) => `<li>${it}</li>`).join("")}</ul></div>`).join("");
}

function renderSwap() {
  const season = root.dataset.season;
  const p = plant({ cx: 187, base: 312, w: 80, h: 56, stem: 216, sway: 3, leaves: 3, t0: 0.08, t1: 0.3, size: 36, season, fresh: true });
  const stalks = [[63, 170], [99, 204], [149, 170], [185, 204]].map(([y, to]) => stalk(p.xAt(y), y, to)).join("");
  $("swap-plant").innerHTML = p.svg + stalks + flower(p.xAt(40), 40, "winter", 1.1);
  $("swap-peek").innerHTML = peek("l", 312, season);
}

function renderText() {
  const [hello, sub] = greetings[root.dataset.time];
  $("greeting").textContent = hello;
  $("greeting-sub").textContent = sub;
  for (const c of document.querySelectorAll(".clock")) c.textContent = clocks[root.dataset.time];
}

// Roots: a taproot from the sprout through every step's node, rootlets from an open step to its details.
function drawRoots() {
  const soil = $("trace");
  const svg = soil.querySelector(".roots");
  const box = soil.getBoundingClientRect();
  const scale = box.width / soil.offsetWidth || 1;
  const centre = (el) => {
    const r = el.getBoundingClientRect();
    return [(r.left + r.width / 2 - box.left) / scale, (r.top + r.height / 2 - box.top) / scale];
  };
  const rows = [...soil.querySelectorAll(".row")];
  const nodes = rows.map((row) => centre(row.querySelector(":scope > .node")));
  let d = "M187 24";
  let prev = [187, 24];
  for (const [i, [x, y]] of nodes.entries()) {
    const wob = i % 2 ? 5 : -5;
    d += ` C${prev[0] + wob} ${prev[1] + (y - prev[1]) * 0.4}, ${x - wob} ${y - (y - prev[1]) * 0.4}, ${x} ${y}`;
    prev = [x, y];
  }
  const end = prev[1] + 60;
  d += ` C${prev[0] - 4} ${prev[1] + 20}, ${prev[0] + 6} ${end - 20}, ${prev[0] + 2} ${end}`;
  let paths = `<path d="${d}" fill="none" stroke="var(--root)" stroke-width="2.6" stroke-linecap="round"/>`;
  // a second, thinner strand keeps it from looking like a ruler
  paths += `<path d="${d}" transform="translate(3 2)" fill="none" stroke="var(--root)" stroke-width=".9" opacity=".6"/>`;
  rows.forEach((row, i) => {
    const [nx, ny] = nodes[i];
    const toward = row.classList.contains("left") ? -1 : 1;
    // hair roots on the side away from the label
    paths += `<path d="M${nx} ${ny} q${-toward * 10} 4 ${-toward * 14} 12 M${nx - toward * 6} ${ny + 3} q${-toward * 3} 6 ${-toward * 2} 11" stroke="var(--root)" stroke-width=".8" fill="none" opacity=".7"/>`;
    if (row.querySelector(".step").getAttribute("aria-expanded") !== "true") return;
    for (const sub of row.querySelectorAll(".detail .node")) {
      const [cx, cy] = centre(sub);
      const dashed = sub.parentElement.classList.contains("unused") ? 'stroke-dasharray="3 3"' : "";
      paths += `<path d="M${nx} ${ny + 4} C${nx} ${cy - 6}, ${(nx + cx) / 2} ${cy}, ${cx} ${cy}" fill="none" stroke="var(--root)" stroke-width="1.1" stroke-linecap="round" ${dashed}/>`;
    }
  });
  svg.innerHTML = paths;
}

function render() {
  renderText();
  renderToday();
  renderFood();
  renderSwap();
  requestAnimationFrame(drawRoots);
}

// ---------- interaction ----------

$("trace").addEventListener("click", (event) => {
  const step = event.target.closest(".step");
  if (!step) return;
  const open = step.getAttribute("aria-expanded") !== "true";
  for (const s of $("trace").querySelectorAll(".step")) s.setAttribute("aria-expanded", String(s === step && open));
  requestAnimationFrame(drawRoots);
});

$("meals").addEventListener("click", (event) => {
  const meal = event.target.closest(".meal");
  if (!meal) return;
  const i = Number(meal.dataset.meal);
  picked.has(i) ? picked.delete(i) : picked.add(i);
  renderFood();
});

const sheet = (open) => {
  $("sheet").hidden = !open;
  $("list-open").setAttribute("aria-expanded", String(open));
};
$("list-open").addEventListener("click", () => sheet(true));
$("list-close").addEventListener("click", () => sheet(false));

const swaps = {
  tired: ["10 minutes of gentle mobility", "A smaller session still grows a leaf."],
  sore: ["A 15-minute easy walk", "Rest the sore muscles, move the rest."],
  busy: ["A 15-minute upper body set", "Three moves, two rounds, at home."],
};
document.querySelector(".reasons").addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  for (const b of document.querySelectorAll(".reasons button")) b.setAttribute("aria-pressed", String(b === button));
  const ill = button.dataset.why === "ill";
  $("care").hidden = !ill;
  $("offer").hidden = ill;
  if (!ill) [$("swap-name").textContent, $("swap-text").textContent] = swaps[button.dataset.why];
});

// ---------- switches and hash ----------

function apply(settings) {
  for (const [name, value] of Object.entries(settings)) {
    const input = document.querySelector(`.switches input[name="${name}"][value="${value}"]`);
    if (!input) continue;
    root.dataset[name] = value;
    input.checked = true;
  }
  render();
}

function fromHash() {
  const params = new URLSearchParams(location.hash.slice(1));
  apply(Object.fromEntries(["time", "season", "region"].filter((k) => params.has(k)).map((k) => [k, params.get(k)])));
  document.querySelector(`.reasons [data-why="${params.get("why")}"]`)?.click();
  if (params.has("list")) sheet(true);
  const step = params.get("step");
  if (step) $("trace").querySelectorAll(".step")[Number(step) - 1]?.click();
}

document.querySelector(".switches").addEventListener("change", (event) => {
  apply({ [event.target.name]: event.target.value });
  const { time, season, region } = root.dataset;
  history.replaceState(null, "", `#time=${time}&season=${season}&region=${region}`);
});

window.addEventListener("hashchange", fromHash);
window.addEventListener("resize", () => requestAnimationFrame(drawRoots));
document.fonts?.ready.then(() => requestAnimationFrame(drawRoots));
fromHash();
