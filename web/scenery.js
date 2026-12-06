// The view from the room: an upright window over a quay, drawn back to front.
// Colours come from the theme variables that follow time, season and region.
import { plantDrawing, plantStage } from './plant.js';

let sceneCount = 0;

const W = 480;
const H = 760;
const DROP = 130;
const PANE = 'M34 654V132A102 102 0 0 1 136 30H344A102 102 0 0 1 446 132V654Z';
const QUAY = 280;
const WATER = 318;
const SHORE = 392;
const GROUND = SHORE + 9;
const PROPS = 428;
const mix = (colour, share, other) => `color-mix(in srgb, ${colour} ${share}%, ${other})`;

const HOUSES = [
  { x: 26, w: 52, h: 84, roof: 'gable', tone: mix('var(--houses)', 84, '#f6ead8') },
  { x: 78, w: 46, h: 70, roof: 'step', tone: mix('var(--houses)', 76, '#9a6f5c') },
  { x: 124, w: 56, h: 98, roof: 'step', tone: mix('var(--houses)', 86, 'var(--roof)') },
  { x: 180, w: 48, h: 76, roof: 'gable', tone: mix('var(--houses)', 80, '#f6ead8') },
  { x: 228, w: 54, h: 90, roof: 'step', tone: mix('var(--houses)', 74, '#c08a68') },
  { x: 282, w: 46, h: 72, roof: 'gable', tone: mix('var(--houses)', 78, 'var(--roof)') },
  { x: 328, w: 58, h: 100, roof: 'step', tone: mix('var(--houses)', 82, '#f6ead8') },
  { x: 386, w: 44, h: 74, roof: 'gable', tone: mix('var(--houses)', 76, '#9a6f5c') },
  { x: 430, w: 42, h: 88, roof: 'step', tone: mix('var(--houses)', 84, 'var(--roof)') },
];

function house({ x, w, h, roof, tone }, index) {
  const top = QUAY - h;
  let cap;
  if (roof === 'gable') {
    cap = `<path d="M${x - 2} ${top}L${x + w / 2} ${top - w * 0.44}L${x + w + 2} ${top}Z" fill="var(--roof)"/>`;
  } else {
    const steps = Math.floor(w / 12) - 1;
    cap = `<path d="M${x} ${top}${'v-6h6'.repeat(steps)}h${w - 12 * steps}${'v6h6'.repeat(steps)}Z" style="fill:${tone}"/>
      <path d="M${x + 6 * steps} ${top - 6 * steps}h${w - 12 * steps}" stroke="var(--roof)" stroke-width="3"/>`;
  }
  const cols = w > 50 ? 3 : 2;
  const gap = w / (cols + 1);
  let glass = '';
  let lit = '';
  for (let row = 0, y = top + 13; y < QUAY - 30; row += 1, y += 20) {
    for (let col = 0; col < cols; col += 1) {
      const pane = `<rect x="${(x + gap * (col + 1) - 3.5).toFixed(1)}" y="${y}" width="7" height="11" rx="1.4"/>`;
      glass += pane;
      if ((index * 7 + row * 3 + col * 5) % 4 === 0) lit += pane;
    }
  }
  const door = `<rect x="${x + w / 2 - 4.5}" y="${QUAY - 15}" width="9" height="15" rx="1.5" style="fill:${mix('var(--roof)', 70, '#3d3540')}"/>`;
  return {
    body: `<rect x="${x}" y="${top}" width="${w}" height="${h}" style="fill:${tone}"/>${cap}
      <rect x="${x}" y="${QUAY - 22}" width="${w}" height="22" fill="#3d3540" opacity=".1"/>
      <g style="fill:${mix('var(--roof)', 72, '#fff')}">${glass}</g>${door}`,
    lights: lit,
    reflection: `<rect x="${x}" y="${WATER}" width="${w}" height="${(h * 0.52).toFixed(0)}" style="fill:${tone}"/>`,
  };
}

// A small repeatable random source, so each tree keeps its own shape between visits.
function seeded(seed) {
  let state = seed * 9301 + 49297;
  return () => { state = (state * 9301 + 49297) % 233280; return state / 233280; };
}

function tree(x, base, height, size, { far = false, kind = 'round', seed = 1 } = {}) {
  const random = seeded(seed);
  const [wide, tall] = { round: [1, 0.92], tall: [0.62, 1.3], wide: [1.28, 0.74] }[kind];
  const crown = base - height;
  const blobs = [[0, 0, 0.78]];
  const count = far ? 5 : 9;
  for (let index = 0; index < count; index += 1) {
    const turn = (index / count) * Math.PI * 2 + random() * 0.7;
    const reach = 0.42 + random() * 0.3;
    blobs.push([Math.cos(turn) * reach * wide, Math.sin(turn) * reach * tall, 0.4 + random() * 0.2]);
  }
  const dot = ([dx, dy, r], shift = 0) => `<circle cx="${(x + dx * size + shift).toFixed(1)}" cy="${(crown + dy * size + shift * 1.6).toFixed(1)}" r="${(r * size).toFixed(1)}"/>`;
  const leaves = blobs.map((blob) => dot(blob)).join('');
  const shade = blobs.filter(([, dy]) => dy > 0.1).map(([dx, dy, r]) => dot([dx, dy, r * 0.8], size * 0.06)).join('');
  const lean = (random() - 0.5) * (far ? 2 : 8);
  const girth = far ? 1.3 : 4.6;
  const trunk = `<path d="M${x - girth} ${base}Q${x - girth * 0.5 + lean} ${base - height * 0.5} ${x - girth * 0.45} ${crown + size * 0.2}h${girth * 0.9}Q${x + girth * 0.6 + lean} ${base - height * 0.5} ${x + girth} ${base}Z" fill="#8f7862"/>
    <path d="M${x} ${base - height * 0.6}l-${(size * (0.34 + random() * 0.2)).toFixed(1)}-${(size * 0.5).toFixed(1)}M${x} ${base - height * 0.7}l${(size * (0.36 + random() * 0.2)).toFixed(1)}-${(size * 0.42).toFixed(1)}M${x} ${crown + size * 0.25}l${((random() - 0.5) * size * 0.4).toFixed(1)}-${(size * 0.6).toFixed(1)}" stroke="#8f7862" stroke-width="${far ? 1 : 3}" stroke-linecap="round"/>`;
  return `<g class="tree">${trunk}
    <g class="sway" style="transform-origin:${x}px ${base}px;--bend:${far ? 1.2 : 2.6}deg">
    <g class="canopy scene-season season-spring season-summer season-autumn">
      <g fill="var(--leaf)">${leaves}</g>
      <g style="fill:${mix('var(--leaf)', 74, '#4d4a3c')}" opacity=".32">${shade}</g>
      <g class="scene-time time-night" fill="#1c2040" opacity=".34">${leaves}</g>
    </g>
    <g class="scene-season season-winter scene-region region-valencia"><g fill="var(--leaf)">${leaves}</g><g class="scene-time time-night" fill="#1c2040" opacity=".34">${leaves}</g></g>
    </g>
  </g>`;
}

// An iron quay railing: posts with a knob, a top and a foot rail, and thin bars between.
function railing(y, size = 1) {
  let bars = '';
  for (let x = 36; x < 446; x += 8.5 * size) bars += `M${x.toFixed(1)} ${y - 20 * size}v${19 * size}`;
  let posts = '';
  for (let x = 44; x < 446; x += 67 * size) posts += `<path d="M${x.toFixed(1)} ${y + 2 * size}v-${26 * size}" stroke="#47424f" stroke-width="${2.6 * size}" stroke-linecap="round"/><circle cx="${x.toFixed(1)}" cy="${y - 26 * size}" r="${2.3 * size}" fill="#47424f"/>`;
  return `<g class="railing"><path d="${bars}" stroke="#47424f" stroke-width="${0.9 * size}" opacity=".75"/>
    <path d="M34 ${y - 21 * size}h412" stroke="#47424f" stroke-width="${2.2 * size}"/><path d="M34 ${y - 2 * size}h412" stroke="#47424f" stroke-width="${1.4 * size}"/>${posts}</g>`;
}

function lamp(x, base, height) {
  const head = height * 0.1;
  return {
    post: `<path d="M${x} ${base}v-${height}" stroke="#57505f" stroke-width="${height > 60 ? 2.8 : 1.3}" stroke-linecap="round"/>
      <path d="M${x - head} ${base - height}h${head * 2}l-${head * 0.4}-${head * 1.2}h-${head * 1.2}Z" fill="#57505f"/>`,
    glow: `<circle cx="${x}" cy="${base - height}" r="${height * 0.34}" fill="var(--light)" opacity=".2"/>
      <circle cx="${x}" cy="${base - height - head * 0.5}" r="${head * 0.62}" fill="#fff3cf"/>`,
    pool: height > 60 ? `<ellipse cx="${x}" cy="${base + 6}" rx="${height * 0.55}" ry="${height * 0.12}" fill="var(--light)" opacity=".16"/>` : '',
  };
}

function paving(colour) {
  const rows = [GROUND + 16, GROUND + 38, GROUND + 66, GROUND + 100];
  const joints = [60, 150, 240, 330, 420].map((x) => `M${x} ${GROUND}L${(240 + (x - 240) * 1.62).toFixed(0)} 524`).join('');
  return `<g stroke="${colour}" stroke-width="1.2" opacity=".5" stroke-linecap="round"><path d="${rows.map((y) => `M34 ${y}h412`).join('')}"/><path d="${joints}"/></g>`;
}

function bench(x, base) {
  return `<g transform="translate(${x} ${base})"><path d="M-28-26h56v5h-56Zm0 9h56v5h-56Z" fill="#a88869"/><path d="M-24-12V0m48-12V0M-25-28v17m50-17v17" stroke="#7f6753" stroke-width="2.8" stroke-linecap="round"/></g>`;
}

function sky(id) {
  return `<rect x="34" y="30" width="412" height="${QUAY + DROP - 20}" fill="url(#${id}-sky)"/>
    <g transform="translate(0 ${DROP * 0.6})">
    <g class="scene-time time-morning"><circle cx="118" cy="196" r="46" fill="var(--light)" opacity=".2"/><circle cx="118" cy="196" r="24" fill="var(--light)"/></g>
    <g class="scene-time time-day"><circle cx="338" cy="104" r="48" fill="var(--light)" opacity=".18"/><circle cx="338" cy="104" r="25" fill="var(--light)"/></g>
    <g class="scene-time time-evening"><circle cx="352" cy="204" r="58" fill="var(--light)" opacity=".2"/><circle cx="352" cy="204" r="27" fill="var(--light)"/></g>
    <g class="scene-time time-night" fill="var(--light)">
      <circle cx="338" cy="104" r="40" opacity=".1"/><path d="M340 78a26 26 0 1 0 22 38 26 26 0 0 1-22-38Z"/>
      <g class="stars"><circle cx="92" cy="118" r="1.5"/><circle cx="150" cy="74" r="1.2"/><circle cx="206" cy="132" r="1.3"/><circle cx="268" cy="64" r="1.2"/><circle cx="410" cy="170" r="1.4"/><circle cx="120" cy="176" r="1.1"/><circle cx="242" cy="104" r="1"/><circle cx="398" cy="66" r="1.2"/></g>
    </g>
    <rect class="overcast" x="34" y="${-DROP * 0.6}" width="412" height="${QUAY + DROP}" fill="#8b8798"/>
    <g class="clouds" fill="#fffaf3">
      <g class="ambient-cloud" opacity=".62"><path d="M70 128c-12-15 9-31 23-18 5-23 37-18 37 3 19-8 33 14 14 21H79Z"/></g>
      <g class="ambient-cloud" style="--motion-delay:-12s" opacity=".5"><path d="M286 152c-9-12 9-24 19-13 5-17 26-14 27 1 16-4 24 12 10 16h-48Z"/></g>
      <g class="ambient-cloud" style="--motion-delay:-21s" opacity=".4"><path d="M196 96c-7-9 6-18 14-10 4-13 20-11 21 1 12-3 18 9 7 12h-36Z"/></g>
      <g class="grey-sky ambient-cloud" style="--motion-delay:-5s" opacity=".55"><path d="M30 60c-14-18 12-36 30-20 6-28 46-22 46 4 22-10 40 16 16 26H42Z"/><path d="M250 44c-14-18 12-36 30-20 6-28 46-22 46 4 22-10 40 16 16 26h-80Z"/><path d="M150 110c-10-13 8-26 20-14 5-19 30-15 31 2 16-6 26 11 10 17h-52Z"/><path d="M356 120c-10-13 8-26 20-14 5-19 30-15 31 2 16-6 26 11 10 17h-52Z"/></g>
    </g>
    </g>`;
}

function kortrijk(id) {
  const homes = HOUSES.map(house);
  const farLamps = [110, 216, 330, 428].map((x) => lamp(x, QUAY + 4, 26));
  const nearLamp = lamp(388, PROPS, 152);
  return {
    back: `
      <g transform="translate(0 ${QUAY - 318})" fill="var(--far)">
        <path d="M34 304q58-22 118-12t112-4 100 6 82-10V330H34Z"/>
        <path d="M90 300v-66h12v66Zm-2-66 8-44 8 44Z"/>
        <path d="M338 306v-56h26v56Zm54 0v-56h26v56Zm-58-56 17-26 17 26Zm54 0 17-26 17 26Zm-24 30h28v26h-28Z"/>
      </g>
      <g class="houses">${homes.map((h) => h.body).join('')}</g>
      <path d="M232 ${QUAY - 22}h46l5 8h-56Z" fill="#c9836a"/><path d="M243 ${QUAY - 22}l-2 8m12-8-1 8m11-8v8m10-8 2 8" stroke="#fff3e2" stroke-width="2.4" opacity=".7"/>
      <g fill="var(--roof)"><path d="M44 ${QUAY - 106}v-14h7v8Zm254 28v-16h7v10Zm132-20v-16h7v16Z"/></g>
      <rect x="34" y="160" width="412" height="${QUAY - 160}" fill="var(--sky-low)" opacity=".07"/>
      <path d="M34 ${QUAY}h412v11H34Z" fill="#ddd5c0"/>
      <path d="M34 ${QUAY + 11}h412v${WATER - QUAY - 11}H34Z" fill="#b3a7ab"/>
      <path d="M34 ${QUAY + 11}h412" stroke="#f3ecdb" stroke-width="1.6" opacity=".8"/>
      <path d="M34 ${QUAY + 13}h412v3H34Z" fill="#3d3540" opacity=".1"/>
      <g stroke="#978b92" stroke-width=".9" opacity=".6">
        <path d="M34 ${QUAY + 19}h412M34 ${QUAY + 26}h412M34 ${QUAY + 33}h412"/>
        <path d="M58 ${QUAY + 13}v6m44 0v-6m40 0v6m46 0v-6m42 0v6m44 0v-6m40 0v6m46 0v-6m36 0v6M80 ${QUAY + 19}v7m42 0v-7m44 0v7m40 0v-7m46 0v7m42 0v-7m44 0v7m40 0v-7M60 ${QUAY + 26}v7m46 0v-7m40 0v7m44 0v-7m42 0v7m46 0v-7m40 0v7m44 0v-7m36 0v7"/>
      </g>
      <path d="M34 ${WATER - 5}h412v5H34Z" fill="#5f6a5c" opacity=".4"/>
      <g stroke="#57505f" stroke-width="1.1" fill="none" opacity=".8"><circle cx="118" cy="${QUAY + 24}" r="2.6"/><circle cx="322" cy="${QUAY + 24}" r="2.6"/></g>
      ${tree(150, QUAY + 4, 30, 12, { far: true, kind: 'tall', seed: 3 })}${tree(266, QUAY + 4, 24, 15, { far: true, kind: 'wide', seed: 8 })}${tree(398, QUAY + 4, 21, 11, { far: true, kind: 'round', seed: 5 })}
      ${farLamps.map((l) => l.post).join('')}
      <g class="life-far"></g>
      ${railing(QUAY + 12, 0.42)}`,
    water: `
      <rect x="34" y="${WATER}" width="412" height="${SHORE - WATER}" fill="url(#${id}-water)"/>
      <g opacity=".2">${homes.map((h) => h.reflection).join('')}</g>
      <rect x="34" y="${WATER}" width="412" height="10" fill="#4a4558" opacity=".12"/>
      <g stroke="#fff8e9" stroke-linecap="round">
        <g class="ambient-water" style="--motion-delay:-1.2s" stroke-width="2.4" opacity=".3"><path d="M96 358h46m54 14h70m64-18h44m-170 40h58m96 12h40"/></g>
        <g class="ambient-water ambient-water-back" style="--motion-delay:-4.3s" stroke-width="1.6" opacity=".2"><path d="M60 372h26m150-20h34m96 30h30M130 410h36m150-22h26m-250 34h30"/></g>
      </g>
      <g class="life-water"></g>`,
    shore: `
      <path d="M34 ${SHORE}h412v9H34Z" fill="#efe7d6"/><path d="M34 ${GROUND}h412v${524 - GROUND}H34Z" fill="#d6ccba"/>
      ${paving('#b9ad9a')}
      ${railing(SHORE + 4)}
      <g class="if-rain"><path d="M34 ${GROUND}h412v${524 - GROUND}H34Z" fill="#514d68" opacity=".14"/>
        <g fill="#f4efe6" opacity=".2"><ellipse cx="204" cy="456" rx="30" ry="5"/><ellipse cx="352" cy="494" rx="38" ry="6"/><ellipse cx="110" cy="506" rx="26" ry="4.5"/></g></g>
      ${bench(296, PROPS - 2)}
      ${nearLamp.post}
      ${tree(84, PROPS + 2, 172, 54, { kind: 'round', seed: 11 })}
      <g class="scene-season season-autumn" fill="#b8865a" opacity=".85"><path d="M122 446q9-7 14-1-4 6-14 1Zm-64 26q9-7 14-1-4 6-14 1Zm180-22q8-6 12-1-3 5-12 1Zm-62 48q9-7 14-1-4 6-14 1Zm170-12q9-7 14-1-4 6-14 1Z"/></g>
      <g class="scene-season season-summer"><path d="M150 ${PROPS + 8}v-18m10 18v-13m-20 13v-11" stroke="#7f9777" stroke-width="2" stroke-linecap="round"/><g fill="#fff0c9"><circle cx="150" cy="${PROPS - 13}" r="4"/><circle cx="160" cy="${PROPS - 7}" r="3.4"/><circle cx="140" cy="${PROPS - 5}" r="3.4"/></g></g>
      <g class="scene-season season-spring" fill="#f6d9dc"><circle cx="58" cy="262" r="6"/><circle cx="96" cy="240" r="6"/><circle cx="122" cy="282" r="6"/><circle cx="76" cy="296" r="6"/><circle cx="106" cy="264" r="5"/><circle cx="50" cy="288" r="5"/></g>
      <g class="scene-season season-winter" fill="#f8f7f0">
        <path d="M34 ${QUAY}h412v3H34Zm0 ${SHORE - QUAY}h412v4H34Z"/>
        <path d="M34 ${GROUND}h412v${524 - GROUND}H34Z" opacity=".5"/>
        ${HOUSES.filter((h) => h.roof === 'gable').map((h) => `<path d="M${h.x - 2} ${QUAY - h.h}L${h.x + h.w / 2} ${QUAY - h.h - h.w * 0.44}L${h.x + h.w + 2} ${QUAY - h.h}l-7-3-${h.w / 2 - 5}-${(h.w * 0.44 - 7).toFixed(1)}-${h.w / 2 - 5} ${(h.w * 0.44 - 7).toFixed(1)}Z"/>`).join('')}
      </g>
      <g class="life-near"></g><g class="life-sky"></g>`,
    farLights: `
      <g class="scene-time time-evening time-night">
        <g fill="var(--light)">${homes.map((h) => h.lights).join('')}</g>
        ${farLamps.map((l) => l.glow).join('')}
        <g stroke="var(--light)" stroke-width="5" stroke-linecap="round" opacity=".2"><path d="M52 ${WATER + 6}v14m58-12v18m62-16v12m62-12v16m60-18v12m64-10v18m58-18v12"/></g>
      </g>`,
    nearLights: `<g class="scene-time time-evening time-night">${nearLamp.glow}${nearLamp.pool}</g>`,
  };
}

function valencia() {
  const nearLamp = lamp(388, PROPS, 152);
  return {
    back: `
      <path d="M34 296q120-34 222-12t190-10V330H34Z" fill="var(--far)"/>
      <g fill="var(--houses)"><path d="M26 222h62v96H26Zm72 16h58v80H98Zm68-70h34v150h-34Zm44 56h60v94h-60Zm70-20h72v114h-72Zm82 30h92v84h-92Z"/></g>
      <g fill="var(--roof)"><path d="M26 216h62v9H26Zm72 16h58v9H98Zm64-70h42v10h-42Zm8-14h26v14h-26Zm5-12h16v12h-16Zm31 84h64v9h-64Zm70-20h78v10h-78Zm82 30h95v9h-95Z"/></g>
      <g fill="#fff3d8" opacity=".75"><path d="M175 190q8-12 16 0v18h-16Z"/><rect x="46" y="246" width="10" height="20" rx="4"/><rect x="118" y="258" width="10" height="20" rx="4"/><rect x="232" y="248" width="10" height="20" rx="4"/><rect x="304" y="230" width="10" height="20" rx="4"/><rect x="328" y="230" width="10" height="20" rx="4"/><rect x="392" y="262" width="10" height="20" rx="4"/></g>
      <rect x="34" y="188" width="412" height="${QUAY - 188}" fill="var(--sky-low)" opacity=".12"/>
      <g class="life-far"></g>`,
    water: `
      <path d="M34 ${QUAY}h412v${SHORE - QUAY}H34Z" fill="var(--grass)"/>
      <path d="M34 ${QUAY + 30}q210-26 412 0v14q-206-22-412 0Z" fill="#e7d8bd"/>
      <g class="life-water"></g>
      <path d="M372 ${SHORE}q14-70-4-126l7-2q22 60 6 128Z" fill="#a78f73"/>
      <g fill="#84997f"><path d="M372 ${QUAY - 12}q-32-23-57-7 19-34 55-2-12-43-42-40 35-15 48 39 10-40 42-31-30 5-37 34 37-25 60 1-30-15-62 8Z"/></g>`,
    shore: `
      <path d="M34 ${SHORE}h412v9H34Z" fill="#f1e6cf"/><path d="M34 ${GROUND}h412v${524 - GROUND}H34Z" fill="#e7d8bd"/>
      ${paving('#c9b99c')}
      ${bench(296, PROPS - 2)}
      ${nearLamp.post}
      ${tree(84, PROPS + 2, 172, 54, { kind: 'round', seed: 11 })}
      <g class="scene-season season-winter" fill="#edc17e"><circle cx="58" cy="262" r="6"/><circle cx="96" cy="240" r="6"/><circle cx="122" cy="282" r="6"/><circle cx="76" cy="296" r="6"/></g>
      <g class="life-near"></g><g class="life-sky"></g>`,
    farLights: '',
    nearLights: `<g class="scene-time time-evening time-night">${nearLamp.glow}${nearLamp.pool}</g>`,
  };
}

function sceneBack(id) {
  const region = (name, build) => {
    const part = build(id);
    const dusk = (y, height) => `<rect class="scene-time time-night" x="34" y="${y}" width="412" height="${height}" fill="#1c2040" opacity=".34"/>
      <rect class="scene-time time-evening" x="34" y="${y}" width="412" height="${height}" fill="#e79a6a" opacity=".07"/>`;
    return `<g class="scene-region region-${name}" transform="translate(0 ${DROP})">${part.back}${part.water}
      ${dusk(150, SHORE - 150)}${part.farLights}${part.shore}${dusk(SHORE, 524 - SHORE)}${part.nearLights}</g>`;
  };
  return `<svg class="cozy-room scene-back" viewBox="0 0 ${W} ${H}" fill="none" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
    <style>
      .cozy-room .scene-season, .cozy-room .scene-region, .cozy-room .scene-time { display: none; }
      :root[data-season="spring"] .cozy-room .season-spring,
      :root[data-season="summer"] .cozy-room .season-summer,
      :root[data-season="autumn"] .cozy-room .season-autumn,
      :root[data-season="winter"] .cozy-room .season-winter,
      :root[data-region="kortrijk"] .cozy-room .region-kortrijk,
      :root[data-region="valencia"] .cozy-room .region-valencia,
      :root[data-time="morning"] .cozy-room .time-morning,
      :root[data-time="day"] .cozy-room .time-day,
      :root[data-time="evening"] .cozy-room .time-evening,
      :root[data-time="night"] .cozy-room .time-night { display: inline; }
      :root[data-region="kortrijk"] .cozy-room .season-winter.region-valencia,
      :root:not([data-season="winter"]) .cozy-room .season-winter.region-valencia { display: none; }
      :root[data-time="night"] .cozy-room .clouds { opacity: .25; }
    </style>
    <defs>
      <linearGradient id="${id}-sky" x1="0" y1="30" x2="0" y2="${QUAY + DROP + 30}" gradientUnits="userSpaceOnUse">
        <stop stop-color="var(--sky)"/><stop offset="1" stop-color="var(--sky-low)"/>
      </linearGradient>
      <linearGradient id="${id}-water" x1="0" y1="${WATER}" x2="0" y2="${SHORE}" gradientUnits="userSpaceOnUse">
        <stop style="stop-color:${mix('var(--water)', 72, 'var(--sky-low)')}"/><stop offset="1" style="stop-color:${mix('var(--water)', 88, '#4a4a66')}"/>
      </linearGradient>
      <clipPath id="${id}-pane"><path d="${PANE}"/></clipPath>
    </defs>
    <g clip-path="url(#${id}-pane)">
      ${sky(id)}
      ${region('kortrijk', kortrijk)}
      ${region('valencia', valencia)}
    </g>
  </svg>`;
}

function sceneFront(id) {
  return `<svg class="cozy-room scene-front" viewBox="0 0 ${W} ${H}" fill="none" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="${id}-frame" x1="20" y1="10" x2="460" y2="548" gradientUnits="userSpaceOnUse">
        <stop stop-color="var(--wood-light)"/><stop offset="1" stop-color="var(--wood)"/>
      </linearGradient>
      <linearGradient id="${id}-ceramic" x1="72" y1="413" x2="145" y2="460" gradientUnits="userSpaceOnUse">
        <stop stop-color="#fffaf0"/><stop offset="1" stop-color="#e9dfcc"/>
      </linearGradient>
      <clipPath id="${id}-glass"><path d="${PANE}"/></clipPath>
    </defs>
    <g clip-path="url(#${id}-glass)">
      <path d="M318 30 178 654h34L352 30Zm64 0L242 654h12L394 30Z" fill="#fff9eb" opacity=".06"/>
      <path d="${PANE}" stroke="#3a3044" stroke-opacity=".16" stroke-width="16"/>
    </g>
    <path d="M10 682V128A122 122 0 0 1 132 6H348A122 122 0 0 1 470 128V682Z" fill="#493848" opacity=".06"/>
    <path fill-rule="evenodd" d="M14 678V128A118 118 0 0 1 132 10H348A118 118 0 0 1 466 128V678ZM${PANE.slice(1)}" fill="url(#${id}-frame)"/>
    <path d="${PANE}" stroke="var(--wood-dark)" stroke-opacity=".55" stroke-width="3"/>
    <path d="M240 30v624M34 190h412" stroke="var(--wood)" stroke-width="8"/>
    <path d="M243.5 32v620M36 187.5h408" stroke="#fff4df" stroke-opacity=".3" stroke-width="1.6"/>
    <rect x="230" y="420" width="6" height="26" rx="3" fill="var(--wood-dark)"/>
    <g transform="translate(0 ${DROP})">
    <path d="M14 524h452l14 66H0Z" fill="var(--wood-light)"/>
    <path d="M44 524h392l14 66H30Z" fill="#fff6dc" opacity=".2"/>
    <path d="M14 524h452" stroke="#3a3044" stroke-opacity=".1" stroke-width="5"/>
    <path d="M0 590h480v13q0 6-6 6H6q-6 0-6-6Z" fill="var(--wood)"/>
    <path d="M10 590h460" stroke="#fff2dc" stroke-opacity=".5" stroke-width="2"/>
    <path d="M22 611h436v7H22Z" fill="#725e51" opacity=".07"/>

    <g transform="translate(78 574) scale(1.060) translate(-105 -441)"><g class="scene-mug">
      <ellipse cx="105" cy="443" rx="49" ry="7" fill="#6b575b" opacity=".11"/>
      <ellipse cx="105" cy="439" rx="48" ry="6" fill="#e7d5bd"/>
      <path d="M137 401h9c24 0 24 29 1 29h-9v-8h8c13 0 13-13 0-13h-9Z" fill="#f9f1e3"/>
      <path d="M70 395h70l-5 33q-1 11-14 11H89q-13 0-14-11Z" fill="url(#${id}-ceramic)"/>
      <path d="M74 416q30 8 62 0l-1 7q-30 8-60 0Z" fill="#b6a8c5"/>
      <ellipse cx="105" cy="395" rx="35" ry="7" fill="#ded0b9"/>
      <ellipse cx="105" cy="395" rx="29" ry="4" fill="#95755f"/>
      <path class="ambient-steam" style="--motion-delay:-.4s" d="M93 384c-12-9 10-17 0-28" stroke="#fff7e8" stroke-width="2.5" stroke-linecap="round" opacity=".5"/>
      <path class="ambient-steam ambient-steam-middle" style="--motion-delay:-2.1s" d="M106 382c12-8-8-18 2-29" stroke="#fff7e8" stroke-width="2" stroke-linecap="round" opacity=".45"/>
      <path class="ambient-steam ambient-steam-back" style="--motion-delay:-3.7s" d="M118 384c-10-7 9-14 1-24" stroke="#fff7e8" stroke-width="1.6" stroke-linecap="round" opacity=".35"/>
    </g></g>

    <path d="M326 582l34-5" stroke="#8d7aa0" stroke-width="3.600" stroke-linecap="round"/><path d="M360 577l5-.8" stroke="#3d3540" stroke-width="2.400" stroke-linecap="round"/>
    <g transform="translate(236 578) rotate(-2.500) scale(1.160) translate(-287 -443)"><g class="scene-diary">
      <ellipse cx="287" cy="441" rx="73" ry="6" fill="#6b575b" opacity=".1"/>
      <path d="M218 409q36-11 68 3 31-14 65-5l10 35q-40-8-75 5-37-11-77-4Z" fill="#aca0b9"/>
      <path d="M221 402q34-8 65 5 32-14 62-6l8 34q-37-7-70 7-32-12-71-4Z" fill="#fff5e3"/>
      <path d="M286 407v35l5-2-1-34Z" fill="#e7dac2"/>
      <path d="M232 411q9-2 18 0m-19 10q18-3 38 3m-37 5q17-2 31 1" stroke="#c9bdd2" stroke-width="2" stroke-linecap="round"/>
      <g class="diary-page">
        <path d="M290 407q32-14 58-6l8 34q-37-7-66 7Z" fill="#fff7e8"/>
        <path d="M307 410q13-4 26-2m-15 10q11-3 22-1m-21 9q12-3 22-1" stroke="#c6b7cd" stroke-width="2" stroke-linecap="round"/>
        <path d="m307 418 2 2 4-5m-5 12 2 2 4-5" stroke="#a69bad" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="m292 405 7-2 3 27-5-3-3 6Z" fill="#a08ab4"/>
      </g>
    </g></g>

    <g class="scene-plant" transform="translate(414 574) scale(1.560)">${plantDrawing(plantStage())}</g>
    </g>
  </svg>`;
}

export function mountScenery() {
  document.querySelectorAll('[data-room-art]').forEach((node) => {
    const id = `cozy-${++sceneCount}`;
    const front = node.closest('.camera') ? '' : sceneFront(id);
    node.innerHTML = `${sceneBack(id)}<canvas class="scene-weather" hidden></canvas>${front}`;
  });
}
