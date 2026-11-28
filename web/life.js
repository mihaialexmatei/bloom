// People outside the window. Each figure is jointed (hip, knee, shoulder) and crosses at the
// speed its stride gives, so feet do not slide. A one-second tick decides who sets out, from the
// hour and the weather. Every kind and direction has its own depth, so nothing passes through.
import { BLOOM } from './content.js';
import { isLive, liveHour } from './live.js';

const SVG = 'http://www.w3.org/2000/svg';
const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
export const pick = (list) => list[Math.floor(Math.random() * list.length)];
export const between = (low, high) => low + Math.random() * (high - low);
export const chance = (share) => Math.random() < share;
export function shade(colour) {
  const part = (at, dark) => Math.round(parseInt(colour.slice(at, at + 2), 16) * 0.78 + dark * 0.22).toString(16).padStart(2, '0');
  return `#${part(1, 0x2b)}${part(3, 0x24)}${part(5, 0x33)}`;
}
export const stroke = (d, colour, width) => `<path d="${d}" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;

const WALK_STRIDE = 22.4;
const RUN_STRIDE = 41;
const SKIN = ['#f3d6bd', '#f0cdb0', '#d8a983', '#b98360', '#8f5f47', '#6b4636'];
const HAIR = ['#2f2629', '#3a2f33', '#5a4038', '#8a5a44', '#b98d5e', '#d8c3a0', '#9a9aa0'];
const TROUSERS = ['#4d4558', '#5b5362', '#6a5a52', '#44506a', '#7a6f66', '#3f4a4a'];
const COATS = ['#7d8fa3', '#b7896b', '#9a8fb5', '#6f8a86', '#c58f6b', '#8d7aa0', '#a45f5f', '#d9b25f', '#5f6f8a', '#7a6a5c'];
const TOPS = ['#e8c9a0', '#9cc0b4', '#e2a59a', '#a9b8dc', '#f0d58a', '#c7b5d7', '#f4efe6', '#8fb0a0'];
const SPORT = ['#e07a5f', '#5fa8a0', '#f2c14e', '#7a8fd0', '#d06a8c'];
const FUR = ['#f1e6d2', '#b79a7d', '#7a5c46', '#d9b25f', '#3f3638', '#c9c2bb'];

function outfit(season) {
  const cold = season === 'winter' || season === 'autumn';
  const warm = season === 'summer';
  return {
    coat: pick(cold ? COATS : TOPS),
    legs: pick(TROUSERS),
    skin: pick(SKIN),
    hair: pick(HAIR),
    longCoat: cold && chance(0.45),
    scarf: season === 'winter' ? chance(0.7) : season === 'autumn' && chance(0.4),
    hat: season === 'winter' && chance(0.55),
    shorts: warm && chance(0.45),
    sleeves: !warm || chance(0.2),
    longHair: chance(0.4),
    accent: pick(['#d9b25f', '#c9836a', '#8d7aa0', '#6f8a86', '#f4efe6', '#a45f5f']),
  };
}

function leg(look, far, run) {
  const cloth = far ? shade(look.legs) : look.legs;
  const lower = look.shorts ? (far ? shade(look.skin) : look.skin) : cloth;
  const kind = run ? 'run' : 'gait';
  const phase = far ? 'calc(var(--gait) * -.5)' : '0s';
  return `<g transform="translate(0 -15)"><g class="${kind}-thigh" style="--phase:${phase}">
    ${stroke('M0 0V7.5', cloth, 3.5)}
    <g transform="translate(0 7.5)"><g class="${kind}-shin" style="--phase:${phase}">
      ${stroke('M0 0V6.8', lower, 3)}${stroke('M-.4 7.3h3.2', '#3d3540', 2.3)}
    </g></g></g></g>`;
}

function arm(look, far, { run = false, hold = '' } = {}) {
  const sleeve = far ? shade(look.coat) : look.coat;
  const lower = look.sleeves ? sleeve : (far ? shade(look.skin) : look.skin);
  const kind = run ? 'run' : 'gait';
  const phase = far ? 'calc(var(--gait) * -.5)' : '0s';
  const swing = hold ? `transform="rotate(${hold === 'leash' ? -28 : -8})"` : `class="${kind}-arm" style="--phase:${phase}"`;
  return `<g transform="translate(0 -27.5)"><g ${swing}>
    ${stroke('M0 0V6.4', sleeve, 2.9)}
    <g transform="translate(0 6.4) rotate(${run ? -78 : hold === 'umbrella' ? -150 : -16})">${stroke('M0 0V5.4', lower, 2.6)}<circle cy="6.2" r="1.4" fill="${look.skin}"/></g>
  </g></g>`;
}

function head(look, { hood = false } = {}) {
  const hair = look.longHair
    ? `<path d="M-3.4-34.8a3.9 3.9 0 0 1 7.8-.6q-1.6-1.4-4-1-1.4 1.6-2 5.6-1.6-1-1.800-4Z" fill="${look.hair}"/><path class="hair-sway" d="M-2.6-33q-2.200 3.400-1.200 7" stroke="${look.hair}" stroke-width="2.4" stroke-linecap="round"/>`
    : `<path d="M-3.300-34.600a3.900 3.900 0 0 1 7.700-.800q-3.700-2-7.700.800Z" fill="${look.hair}"/>`;
  const hat = look.hat ? `<path d="M-3.700-35.600a4.100 4.100 0 0 1 8.200 0Z" fill="${look.accent}"/><circle cx=".4" cy="-39.800" r="1.200" fill="${look.accent}"/>` : '';
  const cover = hood ? `<path class="if-rain" d="M-4.300-31.500a4.700 4.700 0 0 1 9-4.200q.6 2-.2 4.200Z" fill="${look.coat}"/>` : '';
  return `<circle cx=".5" cy="-34.300" r="3.800" fill="${look.skin}"/>${hair}${hat}${cover}`;
}

function torso(look) {
  const hem = look.longCoat ? -8.5 : -14.4;
  const scarf = look.scarf ? `<path d="M-3.600-31h7.800v2.800h-7.800Z" fill="${look.accent}"/><path d="M-3-29v5" stroke="${look.accent}" stroke-width="2.200" stroke-linecap="round"/>` : '';
  return `<path d="M-4.700-29.600q4.700-2.600 9.400 0l1.300 ${(hem + 29.6).toFixed(1)}q-6 2.400-12 0Z" fill="${look.coat}"/>${scarf}`;
}

function person(look, { run = false, hold = '', extra = '', hood = false } = {}) {
  const near = hold === 'umbrella'
    ? `<g class="if-rain">${arm(look, false, { hold: 'umbrella' })}<g class="umbrella"><path d="M4.500-24.500V-45" stroke="#5f5766" stroke-width="1"/><path d="M-9-43.500q13.500-12 27 0Z" fill="${look.accent}"/><path d="M-9-43.500q4.500-2.400 9 0 4.500-2.400 9 0 4.500-2.400 9 0" stroke="#3d3540" stroke-opacity=".18" stroke-width=".8"/></g></g><g class="if-dry">${arm(look, false, { run })}</g>`
    : arm(look, false, { run, hold });
  return `<g class="${run ? 'run' : 'gait'}-bob">
    ${arm(look, true, { run })}${leg(look, true, run)}
    <g transform="rotate(${run ? 9 : 2.5} 0 -15)">${torso(look)}</g>${leg(look, false, run)}
    <g transform="rotate(${run ? 9 : 2.5} 0 -15)">${head(look, { hood })}</g>
    ${near}${extra}
  </g>`;
}

function dog(size, fur, breed) {
  const short = breed === 'long';
  const reach = short ? 3 : 5;
  const half = short ? 9.5 : 7;
  const dark = shade(fur);
  const paw = (x, far, phase) => `<g transform="translate(${x} ${-reach - 0.4})"><g class="dog-leg" style="--phase:calc(var(--trot) * ${phase})">${stroke(`M0 0V${reach}`, far ? dark : fur, 1.9)}</g></g>`;
  return `<g transform="translate(${24 + half * size} 0) scale(${size})"><g class="dog-bob">
    ${paw(-half + 2.2, true, -0.5)}${paw(half - 2.6, true, 0)}
    <g transform="translate(${-half + 0.4} ${-reach - 4.4})"><path class="dog-wag" d="M0 0q-3-3-2.400-7" stroke="${fur}" stroke-width="1.700" stroke-linecap="round"/></g>
    <rect x="${-half}" y="${-reach - 6.6}" width="${half * 2}" height="6.600" rx="3.300" fill="${fur}"/>
    <path d="M${half - 2.4} ${-reach - 5}q3.400-4.600 5.800-4.400l.4 5.200Z" fill="${fur}"/>
    <circle cx="${half + 3.4}" cy="${-reach - 9.4}" r="3" fill="${fur}"/><ellipse cx="${half + 6.2}" cy="${-reach - 8.6}" rx="2.200" ry="1.500" fill="${fur}"/>
    <circle cx="${half + 8}" cy="${-reach - 9}" r=".7" fill="#2b2433"/><circle cx="${half + 4.2}" cy="${-reach - 10.2}" r=".5" fill="#2b2433"/>
    <path class="dog-ear" d="M${half + 2} ${-reach - 11.4}q-2.600.4-2.600 4.200 2.200-.4 3.400-2.600Z" fill="${dark}"/>
    <path d="M${half + 0.6} ${-reach - 7.2}l1.800 2.400" stroke="#c9836a" stroke-width="1.100" stroke-linecap="round"/>
    ${paw(-half + 3.6, false, 0)}${paw(half - 1.2, false, -0.5)}
  </g></g>`;
}

function leash(size, breed) {
  const half = breed === 'long' ? 9.5 : 7;
  const reach = breed === 'long' ? 3 : 5;
  const x = 24 + half * size + (half + 1.4) * size;
  const y = (-reach - 6.4) * size;
  return `<path d="M6.900-17.800Q${((6.9 + x) / 2).toFixed(1)} ${(Math.max(-17.8, y) + 5).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}" stroke="#7a6f78" stroke-width=".8" fill="none"/>`;
}

const HIP = [-4.5, -18.6];
const CRANK = [-1, -7.5];
const THIGH = 7.6;
const SHIN = 8;
const PEDAL = 3.3;

// The leg angles that keep a foot on the pedal, worked out once for twelve points of the turn.
function pedalFrames() {
  const thigh = [];
  const shin = [];
  for (let step = 0; step <= 12; step += 1) {
    const turn = (step / 12) * Math.PI * 2;
    const px = CRANK[0] + PEDAL * Math.cos(turn);
    const py = CRANK[1] + PEDAL * Math.sin(turn);
    const dx = px - HIP[0];
    const dy = py - HIP[1];
    const reach = Math.hypot(dx, dy);
    const bend = Math.acos((THIGH ** 2 + reach ** 2 - SHIN ** 2) / (2 * THIGH * reach));
    const upper = Math.atan2(-dx, dy) - bend;
    const kx = HIP[0] - Math.sin(upper) * THIGH;
    const ky = HIP[1] + Math.cos(upper) * THIGH;
    const lower = Math.atan2(-(px - kx), py - ky) - upper;
    const at = ((step / 12) * 100).toFixed(2);
    thigh.push(`${at}%{transform:rotate(${(upper * 180 / Math.PI).toFixed(1)}deg)}`);
    shin.push(`${at}%{transform:rotate(${(lower * 180 / Math.PI).toFixed(1)}deg)}`);
  }
  return `@keyframes pedal-thigh{${thigh.join('')}}@keyframes pedal-shin{${shin.join('')}}`;
}

function cyclist(look, { basket = false, pack = false } = {}) {
  const frame = pick(['#b5725c', '#6f8a86', '#5f6f8a', '#8d7aa0', '#3f4a4a', '#d9b25f']);
  const wheel = (x) => `<circle cx="${x}" cy="-7" r="7" stroke="#4f4856" stroke-width="1.500"/><g transform="translate(${x} -7)"><path class="bike-spin" d="M-6 0h12M0-6v12M-4.200-4.200l8.400 8.400M-4.200 4.200l8.400-8.400" stroke="#4f4856" stroke-width=".5"/></g>`;
  const pedalling = (far) => {
    const cloth = far ? shade(look.legs) : look.legs;
    const lower = look.shorts ? (far ? shade(look.skin) : look.skin) : cloth;
    const phase = far ? 'calc(var(--crank) * -.5)' : '0s';
    return `<g transform="translate(${HIP[0]} ${HIP[1]})"><g class="pedal-thigh" style="--phase:${phase}">${stroke(`M0 0V${THIGH}`, cloth, 3.3)}
      <g transform="translate(0 ${THIGH})"><g class="pedal-shin" style="--phase:${phase}">${stroke(`M0 0V${SHIN - 0.6}`, lower, 2.9)}${stroke(`M-.6 ${SHIN - 0.2}h3.400`, '#3d3540', 2.2)}</g></g></g></g>`;
  };
  const sleeve = look.sleeves ? look.coat : look.skin;
  return `<g>
    ${pedalling(true)}${wheel(-11)}${wheel(11)}
    <path d="M-11-7 ${CRANK[0]} ${CRANK[1]} -4.300-17.600M${CRANK[0]} ${CRANK[1]} 7-17.500-4.300-17.600-11-7M7-17.500 11-7M7-17.500l1.400-3.600h2.600M-6.400-18.400h4.600" stroke="${frame}" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round"/>
    <g transform="translate(${CRANK[0]} ${CRANK[1]})"><path class="bike-crank" d="M-${PEDAL} 0H${PEDAL}" stroke="#4f4856" stroke-width="1.300" stroke-linecap="round"/></g>
    ${basket ? `<path d="M9.500-22.500h6l-1 5h-4Z" fill="#c9a888"/>` : ''}
    ${pack ? `<path d="M-7-30q-4 1-3.400 8l3.800 1Z" fill="${look.accent}"/>` : ''}
    <path d="M-6.200-19.400q-.4-7 7-12.400l4.600 2.400-5.400 10.600Z" fill="${look.coat}"/>
    ${stroke('M3.200-29.600l4.200 5.200 3-0', sleeve, 2.6)}
    <g transform="translate(6.200 -1.600)">${head(look)}</g>
    ${pedalling(false)}
  </g>`;
}

const LANES = {
  near: {
    bikeEast: { y: 444, scale: 1.2, dir: 1 },
    bikeWest: { y: 455, scale: 1.28, dir: -1 },
    jogEast: { y: 468, scale: 1.42, dir: 1 },
    walkEast: { y: 483, scale: 1.52, dir: 1 },
    walkWest: { y: 499, scale: 1.64, dir: -1 },
    jogWest: { y: 512, scale: 1.74, dir: -1 },
  },
  far: {
    walkEast: { y: 286, scale: 0.5, dir: 1 },
    bikeWest: { y: 287.5, scale: 0.52, dir: -1 },
    walkWest: { y: 289, scale: 0.54, dir: -1 },
  },
  water: {
    duckEast: { y: 348, scale: 1, dir: 1 },
    swan: { y: 361, scale: 1.2, dir: 1 },
    duckWest: { y: 375, scale: 1.14, dir: -1 },
  },
  sky: {
    flock: { y: 20, scale: 1, dir: 1 },
    swoopWest: { y: 90, scale: 1, dir: -1 },
    swoopEast: { y: 130, scale: 1.1, dir: 1 },
    batWest: { y: 170, scale: 1, dir: -1 },
    batEast: { y: 205, scale: 1.1, dir: 1 },
  },
};

// Passers-by per minute for each hour of the day: [walkers, bikes, joggers, dog walkers].
function rates(hour) {
  if (hour < 5.5) return [0.25, 0.15, 0, 0.1];
  if (hour < 7.5) return [1, 1.2, 1.6, 1.4];
  if (hour < 9) return [2.2, 6, 0.8, 0.8];
  if (hour < 12) return [1.8, 1.4, 0.3, 0.5];
  if (hour < 14) return [2.6, 1.6, 0.3, 0.4];
  if (hour < 16.5) return [1.8, 1.4, 0.3, 0.5];
  if (hour < 18.5) return [2.4, 6, 0.8, 0.8];
  if (hour < 21) return [1.8, 1.4, 1.6, 1.6];
  return [0.7, 0.5, 0.15, 0.6];
}

export function hourNow() {
  if (isLive()) return liveHour(root.dataset.region);
  const [hours, minutes] = (BLOOM.clock[root.dataset.time] || '12:00').split(':').map(Number);
  return hours + minutes / 60;
}

// With a live reading the sky follows it; without one, each season has its usual weather.
export function setWeather(outside) {
  const { season, region } = root.dataset;
  const usual = region === 'kortrijk' && season === 'autumn' ? 'rain' : region === 'kortrijk' && season === 'winter' ? 'snow' : 'clear';
  const kind = outside ? outside.kind : usual;
  root.dataset.weather = kind === 'cloudy' ? 'clear' : kind;
  root.dataset.sky = kind === 'cloudy' ? 'cloudy' : 'open';
  root.dataset.gale = outside ? Math.min(1, outside.wind_kmh / 45).toFixed(2) : '';
}

let lanes = {};
let leaving = {};
const settlers = [];
const tickers = [];
export const onSettle = (callback) => settlers.push(callback);
export const onTick = (callback) => tickers.push(callback);

function findLanes() {
  const region = root.dataset.region || 'kortrijk';
  document.querySelectorAll('.life-near, .life-far, .life-water, .life-sky').forEach((node) => node.replaceChildren());
  lanes = {};
  leaving = {};
  for (const side of Object.keys(LANES)) {
    const node = document.querySelector(`.region-${region} .life-${side}`);
    if (!node) continue;
    const names = Object.keys(LANES[side]).sort((a, b) => LANES[side][a].y - LANES[side][b].y);
    for (const name of names) {
      const group = document.createElementNS(SVG, 'g');
      group.dataset.y = LANES[side][name].y;
      node.append(group);
      lanes[`${side}.${name}`] = { ...LANES[side][name], node: group, shift: side === 'far' && region === 'valencia' ? 30 : 0 };
    }
  }
}

// A resident stays put. It is slotted in by depth, so passers-by nearer the window cover it.
export function place(side, y, drawing) {
  const node = document.querySelector(`.region-${root.dataset.region || 'kortrijk'} .life-${side}`);
  if (!node) return null;
  const group = document.createElementNS(SVG, 'g');
  group.dataset.y = y;
  group.innerHTML = drawing;
  const after = [...node.children].find((child) => Number(child.dataset.y) > y);
  node.insertBefore(group, after || null);
  return group;
}

export function send(key, drawing, speed, { lead = 0, behind = 0, tempo = {}, at = null, size = 1, stride = 1 } = {}) {
  const place = lanes[key];
  if (!place) return false;
  const lane = { ...place, scale: place.scale * size };
  const reach = (lead + 14) * lane.scale;
  const tail = (behind + 14) * lane.scale;
  const from = lane.dir > 0 ? 34 - reach : 446 + reach;
  const to = lane.dir > 0 ? 446 + tail : 34 - tail;
  let seconds = Math.abs(to - from) / (speed * lane.scale);
  const now = performance.now() / 1000;
  const start = at === null ? 0 : at * seconds;
  const clear = (leaving[key] || 0) - now + 2.5;
  let slow = 1;
  if (seconds - start < clear) {
    slow = clear / (seconds - start);
    if (slow > 1.3) return false;
    seconds *= slow;
  }
  leaving[key] = now + seconds - start * slow;
  const group = document.createElementNS(SVG, 'g');
  const vars = `--stride:${stride.toFixed(2)};${Object.entries(tempo).map(([name, value]) => `--${name}:${(value * slow).toFixed(3)}s`).join(';')}`;
  group.innerHTML = `<g transform="translate(0 ${lane.y + lane.shift}) scale(${lane.dir * lane.scale} ${lane.scale})" style="${vars}">${drawing}</g>`;
  if (reduced.matches) {
    group.setAttribute('transform', `translate(${from + (to - from) * (at ?? 0.5)} 0)`);
  } else {
    group.setAttribute('class', 'ambient-cross');
    group.style.cssText = `--from:${from.toFixed(1)}px;--to:${to.toFixed(1)}px;animation-duration:${seconds.toFixed(2)}s;animation-delay:${(-start * slow).toFixed(2)}s`;
    group.addEventListener('animationend', (event) => { if (event.target === group) group.remove(); });
  }
  place.node.append(group);
  return true;
}

function walker(side, at) {
  const { season } = root.dataset;
  const look = outfit(season);
  const gait = between(0.92, 1.36);
  const stride = between(0.84, 1.08);
  const size = between(0.9, 1.08);
  const extras = [];
  if (chance(0.3)) extras.push(`<path d="M-6.800-29q-3.600 1-3 7.400l3.400.8Z" fill="${look.accent}"/>`);
  const hold = chance(0.75) ? 'umbrella' : '';
  const key = `${side}.${chance(0.5) ? 'walkEast' : 'walkWest'}`;
  return send(key, person(look, { hold, extra: extras.join('') }), (WALK_STRIDE * stride) / gait, { tempo: { gait }, at, size, stride });
}

function dogWalker(at) {
  const look = outfit(root.dataset.season);
  const gait = between(1, 1.4);
  const breed = pick(['small', 'medium', 'large', 'long']);
  const size = { small: 0.72, medium: 0.95, large: 1.25, long: 0.8 }[breed];
  const fur = pick(FUR);
  const trot = gait * 0.49 * size * (breed === 'long' ? 0.62 : 1);
  const drawing = `${person(look, { hold: 'leash', hood: true })}${leash(size, breed)}${dog(size, fur, breed)}`;
  return send(`near.${chance(0.5) ? 'walkEast' : 'walkWest'}`, drawing, WALK_STRIDE / gait, { lead: 48, tempo: { gait, trot }, at });
}

function jogger(at) {
  const look = { ...outfit('summer'), coat: pick(SPORT), shorts: chance(0.7), sleeves: chance(0.4), scarf: false, hat: false, longCoat: false };
  const gait = between(0.6, 0.84);
  const stride = between(0.78, 1.1);
  return send(`near.${chance(0.5) ? 'jogEast' : 'jogWest'}`, person(look, { run: true }), (RUN_STRIDE * stride) / gait, { tempo: { gait }, at, size: between(0.92, 1.06), stride });
}

function rider(side, at) {
  const look = { ...outfit(root.dataset.season), longCoat: false };
  const speed = between(40, 84);
  const crank = Math.min(1.4, Math.max(0.74, 60 / speed)) * between(0.92, 1.08);
  const key = side === 'far' ? 'far.bikeWest' : `near.${chance(0.5) ? 'bikeEast' : 'bikeWest'}`;
  return send(key, cyclist(look, { basket: chance(0.4), pack: chance(0.4) }), speed, { lead: 4, tempo: { crank, wheel: 44 / speed }, at });
}

function tick() {
  if (root.dataset.ambient === 'paused' || root.dataset.page !== 'today' || document.hidden) return;
  const weather = root.dataset.weather;
  const wet = weather === 'rain' || weather === 'snow';
  const [walk, bike, jog, dogs] = rates(hourNow());
  tickers.forEach((callback) => callback());
  const out = document.querySelectorAll('.life-near .ambient-cross, .life-far .ambient-cross').length;
  if (out >= (bike > 3 ? 8 : 5)) return;
  if (chance((walk * (wet ? 0.6 : 1)) / 60)) walker(chance(0.45) ? 'far' : 'near');
  if (chance((bike * (wet ? 0.7 : 1)) / 60)) rider(chance(0.3) ? 'far' : 'near');
  if (chance((jog * (wet ? 0.4 : 1)) / 60)) jogger();
  if (chance((dogs * (wet ? 0.8 : 1)) / 60)) dogWalker();
}

function settle() {
  if (!root.dataset.weather) setWeather(null);
  findLanes();
  walker('near', between(0.25, 0.45));
  walker('far', between(0.3, 0.7));
  if (hourNow() > 6 && hourNow() < 22) {
    dogWalker(between(0.5, 0.7));
    rider('near', between(0.05, 0.2));
  }
  settlers.forEach((callback) => callback());
}

export function initLife() {
  const style = document.createElement('style');
  style.textContent = pedalFrames();
  document.head.append(style);
  import('./animals.js').then(() => settle());
  let before = `${root.dataset.region}|${root.dataset.season}|${root.dataset.time}|${root.dataset.weather}`;
  new MutationObserver(() => {
    const now = `${root.dataset.region}|${root.dataset.season}|${root.dataset.time}|${root.dataset.weather}`;
    if (now === before) return;
    before = now;
    settle();
  }).observe(root, { attributes: true, attributeFilter: ['data-region', 'data-season', 'data-time', 'data-weather'] });
  setInterval(tick, 1000);
}
