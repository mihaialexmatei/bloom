// A small, familiar view. Theme changes use the document's time, season and region.
// Decorative SVG; semantic HTML controls sit over the mug and diary.
// Ambient motion is defined in motion.css and suspended by the app's lifecycle controller.
let sceneCount = 0;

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
      <clipPath id="${id}-water"><path d="M42 318q216-24 436-1v87H42Z"/></clipPath>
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

      <!-- Kortrijk: a quiet row of roofs across the canal. -->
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
        <path d="M42 311q216-27 436-1v94H42Z" fill="var(--water, #b5b6c3)"/>
        <path d="M42 307q214-22 436-1v9q-216-18-436 1Z" fill="#ddd5c0"/>
        <g clip-path="url(#${id}-water)" stroke="#fff8e9" stroke-linecap="round">
          <g class="ambient-water" style="--motion-delay:-1.2s" stroke-width="3" opacity=".3"><path d="M162 345h45m18 20h66m91-26h39m-77 42h51"/></g>
          <g class="ambient-water ambient-water-back" style="--motion-delay:-4.3s" stroke-width="2" opacity=".18"><path d="M80 334h23m42 53h32m86-61h38m58 39h28m30 27h20"/></g>
          <g stroke-width="1.2" opacity=".24">
            <ellipse class="ambient-ripple" style="--motion-delay:-.8s" cx="205" cy="337" rx="11" ry="2.6"/>
            <ellipse class="ambient-ripple" style="--motion-delay:-2.6s" cx="344" cy="358" rx="14" ry="3.3"/>
            <ellipse class="ambient-ripple" style="--motion-delay:-4.1s" cx="437" cy="380" rx="10" ry="2.5"/>
          </g>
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
      <path d="M42 366q54-17 121 12l21 26H42Z" fill="var(--grass, #aab192)"/>
      <path d="M100 383q7-59-4-114m5 52-22-27m20-1 22-27" stroke="#a38b72" stroke-width="6" stroke-linecap="round"/>
      <g class="scene-season season-spring season-summer season-autumn" fill="var(--leaf, #c7aa6c)"><ellipse cx="96" cy="267" rx="35" ry="40"/><circle cx="72" cy="286" r="25"/><circle cx="121" cy="287" r="26"/></g>
      <g class="scene-season season-spring" fill="#f6d9dc"><circle cx="78" cy="264" r="5"/><circle cx="101" cy="246" r="5"/><circle cx="119" cy="280" r="5"/><circle cx="91" cy="292" r="5"/><circle cx="70" cy="287" r="4"/></g>
      <g class="scene-season season-summer"><path d="M151 381v-20" stroke="#849b7c" stroke-width="2"/><g fill="#fff0c9"><circle cx="151" cy="356" r="4"/><circle cx="146" cy="360" r="4"/><circle cx="156" cy="360" r="4"/><circle cx="151" cy="365" r="4"/></g><circle cx="151" cy="361" r="3" fill="#c9a565"/></g>
      <g class="scene-season season-autumn" fill="#b8926f"><path d="M136 344q14-14 21-3-4 11-21 3Zm-64 45q13-10 20-1-5 9-20 1Z"/><path d="M151 388v-9" stroke="#f2e1c5" stroke-width="4"/><path d="M140 379q11-15 23 0Z"/></g>
      <g class="scene-season season-winter">
        <g class="scene-region region-kortrijk"><path d="m96 269-17-23m17 25 20-24m-38 48-15-17m58-12 14-13" stroke="#a38b72" stroke-width="3" stroke-linecap="round"/><path d="M42 366q54-17 121 12" stroke="#f8f7ee" stroke-width="5"/></g>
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
