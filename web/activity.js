import { createIcon } from './icons.js';

// The list path from UC3: enter, review, then confirm. No model or calorie estimates.
const activities = {
  walk: { name: 'Walk', prompt: 'A little time outside.', icon: 'walk' },
  workout: { name: 'Workout', prompt: 'A session at your own pace.', icon: 'workout' },
  run: { name: 'Run', prompt: 'One foot after the other.', icon: 'run' },
  other: { name: 'Other movement', prompt: 'Make room for what you enjoy.', icon: 'other' },
};
const efforts = { easy: 'Easy', moderate: 'Moderate', hard: 'Hard' };
const storageKey = 'bloom-room-activities-v1';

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
function validNumber(value, min, max, integer = false) {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max && (!integer || Number.isInteger(value));
}
function validEntry(entry) {
  return entry && typeof entry.id === 'string' && entry.id.length <= 100
    && Object.hasOwn(activities, entry.type)
    && typeof entry.name === 'string' && entry.name.trim().length > 0 && entry.name.length <= 80
    && validDate(entry.date) && validNumber(entry.duration, 1, 1440, true)
    && Object.hasOwn(efforts, entry.effort)
    && (entry.distance === null || validNumber(entry.distance, .01, 1000))
    && typeof entry.note === 'string' && entry.note.length <= 500
    && typeof entry.createdAt === 'string' && Number.isFinite(Date.parse(entry.createdAt))
    && Array.isArray(entry.exercises) && entry.exercises.length <= 10
    && entry.exercises.every(exercise => exercise && typeof exercise.name === 'string'
      && exercise.name.trim().length > 0 && exercise.name.length <= 80
      && validNumber(exercise.sets, 1, 100, true) && validNumber(exercise.reps, 1, 1000, true)
      && (exercise.load === null || validNumber(exercise.load, 0, 1000)));
}
function dateLabel(value) {
  if (value === today()) return 'Today';
  return new Date(`${value}T12:00:00`).toLocaleDateString('en', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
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
  element.tabIndex = -1;
  element.focus({ preventScroll: true });
}

export function initActivity({ openDialog }) {
  const dialog = document.getElementById('activity-dialog');
  const content = document.getElementById('activity-content');
  const list = document.getElementById('activity-list');
  const empty = document.getElementById('activity-empty');
  const status = document.getElementById('activity-status');
  let entries = [];
  let removed = null;
  let exerciseSequence = 0;
  try {
    const stored = JSON.parse(sessionStorage.getItem(storageKey));
    if (Array.isArray(stored)) entries = stored.filter(validEntry);
  } catch { /* Activity logging still works in memory when storage is unavailable. */ }

  function persist() {
    try { sessionStorage.setItem(storageKey, JSON.stringify(entries)); return true; }
    catch { return false; }
  }
  function announce(message, canUndo = false) {
    status.replaceChildren(document.createTextNode(message));
    if (canUndo) {
      const undo = button('activity-undo', 'quiet-link', 'Undo');
      undo.addEventListener('click', () => {
        if (!removed) return;
        const entry = removed;
        entries.push(entry);
        removed = null;
        const stored = persist();
        render();
        announce(stored ? 'Activity restored.' : 'Activity restored while this page stays open.');
        focus(list.querySelector(`[data-entry-id="${CSS.escape(entry.id)}"]`));
      });
      status.append(' ', undo);
    }
  }
  function render() {
    list.replaceChildren();
    empty.hidden = entries.length > 0;
    list.hidden = entries.length === 0;
    const ordered = [...entries].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
    for (const entry of ordered) {
      const item = node('article', 'activity-entry');
      item.dataset.entryId = entry.id;
      const main = node('div', 'activity-entry-main');
      const illustration = node('span', 'activity-entry-icon');
      illustration.append(createIcon(activities[entry.type].icon));
      const copy = node('div', 'activity-entry-copy');
      const name = node('h3', '', entry.name);
      const description = [ `${entry.duration} min`, efforts[entry.effort] ];
      if (entry.distance !== null) description.push(`${entry.distance} km`);
      if (entry.exercises.length) description.push(`${entry.exercises.length} ${entry.exercises.length === 1 ? 'exercise' : 'exercises'}`);
      const meta = node('p', '', description.join(' · '));
      const date = node('time', '', dateLabel(entry.date));
      date.dateTime = entry.date;
      copy.append(name, meta, date);
      if (entry.note) copy.append(node('p', 'activity-entry-note', entry.note));
      main.append(illustration, copy);
      const actions = node('div', 'activity-entry-actions');
      const edit = button('', 'quiet-link', 'Edit');
      edit.dataset.editActivity = entry.id;
      edit.setAttribute('aria-label', `Edit ${entry.name}, ${dateLabel(entry.date)}`);
      edit.addEventListener('click', () => openActivity(entry.type, edit, entry));
      const remove = button('', 'quiet-link', 'Remove');
      remove.dataset.deleteActivity = entry.id;
      remove.setAttribute('aria-label', `Remove ${entry.name}, ${dateLabel(entry.date)}`);
      remove.addEventListener('click', () => {
        removed = entry;
        entries = entries.filter(other => other.id !== entry.id);
        const stored = persist();
        render();
        announce(stored ? `${entry.name} removed.` : `${entry.name} removed while this page stays open.`, true);
        document.getElementById('activity-undo').focus({ preventScroll: true });
      });
      actions.append(edit, remove);
      item.append(main, actions);
      list.append(item);
    }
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

  function openActivity(type, opener, existing = null) {
    const definition = activities[type];
    const eyebrow = node('p', 'eyebrow', existing ? 'Your movement note' : 'A little movement');
    const title = node('h2', '', existing ? `Edit ${existing.name.toLowerCase()}` : `Log a ${type === 'other' ? 'little movement' : definition.name.toLowerCase()}`);
    title.id = 'activity-dialog-title';
    const intro = node('p', 'activity-intro', definition.prompt);
    const form = node('form', 'activity-form');
    form.id = 'activity-form';
    form.noValidate = true;
    let name;
    if (type === 'other') name = field(form, 'activity-name', 'What did you do?', 'text', existing?.name || '', { required: true, maxlength: 80, placeholder: 'Cycling, yoga, a game with friends…', autocomplete: 'off' });
    const fields = node('div', 'activity-fields');
    const duration = field(fields, 'activity-duration', 'Minutes', 'number', existing?.duration ?? '', { required: true, min: 1, max: 1440, step: 1, inputmode: 'numeric', placeholder: 'e.g. 25' });
    const date = field(fields, 'activity-date', 'When?', 'date', existing?.date || today(), { required: true, min: '1900-01-01', max: today() });
    form.append(fields);
    const effortLabel = node('label', 'activity-field activity-effort');
    effortLabel.htmlFor = 'activity-effort';
    effortLabel.append(node('span', '', 'How did it feel?'));
    const effort = node('select');
    effort.id = 'activity-effort'; effort.name = 'effort'; effort.required = true;
    const placeholder = node('option', '', 'Choose a feeling'); placeholder.value = '';
    effort.append(placeholder);
    for (const [value, label] of Object.entries(efforts)) {
      const option = node('option', '', label); option.value = value; effort.append(option);
    }
    effort.value = existing?.effort || '';
    effortLabel.append(effort); form.append(effortLabel);
    let distance;
    if (type === 'walk' || type === 'run') distance = field(form, 'activity-distance', 'Distance in km (optional)', 'number', existing?.distance ?? '', { min: .01, max: 1000, step: .01, inputmode: 'decimal', placeholder: 'Leave blank if you’re not sure' });

    const exerciseList = node('div', 'exercise-list');
    const addExercise = button('activity-add-exercise', 'secondary', '+ Add an exercise');
    function appendExercise(values = null, moveFocus = true) {
      const row = node('fieldset', 'exercise-row');
      const sequence = ++exerciseSequence;
      row.append(node('legend', '', 'Exercise'));
      const inputName = field(row, `exercise-${sequence}-name`, 'Exercise name', 'text', values?.name || '', { required: true, maxlength: 80, placeholder: 'e.g. Goblet squat', autocomplete: 'off' });
      inputName.dataset.exerciseField = 'name';
      const grid = node('div', 'exercise-grid');
      const sets = field(grid, `exercise-${sequence}-sets`, 'Sets', 'number', values?.sets ?? '', { required: true, min: 1, max: 100, step: 1, inputmode: 'numeric' });
      sets.dataset.exerciseField = 'sets';
      const reps = field(grid, `exercise-${sequence}-reps`, 'Reps', 'number', values?.reps ?? '', { required: true, min: 1, max: 1000, step: 1, inputmode: 'numeric' });
      reps.dataset.exerciseField = 'reps';
      const load = field(grid, `exercise-${sequence}-load`, 'Kg (optional)', 'number', values?.load ?? '', { min: 0, max: 1000, step: .01, inputmode: 'decimal' });
      load.dataset.exerciseField = 'load';
      const remove = button('', 'quiet-link', 'Remove exercise');
      remove.dataset.removeExercise = String(sequence);
      remove.addEventListener('click', () => {
        row.remove();
        addExercise.disabled = false;
        addExercise.focus({ preventScroll: true });
      });
      row.append(grid, remove); exerciseList.append(row);
      addExercise.disabled = exerciseList.children.length >= 10;
      if (moveFocus) inputName.focus();
    }
    if (type === 'workout') {
      const details = node('details', 'activity-optional'); details.id = 'activity-exercises';
      details.append(node('summary', '', 'Exercises (optional)'), node('p', 'sheet-note', 'Add the sets you want to remember. Bodyweight is fine too.'), exerciseList, addExercise);
      addExercise.addEventListener('click', () => { if (exerciseList.children.length < 10) appendExercise(); });
      (existing?.exercises || []).forEach(exercise => appendExercise(exercise, false));
      details.open = Boolean(existing?.exercises.length);
      form.append(details);
    }
    const note = field(form, 'activity-note', 'A note for yourself (optional)', 'textarea', existing?.note || '', { rows: 3, maxlength: 500, placeholder: 'The route you liked, a small win, how you felt…' });
    const next = button('activity-review', 'primary', 'Review activity'); next.type = 'submit';
    const formActions = node('div', 'activity-form-actions');
    const cancel = button('activity-cancel', 'quiet-link', 'Cancel'); cancel.addEventListener('click', () => dialog.close());
    formActions.append(next, cancel);
    form.append(node('p', 'sheet-note', 'Nothing is saved until you confirm. Kept in this tab for this visit.'), formActions);
    const review = node('div', 'activity-review-panel'); review.id = 'activity-review-panel'; review.hidden = true;
    content.replaceChildren(eyebrow, title, intro, form, review);

    // Clear custom errors as fields are edited; native constraints handle numeric ranges.
    form.addEventListener('input', event => event.target.setCustomValidity?.(''));
    form.addEventListener('submit', event => {
      event.preventDefault();
      const invalid = [...form.elements].find(control => control.willValidate && !control.checkValidity());
      if (invalid) {
        const details = invalid.closest('details');
        if (details) details.open = true;
        invalid.reportValidity();
        return;
      }
      if (name && !name.value.trim()) { name.setCustomValidity('Give this activity a name.'); name.reportValidity(); return; }
      if (!validDate(date.value)) { date.setCustomValidity('Choose today or a day before today.'); date.reportValidity(); return; }
      const exerciseRows = [...exerciseList.querySelectorAll('.exercise-row')];
      for (const row of exerciseRows) {
        const exerciseName = row.querySelector('[data-exercise-field="name"]');
        if (!exerciseName.value.trim()) {
          exerciseName.closest('details').open = true;
          exerciseName.setCustomValidity('Add an exercise name, or remove this row.');
          exerciseName.reportValidity();
          return;
        }
      }
      if (!form.reportValidity()) return;
      const data = {
        id: existing?.id || globalThis.crypto?.randomUUID?.() || `activity-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        type, name: type === 'other' ? name.value.trim() : definition.name,
        date: date.value, duration: Number(duration.value), effort: effort.value,
        distance: distance?.value ? Number(distance.value) : null,
        note: note.value.trim(), createdAt: existing?.createdAt || new Date().toISOString(),
        exercises: exerciseRows.map(row => ({
          name: row.querySelector('[data-exercise-field="name"]').value.trim(),
          sets: Number(row.querySelector('[data-exercise-field="sets"]').value),
          reps: Number(row.querySelector('[data-exercise-field="reps"]').value),
          load: row.querySelector('[data-exercise-field="load"]').value === '' ? null : Number(row.querySelector('[data-exercise-field="load"]').value),
        })),
      };
      if (!validEntry(data)) return;
      showReview(data);
    });
    function showReview(data) {
      form.hidden = true; intro.hidden = true; review.hidden = false;
      title.textContent = existing ? 'Keep these changes?' : 'Keep this moment?';
      const heading = node('h3', 'activity-review-name', data.name);
      const facts = node('dl', 'activity-review-list');
      for (const [label, value] of [['When', dateLabel(data.date)], ['Time', `${data.duration} minutes`], ['Effort', efforts[data.effort]], ...(data.distance !== null ? [['Distance', `${data.distance} km`]] : [])]) {
        const pair = node('div'); pair.append(node('dt', '', label), node('dd', '', value)); facts.append(pair);
      }
      review.replaceChildren(heading, facts);
      if (data.exercises.length) {
        const exerciseSummary = node('ul', 'activity-review-exercises');
        data.exercises.forEach(exercise => exerciseSummary.append(node('li', '', `${exercise.name} · ${exercise.sets} × ${exercise.reps}${exercise.load !== null ? ` · ${exercise.load} kg` : ''}`)));
        review.append(exerciseSummary);
      }
      if (data.note) review.append(node('p', 'activity-review-note', data.note));
      const actions = node('div', 'activity-form-actions');
      const save = button('activity-save', 'primary', existing ? 'Save changes' : 'Save activity');
      const edit = button('activity-edit', 'quiet-link', 'Edit details');
      const discard = button('activity-review-cancel', 'quiet-link', 'Cancel');
      edit.addEventListener('click', () => {
        review.hidden = true; form.hidden = false; intro.hidden = false;
        title.textContent = existing ? `Edit ${existing.name.toLowerCase()}` : `Log a ${type === 'other' ? 'little movement' : definition.name.toLowerCase()}`;
        dialog.scrollTop = 0; duration.focus({ preventScroll: true });
      });
      discard.addEventListener('click', () => dialog.close());
      save.addEventListener('click', () => {
        if (save.disabled) return;
        save.disabled = true;
        entries = existing ? entries.map(entry => entry.id === existing.id ? data : entry) : [...entries, data];
        removed = null;
        const stored = persist();
        dialog.close(); render();
        announce(stored ? `${data.name} ${existing ? 'updated' : 'saved'} for this visit.` : `${data.name} kept while this page stays open.`);
        focus(list.querySelector(`[data-entry-id="${CSS.escape(data.id)}"]`));
      });
      actions.append(save, edit, discard);
      review.append(node('p', 'sheet-note', 'Just your own record. No targets to catch up with.'), actions);
      dialog.scrollTop = 0; focus(title);
    }
    openDialog('activity-dialog', opener);
    dialog.scrollTop = 0;
    focus(title);
  }

  document.getElementById('activity-types').addEventListener('click', event => {
    const opener = event.target.closest('[data-activity-type]');
    if (opener && Object.hasOwn(activities, opener.dataset.activityType)) openActivity(opener.dataset.activityType, opener);
  });
  render();
  return { render };
}
