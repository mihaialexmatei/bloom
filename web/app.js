// The app shell: which screen is showing, the menu, and the settings that drive the window.
import { mountScenery } from './scenery.js';
import { BLOOM } from './content.js';
import { getRecipes, getShoppingGroups } from './recipes.js';
import { initFood } from './food.js';
import { initActivity } from './activity.js';
import { initGoals } from './goals.js';
import { initReview } from './review.js';
import { initProactive } from './proactive.js';
import { createIcon, foodIcon } from './icons.js';
import { probe } from './api.js';
import { initChat } from './chat.js';
import { initAccount } from './account.js';
import { initCycle } from './cycle.js';
import { initProfile } from './profile.js';
import { initOnboarding } from './onboarding.js';
import { initConnect } from './connect.js';
import { enterRoom, initRoom, syncRoom } from './room.js';
import { initLife, setWeather } from './life.js';
import { initWeather } from './weather.js';
import { initPlant } from './plant.js';
import { isLive, setLive, refresh, liveTime, liveSeason, liveWeather } from './live.js';

const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const ROUTES = ['today', 'ask', 'log', 'food', 'cycle', 'settings'];
const TITLES = { today: 'Home', ask: 'Chat', log: 'Log', food: 'Food', cycle: 'Cycle', settings: 'Settings' };
const CHOICES = {
  time: ['morning', 'day', 'evening', 'night'],
  season: ['spring', 'summer', 'autumn', 'winter'],
  region: ['kortrijk', 'valencia'],
};
const LIVE_NOTE = 'Following the real clock and weather — switch this off to choose.';
const PICK_NOTE = 'Choose the time of day and season below.';
const STATE_KEY = 'bloom-room-preview-v1';
const SHOPPING_KEY = 'bloom-room-shopping-v1';

const state = { time: 'evening', season: 'autumn', region: 'kortrijk', view: 'today' };
const picked = new Set();
let renderedFood = '';
let food;
let proactive;

function restore() {
  try {
    const saved = JSON.parse(localStorage.getItem(STATE_KEY)) || {};
    for (const [key, values] of Object.entries(CHOICES)) if (values.includes(saved[key])) state[key] = saved[key];
    const items = JSON.parse(sessionStorage.getItem(SHOPPING_KEY));
    if (Array.isArray(items)) items.filter((item) => typeof item === 'string').forEach((item) => picked.add(item));
  } catch { /* The app also works without storage. */ }
}

function persist() {
  try {
    const { time, season, region } = state;
    localStorage.setItem(STATE_KEY, JSON.stringify({ time, season, region }));
  } catch { /* Nothing to keep. */ }
}

function readLocation() {
  const params = new URLSearchParams(location.hash.slice(1));
  for (const [key, values] of Object.entries(CHOICES)) if (values.includes(params.get(key))) state[key] = params.get(key);
  state.view = ROUTES.includes(params.get('view')) ? params.get('view') : 'today';
}

function writeLocation(push = false) {
  const params = new URLSearchParams({ view: state.view, time: state.time, season: state.season, region: state.region });
  history[push ? 'pushState' : 'replaceState'](null, '', `#${params}`);
}

function shareLocation() {
  if (window.top === window.self) return;
  try { window.top.dispatchEvent(new Event('bloom-view-changed')); } catch {}
}

function renderShopping() {
  const recipes = getRecipes(state.region, state.season);
  const selected = recipes.filter((recipe) => food.isSelected(recipe.id));
  const groups = getShoppingGroups(state.region, state.season, selected.map((recipe) => recipe.id));
  const container = document.getElementById('shopping-items');
  container.replaceChildren(...Object.entries(groups).map(([section, items]) => {
    const group = document.createElement('fieldset'); group.className = 'shopping-group';
    const legend = document.createElement('legend'); legend.textContent = section; group.append(legend);
    for (const item of items) {
      const id = `${state.region}-${state.season}:${item.id}`;
      const label = document.createElement('label');
      const checkbox = document.createElement('input'); checkbox.type = 'checkbox'; checkbox.checked = picked.has(id);
      checkbox.addEventListener('change', () => {
        if (checkbox.checked) picked.add(id); else picked.delete(id);
        try { sessionStorage.setItem(SHOPPING_KEY, JSON.stringify([...picked])); } catch { /* Nothing to keep. */ }
      });
      const text = document.createElement('span'); text.textContent = `${item.name} · ${item.amount}`;
      label.append(checkbox, text); group.append(label);
    }
    return group;
  }));
  if (!selected.length) {
    const empty = document.createElement('p'); empty.className = 'list-note';
    empty.textContent = 'Your list is clear. Open a meal to add its ingredients.';
    container.append(empty);
  }
  document.querySelector('#shopping-panel .list-note').textContent = selected.length
    ? `Ingredients for ${selected.length} ${selected.length === 1 ? 'idea' : 'ideas'}. Check what you already have.`
    : 'A little room for your own plans.';
}

function renderFood() {
  const key = `${state.region}-${state.season}`;
  if (renderedFood === key) return;
  renderedFood = key;
  document.getElementById('meal-list').replaceChildren(...getRecipes(state.region, state.season).map((recipe) => {
    const article = document.createElement('article'); article.className = 'meal';
    const button = document.createElement('button'); button.type = 'button'; button.className = 'meal-open';
    button.dataset.recipeId = recipe.id; button.setAttribute('aria-haspopup', 'dialog');
    const icon = document.createElement('span'); icon.className = 'food-icon'; icon.setAttribute('aria-hidden', 'true'); icon.append(createIcon(foodIcon(recipe)));
    const text = document.createElement('span'); text.className = 'meal-copy';
    const heading = document.createElement('span'); heading.className = 'meal-title'; heading.textContent = recipe.title;
    const body = document.createElement('span'); body.className = 'meal-description'; body.textContent = recipe.description;
    const meta = document.createElement('span'); meta.className = 'meal-meta'; meta.textContent = `${recipe.minutes} min · ${recipe.servings} portions`;
    text.append(heading, body, meta); button.append(icon, text); article.append(button); return article;
  }));
  renderShopping();
}

function syncMotion() {
  const resting = reduced.matches || document.hidden || state.view !== 'today';
  root.dataset.ambient = resting ? 'paused' : 'running';
}

function render() {
  if (isLive()) { state.time = liveTime(state.region); state.season = liveSeason(state.region); }
  root.dataset.page = state.view;
  root.style.setProperty('--nav-index', ROUTES.indexOf(state.view));
  for (const key of Object.keys(CHOICES)) root.dataset[key] = state[key];
  setWeather(liveWeather(state.region));
  syncMotion();
  const place = BLOOM.regions[state.region];
  document.querySelectorAll('[data-copy="food-season"]').forEach((node) => { node.textContent = `${state.season[0].toUpperCase()}${state.season.slice(1)} kitchen`; });
  const form = document.getElementById('preferences-form');
  for (const key of Object.keys(CHOICES)) form.elements[key].value = state[key];
  form.elements.live.checked = isLive();
  form.elements.time.disabled = isLive();
  form.elements.season.disabled = isLive();
  document.getElementById('live-note').textContent = isLive() ? LIVE_NOTE : PICK_NOTE;
  document.querySelectorAll('[data-view]').forEach((panel) => { panel.hidden = panel.dataset.view !== state.view; });
  document.querySelectorAll('.navigation [data-route]').forEach((link) => {
    if (link.dataset.route === state.view) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
  });
  document.title = `Bloom — ${TITLES[state.view]}`;
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue(state.view === 'today' ? '--room-bar' : '--bg').trim();
  const scheme = document.querySelector('meta[name="color-scheme"]');
  if (scheme) scheme.content = state.time === 'night' ? 'only dark' : 'only light';
  renderFood();
  if (state.view === 'food') proactive?.refresh();
  syncRoom();
  shareLocation();
}

function navigate(view, push = true) {
  if (!ROUTES.includes(view) || state.view === view) return;
  root.dataset.dir = ROUTES.indexOf(view) > ROUTES.indexOf(state.view) ? 'forward' : 'back';
  state.view = view;
  if (push) writeLocation(true);
  render();
  window.scrollTo({ top: 0, behavior: 'instant' });
  if (view === 'today') enterRoom();
  document.querySelector(`[data-view="${view}"] h1`).focus({ preventScroll: true });
}

const openers = new WeakMap();
function openDialog(id, opener = document.activeElement) {
  const dialog = document.getElementById(id);
  openers.set(dialog, opener);
  dialog.showModal();
  dialog.scrollTop = 0;
}

function listen() {
  document.querySelectorAll('[data-route]').forEach((link) => link.addEventListener('click', (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    navigate(link.dataset.route);
  }));
  addEventListener('popstate', () => { readLocation(); render(); if (state.view === 'today') enterRoom(); });
  addEventListener('hashchange', () => { readLocation(); render(); });
  document.addEventListener('visibilitychange', syncMotion);
  reduced.addEventListener('change', syncMotion);
  document.querySelector('.skip-link').addEventListener('click', (event) => { event.preventDefault(); document.getElementById('main').focus(); });
  document.querySelectorAll('dialog').forEach((dialog) => {
    dialog.querySelectorAll('[data-close-dialog]').forEach((button) => button.addEventListener('click', () => dialog.close()));
    dialog.addEventListener('close', () => openers.get(dialog)?.focus?.({ preventScroll: true }));
    dialog.addEventListener('click', (event) => {
      const box = dialog.getBoundingClientRect();
      const outside = event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom;
      if (event.target === dialog && outside) dialog.close();
    });
  });
  document.getElementById('preferences-form').addEventListener('change', (event) => {
    const { name, value } = event.target;
    if (name === 'live') { setLive(event.target.checked); persist(); syncLive(); render(); return; }
    if (name === 'region') refresh(value).then(render);
    if (CHOICES[name]?.includes(value)) { state[name] = value; persist(); writeLocation(); render(); }
  });
  document.getElementById('preferences-form').addEventListener('submit', (event) => event.preventDefault());
  const shopping = document.getElementById('shopping-button');
  shopping.addEventListener('click', () => {
    const panel = document.getElementById('shopping-panel');
    panel.hidden = !panel.hidden;
    shopping.setAttribute('aria-expanded', String(!panel.hidden));
  });
  initSwipe();
}

function canSwipeFrom(target) {
  if (!target || target.closest('dialog, input, textarea, select, [contenteditable]')) return false;
  let node = target;
  while (node && node !== document.body) {
    const ox = getComputedStyle(node).overflowX;
    if ((ox === 'auto' || ox === 'scroll') && node.scrollWidth > node.clientWidth + 4) return false;
    node = node.parentElement;
  }
  return !document.querySelector('dialog[open]');
}

function initSwipe() {
  let start = null;
  document.addEventListener('touchstart', (event) => {
    if (event.touches.length !== 1 || !canSwipeFrom(event.target)) { start = null; return; }
    const t = event.touches[0];
    if (t.clientX < 20 || t.clientX > innerWidth - 20) { start = null; return; }
    start = { x: t.clientX, y: t.clientY, time: Date.now() };
  }, { passive: true });
  document.addEventListener('touchcancel', () => { start = null; }, { passive: true });
  document.addEventListener('touchend', (event) => {
    if (!start || event.changedTouches.length !== 1) return;
    const t = event.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    const dt = Date.now() - start.time;
    start = null;
    if (dt > 600 || Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
    const index = ROUTES.indexOf(state.view);
    const next = dx < 0 ? index + 1 : index - 1;
    if (next >= 0 && next < ROUTES.length) navigate(ROUTES[next]);
  }, { passive: true });
}

async function syncLive() {
  if (!isLive()) return;
  await refresh(state.region);
  render();
}

root.style.setProperty('--nav-count', ROUTES.length);
restore();
readLocation();
mountScenery();
document.querySelectorAll('[data-icon]').forEach((node) => node.replaceChildren(createIcon(node.dataset.icon)));
food = initFood({ getState: () => state, openDialog, onShoppingChange: renderShopping });
const activity = initActivity({ openDialog });
const goals = initGoals({ openDialog });
const review = initReview();
proactive = initProactive({ getState: () => state, online: probe });
initChat({ online: probe, onLogged: () => { food.refreshLogs(); activity.refresh(); goals.refresh(); review.refresh(); } });
initAccount({ openDialog });
initCycle();
initProfile();
initOnboarding({ openDialog });
probe().then(initConnect);
listen();
render();
initRoom({ navigate });
writeLocation();
shareLocation();
initLife();
initWeather();
initPlant();
syncLive();
setInterval(syncLive, 10 * 60 * 1000);
setInterval(() => { if (isLive() && liveTime(state.region) !== state.time) render(); }, 60 * 1000);
