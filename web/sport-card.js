import { post, put } from './api.js';
import { dipForWorkout } from './cycle.js';
import { RATINGS } from './workout.js';

// The sport confirm card, the meal card's twin: one sentence in, a short summary out, nothing saved
// until Save. Inside the details each activity has its minutes, easy / moderate / hard and, for
// sports that cover ground, a distance. MET, Compendium code and kcal stay in the details too.
// A saved session from the recent list opens in the same card to be corrected (editSportCard).
// Gym exercises in the sentence ("bench 3x8 at 40") get their own part: sets with reps and kg,
// and how it felt. Save posts the activities to /sport and the exercises to /gym; if only one
// of the two saves, the card says so and Try again sends only the part that is left.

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
  if (item.met === null) return 'Saved by name.';
  const parts = [`MET ${item.met}`, `Compendium ${item.compendium_code}`];
  if (item.kcal !== null) parts.push(`≈ ${item.kcal} kcal`);
  return parts.join(' · ');
}

function guessed(item) {
  const parts = [];
  if (item.duration_source === 'assumed') parts.push('the minutes');
  if (item.intensity_source === 'assumed') parts.push('the effort');
  return parts.length ? `Bloom guessed ${parts.join(' and ')}.` : null;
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
  line.append(node('p', 'meal-card-name', askName ? `Is “${item.name}” one of these?` : item.name), leave);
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

// One gym exercise from the sentence: its name (or the closest catalog names for an own one),
// set rows with reps and kg, and how it felt. Reps and kg the sentence didn't give stay empty.
function exerciseRow(item, update, onLeaveOut) {
  const row = node('li', 'meal-card-item');
  const line = node('div', 'meal-card-name-row');
  const leave = button('quiet-link meal-card-leave', 'Leave out', onLeaveOut);
  leave.setAttribute('aria-label', `Leave out ${item.name}`);
  const askName = !item.exercise_id && item.suggestions?.length;
  line.append(node('p', 'meal-card-name', askName ? `“${item.name}” isn’t in the exercise list. Is it one of these? Or keep your own name.` : item.name), leave);
  row.append(line);
  if (askName) {
    const choices = node('div', 'meal-card-sizes sport-card-suggestions');
    for (const suggestion of item.suggestions) {
      choices.append(button('size-choice', suggestion.name, () => update({
        exercise_id: suggestion.exercise_id, name: suggestion.name, suggestions: [],
      })));
    }
    row.append(choices);
  }
  const sets = node('div', 'workout-sets');
  item.sets.forEach((set, index) => {
    const setRow = node('div', 'meal-card-sizes');
    const label = `set ${index + 1} of ${item.name}`;
    setRow.append(
      numberInput('', `Reps, ${label}`, set.reps, {
        min: 1, max: 100, step: 1, unit: 'reps',
        onChange: input => {
          const reps = Number(input.value);
          if (input.value === '' || !Number.isInteger(reps) || reps < 1 || reps > 100) { input.value = set.reps ?? ''; return; }
          item.sets[index] = { ...set, reps };
          update({ sets: item.sets });
        },
      }),
      numberInput('', `Kilograms, ${label} (empty for bodyweight)`, set.kg, {
        min: 0, max: 500, step: 0.5, unit: 'kg',
        onChange: input => {
          if (input.value === '') { item.sets[index] = { ...set, kg: null }; update({ sets: item.sets }); return; }
          const kg = Number(input.value);
          if (!Number.isFinite(kg) || kg < 0 || kg > 500) { input.value = set.kg ?? ''; return; }
          item.sets[index] = { ...set, kg };
          update({ sets: item.sets });
        },
      }),
    );
    sets.append(setRow);
  });
  row.append(sets);
  if (item.sets.length < 20) {
    row.append(button('quiet-link', '+ set', () => {
      const last = item.sets.at(-1);
      update({ sets: [...item.sets, { reps: last?.reps ?? null, kg: last?.kg ?? null }], sets_source: 'edited' });
    }));
  }
  const felt = node('div', 'meal-card-sizes');
  felt.setAttribute('role', 'group');
  felt.setAttribute('aria-label', `How ${item.name} felt`);
  for (const [value, label] of Object.entries(RATINGS)) {
    const choice = button('size-choice', label, () => update({ rating: item.rating === value ? null : value }));
    choice.setAttribute('aria-pressed', String(item.rating === value));
    felt.append(choice);
  }
  row.append(felt);
  if (item.sets_source === 'assumed') row.append(node('p', 'meal-card-numbers', 'Bloom guessed one set. Add sets if you did more.'));
  if (item.sets.some(set => set.reps === null)) row.append(node('p', 'meal-card-numbers', 'Fill in the reps; Bloom doesn’t guess them.'));
  return row;
}

function gymPayload(exercises) {
  return exercises.map(item => ({
    exercise_id: item.exercise_id,
    name: item.exercise_id ? null : item.name,
    sets: item.sets.map(set => ({ reps: set.reps, kg: set.kg, done: true })),
    rating: item.rating,
    pain: false,
  }));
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
  details.append(node('summary', '', 'Time and effort'));
  const list = node('ul', 'meal-card-items');
  // Redraw keeps the details open and the focus near where it was.
  const redraw = () => {
    const open = details.open;
    render(container, session, card, items, onSaved);
    container.querySelector('.meal-card-details').open = open;
  };
  const exercises = session.exercises;
  if (!session.sportDone) {
    items.forEach((item, index) => {
      list.append(activityRow(
        item,
        changes => { items[index] = { ...item, ...changes }; redraw(); },
        () => { items.splice(index, 1); redraw(); },
      ));
    });
  }
  if (!session.gymDone) {
    exercises.forEach((item, index) => {
      list.append(exerciseRow(
        item,
        changes => { exercises[index] = { ...item, ...changes }; redraw(); },
        () => { exercises.splice(index, 1); redraw(); },
      ));
    });
  }
  const noteLabel = node('label', 'sport-card-note');
  noteLabel.append(node('span', '', 'Note (optional)'));
  const note = node('textarea');
  note.rows = 2;
  note.maxLength = NOTE_MAX;
  note.value = session.note;
  note.addEventListener('input', () => { session.note = note.value; });
  noteLabel.append(note);
  details.append(list, noteLabel);
  // Open when there is something to check: a change, or a value Bloom guessed.
  details.open = session.editing || items.some(item => guessed(item) || (!item.sport_id && item.suggestions?.length))
    || exercises.some(item => item.sets_source === 'assumed' || item.sets.some(set => set.reps === null) || (!item.exercise_id && item.suggestions?.length));
  parts.push(details);
  const left = (session.sportDone ? 0 : items.length) + (session.gymDone ? 0 : exercises.length);
  if (!left) parts.push(node('p', 'meal-card-line', 'Everything is left out. Cancel to keep things as they were.'));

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
    const missing = session.gymDone ? null : exercises.find(item => item.sets.some(set => set.reps === null));
    if (missing) {
      session.saving = false;
      save.disabled = false;
      status.textContent = `Fill in the reps for ${missing.name} first.`;
      return;
    }
    const note = session.note.trim() || null;
    try {
      if (items.length && !session.sportDone) {
        await session.save(payload(items), note);
        session.sportDone = true;
      }
      if (exercises.length && !session.gymDone) {
        await session.saveGym(gymPayload(exercises), items.length ? null : note);
        session.gymDone = true;
      }
      if (latest.get(container) === session) close(container);
      onSaved();
    } catch {
      session.saving = false;
      if (latest.get(container) !== session) return;
      if (session.sportDone && !session.gymDone) {
        // The activities are saved; show only the exercises, with Try again for them.
        onSaved();
        redraw();
        const failed = container.querySelector('.meal-card-status');
        if (failed) failed.textContent = 'Your activity is saved, but the exercises didn’t save. Try again.';
        return;
      }
      const now = container.querySelector('.recipe-confirm-actions .primary');
      if (now) now.disabled = false;
      const failed = container.querySelector('.meal-card-status');
      if (failed) failed.textContent = 'Something went wrong. Try saving again.';
    }
  });
  save.disabled = session.saving;
  if (session.sportDone) save.textContent = 'Try again';
  if (left) actions.append(save);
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
  const session = { saving: false, editing: false, note: '', exercises: [], sportDone: false, gymDone: false };
  latest.set(container, session);
  container.hidden = false;
  message(container, 'Reading your activity…');
  let body;
  try {
    body = await post('/sport/parse', { text, lang: 'en' }, 20000);
  } catch (error) {
    if (latest.get(container) !== session) return;
    const byStatus = { 429: error.detail, 503: 'Bloom can’t read that right now, try again in a moment.' };
    message(container, byStatus[error.status] ?? 'Something went wrong. Your text is still here.');
    return;
  }
  if (latest.get(container) !== session) return;
  if (!body.card.activities.length && !body.card.exercises?.length) {
    message(container, 'I couldn’t find an activity in that. Try something like “swimming, 40 minutes” or “bench 3x8 at 40”.');
    return;
  }
  session.save = (activities, note) => post('/sport', { activities, note, trace_id: body.trace_id });
  session.saveGym = (exercises, note) => post('/gym', { exercises, note, expected_dip: dipForWorkout(exercises), trace_id: body.trace_id });
  session.exercises = (body.card.exercises ?? []).map(exercise => ({
    exercise_id: exercise.exercise_id,
    name: exercise.name,
    sets: exercise.sets.map(set => ({ ...set })),
    sets_source: exercise.sets_source,
    rating: exercise.rating,
    suggestions: exercise.suggestions ?? [],
  }));
  render(container, session, body.card, body.card.activities.map(cardItem), onSaved);
  container.querySelector('.meal-card-title').focus({ preventScroll: true });
}

// A session from the recent list, back in the card: Save writes over it (its time and trace stay).
export function editSportCard({ entry, container, onSaved }) {
  const session = { saving: false, editing: true, note: entry.note ?? '', exercises: [], sportDone: false, gymDone: false };
  session.save = (activities, note) => put(`/sport/${entry.id}`, { activities, note });
  latest.set(container, session);
  container.hidden = false;
  const items = entry.activities.map(cardItem);
  const card = { title: items.map(item => item.name).join(', ') };
  render(container, session, card, items, onSaved);
  container.querySelector('.meal-card-title').focus({ preventScroll: true });
}
