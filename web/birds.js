// Birds and the squirrel. A bird in flight is a body with one wing that beats faster down than
// up; flocks keep a loose shape and every bird has its own rhythm; swallows follow curved paths
// and bank into the turns. The squirrel sits, bounds and climbs in bursts with pauses between.
import { between, chance, pick } from './life.js';

const DARK = '#2b2433';
const still = matchMedia('(prefers-reduced-motion: reduce)');
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const play = (node, frames, options) => node.animate(frames, { fill: 'forwards', ...options }).finished;

export const birdStyles = () => `
  .cozy-room .wing-beat{transform-origin:.5px -1.200px;animation:wing-beat var(--beat,.2s) linear infinite;animation-delay:var(--motion-delay,0s)}
  .cozy-room .wing-rest{transform-origin:.5px -1.200px;animation:wing-rest calc(var(--beat,.2s) * 9) linear infinite;animation-delay:var(--motion-delay,0s)}
  .cozy-room .bird-rise{animation:bird-rise var(--beat,.2s) linear infinite;animation-delay:var(--motion-delay,0s)}
  .cozy-room .gull-left{transform-origin:0 0;animation:gull-left var(--beat,.4s) ease-in-out infinite alternate;animation-delay:var(--motion-delay,0s)}
  .cozy-room .gull-right{transform-origin:0 0;animation:gull-right var(--beat,.4s) ease-in-out infinite alternate;animation-delay:var(--motion-delay,0s)}
  .cozy-room .flock-drift{animation:flock-drift var(--drift,5s) ease-in-out infinite alternate;animation-delay:var(--motion-delay,0s)}
  .cozy-room .flock-wave{animation:flock-wave 9s ease-in-out infinite alternate}
  .cozy-room .on-wing{offset-rotate:auto;animation:on-wing var(--flight,4s) cubic-bezier(.4,.1,.6,.9) forwards}
  .cozy-room .aloft{display:none}
  .cozy-room .pigeon-fly .aloft{display:inline}
  .cozy-room .pigeon-fly .perched{display:none}
  .cozy-room .pigeon-land .aloft{display:inline;animation:aloft-ends 1.700s steps(1) forwards}
  .cozy-room .pigeon-land .perched{animation:perch-begins 1.700s steps(1) backwards}
  .cozy-room .nibble{transform-origin:3px -6px;animation:nibble .34s ease-in-out infinite alternate}
  .cozy-room .tail-curl{transform-origin:-4px -2px;animation:tail-curl 2.300s ease-in-out infinite}
  @keyframes wing-beat{0%{transform:scaleY(1) rotate(-8deg)}38%{transform:scaleY(-.85) rotate(10deg)}100%{transform:scaleY(1) rotate(-8deg)}}
  @keyframes wing-rest{0%{transform:scaleY(1) rotate(-8deg)}4.200%{transform:scaleY(-.85) rotate(10deg)}11%{transform:scaleY(1) rotate(-8deg)}15.200%{transform:scaleY(-.85) rotate(10deg)}22%{transform:scaleY(1) rotate(-8deg)}26.200%{transform:scaleY(-.85) rotate(10deg)}33%{transform:scaleY(.34) rotate(-2deg)}92%{transform:scaleY(.28) rotate(-2deg)}100%{transform:scaleY(1) rotate(-8deg)}}
  @keyframes bird-rise{0%{transform:translateY(.5px)}38%{transform:translateY(-.7px)}100%{transform:translateY(.5px)}}
  @keyframes gull-left{from{transform:rotate(34deg)}to{transform:rotate(-26deg)}}
  @keyframes gull-right{from{transform:rotate(-34deg)}to{transform:rotate(26deg)}}
  @keyframes flock-drift{from{transform:translate(-2.500px,-2px)}to{transform:translate(3px,2.500px)}}
  @keyframes flock-wave{from{transform:translateY(-7px)}to{transform:translateY(9px)}}
  @keyframes on-wing{from{offset-distance:0%}to{offset-distance:100%}}
  @keyframes aloft-ends{0%{opacity:1}88%,100%{opacity:0}}
  @keyframes perch-begins{0%{opacity:0}88%,100%{opacity:1}}
  @keyframes nibble{from{transform:rotate(-4deg)}to{transform:rotate(5deg)}}
  @keyframes tail-curl{0%,70%,100%{transform:rotate(0)}78%{transform:rotate(-14deg)}86%{transform:rotate(6deg)}}`;

// A bird seen from the side, flying toward the right.
export function flyingBird({ body = '#8f8b99', wing = '#74707f', belly = '', tail = 'fan', glide = false, beat = 0.19 } = {}) {
  const back = tail === 'fork' ? `<path d="M-4.200-.4-10.500-3.200-7.400-.2-10.500 2.600Z" fill="${wing}"/>` : `<path d="M-4.200-1.200-9.400-2.600-9 1.200-4.200.6Z" fill="${wing}"/>`;
  const under = belly ? `<path d="M-3.600.4q4 2.800 7.800-.4-4 1.200-7.800.4Z" fill="${belly}"/>` : '';
  const shape = tail === 'fork' ? 'M0 0Q-3.400-7.400-10-10.200-5.600-4.600-3.600 0Z' : 'M0 0Q-1.600-8.600-7.400-10.600-4.800-5.200-4.200 0Z';
  return `<g class="bird-rise" style="--beat:${beat.toFixed(2)}s;--motion-delay:${between(-2, 0).toFixed(2)}s">
    ${back}<ellipse cx="0" cy="0" rx="5" ry="2.500" fill="${body}" transform="rotate(-5)"/>${under}
    <circle cx="4.600" cy="-1.500" r="2" fill="${body}"/><path d="M6.400-1.700l2.400.6-2.400.7Z" fill="#d9a04a"/><circle cx="5.200" cy="-1.900" r=".4" fill="${DARK}"/>
    <g class="${glide ? 'wing-rest' : 'wing-beat'}"><path d="${shape}" fill="${wing}"/></g>
  </g>`;
}

// A far-off bird: a small body with two wings that lift and fall.
function gull(x, y) {
  const beat = between(0.36, 0.52).toFixed(2);
  const delay = between(-1, 0).toFixed(2);
  return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><g class="flock-drift" style="--drift:${between(3.5, 6.5).toFixed(1)}s;--motion-delay:${between(-6, 0).toFixed(1)}s">
    <g class="gull-left" style="--beat:${beat}s;--motion-delay:${delay}s"><path d="M0 0Q-3-1.400-5.400 0" stroke="#57505f" stroke-width="1.300" stroke-linecap="round" fill="none"/></g>
    <g class="gull-right" style="--beat:${beat}s;--motion-delay:${delay}s"><path d="M0 0Q3-1.400 5.400 0" stroke="#57505f" stroke-width="1.300" stroke-linecap="round" fill="none"/></g>
    <circle r=".9" fill="#57505f"/></g></g>`;
}

export function flock() {
  const count = Math.round(between(5, 9));
  const birds = Array.from({ length: count }, (_, index) => {
    const row = Math.ceil(index / 2);
    const side = index % 2 ? 1 : -1;
    return gull(-row * between(9, 13), side * row * between(4.5, 7.5) + between(-2, 2));
  });
  return `<g class="flock-wave">${birds.join('')}</g>`;
}

const PATHS = [
  'M20 130C120 40 190 240 290 160S420 60 470 150',
  'M20 90C110 170 170 60 250 110S380 210 470 100',
  'M20 180C100 150 150 70 240 90S360 190 470 130',
];

// A swallow crosses on a curved path and turns its body into each bend.
export function swallowFlight(sky, west) {
  if (!sky || still.matches) return;
  const node = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  const flight = between(3.2, 4.6);
  node.setAttribute('transform', west ? 'translate(480 0) scale(-1 1)' : '');
  node.innerHTML = `<g class="on-wing" style="offset-path:path('${pick(PATHS)}');--flight:${flight.toFixed(2)}s"><g transform="scale(${between(0.8, 1).toFixed(2)})">
    ${flyingBird({ body: '#3d4660', wing: '#2f3850', belly: '#f4ecdf', tail: 'fork', glide: true, beat: 0.12 })}</g></g>`;
  sky.append(node);
  setTimeout(() => node.remove(), flight * 1000 + 200);
}

const squirrelArt = (fur, light) => `<g class="squirrel">
  <g class="tail-curl"><path d="M-4-2.200q-7.400.6-8-6.600-.4-6.200 4.600-7.600 4.200-.6 4 3-3.200-.6-3.800 2.600-.4 3.400 3.200 4.600Z" fill="${light}"/></g>
  <ellipse cx="-1" cy="-3.600" rx="4.600" ry="3" fill="${fur}"/><ellipse cx="-3" cy="-2.600" rx="2.800" ry="2.600" fill="${fur}"/>
  <path d="M-4.400-.2h3.200" stroke="${fur}" stroke-width="1.500" stroke-linecap="round"/>
  <g class="squirrel-head"><circle cx="3.600" cy="-6" r="2.500" fill="${fur}"/><path d="M2.600-8l.2-2.200 1.600 1.600Z" fill="${fur}"/>
    <path d="M4.800-5.600q1.800 0 2.200 1-.8.8-2.400.4Z" fill="${fur}"/><circle cx="4.500" cy="-6.500" r=".5" fill="${DARK}"/>
    <g class="nibble"><path d="M2.200-3.800 5-4.400" stroke="${fur}" stroke-width="1.300" stroke-linecap="round"/><circle cx="5.600" cy="-4.300" r="1" fill="#8a5a34"/></g></g>
  <path d="M1.200-3.600q1.800 1.400 1.400 3" stroke="#f1e2cc" stroke-width="1.400" stroke-linecap="round" fill="none" opacity=".8"/>
</g>`;

const at = (x, y, turn = 0, flip = 1) => `translate(${x}px, ${y}px) rotate(${turn}deg) scale(${flip}, 1)`;

async function bound(node, from, to, y, flip) {
  const steps = Math.max(1, Math.round(Math.abs(to - from) / 9));
  for (let step = 0; step < steps; step += 1) {
    const a = from + ((to - from) * step) / steps;
    const b = from + ((to - from) * (step + 1)) / steps;
    await play(node, [
      { transform: at(a, y, 0, flip) },
      { transform: at((a + b) / 2, y - 3.6, -10 * flip, flip), offset: 0.45 },
      { transform: at(b, y, 4 * flip, flip) },
    ], { duration: 190, easing: 'ease-in-out' });
    await wait(40);
  }
}

// The squirrel's afternoon: nibble at the foot of the tree, bound across the paving and back,
// then up the trunk in two bursts and out of sight; later it comes down again.
export async function squirrelLife(host, trunk, ground) {
  if (!host) return;
  host.innerHTML = squirrelArt('#b5673f', '#c98a5a');
  const node = host.firstElementChild;
  const upright = (x) => play(node, [{ transform: at(x, ground, 0) }, { transform: at(x, ground, -38) }], { duration: 260, easing: 'ease-out' });
  node.animate([{ transform: at(trunk + 8, ground) }], { duration: 1, fill: 'forwards' });
  if (still.matches) return;
  while (host.isConnected) {
    await upright(trunk + 8);
    await wait(between(2600, 5200));
    await play(node, [{ transform: at(trunk + 8, ground, -38) }, { transform: at(trunk + 8, ground, 0) }], { duration: 180 });
    const far = trunk + between(34, 62);
    await bound(node, trunk + 8, far, ground, 1);
    await upright(far);
    await wait(between(900, 2200));
    await play(node, [{ transform: at(far, ground, -38) }, { transform: at(far, ground, 0, -1) }], { duration: 200 });
    await bound(node, far, trunk + 6, ground, -1);
    if (chance(0.7)) {
      const climb = (from, to) => play(node, [{ transform: at(trunk + 2, from, -90) }, { transform: at(trunk + 2, to, -90) }], { duration: Math.abs(to - from) * 9, easing: 'cubic-bezier(.3, 0, .5, 1)' });
      await play(node, [{ transform: at(trunk + 6, ground, 0, -1) }, { transform: at(trunk + 2, ground - 6, -90) }], { duration: 220 });
      await climb(ground - 6, ground - 44);
      await wait(between(500, 1300));
      await climb(ground - 44, ground - 96);
      await wait(between(300, 800));
      await play(node, [{ transform: at(trunk + 2, ground - 96, -90), opacity: 1 }, { transform: at(trunk + 2, ground - 128, -90), opacity: 0 }], { duration: 420 });
      await wait(between(9000, 18000));
      await play(node, [{ transform: at(trunk + 2, ground - 128, 90), opacity: 0 }, { transform: at(trunk + 2, ground - 96, 90), opacity: 1 }], { duration: 420 });
      await play(node, [{ transform: at(trunk + 2, ground - 96, 90) }, { transform: at(trunk + 2, ground - 40, 90) }], { duration: 560, easing: 'ease-in-out' });
      await wait(between(400, 1000));
      await play(node, [{ transform: at(trunk + 2, ground - 40, 90) }, { transform: at(trunk + 2, ground - 6, 90) }, { transform: at(trunk + 8, ground, 0) }], { duration: 480, easing: 'ease-in-out' });
    }
  }
}
