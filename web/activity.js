import { createIcon } from './icons.js';
import { del, get, isOnline, localIso, needsSignIn, post, probe } from './api.js';
import { EFFORTS, editSportCard, openSportCard } from './sport-card.js';
import { openWorkout, setsText, workoutBody } from './workout.js';
import { initGymProgress } from './gym-progress.js';

// The Activity tab (UC2 and UC3), logged on the server:
// - "What did you do?": a sentence goes to /sport/parse and opens the sport card.
// - Walk, Run: a quick form, no model, saved straight to /sport.
// - Workout: the live workout (workout.js), saved to /gym; "Just log minutes" keeps the quick form.
// "Something else" points at the sentence box, which finds the sport and its MET value.
// The recent list shows sport sessions and gym workouts together.
const quick = {
  walk: { name: 'Walk', sport: 'walking', prompt: 'A little time outside.', distance: true },
  workout: { name: 'Workout', sport: 'strength_training', prompt: 'A session at your own pace.', distance: false },
  run: { name: 'Run', sport: 'running', prompt: 'One foot after the other.', distance: true },
};
const icons = { walking: 'walk', hiking: 'walk', running: 'run', strength_training: 'workout', circuit_training: 'workout', hiit: 'workout' };
const OFFLINE = 'Logging needs the Bloom server.';
const DAY_MS = 24 * 60 * 60 * 1000;
const NOTE_MS = 6000;

function today() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value > today()) return false;
  const date = new Date(`${value}T12:00:00`);
  return Number.isFinite(date.getTime()) && date.getFullYear() >= 1900
    && `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` === value;
}
function dayOf(iso) {
  const date = new Date(iso);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
function dateLabel(iso) {
  const date = new Date(iso);
  const time = date.toLocaleTimeString('en', { hour: 'numeric', minute: '2-digit' });
  if (dayOf(iso) === today()) return `Today, ${time}`;
  return `${date.toLocaleDateString('en', { weekday: 'short', day: 'numeric', month: 'short' })}, ${time}`;
}
// A past day is saved at noon local time, today at the current time.
function occurredAt(day) {
  return localIso(day === today() ? new Date() : new Date(`${day}T12:00:00`));
}
// The last 7 days, from local midnight 6 days ago to the next midnight. A clock change can make
// that 7 days and an hour; the server allows 7 days, so it then starts an hour later.
function weekWindow() {
  const end = new Date();
  end.setHours(0, 0, 0, 0);
  end.setDate(end.getDate() + 1);
  const start = new Date(end);
  start.setDate(start.getDate() - 7);
  const from = new Date(Math.max(start.getTime(), end.getTime() - 7 * DAY_MS));
  return `from=${encodeURIComponent(localIso(from))}&to=${encodeURIComponent(localIso(end))}`;
}
function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}
function button(id, className, text) {
  const control = node('button', className, text);
  if (id) control.id = id;
  control.type = 'button';
  return control;
}
function focus(element) {
  if (!element) return;
  element.tabIndex = -1;
  element.focus({ preventScroll: true });
}
function smoothScroll(element, block = 'start') {
  element.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block });
}
function names(entry) {
  const parts = entry.kind === 'gym' ? entry.exercises : entry.activities;
  return parts.map(part => part.display_name).join(', ');
}
// What /sport accepts again, for Undo: the stored activity without its looked-up numbers.
function confirmable(activity) {
  return {
    sport_id: activity.sport_id,
    name: activity.sport_id ? null : activity.name,
    duration_min: activity.duration_min,
    duration_source: activity.duration_source,
    intensity: activity.intensity,
    intensity_source: activity.intensity_source,
    distance_km: activity.distance_km,
  };
}

export function initActivity({ openDialog }) {
  const dialog = document.getElementById('activity-dialog');
  const content = document.getElementById('activity-content');
  const types = document.getElementById('activity-types');
  const list = document.getElementById('activity-list');
  const empty = document.getElementById('activity-empty');
  const status = document.getElementById('activity-status');
  const sportForm = document.getElementById('sport-form');
  const sportText = document.getElementById('sport-text');
  const sportNote = document.getElementById('sport-note');
  const sportCard = document.getElementById('sport-card');
  const progressRoot = document.getElementById('gym-progress');
  const progress = initGymProgress(progressRoot);
  progressRoot.append(progressRoot.querySelector('.gym-credit'));
  let entries = [];
  let removed = null;
  let removedTimer = null;
  let noteTimer = null;

  function announce(message, canUndo = false) {
    status.replaceChildren(document.createTextNode(message));
    if (canUndo) {
      const undo = button('activity-undo', 'quiet-link', 'Undo');
      undo.addEventListener('click', undoRemove);
      status.append(' ', undo);
    }
  }

  function render() {
    list.replaceChildren();
    empty.hidden = entries.length > 0;
    list.hidden = entries.length === 0;
    // Newest first.
    for (const entry of [...entries].reverse()) {
      const item = node('article', 'activity-entry');
      item.dataset.entryId = entry.id;
      const main = node('div', 'activity-entry-main');
      const illustration = node('span', 'activity-entry-icon');
      const gym = entry.kind === 'gym';
      illustration.append(createIcon(gym ? 'workout' : icons[entry.activities[0].sport_id] || 'other'));
      const copy = node('div', 'activity-entry-copy');
      const single = gym && entry.exercises.length === 1;
      const title = gym && !single ? 'Workout' : names(entry);
      copy.append(node('h3', '', title));
      if (gym) {
        for (const exercise of entry.exercises) copy.append(node('p', '', single ? setsText(exercise.sets) : `${exercise.display_name}: ${setsText(exercise.sets)}`));
      }
      for (const activity of gym ? [] : entry.activities) {
        const facts = [`${activity.duration_min} min`, EFFORTS[activity.intensity]];
        if (activity.distance_km !== null) facts.push(`${activity.distance_km} km`);
        copy.append(node('p', '', entry.activities.length > 1 ? `${activity.display_name}: ${facts.join(' · ')}` : facts.join(' · ')));
      }
      const when = node('time', '', dateLabel(entry.occurred_at));
      when.dateTime = entry.occurred_at;
      copy.append(when);
      if (entry.note) copy.append(node('p', 'activity-entry-note', entry.note));
      main.append(illustration, copy);
      const actions = node('div', 'activity-entry-actions');
      const edit = button('', 'quiet-link', 'Edit');
      edit.setAttribute('aria-label', `Edit ${title}, ${dateLabel(entry.occurred_at)}`);
      edit.addEventListener('click', () => {
        sportNote.textContent = '';
        if (gym) { openWorkoutSheet(edit, entry); return; }
        editSportCard({ entry, container: sportCard, onSaved: () => saved('Changes saved.') });
        smoothScroll(sportCard);
      });
      const remove = button('', 'quiet-link', 'Remove');
      remove.setAttribute('aria-label', `Remove ${title}, ${dateLabel(entry.occurred_at)}`);
      remove.addEventListener('click', () => removeEntry(entry));
      actions.append(edit, remove);
      item.append(main, actions);
      list.append(item);
    }
  }

  async function load() {
    if (!isOnline()) { entries = []; render(); return; }
    const range = weekWindow();
    const [sport, gym] = await Promise.allSettled([get(`/sport?${range}`), get(`/gym?${range}`)]);
    if (sport.status === 'rejected' || gym.status === 'rejected') announce('Bloom couldn’t load all of your recent movement.');
    entries = [
      ...(sport.status === 'fulfilled' ? sport.value.sessions.map(session => ({ ...session, kind: 'sport' })) : []),
      ...(gym.status === 'fulfilled' ? gym.value.workouts.map(workout => ({ ...workout, kind: 'gym' })) : []),
    ].sort((a, b) => new Date(a.occurred_at) - new Date(b.occurred_at));
    render();
    progress.refresh();
  }

  async function removeEntry(entry) {
    // Out of the list before the request, so a second click finds nothing to remove.
    const before = entries;
    entries = entries.filter(other => other.id !== entry.id);
    render();
    try { await del(`/${entry.kind === 'gym' ? 'gym' : 'sport'}/${entry.id}`); }
    catch { entries = before; render(); announce('Couldn’t remove that, try again.'); return; }
    clearTimeout(removedTimer);
    removed = entry;
    removedTimer = setTimeout(() => { removed = null; status.replaceChildren(); }, 8000);
    announce(`${names(entry)} removed.`, true);
    focus(document.getElementById('activity-undo'));
  }

  async function undoRemove() {
    const entry = removed;
    if (!entry) return;
    clearTimeout(removedTimer);
    removed = null;
    try {
      if (entry.kind === 'gym') {
        const exercises = entry.exercises.map(exercise => ({ ...exercise, name: exercise.display_name }));
        await post('/gym', { ...workoutBody(exercises, entry.note ?? '', entry.occurred_at), duration_min: entry.duration_min, routine_id: entry.routine_id, occurred_at: entry.occurred_at });
      } else {
        await post('/sport', { activities: entry.activities.map(confirmable), note: entry.note, occurred_at: entry.occurred_at });
      }
      announce(`${names(entry)} is back.`);
    } catch { removed = entry; announce('Couldn’t put that back, try again.', true); }
    await load();
    focus(status);
  }

  function saved(message) {
    sportNote.textContent = message;
    focus(sportNote);
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => { if (sportNote.textContent === message) sportNote.textContent = ''; }, NOTE_MS);
    load();
  }

  function field(form, id, labelText, type, value = '', options = {}) {
    const label = node('label', 'activity-field');
    label.htmlFor = id;
    label.append(node('span', '', labelText));
    const input = node(type === 'textarea' ? 'textarea' : 'input');
    if (type !== 'textarea') input.type = type;
    input.id = id;
    input.name = id.replace('activity-', '');
    input.value = value;
    for (const [key, option] of Object.entries(options)) input.setAttribute(key, String(option));
    label.append(input);
    form.append(label);
    return input;
  }

  // Walk, Run, Workout: the quick form. Minutes and effort are what the user said; no model.
  function openQuick(type, opener) {
    const definition = quick[type];
    const eyebrow = node('p', 'eyebrow', 'A little movement');
    const title = node('h2', '', `Log a ${definition.name.toLowerCase()}`);
    title.id = 'activity-dialog-title';
    const intro = node('p', 'activity-intro', definition.prompt);
    const form = node('form', 'activity-form');
    form.id = 'activity-form';
    form.noValidate = true;
    const fields = node('div', 'activity-fields');
    const duration = field(fields, 'activity-duration', 'Minutes', 'number', '', { required: true, min: 1, max: 600, step: 1, inputmode: 'numeric', placeholder: 'e.g. 25' });
    const date = field(fields, 'activity-date', 'When?', 'date', today(), { required: true, min: '1900-01-01', max: today() });
    form.append(fields);
    const effortLabel = node('label', 'activity-field activity-effort');
    effortLabel.htmlFor = 'activity-effort';
    effortLabel.append(node('span', '', 'How did it feel?'));
    const effort = node('select');
    effort.id = 'activity-effort'; effort.name = 'effort'; effort.required = true;
    const placeholder = node('option', '', 'Choose'); placeholder.value = '';
    effort.append(placeholder);
    for (const [value, label] of Object.entries(EFFORTS)) {
      const option = node('option', '', label); option.value = value; effort.append(option);
    }
    effortLabel.append(effort); form.append(effortLabel);
    let distance;
    if (definition.distance) distance = field(form, 'activity-distance', 'Distance (km)', 'number', '', { min: .01, max: 1000, step: .01, inputmode: 'decimal', placeholder: 'Optional' });
    const note = field(form, 'activity-note', 'Note (optional)', 'textarea', '', { rows: 3, maxlength: 500, placeholder: 'How it went…' });
    const formStatus = node('p', 'form-status');
    formStatus.setAttribute('role', 'status');
    const actions = node('div', 'activity-form-actions');
    const save = button('activity-save', 'primary', 'Save'); save.type = 'submit';
    const cancel = button('activity-cancel', 'quiet-link', 'Cancel'); cancel.addEventListener('click', () => dialog.close());
    actions.append(save, cancel);
    form.append(node('p', 'sheet-note', 'Just for you. No targets.'), actions, formStatus);
    content.replaceChildren(eyebrow, title, intro, form);

    // Clear custom errors as fields are edited; native constraints handle numeric ranges.
    form.addEventListener('input', event => event.target.setCustomValidity?.(''));
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (save.disabled) return;
      if (!validDate(date.value)) date.setCustomValidity('Choose today or a day before today.');
      if (!form.reportValidity()) return;
      save.disabled = true;
      formStatus.textContent = '';
      const activity = {
        sport_id: definition.sport,
        name: null,
        duration_min: Number(duration.value),
        duration_source: 'said',
        intensity: effort.value,
        intensity_source: 'said',
        distance_km: distance?.value ? Number(distance.value) : null,
      };
      try {
        await post('/sport', { activities: [activity], note: note.value.trim() || null, occurred_at: occurredAt(date.value) });
      } catch {
        save.disabled = false;
        formStatus.textContent = 'Something went wrong. Try saving again.';
        return;
      }
      dialog.close();
      saved(`${definition.name} saved.`);
    });
    openDialog('activity-dialog', opener);
    dialog.scrollTop = 0;
    focus(title);
  }

  // Workout: the live workout sheet. From the list, Edit opens a saved one in it.
  function openWorkoutSheet(opener, entry = null) {
    openWorkout(content, {
      entry,
      onSaved: () => saved(entry ? 'Changes saved.' : 'Workout saved.'),
      onClose: () => dialog.close(),
      onJustMinutes: () => openQuick('workout', opener),
    });
    openDialog('activity-dialog', opener);
    dialog.scrollTop = 0;
  }

  function updateOnline() {
    const signInFirst = needsSignIn();
    const usable = isOnline() || signInFirst;
    for (const gated of [sportForm, types]) gated.toggleAttribute('data-sign-in-first', signInFirst);
    for (const control of [...sportForm.elements, ...types.querySelectorAll('button')]) control.disabled = !usable;
    if (!usable) sportNote.textContent = OFFLINE;
    else if (sportNote.textContent === OFFLINE) sportNote.textContent = '';
  }

  types.addEventListener('click', event => {
    const opener = event.target.closest('[data-activity-type]');
    if (!opener) return;
    const type = opener.dataset.activityType;
    if (type === 'other') {
      smoothScroll(sportForm, 'center');
      sportText.focus({ preventScroll: true });
      sportNote.textContent = 'Write what you did, like “swimming, 40 minutes”.';
    } else if (type === 'workout') openWorkoutSheet(opener);
    else if (Object.hasOwn(quick, type)) openQuick(type, opener);
  });

  sportForm.addEventListener('submit', async event => {
    event.preventDefault();
    const text = sportText.value.trim();
    if (!text) { sportNote.textContent = 'Write what you did first.'; sportText.focus(); return; }
    sportNote.textContent = '';
    // One parse at a time: each one is a model call with the real parser.
    for (const control of sportForm.elements) control.disabled = true;
    await openSportCard({
      text,
      container: sportCard,
      onSaved: () => { sportText.value = ''; saved('Saved.'); },
    });
    updateOnline();
  });

  updateOnline();
  const goOnline = () => { updateOnline(); load(); };
  if (!isOnline()) probe().then(goOnline);
  // The server may start later, or the Food tab may have signed in since: check again, and
  // refresh the list, whenever the Activity tab opens.
  addEventListener('hashchange', () => {
    if (!location.hash.includes('view=log')) return;
    if (isOnline()) goOnline();
    else probe().then(goOnline);
  });
  load();
  return { refresh: load };
}
