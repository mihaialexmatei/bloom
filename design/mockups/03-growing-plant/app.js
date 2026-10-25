// Direction 03: switches, seasonal content, the plants and the roots of the trace.

const root = document.documentElement;
const $ = (id) => document.getElementById(id);
const clocks = { morning: "08:10", day: "13:25", evening: "19:40", night: "23:15" };

// ---------- plant drawing ----------

function leafPath(len) {
  const l = len;
  return `M0 0 C${l * 0.3} ${-l * 0.34} ${l * 0.74} ${-l * 0.3} ${l} 0 C${l * 0.74} ${l * 0.24} ${l * 0.3} ${l * 0.27} 0 0Z`;
}

function leaf(x, y, angle, len, extra = "") {
  return `<g transform="translate(${x} ${y}) rotate(${angle})"><g class="${extra}">
    <path d="${leafPath(len)}" fill="var(--leaf)" stroke="var(--line)" stroke-width="1.1"/>
    <path d="M2 0 Q${len * 0.5} ${-len * 0.04} ${len * 0.88} 0" stroke="var(--line)" stroke-width=".7" fill="none" opacity=".7"/>
  </g></g>`;
}

function flower(x, y, season) {
  const petal = (a) => `<ellipse cx="0" cy="-7" rx="4.6" ry="7" transform="rotate(${a})" fill="var(--blossom)" stroke="var(--line)" stroke-width=".9"/>`;
  if (season === "spring") {
    return `<g transform="translate(${x} ${y})"><path d="M0 2 C-7 -4 -5 -14 0 -20 C5 -14 7 -4 0 2Z" fill="var(--blossom)" stroke="var(--line)" stroke-width="1"/>
      <path d="M0 2 c-6 -1 -8 -5 -8 -8 M0 2 c6 -1 8 -5 8 -8" stroke="var(--leaf-deep)" stroke-width="1.4" fill="none"/></g>`;
  }
  if (season === "summer" || season === "autumn") {
    return `<g transform="translate(${x} ${y})">${[0, 72, 144, 216, 288].map(petal).join("")}
      <circle r="4" fill="${season === "summer" ? "#e9b44c" : "#b07a4a"}" stroke="var(--line)" stroke-width=".9"/></g>`;
  }
  // winter: a closed, sleeping bud
  return `<g transform="translate(${x} ${y})"><ellipse cx="0" cy="-7" rx="4.5" ry="8" fill="var(--blossom)" stroke="var(--line)" stroke-width="1"/>
    <path d="M-4 -2 q4 -4 8 0" stroke="var(--leaf-deep)" stroke-width="1.4" fill="none"/></g>`;
}

function pot(cx, base, w, h, season) {
  const top = base - h;
  const band = season === "winter"
    ? `<path d="M${cx - w * 0.44} ${top + 22} ${Array.from({ length: 9 }, (_, i) => `l${(w * 0.88) / 18} 4 l${(w * 0.88) / 18} -4`).join(" ")}" stroke="var(--line)" stroke-width="1" fill="none"/>
       <path d="M${cx - w * 0.45} ${top + 17} H${cx + w * 0.45} V${top + 30} H${cx - w * 0.43}Z" fill="var(--pot-band)" opacity=".7"/>`
    : root.dataset.region === "valencia"
      ? Array.from({ length: Math.floor(w / 16) }, (_, i) => {
          const x = cx - w * 0.36 + i * 16 + 4;
          return `<path d="M${x} ${top + 18} l5 5 l-5 5 l-5 -5z" fill="var(--tile)" stroke="var(--line)" stroke-width=".7"/><circle cx="${x}" cy="${top + 23}" r="1.3" fill="var(--pot)"/>`;
        }).join("")
      : `<path d="M${cx - w * 0.44} ${top + 24} H${cx + w * 0.44}" stroke="var(--pot-band)" stroke-width="5"/>`;
  return `<path d="M${cx - w / 2} ${top + 10} L${cx - w * 0.38} ${base} H${cx + w * 0.38} L${cx + w / 2} ${top + 10}Z" fill="var(--pot)" stroke="var(--line)" stroke-width="1.3"/>
    ${band}
    <rect x="${cx - w / 2 - 5}" y="${top}" width="${w + 10}" height="12" rx="3" fill="var(--pot)" stroke="var(--line)" stroke-width="1.3"/>
    <ellipse cx="${cx}" cy="${top + 2}" rx="${w / 2}" ry="3" fill="#6b5442"/>`;
}

// A stem from the pot rim, leaves alternating up it. `fresh` marks the newest leaf as growing.
function plant({ cx, base, w, h, stem, leaves, sway, season, bloom, fresh, size = 40 }) {
  const x0 = cx, y0 = base - h, x2 = cx + sway, y2 = y0 - stem, x1 = cx - sway * 0.6, y1 = y0 - stem * 0.5;
  const at = (t) => [
    (1 - t) ** 2 * x0 + 2 * (1 - t) * t * x1 + t * t * x2,
    (1 - t) ** 2 * y0 + 2 * (1 - t) * t * y1 + t * t * y2,
  ];
  let out = "";
  for (let i = 0; i < leaves; i++) {
    const t = 0.18 + (i / Math.max(leaves, 1)) * 0.74;
    const [x, y] = at(t);
    const right = i % 2 === 0;
    const len = size - i * ((size * 0.4) / Math.max(leaves, 1));
    const angle = right ? -32 - i * 3 : -148 + i * 3;
    const autumnTint = season === "autumn" && i === 1 ? " amber" : "";
    out += leaf(x, y, angle, len, (fresh && i === leaves - 1 ? "grow" : "") + autumnTint);
  }
  const stemPath = `<path d="M${x0} ${y0} Q${x1} ${y1} ${x2} ${y2}" stroke="var(--leaf-deep)" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
  const mushroom = season === "autumn"
    ? `<g transform="translate(${cx + w * 0.3} ${y0 + 1})"><path d="M-1 0 v-7 h2 v7z" fill="#efe4d4" stroke="var(--line)" stroke-width=".8"/><path d="M-6 -6 q6 -8 12 0z" fill="#c9765a" stroke="var(--line)" stroke-width=".8"/></g>`
    : "";
  return pot(cx, base, w, h, season) + stemPath + out + mushroom + (bloom ? flower(x2, y2, season) : "");
}

// ---------- rendering ----------

function renderSill() {
  const season = root.dataset.season;
  const [walk, lift] = BLOOM_DATA.goals;
  $("pots").innerHTML =
    plant({ cx: 166, base: 261, w: 98, h: 68, stem: 186, leaves: walk.leaves, sway: 14, season, bloom: true, size: 60 }) +
    plant({ cx: 294, base: 261, w: 66, h: 48, stem: 100, leaves: lift.leaves, sway: -8, season, bloom: false, size: 44 });
  $("mini-plant").innerHTML = plant({ cx: 60, base: 146, w: 56, h: 42, stem: 84, leaves: 4, sway: 6, season, bloom: false, fresh: true });
  // the amber leaf in autumn
  for (const g of document.querySelectorAll(".amber path:first-child")) g.setAttribute("fill", "var(--amber)");
}

function renderGoals() {
  $("goal-list").innerHTML = BLOOM_DATA.goals.map((g) => `
    <div class="goal">
      <h3>${g.name}</h3>
      <p class="stage">${g.stage}, ${g.leaves} leaves so far</p>
      <p class="next">${g.next}</p>
      <div class="count" role="img" aria-label="${g.done} of ${g.of} ${g.unit} this week">
        ${Array.from({ length: g.of }, (_, i) => `<i class="${i < g.done ? "on" : ""}"></i>`).join("")}
      </div>
    </div>`).join("");
}

const shopIcons = {
  market: `<path d="M3 11 h20 l-2-6 H5z M5 11 v11 h16 V11 M9 22 v-6 h8 v6" />`,
  supermarket: `<path d="M3 22 V9 l10-5 l10 5 v13z M8 22 v-7 h10 v7 M3 9 h20" />`,
  discount: `<path d="M4 13 l9-9 h9 v9 l-9 9z" /><circle cx="17.5" cy="8.5" r="1.6" />`,
};

function renderFood() {
  const { region, season } = root.dataset;
  const place = BLOOM_DATA.regions[region];
  const s = place.seasons[season];
  $("idea-title").textContent = s.idea[0];
  $("idea-text").textContent = s.idea[1];
  $("ft-breakfast").textContent = s.today[0];
  $("ft-later").textContent = s.today[1];
  $("ft-treat").textContent = s.treat;
  const seasonName = season[0].toUpperCase() + season.slice(1);
  $("food-intro").textContent = `${seasonName} in ${place.name}, for a €€ budget and the shops you go to. Pick two or three.`;
  $("meals").innerHTML = s.meals.map(([name, note], i) => `
    <li><div><h3>${name}</h3><p>${note}</p></div>
      <button type="button" class="pick" aria-pressed="${i < 2}" aria-label="Pick ${name}">
        <svg viewBox="0 0 20 20"><path d="M4 11 c3 2 4 4 5 5 c2-6 5-9 8-11" stroke="var(--leaf-deep)" stroke-width="2" fill="none" stroke-linecap="round"/></svg>
      </button></li>`).join("");
  $("treat").textContent = `And room for a treat: ${s.treat}.`;
  $("shops").innerHTML = Object.entries(s.list).map(([kind, items]) => `
    <div class="shop">
      <svg viewBox="0 0 26 26" aria-hidden="true" fill="none" stroke="var(--line)" stroke-width="1.4" stroke-linejoin="round">${shopIcons[kind]}</svg>
      <h4>${place.shops[kind]}</h4>
      <ul>${items.map((it) => `<li>${it}</li>`).join("")}</ul>
    </div>`).join("");
}

function renderText() {
  const { time } = root.dataset;
  const [hello, sub] = BLOOM_DATA.greetings[time];
  $("greeting").textContent = hello;
  $("greeting-sub").textContent = sub;
  for (const c of document.querySelectorAll(".clock")) c.textContent = clocks[time];
}

// Roots: every strand starts at the sprout on the soil line and reaches its own node.
function drawRoots() {
  const trace = $("trace");
  const svg = trace.querySelector(".roots");
  const box = trace.getBoundingClientRect();
  const scale = box.width / trace.offsetWidth || 1;
  const nodes = [...trace.querySelectorAll(".node")];
  const sx = 34;
  let paths = "";
  nodes.forEach((node, i) => {
    const r = node.getBoundingClientRect();
    const nx = (r.left + r.width / 2 - box.left) / scale;
    const ny = (r.top + r.height / 2 - box.top) / scale;
    const unused = node.parentElement.classList.contains("unused");
    const wob = ((i * 37) % 13) - 6;
    const lane = 18 + ((i * 7) % 4) * 5;
    const bend = Math.min(46, 18 + ny * 0.12);
    const d = `M${sx + wob * 0.4} -2 C${sx + wob * 1.6} ${ny * 0.3}, ${lane + wob} ${ny * 0.62}, ${lane} ${ny - bend} C${lane} ${ny - bend * 0.3}, ${lane + 8} ${ny}, ${nx - 4} ${ny}`;
    const width = Math.max(0.9, 2.4 - ny / 420);
    paths += `<path d="${d}" fill="none" stroke="var(--root)" stroke-width="${width.toFixed(2)}" stroke-linecap="round" ${unused ? 'stroke-dasharray="3 4" opacity=".8"' : ""}/>`;
    if (!unused) paths += `<path d="M${nx - 10} ${ny} q-3 5 -9 6 M${nx - 16} ${ny + 1} q-2 -5 -7 -6" stroke="var(--root)" stroke-width=".8" fill="none" opacity=".7"/>`;
  });
  svg.innerHTML = paths;
}

function render() {
  renderText();
  renderSill();
  renderGoals();
  renderFood();
  requestAnimationFrame(drawRoots);
}

// ---------- swap screen ----------

const swaps = {
  tired: ["10 minutes of gentle mobility", "Same kind of training, just lighter. It still grows a leaf on your plant."],
  sore: ["A 15-minute easy walk", "Let the sore muscles rest and move the rest of you. It still grows a leaf."],
  busy: ["A 15-minute upper body set", "Three moves, two rounds, at home. Short and it still counts."],
};

document.querySelector(".reasons").addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  for (const b of document.querySelectorAll(".reasons button")) b.setAttribute("aria-pressed", String(b === button));
  const why = button.dataset.why;
  const ill = why === "ill";
  $("care").hidden = !ill;
  for (const id of ["smaller", "who", "swap-actions"]) $(id).hidden = ill;
  if (!ill) {
    $("swap-title").textContent = swaps[why][0];
    $("swap-text").textContent = swaps[why][1];
  }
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
  root.classList.toggle("tall", params.has("tall")); // verification only: show whole screens
  apply(Object.fromEntries(["time", "season", "region"].filter((k) => params.has(k)).map((k) => [k, params.get(k)])));
  document.querySelector(`.reasons [data-why="${params.get("why")}"]`)?.click();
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
