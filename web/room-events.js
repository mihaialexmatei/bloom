// One small event each time the room opens, picked from the time of day and the weather.
const root = document.documentElement;
const still = matchMedia('(prefers-reduced-motion: reduce)');
let playing = false;

export const EVENT_ART = `
  <g class="event" id="event-bird">
    <path d="M9-1 27-6l-1 7Z" fill="#6d5a4c"/>
    <ellipse cx="0" cy="0" rx="12.500" ry="8.500" fill="#8a7461"/>
    <ellipse cx="-5.500" cy="2.500" rx="7.500" ry="5.600" fill="#d9825b"/>
    <path class="bird-legs" d="M-2 7v6.500M3.500 7v6.500" stroke="#5a4a3e" stroke-width="1.400" stroke-linecap="round"/>
    <g class="bird-head"><circle cx="-11" cy="-6.500" r="6.200" fill="#8a7461"/><path d="M-16.500-7l-6.500 1.600 6.500 1.600Z" fill="#e0b25a"/><circle cx="-13" cy="-8" r="1.100" fill="#2a2431"/></g>
    <g class="bird-wing"><path d="M-5-3Q6-22 20-6 8-2-5-3Z" fill="#6d5a4c"/></g>
  </g>
  <g class="event" id="event-leaf"><path d="M0 0q9-12 22 0-11 11-22 0Z" fill="#c98a4b"/><path d="M1 0h19" stroke="#a36a34" stroke-width="1.200" stroke-linecap="round"/></g>
  <g class="event" id="event-star"><path d="M0 0-70 22" stroke="#fff6d8" stroke-width="2.200" stroke-linecap="round"/><circle r="2.600" fill="#fffbe9"/></g>
  <g class="event" id="event-drops">
    ${[[120, 150], [300, 110], [372, 200]].map(([x, y]) => `<g class="drop" data-x="${x}" data-y="${y}"><path d="M0-90V0" stroke="#ffffff" stroke-opacity=".22" stroke-width="2" stroke-linecap="round"/><path d="M0-7q5 6 0 9-5-3 0-9Z" fill="#ffffff" fill-opacity=".7"/></g>`).join('')}
  </g>`;

const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const play = (node, frames, options) => node.animate(frames, { fill: 'forwards', ...options }).finished;
const at = (x, y, turn = 0) => `translate(${x}px, ${y}px) rotate(${turn}deg)`;

async function bird() {
  const body = document.getElementById('event-bird');
  const wing = body.querySelector('.bird-wing');
  const head = body.querySelector('.bird-head');
  wing.style.transformOrigin = '-3px -3px';
  head.style.transformOrigin = '-8px -3px';
  const folded = { transform: 'rotate(24deg) scaleY(.32)' };
  const flap = () => wing.animate([{ transform: 'scaleY(1)' }, { transform: 'scaleY(-.75)' }], { duration: 95, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' });
  body.style.opacity = 1;

  let wings = flap();
  await play(body, [
    { transform: at(520, 300, -10) },
    { transform: at(410, 470, 6), offset: 0.55 },
    { transform: at(346, 610, -6), offset: 0.86 },
    { transform: at(330, 638, -24) },
  ], { duration: 1500, easing: 'cubic-bezier(.3, .1, .4, 1)' });
  wings.cancel();
  wing.animate([folded, folded], { duration: 1, fill: 'forwards' });
  await play(body, [{ transform: at(330, 638, -24) }, { transform: at(330, 640, 5) }, { transform: at(330, 639, 0) }], { duration: 320, easing: 'ease-out' });

  await wait(600);
  await play(head, [{ transform: 'rotate(0)' }, { transform: 'rotate(-22deg)' }], { duration: 140 });
  await wait(700);
  await play(head, [{ transform: 'rotate(-22deg)' }, { transform: 'rotate(14deg)' }], { duration: 120 });
  await wait(500);
  await play(head, [{ transform: 'rotate(14deg)' }, { transform: 'rotate(0)' }], { duration: 140 });
  for (const x of [312, 292]) {
    await play(body, [{ transform: at(x + 18, 639) }, { transform: at(x + 9, 631, -8) }, { transform: at(x, 639) }], { duration: 190, easing: 'ease-in-out' });
    await wait(260);
  }
  await wait(900);
  await play(head, [{ transform: 'rotate(0)' }, { transform: 'rotate(-18deg)' }, { transform: 'rotate(0)' }], { duration: 520 });
  await wait(1400);

  await play(body, [{ transform: at(292, 639) }, { transform: at(292, 642, 8) }], { duration: 130 });
  wings = flap();
  await play(body, [
    { transform: at(292, 642, 8) },
    { transform: at(250, 560, -26), offset: 0.3 },
    { transform: at(120, 380, -14), offset: 0.75 },
    { transform: at(-40, 250, -10) },
  ], { duration: 1300, easing: 'cubic-bezier(.5, 0, .7, .6)' });
  wings.cancel();
  body.style.opacity = 0;
}

async function leaf() {
  const node = document.getElementById('event-leaf');
  node.style.opacity = 1;
  await play(node, [
    { transform: at(-30, 180, 0) },
    { transform: at(70, 250, 160), offset: 0.5 },
    { transform: at(150, 300, 250) },
  ], { duration: 1300, easing: 'cubic-bezier(.3, .5, .4, 1)' });
  await play(node, [{ transform: at(150, 300, 250) }, { transform: at(152, 303, 242) }, { transform: at(150, 301, 252) }], { duration: 900, iterations: 2 });
  await play(node, [{ transform: at(150, 301, 252) }, { transform: at(156, 372, 268) }], { duration: 1600, easing: 'cubic-bezier(.5, 0, .6, 1)' });
  await play(node, [
    { transform: at(156, 372, 268) },
    { transform: at(300, 330, 420), offset: 0.5 },
    { transform: at(520, 420, 640) },
  ], { duration: 1200, easing: 'ease-in' });
  node.style.opacity = 0;
}

async function star() {
  const node = document.getElementById('event-star');
  await wait(700);
  await play(node, [
    { transform: 'translate(120px, 62px)', opacity: 0 },
    { opacity: 1, offset: 0.2 },
    { opacity: 1, offset: 0.7 },
    { transform: 'translate(350px, 134px)', opacity: 0 },
  ], { duration: 950, easing: 'cubic-bezier(.3, 0, .8, 1)' });
}

async function drops() {
  const group = document.getElementById('event-drops');
  group.style.opacity = 1;
  await Promise.all([...group.querySelectorAll('.drop')].map(async (drop, index) => {
    const x = Number(drop.dataset.x);
    const y = Number(drop.dataset.y);
    await wait(index * 450);
    await play(drop, [
      { transform: at(x, y), opacity: 0 },
      { transform: at(x, y + 30), opacity: 1, offset: 0.12 },
      { transform: at(x + 5, y + 150), offset: 0.45 },
      { transform: at(x - 3, y + 190), offset: 0.6 },
      { transform: at(x + 2, y + 420), opacity: 1, offset: 0.95 },
      { transform: at(x + 2, y + 470), opacity: 0 },
    ], { duration: 3600, easing: 'cubic-bezier(.5, 0, .5, 1)' });
  }));
  group.style.opacity = 0;
}

async function lampWakes() {
  root.classList.remove('lamp-on');
  await wait(700);
  for (const on of [true, false, true]) {
    root.classList.toggle('lamp-on', on);
    await wait(on ? 110 : 90);
  }
}

function choose() {
  const { time, weather, season, sky } = root.dataset;
  if (weather === 'rain') return drops;
  if (time === 'night') return sky === 'open' ? star : lampWakes;
  if (time === 'evening') return lampWakes;
  if (season === 'autumn' && Math.random() < 0.4) return leaf;
  return bird;
}

export async function openingEvent() {
  if (playing || still.matches) return;
  playing = true;
  try {
    await choose()();
  } finally {
    document.querySelectorAll('.event, .event *').forEach((n) => n.getAnimations().forEach((a) => a.cancel()));
    playing = false;
  }
}
