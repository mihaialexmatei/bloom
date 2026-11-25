// People who walk the way people do. Each gait starts from where the foot is (planted on the
// ground, then lifted and carried forward) and the hip and knee angles are worked out from that,
// so feet never slide and knees bend by themselves. Twenty frames per step cycle are written
// out as keyframes once, when the scene starts.

const THIGH = 8.3;
const SHIN = 8.3;
const ANKLE = 1.1;
const HIP = 17.7;
const FRAMES = 20;
const deg = (radians) => (radians * 180) / Math.PI;
const smooth = (u) => (1 - Math.cos(Math.PI * u)) / 2;

// stride: ground covered in one cycle. stance: share of the cycle a foot is on the ground.
export const GAITS = {
  'walk-short': { stride: 17.5, stance: 0.62, lift: 1.7, height: 16.45, bob: 0.4, arm: 14, lean: 2, elbow: 14 },
  walk: { stride: 21, stance: 0.6, lift: 2.1, height: 16.45, bob: 0.57, arm: 19, lean: 3, elbow: 18 },
  'walk-long': { stride: 24, stance: 0.58, lift: 2.4, height: 16.45, bob: 0.72, arm: 25, lean: 5, elbow: 22 },
  shuffle: { stride: 13.4, stance: 0.68, lift: 1, height: 15.9, bob: 0.25, arm: 7, lean: 9, elbow: 12 },
  run: { stride: 41, stance: 0.26, lift: 4.6, height: 16.14, bob: 0.5, arm: 34, lean: 8, elbow: 80, flight: true },
};

function footAt(gait, p) {
  const half = (gait.stride * gait.stance) / 2;
  if (p < gait.stance) {
    const u = p / gait.stance;
    const roll = u < 0.14 ? -16 * (1 - u / 0.14) : u > 0.68 ? 34 * ((u - 0.68) / 0.32) ** 1.4 : 0;
    const heel = u > 0.68 ? 1.1 * ((u - 0.68) / 0.32) : 0;
    return { x: half - 2 * half * u, lift: heel, roll };
  }
  const u = (p - gait.stance) / (1 - gait.stance);
  const lift = gait.lift * Math.sin(Math.PI * u ** 0.8) + 1.1 * (1 - u) ** 2;
  return { x: -half + 2 * half * smooth(u), lift, roll: 34 * (1 - u) ** 2 - 16 * u ** 2 };
}

// Walking: the hip is highest when a leg stands straight under the body and lowest as the heel
// lands. Running: lowest in the middle of the push, highest in the air.
function hipAt(gait, p) {
  const top = gait.stance / 2 + (gait.flight ? 0.25 : 0);
  return gait.height - gait.bob + gait.bob * Math.cos(4 * Math.PI * (p - top));
}

function legAt(gait, p) {
  const foot = footAt(gait, p);
  const dx = foot.x;
  const dy = hipAt(gait, p) - foot.lift;
  const reach = Math.min(Math.hypot(dx, dy), THIGH + SHIN - 0.05);
  const bend = Math.acos((THIGH ** 2 + reach ** 2 - SHIN ** 2) / (2 * THIGH * reach));
  const upper = Math.atan2(-dx, dy) - bend;
  const kx = -Math.sin(upper) * THIGH;
  const ky = Math.cos(upper) * THIGH;
  const lower = Math.atan2(-(dx - kx), dy - ky) - upper;
  return { upper: deg(upper), lower: deg(lower), shoe: foot.roll - deg(upper + lower) };
}

function armAt(gait, p) {
  const swing = Math.cos(2 * Math.PI * p);
  const forward = (1 - swing) / 2;
  return { upper: gait.arm * swing - (gait.flight ? 6 : 0), fore: -(gait.flight ? gait.elbow : 6 + gait.elbow * forward) };
}

function frames(name, part, value) {
  const steps = Array.from({ length: FRAMES + 1 }, (_, i) => `${((i / FRAMES) * 100).toFixed(1)}%{transform:${value(i / FRAMES)}}`);
  return `@keyframes ${name}-${part}{${steps.join('')}}`;
}

export function gaitStyles() {
  const turn = (angle) => `rotate(${angle.toFixed(1)}deg)`;
  return Object.entries(GAITS).map(([name, gait]) => {
    const at = (p) => p % 1;
    const rules = ['thigh', 'shin', 'shoe', 'arm', 'fore', 'bob', 'tilt', 'swing'].map((part) => {
      return `.cozy-room .rig-${name} .rig-${part}{animation:${name}-${part} var(--gait,1.1s) linear infinite;animation-delay:var(--phase,0s)}`;
    }).join('');
    return [
      frames(name, 'thigh', (p) => turn(legAt(gait, at(p)).upper)),
      frames(name, 'shin', (p) => turn(legAt(gait, at(p)).lower)),
      frames(name, 'shoe', (p) => turn(legAt(gait, at(p)).shoe)),
      frames(name, 'arm', (p) => turn(armAt(gait, at(p)).upper)),
      frames(name, 'fore', (p) => turn(armAt(gait, at(p)).fore)),
      frames(name, 'bob', (p) => `translateY(${(HIP - ANKLE - hipAt(gait, at(p))).toFixed(2)}px)`),
      frames(name, 'tilt', (p) => turn(gait.lean + 0.9 * Math.sin(4 * Math.PI * p))),
      frames(name, 'swing', (p) => turn(-gait.arm * 0.5 * Math.cos(2 * Math.PI * p))),
      rules,
    ].join('');
  }).join('');
}

const line = (d, colour, width) => `<path d="${d}" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;

function leg(look, far, tint) {
  const cloth = far ? tint(look.legs) : look.legs;
  const lower = look.shorts ? (far ? tint(look.skin) : look.skin) : cloth;
  const shoe = far ? tint(look.shoes) : look.shoes;
  const phase = far ? 'calc(var(--gait) * -.5)' : '0s';
  return `<g transform="translate(0 ${-HIP})"><g class="rig-thigh" style="--phase:${phase}">
    ${line(`M0 0V${THIGH}`, cloth, look.skirt ? 3.6 : 4.3)}
    <g transform="translate(0 ${THIGH})"><g class="rig-shin" style="--phase:${phase}">
      ${line(`M0 0V${SHIN - 0.4}`, lower, look.shorts ? 3 : 3.5)}
      <g transform="translate(0 ${SHIN})"><g class="rig-shoe" style="--phase:${phase}">
        <path d="M-1.900 ${ANKLE}v-1.300q0-1.300 1.500-1.300h1.300q.9 1.300 2.800 1.500 1.300.2 1.300 1.100Z" fill="${shoe}"/>
        <path d="M-1.900 ${ANKLE}h6.900" stroke="#f4efe6" stroke-width=".5" opacity="${look.sneakers ? 0.9 : 0}"/>
      </g></g>
    </g></g></g></g>`;
}

function hand(look, carry) {
  if (carry === 'cup') return `<path d="M-.9 5.200h3l-.4 3.600h-2.200Z" fill="#f4efe6"/><path d="M-1.100 5h3.400" stroke="#8a7461" stroke-width=".9"/>`;
  if (carry === 'tote') return `<g class="rig-swing"><path d="M-.6 6.600q-2 3.400-2 4.800h6q0-1.400-2-4.800" stroke="${look.accent}" stroke-width=".8" fill="none"/><path d="M-3.600 11h7.600l-.6 6.800h-6.400Z" fill="${look.accent}"/></g>`;
  if (carry === 'shopping') return `<g class="rig-swing"><path d="M-.6 6.600v3.400M1.600 6.600v3.400" stroke="#8a7461" stroke-width=".6"/><path d="M-3.400 10h7.200l-.8 7.400h-5.600Z" fill="#e9dfcf"/><path d="M-3.400 10h7.200" stroke="#cbbfa9" stroke-width=".7"/></g>`;
  return '';
}

function arm(look, far, tint, { pose = 'swing', carry = '' } = {}) {
  const sleeve = far ? tint(look.coat) : look.coat;
  const lower = look.sleeves ? sleeve : (far ? tint(look.skin) : look.skin);
  const skin = far ? tint(look.skin) : look.skin;
  const phase = far ? 'calc(var(--gait) * -.5)' : '0s';
  const fixed = { leash: [-26, -14], umbrella: [-8, -150], pocket: [8, -34], phone: [-18, -118], cup: [-6, -96], cane: [-20, -24] }[pose];
  const upper = fixed ? `transform="rotate(${fixed[0]})"` : `class="rig-arm" style="--phase:${phase}"`;
  const fore = fixed ? `transform="translate(0 6.400) rotate(${fixed[1]})"` : `transform="translate(0 6.400)"`;
  const inner = fixed ? '' : `class="rig-fore" style="--phase:${phase}"`;
  const held = pose === 'phone' ? `<path d="M-1.200 5.200h2.600v4.600h-2.600Z" fill="#3d3540"/><path d="M-.6 6h1.400v3h-1.400Z" fill="#cfe3f0"/>` : hand(look, pose === 'cup' ? 'cup' : carry);
  const cane = pose === 'cane' ? `<path d="M.4 5.600 5.200 22.400" stroke="#7a5f48" stroke-width="1" stroke-linecap="round"/>` : '';
  return `<g transform="translate(0 -27.600)"><g ${upper}>
    ${line('M0 0V6.400', sleeve, 3.3)}
    <g ${fore}><g ${inner}>${line('M0 0V5.400', lower, 2.9)}${pose === 'pocket' ? '' : `<circle cy="6.200" r="1.500" fill="${skin}"/>`}${held}${cane}</g></g>
  </g></g>`;
}

export function head(look, { hood = false, down = false } = {}) {
  const hair = look.hairStyle === 'long'
    ? `<path d="M-3.600-34.800a4.100 4.100 0 0 1 8.200-.6q-1.700-1.500-4.200-1.100-1.500 1.700-2.100 6-1.700-1.100-1.900-4.300Z" fill="${look.hair}"/><path class="hair-sway" d="M-2.800-33q-2.400 3.600-1.300 7.600" stroke="${look.hair}" stroke-width="2.600" stroke-linecap="round"/>`
    : look.hairStyle === 'bun'
      ? `<path d="M-3.500-34.600a4.100 4.100 0 0 1 8.100-.8q-3.900-2.100-8.100.8Z" fill="${look.hair}"/><circle cx="-3" cy="-37.600" r="2" fill="${look.hair}"/>`
      : look.hairStyle === 'bald'
        ? `<path d="M-3.300-33.400q-.4-3 1.400-4.400" stroke="${look.hair}" stroke-width="1.200" stroke-linecap="round" fill="none"/>`
        : `<path d="M-3.500-34.600a4.100 4.100 0 0 1 8.100-.8q-3.900-2.100-8.100.8Z" fill="${look.hair}"/>`;
  const hat = look.hat === 'beanie' ? `<path d="M-3.900-35.600a4.300 4.300 0 0 1 8.600 0Z" fill="${look.accent}"/><circle cx=".4" cy="-40" r="1.300" fill="${look.accent}"/>`
    : look.hat === 'cap' ? `<path d="M-3.700-35.600a4.200 4.200 0 0 1 8.200-.4h3.200v1.200h-11.600Z" fill="${look.accent}"/>` : '';
  const glasses = look.glasses ? `<path d="M1.400-34.200h3.400" stroke="#3d3540" stroke-width=".7"/>` : '';
  const cover = hood ? `<path class="if-rain" d="M-4.500-31.500a4.900 4.900 0 0 1 9.400-4.400q.6 2.100-.2 4.400Z" fill="${look.coat}"/>` : '';
  return `<g transform="rotate(${down ? 16 : 0} .5 -31)"><path d="M-.6-31.500h2.400v2.400h-2.400Z" fill="${look.skin}"/>
    <circle cx=".5" cy="-34.300" r="4" fill="${look.skin}"/>${hair}${hat}${glasses}${cover}</g>`;
}

function torso(look) {
  const hem = look.longCoat ? -8 : look.skirt ? -10.500 : -14;
  const width = look.longCoat || look.skirt ? 6.200 : 5.200;
  const scarf = look.scarf ? `<path d="M-3.800-31.200h8.200v3h-8.200Z" fill="${look.accent}"/><path class="hair-sway" d="M-3.200-29v5.600" stroke="${look.accent}" stroke-width="2.400" stroke-linecap="round"/>` : '';
  const strap = look.bag === 'crossbody' ? `<path d="M-4-29 4-17" stroke="#5a4a3e" stroke-width=".9"/><path d="M2.400-18.600h4.600v4.200h-4.600Z" fill="#8a6d50"/>` : '';
  const pack = look.bag === 'backpack' ? `<path d="M-5.200-29.200q-4.600.4-4.200 9.400.2 2.200 2.400 2.200h2.400Z" fill="${look.accent}"/><path d="M-8.600-24h3" stroke="#3a3044" stroke-opacity=".25" stroke-width=".8"/>` : '';
  return `${pack}<path d="M-5-29.800q5-2.700 10 0l${(width - 5).toFixed(1)} ${(hem + 29.8).toFixed(1)}q-${width} 2.600-${(width * 2).toFixed(1)} 0Z" fill="${look.coat}"/>
    <path d="M2.600-30.400 ${(width - 0.6).toFixed(1)} ${hem}q-1.600.7-3 .9Z" fill="#3a3044" opacity=".1"/>${scarf}${strap}`;
}

function umbrella(look) {
  return `<g class="umbrella"><path d="M4.500-24.500V-46" stroke="#5f5766" stroke-width="1"/><path d="M-10-44q14.500-13 29 0Z" fill="${look.accent}"/>
    <path d="M-10-44q4.800-2.600 9.600 0 4.800-2.600 9.700 0 4.800-2.600 9.700 0" stroke="#3d3540" stroke-opacity=".18" stroke-width=".8" fill="none"/></g>`;
}

// style: swing | pocket | phone | cup | tote | shopping | cane. hold: '' | leash | umbrella.
export function person(look, tint, { gait = 'walk', style = 'swing', hold = '', extra = '', hood = false } = {}) {
  const pose = ['pocket', 'phone', 'cup', 'cane'].includes(style) ? style : 'swing';
  const carry = ['tote', 'shopping'].includes(style) ? style : '';
  const front = hold === 'umbrella'
    ? `<g class="if-rain">${arm(look, false, tint, { pose: 'umbrella' })}${umbrella(look)}</g><g class="if-dry">${arm(look, false, tint, { pose, carry })}</g>`
    : arm(look, false, tint, { pose: hold === 'leash' ? 'leash' : pose, carry });
  const back = arm(look, true, tint, { pose: style === 'pocket' ? 'pocket' : 'swing' });
  return `<g class="rig-${gait}"><g class="rig-bob">
    <g transform="translate(0 ${-HIP})"><g class="rig-tilt"><g transform="translate(0 ${HIP})">${back}</g></g></g>
    ${leg(look, true, tint)}
    <g transform="translate(0 ${-HIP})"><g class="rig-tilt"><g transform="translate(0 ${HIP})">
      ${torso(look)}</g></g></g>
    ${leg(look, false, tint)}
    <g transform="translate(0 ${-HIP})"><g class="rig-tilt"><g transform="translate(0 ${HIP})">
      ${head(look, { hood, down: style === 'phone' })}${front}${extra}</g></g></g>
  </g></g>`;
}
