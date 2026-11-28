// The home screen is a room: the window a step back, a table in front, and the objects on the
// table are the way into each screen. Tapping one pushes the view toward it, plays a small
// move, then opens the screen.
import { CUPS, PASTRIES, PANE, front } from './room-art.js';
import { openingEvent } from './room-events.js';

const root = document.documentElement;
const ROUTES = { ask: 'ask', log: 'log', food: 'food', cycle: 'cycle', settings: 'settings' };
const ACTS = Object.keys(ROUTES).map((go) => `acting-${go}`);
const TAGS_KEY = 'bloom-room-tags-v1';
const LAMP_KEY = 'bloom-room-lamp-v1';
const DAY_MS = 86400000;
const EVENT_GAP_MS = 90000;

let navigate = () => {};
let drawn = '';
let lastEvent = 0;

const isTeaTime = () => ['evening', 'night'].includes(root.dataset.time);
const today = () => Math.floor(Date.now() / DAY_MS);

// A new cup every day, and another one when the drink changes from coffee to tea.
const cupOfTheMoment = () => CUPS[(today() * 2 + (isTeaTime() ? 1 : 0)) % CUPS.length];
const pastryOfTheDay = () => PASTRIES[today() % PASTRIES.length];

function draw() {
  document.getElementById('room-front').innerHTML = front(cupOfTheMoment(), pastryOfTheDay());
  root.style.setProperty('--drink', isTeaTime() ? '#c8894e' : '#95755f');
  drawn = `${today()}|${isTeaTime()}`;
}

function squareWindow() {
  document.querySelectorAll('.scene-back clipPath path').forEach((path) => path.setAttribute('d', PANE));
}

function showTags() {
  try {
    if (localStorage.getItem(TAGS_KEY) === 'seen') return;
    localStorage.setItem(TAGS_KEY, 'seen');
  } catch { /* Labels then show on every open. */ }
  root.classList.add('show-tags');
  setTimeout(() => root.classList.remove('show-tags'), 6000);
}

function setLamp(on) {
  root.classList.toggle('lamp-on', on);
  try { localStorage.setItem(LAMP_KEY, on ? 'on' : 'off'); } catch { /* The lamp then resets on the next open. */ }
}

function lampAtOpen() {
  let saved = null;
  try { saved = localStorage.getItem(LAMP_KEY); } catch { /* Fall through to the time of day. */ }
  root.classList.toggle('lamp-on', saved ? saved === 'on' : isTeaTime());
}

function rest() {
  root.classList.remove('going', 'leaving', ...ACTS);
}

function playEvent() {
  if (Date.now() - lastEvent < EVENT_GAP_MS) return;
  lastEvent = Date.now();
  setTimeout(openingEvent, 1100);
}

function open(go, target) {
  if (go === 'lamp') { setLamp(!root.classList.contains('lamp-on')); return; }
  if (root.classList.contains('going')) return;
  const box = target.getBoundingClientRect();
  const camera = document.getElementById('camera');
  const frame = camera.getBoundingClientRect();
  camera.style.transformOrigin = `${((box.x + box.width / 2 - frame.x) / frame.width) * 100}% ${((box.y + box.height / 2 - frame.y) / frame.height) * 100}%`;
  const wait = go === 'log' && !root.classList.contains('lamp-on') ? 420 : 0;
  if (wait) setLamp(true);
  setTimeout(() => root.classList.add(`acting-${go}`, 'going'), wait);
  setTimeout(() => root.classList.add('leaving'), wait + 760);
  setTimeout(() => { navigate(ROUTES[go]); setTimeout(rest, 300); }, wait + 1080);
}

// Redraws when the day or the drink has changed since the last drawing.
export function syncRoom() {
  if (drawn && drawn !== `${today()}|${isTeaTime()}`) draw();
}

// Coming back from another screen: the view settles back from a little closer.
export function enterRoom() {
  rest();
  root.classList.add('arriving');
  setTimeout(() => root.classList.remove('arriving'), 800);
  playEvent();
}

export function initRoom(options) {
  navigate = options.navigate;
  squareWindow();
  draw();
  lampAtOpen();
  const stage = document.getElementById('room-front');
  stage.addEventListener('click', (event) => {
    const target = event.target.closest('.thing');
    if (target) open(target.dataset.go, target);
  });
  stage.addEventListener('keydown', (event) => {
    const target = event.target.closest('.thing');
    if (target && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); open(target.dataset.go, target); }
  });
  showTags();
  playEvent();
}
