// People outside the window. Each figure is jointed (hip, knee, shoulder) and crosses at the
// speed its stride gives, so feet do not slide. A one-second tick decides who sets out, from the
// hour and the weather. Every kind and direction has its own depth, so nothing passes through.
import { BLOOM } from './content.js';
import { isLive, liveHour } from './live.js';
import { GAITS, gaitStyles, head, person as rigPerson } from './walkers.js';
import { BREEDS, collarOf, dog, dogStyles, trotSeconds } from './dogs.js';

const SVG = 'http://www.w3.org/2000/svg';
const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const coarse = matchMedia('(pointer: coarse)');
export const pick = (list) => list[Math.floor(Math.random() * list.length)];
export const between = (low, high) => low + Math.random() * (high - low);
export const chance = (share) => Math.random() < share;
export function shade(colour) {
  const part = (at, dark) => Math.round(parseInt(colour.slice(at, at + 2), 16) * 0.78 + dark * 0.22).toString(16).padStart(2, '0');
  return `#${part(1, 0x2b)}${part(3, 0x24)}${part(5, 0x33)}`;
}
export const stroke = (d, colour, width) => `<path d="${d}" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;

const SKIN = ['#f3d6bd', '#f0cdb0', '#d8a983', '#b98360', '#8f5f47', '#6b4636'];
const HAIR = ['#2f2629', '#3a2f33', '#5a4038', '#8a5a44', '#b98d5e', '#d8c3a0', '#9a9aa0'];
const TROUSERS = ['#4d4558', '#5b5362', '#6a5a52', '#44506a', '#7a6f66', '#3f4a4a'];
const COATS = ['#7d8fa3', '#b7896b', '#9a8fb5', '#6f8a86', '#c58f6b', '#8d7aa0', '#a45f5f', '#d9b25f', '#5f6f8a', '#7a6a5c'];
const TOPS = ['#e8c9a0', '#9cc0b4', '#e2a59a', '#a9b8dc', '#f0d58a', '#c7b5d7', '#f4efe6', '#8fb0a0'];
const SPORT = ['#e07a5f', '#5fa8a0', '#f2c14e', '#7a8fd0', '#d06a8c'];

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
    hat: season === 'winter' ? (chance(0.55) ? 'beanie' : '') : chance(0.12) ? 'cap' : '',
    shorts: warm && chance(0.45),
    sleeves: !warm || chance(0.2),
    hairStyle: pick(['short', 'short', 'long', 'long', 'bun', 'bald']),
    shoes: pick(['#3d3540', '#5a4a3e', '#f4efe6', '#7a5f48', '#2f3a4a']),
    sneakers: chance(0.4),
    glasses: chance(0.2),
    bag: pick(['', '', 'backpack', 'crossbody']),
    skirt: !cold && chance(0.2),
    accent: pick(['#d9b25f', '#c9836a', '#8d7aa0', '#6f8a86', '#f4efe6', '#a45f5f']),
  };
}

function person(look, options = {}) {
  return rigPerson(look, shade, { ...options, gait: options.run ? 'run' : options.gait || 'walk' });
}

// The leash runs from the walker's hand to the dog's collar and sags a little in between.
function leash(breed, at) {
  const collar = collarOf(breed);
  const x = at + collar.x * breed.size;
  const y = collar.y * breed.size;
  return `<path d="M5.800-17.600Q${((5.8 + x) / 2).toFixed(1)} ${(Math.max(-17.6, y) + 6).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}" stroke="#7a6f78" stroke-width=".8" fill="none"/>`;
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

// Who walks by: mostly adults at their own pace, now and then a child or an older person.
const KINDS = [
  { share: 0.3, gait: 'walk', size: [0.94, 1.06], beat: [1, 1.16] },
  { share: 0.2, gait: 'walk-long', size: [0.98, 1.1], beat: [0.94, 1.06] },
  { share: 0.22, gait: 'walk-short', size: [0.88, 1], beat: [1.02, 1.2] },
  { share: 0.14, gait: 'walk-short', size: [0.58, 0.68], beat: [0.72, 0.86], child: true },
  { share: 0.14, gait: 'shuffle', size: [0.9, 0.98], beat: [1.25, 1.5], elder: true },
];
const STYLES = ['swing', 'swing', 'swing', 'pocket', 'phone', 'cup', 'tote', 'shopping'];

function kindOfWalker() {
  let roll = Math.random();
  return KINDS.find((kind) => (roll -= kind.share) < 0) || KINDS[0];
}

function walker(side, at) {
  const kind = kindOfWalker();
  const look = outfit(root.dataset.season);
  if (kind.child) Object.assign(look, { longCoat: false, glasses: false, bag: chance(0.6) ? 'backpack' : '', hairStyle: pick(['short', 'long', 'bun']) });
  if (kind.elder) Object.assign(look, { hair: pick(['#c9c2bb', '#9a9aa0', '#e4ded6']), sneakers: false, hat: chance(0.3) ? 'cap' : look.hat });
  const gait = between(...kind.beat);
  const style = kind.elder ? (chance(0.6) ? 'cane' : 'pocket') : kind.child ? 'swing' : pick(STYLES);
  const hold = style === 'swing' && chance(0.75) ? 'umbrella' : '';
  const key = `${side}.${chance(0.5) ? 'walkEast' : 'walkWest'}`;
  return send(key, person(look, { gait: kind.gait, style, hold }), GAITS[kind.gait].stride / gait, { tempo: { gait }, at, size: between(...kind.size) });
}

function dogWalker(at) {
  const look = outfit(root.dataset.season);
  const breed = pick(BREEDS);
  const gait = between(1.02, 1.36);
  const speed = GAITS.walk.stride / gait;
  const spot = 20 + breed.half * breed.size;
  const pet = dog(breed, pick(breed.furs), shade, { accent: look.accent, sniffs: chance(0.4) });
  const drawing = `${person(look, { hold: 'leash', hood: true })}${leash(breed, spot)}
    <g transform="translate(${spot.toFixed(1)} 0) scale(${breed.size})" style="--wag:${between(0.18, 0.42).toFixed(2)}s;--motion-delay:${between(-11, 0).toFixed(1)}s">${pet}</g>`;
  const lead = spot + (breed.half + 8) * breed.size - 14;
  return send(`near.${chance(0.5) ? 'walkEast' : 'walkWest'}`, drawing, speed, { lead, tempo: { gait, trot: trotSeconds(breed, speed) }, at });
}

function jogger(at) {
  const look = { ...outfit('summer'), coat: pick(SPORT), shorts: chance(0.7), sleeves: chance(0.4), scarf: false, hat: chance(0.3) ? 'cap' : '', longCoat: false, skirt: false, bag: '', sneakers: true, shoes: pick(['#f4efe6', '#e07a5f', '#3d3540']) };
  const gait = between(0.62, 0.8);
  return send(`near.${chance(0.5) ? 'jogEast' : 'jogWest'}`, person(look, { run: true }), GAITS.run.stride / gait, { tempo: { gait }, at, size: between(0.92, 1.06) });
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
  const cap = coarse.matches ? 3 : (bike > 3 ? 5 : 4);
  if (out >= cap) return;
  if (chance((walk * (wet ? 0.6 : 1)) / 60)) walker(chance(0.45) ? 'far' : 'near');
  if (chance((bike * (wet ? 0.7 : 1)) / 60)) rider(chance(0.3) ? 'far' : 'near');
  if (chance((jog * (wet ? 0.4 : 1)) / 60)) jogger();
  if (chance((dogs * (wet ? 0.8 : 1)) / 60)) dogWalker();
}

function settle() {
  if (!root.dataset.weather) setWeather(null);
  findLanes();
  walker('near', between(0.25, 0.45));
  if (!coarse.matches) walker('far', between(0.3, 0.7));
  if (hourNow() > 6 && hourNow() < 22) {
    if (!coarse.matches) dogWalker(between(0.5, 0.7));
    rider('near', between(0.05, 0.2));
  }
  settlers.forEach((callback) => callback());
}

export function initLife() {
  const style = document.createElement('style');
  style.textContent = pedalFrames() + gaitStyles() + dogStyles();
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
