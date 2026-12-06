import { account, get, probe, put } from './api.js';
import { el } from './coach.js';

const DONE_PREFIX = 'bloom-onboarded-v1:';
const DIETS = [
  ['', 'Anything'],
  ['vegetarian', 'Vegetarian'],
  ['vegan', 'Vegan'],
  ['pescatarian', 'Pescatarian'],
];
const GOALS = [
  ['energy', 'More energy'],
  ['eat_better', 'Eat better'],
  ['stronger', 'Get stronger'],
  ['event', 'Event'],
];
const TOUR = [
  {
    eyebrow: 'Walk-around · 1 of 3',
    title: 'Your room, your pace',
    body: 'Tap any object on the table — mug for Chat, book for Log, treat for Food, plant for Cycle, pens for Settings — or swipe left and right between screens.',
  },
  {
    eyebrow: 'Walk-around · 2 of 3',
    title: 'Quoted from official sources',
    body: 'Every health answer cites EU, WHO or NHS guidelines word for word. Tap "How Bloom decided" under any reply to inspect every step.',
  },
  {
    eyebrow: 'Walk-around · 3 of 3',
    title: 'Calm and private',
    body: 'No guilt, no calorie shaming. Cycle tracking stays on your phone, and you can change your profile or export your data anytime in Settings.',
  },
];

function storageKey() {
  const person = account();
  return `${DONE_PREFIX}${person?.preferred_username || 'local'}`;
}

function isDone() {
  try { return Boolean(localStorage.getItem(storageKey())); } catch { return false; }
}

function markDone() {
  try { localStorage.setItem(storageKey(), 'yes'); } catch {}
}

function syncProfileForm(profile) {
  const form = document.getElementById('profile-form');
  if (!form) return;
  form.elements.diet.value = profile.diet ?? '';
  form.elements.goal.value = profile.goal ?? '';
  if (form.elements.age) form.elements.age.value = profile.age ?? '';
  form.elements.weight_kg.value = profile.weight_kg ?? '';
}

function pillGroup(options, selected, onPick) {
  const buttons = options.map(([value, label]) => {
    const button = el('button', {
      type: 'button',
      class: 'size-choice',
      'aria-pressed': String(selected === value),
      text: label,
    });
    button.addEventListener('click', () => {
      buttons.forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
      onPick(value);
    });
    return button;
  });
  return el('div', { class: 'onboard-pills' }, buttons);
}

function rangePicker(label, { min, max, fallback, unit, value, onChange }) {
  const read = el('span', { class: 'onboard-value', text: value != null ? `${value}${unit}` : '–' });
  const input = el('input', {
    type: 'range',
    min: String(min),
    max: String(max),
    value: String(value != null ? Math.round(value) : fallback),
    class: 'onboard-range',
    'aria-label': label,
  });
  const clear = el('button', { type: 'button', class: 'quiet-link onboard-clear', text: '×', 'aria-label': `Clear ${label}` });
  clear.hidden = value == null;
  input.addEventListener('input', () => {
    const n = Number(input.value);
    read.textContent = `${n}${unit}`;
    clear.hidden = false;
    onChange(n);
  });
  clear.addEventListener('click', () => {
    read.textContent = '–';
    clear.hidden = true;
    onChange(null);
  });
  return el('div', { class: 'onboard-picker' },
    el('div', { class: 'onboard-picker-head' }, el('span', { text: label }), el('div', { class: 'onboard-picker-read' }, read, clear)),
    input);
}

export async function initOnboarding({ openDialog }) {
  const dialog = document.getElementById('onboarding-dialog');
  const body = document.getElementById('onboarding-content');
  const replay = document.getElementById('tour-replay');
  if (!dialog || !body) return;

  let currentProfile = null;

  async function loadLatest() {
    if (!(await probe())) return null;
    try { currentProfile = await get('/profile'); } catch { return null; }
    return currentProfile;
  }

  function focusHeading() {
    const title = document.getElementById('onboarding-title');
    if (title) { title.tabIndex = -1; title.focus({ preventScroll: true }); }
  }

  function showTour(step = 0) {
    const item = TOUR[step];
    const dots = el('div', { class: 'onboard-dots', 'aria-hidden': 'true' },
      TOUR.map((_, idx) => el('span', { class: idx === step ? 'onboard-dot on' : 'onboard-dot' })));
    const next = el('button', {
      type: 'button',
      class: 'primary',
      text: step === TOUR.length - 1 ? 'Start using Bloom' : 'Next',
    });
    next.addEventListener('click', () => {
      if (step < TOUR.length - 1) showTour(step + 1);
      else { markDone(); dialog.close(); }
    });
    const back = el('button', {
      type: 'button',
      class: 'secondary',
      text: step === 0 ? 'Skip tour' : 'Back',
    });
    back.addEventListener('click', () => {
      if (step === 0) { markDone(); dialog.close(); }
      else showTour(step - 1);
    });
    body.replaceChildren(
      el('p', { class: 'eyebrow', text: item.eyebrow }),
      el('h2', { id: 'onboarding-title', text: item.title }),
      el('p', { text: item.body }),
      dots,
      el('div', { class: 'onboard-actions' }, back, next),
    );
    focusHeading();
  }

  function showSetup(profile) {
    const base = profile || {};
    const draft = {
      diet: base.diet ?? '',
      goal: base.goal ?? '',
      age: base.age ?? null,
      weight_kg: base.weight_kg ?? null,
    };
    const changed = new Set();
    const save = el('button', { type: 'button', class: 'primary', text: 'Continue' });
    const skip = el('button', { type: 'button', class: 'quiet-link', text: 'Skip setup' });

    save.addEventListener('click', async () => {
      save.disabled = true;
      if (changed.size > 0 && profile !== null) {
        const payload = {
          diet: changed.has('diet') ? (draft.diet || null) : (base.diet ?? null),
          goal: changed.has('goal') ? (draft.goal || null) : (base.goal ?? null),
          age: changed.has('age') ? draft.age : (base.age ?? null),
          weight_kg: changed.has('weight_kg') ? draft.weight_kg : (base.weight_kg ?? null),
          note: base.note ?? null,
        };
        try {
          currentProfile = await put('/profile', payload);
          syncProfileForm(currentProfile);
        } catch { /* Offline or transient error: still show the tour. */ }
      }
      markDone();
      showTour(0);
    });
    skip.addEventListener('click', () => {
      markDone();
      showTour(0);
    });

    body.replaceChildren(
      el('p', { class: 'eyebrow', text: 'Quick setup · optional' }),
      el('h2', { id: 'onboarding-title', text: 'A little about you' }),
      el('p', { text: 'Pick what you want to share, or skip right past.' }),
      el('div', { class: 'onboard-group' },
        el('span', { class: 'onboard-label', text: 'Diet' }),
        pillGroup(DIETS, draft.diet, (v) => { draft.diet = v; changed.add('diet'); })),
      el('div', { class: 'onboard-group' },
        el('span', { class: 'onboard-label', text: 'Goal' }),
        pillGroup(GOALS, draft.goal, (v) => { draft.goal = v; changed.add('goal'); })),
      el('div', { class: 'onboard-pickers' },
        rangePicker('Age', { min: 13, max: 120, fallback: 21, unit: '', value: draft.age, onChange: (v) => { draft.age = v; changed.add('age'); } }),
        rangePicker('Weight', { min: 30, max: 250, fallback: 68, unit: ' kg', value: draft.weight_kg, onChange: (v) => { draft.weight_kg = v; changed.add('weight_kg'); } })),
      el('p', { class: 'sheet-note', text: 'Weight is only used for sport calories — never sent to AI.' }),
      el('div', { class: 'onboard-actions' }, skip, save),
    );
    focusHeading();
  }

  dialog.addEventListener('close', markDone);
  replay?.addEventListener('click', async () => {
    const latest = await loadLatest();
    showSetup(latest);
    openDialog('onboarding-dialog', replay);
    focusHeading();
  });

  const params = new URLSearchParams(location.search);
  if (params.get('live') === '0') return;
  const latest = await loadLatest();
  if (!latest) return;
  const hasProfile = Boolean(latest.diet || latest.goal || latest.age || latest.weight_kg);
  if (isDone() || hasProfile) return;
  showSetup(latest);
  openDialog('onboarding-dialog');
  focusHeading();
}
