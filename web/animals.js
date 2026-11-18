// Animals by season, time of day and weather. Some pass through (ducks, a swan, birds, bats);
// some live here for a while (a heron, a cat, pigeons, a robin, a squirrel, butterflies).
import { between, chance, onSettle, onTick, pick, place, send, shade, stroke } from './life.js';

const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const DARK = '#2b2433';
let pigeons = [];
let pigeonsBack = 0;

function duck({ body, head, ring = '', size = 1 }) {
  return `<g transform="scale(${size})"><g class="float">
    <path d="M-9 .6h-8M-8 3h-5" stroke="#fff8e9" stroke-width="1" stroke-linecap="round" opacity=".45"/>
    <ellipse cy="-2.400" rx="6.400" ry="3.200" fill="${body}"/><path d="M-5.600-3.400l-3.400-2.800 1.400 4.200Z" fill="${shade(body)}"/>
    <path d="M-3.400-3.600q3.600-2.200 6.400.4-3 2-6.400-.4Z" fill="${shade(body)}" opacity=".7"/>
    <g class="dabble">${stroke('M3.800-4.200q1.200-3.400 2.800-4', head, 2.6)}${ring ? stroke('M4.600-6.400l1.600.6', ring, 1.2) : ''}
      <circle cx="7" cy="-8.600" r="2.300" fill="${head}"/>${stroke('M8.800-8.600h2.800', '#d99a55', 1.4)}<circle cx="7.700" cy="-9.100" r=".45" fill="${DARK}"/></g>
  </g></g>`;
}

function ducks() {
  const { season } = root.dataset;
  const hen = duck({ body: '#9a7b5c', head: '#8a6a4d' });
  if (season === 'spring' && chance(0.6)) {
    const brood = Array.from({ length: Math.round(between(3, 5)) }, (_, index) => `<g transform="translate(${-13 - index * 7.5} ${index % 2 ? 1.6 : -0.6})" style="--motion-delay:${(-index * 0.4).toFixed(1)}s">${duck({ body: '#d9c27a', head: '#c9a95c', size: 0.42 })}</g>`).join('');
    return `${brood}${hen}`;
  }
  const drake = duck({ body: '#cfc8be', head: '#3f6b57', ring: '#fffaf0' });
  return chance(0.6) ? `<g transform="translate(-17 1.400)">${hen}</g>${drake}` : drake;
}

const swan = () => `<g class="float">
  <path d="M-13 1h-9M-12 3.600h-6" stroke="#fff8e9" stroke-width="1.100" stroke-linecap="round" opacity=".5"/>
  <path d="M-10-2q1-6 9-6.400 8 .2 9.400 5.400-1.400 3.600-9.400 3.600-8 0-9-2.600Z" fill="#fbf8f1"/>
  <path d="M-9.400-4q4-6.400 11-3.400-4 5.400-11 3.400Z" fill="#ece6da"/>
  ${stroke('M6.800-5.200q4.200-2.600 2.600-7.600-1.200-4.400 3-5.800', '#fbf8f1', 2.7)}
  <circle cx="13" cy="-18.800" r="2.200" fill="#fbf8f1"/>${stroke('M14.800-18.400l2.800 1', '#e08a4a', 1.5)}<circle cx="14.800" cy="-19" r=".7" fill="${DARK}"/>
</g>`;

const heron = () => `<g transform="scale(.62)">
  ${stroke('M-1.400 0V-13M2 0V-12', '#b8a98c', 1)}
  <ellipse cx=".6" cy="-16" rx="6.800" ry="3.800" fill="#9aa3b2" transform="rotate(-18 .6 -16)"/>
  <path d="M-6-13.400l-4 3.800 6-1.400Z" fill="#7d8798"/>
  <g class="heron-peer">${stroke('M5-18.400q4.400-3 2.600-7.400-1.400-3.400 1.800-5', '#c5cbd6', 2.2)}
    <circle cx="9.800" cy="-31.400" r="2.100" fill="#e9ecf0"/>${stroke('M8.400-32.600l-3.600-1', DARK, 0.9)}${stroke('M11.600-31.200l5.600 1.200', '#e0b24a', 1.3)}<circle cx="10.300" cy="-31.800" r=".42" fill="${DARK}"/></g>
</g>`;

function cat() {
  const fur = pick(['#3a3338', '#d08a4a', '#8d8a92', '#f1e6d2']);
  return `<g transform="scale(1.200)">
    <g transform="translate(4.200 -1)"><path class="tail-flick from-left" d="M0 0q6.400.4 6.600-5.600" stroke="${fur}" stroke-width="2" stroke-linecap="round" fill="none"/></g>
    <path d="M-5 0q-2.200-9.400 3-12.200 5.400 2.400 5.400 12.200Z" fill="${fur}"/>
    <g class="cat-look"><circle cx="-1.600" cy="-13.600" r="3.200" fill="${fur}"/><path d="M-4.400-15.400l-.4-3.400 2.600 1.800Zm3.600-.6 1.800-3 1 3.400Z" fill="${fur}"/></g>
  </g>`;
}

const pigeon = () => `<g class="strut" style="--motion-delay:${between(-6, 0).toFixed(1)}s"><g transform="scale(1.250)">
  ${stroke('M-1-.2v-2.200M1.400-.2v-2.200', '#c9836a', 0.8)}
  <ellipse cx="0" cy="-4.400" rx="4.800" ry="2.900" fill="#8f8b99"/><path d="M-4-4.800l-4 1 3.600 1.600Z" fill="#74707f"/>
  <path d="M-2.400-5q3-1.800 5.200.4-2.600 1.600-5.200-.4Z" fill="#74707f"/>
  <g class="peck" style="--motion-delay:${between(-5, 0).toFixed(1)}s"><circle cx="4.200" cy="-7.200" r="2.100" fill="#7c8198"/>${stroke('M6-7l2.200.5', '#d9a04a', 1)}<circle cx="4.800" cy="-7.600" r=".4" fill="${DARK}"/><path d="M3-5.400q1.400.8 2.600-.2" stroke="#8fb39f" stroke-width=".9" fill="none"/></g>
  <path class="wings" d="M-7-7q3.600-7 7 0 3.400-7 7 0" stroke="#74707f" stroke-width="1.600" stroke-linecap="round" fill="none"/>
</g></g>`;

const robin = () => `<g class="hop">
  ${stroke('M-.6 0v-2M1 0v-2', '#6a5448', 0.7)}
  <ellipse cx="0" cy="-4.400" rx="3.400" ry="3" fill="#8a6a55"/><path d="M-.4-6.400q3.800-.6 3.600 3.400-2.400 1.600-3.600-.6Z" fill="#d9744f"/>
  <circle cx="2" cy="-7" r="2" fill="#8a6a55"/>${stroke('M3.800-7l1.600.3', '#5a4a40', 0.8)}<circle cx="2.600" cy="-7.400" r=".4" fill="${DARK}"/>
  <path class="tail-flick" d="M-3-4.400l-3.400-1.600" stroke="#6f5646" stroke-width="1.400" stroke-linecap="round"/>
</g>`;

const squirrel = () => `<g class="squirrel-run" style="--motion-delay:${between(-20, 0).toFixed(1)}s"><g transform="rotate(-90) scale(1.100)">
  <path class="tail-flick" d="M-4-2q-8-1-8-8 0-5 5-5-2 4 1 7 3 2 4 6Z" fill="#c98a5a"/>
  <ellipse cx="0" cy="-3.400" rx="5" ry="2.800" fill="#b5673f"/><circle cx="5" cy="-5" r="2.300" fill="#b5673f"/>
  <path d="M5-7l.4-2 1.400 1.600Z" fill="#b5673f"/><circle cx="5.800" cy="-5.300" r=".45" fill="${DARK}"/>${stroke('M-2.600-.8v1.600M2.600-.8v1.600', '#9a5634', 1.1)}
</g></g>`;

const flyer = (wing, colour = '#57505f', width = 1.3) => `<path class="wing-flap" d="${wing}" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
const flock = () => [[0, 0], [-11, 6], [-11, -6], [-22, 12], [-22, -12]].map(([x, y], index) => `<g transform="translate(${x} ${y})" style="--motion-delay:${(-index * 0.13).toFixed(2)}s">${flyer('M-4.600 0q2.300-3.600 4.600 0 2.300-3.600 4.600 0')}</g>`).join('');
const swallow = () => `<g class="swoop" style="--motion-delay:${between(-3, 0).toFixed(1)}s"><path d="M-5 0l-4-1.600 2.400 1.600-2.400 1.600Z" fill="#3d4660"/>${flyer('M-5 0q2.500-4.600 5 0 2.500-4.600 5 0', '#3d4660', 1.5)}</g>`;
const bat = () => `<g class="jitter" style="--motion-delay:${between(-2, 0).toFixed(1)}s"><g class="wing-flap wing-fast"><path d="M-6-1q3-4.400 6-.6 3-3.800 6 .6-2-.2-3 1.400-1.600-1.800-3-.2-1.400-1.600-3 .2-1-1.600-3-1.400Z" fill="${DARK}"/></g></g>`;

function butterfly(x, y) {
  const wing = pick(['#f0d58a', '#e2a59a', '#a9b8dc', '#fbf8f1']);
  return `<g transform="translate(${x} ${y})"><g class="wander" style="--motion-delay:${between(-12, 0).toFixed(1)}s"><g class="flutter">
    <ellipse cx="-2" cy="-1" rx="2.200" ry="2.800" fill="${wing}"/><ellipse cx="2" cy="-1" rx="2.200" ry="2.800" fill="${wing}"/></g>${stroke('M0-2.400v3', DARK, 0.7)}</g></g>`;
}

function settle() {
  const { season, time, weather, region } = root.dataset;
  const dry = weather === 'clear';
  const night = time === 'night';
  const canal = region === 'kortrijk';
  pigeons = [];
  pigeonsBack = 0;
  if (canal && !night && chance(time === 'day' ? 0.4 : 0.75)) place('far', 292, `<g transform="translate(${between(52, 76).toFixed(0)} 284)">${heron()}</g>`);
  if (dry && chance(night ? 0.8 : 0.6)) place('near', 394, `<g transform="translate(${pick([186, 262, 338])} 393)">${cat()}</g>`);
  if (!night) land(season === 'winter' ? 2 : 3, true);
  if (season === 'winter' && canal) place('near', 430, `<g transform="translate(112 280)">${robin()}</g>`);
  if (season === 'autumn') place('near', 431, `<g transform="translate(89 0)">${squirrel()}</g>`);
  if ((season === 'spring' || season === 'summer') && dry && !night && time !== 'evening') {
    place('near', 436, butterfly(152, 404));
    place('near', 437, butterfly(128, 378));
  }
  if (canal) send('water.duckWest', ducks(), 9, { lead: 6, behind: 46, at: between(0.25, 0.6) });
}

function land(count, quiet) {
  for (let index = 0; index < count; index += 1) {
    const arrive = () => {
      const x = between(236, 352);
      const y = between(466, 498);
      const from = `--fx:${between(-90, 90).toFixed(0)}px;--fy:${between(-170, -120).toFixed(0)}px`;
      const node = place('near', y, `<g transform="translate(${x.toFixed(0)} ${y.toFixed(0)}) scale(${chance(0.5) ? 1 : -1} 1)"><g class="${quiet ? '' : 'pigeon-land'}" style="${from}">${pigeon()}</g></g>`);
      if (node) pigeons.push(node);
    };
    if (quiet) arrive(); else setTimeout(arrive, between(0, 11000));
  }
}

// Pigeons take off when a bike or a runner comes close: the nearest first, the others a beat
// later and each its own way. They drift back one at a time.
function startle() {
  if (!pigeons.length || reduced.matches) return;
  const fast = [...document.querySelectorAll('.life-near .ambient-cross')].filter((node) => node.querySelector('.bike-spin, .run-bob'));
  for (const mover of fast) {
    const box = mover.getBoundingClientRect();
    const middle = box.x + box.width / 2;
    const gap = (bird) => { const spot = bird.getBoundingClientRect(); return Math.abs(spot.x + spot.width / 2 - middle); };
    if (!pigeons.some((bird) => gap(bird) < box.width * 1.4)) continue;
    [...pigeons].sort((a, b) => gap(a) - gap(b)).forEach((bird, index) => {
      const inner = bird.firstElementChild.firstElementChild;
      inner.setAttribute('class', 'pigeon-fly');
      inner.style.cssText = `--fx:${between(-110, 110).toFixed(0)}px;--fy:${between(-180, -120).toFixed(0)}px;animation-delay:${(index * between(0.18, 0.4)).toFixed(2)}s;animation-duration:${between(1.3, 1.9).toFixed(2)}s`;
      inner.addEventListener('animationend', () => bird.remove(), { once: true });
    });
    pigeons = [];
    pigeonsBack = performance.now() + between(14000, 26000);
    return;
  }
}

function tick() {
  const { season, time, weather, region } = root.dataset;
  const dry = weather === 'clear';
  const night = time === 'night';
  const dusk = time === 'evening' || night;
  if (pigeonsBack && performance.now() > pigeonsBack && !night) { pigeonsBack = 0; land(season === 'winter' ? 2 : 3, false); }
  if (region === 'kortrijk') {
    if (chance((night ? 0.15 : 0.9) / 60)) send(`water.${chance(0.5) ? 'duckEast' : 'duckWest'}`, ducks(), between(7.5, 10), { lead: 6, behind: 46 });
    if (!night && chance(0.22 / 60)) send('water.swan', swan(), 6.5, { lead: 10, behind: 14 });
  }
  if (!night && chance((season === 'autumn' ? 0.8 : 0.4) / 60)) send('sky.flock', flock(), between(34, 44), { behind: 26 });
  if (season === 'summer' && dry && !night && chance(1.6 / 60)) send(`sky.${chance(0.5) ? 'swoopEast' : 'swoopWest'}`, swallow(), between(120, 160));
  if (dusk && dry && season !== 'winter' && chance(1.4 / 60)) send(`sky.${chance(0.5) ? 'batEast' : 'batWest'}`, bat(), between(55, 80));
}

onSettle(settle);
onTick(tick);
setInterval(startle, 350);
