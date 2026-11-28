import { mountScenery } from './scenery.js';
import { BLOOM } from './content.js';
import { initRoomMotion } from './interactions.js';
import { getRecipes, getShoppingGroups } from './recipes.js';
import { initFood } from './food.js';
import { initActivity } from './activity.js';
import { createIcon, foodIcon } from './icons.js';
import { probe } from './api.js';
import { ask, showTrace } from './coach.js';
import { nudge } from './nudge.js';
import { fetchToday, applyToday, rememberSnooze, forgetSnooze } from './proactive.js';
import { initLife, setWeather } from './life.js';
import { initWeather } from './weather.js';
import { initPlant } from './plant.js';
import { isLive, setLive, refresh, liveTime, liveSeason, liveWeather } from './live.js';

const root = document.documentElement;
const routes = ['today', 'ask', 'food', 'log', 'settings'];
root.style.setProperty('--nav-count', routes.length);
const allowed = {
  time: ['morning', 'day', 'evening', 'night'],
  season: ['spring', 'summer', 'autumn', 'winter'],
  region: ['kortrijk', 'valencia'],
};
const defaults = { time: 'evening', season: 'autumn', region: 'kortrijk', view: 'today', pace: 'gentle', idea: '' };
const storageKey = 'bloom-room-preview-v1';
let saved = {};
try { saved = JSON.parse(sessionStorage.getItem(storageKey)) || {}; } catch { /* Storage is optional. */ }
const state = { ...defaults };
for (const [key, values] of Object.entries(allowed)) {
  if (values.includes(saved[key])) state[key] = saved[key];
}
if (['gentle', 'weekly', 'quiet'].includes(saved.pace)) state.pace = saved.pace;
if (['', 'later', 'pause'].includes(saved.idea)) state.idea = saved.idea;
const shoppingKey = 'bloom-room-shopping-v1';
const questionKey = 'bloom-room-question-v1';
// Live API state: the coach answers questions, the proactive engine decides Today's card.
let coachOnline = false;
let today = { key: '', response: null, card: null, pending: 0 };
let pickedItems = [];
try {
  const storedItems = JSON.parse(sessionStorage.getItem(shoppingKey));
  if (Array.isArray(storedItems)) pickedItems = storedItems.filter(item => typeof item === 'string');
} catch { /* The shopping list also works without storage. */ }
const picked = new Set(pickedItems);
let renderedFoodKey = '';
let food;

function readLocation() {
  const params = new URLSearchParams(location.hash.slice(1));
  for (const [key, values] of Object.entries(allowed)) {
    if (values.includes(params.get(key))) state[key] = params.get(key);
  }
  state.view = routes.includes(params.get('view')) ? params.get('view') : 'today';
}
function persist() {
  try {
    const { time, season, region, pace, idea } = state;
    sessionStorage.setItem(storageKey, JSON.stringify({ time, season, region, pace, idea }));
  } catch { /* The preview also works with storage disabled. */ }
}
function writeLocation(push = false) {
  const params = new URLSearchParams();
  params.set('view', state.view);
  for (const key of Object.keys(allowed)) params.set(key, state[key]);
  history[push ? 'pushState' : 'replaceState'](null, '', `#${params}`);
}
function fill(key, value) {
  document.querySelectorAll(`[data-copy="${key}"]`).forEach(node => { node.textContent = value; });
}

const seasonalIdeas = {
  kortrijk: {
    spring: ['A little spring on your plate.', 'Three easy ideas for the lighter days ahead.'],
    summer: ['Easy dinners for warmer days.', 'Simple seasonal food. Less time in the kitchen.'],
    autumn: ['Something warm for an autumn evening.', 'Three simple soups. A little extra for tomorrow.'],
    winter: ['A little warmth for colder days.', 'Three comforting ideas, at your own pace.'],
  },
  valencia: {
    spring: ['A little spring on your plate.', 'Artichokes, broad beans, and a few easy ideas.'],
    summer: ['Something fresh for a warm evening.', 'Tomatoes, chickpeas, and very little fuss.'],
    autumn: ['Something cozy for the evening.', 'Squash and lentils. A little extra for tomorrow.'],
    winter: ['A little sunshine on your plate.', 'Oranges, fennel, and a few bright dinners.'],
  },
};

function renderShopping() {
  const recipes = getRecipes(state.region, state.season);
  const selected = recipes.filter(recipe => food.isSelected(recipe.id));
  const groups = getShoppingGroups(state.region, state.season, selected.map(recipe => recipe.id));
  const container = document.getElementById('shopping-items');
  container.replaceChildren(...Object.entries(groups).map(([section, items]) => {
    const group = document.createElement('fieldset'); group.className = 'shopping-group';
    const legend = document.createElement('legend'); legend.textContent = section; group.append(legend);
    for (const item of items) {
      const id = `${state.region}-${state.season}:${item.id}`;
      const label = document.createElement('label');
      const checkbox = document.createElement('input'); checkbox.type = 'checkbox'; checkbox.checked = picked.has(id);
      checkbox.addEventListener('change', () => {
        checkbox.checked ? picked.add(id) : picked.delete(id);
        try { sessionStorage.setItem(shoppingKey, JSON.stringify([...picked])); } catch { /* Optional storage. */ }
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
    ? `Ingredients for ${selected.length} ${selected.length === 1 ? 'idea' : 'ideas'}. Check what you already have. Choose meals inside each recipe.`
    : 'A little room for your own plans.';
}
function renderFood() {
  const key = `${state.region}-${state.season}`;
  if (renderedFoodKey === key) return;
  renderedFoodKey = key;
  document.getElementById('meal-list').replaceChildren(...getRecipes(state.region, state.season).map(recipe => {
    const article = document.createElement('article'); article.className = 'meal';
    const button = document.createElement('button'); button.type = 'button'; button.className = 'meal-open';
    button.dataset.recipeId = recipe.id; button.setAttribute('aria-haspopup', 'dialog');
    const icon = document.createElement('span'); icon.className = 'food-icon'; icon.setAttribute('aria-hidden', 'true'); icon.append(createIcon(foodIcon(recipe)));
    const text = document.createElement('span'); text.className = 'meal-copy';
    const heading = document.createElement('span'); heading.className = 'meal-title'; heading.textContent = recipe.title;
    const body = document.createElement('span'); body.className = 'meal-description'; body.textContent = recipe.description;
    const meta = document.createElement('span'); meta.className = 'meal-meta'; meta.textContent = `${recipe.minutes} min · ${recipe.servings} portions`;
    const arrow = document.createElement('span'); arrow.className = 'meal-arrow'; arrow.setAttribute('aria-hidden', 'true'); arrow.textContent = '↗';
    text.append(heading, body, meta); button.append(icon, text, arrow); article.append(button); return article;
  }));
  renderShopping();
}
function render() {
  if (isLive()) { state.time = liveTime(state.region); state.season = liveSeason(state.region); }
  root.dataset.page = state.view;
  root.style.setProperty('--nav-index', routes.indexOf(state.view));
  for (const key of Object.keys(allowed)) root.dataset[key] = state[key];
  const place = BLOOM.regions[state.region];
  const content = place.seasons[state.season];
  const season = state.season[0].toUpperCase() + state.season.slice(1);
  const outside = liveWeather(state.region);
  const sky = { clear: 'Clear', cloudy: 'Cloudy', rain: 'Rain', snow: 'Snow' };
  fill('place', outside ? `${sky[outside.kind]} in ${place.name} · ${Math.round(outside.temperature_c)}°` : `${season} in ${place.name}`);
  setWeather(outside);
  fill('greeting', { morning: 'Good morning, Ada.', day: 'A little pause, Ada.', evening: 'Good evening, Ada.', night: 'Take it slow, Ada.' }[state.time]);
  const [title, description] = seasonalIdeas[state.region][state.season];
  fill('idea-title', nudge(state.time, outside));
  fill('idea-body', description);
  fill('idea-context', `${season} ingredients · vegetarian`);
  fill('food-season', `From the ${state.season} kitchen`);
  fill('treat', content.treat);
  document.getElementById('why-copy').textContent = `${season} ingredients in ${place.name}, your vegetarian preference, and simple meals that fit around your day.`;
  const quiet = state.pace === 'quiet';
  document.getElementById('daily-idea').hidden = Boolean(state.idea) || quiet;
  document.getElementById('idea-rest').hidden = !state.idea && !quiet;
  document.getElementById('idea-rest-message').textContent = quiet ? 'Bloom will wait until you ask.' : state.idea === 'pause' ? 'Food ideas are paused for this visit.' : 'Your idea is tucked away for this visit.';
  document.getElementById('undo-idea').textContent = quiet ? 'Change your preferences' : 'Bring it back';
  const form = document.getElementById('preferences-form');
  for (const key of Object.keys(allowed)) form.elements[key].value = state[key];
  form.elements.live.checked = isLive();
  form.elements.time.disabled = isLive();
  form.elements.season.disabled = isLive();
  form.elements.pace.value = state.pace;
  document.querySelectorAll('[data-view]').forEach(panel => { panel.hidden = panel.dataset.view !== state.view; });
  document.querySelectorAll('.navigation [data-route]').forEach(link => {
    if (link.dataset.route === state.view) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  document.title = `Bloom — ${state.view[0].toUpperCase() + state.view.slice(1)}`;
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue('--bg').trim();
  renderFood();
  syncToday();
}
// Asks the proactive engine for Today's card when the inputs it depends on change.
function syncToday() {
  if (!coachOnline) return;
  const key = ['time', 'season', 'region', 'pace', 'idea'].map(k => state[k]).join('|');
  if (key === today.key && today.response) { today.card = applyToday(today.response, state); return; }
  const id = ++today.pending;
  fetchToday(state).then(response => {
    if (id !== today.pending) return;
    today = { ...today, key, response };
    today.card = applyToday(response, state);
  }).catch(() => { /* Keep the preview's own card. */ });
}
function focusView() {
  const view = document.querySelector(`[data-view="${state.view}"]`);
  const heading = view.classList.contains('ask-reading') ? view.querySelector('.example-answer:not([hidden]) h2') : view.querySelector('h1');
  heading.focus({ preventScroll: true });
}
function navigate(view, push = true) {
  if (!routes.includes(view) || state.view === view) return;
  root.dataset.dir = routes.indexOf(view) > routes.indexOf(state.view) ? 'forward' : 'back';
  const show = () => {
    state.view = view;
    if (push) writeLocation(true);
    render();
    window.scrollTo({ top: 0, behavior: 'instant' });
  };
  if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) document.startViewTransition(show).finished.then(focusView);
  else { show(); focusView(); }
}
document.querySelector('.skip-link').addEventListener('click', event => {
  event.preventDefault();
  document.getElementById('main').focus();
});
document.querySelectorAll('[data-route]').forEach(link => {
  link.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault(); navigate(link.dataset.route);
  });
});
addEventListener('popstate', () => {
  readLocation(); render();
  focusView();
});
addEventListener('hashchange', () => { readLocation(); render(); });

const openers = new WeakMap();
function openDialog(id, opener = document.activeElement) {
  const dialog = document.getElementById(id);
  openers.set(dialog, opener);
  dialog.showModal();
  dialog.scrollTop = 0;
  document.body.style.overflow = 'hidden';
}
document.querySelectorAll('dialog').forEach(dialog => {
  dialog.querySelector('[data-close-dialog]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('keydown', event => {
    if (event.key !== 'Tab') return;
    const controls = [...dialog.querySelectorAll('button, a[href], input, select, textarea, summary, [tabindex="0"]')]
      .filter(node => !node.disabled && node.checkVisibility());
    const first = controls[0];
    const last = controls.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });
  dialog.addEventListener('close', () => {
    const anotherDialog = document.querySelector('dialog[open]');
    document.body.style.overflow = anotherDialog ? 'hidden' : '';
    if (anotherDialog) return;
    const opener = openers.get(dialog);
    const active = document.activeElement;
    // Native close events arrive later; preserve focus if the user has already moved on.
    if (active && active !== document.body && active !== opener && !dialog.contains(active) && active.checkVisibility()) return;
    // An idea may have been dismissed while its explanation was open.
    if (opener?.checkVisibility()) opener.focus({ preventScroll: true });
    else document.getElementById('undo-idea').focus({ preventScroll: true });
  });
  dialog.addEventListener('click', event => {
    const box = dialog.getBoundingClientRect();
    if (event.target === dialog && (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom)) dialog.close();
  });
});
document.getElementById('why-button').addEventListener('click', () => openDialog('why-dialog'));
document.getElementById('preferences-form').addEventListener('change', event => {
  const { name, value } = event.target;
  if (name === 'live') { setLive(event.target.checked); syncLive(); render(); return; }
  if (name === 'region') refresh(value).then(render);
  if (allowed[name]?.includes(value) || (name === 'pace' && ['gentle', 'weekly', 'quiet'].includes(value))) {
    state[name] = value; persist(); writeLocation(); render();
  }
});
document.getElementById('preferences-form').addEventListener('submit', event => event.preventDefault());
document.querySelectorAll('.ask-idea').forEach(button => button.addEventListener('click', () => {
  const box = document.getElementById('question');
  box.value = button.textContent;
  box.dispatchEvent(new Event('input'));
  box.focus();
}));
document.querySelectorAll('[data-idea-action]').forEach(button => button.addEventListener('click', () => {
  if (button.dataset.ideaAction === 'later') rememberSnooze(today.card);
  state.idea = button.dataset.ideaAction; persist(); render(); document.getElementById('why-dialog').close();
}));
document.getElementById('undo-idea').addEventListener('click', () => {
  if (state.pace === 'quiet') { navigate('settings'); return; }
  forgetSnooze();
  state.idea = ''; persist(); render(); document.getElementById('why-button').focus();
});
document.getElementById('why-quiet').addEventListener('click', () => openDialog('why-dialog'));

function disclosure(buttonId, panelId) {
  const button = document.getElementById(buttonId);
  const panel = document.getElementById(panelId);
  button.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    button.setAttribute('aria-expanded', String(!panel.hidden));
    if (!panel.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches) panel.animate([{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], { duration: 180, easing: 'ease-out' });
  });
}
disclosure('trace-toggle', 'trace-panel');
disclosure('live-trace-toggle', 'live-trace-panel');
disclosure('shopping-button', 'shopping-panel');
const traceSteps = [...document.querySelectorAll('.trace-list details')];
traceSteps.forEach(step => step.addEventListener('toggle', () => {
  if (step.open) traceSteps.forEach(other => { if (other !== step) other.open = false; });
}));
document.getElementById('example-button').addEventListener('click', event => {
  document.getElementById('live-answer').hidden = true;
  document.getElementById('trace-panel').hidden = false;
  document.getElementById('trace-toggle').setAttribute('aria-expanded', 'true');
  document.getElementById('example-answer').hidden = false;
  document.querySelector('[data-view="ask"]').classList.add('ask-reading');
  event.currentTarget.hidden = true;
  const heading = document.querySelector('#example-answer h2'); heading.tabIndex = -1; heading.focus({ preventScroll: true });
  heading.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'nearest' });
});
document.getElementById('back-to-question').addEventListener('click', () => {
  document.querySelector('[data-view="ask"]').classList.remove('ask-reading');
  document.getElementById('example-answer').hidden = true;
  document.getElementById('example-button').hidden = false;
  document.getElementById('question').focus();
});
probe().then(online => {
  coachOnline = online;
  if (!online) return;
  syncToday();
  document.getElementById('preview-note').textContent = 'Live coach · answers come from reviewed sources';
  document.querySelector('#question-form .send-button').setAttribute('aria-label', 'Ask Bloom');
});
document.getElementById('live-back').addEventListener('click', () => {
  document.querySelector('[data-view="ask"]').classList.remove('ask-reading');
  document.getElementById('live-answer').hidden = true;
  document.getElementById('example-button').hidden = false;
  document.getElementById('question').focus();
});
document.getElementById('question-form').addEventListener('submit', async event => {
  event.preventDefault();
  const input = document.getElementById('question');
  const status = document.getElementById('question-status');
  const send = event.currentTarget.querySelector('.send-button');
  if (!input.value.trim()) { status.textContent = 'Write a question first.'; input.focus(); return; }
  if (!coachOnline) coachOnline = await probe();
  if (!coachOnline) {
    status.textContent = 'Your question is kept here while you explore. The live coach isn’t running right now; try the sample below.';
    return;
  }
  const asked = input.value.trim();
  const page = document.querySelector('[data-view="ask"]');
  const wait = document.getElementById('ask-wait');
  const steps = [...wait.querySelectorAll('li')];
  document.getElementById('wait-question').textContent = asked;
  steps.forEach(step => step.classList.remove('on', 'now'));
  steps[0].classList.add('on', 'now');
  wait.hidden = false;
  page.classList.add('ask-waiting');
  let shown = 1;
  const pace = setInterval(() => {
    if (shown >= steps.length) return;
    steps[shown - 1].classList.remove('now');
    steps[shown].classList.add('on', 'now');
    shown += 1;
  }, 850);
  send.disabled = true;
  try {
    const trace = await ask(asked);
    status.textContent = '';
    showTrace(trace, asked);
    input.value = '';
    input.dispatchEvent(new Event('input'));
    document.getElementById('example-answer').hidden = true;
    document.getElementById('live-answer').hidden = false;
    document.getElementById('example-button').hidden = true;
    document.querySelector('[data-view="ask"]').classList.add('ask-reading');
    const heading = document.getElementById('live-title');
    heading.focus({ preventScroll: true });
    heading.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'nearest' });
  } catch {
    status.textContent = 'I couldn’t reach the live coach just now. Your question is kept here; try again in a moment.';
  } finally {
    clearInterval(pace);
    wait.hidden = true;
    page.classList.remove('ask-waiting');
    send.disabled = false;
  }
});
const question = document.getElementById('question');
try { question.value = sessionStorage.getItem(questionKey) || ''; } catch { /* Keep drafts in memory. */ }
question.addEventListener('input', () => {
  document.getElementById('question-status').textContent = '';
  try { sessionStorage.setItem(questionKey, question.value); } catch { /* Optional storage. */ }
});

readLocation();
mountScenery();
document.querySelectorAll('[data-icon]').forEach(node => node.replaceChildren(createIcon(node.dataset.icon)));
food = initFood({ getState: () => state, openDialog, onShoppingChange: renderShopping });
initActivity({ openDialog });
render();
writeLocation();
initRoomMotion({ navigate, openDialog });
initLife();
initWeather();
initPlant();
async function syncLive() {
  if (!isLive()) return;
  await refresh(state.region);
  render();
}
syncLive();
setInterval(syncLive, 10 * 60 * 1000);
setInterval(() => { if (isLive() && liveTime(state.region) !== state.time) render(); }, 60 * 1000);
