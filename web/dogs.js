// Dogs that trot the way dogs do: diagonal pairs of legs, paws planted on the ground, and the
// joints worked out from where each paw is. Every breed has its own build, ears, tail and fur.

const FRAMES = 16;
const STANCE = 0.52;
const deg = (radians) => (radians * 180) / Math.PI;
const smooth = (u) => (1 - Math.cos(Math.PI * u)) / 2;

export const BREEDS = [
  { name: 'terrier', size: 0.74, leg: 2.9, half: 5.2, depth: 4.4, chest: 0.9, ear: 'point', tail: 'up', furs: ['#f1e6d2', '#c9c2bb', '#b79a7d'], patch: true },
  { name: 'labrador', size: 1.12, leg: 3.3, half: 7.4, depth: 5.4, chest: 1.3, ear: 'flop', tail: 'long', furs: ['#d9b25f', '#3f3638', '#7a5c46'] },
  { name: 'dachshund', size: 0.92, leg: 1.5, half: 8.4, depth: 4.2, chest: 0.6, ear: 'flop', tail: 'long', furs: ['#7a5c46', '#3f3638', '#b5673f'] },
  { name: 'poodle', size: 0.9, leg: 3.5, half: 5.4, depth: 4.6, chest: 0.9, ear: 'flop', tail: 'pom', furs: ['#f1e6d2', '#c9c2bb', '#3f3638', '#c98a6b'], fluff: true },
  { name: 'whippet', size: 1.08, leg: 4.1, half: 6.8, depth: 4.2, chest: 2.3, ear: 'fold', tail: 'low', furs: ['#c9c2bb', '#b79a7d', '#8d8a92'] },
  { name: 'corgi', size: 0.96, leg: 1.6, half: 7.2, depth: 5, chest: 0.7, ear: 'point', tail: 'none', furs: ['#d9a25e', '#c98a5a'], bib: true },
  { name: 'spitz', size: 0.68, leg: 2.4, half: 4.6, depth: 5, chest: 0.6, ear: 'point', tail: 'curl', furs: ['#f1e6d2', '#d9a25e', '#c9c2bb'], fluff: true },
];

const stride = (breed) => breed.leg * 3.1;
const height = (breed) => breed.leg * 1.9;

// Seconds for one trot cycle, so the paws keep pace with the walker holding the leash.
export function trotSeconds(breed, speed) {
  return (stride(breed) * breed.size) / speed;
}

function pawAt(breed, p) {
  const half = (stride(breed) * STANCE) / 2;
  if (p < STANCE) return { x: half - 2 * half * (p / STANCE), lift: 0 };
  const u = (p - STANCE) / (1 - STANCE);
  return { x: -half + 2 * half * smooth(u), lift: breed.leg * 0.55 * Math.sin(Math.PI * u) };
}

function legAt(breed, p, bend) {
  const paw = pawAt(breed, p);
  const dy = height(breed) - breed.leg * 0.05 * Math.cos(4 * Math.PI * p) - paw.lift;
  const reach = Math.min(Math.hypot(paw.x, dy), breed.leg * 2 - 0.02);
  const fold = Math.acos(reach / (2 * breed.leg)) * bend;
  const upper = Math.atan2(-paw.x, dy) - fold;
  const kx = -Math.sin(upper) * breed.leg;
  const ky = Math.cos(upper) * breed.leg;
  const lower = Math.atan2(-(paw.x - kx), dy - ky) - upper;
  return { upper: deg(upper), lower: deg(lower) };
}

function frames(name, value) {
  const steps = Array.from({ length: FRAMES + 1 }, (_, i) => `${((i / FRAMES) * 100).toFixed(1)}%{transform:${value(i / FRAMES)}}`);
  return `@keyframes ${name}{${steps.join('')}}`;
}

export function dogStyles() {
  const turn = (angle) => `rotate(${angle.toFixed(1)}deg)`;
  const breeds = BREEDS.map((breed) => {
    const n = `dog-${breed.name}`;
    const part = (key) => `.cozy-room .${n} .dog-${key}{animation:${n}-${key} var(--trot,.5s) linear infinite;animation-delay:calc(var(--trot,.5s) * var(--step,0) * -1)}`;
    return [
      frames(`${n}-fu`, (p) => turn(legAt(breed, p, 1).upper)), frames(`${n}-fl`, (p) => turn(legAt(breed, p, 1).lower)),
      frames(`${n}-hu`, (p) => turn(legAt(breed, p, -1).upper)), frames(`${n}-hl`, (p) => turn(legAt(breed, p, -1).lower)),
      frames(`${n}-lift`, (p) => `translateY(${(breed.leg * 0.05 * Math.cos(4 * Math.PI * p)).toFixed(2)}px)`),
      ['fu', 'fl', 'hu', 'hl', 'lift'].map(part).join(''),
    ].join('');
  }).join('');
  return `${breeds}
    .cozy-room .dog-nod{animation:dog-nod calc(var(--trot,.5s) / 2) ease-in-out infinite alternate}
    .cozy-room .dog-sniff{animation:dog-sniff 11s ease-in-out infinite;animation-delay:var(--motion-delay,0s)}
    .cozy-room .dog-tail{animation:dog-tail var(--wag,.3s) ease-in-out infinite alternate}
    .cozy-room .dog-flap{animation:dog-flap calc(var(--trot,.5s) / 2) ease-in-out infinite alternate}
    @keyframes dog-nod{from{transform:rotate(-2.500deg)}to{transform:rotate(3deg)}}
    @keyframes dog-sniff{0%,58%,100%{transform:rotate(0)}66%,86%{transform:rotate(34deg)}74%{transform:rotate(27deg)}80%{transform:rotate(36deg)}}
    @keyframes dog-tail{from{transform:rotate(-16deg)}to{transform:rotate(20deg)}}
    @keyframes dog-flap{from{transform:rotate(-5deg)}to{transform:rotate(9deg)}}`;
}

const line = (d, colour, width) => `<path d="${d}" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;

function limb(breed, x, colour, kind, step) {
  const top = -height(breed);
  const thick = breed.fluff ? 2.4 : breed.name === 'whippet' ? 1.5 : 2;
  const cuff = breed.name === 'poodle' ? `<circle cy="${(breed.leg - 0.5).toFixed(1)}" r="1.500" fill="${colour}"/>` : '';
  return `<g transform="translate(${x.toFixed(1)} ${top.toFixed(1)})"><g class="dog-${kind}u" style="--step:${step}">
    ${line(`M0 0V${breed.leg}`, colour, thick + 0.5)}
    <g transform="translate(0 ${breed.leg})"><g class="dog-${kind}l" style="--step:${step}">
      ${line(`M0 0V${(breed.leg - 0.3).toFixed(1)}`, colour, thick)}${cuff}<ellipse cx=".5" cy="${(breed.leg - 0.1).toFixed(1)}" rx="1.300" ry=".8" fill="${colour}"/>
    </g></g></g></g>`;
}

function ear(breed, x, y, dark) {
  if (breed.ear === 'point') return `<path d="M${x - 1.6} ${y - 1.6}l.6-3.600 2.600 2.400Z" fill="${dark}"/>`;
  if (breed.ear === 'fold') return `<path class="dog-flap" d="M${x - 1.4} ${y - 2}q-2.600-.6-3.200 1.600 1.800.4 3.400-.4Z" fill="${dark}"/>`;
  return `<path class="dog-flap" d="M${x - 1.2} ${y - 1.800}q-2.800.2-2.600 4.800 2.400-.6 3.600-3Z" fill="${dark}"/>`;
}

function tail(breed, x, y, fur) {
  if (breed.tail === 'none') return '';
  const shape = {
    up: 'M0 0q-1.600-2.600-.6-5.200',
    long: 'M0 0q-4-.6-5.800-4.600',
    low: 'M0 0q-3.200 2-4 5.600',
    curl: 'M0 0q-3.400-4.600 1.200-5.800 3-.2 1.800 2.600',
    pom: 'M0 0q-1.800-3-.8-5.600',
  }[breed.tail];
  const tip = breed.tail === 'pom' ? `<circle cx="-.8" cy="-6.400" r="2" fill="${fur}"/>` : '';
  const width = breed.tail === 'curl' ? 3.2 : breed.fluff ? 2.4 : 1.7;
  return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><g class="dog-tail">${line(shape, fur, width)}${tip}</g></g>`;
}

// Where the collar sits, in the dog's own coordinates: the leash ends here.
export function collarOf(breed) {
  return { x: breed.half - 0.6, y: -height(breed) - breed.depth + 0.6 };
}

export function dog(breed, fur, tint, { accent = '#c9605a', sniffs = false } = {}) {
  const dark = tint(fur);
  const h = breed.half;
  const belly = -height(breed);
  const back = belly - breed.depth;
  const chest = belly + breed.chest;
  const hx = h + 3.2;
  const hy = back - 2.4;
  const body = `M${-h} ${belly - 0.4}Q${-h - 1.4} ${back + 1} ${-h + 1.6} ${back}H${h - 1.6}Q${h + 1.6} ${back + 0.2} ${h + 1.2} ${belly - 1}Q${h + 0.4} ${chest} ${h - 2.6} ${chest}Q${(h * 0.1).toFixed(1)} ${(belly - breed.chest * 0.9).toFixed(1)} ${-h + 1.6} ${belly}Z`;
  const fluff = breed.fluff ? `<ellipse cx="${(h - 2).toFixed(1)}" cy="${(back + breed.depth * 0.55).toFixed(1)}" rx="3.800" ry="${(breed.depth * 0.62).toFixed(1)}" fill="${fur}"/><circle cx="${hx - 0.4}" cy="${hy - 2.6}" r="2.200" fill="${fur}"/>` : '';
  const patch = breed.patch ? `<ellipse cx="${(-h * 0.3).toFixed(1)}" cy="${(back + 1.6).toFixed(1)}" rx="2.800" ry="1.700" fill="${dark}"/>` : '';
  const bib = breed.bib ? `<path d="M${h - 3} ${back + 1.4}q3.400 0 4 2.600-.6 2.400-3.400 ${(breed.depth - 1.6).toFixed(1)}Z" fill="#fbf4e6"/>` : '';
  const snout = breed.name === 'whippet' || breed.name === 'dachshund' ? 3.6 : breed.name === 'spitz' ? 2 : 2.8;
  return `<g class="dog-${breed.name}">
    ${limb(breed, -h + 2.4, dark, 'h', 0)}${limb(breed, h - 2.6, dark, 'f', 0.5)}
    <g class="dog-lift">
      ${tail(breed, -h + 0.4, back + 1, fur)}
      <path d="${body}" fill="${fur}"/>${patch}${bib}${fluff}
      <path d="M${-h + 1.6} ${belly}Q${(h * 0.1).toFixed(1)} ${(belly - breed.chest * 0.9).toFixed(1)} ${h - 2.6} ${chest}" stroke="${dark}" stroke-width=".8" fill="none" opacity=".5"/>
      <g transform="translate(${(h - 1).toFixed(1)} ${(back + 1.4).toFixed(1)})"><g class="${sniffs ? 'dog-sniff' : ''}"><g class="dog-nod"><g transform="translate(${(-h + 1).toFixed(1)} ${(-back - 1.4).toFixed(1)})">
        ${line(`M${h - 1} ${back + 1.6}Q${h + 1} ${back - 0.6} ${hx - 0.6} ${hy + 0.6}`, fur, breed.fluff ? 4.4 : 3.4)}
        ${line(`M${h - 0.8} ${back + 0.2}l1.800 2.200`, accent, 1.2)}
        <circle cx="${hx}" cy="${hy}" r="2.700" fill="${fur}"/>
        <path d="M${hx + 1.2} ${hy - 1.4}q${snout} .2 ${snout + 0.4} 1.800-.6 1.600-${snout + 0.6} 1.400Z" fill="${fur}"/>
        <circle cx="${(hx + snout + 1.3).toFixed(1)}" cy="${hy + 0.3}" r=".8" fill="#2b2433"/><circle cx="${hx + 1}" cy="${hy - 0.7}" r=".55" fill="#2b2433"/>
        ${ear(breed, hx, hy, dark)}
      </g></g></g></g>
    </g>
    ${limb(breed, -h + 3.4, fur, 'h', 0.5)}${limb(breed, h - 1.6, fur, 'f', 0)}
  </g>`;
}
