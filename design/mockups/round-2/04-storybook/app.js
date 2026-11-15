// Direction 04, round 2: Bloom the hedgehog, drawn in code so every page can reuse her in a new pose.
// Each screen is one picture-book page: a scene, Bloom's speech bubble, page corners to turn.

const root = document.documentElement;
const $ = (id) => document.getElementById(id);
const clocks = { morning: "08:10", day: "13:25", evening: "19:40", night: "23:15" };
const O = `stroke="var(--outline)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;
const o2 = `stroke="var(--outline)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"`;

// ---------- Bloom ----------

function spikes() {
  const cx = 52, cy = 64, rx = 44, ry = 38, n = 15, a0 = Math.PI * 0.96, a1 = Math.PI * 2.1;
  const pts = [];
  for (let i = 0; i <= n * 2; i++) {
    const a = a0 + ((a1 - a0) * i) / (n * 2);
    const r = i % 2 ? 1.17 : 1;
    pts.push(`${(cx + rx * r * Math.cos(a)).toFixed(1)} ${(cy + ry * r * Math.sin(a)).toFixed(1)}`);
  }
  return `M${pts.join(" L")} L92 88 Q52 98 12 86 Z`;
}
const SPIKES = spikes();

const props = {
  plain: "",
  wave: `<path d="M98 82 C110 76 116 64 112 52" fill="none" stroke="var(--outline)" stroke-width="10" stroke-linecap="round"/>
    <path d="M98 82 C110 76 116 64 112 52" fill="none" stroke="var(--hog)" stroke-width="5" stroke-linecap="round"/>`,
  letter: `<g transform="rotate(-8 118 70)"><rect x="100" y="56" width="40" height="28" rx="3" fill="var(--paper)" ${o2}/>
    <path d="M100 58 l20 14 l20 -14" fill="none" ${o2}/></g>`,
  notebook: `<rect x="102" y="54" width="32" height="38" rx="4" fill="var(--moss-soft)" ${o2}/>
    <path d="M108 54 v-4 M116 54 v-4 M124 54 v-4 M108 66 h20 M108 74 h20 M108 82 h12" ${o2}/>
    <path d="M140 46 l-14 30" stroke="var(--outline)" stroke-width="5" stroke-linecap="round"/><path d="M140 46 l-14 30" stroke="var(--sun)" stroke-width="2" stroke-linecap="round"/>`,
  books: `<rect x="112" y="76" width="50" height="14" rx="3" fill="var(--berry)" ${o2}/>
    <rect x="118" y="62" width="42" height="14" rx="3" fill="var(--moss)" ${o2}/>
    <rect x="114" y="48" width="44" height="14" rx="3" fill="var(--sun)" ${o2}/>
    <path d="M122 48 v14 M126 62 v14 M120 76 v14" ${o2}/>
    <g transform="rotate(14 150 30)"><rect x="140" y="14" width="22" height="30" rx="3" fill="var(--paper)" ${o2}/><path d="M145 22 h12 M145 28 h12 M145 34 h8" ${o2}/></g>`,
  magnifier: `<path d="M112 70 l-10 14" stroke="var(--outline)" stroke-width="8" stroke-linecap="round"/>
    <circle cx="124" cy="54" r="16" fill="var(--sky-glass)" ${O}/><path d="M116 48 q4-6 10-6" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`,
  basket: `<path d="M96 66 h48 l-6 26 h-36z" fill="var(--wicker)" ${o2}/><path d="M100 76 h40 M102 84 h36 M110 66 l-2 26 M120 66 v26 M130 66 l2 26" ${o2} stroke-width="1.4"/>
    <path d="M100 66 C100 44 140 44 140 66" fill="none" ${O}/>
    <circle cx="110" cy="60" r="8" fill="var(--berry)" ${o2}/><path d="M124 64 l6 -20 l6 20z" fill="var(--carrot)" ${o2}/><path d="M128 44 l2 -6 l2 6" ${o2} fill="none"/>`,
};

const accessories = `
  <g class="s s-spring"><path d="M52 26 q-4 -10 2 -14" fill="none" ${o2}/>
    <g transform="translate(56 12)" fill="var(--berry)" ${o2}><circle cy="-6" r="5.5"/><circle cx="6" r="5.5"/><circle cy="6" r="5.5"/><circle cx="-6" r="5.5"/><circle r="3.6" fill="var(--sun)"/></g></g>
  <g class="s s-summer"><ellipse cx="62" cy="30" rx="32" ry="7" fill="var(--straw)" ${O}/>
    <path d="M44 30 C44 8 80 6 80 30Z" fill="var(--straw)" ${O}/><path d="M45 25 C56 28 70 28 79 25" fill="none" stroke="var(--berry)" stroke-width="5"/></g>
  <g class="s s-autumn"><circle cx="34" cy="30" r="12" fill="var(--apple)" ${O}/><path d="M34 18 q1-6 4-8" fill="none" ${o2}/>
    <path d="M37 14 c6-6 14-4 14 0 c-6 4-12 4-14 0z" fill="var(--moss)" ${o2}/>
    <path d="M60 22 c4-6 12-6 14 0 c-2 6-10 6-14 0z" fill="var(--leaf-orange)" ${o2}/></g>
  <g class="s s-winter"><path d="M64 58 C76 64 88 64 98 58 L100 68 C88 74 76 74 62 68Z" fill="var(--berry)" ${O}/>
    <path d="M74 70 l-6 18 l10 2 l4 -18z" fill="var(--berry)" ${O}/><path d="M72 62 l2 8 M82 63 l1 8 M90 62 l1 8" stroke="#fff" stroke-width="3"/>
    <path d="M62 44 C60 24 86 20 92 40Z" fill="var(--moss)" ${O}/><circle cx="76" cy="22" r="6" fill="#fff" ${o2}/></g>`;

function hog(pose = "plain") {
  return `<g class="hog">
    <path d="${SPIKES}" fill="var(--spine)" ${O}/>
    <path d="M22 56 l8 6 M30 44 l8 8 M44 36 l6 10 M60 34 l2 10" stroke="var(--spine-light)" stroke-width="3" stroke-linecap="round"/>
    <ellipse cx="36" cy="93" rx="10" ry="6" fill="var(--hog)" ${O}/><ellipse cx="68" cy="95" rx="10" ry="6" fill="var(--hog)" ${O}/>
    <path d="M64 46 C82 42 100 54 113 67 C116 71 112 76 105 77 C96 79 86 88 68 88 C60 76 58 58 64 46Z" fill="var(--belly)" ${O}/>
    <circle cx="70" cy="46" r="7" fill="var(--belly)" ${O}/><circle cx="70" cy="46" r="3" fill="var(--berry)" opacity=".6"/>
    <g class="t t-morning t-day t-evening"><circle cx="90" cy="60" r="4.4" fill="var(--outline)"/><circle cx="91.6" cy="58.4" r="1.5" fill="#fff"/></g>
    <path class="t t-night" d="M85 61 q5 4 10 0" fill="none" ${o2}/>
    <circle cx="112" cy="70" r="5" fill="var(--outline)"/>
    <ellipse cx="86" cy="73" rx="6" ry="3.6" fill="var(--berry)" opacity=".5"/>
    <path d="M101 79 q-4 3 -9 1" fill="none" ${o2}/>
    ${accessories}
    ${props[pose] ?? ""}
  </g>`;
}


// ---------- scenes ----------

const star = (x, y, s, d = 0) => `<path class="twinkle" style="animation-delay:${d}s" transform="translate(${x} ${y}) scale(${s})" d="M0 -8 L2 -2 L8 0 L2 2 L0 8 L-2 2 L-8 0 L-2 -2Z" fill="var(--sun)"/>`;
const cloud = (x, y) => `<g transform="translate(${x} ${y})"><path class="drift" d="M0 20 C-12 20 -12 4 0 4 C2 -8 22 -8 24 2 C34 -2 42 8 36 20Z" fill="#fff" ${O}/></g>`;

function tree() {
  return `<path d="M52 250 C54 210 50 180 56 150 M55 196 l-18 -16 M56 176 l16 -14" fill="none" stroke="var(--outline)" stroke-width="9" stroke-linecap="round"/>
    <path d="M52 250 C54 210 50 180 56 150 M55 196 l-18 -16 M56 176 l16 -14" fill="none" stroke="var(--bark)" stroke-width="4.5" stroke-linecap="round"/>
    <g class="s s-spring s-summer s-autumn"><path d="M20 150 C8 120 30 96 52 104 C60 82 96 86 96 112 C116 118 112 152 88 156 C76 170 36 168 20 150Z" fill="var(--crown)" ${O}/></g>
    <g class="s s-spring" fill="var(--paper)" ${o2}><circle cx="40" cy="124" r="5"/><circle cx="70" cy="112" r="5"/><circle cx="84" cy="140" r="5"/><circle cx="54" cy="148" r="5"/></g>
    <g class="s s-summer" fill="var(--apple)" ${o2}><circle cx="44" cy="130" r="5"/><circle cx="78" cy="122" r="5"/><circle cx="66" cy="148" r="5"/></g>
    <g class="s s-autumn" fill="var(--leaf-orange)" ${o2}>
      <path class="fall" d="M110 160 c4-6 12-6 14 0 c-2 6-10 6-14 0z"/><path class="fall" style="animation-delay:-4s" d="M30 176 c4-6 12-6 14 0 c-2 6-10 6-14 0z"/></g>
    <g class="s s-winter"><path d="M56 150 l-12 -18 M56 150 l14 -22 M44 132 l-8 -6 M70 128 l8 -8" fill="none" stroke="var(--outline)" stroke-width="7" stroke-linecap="round"/>
      <path d="M56 150 l-12 -18 M56 150 l14 -22 M44 132 l-8 -6 M70 128 l8 -8" fill="none" stroke="var(--bark)" stroke-width="3" stroke-linecap="round"/>
      <path d="M38 180 q-4-6 2-6 h8 M66 160 q4-6 8-2" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/></g>`;
}

const town = () => `
  <g class="r r-kortrijk" transform="translate(54 0)"><path d="M246 214 V168 h16 V214 M300 214 V168 h16 V214 M262 190 h38 v12 a10 10 0 0 0 -38 0z" fill="var(--far)" ${o2}/>
    <path d="M243 170 l11 -22 l11 22z M297 170 l11 -22 l11 22z" fill="var(--far)" ${o2}/></g>
  <g class="r r-valencia" transform="translate(30 0)"><path d="M250 214 V184 h50 V214z M258 184 a17 17 0 0 1 34 0z" fill="var(--far)" ${o2}/>
    <path d="M326 214 C324 196 328 176 326 158" fill="none" stroke="var(--outline)" stroke-width="6" stroke-linecap="round"/><path d="M326 214 C324 196 328 176 326 158" fill="none" stroke="var(--bark)" stroke-width="2.5"/>
    <path d="M326 158 c-10-8-22-6-28 2 M326 158 c8-10 22-10 28-2 M326 158 c-4-12-14-16-22-14 M326 158 c4-12 14-16 22-12" fill="none" stroke="var(--outline)" stroke-width="6" stroke-linecap="round"/>
    <path d="M326 158 c-10-8-22-6-28 2 M326 158 c8-10 22-10 28-2 M326 158 c-4-12-14-16-22-14 M326 158 c4-12 14-16 22-12" fill="none" stroke="var(--moss)" stroke-width="2.5" stroke-linecap="round"/></g>`;

// A market stall for the food page: striped awning, one crate of seasonal colours.
const stall = () => `<g>
  <path d="M40 262 V214 M132 262 V214" stroke="var(--outline)" stroke-width="5" stroke-linecap="round"/>
  <path d="M30 214 h112 l-8 -26 h-96z" fill="var(--paper)" ${O}/>
  <path d="M44 188 l-6 26 M66 188 l-4 26 M86 188 v26 M106 188 l4 26 M126 188 l6 26" stroke="var(--berry)" stroke-width="9"/>
  <path d="M30 214 h112 l-8 -26 h-96z" fill="none" ${O}/>
  <path d="M30 214 q9 10 18 0 q9 10 18 0 q9 10 18 0 q9 10 18 0 q9 10 18 0 q9 10 22 0" fill="var(--paper)" ${o2}/>
  <rect x="52" y="238" width="68" height="24" rx="3" fill="var(--wicker)" ${O}/>
  <circle cx="66" cy="236" r="8" fill="var(--crown)" ${o2}/><circle cx="84" cy="234" r="8" fill="var(--apple)" ${o2}/><circle cx="102" cy="236" r="8" fill="var(--sun)" ${o2}/></g>`;

// The ground of the round-1 scene, kept in its 390 frame and moved down by dy.
function ground({ dy, withTree = true, withStall = false }) {
  return `<g transform="translate(0 ${dy})">
    ${town()}
    <path d="M-10 230 C60 196 150 200 230 214 S350 206 400 212 V900 H-10Z" fill="var(--hill2)" ${O}/>
    <path class="s s-winter" d="M20 214 C70 200 140 202 200 210" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/>
    ${withTree ? `<g transform="translate(4 52) scale(.84)">${tree()}</g>` : ""}
    ${withStall ? stall() : ""}
    <path d="M-10 262 C80 236 200 246 270 254 S360 248 400 250 V900 H-10Z" fill="var(--hill1)" ${O}/>
    <g class="s s-spring">${[110, 132, 336].map((x) => `<path d="M${x} 268 v-16" ${o2}/><path d="M${x - 7} 252 l3 -12 l4 6 l4 -6 l3 12 q-7 6 -14 0z" fill="var(--berry)" ${o2}/>`).join("")}</g>
    <g class="s s-summer">${[118, 340].map((x) => `<path d="M${x} 272 v-28" ${o2}/><g transform="translate(${x} 240)" fill="var(--sun)" ${o2}>${[0, 60, 120, 180, 240, 300].map((a) => `<ellipse cy="-8" rx="4.5" ry="7" transform="rotate(${a})"/>`).join("")}<circle r="5" fill="var(--bark)"/></g>`).join("")}</g>
    <g class="s s-autumn">${[[120, 266], [140, 270], [340, 262]].map(([x, y]) => `<path d="M${x - 3} ${y} v-10 h6 v10z" fill="var(--paper)" ${o2}/><path d="M${x - 12} ${y - 9} q12 -16 24 0z" fill="var(--apple)" ${o2}/><circle cx="${x - 3}" cy="${y - 13}" r="1.8" fill="#fff"/>`).join("")}</g>
    <g class="s s-winter"><path d="M-10 262 C80 236 200 246 270 254 S360 248 400 250" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/>
      <g transform="translate(340 236)"><circle cy="10" r="14" fill="#fff" ${O}/><circle cy="-10" r="10" fill="#fff" ${O}/><path d="M0 -10 l8 2 l-8 2" fill="var(--carrot)" ${o2}/><path d="M-10 -1 h20" stroke="var(--berry)" stroke-width="5"/></g></g>
  </g>`;
}

// Sky for a page of height h. `low` moves the morning and evening sun towards the horizon,
// `high` moves the day sun and the night moon.
function sky(h, { low = [0, 0], high = [0, 0] } = {}) {
  return `<defs><linearGradient id="sky-${h}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--sky1)"/><stop offset="1" stop-color="var(--sky2)"/></linearGradient></defs>
    <rect width="372" height="${h}" fill="url(#sky-${h})"/>
    <g transform="translate(${low[0]} ${low[1]})">
      <g class="t t-morning"><circle cx="300" cy="150" r="24" fill="var(--sun)" ${O}/></g>
      <g class="t t-evening"><circle cx="306" cy="176" r="28" fill="var(--sun)" ${O}/></g></g>
    <g transform="translate(${high[0]} ${high[1]})">
      <g class="t t-day"><circle cx="318" cy="56" r="24" fill="var(--sun)" ${O}/>
        <path d="M318 20 v-8 M318 92 v8 M282 56 h-8 M354 56 h8 M293 31 l-6 -6 M343 31 l6 -6" stroke="var(--outline)" stroke-width="3" stroke-linecap="round"/></g>
      <g class="t t-night"><path d="M322 36 a24 24 0 1 0 18 40 a19 19 0 0 1 -18 -40z" fill="var(--sun)" ${O}/></g></g>
    <g class="t t-night">${star(230, 44, 0.9, 0)}${star(40, 130, 0.7, -1.5)}${star(350, 140, 0.7, -3)}</g>
    <g class="t t-morning t-day">${cloud(240, 120)}</g>
    <g class="s s-winter">${[[120, 40], [250, 30], [60, 110], [300, 120]].map(([x, y], i) => `<circle class="snow" style="animation-delay:${-i * 3}s" cx="${x}" cy="${y}" r="3.5" fill="#fff" ${o2}/>`).join("")}</g>`;
}

const at = (x, y, s, inner) => `<g transform="translate(${x} ${y}) scale(${s})">${inner}</g>`;

const scenes = {
  today: () => sky(520, { low: [0, 190] }) + ground({ dy: 216 }) + at(180, 386, 0.95, hog("wave")),
  ask: () => sky(390, { low: [-120, 136], high: [0, -400] }) + ground({ dy: 110, withTree: false }) + at(16, 278, 0.78, hog("books")),
  food: () => sky(540, { low: [-200, 40] }) + ground({ dy: 46, withTree: false, withStall: true }) + at(196, 216, 0.95, hog("basket")),
  goals: () => {
    const h = 520;
    const trail = "M40 520 C90 470 150 440 200 404 S280 330 318 316";
    const stones = [["Seed", 78, 484, "done"], ["Sprout", 236, 378, "now"], ["Bloom", 314, 318, "later"]]
      .map(([name, x, y, cls]) => `<g class="stone ${cls}" transform="translate(${x} ${y})"><ellipse rx="34" ry="15" ${O}/><text y="5" text-anchor="middle">${name}</text></g>`).join("");
    return sky(h, { low: [-224, 104] }) + ground({ dy: 216, withTree: false }) +
      `<path d="M110 560 C150 370 240 286 310 292 S400 330 410 344 V560Z" fill="var(--hill2)" ${O}/>
       <path class="s s-winter" d="M200 330 C240 300 280 292 320 294" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/>
       <path d="${trail}" fill="none" stroke="var(--path)" stroke-width="18" stroke-linecap="round"/>
       <path d="${trail}" fill="none" stroke="var(--outline)" stroke-width="2" stroke-dasharray="2 10" stroke-linecap="round"/>
       ${stones}
       <g transform="translate(314 290)"><path d="M0 0 v-26" ${o2}/>${[0, 72, 144, 216, 288].map((a) => `<ellipse cy="-34" rx="5" ry="8" transform="rotate(${a} 0 -26)" fill="var(--berry)" ${o2}/>`).join("")}<circle cy="-26" r="5" fill="var(--sun)" ${o2}/></g>
       ${at(120, 340, 0.7, hog("plain"))}`;
  },
};

// Page corners: the bottom of a page, curling up so it can be turned.
const cornerArt = (flip) => `<svg viewBox="0 0 46 46" aria-hidden="true"><g ${flip ? 'transform="translate(46 0) scale(-1 1)"' : ""}>
  <path d="M46 12 L46 46 L12 46 Z" fill="var(--outline)" opacity=".16"/>
  <path d="M46 12 C40 18 26 20 14 16 C18 28 16 38 12 46 Z" fill="var(--outline)" opacity=".22" transform="translate(-4 -4)"/>
  <path d="M46 12 C40 18 26 20 14 16 C18 28 16 38 12 46 Z" fill="var(--sun-soft)" ${O}/></g></svg>`;

// ---------- content ----------

const greetings = {
  morning: ["Good morning, Ada!", "Take the morning slowly."],
  day: ["Hi, Ada!", "Halfway there. You're doing fine."],
  evening: ["Good evening, Ada!", "Time to wind down a little."],
  night: ["Still up, Ada?", "Rest counts too."],
};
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
const bowlColours = [
  ["var(--sun)", ["var(--carrot)", "var(--moss)", "var(--paper)"]],
  ["var(--moss)", ["var(--sun-soft)", "var(--berry)", "var(--moss)"]],
  ["var(--sky-glass)", ["var(--wicker)", "var(--apple)", "var(--moss)"]],
];
const bowl = (fill, dots) => `<svg viewBox="0 0 120 80" aria-hidden="true">
  <path d="M10 34 h100 c0 26 -22 40 -50 40 s-50 -14 -50 -40z" fill="${fill}" ${O}/>
  <ellipse cx="60" cy="34" rx="50" ry="10" fill="var(--paper)" ${O}/>
  <ellipse cx="60" cy="34" rx="40" ry="6" fill="${dots[0]}"/>
  ${dots.slice(1).map((c, i) => `<circle cx="${50 + i * 20}" cy="${32 + (i % 2) * 3}" r="7" fill="${c}" ${o2}/>`).join("")}</svg>`;

function render() {
  const { time, region, season } = root.dataset;
  const place = BLOOM_DATA.regions[region];
  const s = place.seasons[season];
  const [hello, sub] = greetings[time];
  $("greeting").textContent = hello;
  $("greeting-sub").textContent = sub;
  for (const c of document.querySelectorAll(".clock")) c.textContent = clocks[time];
  $("idea-title").textContent = s.idea[0];
  $("idea-text").textContent = s.idea[1].replace(/, (each|both) .*$/, ".");
  $("food-intro").textContent = `${season[0].toUpperCase() + season.slice(1)} in ${place.name}, on a €€ budget.`;
  $("meals").innerHTML = s.meals.slice(0, 3).map(([name, note], i) => `
    <li>${bowl(...bowlColours[i])}<div><b>${name}</b><span>${shortNotes[name] ?? note}</span></div></li>`).join("");
  $("treat").textContent = `Room for a treat: ${s.treat[0].toLowerCase() + s.treat.slice(1)}`;
  const lists = Object.entries(s.list);
  $("list-count").textContent = lists.reduce((n, [, items]) => n + items.length, 0);
  $("shops").innerHTML = lists.map(([kind, items]) => `
    <div class="shop"><h4>${place.shops[kind]}</h4><ul>${items.map((it) => `<li>${it}</li>`).join("")}</ul></div>`).join("");
}

function paintArt() {
  for (const svg of document.querySelectorAll('[data-art="hog"]')) svg.innerHTML = hog(svg.dataset.pose);
  for (const svg of document.querySelectorAll('[data-art="scene"]')) svg.innerHTML = scenes[svg.dataset.page]();
  for (const a of document.querySelectorAll(".corner")) a.insertAdjacentHTML("afterbegin", cornerArt(a.classList.contains("prev")));
}

// ---------- interaction ----------

$("flip").addEventListener("click", (event) => {
  const page = event.target.closest(".leaflet");
  if (!page) return;
  for (const p of $("flip").querySelectorAll(".leaflet")) p.setAttribute("aria-expanded", String(p === page));
});

const sheet = (open) => {
  $("sheet").hidden = !open;
  $("list-open").setAttribute("aria-expanded", String(open));
};
$("list-open").addEventListener("click", () => sheet(true));
$("list-close").addEventListener("click", () => sheet(false));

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
  if (params.has("list")) sheet(true);
  const page = params.get("page");
  if (page) $("flip").querySelectorAll(".leaflet")[Number(page) - 1]?.click();
}

document.querySelector(".switches").addEventListener("change", (event) => {
  apply({ [event.target.name]: event.target.value });
  const { time, season, region } = root.dataset;
  history.replaceState(null, "", `#time=${time}&season=${season}&region=${region}`);
});

window.addEventListener("hashchange", fromHash);
paintArt();
fromHash();
