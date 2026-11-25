// The drawing of the room in front of the window: wall, wooden frame, lace curtains, the table
// and the objects on it. Coordinates are in a 480 x 1040 view; the window art is scaled into it.
import { plantDrawing, plantStage } from './plant.js';
import { EVENT_ART } from './room-events.js';

export const PANE = 'M34 30H446V654H34Z';
const OUTER = 'M20 8H460Q468 8 468 16V670Q468 678 460 678H20Q12 678 12 670V16Q12 8 20 8Z';
const WINDOW = 'translate(24 40) scale(.9)';
const CURTAIN = 'M18 34H88C84 170 74 300 52 384 64 470 72 570 74 664H18Z';

export const CUPS = [
  { shape: 'cup', body: '#fbf4e6', accent: '#b6a8c5', mark: 'band' },
  { shape: 'mug', body: '#9db5a4', accent: '#4f6a5c', mark: 'speckle' },
  { shape: 'cup', body: '#d98e6c', accent: '#fff3e0', mark: 'dots' },
  { shape: 'mug', body: '#f6efe2', accent: '#7f95b8', mark: 'stripes' },
  { shape: 'mug', body: '#efc66b', accent: '#fffaf0', mark: 'dip' },
  { shape: 'cup', body: '#8fa5c4', accent: '#fbf4e6', mark: 'rim' },
];

export const PASTRIES = [
  { name: 'croissant', art: `<path d="M-27-5q3-17 27-19 24 2 27 19-6 6-13 1-7 6-14 1-7 5-14-1-7 5-13-1Z" fill="#e0a95c"/>
    <path d="M-14-21q-4 8-1 16m8-19q-1 9 0 18m8-18q4 8 1 17m7-13q5 5 4 11" stroke="#b97f3a" stroke-width="1.800" stroke-linecap="round" fill="none"/>
    <path d="M-20-12q8-9 22-9" stroke="#f6d59b" stroke-width="2" stroke-linecap="round" fill="none" opacity=".8"/>` },
  { name: 'cupcake', art: `<path d="M-14-2-17-19h34l-3 17Z" fill="#c98a6b"/><path d="M-10-19l2 17m4-17 1 17m5-17-1 17m6-17-2 17" stroke="#a96d50" stroke-width="1.400"/>
    <ellipse cx="0" cy="-21" rx="18" ry="7" fill="#f6d5dc"/><ellipse cx="0" cy="-28" rx="13" ry="6" fill="#f9dfe5"/><ellipse cx="0" cy="-34" rx="8" ry="4.600" fill="#fbe8ec"/>
    <path d="M-12-22q6 3 14 2" stroke="#fff" stroke-width="1.600" stroke-linecap="round" fill="none" opacity=".7"/>
    <circle cx="1" cy="-40" r="4.200" fill="#d9574c"/><path d="M1-44q2-5 6-6" stroke="#6f8a67" stroke-width="1.400" fill="none" stroke-linecap="round"/>` },
  { name: 'brownie', art: `<path d="M-2-12h30v12h-30Z" fill="#4f3324"/><path d="M-2-12 5-20h30l-7 8Z" fill="#6f4832"/><path d="M28-12l7-8v12l-7 8Z" fill="#3e281c"/>
    <path d="M-24-14h30v13h-30Z" fill="#5e3d2c"/><path d="M-24-14-17-23h30l-7 9Z" fill="#7d533a"/><path d="M6-14l7-9v13l-7 9Z" fill="#48301f"/>
    <path d="M-14-18q5-2 9 0m3-3q5-1 8 1" stroke="#9c6f52" stroke-width="1.200" stroke-linecap="round" fill="none"/>
    <circle cx="-9" cy="-20" r=".9" fill="#fff8ea"/><circle cx="0" cy="-17" r=".9" fill="#fff8ea"/><circle cx="6" cy="-21" r=".9" fill="#fff8ea"/>` },
  { name: 'fruit tart', art: `<path d="M-28-9q0 9 28 9t28-9v-3h-56Z" fill="#c98f4f"/><ellipse cx="0" cy="-12" rx="28" ry="8" fill="#e0ab66"/>
    <path d="M-26-12q26 10 52 0" stroke="#c98f4f" stroke-width="1.400" stroke-dasharray="3 3" fill="none"/>
    <ellipse cx="0" cy="-13" rx="22" ry="5.600" fill="#f6e2a8"/>
    <circle cx="-11" cy="-14" r="4.200" fill="#d9574c"/><circle cx="-2" cy="-16" r="3.600" fill="#5b6ea8"/><circle cx="6" cy="-12.500" r="4.200" fill="#d9574c"/><circle cx="14" cy="-15" r="3.200" fill="#5b6ea8"/>
    <ellipse cx="-4" cy="-10.500" rx="4.500" ry="2.600" fill="#a9c97a"/><circle cx="-12.500" cy="-15.500" r="1" fill="#fff" opacity=".7"/>` },
  { name: 'cinnamon roll', art: `<path d="M-23-9q0 9 23 9t23-9v-5h-46Z" fill="#c98f4f"/><ellipse cx="0" cy="-14" rx="23" ry="10" fill="#e0ab66"/>
    <path d="M0-14q5-3 9 0 3 5-6 7-13 0-13-7 2-8 15-8 15 1 14 9" stroke="#a36a34" stroke-width="1.800" stroke-linecap="round" fill="none"/>
    <path d="M-15-16q6-7 16-6 12 0 15 6-2 3-6 1-3 4-8 1-5 4-9 0-5 2-8-2Z" fill="#fffaf0" opacity=".9"/>` },
  { name: 'macarons', art: `<g><ellipse cx="-14" cy="-6" rx="13" ry="5" fill="#e9a9b7"/><path d="M-27-10h26v4h-26Z" fill="#fff3e0"/><ellipse cx="-14" cy="-11" rx="13" ry="5.500" fill="#f2bcc7"/></g>
    <g><ellipse cx="13" cy="-6" rx="13" ry="5" fill="#a9c9a0"/><path d="M0-10h26v4h-26Z" fill="#fff3e0"/><ellipse cx="13" cy="-11" rx="13" ry="5.500" fill="#bfd8b6"/></g>
    <g><ellipse cx="0" cy="-18" rx="13" ry="5" fill="#c9b7dd"/><path d="M-13-22h26v4h-26Z" fill="#fff3e0"/><ellipse cx="0" cy="-23" rx="13" ry="5.500" fill="#d8c9e8"/></g>` },
];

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
    <path d="M26 840Q4 848-12 872" stroke="#4f475c" stroke-width="2.200" fill="none" stroke-linecap="round"/>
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

function mark(design, top) {
  const { accent } = design;
  if (design.mark === 'band') return `<path d="M60 ${top + 21}q45 10 90 0v8q-45 10-90 0Z" fill="${accent}"/>`;
  if (design.mark === 'dots') return [[82, 8], [100, 14], [118, 8], [91, 24], [109, 26], [127, 22], [82, 36], [118, 38]].map(([x, y]) => `<circle cx="${x}" cy="${top + y}" r="3" fill="${accent}"/>`).join('');
  if (design.mark === 'stripes') return [10, 20, 30].map((y) => `<path d="M60 ${top + y}q45 8 90 0" stroke="${accent}" stroke-width="3" fill="none"/>`).join('');
  if (design.mark === 'speckle') return [[80, 9], [94, 20], [88, 33], [104, 12], [112, 28], [122, 16], [128, 34], [100, 38], [117, 42], [84, 44]].map(([x, y]) => `<circle cx="${x}" cy="${top + y}" r="1.300" fill="${accent}" opacity=".7"/>`).join('');
  if (design.mark === 'dip') return `<path d="M60 ${top + 26}q45 9 90 0v40H60Z" fill="${accent}"/>`;
  return `<path d="M60 ${top + 8}q45 9 90 0" stroke="${accent}" stroke-width="2.600" fill="none"/><path d="M99 ${top + 24}q3-5 6 0 3-5 6 0-1 5-6 9-5-4-6-9Z" fill="${accent}"/>`;
}

function steam(lift) {
  return `<g transform="translate(0 ${lift})">
    <path class="ambient-steam" style="--motion-delay:-.4s" d="M93 384c-12-9 10-17 0-28" stroke="#fff7e8" stroke-width="2.500" stroke-linecap="round" opacity=".5"/>
    <path class="ambient-steam ambient-steam-middle" style="--motion-delay:-2.1s" d="M106 382c12-8-8-18 2-29" stroke="#fff7e8" stroke-width="2" stroke-linecap="round" opacity=".45"/>
    <path class="ambient-steam ambient-steam-back" style="--motion-delay:-3.7s" d="M118 384c-10-7 9-14 1-24" stroke="#fff7e8" stroke-width="1.600" stroke-linecap="round" opacity=".35"/>
  </g>`;
}

function cupBody(design) {
  const tall = design.shape === 'mug';
  const top = tall ? 378 : 395;
  const shape = tall ? 'M76 378h58v52q0 9-9 9H85q-9 0-9-9Z' : 'M70 395h70l-5 33q-1 11-14 11H89q-13 0-14-11Z';
  const handle = tall ? 'M133 392h8c21 0 21 31 0 31h-8v-7h7c10 0 10-17 0-17h-7Z' : 'M137 401h9c24 0 24 29 1 29h-9v-8h8c13 0 13-13 0-13h-9Z';
  const rim = tall ? 29 : 35;
  return `<path d="${handle}" fill="${design.body}"/><path d="${handle}" fill="#3a3044" opacity=".08"/>
    <clipPath id="room-cup-clip"><path d="${shape}"/></clipPath>
    <path d="${shape}" fill="${design.body}"/>
    <g clip-path="url(#room-cup-clip)">${mark(design, top)}<path d="M122 ${top}h30v50h-38Z" fill="#3a3044" opacity=".1"/></g>
    <path d="M${tall ? 83 : 79} ${top + 8}q-1 14 3 26" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none" opacity=".55"/>
    <ellipse cx="105" cy="${top}" rx="${rim}" ry="${tall ? 6 : 7}" fill="${design.body}"/><ellipse cx="105" cy="${top}" rx="${rim}" ry="${tall ? 6 : 7}" fill="#fff" opacity=".35"/>
    <ellipse cx="105" cy="${top + 0.5}" rx="${rim - 5}" ry="${tall ? 4 : 4.6}" fill="var(--drink, #95755f)"/>
    <path d="M${105 - rim + 9} ${top}q10-3 20-2.500" stroke="#fff" stroke-width="1.400" stroke-linecap="round" fill="none" opacity=".35"/>
    <g class="tea-only"><path d="M${105 - rim + 6} ${top - 1}q-8 10-6 22" stroke="#efe6d4" stroke-width="1.200" fill="none"/><path d="M${105 - rim - 8} ${top + 19}h11l1 12h-13Z" fill="#fffaf0"/><path d="M${105 - rim - 6} ${top + 24}h7" stroke="#b6a8c5" stroke-width="1.400"/></g>
    ${steam(tall ? -17 : 0)}`;
}

function cup(design) {
  const base = design.shape === 'mug'
    ? `<ellipse cx="105" cy="441" rx="40" ry="5.600" fill="#b08d6a"/><ellipse cx="105" cy="439.500" rx="40" ry="5.200" fill="#c9a67e"/>`
    : `<ellipse cx="105" cy="439.500" rx="48" ry="6.500" fill="#dccab0"/><ellipse cx="105" cy="438" rx="48" ry="6" fill="#efe2cd"/><ellipse cx="105" cy="438" rx="33" ry="3.600" fill="#e2d2b8"/>
      <path d="M134 441.500q10 1 17-3" stroke="#bdb6aa" stroke-width="1.800" stroke-linecap="round" fill="none"/><ellipse cx="153" cy="437.500" rx="5" ry="2.400" fill="#d2ccc0" transform="rotate(-18 153 437.500)"/>`;
  return thing('ask', 'Bloom chat', [70, 850, 136, 84], `
    <ellipse class="cast" cx="188" cy="930" rx="44" ry="6" fill="#2a2030"/>
    <g transform="translate(136 924) scale(1.200) translate(-105 -441)">
      <ellipse cx="105" cy="443.500" rx="50" ry="6" fill="#3a2f3a" opacity=".2"/>
      ${base}
      <g class="cup-lift">${cupBody(design)}</g>
    </g>`);
}

function book() {
  return thing('log', 'Your log', [166, 916, 196, 84], `
    <ellipse class="cast" cx="338" cy="994" rx="42" ry="5" fill="#2a2030"/>
    <g transform="translate(262 980) rotate(-2) scale(1.300) translate(-287 -443)">
      <path d="M214 444q39-9 73 5 36-14 76-5l-1 5q-38-8-75 6-35-13-72-5Z" fill="#3a2f3a" opacity=".24"/>
      <path d="M218 409q36-11 68 3 31-14 65-5l10 35q-40-8-75 5-37-11-77-4Z" fill="#8f82a3"/>
      <path d="M219 406q35-10 67 4 31-14 63-6l9 35q-38-8-72 6-34-12-74-4Z" fill="#e8dcc6"/>
      <path d="M221 402q34-8 65 5 32-14 62-6l8 34q-37-7-70 7-32-12-71-4Z" fill="#fff5e3"/>
      <path d="M286 407v35l5-2-1-34Z" fill="#e2d4bb"/>
      <path d="M232 411q9-2 18 0m-19 9q18-3 38 3m-37 5q17-2 31 1m-30 7q13-2 24 0" stroke="#c9bdd2" stroke-width="1.800" stroke-linecap="round"/>
      <g class="book-page"><g class="page-breath">
        <path d="M290 407q32-14 58-6l8 34q-37-7-66 7Z" fill="#fff9ec"/>
        <path d="M307 410q13-4 26-2m-15 10q11-3 22-1m-21 9q12-3 22-1" stroke="#c6b7cd" stroke-width="1.800" stroke-linecap="round"/>
        <path d="m307 418 2 2 4-5m-5 12 2 2 4-5" stroke="#8d7aa0" stroke-width="1.500" stroke-linecap="round" stroke-linejoin="round"/>
      </g></g>
      <path d="m292 405 7-2 4 44-5-4-3 6Z" fill="#a08ab4"/>
    </g>
    <path d="M186 1021l46-7" stroke="#3a2f3a" stroke-opacity=".2" stroke-width="5" stroke-linecap="round"/>
    <path d="M186 1018l44-7" stroke="#6f6480" stroke-width="5" stroke-linecap="round"/><path d="M218 1012.900l14-2.300" stroke="#8d7aa0" stroke-width="5.600" stroke-linecap="round"/>
    <path d="M186 1018l-9 1.500" stroke="#d8c48a" stroke-width="2.400" stroke-linecap="round"/><path d="M221 1010l9-1.500" stroke="#d8cfe2" stroke-width="1.200" stroke-linecap="round"/>`);
}

function pastry(item) {
  return thing('food', `Recipes — today a ${item.name}`, [352, 906, 96, 76], `
    <ellipse class="cast" cx="430" cy="974" rx="34" ry="5" fill="#2a2030"/>
    <g transform="translate(398 968)">
      <ellipse cx="0" cy="4" rx="43" ry="6" fill="#3a2f3a" opacity=".2"/>
      <path d="M-40 0q0 8 40 8t40-8Z" fill="#d9d2c4"/><ellipse cx="0" cy="0" rx="40" ry="8" fill="#fbf7ee"/>
      <ellipse cx="0" cy="-.5" rx="30" ry="5.400" fill="#f1ebdd"/>
      <g class="food-top">${item.art}</g>
    </g>`);
}

function plant() {
  return thing('cycle', 'Cycle', [374, 672, 84, 176], `
    <ellipse class="cast" cx="444" cy="842" rx="30" ry="5" fill="#2a2030"/>
    <g class="scene-plant" transform="translate(416 838) scale(1.450)">${plantDrawing(plantStage())}</g>`);
}

function radio() {
  return thing('settings', 'Settings', [4, 940, 92, 84], `
    <ellipse cx="46" cy="1020" rx="38" ry="5" fill="#3a2f3a" opacity=".2"/>
    <path d="M70 974 88 946" stroke="#8a8192" stroke-width="2" stroke-linecap="round"/><circle cx="88" cy="946" r="2.400" fill="#b9aecb"/>
    <rect x="12" y="974" width="68" height="44" rx="9" fill="#a58462"/><rect x="12" y="974" width="68" height="38" rx="9" fill="#bf9d79"/>
    <path d="M18 980q20-4 56 0" stroke="#dcc3a3" stroke-width="1.600" fill="none" stroke-linecap="round" opacity=".7"/>
    <rect x="18" y="983" width="31" height="24" rx="4" fill="#efe6d6"/>
    <path d="M22 988h23m-23 4.500h23m-23 4.500h23m-23 4.500h23" stroke="#c9b9a0" stroke-width="1.400" stroke-linecap="round"/>
    <circle cx="63" cy="991" r="9.500" fill="#fff8ea"/><circle cx="63" cy="991" r="9.500" stroke="#8a6d50" stroke-width="1.600"/>
    <g class="knob"><path d="M63 991l4-6" stroke="#c9605a" stroke-width="1.600" stroke-linecap="round"/><circle cx="63" cy="991" r="1.800" fill="#5c4f6c"/></g>
    <circle cx="57" cy="1008" r="3" fill="#5c4f6c"/><circle cx="69" cy="1008" r="3" fill="#5c4f6c"/>
    <path d="M20 1018v3m52-3v3" stroke="#7a5f48" stroke-width="3" stroke-linecap="round"/>`);
}

function stillLife() {
  return `<ellipse cx="160" cy="817" rx="48" ry="5" fill="#3a2f3a" opacity=".18"/>
    <path d="M116 802h88v13h-88Z" fill="#7f9a8f"/><path d="M116 802h88v3h-88Z" fill="#9db5ab"/><path d="M124 805v10" stroke="#f1e6d2" stroke-width="2"/>
    <path d="M122 790h78v12h-78Z" fill="#c98a6b"/><path d="M122 790h78v3h-78Z" fill="#dba68a"/><path d="M188 793v9" stroke="#f1e6d2" stroke-width="2"/>
    <path d="M138 785q8-7 16 0m10 0q8-7 16 0m-26-1h10" stroke="#5a4a3e" stroke-width="1.600" fill="none" stroke-linecap="round"/>

    <ellipse cx="350" cy="834" rx="30" ry="4.600" fill="#3a2f3a" opacity=".18"/>
    <ellipse cx="373" cy="831" rx="12" ry="3.200" fill="#b89455"/><ellipse cx="373" cy="829.500" rx="12" ry="3" fill="#d8b877"/><ellipse cx="373" cy="829.500" rx="7" ry="1.600" fill="#c4a160"/>
    <path d="M330 802h34v26q0 5-5 5h-24q-5 0-5-5Z" fill="#b9743f"/><path d="M330 802h34v26q0 5-5 5h-24q-5 0-5-5Z" fill="#fff" opacity=".12"/>
    <path d="M352 802h12v26q0 5-5 5h-4Z" fill="#8f5527" opacity=".5"/>
    <ellipse cx="347" cy="802" rx="17" ry="3.800" fill="#d9a064"/><ellipse cx="347" cy="803" rx="14" ry="2.800" fill="#fbf1dc"/>
    <path d="M334 809v18" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".45"/>
    <rect x="338" y="812" width="19" height="14" rx="1.500" fill="#f6eedd"/><path d="M341 817h13m-13 4h8" stroke="#8a7461" stroke-width="1.100" stroke-linecap="round"/>
    <path d="M347 803v-4" stroke="#5a4a3e" stroke-width="1.400" stroke-linecap="round"/>`;
}

function candleLight() {
  return `<circle class="candle-glow" cx="347" cy="794" r="32" fill="url(#room-glow)"/>
    <path class="candle-flame" d="M347 799q-5-6 0-15 5 9 0 15Z" fill="#ffd27a"/><path class="candle-flame" d="M347 798.500q-2.400-3.500 0-8 2.400 4.500 0 8Z" fill="#fff6d8"/>`;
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

export function front(cupDesign, pastryItem) {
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
      <radialGradient id="room-corner" cx=".5" cy=".42" r=".75"><stop offset=".55" stop-color="#3a3044" stop-opacity="0"/><stop offset="1" stop-color="#3a3044" stop-opacity=".16"/></radialGradient>
      <pattern id="room-lace" width="12" height="12" patternUnits="userSpaceOnUse">
        <circle cx="6" cy="6" r="2.300" stroke="#cfc8ba" stroke-width=".8"/><circle cx="6" cy="6" r=".8" fill="#cfc8ba"/>
        <circle cx="0" cy="0" r="1" fill="#d9d2c5"/><circle cx="12" cy="0" r="1" fill="#d9d2c5"/><circle cx="0" cy="12" r="1" fill="#d9d2c5"/><circle cx="12" cy="12" r="1" fill="#d9d2c5"/>
      </pattern>
      <filter id="room-soft" x="-30%" y="-10%" width="160%" height="120%"><feGaussianBlur stdDeviation="8"/></filter>
      <clipPath id="room-glass"><path d="${PANE}"/></clipPath>
      <mask id="room-wall-mask"><rect width="480" height="1040" fill="#fff"/><path d="${OUTER}" fill="#000" transform="${WINDOW}"/></mask>
      <mask id="room-dim-mask"><rect width="480" height="1040" fill="#fff"/><path d="${PANE}" fill="#000" transform="${WINDOW}"/>
        <path d="${CURTAIN}" fill="#fff"/><path d="${CURTAIN}" fill="#fff" transform="translate(480 0) scale(-1 1)"/></mask>
      <mask id="room-lit-mask"><rect width="480" height="1040" fill="#fff"/><path d="${PANE}" fill="#000" transform="${WINDOW}"/>
        <path d="${CURTAIN}" fill="#fff"/><path d="${CURTAIN}" fill="#fff" transform="translate(480 0) scale(-1 1)"/>
        <ellipse cx="210" cy="860" rx="330" ry="300" fill="url(#room-lit)"/></mask>
    </defs>

    <g mask="url(#room-wall-mask)">
      <rect width="480" height="1040" fill="var(--room-wall)"/>
      <rect width="480" height="1040" fill="url(#room-corner)"/>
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

    <path d="M0 746h480v32H0Z" fill="#3a3044" opacity=".07"/>
    <path d="M-10 776H490L520 1040H-40Z" fill="url(#room-table)"/>
    <path d="M-10 776H490" stroke="#f0d2aa" stroke-opacity=".7" stroke-width="2.500"/><path d="M-10 779H490" stroke="#7a5f48" stroke-opacity=".14" stroke-width="2"/>
    <path d="M104 778 56 1040M240 778l-4 262M376 778l48 262" stroke="#7a5f48" stroke-opacity=".16" stroke-width="1.600"/>
    <path d="M18 806q60-5 96 0M270 800q50-4 86 1M146 866q44-5 90 0M392 880q30-3 60 1M24 946q30-4 62 0M250 1030q60-4 110 0M430 950q20-3 36 0" stroke="#7a5f48" stroke-opacity=".1" stroke-width="1.800" stroke-linecap="round" fill="none"/>

    <g class="sun-patch">
      <path d="M130 780H350L440 1040H40Z" fill="#fff3c9" opacity=".13" filter="url(#room-soft)"/>
    </g>
    <ellipse class="lamp-pool" cx="238" cy="915" rx="178" ry="56" fill="url(#room-pool)"/>
    ${stillLife()}
    ${lamp()}
    ${plant()}
    ${cup(cupDesign)}
    ${book()}
    ${pastry(pastryItem)}
    ${radio()}

    <rect class="room-dim dim-off" width="480" height="1040" fill="#141a33" mask="url(#room-dim-mask)"/>
    <rect class="room-dim dim-on" width="480" height="1040" fill="#141a33" mask="url(#room-lit-mask)"/>
    <path class="lamp-cone" d="M76 682 126 652 400 915H112Z" fill="url(#room-beam)" filter="url(#room-soft)"/>
    <circle class="lamp-glow" cx="104" cy="670" r="66" fill="url(#room-glow)"/>
    ${candleLight()}
    <g class="moth" transform="translate(106 674)"><g class="moth-orbit"><g class="moth-body">
      <path d="M0 0l-4-3.500v7Zm0 0 4-3.500v7Z" fill="#efe4cf"/><circle r="1" fill="#8a7461"/>
    </g></g></g>

    ${tag('light', 78, 796, 'M74 790q-10-6-14-18')}
    ${tag('cycle', 388, 700, 'M404 704q6 8 8 18')}
    ${tag('chat', 196, 874, 'M192 878q-12 6-18 14')}
    ${tag('log', 262, 918, 'M260 922q-4 6-4 12')}
    ${tag('recipes', 360, 912, 'M390 916q6 6 6 14')}
    ${tag('settings', 92, 962, 'M90 966q-10 4-14 12')}
  </svg>`;
}
