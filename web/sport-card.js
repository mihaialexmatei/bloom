import { post, put } from './api.js';

// The sport confirm card, the meal card's twin: one sentence in, a short summary out, nothing saved
// until Save. Inside the details each activity has its minutes, easy / moderate / hard and, for
// sports that cover ground, a distance. MET, Compendium code and kcal stay in the details too.
// A saved session from the recent list opens in the same card to be corrected (editSportCard).

export const EFFORTS = { light: 'Easy', moderate: 'Moderate', vigorous: 'Hard' };
const MAX_MINUTES = 600;
const NOTE_MAX = 500;
// Sports where a distance means something. An activity that already has one always shows it.
const DISTANCE_SPORTS = new Set(['walking', 'running', 'hiking', 'cycling', 'mountain_biking', 'swimming', 'inline_skating', 'ice_skating', 'skiing', 'rowing_machine']);
// The latest card opened in each container. An answer for an older card leaves a newer one alone.
const latest = new WeakMap();

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function button(className, text, onClick) {
  const element = node('button', className, text);
  element.type = 'button';
  element.addEventListener('click', onClick);
  return element;
}

function close(container) {
  container.replaceChildren();
  container.hidden = true;
}

function message(container, text) {
  const note = node('p', 'meal-card-message', text);
  note.setAttribute('role', 'status');
  container.replaceChildren(note);
}

function numbers(item) {
  if (item.changed) return 'Numbers update after saving.';
  if (item.met === null) return 'Saved by name, without a MET value.';
  const parts = [`MET ${item.met}`, `Compendium ${item.compendium_code}`];
  if (item.kcal !== null) parts.push(`≈ ${item.kcal} kcal`);
  return parts.join(' · ');
}

function guessed(item) {
  const parts = [];
  if (item.duration_source === 'assumed') parts.push('the minutes');
  if (item.intensity_source === 'assumed') parts.push('the effort');
  return parts.length ? `Bloom guessed ${parts.join(' and ')}. Change them if they’re off.` : null;
}

function numberInput(className, label, value, { min, max, step, unit, onChange }) {
  const wrap = node('label', 'meal-card-grams');
  const input = node('input', className);
  input.type = 'number';
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.inputMode = step < 1 ? 'decimal' : 'numeric';
  input.value = value ?? '';
  input.setAttribute('aria-label', label);
  input.addEventListener('change', () => onChange(input));
  wrap.append(input, ` ${unit}`);
  return wrap;
}

function activityRow(item, update, onLeaveOut) {
  const row = node('li', 'meal-card-item');
  const line = node('div', 'meal-card-name-row');
  const leave = button('quiet-link meal-card-leave', 'Leave out', onLeaveOut);
  leave.setAttribute('aria-label', `Leave out ${item.name}`);
  const askName = !item.sport_id && item.suggestions?.length;
  line.append(node('p', 'meal-card-name', askName ? `I don’t know “${item.name}” yet. Is it one of these?` : item.name), leave);
  row.append(line);
  if (askName) {
    const choices = node('div', 'meal-card-sizes sport-card-suggestions');
    for (const suggestion of item.suggestions) {
      choices.append(button('size-choice', suggestion.name, () => update({
        sport_id: suggestion.sport_id, name: suggestion.name, suggestions: [], changed: true,
      })));
    }
    row.append(choices);
  }

  const controls = node('div', 'meal-card-sizes');
  controls.append(numberInput('', `Minutes of ${item.name}`, item.duration_min, {
    min: 1, max: MAX_MINUTES, step: 1, unit: 'min',
    onChange: input => {
      const minutes = Number(input.value);
      // The API refuses these; keep the last good value instead.
      if (!Number.isInteger(minutes) || minutes < 1 || minutes > MAX_MINUTES) { input.value = String(item.duration_min); return; }
      update({ duration_min: minutes, duration_source: 'edited', changed: true });
    },
  }));
  const efforts = node('div', 'meal-card-sizes');
  efforts.setAttribute('role', 'group');
  efforts.setAttribute('aria-label', `Effort of ${item.name}`);
  for (const [intensity, label] of Object.entries(EFFORTS)) {
    const choice = button('size-choice', label, () => update({ intensity, intensity_source: 'edited', changed: true }));
    choice.setAttribute('aria-pressed', String(item.intensity === intensity));
    efforts.append(choice);
  }
  controls.append(efforts);
  if (item.distance_km !== null || DISTANCE_SPORTS.has(item.sport_id)) {
    controls.append(numberInput('', `Distance of ${item.name} in km (optional)`, item.distance_km, {
      min: 0.01, max: 1000, step: 0.01, unit: 'km',
      onChange: input => {
        if (input.value === '') { update({ distance_km: null }); return; }
        const km = Number(input.value);
        if (!Number.isFinite(km) || km <= 0 || km > 1000) { input.value = item.distance_km ?? ''; return; }
        update({ distance_km: km });
      },
    }));
  }
  row.append(controls);
  const hint = guessed(item);
  if (hint) row.append(node('p', 'meal-card-numbers', hint));
  row.append(node('p', 'meal-card-numbers', numbers(item)));
  return row;
}

function payload(items) {
  return items.map(item => ({
    sport_id: item.sport_id,
    name: item.sport_id ? null : item.name,
    duration_min: item.duration_min,
    duration_source: item.duration_source,
    intensity: item.intensity,
    intensity_source: item.intensity_source,
    distance_km: item.distance_km,
  }));
}

function render(container, session, card, items, onSaved) {
  const title = node('h3', 'meal-card-title', card.title);
  title.tabIndex = -1;
  const parts = session.editing ? [node('p', 'eyebrow', 'Changing an activity'), title] : [title];

  const details = node('details', 'meal-card-details');
  details.append(node('summary', '', 'Show time and effort'));
  const list = node('ul', 'meal-card-items');
  // Redraw keeps the details open and the focus near where it was.
  const redraw = () => {
    const open = details.open;
    render(container, session, card, items, onSaved);
    container.querySelector('.meal-card-details').open = open;
  };
  items.forEach((item, index) => {
    list.append(activityRow(
      item,
      changes => { items[index] = { ...item, ...changes }; redraw(); },
      () => { items.splice(index, 1); redraw(); },
    ));
  });
  const noteLabel = node('label', 'sport-card-note');
  noteLabel.append(node('span', '', 'A note for yourself (optional)'));
  const note = node('textarea');
  note.rows = 2;
  note.maxLength = NOTE_MAX;
  note.value = session.note;
  note.addEventListener('input', () => { session.note = note.value; });
  noteLabel.append(note);
  details.append(list, noteLabel);
  // Open when there is something to check: a change, or a value Bloom guessed.
  details.open = session.editing || items.some(item => guessed(item) || (!item.sport_id && item.suggestions?.length));
  parts.push(details);
  if (!items.length) parts.push(node('p', 'meal-card-line', 'Everything is left out. Cancel to keep things as they were.'));

  const status = node('p', 'form-status meal-card-status');
  status.setAttribute('role', 'status');
  const actions = node('div', 'recipe-confirm-actions');
  const cancel = button('quiet-link', 'Cancel', () => close(container));
  const save = button('primary', 'Save', async () => {
    // The flag lives on the session, not the button: a change redraws the button.
    if (session.saving) return;
    session.saving = true;
    save.disabled = true;
    status.textContent = '';
    try {
      const saved = await session.save(payload(items), session.note.trim() || null);
      if (latest.get(container) === session) close(container);
      onSaved(saved);
    } catch {
      session.saving = false;
      if (latest.get(container) !== session) return;
      const now = container.querySelector('.recipe-confirm-actions .primary');
      if (now) now.disabled = false;
      const failed = container.querySelector('.meal-card-status');
      if (failed) failed.textContent = 'Something went wrong. Try saving again.';
    }
  });
  save.disabled = session.saving;
  if (items.length) actions.append(save);
  actions.append(cancel);
  parts.push(actions, status);
  container.replaceChildren(...parts);
}

function cardItem(activity) {
  return {
    sport_id: activity.sport_id,
    name: activity.display_name ?? activity.name,
    duration_min: activity.duration_min,
    duration_source: activity.duration_source,
    intensity: activity.intensity,
    intensity_source: activity.intensity_source,
    distance_km: activity.distance_km ?? null,
    compendium_code: activity.compendium_code,
    met: activity.met,
    kcal: activity.kcal,
    suggestions: activity.suggestions ?? [],
    changed: false,
  };
}

// "What did you do?": a sentence becomes the card, Save posts it with the parse trace.
export async function openSportCard({ text, container, onSaved }) {
  const session = { saving: false, editing: false, note: '' };
  latest.set(container, session);
  container.hidden = false;
  message(container, 'Reading your activity…');
  let body;
  try {
    body = await post('/sport/parse', { text, lang: 'en' }, 20000);
  } catch (error) {
    if (latest.get(container) !== session) return;
    message(container, error.status === 503
      ? 'Bloom can’t read that right now, try again in a moment.'
      : 'Something went wrong. Your text is still here.');
    return;
  }
  if (latest.get(container) !== session) return;
  if (!body.card.activities.length) {
    message(container, 'I couldn’t find an activity in that. Try something like “swimming, 40 minutes”.');
    return;
  }
  session.save = (activities, note) => post('/sport', { activities, note, trace_id: body.trace_id });
  render(container, session, body.card, body.card.activities.map(cardItem), onSaved);
  container.querySelector('.meal-card-title').focus({ preventScroll: true });
}

// A session from the recent list, back in the card: Save writes over it (its time and trace stay).
export function editSportCard({ entry, container, onSaved }) {
  const session = { saving: false, editing: true, note: entry.note ?? '' };
  session.save = (activities, note) => put(`/sport/${entry.id}`, { activities, note });
  latest.set(container, session);
  container.hidden = false;
  const items = entry.activities.map(cardItem);
  const card = { title: items.map(item => item.name).join(', ') };
  render(container, session, card, items, onSaved);
  container.querySelector('.meal-card-title').focus({ preventScroll: true });
}
