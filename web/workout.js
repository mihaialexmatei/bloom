import { get, post, put } from './api.js';
import { dipForWorkout } from './cycle.js';

// The live workout (UC2): start from a routine, the last workout or a blank page, tick sets,
// change only what differs, say how each exercise felt, and Finish. The server matches names,
// runs the progression rule and answers with next time's numbers and the rule that chose them.
// An unfinished workout is kept in sessionStorage so a reload doesn't lose it.

export const RATINGS = { easy: 'Easy', good: 'Good', hard: 'Hard', too_much: 'Too much' };
const DRAFT_KEY = 'bloom.workout.draft';
const MAX_EXERCISES = 20;
const MAX_SETS = 20;
const NOTE_MAX = 500;
const RECORD_WORDS = { heaviest: 'heaviest set', reps: 'most reps', volume: 'most volume' };

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}
function button(className, text, onClick) {
  const element = node('button', className, text);
  element.type = 'button';
  if (onClick) element.addEventListener('click', onClick);
  return element;
}
function focus(element) {
  if (!element) return;
  element.tabIndex = -1;
  element.focus({ preventScroll: true });
}
function readDraft() {
  try { return JSON.parse(sessionStorage.getItem(DRAFT_KEY) || 'null'); } catch { return null; }
}
function writeDraft(draft) {
  try {
    if (draft) sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    else sessionStorage.removeItem(DRAFT_KEY);
  } catch { /* Private mode: the workout just isn't kept across reloads. */ }
}
export function hasDraft() { return readDraft() !== null; }

// "3 × 8 × 40 kg", or "3 × 12" without weight.
export function setsText(sets) {
  const done = sets.filter(set => set.done);
  const shown = done.length ? done : sets;
  const top = shown.reduce((best, set) => ((set.kg ?? -1) > (best.kg ?? -1) || ((set.kg ?? -1) === (best.kg ?? -1) && set.reps > best.reps) ? set : best), shown[0]);
  return top.kg === null || top.kg === undefined ? `${shown.length} × ${top.reps}` : `${shown.length} × ${top.reps} × ${top.kg} kg`;
}
function targetText(target) {
  return target.kg === null ? `${target.sets} × ${target.reps}` : `${target.sets} × ${target.reps} × ${target.kg} kg`;
}
export function workoutSummary(workout) {
  const sets = workout.exercises.reduce((sum, exercise) => sum + exercise.sets.filter(set => set.done).length, 0);
  return `${workout.exercises.map(exercise => exercise.display_name).join(', ')} · ${sets} ${sets === 1 ? 'set' : 'sets'}`;
}

function fromStart(exercise) {
  return {
    key: exercise.key,
    exercise_id: exercise.exercise_id,
    name: exercise.name,
    sets: exercise.sets.map(set => ({ reps: set.reps, kg: set.kg, done: false })),
    rating: null,
    pain: false,
    last_time: exercise.last_time,
  };
}
function fromStored(exercise) {
  return {
    key: exercise.key,
    exercise_id: exercise.exercise_id,
    name: exercise.display_name,
    sets: exercise.sets.map(set => ({ ...set })),
    rating: exercise.rating,
    pain: exercise.pain,
    last_time: null,
  };
}
function blankExercise() {
  return { key: null, exercise_id: null, name: '', sets: [{ reps: 8, kg: null, done: false }], rating: null, pain: false, last_time: null };
}
// What POST /gym and PUT /gym/{id} accept. `when` is the workout's day, for the cycle rule R.
export function workoutBody(exercises, note, when = new Date()) {
  return {
    note: note.trim() || null,
    expected_dip: dipForWorkout(exercises, when),
    exercises: exercises.map(exercise => ({
      exercise_id: exercise.exercise_id,
      name: exercise.exercise_id ? null : exercise.name.trim(),
      // A saved own exercise sends its key back, so it stays own (not matched to the catalog).
      key: exercise.exercise_id ? null : exercise.key ?? null,
      sets: exercise.sets.map(set => ({ reps: set.reps, kg: set.kg, done: set.done })),
      rating: exercise.rating,
      pain: exercise.pain,
    })),
  };
}

// The start sheet, the live workout and the result, all inside one container (the sheet body).
export function openWorkout(content, { entry = null, onSaved, onClose, onJustMinutes }) {
  let state = null;

  function heading(eyebrow, text) {
    const title = node('h2', '', text);
    title.id = 'activity-dialog-title';
    return [node('p', 'eyebrow', eyebrow), title];
  }

  async function showStart() {
    const [eyebrow, title] = heading('A little strength', 'Start a workout');
    const intro = node('p', 'activity-intro', 'Bloom fills in what you did last time. Change only what’s different.');
    const choices = node('div', 'workout-starts');
    const draft = readDraft();
    if (draft) choices.append(button('workout-start primary', 'Carry on with your workout', () => { state = draft; showLive(); }));
    choices.append(
      button('workout-start', 'Repeat last workout', () => begin('repeat=last', null)),
      button('workout-start', 'Blank workout', () => begin(null, null)),
    );
    const routines = node('div', 'workout-routines');
    routines.setAttribute('aria-live', 'polite');
    const minutes = button('quiet-link', 'Just log minutes', onJustMinutes);
    content.replaceChildren(eyebrow, title, intro, choices, routines, minutes);
    focus(title);
    try {
      const { routines: saved } = await get('/gym/routines');
      if (saved.length) {
        routines.append(node('h3', 'workout-subhead', 'Your routines'));
        for (const routine of saved) {
          const pick = button('workout-start', routine.name, () => begin(`routine_id=${routine.id}`, routine.id));
          pick.append(node('span', 'workout-start-note', routine.exercises.map(exercise => exercise.display_name).join(', ')));
          routines.append(pick);
        }
      }
    } catch { /* Routines are a shortcut; the other starts still work. */ }
  }

  async function begin(query, routineId) {
    let exercises = [blankExercise()];
    if (query) {
      try {
        const started = (await get(`/gym/start?${query}`)).exercises;
        if (started.length) exercises = started.map(fromStart);
      } catch {
        content.append(node('p', 'form-status', 'Bloom couldn’t fill in your last numbers. Starting blank.'));
      }
    }
    state = { exercises, note: '', routineId, editing: null };
    writeDraft(state);
    showLive();
  }

  function save() {
    if (!state.editing) writeDraft(state);
  }

  function exerciseCard(exercise, index, list) {
    const box = node('fieldset', 'exercise-row workout-exercise');
    const legend = node('legend', '', `Exercise ${index + 1}`);
    const nameId = `workout-name-${index}`;
    const nameLabel = node('label', 'activity-field');
    nameLabel.htmlFor = nameId;
    nameLabel.append(node('span', '', 'Exercise'));
    const name = node('input');
    name.id = nameId;
    name.value = exercise.name;
    name.maxLength = 60;
    name.autocomplete = 'off';
    name.placeholder = 'e.g. bench press';
    const options = node('datalist');
    options.id = `${nameId}-options`;
    name.setAttribute('list', options.id);
    let hits = [];
    let timer = null;
    name.addEventListener('input', () => {
      exercise.name = name.value;
      exercise.exercise_id = null;
      exercise.key = null;
      const hit = hits.find(found => found.name === name.value);
      if (hit) { exercise.exercise_id = hit.exercise_id; exercise.key = hit.key; }
      save();
      clearTimeout(timer);
      const query = name.value.trim();
      if (query.length < 2 || hit) return;
      timer = setTimeout(async () => {
        try {
          hits = (await get(`/gym/exercises?q=${encodeURIComponent(query)}`)).hits;
          options.replaceChildren(...hits.map(found => { const option = node('option'); option.value = found.name; return option; }));
        } catch { /* Typing a name still works; the server matches it on save. */ }
      }, 250);
    });
    nameLabel.append(name, options);
    box.append(legend, nameLabel);
    if (exercise.last_time) box.append(node('p', 'workout-last', exercise.last_time));

    const sets = node('div', 'workout-sets');
    exercise.sets.forEach((set, setIndex) => {
      const row = node('div', 'workout-set');
      const label = `set ${setIndex + 1} of ${exercise.name || `exercise ${index + 1}`}`;
      const reps = node('input');
      Object.assign(reps, { type: 'number', min: '1', max: '100', step: '1', inputMode: 'numeric', value: set.reps ?? '' });
      reps.setAttribute('aria-label', `Reps, ${label}`);
      reps.addEventListener('change', () => { set.reps = reps.value === '' ? null : Number(reps.value); save(); });
      const kg = node('input');
      Object.assign(kg, { type: 'number', min: '0', max: '500', step: '0.5', inputMode: 'decimal', value: set.kg ?? '' });
      kg.placeholder = 'kg';
      kg.setAttribute('aria-label', `Kilograms, ${label} (empty for bodyweight)`);
      kg.addEventListener('change', () => { set.kg = kg.value === '' ? null : Number(kg.value); save(); });
      const tick = node('input');
      tick.type = 'checkbox';
      tick.checked = set.done;
      tick.setAttribute('aria-label', `Done, ${label}`);
      tick.addEventListener('change', () => { set.done = tick.checked; save(); });
      const tickLabel = node('label', 'workout-tick');
      tickLabel.append(tick, node('span', '', 'Done'));
      row.append(node('span', 'workout-set-number', String(setIndex + 1)), reps, node('span', 'workout-times', '×'), kg, tickLabel);
      sets.append(row);
    });
    const addSet = button('quiet-link', '+ set', () => {
      if (exercise.sets.length >= MAX_SETS) return;
      const last = exercise.sets.at(-1);
      exercise.sets.push({ reps: last?.reps ?? 8, kg: last?.kg ?? null, done: false });
      save(); showLive(`workout-name-${index}`);
    });
    box.append(sets, addSet);

    const felt = node('div', 'meal-card-sizes workout-ratings');
    felt.setAttribute('role', 'group');
    felt.setAttribute('aria-label', `How ${exercise.name || `exercise ${index + 1}`} felt`);
    for (const [value, label] of Object.entries(RATINGS)) {
      const choice = button('size-choice', label, () => {
        exercise.rating = exercise.rating === value ? null : value;
        save();
        for (const other of felt.children) other.setAttribute('aria-pressed', String(other === choice && exercise.rating === value));
      });
      choice.setAttribute('aria-pressed', String(exercise.rating === value));
      felt.append(choice);
    }
    const hurt = node('input');
    hurt.type = 'checkbox';
    hurt.checked = exercise.pain;
    hurt.addEventListener('change', () => { exercise.pain = hurt.checked; save(); });
    const hurtLabel = node('label', 'workout-tick workout-hurt');
    hurtLabel.append(hurt, node('span', '', 'It hurt'));
    const remove = button('quiet-link', 'Remove exercise', () => { list.splice(index, 1); if (!list.length) list.push(blankExercise()); save(); showLive(); });
    box.append(node('p', 'workout-felt', 'How did it feel?'), felt, hurtLabel, remove);
    return box;
  }

  function problems() {
    for (const [index, exercise] of state.exercises.entries()) {
      const label = exercise.name.trim() || `Exercise ${index + 1}`;
      if (!exercise.name.trim()) return `Give exercise ${index + 1} a name.`;
      for (const set of exercise.sets) {
        if (!Number.isInteger(set.reps) || set.reps < 1 || set.reps > 100) return `${label}: reps must be a whole number from 1 to 100.`;
        if (set.kg !== null && !(set.kg >= 0 && set.kg <= 500)) return `${label}: kg must be between 0 and 500, or empty.`;
      }
    }
    return null;
  }

  function showLive(focusId) {
    const [eyebrow, title] = heading(state.editing ? 'Change a workout' : 'Your workout', state.editing ? 'Change your workout' : 'Tick sets as you go');
    const list = node('div', 'exercise-list');
    state.exercises.forEach((exercise, index) => list.append(exerciseCard(exercise, index, state.exercises)));
    const add = button('quiet-link', '+ exercise', () => {
      if (state.exercises.length >= MAX_EXERCISES) return;
      state.exercises.push(blankExercise());
      save(); showLive(`workout-name-${state.exercises.length - 1}`);
    });
    add.id = 'activity-add-exercise';
    const noteLabel = node('label', 'activity-field');
    noteLabel.htmlFor = 'workout-note';
    noteLabel.append(node('span', '', 'A note for yourself (optional)'));
    const note = node('textarea');
    Object.assign(note, { id: 'workout-note', rows: 2, maxLength: NOTE_MAX, value: state.note });
    note.addEventListener('input', () => { state.note = note.value; save(); });
    noteLabel.append(note);
    const status = node('p', 'form-status');
    status.setAttribute('role', 'status');
    const finish = button('primary', state.editing ? 'Save changes' : 'Finish workout', async () => {
      const problem = problems();
      if (problem) { status.textContent = problem; return; }
      finish.disabled = true;
      status.textContent = '';
      const body = workoutBody(state.exercises, state.note, state.editing?.occurred_at ?? new Date());
      if (state.routineId) body.routine_id = state.routineId;
      try {
        const result = state.editing ? await put(`/gym/${state.editing.id}`, body) : await post('/gym', body);
        if (!state.editing) writeDraft(null);
        showResult(result);
        onSaved?.();
      } catch {
        finish.disabled = false;
        status.textContent = 'Something went wrong. Your workout is still here; try again.';
      }
    });
    const discard = button('quiet-link', state.editing ? 'Cancel' : 'Discard workout', () => { if (!state.editing) writeDraft(null); onClose?.(); });
    const actions = node('div', 'activity-form-actions');
    actions.append(finish, discard);
    content.replaceChildren(eyebrow, title, list, add, noteLabel, actions, status);
    if (focusId) document.getElementById(focusId)?.focus();
    else focus(title);
  }

  function showResult(result) {
    const [eyebrow, title] = heading('Saved', 'Next time');
    const items = node('ul', 'workout-results');
    for (const exercise of result.exercises) {
      const item = node('li', 'workout-result');
      const { suggestion } = exercise;
      item.append(node('p', 'workout-result-name', exercise.display_name));
      item.append(node('p', 'workout-result-target', suggestion.rest ? `${targetText(suggestion.target)}, or rest it` : targetText(suggestion.target)));
      const why = node('details', 'workout-why');
      why.append(node('summary', '', 'Why?'), node('p', '', suggestion.reason));
      item.append(why);
      items.append(item);
    }
    const parts = [eyebrow, title, items];
    if (result.new_records.length) {
      const records = node('ul', 'workout-records');
      for (const record of result.new_records) records.append(node('li', '', `New record: ${record.display_name}, ${RECORD_WORDS[record.kind]}`));
      parts.push(records);
    }
    if (!state.editing && !state.routineId) {
      const form = node('form', 'workout-routine-form');
      const label = node('label', 'activity-field');
      label.htmlFor = 'workout-routine-name';
      label.append(node('span', '', 'Save as a routine (optional)'));
      const name = node('input');
      Object.assign(name, { id: 'workout-routine-name', maxLength: 60, placeholder: 'e.g. Push day', autocomplete: 'off' });
      label.append(name);
      const keep = button('quiet-link', 'Save routine');
      keep.type = 'submit';
      const note = node('p', 'form-status');
      note.setAttribute('role', 'status');
      form.append(label, keep, note);
      form.addEventListener('submit', async event => {
        event.preventDefault();
        if (!name.value.trim()) { note.textContent = 'Give the routine a name first.'; name.focus(); return; }
        try {
          await post(`/gym/routines?from_workout=${result.id}`, { name: name.value.trim() });
          note.textContent = 'Routine saved. Find it under Start a workout.';
          keep.disabled = true;
        } catch (error) {
          note.textContent = error?.status === 409 ? 'You already have a routine with that name.' : 'Couldn’t save the routine, try again.';
        }
      });
      parts.push(form);
    }
    const done = button('primary', 'Done', () => onClose?.());
    const actions = node('div', 'activity-form-actions');
    actions.append(done);
    parts.push(actions);
    content.replaceChildren(...parts);
    focus(title);
  }

  if (entry) {
    state = { exercises: entry.exercises.map(fromStored), note: entry.note ?? '', routineId: entry.routine_id, editing: entry };
    showLive();
  } else {
    showStart();
  }
}
