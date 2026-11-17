// A small, familiar view. Theme changes use the document's time, season and region.
// Decorative SVG; semantic HTML controls sit over the mug and diary.
// Ambient motion is defined in motion.css and suspended by the app's lifecycle controller.
let sceneCount = 0;

// Everything below is drawn with its feet (or wheels, or keel) at 0,0 and facing right.
const SKIN = ['#f0cdb0', '#d8a983', '#a9745a', '#f3d6bd'];
const line = (d, stroke, width, extra = '') => `<path d="${d}" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" ${extra}/>`;

function person({ coat, skin = SKIN[0], hair = '#4a3b3f', legs = '#4d4558', scarf = '', carries = '' }) {
  return `<g class="ambient-bob">
    ${line('M-1.6-14V0', legs, 3.2, 'class="ambient-leg"')}${line('M1.6-14V0', legs, 3.2, 'class="ambient-leg ambient-leg-b"')}
    <path d="M-5.2-29q5.2-4 10.4 0l1.4 15.5q-6.6 3-13.2 0Z" fill="${coat}"/>
    ${scarf ? `<path d="M-4-30.5h8v3h-8Z" fill="${scarf}"/>` : ''}
    <circle cy="-34" r="3.7" fill="${skin}"/><path d="M-3.8-34.6a3.8 3.8 0 0 1 7.6-.4q-3.6-2.4-7.6.4Z" fill="${hair}"/>
    <g class="scene-rainy"><path d="M3-17V-43" stroke="#6f6672" stroke-width="1"/><path d="M-9-42q12-11 24 0Z" fill="${scarf || '#a08ab4'}"/></g>
    ${carries}
  </g>`;
}
const dog = (fur) => `<g transform="translate(15 0)"><g class="ambient-bob">
    ${line('M-4-5V0M4-5V0', fur, 1.8, 'class="ambient-leg"')}<ellipse cy="-7" rx="6.5" ry="3.4" fill="${fur}"/>
    <circle cx="7" cy="-10" r="2.8" fill="${fur}"/>${line('M-6-8l-3-4', fur, 1.6, 'class="ambient-wag"')}</g></g>
  <path d="M4-20 20-10" stroke="#8a7f88" stroke-width=".8"/>`;
const wheel = (x) => `<circle cx="${x}" cy="-6" r="6" stroke="#5b5362" stroke-width="1.6"/><path class="ambient-spin" d="M${x - 5}-6h10M${x}-11v10" stroke="#5b5362" stroke-width=".8"/>`;
function cyclist({ coat, skin = SKIN[1], hair = '#3f3338', frame = '#b5725c' }) {
  return `<g>${wheel(-10)}${wheel(10)}
    <path d="M-10-6-3-16h9l4 10M-3-16l4 10 5-10M-5-17h5M5-17l2-4h4" stroke="${frame}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
    ${line('M-3-18 1-7', '#4d4558', 3, 'class="ambient-pedal"')}
    <path d="M-6-19q-1-10 7-13l4 3-5 11Z" fill="${coat}"/>${line('M3-29 10-21', coat, 2.4)}
    <circle cx="6" cy="-34" r="3.5" fill="${skin}"/><path d="M2.4-34.6a3.6 3.6 0 0 1 7-1q-3.4-1.6-7 1Z" fill="${hair}"/></g>`;
}
// A passer-by: the outer group travels across the pane, the inner one sets place, size and direction.
function pass(what, { y, scale = 1, seconds, delay, back = false, pause = false }) {
  const flip = back ? -scale : scale;
  return `<g class="ambient-pass${back ? ' ambient-pass-back' : ''}${pause ? ' ambient-pass-rare' : ''}" style="--pass:${seconds}s;--motion-delay:${delay}s"><g transform="translate(0 ${y}) scale(${flip} ${scale})">${what}</g></g>`;
}
const bird = (x, y) => `<path class="ambient-flap" d="M${x - 5} ${y}q3-4 5 0 2-4 5 0" stroke="#5d5566" stroke-width="1.3" stroke-linecap="round"/>`;
const lamp = (x, y, h) => `<g><path d="M${x} ${y}v-${h}" stroke="#5d5566" stroke-width="${h > 40 ? 2.4 : 1.4}" stroke-linecap="round"/>
    <path d="M${x - h * 0.08} ${y - h}h${h * 0.16}l-${h * 0.03}-${h * 0.09}h-${h * 0.1}Z" fill="#5d5566"/>
    <g class="scene-time time-evening time-night"><circle cx="${x}" cy="${y - h - h * 0.02}" r="${h * 0.3}" fill="var(--light, #f4d7a7)" opacity=".22"/><circle cx="${x}" cy="${y - h - h * 0.02}" r="${h * 0.07}" fill="#fff3cf"/></g></g>`;

// The far quay: small figures seen across the water.
const farLife = () => [
  pass(person({ coat: '#8d7aa0', scarf: '#d9b25f' }), { y: 307, scale: 0.5, seconds: 83, delay: -20 }),
  pass(person({ coat: '#c58f6b', skin: SKIN[2], hair: '#2f2629' }), { y: 307, scale: 0.5, seconds: 97, delay: -61, back: true }),
  pass(person({ coat: '#6f8a86', skin: SKIN[3], hair: '#b98d5e' }) + dog('#b79a7d'), { y: 307, scale: 0.5, seconds: 109, delay: -70 }),
  pass(cyclist({ coat: '#a45f5f' }), { y: 307, scale: 0.5, seconds: 41, delay: -9, back: true, pause: true }),
].join('');

// The near promenade: closer, so larger and a little slower to cross.
const nearLife = () => [
  pass(person({ coat: '#7d8fa3', skin: SKIN[1], hair: '#3a2f33', scarf: '#c9836a' }), { y: 387, seconds: 57, delay: -44 }),
  pass(person({ coat: '#b7896b', skin: SKIN[3], hair: '#8a5a44', scarf: '#8d7aa0', carries: '<path d="M5-19h7v6h-7Z" fill="#e8dcc6"/>' }), { y: 391, seconds: 71, delay: -18, back: true }),
  pass(cyclist({ coat: '#d9b25f', skin: SKIN[0], frame: '#6f8a86' }), { y: 393, seconds: 29, delay: -3, pause: true }),
  pass(person({ coat: '#9a8fb5', skin: SKIN[2], hair: '#2f2629' }) + dog('#f1e6d2'), { y: 385, seconds: 89, delay: -63, back: true }),
].join('');

function roomIllustration(id) {
  const windows = Array.from({ length: 6 }, (_, index) => {
    const x = 46 + index * 65;
    return `<path d="M${x} 244v13m14-13v13"/>`;
  }).join("");
  // Two moving groups, each with a repeated six-stroke tile: 24 strokes in total.
  // At translate(-30px, 360px), the upper copy exactly replaces the lower one.
  const rainLayer = (back) => Array.from({ length: 6 }, (_, index) => {
    const x = 70 + ((index * 73 + (back ? 31 : 0)) % 380);
    const y = 62 + ((index * 97 + (back ? 47 : 0)) % 300);
    const length = back ? 8 : 13;
    return `<path d="m${x} ${y}-2 ${length}M${x + 30} ${y - 360}l-2 ${length}"/>`;
  }).join("");
  const snow = [[69, 106], [119, 173], [172, 90], [222, 147], [316, 96], [360, 152], [413, 111], [446, 188]]
    .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.1"/>`).join("");

  return `<svg class="cozy-room" viewBox="0 0 520 520" fill="none" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
    <style>
      .cozy-room { display: block; width: 100%; height: auto; overflow: visible; }
      .cozy-room .scene-season, .cozy-room .scene-region, .cozy-room .scene-time, .cozy-room .scene-rainy { display: none; }
      :root[data-season="autumn"][data-region="kortrijk"] .cozy-room .scene-rainy { display: inline; }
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
    </style>
    <defs>
      <linearGradient id="${id}-sky" x1="260" y1="39" x2="260" y2="398" gradientUnits="userSpaceOnUse">
        <stop stop-color="var(--sky, #b5adc6)"/><stop offset="1" stop-color="var(--sky-low, #eed1b8)"/>
      </linearGradient>
      <linearGradient id="${id}-frame" x1="29" y1="20" x2="492" y2="421" gradientUnits="userSpaceOnUse">
        <stop stop-color="var(--wood-light, #dfc6a9)"/><stop offset="1" stop-color="var(--wood, #c5a789)"/>
      </linearGradient>
      <linearGradient id="${id}-ceramic" x1="72" y1="413" x2="145" y2="460" gradientUnits="userSpaceOnUse">
        <stop stop-color="#fffaf0"/><stop offset="1" stop-color="#e9dfcc"/>
      </linearGradient>
      <clipPath id="${id}-pane"><rect x="42" y="35" width="436" height="369" rx="78"/></clipPath>
      <clipPath id="${id}-water"><path d="M42 318h436v38H42Z"/></clipPath>
    </defs>

    <!-- A broad oak frame and a shallow, sun-warmed sill. -->
    <rect x="23" y="22" width="478" height="409" rx="96" fill="#493848" opacity=".055"/>
    <rect x="27" y="18" width="466" height="402" rx="92" fill="url(#${id}-frame)"/>
    <rect x="37" y="30" width="446" height="382" rx="83" fill="var(--wood-dark, #aa8d72)" opacity=".56"/>
    <g clip-path="url(#${id}-pane)">
      <rect x="42" y="35" width="436" height="369" fill="url(#${id}-sky)"/>
      <g class="scene-time time-morning"><circle cx="137" cy="135" r="28" fill="var(--light, #f4dcaa)"/><path d="M42 404 249 35h76L171 404Z" fill="#fff6d6" opacity=".08"/></g>
      <g class="scene-time time-day"><circle cx="377" cy="111" r="29" fill="var(--light, #f4dcaa)"/></g>
      <g class="scene-time time-evening"><circle cx="373" cy="194" r="32" fill="var(--light, #f4ce96)"/></g>
      <g class="scene-time time-night" fill="var(--light, #f2e5bd)">
        <path d="M375 83a27 27 0 1 0 23 40 27 27 0 0 1-23-40Z"/>
        <circle cx="103" cy="108" r="1.6"/><circle cx="168" cy="71" r="1.3"/>
        <circle cx="220" cy="145" r="1.4"/><circle cx="322" cy="69" r="1.3"/><circle cx="435" cy="167" r="1.5"/>
      </g>
      <g class="scene-time time-morning time-day" fill="#fffaf3" opacity=".55">
        <g class="ambient-cloud"><path d="M78 134c-11-14 8-29 21-17 5-21 34-17 34 3 18-7 31 13 13 19H86Z"/>
        <path d="M326 165c-8-11 8-22 17-12 5-16 24-13 25 1 15-4 22 11 9 15h-44Z"/></g>
      </g>

      <g class="scene-time time-morning time-day time-evening">
        <g class="ambient-pass ambient-pass-rare" style="--pass:37s;--motion-delay:-6s"><g transform="translate(0 0)">${bird(0, 96)}${bird(-16, 104)}${bird(-9, 86)}</g></g>
        <g class="ambient-pass ambient-pass-back ambient-pass-rare" style="--pass:53s;--motion-delay:-30s"><g>${bird(0, 142)}${bird(14, 150)}</g></g>
      </g>

      <!-- Kortrijk: stepped gables across a canal, with a quay on each side. -->
      <g class="scene-region region-kortrijk">
        <path d="M42 245q119-40 225-9t211-1v94H42Z" fill="var(--far, #b6a8b6)"/>
        <g fill="var(--houses, #cab9b4)">
          <path d="M29 224h58v99H29Zm67 14h55v85H96Zm64-20h57v105h-57Zm66 17h54v88h-54Zm65-11h56v99h-56Zm66 12h56v87h-56Zm65-17h62v104h-62Z"/>
        </g>
        <g fill="var(--roof, #8d8194)">
          <path d="m24 224 34-33 35 33Zm65 14 35-31 33 31Zm66-20v-9h10v-9h9v-9h9v-9h11v9h9v9h9v9h10v9Zm64 17 34-31 34 31Zm65-11 35-34 35 34Zm66 12 35-31 34 31Zm64-17 36-33 36 33Z"/>
          <path d="M45 201v-17h7v10m250 12v-21h7v14m135-7v-18h7v12"/>
        </g>
        <g stroke="var(--light, #f4d7a7)" stroke-width="7" stroke-linecap="round" opacity=".8">${windows}</g>
        <g stroke="#a3989f" stroke-width="5" opacity=".4"><path d="M49 281v13m66-13v13m65-13v13m65-13v13m66-13v13m66-13v13m65-13v13"/></g>
        <g class="scene-season season-autumn season-winter" stroke="#fff7ec" stroke-linecap="round" opacity=".5">
          <path class="ambient-steam" style="--motion-delay:-1.3s" d="M48 182c-7-8 6-13 0-22" stroke-width="3"/>
          <path class="ambient-steam ambient-steam-back" style="--motion-delay:-4.2s" d="M305 183c6-8-6-13 1-22" stroke-width="2.6"/>
        </g>
        <!-- The far quay, its trees and lamps, and the people on it. -->
        <path d="M42 296h436v14H42Z" fill="#ddd5c0"/><path d="M42 310h436v8H42Z" fill="#b9aeb0"/>
        <g stroke="#a59aa0" stroke-width="1" opacity=".6"><path d="M70 310v8m52-8v8m58-8v8m49-8v8m62-8v8m55-8v8m60-8v8"/></g>
        <g><path d="M152 306v-17M398 306v-15" stroke="#a38b72" stroke-width="2.4" stroke-linecap="round"/>
          <g class="scene-season season-spring season-summer season-autumn" fill="var(--leaf, #c7aa6c)"><circle cx="152" cy="282" r="11"/><circle cx="398" cy="284" r="10"/></g></g>
        ${lamp(228, 307, 24)}${lamp(340, 307, 24)}
        <g class="scene-life">${farLife()}</g>
        <!-- The canal: a barge now and then, two ducks, and the lit windows on the water. -->
        <path d="M42 318h436v40H42Z" fill="var(--water, #b5b6c3)"/>
        <g clip-path="url(#${id}-water)">
          <g class="scene-time time-evening time-night" stroke="var(--light, #f4d7a7)" stroke-width="5" stroke-linecap="round" opacity=".22"><path d="M53 323v12m65-10v15m65-17v10m65-9v14m66-14v10m66-10v16m65-17v12"/></g>
          <g stroke="#fff8e9" stroke-linecap="round">
            <g class="ambient-water" style="--motion-delay:-1.2s" stroke-width="2.6" opacity=".3"><path d="M162 328h45m18 13h66m91-16h39m-77 24h51"/></g>
            <g class="ambient-water ambient-water-back" style="--motion-delay:-4.3s" stroke-width="1.8" opacity=".18"><path d="M80 324h23m42 26h32m86-28h38m58 20h28m30 8h20"/></g>
            <g stroke-width="1.2" opacity=".24">
              <ellipse class="ambient-ripple" style="--motion-delay:-.8s" cx="205" cy="327" rx="11" ry="2.6"/>
              <ellipse class="ambient-ripple" style="--motion-delay:-2.6s" cx="344" cy="340" rx="14" ry="3.3"/>
              <ellipse class="ambient-ripple" style="--motion-delay:-4.1s" cx="437" cy="350" rx="10" ry="2.5"/>
            </g>
          </g>
          <g class="ambient-pass ambient-pass-rare" style="--pass:71s;--motion-delay:-24s"><g class="ambient-float" transform="translate(0 339)">
            <path d="M-34-2h64l6-7h-76Z" fill="#7b6a73"/><path d="M-36-9h76v-3h-76Z" fill="#c9836a"/>
            <path d="M-8-12v-11h22v11Z" fill="#efe4d0"/><path d="M-10-23h26v-3h-26Z" fill="#8d7aa0"/><path d="M-3-20h5v5h-5Zm8 0h5v5h-5Z" fill="var(--light, #f4d7a7)"/>
            <path d="M-26-12v-7h7v7Z" fill="#6f8a86"/><path d="M-44 0h-14m96 0h10" stroke="#fff8e9" stroke-width="1.6" stroke-linecap="round" opacity=".5"/></g></g>
          <g class="ambient-pass ambient-pass-back" style="--pass:131s;--motion-delay:-40s"><g class="ambient-float" transform="translate(0 352)">
            <g fill="#f4ecdd"><ellipse cx="0" cy="-3" rx="6" ry="3"/><circle cx="-5.5" cy="-7" r="2.4"/><ellipse cx="16" cy="-2.5" rx="4.6" ry="2.4"/><circle cx="12" cy="-5.6" r="1.9"/></g>
            <path d="M-8-7h-3m20.500 1.400h-2.500" stroke="#d99a55" stroke-width="1.4" stroke-linecap="round"/></g></g>
        </g>
        <g class="scene-season season-autumn" stroke="#fff8f1" stroke-linecap="round">
          <g class="ambient-rain ambient-rain-back" style="--motion-delay:-3.5s" stroke-width="1" opacity=".36">${rainLayer(true)}</g>
          <g class="ambient-rain" style="--motion-delay:-1.6s" stroke-width="1.5" opacity=".65">${rainLayer(false)}</g>
        </g>
        <g class="scene-season season-winter" fill="#f7f7f2">
          <path d="m24 224 34-33 35 33-9-5-26-22-26 23Zm195 11 34-31 34 31-9-4-25-21-25 21Zm65-11 35-34 35 34-9-4-26-24-26 24Z"/>
          ${snow}
        </g>
      </g>

      <!-- Valencia: warm plaster, a tower and palms by a garden path. -->
      <g class="scene-region region-valencia">
        <path d="M42 251q144-42 263-12t173-9v101H42Z" fill="var(--far, #c6b5ac)"/>
        <g fill="var(--houses, #dfbfa6)"><path d="M27 222h66v103H27Zm77 15h62v88h-62Zm77-59h35v147h-35Zm47 48h62v99h-62Zm74-20h76v119h-76Zm88 31h100v88H390Z"/></g>
        <g fill="var(--roof, #b49386)"><path d="M27 217h66v9H27Zm77 15h62v9h-62Zm72-61h45v12h-45Zm9-15h27v15h-27Zm5-13h17v13h-17Zm5-11h7v11h-7Zm30 87h68v10h-68Zm74-20h82v11h-82Zm88 31h103v10H387Z"/></g>
        <g fill="#fff3d8" opacity=".75"><path d="M190 197q8-12 17 0v18h-17Z"/><rect x="49" y="250" width="10" height="20" rx="4"/><rect x="124" y="259" width="10" height="20" rx="4"/><rect x="248" y="251" width="10" height="20" rx="4"/><rect x="326" y="238" width="10" height="20" rx="4"/><rect x="350" y="238" width="10" height="20" rx="4"/></g>
        <path d="M42 320q210-34 436-9v93H42Z" fill="var(--grass, #b2b99a)"/>
        <path d="M274 404q-9-52 31-86h19q-30 47-28 86Z" fill="#e7d8bd"/>
        <path d="M395 337q15-63-4-119l7-2q23 57 6 122Z" fill="#a78f73"/>
        <g fill="#84997f"><path d="M395 226q-32-23-57-7 19-34 55-2-12-43-42-40 35-15 48 39 10-40 42-31-30 5-37 34 37-25 60 1-30-15-62 8Z"/></g>
      </g>

      <!-- A changing tree keeps the season visible without relying on colour alone. -->
      <path d="M42 358h436v46H42Z" fill="#d3c9b7"/><path d="M42 355h436v4H42Z" fill="#ece3d0"/>
      <g class="scene-region region-valencia"><path d="M42 355h436v49H42Z" fill="#e7d8bd"/></g>
      <path d="M60 372h16m30 14h18m52-17h14m44 22h20m40-21h16m46 15h18m30-13h14" stroke="#b7ab98" stroke-width="1.4" stroke-linecap="round" opacity=".7"/>
      ${lamp(214, 392, 70)}
      <!-- A bench with a reader, and a pigeon that keeps hoping for crumbs. -->
      <g transform="translate(404 388)">
        <path d="M-24-22h48v4h-48Zm0 8h48v4h-48Z" fill="#a88869"/><path d="M-20-10V0m40-10V0M-21-24v14m42-14v14" stroke="#7f6753" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M-9-12h13v12" stroke="#4d4558" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
        <path d="M-14-29q5-4 10 0l1 17h-12Z" fill="#6f8a86"/>
        <g class="ambient-nod"><circle cx="-8" cy="-34" r="3.7" fill="#d8a983"/><path d="M-12-34.600a3.800 3.800 0 0 1 7.600-.400q-3.600-2.400-7.600.400Z" fill="#5a4038"/></g>
        <path d="M-6-22l8-2 7 3-7 2Z" fill="#fff5e3"/><path d="M-10-25l5 3" stroke="#6f8a86" stroke-width="2.4" stroke-linecap="round"/>
        <g transform="translate(40 0)"><g class="ambient-peck"><ellipse cx="0" cy="-4" rx="5" ry="3" fill="#8b8794"/><circle cx="4.500" cy="-7" r="2.200" fill="#8b8794"/><path d="M6.500-6.500l2.500 1" stroke="#d99a55" stroke-width="1.200" stroke-linecap="round"/><path d="M-1-1v2m3-2v2" stroke="#c9836a" stroke-width="1"/></g></g>
      </g>
      <!-- Two people who are glad to see each other. -->
      <g transform="translate(168 389)"><g class="ambient-sway">
        <path d="M-6-14V0M-2-14V0" stroke="#4d4558" stroke-width="3" stroke-linecap="round"/><path d="M3-14V0M7-14V0" stroke="#6a5a52" stroke-width="3" stroke-linecap="round"/>
        <path d="M-9-29q5-4 9 0l1 16h-11Z" fill="#c58f6b"/><path d="M0-30q5-4 10 0l1 17H0Z" fill="#8d7aa0"/>
        <path d="M-7-26q8 2 15 6M9-26q-8 2-15 6" stroke="#fff5e3" stroke-width="2.200" stroke-linecap="round" opacity=".55"/>
        <circle cx="-3.500" cy="-34" r="3.700" fill="#f0cdb0"/><circle cx="3.500" cy="-35" r="3.700" fill="#a9745a"/>
        <path d="M-7.300-34.600a3.800 3.800 0 0 1 7.400-1.200q-3.800-1.600-7.400 1.200Z" fill="#b98d5e"/><path d="M0-36a3.800 3.800 0 0 1 7.300.400q-3.600-2.400-7.300-.400Z" fill="#2f2629"/>
        <path class="ambient-heart" d="M0-46c-3-4-7 0-3.500 3.200L0-39.500l3.500-3.300C7-46 3-50 0-46Z" fill="#d98f8f"/>
      </g></g>
      <g class="scene-life">${nearLife()}</g>
      <g class="scene-season season-autumn" fill="#c98b4f">
        <path class="ambient-leaf" style="--motion-delay:-1s" d="M92 262q5-4 8 0-3 4-8 0Z"/><path class="ambient-leaf" style="--motion-delay:-4.6s" d="M118 276q5-4 8 0-3 4-8 0Z"/><path class="ambient-leaf" style="--motion-delay:-7.9s" d="M74 280q5-4 8 0-3 4-8 0Z"/>
      </g>
      <path d="M100 376q7-55-4-107m5 52-22-27m20-1 22-27" stroke="#a38b72" stroke-width="6" stroke-linecap="round"/>
      <g class="scene-season season-spring season-summer season-autumn" fill="var(--leaf, #c7aa6c)"><ellipse cx="96" cy="267" rx="35" ry="40"/><circle cx="72" cy="286" r="25"/><circle cx="121" cy="287" r="26"/></g>
      <g class="scene-season season-spring" fill="#f6d9dc"><circle cx="78" cy="264" r="5"/><circle cx="101" cy="246" r="5"/><circle cx="119" cy="280" r="5"/><circle cx="91" cy="292" r="5"/><circle cx="70" cy="287" r="4"/></g>
      <g class="scene-season season-summer"><path d="M151 381v-20" stroke="#849b7c" stroke-width="2"/><g fill="#fff0c9"><circle cx="151" cy="356" r="4"/><circle cx="146" cy="360" r="4"/><circle cx="156" cy="360" r="4"/><circle cx="151" cy="365" r="4"/></g><circle cx="151" cy="361" r="3" fill="#c9a565"/></g>
      <g class="scene-season season-autumn" fill="#b8926f"><path d="M128 380q10-8 16-1-4 7-16 1Zm-62 8q10-8 16-1-4 7-16 1Zm190-10q9-7 14-1-4 6-14 1Z"/></g>
      <g class="scene-season season-winter">
        <g class="scene-region region-kortrijk"><path d="m96 269-17-23m17 25 20-24m-38 48-15-17m58-12 14-13" stroke="#a38b72" stroke-width="3" stroke-linecap="round"/><path d="M42 356h436M42 297h436" stroke="#f8f7ee" stroke-width="4"/></g>
        <g class="scene-region region-valencia"><g fill="var(--leaf, #a4b58a)"><ellipse cx="96" cy="267" rx="35" ry="40"/><circle cx="72" cy="286" r="25"/><circle cx="121" cy="287" r="26"/></g><g fill="#edc17e"><circle cx="79" cy="265" r="5"/><circle cx="101" cy="248" r="5"/><circle cx="119" cy="281" r="5"/><circle cx="91" cy="293" r="5"/></g></g>
      </g>
      <path d="m336 35-75 369h20l76-369Z" fill="#fff9eb" opacity=".07"/>
    </g>

    <!-- Fine mullions leave the view open; the bottom of the frame becomes the shelf. -->
    <path d="M259 35v369" stroke="var(--wood, #c5a789)" stroke-width="9"/>
    <path d="M42 183h436" stroke="var(--wood, #c5a789)" stroke-width="7"/>
    <path d="M263 36v366M44 181h432" stroke="#fff4df" stroke-opacity=".28" stroke-width="2"/>
    <rect x="249" y="279" width="7" height="24" rx="3.5" fill="var(--wood-dark, #aa8d72)"/>
    <path d="M27 404h466l21 29H6Z" fill="var(--wood-light, #dfc6a9)"/>
    <path d="M6 433h508v10q0 5-5 5H11q-5 0-5-5Z" fill="var(--wood, #c5a789)"/>
    <path d="M17 433h486" stroke="#fff2dc" stroke-opacity=".5" stroke-width="2"/>
    <path d="M28 449h464v8H28Z" fill="#725e51" opacity=".07"/>

    <!-- A warm cup and a diary are also touch targets via the HTML overlay. -->
    <g class="scene-mug">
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
    </g>

    <g class="scene-diary">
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
    </g>

  </svg>`;
}

export function mountScenery() {
  document.querySelectorAll("[data-room-art]").forEach((node) => {
    node.innerHTML = roomIllustration(`cozy-${++sceneCount}`);
  });
}
