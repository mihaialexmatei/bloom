// Window seat, round 2: the view through the window fills each screen; all content sits in one
// bottom sheet over it. Draws the scene, the mug and the vase, then fills the screens from BLOOM.

const root = document.documentElement;
const el = (tag, className, text) => Object.assign(document.createElement(tag), className ? { className } : {}, text ? { textContent: text } : {});
const range = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");

const W = 370;
const H = 824;

// One portrait scene per screen. `sill` is the y where the sheet (or, on Ask, the seat) begins:
// the landscape, the sill, the mug and the vase are all placed relative to it.
function sceneSVG(id, sill) {
  const G = sill - 16;
  const mid = Math.max(130, Math.round(G * 0.46));
  const tulip = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0 V-14" stroke="var(--stem)" stroke-width="1.6"/><path d="M-5 -14 C-5 -22 5 -22 5 -14 L3 -24 L0 -19 L-3 -24Z" fill="var(--tulip)"/></g>`;
  const daisy = (x, y) => `<g transform="translate(${x} ${y})"><path d="M0 0 V-10" stroke="var(--stem)" stroke-width="1.2"/>${range(6, (i) => `<ellipse cx="0" cy="-14.5" rx="1.6" ry="3" fill="#fffdf6" transform="rotate(${i * 60} 0 -11)"/>`)}<circle cx="0" cy="-11" r="1.8" fill="#f2c45a"/></g>`;
  const mushroom = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-3 0 C-3 -5 -2 -8 -2 -10 H2 C2 -8 3 -5 3 0Z" fill="#f6efe2"/><path d="M-9 -9 C-8 -18 8 -18 9 -9Z" fill="#c8614f"/><circle cx="-3" cy="-13" r="1.3" fill="#fff6ea"/><circle cx="3" cy="-12" r="1" fill="#fff6ea"/></g>`;
  const leaf = (x, y, d, c) => `<path class="fall" style="animation-delay:${d}s" d="M${x} ${y} c3 -5 9 -5 10 0 c-2 5 -8 5 -10 0z" fill="${c}"/>`;
  const flake = (x, y, d) => `<circle class="flake" style="animation-delay:${d}s" cx="${x}" cy="${y}" r="1.8" fill="#fff"/>`;
  const drop = (x, y, d) => `<path class="rain" style="animation-delay:${d}s" d="M${x} ${y} l-4 14" stroke="rgba(235,240,250,.75)" stroke-width="1.2" stroke-linecap="round"/>`;
  const stars = [[60, 70], [110, 120], [150, 60], [214, 96], [300, 130], [44, 160], [236, 54], [330, 76]].filter(([, y]) => y < G - 90);

  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMin slice" class="scene-svg" aria-hidden="true">
    <defs>
      <linearGradient id="sky-${id}" x1="0" y1="0" x2="0" y2="${G}" gradientUnits="userSpaceOnUse"><stop offset="0" class="sky-top"/><stop offset="1" class="sky-bottom"/></linearGradient>
    </defs>
    <rect width="${W}" height="${G}" fill="url(#sky-${id})"/>
    <circle class="t t-morning" cx="92" cy="${G - 120}" r="17" fill="var(--sun)"/>
    <circle class="t t-day" cx="110" cy="${Math.min(96, G - 90)}" r="16" fill="var(--sun)"/>
    <circle class="t t-evening" cx="262" cy="${G - 92}" r="24" fill="var(--sun)" opacity=".9"/>
    <g class="t t-night">
      <circle cx="262" cy="${Math.min(100, G - 100)}" r="14" fill="var(--sun)"/><circle cx="269" cy="${Math.min(95, G - 105)}" r="12" fill="var(--sky-top)"/>
      ${stars.map(([x, y], i) => `<circle class="twinkle" style="animation-delay:-${i * 0.7}s" cx="${x}" cy="${y}" r="1.4" fill="#f4efd6"/>`).join("")}
    </g>
    <g class="t t-morning t-day w-cloudy" fill="var(--cloud)">
      <path class="drift" d="M50 ${Math.min(110, G - 110)} c0 -10 14 -13 20 -6 c4 -10 22 -9 23 3 c10 0 11 13 1 14 h-40 c-10 0 -11 -11 -4 -11z"/>
      <path class="drift" style="animation-delay:-20s" d="M210 ${Math.min(150, G - 74)} c0 -8 11 -10 16 -5 c3 -8 17 -7 18 2 c8 0 9 10 1 11 h-31 c-8 0 -9 -8 -4 -8z"/>
    </g>
    <g class="land" transform="translate(0 ${G - 266})">
      <g class="r r-kortrijk" fill="var(--far)">
        <path d="M60 196 V168 L70 150 L80 168 V196Z M100 196 V168 L110 150 L120 168 V196Z M78 184 H102 V196 H78Z"/>
        <path d="M134 198 V180 H140 V174 H146 V168 L152 174 H158 V180 H164 V198Z M168 198 V184 L178 176 L188 184 V198Z"/>
      </g>
      <g class="r r-valencia" fill="var(--far)">
        <path d="M88 198 V144 H102 V198Z M90 144 V136 H100 V144Z M94 136 V128 H96 V136Z"/>
        <path d="M114 198 V182 C114 164 148 164 148 182 V198Z M129 166 V158 H133 V166Z"/>
        <path d="M50 214 C52 196 54 182 52 170" stroke="var(--far)" stroke-width="3" fill="none"/>
        <path d="M52 170 C42 164 34 168 30 174 M52 170 C60 162 70 164 74 170 M52 170 C48 160 40 158 36 160 M52 170 C58 160 66 158 70 160" stroke="var(--far)" stroke-width="3" fill="none" stroke-linecap="round"/>
      </g>
      <path d="M0 196 C70 178 140 192 196 184 S300 174 370 182 V266 H0Z" fill="var(--hill)"/>
      <path d="M0 222 C100 212 220 216 370 208 V266 H0Z" fill="var(--lawn)"/>
      <g fill="var(--fence)">${range(14, (i) => `<path d="M${20 + i * 12} 228 V212 l2.5 -3 l2.5 3 V228Z"/>`)}<rect x="18" y="216" width="168" height="3"/></g>
      <g class="s s-winter" fill="#fff">${range(14, (i) => `<ellipse cx="${22.5 + i * 12}" cy="209.5" rx="3.2" ry="1.6"/>`)}<rect x="18" y="214.5" width="168" height="1.8" rx="1"/></g>
      <g class="tree">
        <path d="M280 228 C282 206 280 188 276 170 M279 196 C270 186 262 182 254 180 M278 186 C288 176 296 172 306 170" stroke="var(--bark)" stroke-width="5" stroke-linecap="round" fill="none"/>
        <g class="s s-spring s-summer s-autumn" fill="var(--canopy)">
          <circle cx="276" cy="156" r="30"/><circle cx="252" cy="168" r="20"/><circle cx="302" cy="164" r="22"/><circle cx="280" cy="134" r="22"/>
        </g>
        <g class="s s-spring" fill="#f6c6d4">${[[264, 148], [288, 140], [298, 160], [258, 168], [280, 164], [274, 128], [310, 168], [246, 158]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.4"/>`).join("")}</g>
        <g class="s s-autumn" fill="#c9653f">${[[264, 148], [290, 144], [300, 166], [256, 170], [278, 164]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5"/>`).join("")}</g>
        <g class="s s-winter" stroke="var(--bark)" stroke-linecap="round" fill="none">
          <path d="M276 170 C274 154 270 144 264 134 M276 158 C284 148 290 140 294 130 M268 144 C262 140 256 140 250 142 M254 180 C248 174 244 168 242 160 M306 170 C312 164 316 158 318 150" stroke-width="2.6"/>
          <path d="M264 134 c-2 -2 2 -4 4 -2 M294 130 c2 -2 4 2 1 3" stroke="#fff" stroke-width="3"/>
        </g>
      </g>
      <g class="s s-spring">${tulip(56, 244)}${tulip(68, 246, 0.9)}${tulip(80, 243)}
        <g class="glide" fill="var(--bird)"><path d="M120 110 q6 -6 12 0 q6 -6 12 0 q-6 2 -12 2 q-6 0 -12 -2z"/></g>
      </g>
      <g class="s s-summer">${daisy(56, 246)}${daisy(70, 248)}${daisy(86, 244)}${daisy(200, 252)}
        <g class="flutter"><path d="M160 150 c-9 -10 -12 3 0 1 c12 2 9 -11 0 -1z" fill="#f2b15a"/><path d="M160 150 v4" stroke="var(--bark)" stroke-width="1.2"/></g>
      </g>
      <g class="s s-autumn">${mushroom(64, 250)}${mushroom(78, 253, 0.75)}
        <g transform="translate(150 248)"><path d="M-12 0 C-14 -12 6 -16 12 -6 C14 -2 12 0 10 0Z" fill="#8a6a4f"/>${range(5, (i) => `<path d="M${-10 + i * 4.5} ${-6 - (i % 2) * 3} l2 -5 l2 5" fill="#6f523c"/>`)}<circle cx="12" cy="-4" r="1.4" fill="#2d2b45"/></g>
        ${leaf(258, 158, -1, "#e0a14f")}${leaf(294, 148, -5, "#c9653f")}${leaf(278, 168, -9, "#e0a14f")}
      </g>
      <g class="s s-winter">
        <g transform="translate(196 210)"><ellipse cx="0" cy="-6" rx="7" ry="6" fill="#8b6a55"/><circle cx="-5" cy="-10" r="4.2" fill="#8b6a55"/><ellipse cx="-3" cy="-5" rx="4" ry="3.6" fill="#e4744e"/><path d="M-9 -10 l-3 1 l3 1z" fill="#3a3346"/><circle cx="-6" cy="-11" r=".9" fill="#2d2b45"/><path d="M6 -4 l6 -3" stroke="#8b6a55" stroke-width="3" stroke-linecap="round"/></g>
      </g>
    </g>
    <g class="s s-winter">${[[50, 0.2], [120, 0.1], [190, 0.35], [250, 0.15], [320, 0.3], [90, 0.5]].map(([x, f], i) => flake(x, Math.round(G * f), -i * 2)).join("")}</g>
    <g class="w w-rain">${range(12, (i) => drop(20 + i * 30, Math.round(G * 0.1), -(i * 0.37).toFixed(2)))}</g>
    <path d="M30 ${G} L170 0 L196 0 L56 ${G}Z" fill="#fff" opacity=".06"/>

    <g fill="var(--wood)">
      <rect x="0" y="0" width="${W}" height="10"/><rect x="0" y="0" width="9" height="${G}"/><rect x="${W - 9}" y="0" width="9" height="${G}"/>
      <rect x="${W / 2 - 3.5}" y="0" width="7" height="${G}"/><rect x="0" y="${mid}" width="${W}" height="6"/>
    </g>
    <rect x="0" y="${G}" width="${W}" height="${H - G}" fill="var(--wall)"/>
    <rect x="0" y="${G}" width="${W}" height="12" fill="var(--wood-light)"/>
    <rect x="0" y="${G + 12}" width="${W}" height="6" fill="var(--wood-dark)"/>
    <rect x="0" y="${G + 18}" width="${W}" height="${H - G - 18}" fill="var(--seat)"/>
    <g transform="translate(14 ${G - 76})">${mugBody()}</g>
    <g transform="translate(${W - 92} ${G - 102})">${vaseBody()}</g>
  </svg>`;
}


// The mug: coffee in the morning, water by day, tea in the evening, warm milk at night.
function mugBody() {
  return `
    <g class="steam-lines" stroke="var(--steam)" stroke-width="3" fill="none" stroke-linecap="round">
      <path d="M40 34 C34 24 46 18 40 6"/><path style="animation-delay:-2s" d="M54 36 C48 26 60 20 54 8"/>
    </g>
    <g class="t t-morning t-evening t-night">
      <path d="M26 44 C38 50 70 44 76 50 L74 70 C73 76 69 78 64 78 H38 C33 78 29 76 28 70Z" fill="var(--mug)"/>
      <path d="M26 44 H76 V70 C76 76 72 78 66 78 H36 C30 78 26 76 26 70Z" fill="var(--mug)"/>
      <path d="M76 50 C88 50 88 68 76 68" stroke="var(--mug)" stroke-width="5" fill="none"/>
      <ellipse cx="51" cy="44" rx="25" ry="4" fill="var(--drink)"/>
      <path d="M32 54 H70" stroke="var(--mug-band)" stroke-width="4"/>
    </g>
    <g class="t t-evening"><path d="M62 44 C64 52 66 58 68 62" stroke="#f6efe2" stroke-width="1" fill="none"/><rect x="64" y="60" width="8" height="9" rx="1" fill="#f6efe2"/></g>
    <g class="t t-day">
      <path d="M34 34 H68 L64 78 H38Z" fill="rgba(255,255,255,.55)"/><path d="M35.5 46 H66.5 L64 78 H38Z" fill="rgba(150,200,235,.6)"/>
      <circle cx="58" cy="38" r="7" fill="#f4d76a"/><circle cx="58" cy="38" r="5" fill="#f9e9a0"/>
    </g>`;
}

// The vase holds what is in season: tulips, daisies, a maple twig, or pine and berries.
function vaseBody() {
  return `
    <g class="s s-spring">${[[34, 30, -12], [48, 22, 0], [60, 32, 12]].map(([x, y, r]) => `<g transform="rotate(${r} 46 78)"><path d="M46 78 L${x} ${y + 10}" stroke="var(--stem)" stroke-width="2"/><path d="M${x - 6} ${y + 10} C${x - 6} ${y} ${x + 6} ${y} ${x + 6} ${y + 10} L${x + 4} ${y - 2} L${x} ${y + 4} L${x - 4} ${y - 2}Z" fill="var(--tulip)"/></g>`).join("")}</g>
    <g class="s s-summer">${[[32, 30], [48, 18], [62, 34]].map(([x, y]) => `<path d="M46 78 L${x} ${y}" stroke="var(--stem)" stroke-width="1.8"/>${range(8, (i) => `<ellipse cx="${x}" cy="${y - 7}" rx="2.4" ry="5" fill="#fffdf6" transform="rotate(${i * 45} ${x} ${y})"/>`)}<circle cx="${x}" cy="${y}" r="3.4" fill="#f2c45a"/>`).join("")}</g>
    <g class="s s-autumn"><path d="M46 78 C44 60 40 44 30 26 M43 56 C52 46 60 40 66 30" stroke="var(--bark)" stroke-width="2" fill="none"/>${[[30, 24, "#e0a14f"], [66, 28, "#c9653f"], [38, 40, "#c9653f"], [58, 44, "#e0a14f"]].map(([x, y, c]) => `<path d="M${x} ${y - 8} l3 6 l6 -2 l-3 6 l5 3 l-7 1 l-1 6 l-3 -4 l-3 4 l-1 -6 l-7 -1 l5 -3 l-3 -6 l6 2z" fill="${c}"/>`).join("")}</g>
    <g class="s s-winter"><path d="M46 78 C44 60 40 44 32 28 M46 70 C52 56 58 44 64 32" stroke="var(--bark)" stroke-width="2" fill="none"/>${range(8, (i) => `<path d="M${36 + (i % 4) * 2} ${32 + i * 5} l-8 -4 M${38 + (i % 4) * 2} ${32 + i * 5} l7 -5" stroke="#4f7d64" stroke-width="2" stroke-linecap="round"/>`)}<circle cx="60" cy="36" r="3.6" fill="var(--berry)"/><circle cx="64" cy="42" r="3.2" fill="var(--berry)"/><circle cx="56" cy="42" r="3" fill="var(--berry)"/></g>
    <path d="M32 98 C30 90 34 84 36 76 H56 C58 84 62 90 60 98 C60 102 56 104 52 104 H40 C36 104 32 102 32 98Z" fill="var(--vase)"/>
    <path d="M36 76 H56" stroke="var(--vase-rim)" stroke-width="3"/>`;
}


const MUG_LINES = {
  morning: "Coffee's on.",
  day: "A glass of water on the sill.",
  evening: "Tea's steeping.",
  night: "Warm milk, then bed?",
};
const SESSION_NOTES = {
  morning: "25 minutes at 17:30.",
  day: "25 minutes at 17:30.",
  evening: "25 minutes, still fine at 19:45.",
  night: "or tomorrow, just as good.",
};

function setText(key, value) {
  for (const node of document.querySelectorAll(`[data-k="${key}"]`)) node.textContent = value;
}

function render() {
  const { time, season, region } = root.dataset;
  const place = BLOOM.regions[region];
  const s = place.seasons[season];
  root.dataset.weather = region === "kortrijk" && season === "autumn" ? "rain" : region === "kortrijk" && season === "winter" ? "snow" : "clear";

  setText("clock", BLOOM.clock[time]);
  setText("greeting", BLOOM.greetings[time]);
  setText("mug-line", MUG_LINES[time]);
  setText("card-title", s.card[0]);
  setText("card-body", s.card[1]);
  setText("river", place.river);
  setText("session-note", SESSION_NOTES[time]);
  setText("season-name", season[0].toUpperCase() + season.slice(1));
  setText("place", place.name);
  setText("treat", s.treat);
  setText("list-count", `${Object.values(s.list).flat().length} things from ${Object.keys(s.list).length} shops`);

  const tints = ["butter", "mint", "blush"];
  const meals = document.querySelector('[data-k="meals"]');
  meals.replaceChildren(
    ...s.meals.map(([name, note], i) => {
      const li = el("li");
      const dish = el("span", `dish n-${tints[i % 3]}`);
      dish.setAttribute("aria-hidden", "true");
      const text = el("div");
      text.append(el("h3", "", name), el("p", "", note));
      li.append(dish, text);
      return li;
    }),
  );
}

function syncInputs() {
  for (const input of document.querySelectorAll(".switches input")) {
    input.checked = root.dataset[input.name] === input.value;
  }
}

for (const node of document.querySelectorAll("[data-scene]")) node.innerHTML = sceneSVG(node.dataset.scene, Number(node.dataset.sill));

Object.assign(root.dataset, readHash({ time: "evening", season: "autumn", region: "kortrijk" }));
syncInputs();
render();

document.querySelector(".switches").addEventListener("change", (event) => {
  root.dataset[event.target.name] = event.target.value;
  const { time, season, region } = root.dataset;
  history.replaceState(null, "", `#time=${time}&season=${season}&region=${region}`);
  render();
});
