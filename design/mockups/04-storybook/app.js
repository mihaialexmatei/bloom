// Direction 04: Bloom the hedgehog, drawn in code so every page can reuse her in a new pose.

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

// ---------- the Today scene ----------

function tree() {
  return `<path d="M52 250 C54 210 50 180 56 150 M55 196 l-18 -16 M56 176 l16 -14" fill="none" stroke="var(--outline)" stroke-width="9" stroke-linecap="round"/>
    <path d="M52 250 C54 210 50 180 56 150 M55 196 l-18 -16 M56 176 l16 -14" fill="none" stroke="var(--bark)" stroke-width="4.5" stroke-linecap="round"/>
    <g class="s s-spring s-summer s-autumn"><path d="M20 150 C8 120 30 96 52 104 C60 82 96 86 96 112 C116 118 112 152 88 156 C76 170 36 168 20 150Z" fill="var(--crown)" ${O}/></g>
    <g class="s s-spring" fill="var(--paper)" ${o2}><circle cx="40" cy="124" r="5"/><circle cx="70" cy="112" r="5"/><circle cx="84" cy="140" r="5"/><circle cx="54" cy="148" r="5"/></g>
    <g class="s s-summer" fill="var(--apple)" ${o2}><circle cx="44" cy="130" r="5"/><circle cx="78" cy="122" r="5"/><circle cx="66" cy="148" r="5"/></g>
    <g class="s s-autumn" fill="var(--leaf-orange)" ${o2}>
      <path class="fall" d="M110 160 c4-6 12-6 14 0 c-2 6-10 6-14 0z"/><path class="fall" style="animation-delay:-4s" d="M30 176 c4-6 12-6 14 0 c-2 6-10 6-14 0z"/>
      <path class="fall" style="animation-delay:-8s" d="M80 170 c4-6 12-6 14 0 c-2 6-10 6-14 0z"/></g>
    <g class="s s-winter"><path d="M56 150 l-12 -18 M56 150 l14 -22 M44 132 l-8 -6 M70 128 l8 -8" fill="none" stroke="var(--outline)" stroke-width="7" stroke-linecap="round"/>
      <path d="M56 150 l-12 -18 M56 150 l14 -22 M44 132 l-8 -6 M70 128 l8 -8" fill="none" stroke="var(--bark)" stroke-width="3" stroke-linecap="round"/>
      <path d="M38 180 q-4-6 2-6 h8 M66 160 q4-6 8-2" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/></g>`;
}

function scene() {
  const star = (x, y, s, d = 0) => `<path class="twinkle" style="animation-delay:${d}s" transform="translate(${x} ${y}) scale(${s})" d="M0 -8 L2 -2 L8 0 L2 2 L0 8 L-2 2 L-8 0 L-2 -2Z" fill="var(--sun)"/>`;
  const cloud = (x, y) => `<g transform="translate(${x} ${y})"><path class="drift" d="M0 20 C-12 20 -12 4 0 4 C2 -8 22 -8 24 2 C34 -2 42 8 36 20Z" fill="#fff" ${O}/></g>`;
  return `<defs><linearGradient id="sky4" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--sky1)"/><stop offset="1" stop-color="var(--sky2)"/></linearGradient></defs>
    <rect width="390" height="300" fill="url(#sky4)"/>
    <g class="t t-morning"><circle cx="300" cy="150" r="26" fill="var(--sun)" ${O}/>${cloud(80, 128)}</g>
    <g class="t t-day"><circle cx="318" cy="56" r="26" fill="var(--sun)" ${O}/>
      <path d="M318 18 v-8 M318 94 v8 M280 56 h-8 M356 56 h8 M291 29 l-6 -6 M345 29 l6 -6" stroke="var(--outline)" stroke-width="3" stroke-linecap="round"/>${cloud(200, 104)}</g>
    <g class="t t-evening"><circle cx="306" cy="176" r="30" fill="var(--sun)" ${O}/></g>
    <g class="t t-night"><path d="M322 36 a24 24 0 1 0 18 40 a19 19 0 0 1 -18 -40z" fill="var(--sun)" ${O}/>
      ${star(220, 40, 1, 0)}${star(270, 106, 0.7, -1.5)}${star(360, 130, 0.8, -3)}${star(190, 112, 0.6, -2)}</g>
    <g class="r r-kortrijk" transform="translate(54 0)"><path d="M246 214 V168 h16 V214 M300 214 V168 h16 V214 M262 190 h38 v12 a10 10 0 0 0 -38 0z" fill="var(--far)" ${o2}/>
      <path d="M243 170 l11 -22 l11 22z M297 170 l11 -22 l11 22z" fill="var(--far)" ${o2}/></g>
    <g class="r r-valencia" transform="translate(40 0)"><path d="M250 214 V184 h50 V214z M258 184 a17 17 0 0 1 34 0z" fill="var(--far)" ${o2}/>
      <path d="M332 214 C330 196 334 176 332 158" fill="none" stroke="var(--outline)" stroke-width="6" stroke-linecap="round"/><path d="M332 214 C330 196 334 176 332 158" fill="none" stroke="var(--bark)" stroke-width="2.5"/>
      <path d="M332 158 c-10-8-22-6-28 2 M332 158 c8-10 22-10 28-2 M332 158 c-4-12-14-16-22-14 M332 158 c4-12 14-16 22-12" fill="none" stroke="var(--outline)" stroke-width="6" stroke-linecap="round"/>
      <path d="M332 158 c-10-8-22-6-28 2 M332 158 c8-10 22-10 28-2 M332 158 c-4-12-14-16-22-14 M332 158 c4-12 14-16 22-12" fill="none" stroke="var(--moss)" stroke-width="2.5" stroke-linecap="round"/></g>
    <path d="M-10 230 C60 196 150 200 230 214 S350 206 400 212 V310 H-10Z" fill="var(--hill2)" ${O}/>
    <path class="s s-winter" d="M20 214 C70 200 140 202 200 210" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/>
    <g transform="translate(4 52) scale(.84)">${tree()}</g>
    <path d="M-10 262 C80 236 200 246 270 254 S360 248 400 250 V310 H-10Z" fill="var(--hill1)" ${O}/>
    <g class="s s-spring">${[110, 132, 352].map((x) => `<path d="M${x} 268 v-16" ${o2}/><path d="M${x - 7} 252 l3 -12 l4 6 l4 -6 l3 12 q-7 6 -14 0z" fill="var(--berry)" ${o2}/>`).join("")}
      <g transform="translate(160 160)"><g class="flutter" fill="var(--sun)" ${o2}><path d="M0 0 c-12 -14 -18 2 -2 5z"/><path d="M0 0 c12 -14 18 2 2 5z"/></g></g></g>
    <g class="s s-summer">${[118, 350].map((x) => `<path d="M${x} 272 v-28" ${o2}/><g transform="translate(${x} 240)" fill="var(--sun)" ${o2}>${[0, 60, 120, 180, 240, 300].map((a) => `<ellipse cy="-8" rx="4.5" ry="7" transform="rotate(${a})"/>`).join("")}<circle r="5" fill="var(--bark)"/></g>`).join("")}</g>
    <g class="s s-autumn">${[[120, 266], [140, 270], [350, 262]].map(([x, y]) => `<path d="M${x - 3} ${y} v-10 h6 v10z" fill="var(--paper)" ${o2}/><path d="M${x - 12} ${y - 9} q12 -16 24 0z" fill="var(--apple)" ${o2}/><circle cx="${x - 3}" cy="${y - 13}" r="1.8" fill="#fff"/>`).join("")}</g>
    <g class="s s-winter"><path d="M-10 262 C80 236 200 246 270 254 S360 248 400 250" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/>
      <g transform="translate(350 236)"><circle cy="10" r="14" fill="#fff" ${O}/><circle cy="-10" r="10" fill="#fff" ${O}/><path d="M0 -10 l8 2 l-8 2" fill="var(--carrot)" ${o2}/><path d="M-10 -1 h20" stroke="var(--berry)" stroke-width="5"/></g>
      ${[[120, 40], [190, 70], [250, 30], [90, 100], [300, 120]].map(([x, y], i) => `<circle class="snow" style="animation-delay:${-i * 3}s" cx="${x}" cy="${y}" r="3.5" fill="#fff" ${o2}/>`).join("")}</g>
    <g transform="translate(186 176) scale(.92)">${hog("wave")}</g>`;
}

const pot = () => `<path d="M8 30 h64 c0 22 -14 34 -32 34 s-32 -12 -32 -34z" fill="var(--berry)" ${O}/>
  <path d="M4 30 h72" ${O}/><path d="M28 22 c-4 -6 4 -10 0 -16 M40 22 c-4 -6 4 -10 0 -18 M52 22 c-4 -6 4 -10 0 -16" fill="none" ${o2} class="steam"/>`;

const bowl = (fill, dots) => `<svg viewBox="0 0 120 80" aria-hidden="true">
  <path d="M10 34 h100 c0 26 -22 40 -50 40 s-50 -14 -50 -40z" fill="${fill}" ${O}/>
  <ellipse cx="60" cy="34" rx="50" ry="10" fill="var(--paper)" ${O}/>
  <ellipse cx="60" cy="34" rx="40" ry="6" fill="${dots[0]}"/>
  ${dots.slice(1).map((c, i) => `<circle cx="${42 + i * 16}" cy="${32 + (i % 2) * 3}" r="5" fill="${c}" ${o2}/>`).join("")}
</svg>`;

// ---------- content ----------

const walkSpots = { kortrijk: "The loop along the Leie fits nicely.", valencia: "A loop through the Turia gardens fits nicely." };

function renderToday() {
  const { time, region, season } = root.dataset;
  const [hello, sub] = BLOOM_DATA.greetings[time];
  $("greeting").textContent = hello.replace(/, Ada$/, ", Ada!");
  $("greeting-sub").textContent = sub;
  $("say").textContent = { morning: "I made you something.", day: "I made you something.", evening: "Something cozy for later.", night: "One idea, then sleep?" }[time];
  for (const c of document.querySelectorAll(".clock")) c.textContent = clocks[time];
  const s = BLOOM_DATA.regions[region].seasons[season];
  $("idea-title").textContent = s.idea[0];
  $("idea-text").textContent = s.idea[1];
  $("ft-breakfast").textContent = s.today[0];
  $("ft-later").textContent = s.today[1];
  $("ft-treat").textContent = s.treat;
  $("today-goals").innerHTML = BLOOM_DATA.goals.map((g) => `
    <li><span class="sprout ${g.stage.toLowerCase()}" aria-hidden="true"></span><div><b>${g.next}</b><span>${g.name}, ${g.done} of ${g.of} this week</span></div></li>`).join("");
}

const shopArt = {
  market: `<path d="M4 16 h32 l-4 -10 H8z" fill="var(--berry)" ${o2}/><path d="M12 6 l-2 10 M20 6 v10 M28 6 l2 10" ${o2}/><path d="M7 16 v16 h26 V16" fill="var(--paper)" ${o2}/>`,
  supermarket: `<path d="M4 32 V14 l16 -9 l16 9 v18z" fill="var(--sky-glass)" ${o2}/><path d="M14 32 v-10 h12 v10" fill="var(--paper)" ${o2}/>`,
  discount: `<path d="M6 20 l14 -14 h14 v14 l-14 14z" fill="var(--sun)" ${o2}/><circle cx="28" cy="12" r="2.5" fill="var(--paper)" ${o2}/>`,
};
const bowlColours = [
  ["var(--sun)", ["var(--carrot)", "var(--moss)", "var(--paper)"]],
  ["var(--moss)", ["var(--sun-soft)", "var(--berry)", "var(--moss)"]],
  ["var(--sky-glass)", ["var(--wicker)", "var(--apple)", "var(--moss)"]],
  ["var(--berry)", ["var(--paper)", "var(--apple)", "var(--sun)"]],
];

function renderFood() {
  const { region, season } = root.dataset;
  const place = BLOOM_DATA.regions[region];
  const s = place.seasons[season];
  $("food-intro").textContent = `${season[0].toUpperCase() + season.slice(1)} in ${place.name}, for a €€ budget and the shops you go to. Pick two or three.`;
  $("meals").innerHTML = s.meals.map(([name, note], i) => `
    <li class="${i < 2 ? "picked" : ""}">${bowl(...bowlColours[i])}
      <h3>${name}</h3><p>${note}</p>
      <button type="button" aria-pressed="${i < 2}">${i < 2 ? "Picked" : "Pick"}</button></li>`).join("");
  $("treat").textContent = `Room for a treat: ${s.treat}`;
  $("shops").innerHTML = Object.entries(s.list).map(([kind, items]) => `
    <div class="shop"><svg viewBox="0 0 40 36" aria-hidden="true">${shopArt[kind]}</svg>
      <h4>${place.shops[kind]}</h4><ul>${items.map((it) => `<li>${it}</li>`).join("")}</ul></div>`).join("");
}

const ladders = [
  { steps: [["Seed", "15 min, 3 days a week"], ["Sprout", "20 min, 4 days a week"], ["Bloom", "30 min, every day"]], now: 1, mark: "foot",
    source: "Built on WHO 2020: 150 to 300 minutes of moderate activity a week." },
  { steps: [["Seed", "2 sessions a week"], ["Sprout", "2 sessions and 1 short one"], ["Bloom", "3 full sessions"]], now: 0, mark: "apple",
    source: "Built on WHO 2020: muscle training on 2 or more days a week." },
];

function stones(ladder) {
  const xs = [40, 160, 280];
  const ys = [70, 44, 66];
  const path = `<path d="M10 82 C60 40 110 30 160 50 S250 90 330 60" fill="none" stroke="var(--path)" stroke-width="16" stroke-linecap="round"/>
    <path d="M10 82 C60 40 110 30 160 50 S250 90 330 60" fill="none" stroke="var(--outline)" stroke-width="2" stroke-dasharray="2 10" stroke-linecap="round"/>`;
  const st = ladder.steps.map(([name], i) => {
    const cls = i < ladder.now ? "done" : i === ladder.now ? "now" : "later";
    return `<g class="stone ${cls}" transform="translate(${xs[i]} ${ys[i]})"><ellipse rx="30" ry="15" ${O}/>
      <text y="5" text-anchor="middle">${name}</text></g>`;
  }).join("");
  const me = `<g transform="translate(${xs[ladder.now] - 32} ${ys[ladder.now] - 64}) scale(.5)">${hog("plain")}</g>`;
  return `<svg class="trail" viewBox="0 -34 340 134" aria-hidden="true">${path}${st}${me}</svg>`;
}

function marks(kind, done, of) {
  const one = (on) => kind === "foot"
    ? `<svg viewBox="0 0 24 28"><ellipse cx="12" cy="17" rx="7" ry="9" ${on ? 'fill="var(--moss)"' : 'fill="none"'} ${o2}/><circle cx="5" cy="5" r="2.6" ${on ? 'fill="var(--moss)"' : 'fill="none"'} ${o2}/><circle cx="12" cy="3" r="2.6" ${on ? 'fill="var(--moss)"' : 'fill="none"'} ${o2}/><circle cx="19" cy="5" r="2.6" ${on ? 'fill="var(--moss)"' : 'fill="none"'} ${o2}/></svg>`
    : `<svg viewBox="0 0 24 28"><circle cx="12" cy="16" r="9" ${on ? 'fill="var(--apple)"' : 'fill="none"'} ${o2}/><path d="M12 7 q1 -4 4 -5" fill="none" ${o2}/></svg>`;
  return Array.from({ length: of }, (_, i) => one(i < done)).join("");
}

function renderGoals() {
  const { region } = root.dataset;
  $("goal-cards").innerHTML = BLOOM_DATA.goals.map((g, i) => {
    const ladder = ladders[i];
    const next = i === 0 ? `${g.next}. ${walkSpots[region]}` : `${g.next}. Thursday works too.`;
    return `<section class="goal">
      <h3>${g.name}</h3>
      ${stones(ladder)}
      <ol class="ladder">${ladder.steps.map(([name, what], j) => `<li class="${j < ladder.now ? "done" : j === ladder.now ? "now" : ""}"><b>${name}</b> ${what}</li>`).join("")}</ol>
      <div class="week"><span class="marks" role="img" aria-label="${g.done} of ${g.of} ${g.unit} this week">${marks(ladder.mark, g.done, g.of)}</span><span>${g.done} of ${g.of} ${g.unit} this week</span></div>
      <p class="next"><b>Next small step</b> ${next}</p>
      <p class="source">${ladder.source}</p>
    </section>`;
  }).join("");
}

function paintArt() {
  for (const svg of document.querySelectorAll('[data-art="hog"]')) svg.innerHTML = hog(svg.dataset.pose);
  for (const svg of document.querySelectorAll('[data-art="scene"]')) svg.innerHTML = scene();
  for (const svg of document.querySelectorAll('[data-art="pot"]')) svg.innerHTML = pot();
}

function render() {
  renderToday();
  renderFood();
  renderGoals();
}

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
}

document.querySelector(".switches").addEventListener("change", (event) => {
  apply({ [event.target.name]: event.target.value });
  const { time, season, region } = root.dataset;
  history.replaceState(null, "", `#time=${time}&season=${season}&region=${region}`);
});

document.querySelector(".phones").addEventListener("click", (event) => {
  const pick = event.target.closest(".meals button");
  if (!pick) return;
  const on = pick.getAttribute("aria-pressed") !== "true";
  pick.setAttribute("aria-pressed", String(on));
  pick.textContent = on ? "Picked" : "Pick";
  pick.closest("li").classList.toggle("picked", on);
});

window.addEventListener("hashchange", fromHash);
paintArt();
fromHash();
