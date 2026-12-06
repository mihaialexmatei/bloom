// The drawing of the room in front of the window: wall, wooden frame, lace curtains, the table
// and the objects on it. Coordinates are in a 480 x 1040 view; the window art is scaled into it.
import { plantDrawing, plantStage } from './plant.js';
import { EVENT_ART } from './room-events.js';

export const PANE = 'M34 30H446V654H34Z';
const OUTER = 'M20 8H460Q468 8 468 16V670Q468 678 460 678H20Q12 678 12 670V16Q12 8 20 8Z';
const WINDOW = 'translate(24 40) scale(.9)';
const CURTAIN = 'M18 34H88C84 170 74 300 52 384 64 470 72 570 74 664H18Z';

// A hand-made mug with a new glaze every day.
export const CUPS = [
  { clay: '#ece4d6', glaze: '#9db5a4', pattern: 'dip' },
  { clay: '#ece4d6', glaze: '#8d7aa0', pattern: 'stripes' },
  { clay: '#eedccd', glaze: '#d98e6c', pattern: 'base' },
  { clay: '#ece4d6', glaze: '#8fa5c4', pattern: 'speckle' },
  { clay: '#f1e6d2', glaze: '#e7b75f', pattern: 'wave' },
  { clay: '#ece4d6', glaze: '#e9a9b7', pattern: 'dots' },
];
const MUG = 'M-21-40q-1 30 4 36q3 4 9 4h16q6 0 9-4q5-6 4-36Z';
const WAVES = 'q5-4 10 0t10 0t10 0t10 0t10 0t10 0';
const GLAZE = {
  dip: '<path d="M-30-44H30V-26q-5 4-10 0t-10 0t-10 0t-10 0t-10 0t-10 0Z"/>',
  base: `<path d="M-30 4V-16${WAVES}V4Z"/>`,
  stripes: '<path d="M-30-30h60v3.500h-60ZM-30-22h60v2.500h-60Z"/>',
  wave: `<path d="M-30-26${WAVES}v5q-5-4-10 0t-10 0t-10 0t-10 0t-10 0t-10 0Z"/>`,
  dots: [[-12, -30], [0, -33], [12, -30], [-6, -21], [6, -21], [-12, -12], [0, -10], [12, -12]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.400"/>`).join(''),
  speckle: '<path d="M-30-44h60v50h-60Z"/>',
};
const SPECKS = [[-12, -14], [-5, -8], [4, -16], [11, -9], [-9, -24], [8, -28], [14, -18], [-2, -32]];

const cakeSlice = ({ sponge, side, top, face, cream = '#fff5e3', fruit }) => `<path d="M10 0 22-6V-26L10-20Z" fill="${side}"/>
  <path d="M-16 0h26v-20h-26Z" fill="${sponge}"/><path d="M-16-11h26v3h-26Z" fill="${cream}"/>
  <path d="M-16-20h26v3.500h-26ZM10-20 22-26v3.500L10-16.500Z" fill="${top}"/><path d="M-16-20 10-20 22-26-4-26Z" fill="${face}"/>${fruit}`;
const fruitTart = (fruit) => `<path d="M-15-2q0 3 15 3t15-3v-4h-30Z" fill="#c98f4f"/><ellipse cx="0" cy="-6" rx="15" ry="4" fill="#f6e2a8"/>${fruit}`;
const waffle = (topping) => `<path d="M-18-4h32v4h-32Z" fill="#c98f4f"/><path d="M-18-4 14-4 20-12-12-12Z" fill="#e3ad5f"/>
  <path d="M-10-4-4-12M-2-4l6-8M6-4l6-8M-16-6.700h32M-14-9.400h32" stroke="#c98f4f" stroke-width="1"/>${topping}`;
const BERRIES = '<circle cx="-7" cy="-7" r="2.600" fill="#d9574c"/><circle cx="0" cy="-8" r="2.200" fill="#5b6ea8"/><circle cx="6" cy="-6.500" r="2.600" fill="#d9574c"/><ellipse cx="-1" cy="-5" rx="3" ry="1.600" fill="#a9c97a"/>';
const APPLES = '<path d="M-10-5q4-5 8-1M-5-7q4-5 8-1M0-6q4-5 8-1M4-4q4-5 8-1" stroke="#e8c27a" stroke-width="2.200" stroke-linecap="round"/><path d="M-10-5q4-5 8-1M-5-7q4-5 8-1M0-6q4-5 8-1M4-4q4-5 8-1" stroke="#c9603f" stroke-width=".800" stroke-linecap="round"/>';
const SUGAR = [[-8, -7], [0, -9], [8, -7], [4, -10.500], [-4, -10.500], [12, -9.500]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".900" fill="#fffaf0"/>`).join('');
const STRAWBERRIES = '<ellipse cx="2" cy="-12.500" rx="4.500" ry="2.600" fill="#fffaf0"/><circle cx="-3" cy="-11" r="3" fill="#d9574c"/><circle cx="7" cy="-10.500" r="2.600" fill="#d9574c"/>';
const COOKIES = `<path d="M-17-4q0 4 17 4t17-4v-4h-34Z" fill="#c98f4f"/><ellipse cx="0" cy="-8" rx="17" ry="4.500" fill="#e0ab66"/>
  <path d="M-13-10q0 3.500 14 3.500t14-3.500v-4h-28Z" fill="#c98f4f"/><ellipse cx="1" cy="-14" rx="14" ry="4" fill="#e6b673"/>
  ${[[-5, -14.500], [3, -13], [8, -15.500], [-1, -16.500]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.200" fill="#5a3a2a"/>`).join('')}`;
const CROISSANT = `<path d="M-20-3q2-13 20-14q18 1 20 14q-5 3-10 0q-5 4-10 0q-5 4-10 0q-5 3-10 0Z" fill="#e0a95c"/>
  <path d="M-9-15q-3 6-1 12M0-17v14M9-15q3 6 1 12" stroke="#b97f3a" stroke-width="1.400" stroke-linecap="round"/>
  <path d="M-14-9q6-6 14-7" stroke="#f6d59b" stroke-width="1.800" stroke-linecap="round" opacity=".8"/>`;
const ROLL = `<path d="M-16-2q0 3 16 3t16-3v-9h-32Z" fill="#c98f4f"/><ellipse cx="0" cy="-11" rx="16" ry="5" fill="#e0ab66"/>
  <path d="M1-11q4-2 6 0q1 3-5 4q-8 0-8-4.500q1-5 9-5q9 .500 9 5" stroke="#a36a34" stroke-width="1.400" stroke-linecap="round"/>
  <path d="M-11-13q5-3 9-1q4 2 9-1" stroke="#fffaf0" stroke-width="2" stroke-linecap="round" opacity=".9"/>`;
const MUFFIN = `<path d="M-12 0h24l3-14h-30Z" fill="#f2c4cc"/><path d="M-7 0-8-14M0 0v-14M7 0l1-14" stroke="#e3a7b2" stroke-width="1.200"/>
  <path d="M-17-13q0-15 17-15t17 15q-17 3-34 0Z" fill="#d9a76a"/>
  ${[[-8, -19], [2, -23], [9, -17], [-2, -16], [6, -25]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.600" fill="#5b6ea8"/>`).join('')}`;
const JAM_TART = `<path d="M-16-3q0 4 16 4t16-4v-3h-32Z" fill="#c98f4f"/><ellipse cx="0" cy="-6" rx="16" ry="4.600" fill="#e0ab66"/>
  <ellipse cx="0" cy="-6.500" rx="10.500" ry="2.800" fill="#d9574c"/><circle cx="-3" cy="-7.200" r="1" fill="#fff" opacity=".6"/>`;
const DONUT = `<ellipse cx="0" cy="-8" rx="16" ry="8" fill="#d9a064"/><path d="M-14-10q0-6 14-6t14 6q-3 4-6 2q-4 3-8 0q-4 3-8 0q-3 2-6-2Z" fill="#f2b5c2"/>
  <ellipse cx="0" cy="-11" rx="4" ry="1.800" fill="#b97f3a"/>
  <path d="M-8-13l2-1M5-14l2 1M-3-9l1.500 1M9-10l1-1.500" stroke="#fffaf0" stroke-width="1.300" stroke-linecap="round"/>`;
const CUPCAKE = `<path d="M-10 0-12-12h24l-2 12Z" fill="#b6a8c5"/><path d="M-5 0-6-12M0 0v-12M5 0l1-12" stroke="#9f90b0" stroke-width="1.100"/>
  <ellipse cx="0" cy="-14" rx="14" ry="5" fill="#fbe8ec"/><ellipse cx="0" cy="-19" rx="10" ry="4.400" fill="#f9dfe5"/><ellipse cx="0" cy="-23.500" rx="6" ry="3.400" fill="#fbe8ec"/>
  <circle cx="1" cy="-28" r="3" fill="#d9574c"/>`;
const PIE = `<path d="M-18 0h36v-7h-36Z" fill="#c98f4f"/><path d="M-18-7h36L2-17Z" fill="#e08a3c"/><path d="M-18-9.500h36V-7h-36Z" fill="#e0ab66"/>
  <ellipse cx="1" cy="-11.500" rx="5" ry="2.800" fill="#fffaf0"/><ellipse cx="1.500" cy="-13.500" rx="2.600" ry="1.600" fill="#fffaf0"/>`;
const SPECULOOS = `<path d="M-16-4h24v4h-24Z" fill="#a85f2c"/><path d="M-16-4 8-4 14-9-10-9Z" fill="#c8783a"/>
  <path d="M-9-6.500h15" stroke="#a85f2c" stroke-width=".900" stroke-dasharray="2 1.500"/>
  <path d="M-12-8.500h24v3.500h-24Z" fill="#a85f2c"/><path d="M-12-8.500 12-8.500 17-13-7-13Z" fill="#d08544"/>
  <path d="M-5-10.800h15" stroke="#a85f2c" stroke-width=".900" stroke-dasharray="2 1.500"/>`;

const treat = (name, base, art) => ({ name, base, art });
// The sweet treat changes every day, from a list that follows the season.
export const TREATS = {
  autumn: [
    treat('a cinnamon roll', 'paper', ROLL),
    treat('a slice of pumpkin pie', 'plate', PIE),
    treat('an apple tart', 'stand', fruitTart(APPLES)),
    treat('speculoos biscuits', 'plate', SPECULOOS),
    treat('a blueberry muffin', 'paper', MUFFIN),
  ],
  winter: [
    treat('a Belgian waffle', 'plate', waffle(SUGAR)),
    treat('a slice of chocolate cake', 'plate', cakeSlice({ sponge: '#7d533a', side: '#5e3d2c', top: '#4f3324', face: '#5e3d2c', cream: '#e9d3b8', fruit: '<circle cx="4" cy="-24" r="3" fill="#d9574c"/>' })),
    treat('cookies', 'plate', COOKIES),
    treat('a donut', 'stand', DONUT),
    treat('a cinnamon roll', 'paper', ROLL),
  ],
  spring: [
    treat('a slice of strawberry cake', 'plate', cakeSlice({ sponge: '#f0cf8e', side: '#e2bd7d', top: '#f3b5c0', face: '#f6c6ce', fruit: '<circle cx="4" cy="-24" r="3" fill="#d9574c"/><path d="M4-27q1-3 4-3" stroke="#6f8a67" stroke-width="1.200" stroke-linecap="round"/>' })),
    treat('a cupcake', 'stand', CUPCAKE),
    treat('a croissant', 'plate', CROISSANT),
    treat('a jam tart', 'paper', JAM_TART),
    treat('a fruit tart', 'stand', fruitTart(BERRIES)),
  ],
  summer: [
    treat('a fruit tart', 'stand', fruitTart(BERRIES)),
    treat('a slice of lemon cake', 'plate', cakeSlice({ sponge: '#f2d57e', side: '#e2c26a', top: '#fff3c4', face: '#fff7d6', cream: '#fffaf0', fruit: '<circle cx="4" cy="-24" r="3.400" fill="#f1c84b"/><circle cx="4" cy="-24" r="2.200" fill="#fbe7a1"/>' })),
    treat('a waffle with strawberries', 'plate', waffle(STRAWBERRIES)),
    treat('a blueberry muffin', 'paper', MUFFIN),
    treat('a donut', 'stand', DONUT),
  ],
};
const BASES = {
  plate: (art) => `<ellipse cx="0" cy="1.500" rx="32" ry="4.500" fill="#3a2f3a" opacity=".18"/>
    <ellipse cx="0" cy="0" rx="31" ry="6" fill="#d9d2c4"/><ellipse cx="0" cy="-1.500" rx="31" ry="5.600" fill="#fbf7ee"/><ellipse cx="0" cy="-1.600" rx="21" ry="3.400" fill="#f1ebdd"/>
    <g transform="translate(0 -2)"><g class="food-top">${art}</g></g>`,
  paper: (art) => `<ellipse cx="0" cy="1.500" rx="30" ry="4.500" fill="#3a2f3a" opacity=".18"/>
    <path d="M-31 0 1 7 33-1 2-8Z" fill="#efe2c6"/><path d="M-31 0 1 7 33-1" stroke="#d9c7a5" stroke-width="1"/>
    <g class="food-top">${art}</g>`,
  stand: (art) => `<ellipse cx="0" cy="1.500" rx="22" ry="4.500" fill="#3a2f3a" opacity=".18"/>
    <ellipse cx="0" cy="0" rx="12" ry="3" fill="#cdbfd6"/><path d="M-3-1v-9h6v9Z" fill="#d8cce2"/>
    <ellipse cx="0" cy="-10" rx="28" ry="5.500" fill="#b6a8c5"/><ellipse cx="0" cy="-11.500" rx="28" ry="5" fill="#e6dcef"/>
    <g transform="translate(0 -12)"><g class="food-top">${art}</g></g>`,
};

function thing(go, label, hit, drawing) {
  const [x, y, w, h] = hit;
  return `<g class="thing" data-go="${go}" role="button" tabindex="0" aria-label="${label}">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="transparent"/>${drawing}</g>`;
}

function tag(text, x, y, line) {
  return `<path class="tag-line" d="${line}"/><text class="tag" x="${x}" y="${y}">${text}</text>`;
}

function curtain(side) {
  const flip = side === 'right' ? ' transform="translate(480 0) scale(-1 1)"' : '';
  return `<g${flip}>
    <path d="${CURTAIN}" fill="#3a3044" opacity=".08" transform="translate(5 4)" filter="url(#room-soft)"/>
    <path d="${CURTAIN}" fill="#fffdf8" opacity=".8"/>
    <path d="${CURTAIN}" fill="url(#room-lace)"/>
    <path d="M34 34c-2 150-4 280-8 350 2 100 4 190 4 280M56 34c-4 140-10 270-18 350 8 90 12 180 14 280" stroke="#d9d2c5" stroke-width="1.600" stroke-linecap="round" opacity=".7"/>
    <path class="lace-edge" d="M88 36C84 170 74 300 52 384 64 470 72 570 74 662" stroke="#fffdf8" stroke-width="5" stroke-dasharray=".1 7" stroke-linecap="round"/>
    <path class="lace-edge" d="M20 664H74" stroke="#fffdf8" stroke-width="6" stroke-dasharray=".1 7.600" stroke-linecap="round"/>
    <path d="M18 34h70v9q-9 4-17.500 0-9 4-17.500 0-9 4-17.500 0-9 4-17.500 0Z" fill="#fffdf8"/>
    <path d="M18 378q18 9 36 3l-1 10q-17 7-35-2Z" fill="#fffdf8"/><path d="M52 384q8-6 12 0-4 5-12 0Zm0 0q7 7 3 13-6-4-3-13Z" fill="#f3eee3"/>
  </g>`;
}

function lamp() {
  return thing('lamp', 'Switch the lamp', [14, 622, 124, 232], `
    <path d="M26 840Q4 848-12 872Q-34 902-400 912" stroke="#4f475c" stroke-width="2.200" fill="none" stroke-linecap="round"/>
    <ellipse cx="54" cy="844" rx="36" ry="7.500" fill="#3a3044" opacity=".16"/>
    <ellipse cx="54" cy="840" rx="31" ry="8" fill="#4f475c"/><ellipse cx="54" cy="837" rx="31" ry="7.500" fill="#665c76"/>
    <ellipse cx="54" cy="835.500" rx="24" ry="5" fill="#7a6f8b"/><path d="M32 834q8-4 20-4" stroke="#b9aecb" stroke-width="1.600" fill="none" stroke-linecap="round" opacity=".7"/>
    <circle cx="73" cy="838" r="2.400" fill="#d8cfe2"/>
    <path d="M54 834V734Q54 698 92 672" stroke="#4f475c" stroke-width="6" fill="none" stroke-linecap="round"/>
    <path d="M52 828V736Q52 702 88 674" stroke="#8a7f9c" stroke-width="1.400" fill="none" stroke-linecap="round" opacity=".8"/>
    <circle cx="54" cy="736" r="5.500" fill="#665c76"/><circle cx="54" cy="736" r="2" fill="#b9aecb"/>
    <g transform="translate(100 666) rotate(-30)">
      <path d="M-9-33h18v-7h-18Z" fill="#4f475c"/>
      <path d="M-30 3-13-34H13L30 3Z" fill="#8d7aa0"/>
      <path d="M-25 0-10.500-31h5L-18 0Z" fill="#b3a3c6" opacity=".75"/>
      <path d="M13-34 30 3H14L4-34Z" fill="#75648a" opacity=".65"/>
      <ellipse cx="0" cy="3" rx="30" ry="6.500" fill="#5c4f6c"/>
      <ellipse class="lamp-bulb" cx="0" cy="4" rx="24" ry="4.600"/>
    </g>`);
}

function steam() {
  return `<path class="ambient-steam" style="--motion-delay:-.4s" d="M-6-46c-6-5 5-9 0-15" stroke="#fff7e8" stroke-width="2" stroke-linecap="round" opacity=".55"/>
    <path class="ambient-steam ambient-steam-middle" style="--motion-delay:-2.1s" d="M5-45c6-5-4-9 1-15" stroke="#fff7e8" stroke-width="1.600" stroke-linecap="round" opacity=".45"/>`;
}

function cup(design) {
  const rim = design.pattern === 'dip' || design.pattern === 'speckle' ? design.glaze : design.clay;
  const specks = SPECKS.map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".900" fill="#6f6480" opacity=".3"/>`).join('');
  const light = design.pattern === 'speckle' ? SPECKS.map(([x, y]) => `<circle cx="${x + 3}" cy="${y + 2}" r=".900" fill="#fbf6ee" opacity=".7"/>`).join('') : '';
  return thing('ask', 'Bloom chat', [72, 852, 96, 104], `
    <ellipse class="cast" cx="150" cy="953" rx="34" ry="5" fill="#2a2030"/>
    <g transform="translate(110 950) scale(1.600)">
      <ellipse cx="0" cy="1.500" rx="30" ry="4.500" fill="#3a2f3a" opacity=".18"/>
      <g class="cup-lift">
        <path d="M20-34c13-2 14 20 1 21l-.500-5c6-.500 6-10 0-11Z" fill="${design.glaze}"/>
        <clipPath id="room-cup-clip"><path d="${MUG}"/></clipPath>
        <path d="${MUG}" fill="${design.clay}"/>
        <g clip-path="url(#room-cup-clip)">
          <g fill="${design.glaze}">${GLAZE[design.pattern]}</g>${specks}${light}
          <path d="M9-44h24v50H9Z" fill="#3a2f3a" opacity=".07"/>
        </g>
        <path d="M-15-34q-1 14 1 26" stroke="#fff" stroke-width="2.200" stroke-linecap="round" opacity=".4"/>
        <ellipse cx="0" cy="-40" rx="21" ry="4" fill="${rim}"/><ellipse cx="0" cy="-40" rx="21" ry="4" fill="#fff" opacity=".3"/>
        <ellipse cx="0" cy="-39.600" rx="17" ry="2.800" fill="var(--drink, #95755f)"/>
        <g class="tea-only"><path d="M-14-40q-7 7-7 19" stroke="#efe6d4" stroke-width="1.100"/><path d="M-26-22h10l.800 11h-11.600Z" fill="#fffaf0"/><path d="M-24-17h6" stroke="#b6a8c5" stroke-width="1.300"/></g>
        ${steam()}
      </g>
    </g>`);
}

function book() {
  return thing('log', 'Your log', [176, 928, 164, 74], `
    <ellipse class="cast" cx="296" cy="996" rx="46" ry="5" fill="#2a2030"/>
    <g transform="translate(258 990) scale(1.350)">
      <ellipse cx="0" cy="1.500" rx="60" ry="6" fill="#3a2f3a" opacity=".18"/>
      <path d="M-58-27Q-29-35 0-25Q29-35 58-27L60 3Q29-5 0 5Q-29-5-60 3Z" fill="#8d7aa0"/>
      <path d="M-54-30Q-27-37 0-28Q27-37 54-30L55 0Q27-7 0 2Q-27-7-55 0Z" fill="#fff5e3"/>
      <path d="M-46-22q18-5 38 1M-46-15q18-5 38 1M-46-8q12-3 26 0" stroke="#c9bdd2" stroke-width="1.600" stroke-linecap="round"/>
      <g class="book-page"><g class="page-breath">
        <path d="M0-28Q27-37 54-30L55 0Q27-7 0 2Z" fill="#fff9ec"/>
        <path d="M14-22q14-4 30-1M14-14q14-4 30-1M14-6q10-3 22-1" stroke="#c9bdd2" stroke-width="1.600" stroke-linecap="round"/>
        <path d="m6-23 2 2 3.500-4.500m-5.500 12.500 2 2 3.500-4.500" stroke="#8d7aa0" stroke-width="1.400" stroke-linecap="round" stroke-linejoin="round"/>
      </g></g>
      <path d="M-2-28h4v30h-4Z" fill="#e8dcc6" opacity=".7"/>
      <path d="M4-29h5l1 36-3.500-3-3.500 4Z" fill="#e39a5c"/>
    </g>`);
}

function sweet(item) {
  return thing('food', `Recipes — today ${item.name}`, [340, 890, 120, 88], `
    <ellipse class="cast" cx="428" cy="966" rx="34" ry="5" fill="#2a2030"/>
    <g transform="translate(400 962) scale(1.750)">${BASES[item.base](item.art)}</g>`);
}

function plant() {
  return thing('cycle', 'Cycle', [374, 672, 84, 176], `
    <ellipse class="cast" cx="444" cy="842" rx="30" ry="5" fill="#2a2030"/>
    <g class="scene-plant" transform="translate(416 838) scale(1.450)">${plantDrawing(plantStage())}</g>`);
}

function penHolder() {
  return thing('settings', 'Settings', [212, 774, 56, 72], `
    <ellipse class="cast" cx="266" cy="845" rx="22" ry="4" fill="#2a2030"/>
    <g transform="translate(240 842) scale(1.450)">
      <ellipse cx="0" cy="1.500" rx="20" ry="4" fill="#3a2f3a" opacity=".18"/>
      <ellipse cx="0" cy="-32" rx="15" ry="3.400" fill="#f0b07e"/><ellipse cx="0" cy="-31.600" rx="12.500" ry="2.400" fill="#9c5a33"/>
      <g class="pens">
        <g transform="translate(-6 -30) rotate(-12)"><path d="M-2.500 0v-34h5V0Z" fill="#e7b75f"/><path d="M-2.500-34 0-41l2.500 7Z" fill="#f1dcb4"/><path d="M-.800-39 0-41l.800 2Z" fill="#5c4f6c"/></g>
        <g transform="translate(9 -30) rotate(14)"><path d="M-3 0v-30h6V0Z" fill="#f6e7c4"/><path d="M-3-6h3M-3-12h2M-3-18h3M-3-24h2" stroke="#c9a86a" stroke-width=".800"/></g>
        <g transform="translate(2 -30) rotate(3)"><path d="M-2.200 0v-38h4.400V0Z" fill="#5c4f6c"/><path d="M-2.200-38h4.400v-3q0-2-2.200-2t-2.200 2Z" fill="#8d7aa0"/><path d="M2.200-35h1.200v10H2.200Z" fill="#b6a8c5"/></g>
      </g>
      <path d="M-15-32h30v29q0 3-3 3h-24q-3 0-3-3Z" fill="#e39a5c"/>
      <path d="M-15-20q5-4 10 0t10 0t10 0v5q-5-4-10 0t-10 0t-10 0Z" fill="#fbf4e6"/>
      <path d="M6-32h9v29q0 3-3 3h-6Z" fill="#3a2f3a" opacity=".08"/>
      <path d="M-15-32a15 3.400 0 0 0 30 0Z" fill="#f0b07e"/>
    </g>`);
}

function frame() {
  return `<path d="${OUTER}" fill="#3a3044" opacity=".14" transform="translate(5 6)" filter="url(#room-soft)"/>
    <path fill-rule="evenodd" d="${OUTER}${PANE}" fill="url(#room-oak)"/>
    <path d="M17 40v600M23 60v560M29 36v610M451 40v600M457 70v540M463 36v610" stroke="#7c5430" stroke-opacity=".16" stroke-width="1.400" stroke-linecap="round"/>
    <path d="M44 13h390M70 19h340M40 25h400M44 660h390M70 667h340M40 673h400" stroke="#7c5430" stroke-opacity=".16" stroke-width="1.400" stroke-linecap="round"/>
    <path d="M12 8 34 30M468 8 446 30M12 678 34 654M468 678 446 654" stroke="#7c5430" stroke-opacity=".35" stroke-width="1.200"/>
    <path d="${PANE}" stroke="#8a5f38" stroke-opacity=".7" stroke-width="3"/>
    <path d="M36 652V32H444" stroke="#3a2f3a" stroke-opacity=".18" stroke-width="5" fill="none"/>
    <path d="M14 670V16Q14 10 20 10H460" stroke="#f0d2aa" stroke-opacity=".55" stroke-width="2" fill="none"/>
    <rect x="453" y="326" width="8" height="40" rx="4" fill="#d8b877"/><rect x="455" y="330" width="3" height="20" rx="1.500" fill="#f0dca8"/>`;
}

export function front(cupDesign, treatItem) {
  return `<svg class="cozy-room" viewBox="0 0 480 1040" fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="room-oak" x1="12" y1="8" x2="468" y2="678" gradientUnits="userSpaceOnUse">
        <stop stop-color="#cda06f"/><stop offset=".5" stop-color="#b98752"/><stop offset="1" stop-color="#a06f3f"/>
      </linearGradient>
      <linearGradient id="room-table" x1="0" y1="776" x2="0" y2="1040" gradientUnits="userSpaceOnUse">
        <stop stop-color="#d2b08a"/><stop offset="1" stop-color="#b8905f"/>
      </linearGradient>
      <linearGradient id="room-beam" x1="100" y1="666" x2="250" y2="910" gradientUnits="userSpaceOnUse">
        <stop stop-color="#ffe9a8" stop-opacity=".75"/><stop offset="1" stop-color="#ffe9a8" stop-opacity="0"/>
      </linearGradient>
      <radialGradient id="room-pool"><stop stop-color="#ffe7a0" stop-opacity=".85"/><stop offset="1" stop-color="#ffe7a0" stop-opacity="0"/></radialGradient>
      <radialGradient id="room-glow"><stop stop-color="#fff0b8" stop-opacity=".8"/><stop offset="1" stop-color="#fff0b8" stop-opacity="0"/></radialGradient>
      <radialGradient id="room-lit"><stop stop-color="#000"/><stop offset=".55" stop-color="#000" stop-opacity=".7"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
      <radialGradient id="room-corner" cx=".5" cy=".42" r=".75" gradientUnits="userSpaceOnUse" gradientTransform="scale(480 1040)"><stop offset=".55" stop-color="#3a3044" stop-opacity="0"/><stop offset="1" stop-color="#3a3044" stop-opacity=".16"/></radialGradient>
      <pattern id="room-lace" width="12" height="12" patternUnits="userSpaceOnUse">
        <circle cx="6" cy="6" r="2.300" stroke="#cfc8ba" stroke-width=".8"/><circle cx="6" cy="6" r=".8" fill="#cfc8ba"/>
        <circle cx="0" cy="0" r="1" fill="#d9d2c5"/><circle cx="12" cy="0" r="1" fill="#d9d2c5"/><circle cx="0" cy="12" r="1" fill="#d9d2c5"/><circle cx="12" cy="12" r="1" fill="#d9d2c5"/>
      </pattern>
      <filter id="room-soft" x="-30%" y="-10%" width="160%" height="120%"><feGaussianBlur stdDeviation="8"/></filter>
      <clipPath id="room-glass"><path d="${PANE}"/></clipPath>
      <mask id="room-wall-mask"><rect x="-2000" y="-1000" width="4480" height="2840" fill="#fff"/><path d="${OUTER}" fill="#000" transform="${WINDOW}"/></mask>
      <mask id="room-dim-mask"><rect x="-2000" y="-1000" width="4480" height="2840" fill="#fff"/><path d="${PANE}" fill="#000" transform="${WINDOW}"/>
        <path d="${CURTAIN}" fill="#fff"/><path d="${CURTAIN}" fill="#fff" transform="translate(480 0) scale(-1 1)"/></mask>
      <mask id="room-lit-mask"><rect x="-2000" y="-1000" width="4480" height="2840" fill="#fff"/><path d="${PANE}" fill="#000" transform="${WINDOW}"/>
        <path d="${CURTAIN}" fill="#fff"/><path d="${CURTAIN}" fill="#fff" transform="translate(480 0) scale(-1 1)"/>
        <ellipse cx="210" cy="860" rx="330" ry="300" fill="url(#room-lit)"/></mask>
    </defs>

    <g mask="url(#room-wall-mask)">
      <rect x="-2000" y="-1000" width="4480" height="2840" fill="var(--room-wall)"/>
      <rect x="-2000" y="-1000" width="4480" height="2840" fill="url(#room-corner)"/>
      <circle class="lamp-wash" cx="108" cy="706" r="210" fill="url(#room-pool)"/>
    </g>
    <g transform="${WINDOW}">
      <g clip-path="url(#room-glass)">
        <path d="M318 30 178 654h34L352 30Zm64 0L242 654h12L394 30Z" fill="#fff9eb" opacity=".06"/>
        ${EVENT_ART}
      </g>
      ${frame()}
    </g>
    <path d="M28 664h424v10H28Z" fill="#3a3044" opacity=".1" filter="url(#room-soft)"/>
    <path d="M24 650h432v16q0 5-5 5H29q-5 0-5-5Z" fill="#c4935f"/>
    <path d="M24 650h432" stroke="#f0d2aa" stroke-opacity=".7" stroke-width="2"/><path d="M24 666h432" stroke="#7c5430" stroke-opacity=".4" stroke-width="1.400"/>
    <path d="M60 657h120M230 660h190" stroke="#7c5430" stroke-opacity=".16" stroke-width="1.400" stroke-linecap="round"/>

    <path d="M12 31h456" stroke="#b98752" stroke-width="4.500" stroke-linecap="round"/>
    <circle cx="12" cy="31" r="5" fill="#cda06f"/><circle cx="468" cy="31" r="5" fill="#cda06f"/>
    ${curtain('left')}${curtain('right')}

    <path d="M-2000 746h4480v32h-4480Z" fill="#3a3044" opacity=".07"/>
    <path d="M-2000 776h4480v1064h-4480Z" fill="url(#room-table)"/>
    <path d="M-2000 776h4480" stroke="#f0d2aa" stroke-opacity=".7" stroke-width="2.500"/><path d="M-2000 779h4480" stroke="#7a5f48" stroke-opacity=".14" stroke-width="2"/>
    <path d="M104 778 56 1040M240 778l-4 262M376 778l48 262" stroke="#7a5f48" stroke-opacity=".16" stroke-width="1.600"/>
    <path d="M18 806q60-5 96 0M270 800q50-4 86 1M146 866q44-5 90 0M392 880q30-3 60 1M24 946q30-4 62 0M250 1030q60-4 110 0M430 950q20-3 36 0" stroke="#7a5f48" stroke-opacity=".1" stroke-width="1.800" stroke-linecap="round" fill="none"/>

    <g class="sun-patch">
      <path d="M130 780H350L440 1040H40Z" fill="#fff3c9" opacity=".13" filter="url(#room-soft)"/>
    </g>
    <ellipse class="lamp-pool" cx="238" cy="915" rx="178" ry="56" fill="url(#room-pool)"/>
    ${lamp()}
    ${penHolder()}
    ${plant()}
    ${cup(cupDesign)}
    ${book()}
    ${sweet(treatItem)}

    <rect class="room-dim dim-off" x="-2000" y="-1000" width="4480" height="2840" fill="#141a33" mask="url(#room-dim-mask)"/>
    <rect class="room-dim dim-on" x="-2000" y="-1000" width="4480" height="2840" fill="#141a33" mask="url(#room-lit-mask)"/>
    <path class="lamp-cone" d="M76 682 126 652 400 915H112Z" fill="url(#room-beam)" filter="url(#room-soft)"/>
    <circle class="lamp-glow" cx="104" cy="670" r="66" fill="url(#room-glow)"/>
    <g class="moth" transform="translate(106 674)"><g class="moth-orbit"><g class="moth-body">
      <path d="M0 0l-4-3.500v7Zm0 0 4-3.500v7Z" fill="#efe4cf"/><circle r="1" fill="#8a7461"/>
    </g></g></g>

    ${tag('light', 78, 796, 'M74 790q-10-6-14-18')}
    ${tag('cycle', 388, 700, 'M404 704q6 8 8 18')}
    ${tag('chat', 152, 884, 'M150 878q-8 0-14 8')}
    ${tag('log', 312, 936, 'M310 930q-6 0-10 8')}
    ${tag('recipes', 340, 894, 'M372 898q6 2 8 8')}
    ${tag('settings', 266, 776, 'M264 770q-6 0-10 8')}
  </svg>`;
}
