// Window seat: draws the view, the mug and the vase, then fills the four screens from BLOOM.

const root = document.documentElement;
const el = (tag, className, text) => Object.assign(document.createElement(tag), className ? { className } : {}, text ? { textContent: text } : {});

const GLASS = "M32 252 V104 A138 74 0 0 1 308 104 V252 Z";
const FRAME = "M18 254 V102 A152 88 0 0 1 322 102 V254 Z";

const range = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");

function windowSVG(id) {
  const tulip = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0 V-14" stroke="var(--stem)" stroke-width="1.6"/><path d="M-5 -14 C-5 -22 5 -22 5 -14 L3 -24 L0 -19 L-3 -24Z" fill="var(--tulip)"/></g>`;
  const daisy = (x, y) => `<g transform="translate(${x} ${y})"><path d="M0 0 V-10" stroke="var(--stem)" stroke-width="1.2"/>${range(6, (i) => `<ellipse cx="0" cy="-14.5" rx="1.6" ry="3" fill="#fffdf6" transform="rotate(${i * 60} 0 -11)"/>`)}<circle cx="0" cy="-11" r="1.8" fill="#f2c45a"/></g>`;
  const mushroom = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-3 0 C-3 -5 -2 -8 -2 -10 H2 C2 -8 3 -5 3 0Z" fill="#f6efe2"/><path d="M-9 -9 C-8 -18 8 -18 9 -9Z" fill="#c8614f"/><circle cx="-3" cy="-13" r="1.3" fill="#fff6ea"/><circle cx="3" cy="-12" r="1" fill="#fff6ea"/></g>`;
  const leaf = (x, y, d, c) => `<path class="fall" style="animation-delay:${d}s" d="M${x} ${y} c3 -5 9 -5 10 0 c-2 5 -8 5 -10 0z" fill="${c}"/>`;
  const flake = (x, y, d) => `<circle class="flake" style="animation-delay:${d}s" cx="${x}" cy="${y}" r="1.8" fill="#fff"/>`;
  const drop = (x, d) => `<path class="rain" style="animation-delay:${d}s" d="M${x} 20 l-4 14" stroke="rgba(235,240,250,.75)" stroke-width="1.2" stroke-linecap="round"/>`;

  return `<svg viewBox="0 0 340 266" class="window-svg">
    <defs>
      <linearGradient id="sky-${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="sky-top"/><stop offset="1" class="sky-bottom"/></linearGradient>
      <clipPath id="glass-${id}"><path d="${GLASS}"/></clipPath>
    </defs>
    <path d="${FRAME}" fill="var(--wood)"/>
    <g clip-path="url(#glass-${id})">
      <rect x="0" y="0" width="340" height="266" fill="url(#sky-${id})"/>
      <circle class="t t-morning" cx="92" cy="150" r="17" fill="var(--sun)"/>
      <circle class="t t-day" cx="118" cy="66" r="16" fill="var(--sun)"/>
      <circle class="t t-evening" cx="236" cy="170" r="24" fill="var(--sun)" opacity=".9"/>
      <g class="t t-night">
        <circle cx="240" cy="66" r="14" fill="var(--sun)"/><circle cx="247" cy="61" r="12" fill="var(--sky-top-c)"/>
        ${[[70, 60], [110, 92], [150, 48], [196, 84], [286, 100], [60, 120], [214, 40]].map(([x, y], i) => `<circle class="twinkle" style="animation-delay:-${i * 0.7}s" cx="${x}" cy="${y}" r="1.4" fill="#f4efd6"/>`).join("")}
      </g>
      <g class="t t-morning t-day w-cloudy" fill="var(--cloud)">
        <path class="drift" d="M60 100 c0 -10 14 -13 20 -6 c4 -10 22 -9 23 3 c10 0 11 13 1 14 h-40 c-10 0 -11 -11 -4 -11z"/>
        <path class="drift" style="animation-delay:-20s" d="M200 76 c0 -8 11 -10 16 -5 c3 -8 17 -7 18 2 c8 0 9 10 1 11 h-31 c-8 0 -9 -8 -4 -8z"/>
      </g>
      <g class="land">
        <g class="r r-kortrijk" fill="var(--far)">
          <path d="M70 192 V164 L80 146 L90 164 V192Z M110 192 V164 L120 146 L130 164 V192Z M88 180 H112 V192 H88Z"/>
          <path d="M142 194 V176 H148 V170 H154 V164 L160 170 H166 V176 H172 V194Z M176 194 V180 L186 172 L196 180 V194Z"/>
        </g>
        <g class="r r-valencia" fill="var(--far)">
          <path d="M98 194 V140 H112 V194Z M100 140 V132 H110 V140Z M104 132 V124 H106 V132Z"/>
          <path d="M124 194 V178 C124 160 158 160 158 178 V194Z M139 162 V154 H143 V162Z"/>
          <path d="M60 210 C62 192 64 178 62 166" stroke="var(--far)" stroke-width="3" fill="none"/>
          <path d="M62 166 C52 160 44 164 40 170 M62 166 C70 158 80 160 84 166 M62 166 C58 156 50 154 46 156 M62 166 C68 156 76 154 80 156" stroke="var(--far)" stroke-width="3" fill="none" stroke-linecap="round"/>
        </g>
        <path d="M32 194 C90 176 150 190 200 182 S280 172 308 180 V230 H32Z" fill="var(--hill)"/>
        <path d="M32 216 C100 208 200 212 308 206 V252 H32Z" fill="var(--lawn)"/>
        <g fill="var(--fence)">${range(14, (i) => `<path d="M${40 + i * 12} 222 V206 l2.5 -3 l2.5 3 V222Z"/>`)}<rect x="38" y="210" width="168" height="3"/></g>
        <g class="s s-winter" fill="#fff">${range(14, (i) => `<ellipse cx="${42.5 + i * 12}" cy="203.5" rx="3.2" ry="1.6"/>`)}<rect x="38" y="208.5" width="168" height="1.8" rx="1"/></g>

        <g class="tree">
          <path d="M252 220 C254 198 252 180 248 162 M251 188 C242 178 234 174 226 172 M250 178 C260 168 268 164 278 162" stroke="var(--bark)" stroke-width="5" stroke-linecap="round" fill="none"/>
          <g class="s s-spring s-summer s-autumn" fill="var(--canopy)">
            <circle cx="248" cy="148" r="30"/><circle cx="224" cy="160" r="20"/><circle cx="274" cy="156" r="22"/><circle cx="252" cy="126" r="22"/>
          </g>
          <g class="s s-spring" fill="#f6c6d4">${[[236, 140], [260, 132], [270, 152], [230, 160], [252, 156], [246, 120], [282, 160], [218, 150]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.4"/>`).join("")}</g>
          <g class="s s-autumn" fill="#c9653f">${[[236, 140], [262, 136], [272, 158], [228, 162], [250, 156]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5"/>`).join("")}</g>
          <g class="s s-winter" stroke="var(--bark)" stroke-linecap="round" fill="none">
            <path d="M248 162 C246 146 242 136 236 126 M248 150 C256 140 262 132 266 122 M240 136 C234 132 228 132 222 134 M226 172 C220 166 216 160 214 152 M278 162 C284 156 288 150 290 142" stroke-width="2.6"/>
            <path d="M236 126 c-2 -2 2 -4 4 -2 M266 122 c2 -2 4 2 1 3" stroke="#fff" stroke-width="3"/>
          </g>
        </g>

        <g class="s s-spring">${tulip(70, 236)}${tulip(82, 238, 0.9)}${tulip(94, 235)}
          <g class="glide" fill="var(--bird)"><path d="M130 104 q6 -6 12 0 q6 -6 12 0 q-6 2 -12 2 q-6 0 -12 -2z"/><path d="M154 104 l6 1" stroke="var(--bark)" stroke-width="1.4"/></g>
        </g>
        <g class="s s-summer">${daisy(70, 238)}${daisy(84, 240)}${daisy(100, 236)}${daisy(190, 244)}
          <g class="flutter"><path d="M152 150 c-9 -10 -12 3 0 1 c12 2 9 -11 0 -1z" fill="#f2b15a"/><path d="M152 150 v4" stroke="var(--bark)" stroke-width="1.2"/></g>
        </g>
        <g class="s s-autumn">${mushroom(80, 242)}${mushroom(94, 245, 0.75)}
          <g transform="translate(150 240)"><path d="M-12 0 C-14 -12 6 -16 12 -6 C14 -2 12 0 10 0Z" fill="#8a6a4f"/>${range(5, (i) => `<path d="M${-10 + i * 4.5} ${-6 - (i % 2) * 3} l2 -5 l2 5" fill="#6f523c"/>`)}<circle cx="12" cy="-4" r="1.4" fill="#2d2b45"/></g>
          <g transform="translate(212 246)"><ellipse cx="0" cy="-6" rx="11" ry="8" fill="#e58f43"/><ellipse cx="0" cy="-6" rx="4" ry="8" fill="#ef9f55"/><path d="M0 -14 v-4" stroke="var(--stem)" stroke-width="2"/></g>
          ${leaf(230, 150, -1, "#e0a14f")}${leaf(266, 140, -5, "#c9653f")}${leaf(250, 160, -9, "#e0a14f")}
        </g>
        <g class="s s-winter">
          <g transform="translate(184 205)"><ellipse cx="0" cy="-6" rx="7" ry="6" fill="#8b6a55"/><circle cx="-5" cy="-10" r="4.2" fill="#8b6a55"/><ellipse cx="-3" cy="-5" rx="4" ry="3.6" fill="#e4744e"/><path d="M-9 -10 l-3 1 l3 1z" fill="#3a3346"/><circle cx="-6" cy="-11" r=".9" fill="#2d2b45"/><path d="M6 -4 l6 -3" stroke="#8b6a55" stroke-width="3" stroke-linecap="round"/></g>
          ${flake(60, 40, -1)}${flake(120, 20, -4)}${flake(180, 50, -7)}${flake(240, 30, -2)}${flake(290, 60, -9)}${flake(90, 70, -11)}
        </g>
      </g>
      <g class="w w-rain">${range(12, (i) => drop(40 + i * 24, -(i * 0.37).toFixed(2)))}
        ${[[70, 130], [140, 186], [214, 112], [280, 200], [110, 220]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.2" fill="rgba(255,255,255,.55)"/>`).join("")}
      </g>
      <path d="M40 252 L150 60 L176 60 L66 252Z" fill="#fff" opacity=".07"/>
    </g>
    <rect x="166" y="22" width="8" height="232" fill="var(--wood)"/>
    <rect x="32" y="150" width="276" height="7" fill="var(--wood)"/>
    <rect x="4" y="248" width="332" height="12" rx="3" fill="var(--wood-light)"/>
    <rect x="10" y="258" width="320" height="7" rx="2" fill="var(--wood-dark)"/>
    <g transform="translate(16 170)">${mugBody()}</g>
    <g transform="translate(262 150)">${vaseBody()}</g>
  </svg>`;
}

// The mug: coffee in the morning, water by day, tea in the evening, warm milk at night.
function mugBody() {
  return `
    <g class="steam" stroke="var(--steam)" stroke-width="3" fill="none" stroke-linecap="round">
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
  morning: "Planned for 17:30.",
  day: "Planned for 17:30.",
  evening: "Still fine at 19:45.",
  night: "Tomorrow morning is just as good.",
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
  setText("weather", s.weather);
  setText("mug-line", MUG_LINES[time]);
  setText("card-title", s.card[0]);
  setText("card-body", s.card[1]);
  setText("river-cap", place.river[0].toUpperCase() + place.river.slice(1));
  setText("session-note", SESSION_NOTES[time]);
  setText("tonight", s.meals[0][0].toLowerCase());
  setText("season-name", season[0].toUpperCase() + season.slice(1));
  setText("place", place.name);
  setText("treat", s.treat[0].toLowerCase());
  setText("treat-note", s.treat[1]);

  const tints = ["butter", "mint", "sky", "blush"];
  const meals = document.querySelector('[data-k="meals"]');
  meals.replaceChildren(
    ...s.meals.map(([name, note, minutes], i) => {
      const card = el("article", `note meal n-${tints[i % 4]}`);
      card.append(el("h3", "", name), el("p", "", note), el("p", "fine", `About ${minutes} min`));
      return card;
    }),
  );

  const list = document.querySelector('[data-k="list"]');
  list.replaceChildren(
    ...Object.entries(s.list).map(([shop, items]) => {
      const group = el("div", "shop");
      const head = el("h4", `shop-${shop === "Mercado" || shop === "Market" ? "market" : shop === "Supermarket" ? "super" : "discount"}`, shop);
      const ul = el("ul");
      for (const item of items) {
        const li = el("li", item.startsWith("~") ? "seasonal" : "", item.replace("~", ""));
        ul.append(li);
      }
      group.append(head, ul);
      return group;
    }),
  );
}

function syncInputs() {
  for (const input of document.querySelectorAll(".switches input")) {
    input.checked = root.dataset[input.name] === input.value;
  }
}

for (const node of document.querySelectorAll("[data-window]")) node.innerHTML = windowSVG(node.dataset.window);
for (const node of document.querySelectorAll("[data-mug]")) node.innerHTML = `<g transform="translate(4 2)">${mugBody()}</g>`;
for (const node of document.querySelectorAll("[data-vase]")) node.innerHTML = `<g transform="translate(-2 2)">${vaseBody()}</g>`;

Object.assign(root.dataset, readHash({ time: "evening", season: "autumn", region: "kortrijk" }));
syncInputs();
render();

document.querySelector(".switches").addEventListener("change", (event) => {
  root.dataset[event.target.name] = event.target.value;
  const { time, season, region } = root.dataset;
  history.replaceState(null, "", `#time=${time}&season=${season}&region=${region}`);
  render();
});
