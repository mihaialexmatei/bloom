import { del, get, isOnline, localIso, put } from './api.js';

// Gym progress (UC2) under the Activity tab: this week's sets per muscle, the split Bloom sees in
// the last 4 weeks, records, one exercise's line over 12 weeks, and the user's routines.
// The charts are plain SVG; every chart has a text label that reads the numbers out.

const SVG = 'http://www.w3.org/2000/svg';
const DAY_MS = 24 * 60 * 60 * 1000;

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}
function svgNode(tag, attributes = {}) {
  const element = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  return element;
}
function button(className, text, onClick) {
  const element = node('button', className, text);
  element.type = 'button';
  if (onClick) element.addEventListener('click', onClick);
  return element;
}
function chart(width, height, label) {
  const svg = svgNode('svg', { viewBox: `0 0 ${width} ${height}`, class: 'gym-chart', role: 'img', 'aria-label': label });
  const title = svgNode('title');
  title.textContent = label;
  svg.append(title);
  return svg;
}
const number = value => (Number.isInteger(value) ? String(value) : value.toFixed(1));

// Horizontal bars, one per entry: [{ label, value }].
export function bars(entries, { label, unit = '' }) {
  const width = 320;
  const row = 26;
  const labelWidth = 104;
  const valueWidth = unit ? 60 : 36;
  const height = Math.max(row * entries.length, row);
  const amount = value => (unit ? `${number(value)} ${value === 1 ? unit.replace(/s$/, '') : unit}` : number(value));
  const words = entries.map(entry => `${entry.label} ${amount(entry.value)}`).join(', ');
  const svg = chart(width, height, `${label}: ${words || 'none yet'}`);
  const max = Math.max(...entries.map(entry => entry.value), 1);
  entries.forEach((entry, index) => {
    const y = index * row;
    const name = svgNode('text', { x: 0, y: y + 17 });
    name.textContent = entry.label;
    const length = Math.max(((width - labelWidth - valueWidth) * entry.value) / max, 2);
    const bar = svgNode('rect', { x: labelWidth, y: y + 5, width: length, height: 16, rx: 4, class: 'gym-bar' });
    const value = svgNode('text', { x: labelWidth + length + 6, y: y + 17 });
    value.textContent = amount(entry.value);
    svg.append(name, bar, value);
  });
  return svg;
}

// A line over time: [{ x: Date, y: number }], oldest first.
export function lineChart(points, { label, unit }) {
  const width = 320;
  const height = 160;
  const pad = { left: 36, right: 12, top: 12, bottom: 24 };
  const words = points.map(point => `${point.x.toLocaleDateString('en', { day: 'numeric', month: 'short' })} ${number(point.y)} ${unit}`).join(', ');
  const svg = chart(width, height, `${label}: ${words}`);
  const ys = points.map(point => point.y);
  const low = Math.min(...ys);
  const high = Math.max(...ys);
  const span = high - low || 1;
  const first = points[0].x.getTime();
  const range = points.at(-1).x.getTime() - first || 1;
  const x = point => pad.left + ((point.x.getTime() - first) / range) * (width - pad.left - pad.right);
  const y = point => height - pad.bottom - ((point.y - low) / span) * (height - pad.top - pad.bottom);
  svg.append(svgNode('line', { x1: pad.left, y1: height - pad.bottom, x2: width - pad.right, y2: height - pad.bottom, class: 'gym-axis' }));
  svg.append(svgNode('polyline', { points: points.map(point => `${x(point)},${y(point)}`).join(' '), class: 'gym-line' }));
  for (const point of points) svg.append(svgNode('circle', { cx: x(point), cy: y(point), r: 3.5, class: 'gym-dot' }));
  for (const [value, at] of [[high, pad.top + 4], [low, height - pad.bottom]]) {
    const text = svgNode('text', { x: 0, y: at });
    text.textContent = `${number(value)}`;
    svg.append(text);
  }
  for (const [point, anchor] of [[points[0], 'start'], [points.at(-1), 'end']]) {
    const text = svgNode('text', { x: anchor === 'start' ? pad.left : width - pad.right, y: height - 6, 'text-anchor': anchor });
    text.textContent = point.x.toLocaleDateString('en', { day: 'numeric', month: 'short' });
    svg.append(text);
  }
  return svg;
}

// Monday local midnight to the next one; a clock change can make that 7 days and an hour.
function thisWeek() {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const end = new Date(start);
  end.setDate(end.getDate() + 7);
  const from = new Date(Math.max(start.getTime(), end.getTime() - 7 * DAY_MS));
  return `from=${encodeURIComponent(localIso(from))}&to=${encodeURIComponent(localIso(end))}`;
}

function recordText(record) {
  if (record.heaviest_kg === null) return `most reps ${record.most_reps}`;
  return `heaviest ${number(record.heaviest_kg)} kg × ${record.heaviest_reps} · most reps ${record.most_reps}`;
}

export function initGymProgress(root) {
  const body = node('div', 'gym-progress-body');
  const status = node('p', 'gym-note');
  status.setAttribute('role', 'status');
  root.append(body, status);

  async function showLine(record, place) {
    let points;
    try {
      points = (await get(`/gym/history?exercise=${encodeURIComponent(record.key)}&weeks=12`)).points;
    } catch { place.replaceChildren(node('p', 'gym-note', 'Couldn’t load that line, try again.')); return; }
    const bodyweight = record.heaviest_kg === null;
    const values = points
      .map(point => ({ x: new Date(point.occurred_at), y: bodyweight ? point.top_reps : point.top_kg }))
      .filter(point => point.y !== null);
    if (values.length < 2) { place.replaceChildren(node('p', 'gym-note', 'Log this exercise twice to see a line.')); return; }
    const label = `${record.display_name}, ${bodyweight ? 'most reps' : 'heaviest set in kg'} per workout, last 12 weeks`;
    place.replaceChildren(lineChart(values, { label, unit: bodyweight ? 'reps' : 'kg' }));
  }

  function routineItem(routine) {
    const item = node('li');
    item.append(node('span', '', `${routine.name}: ${routine.exercises.map(e => `${e.display_name} × ${e.sets}`).join(', ')}`));
    const change = button('quiet-link', 'Change', () => {
      const form = node('form', 'workout-routine-form');
      const nameLabel = node('label', 'activity-field');
      nameLabel.append(node('span', '', 'Name'));
      const name = node('input');
      Object.assign(name, { value: routine.name, maxLength: 60 });
      nameLabel.append(name);
      form.append(nameLabel);
      const counts = routine.exercises.map(exercise => {
        const label = node('label', 'activity-field');
        label.append(node('span', '', `Sets of ${exercise.display_name}`));
        const sets = node('input');
        Object.assign(sets, { type: 'number', min: '1', max: '10', step: '1', value: exercise.sets });
        label.append(sets);
        form.append(label);
        return sets;
      });
      const note = node('p', 'form-status');
      note.setAttribute('role', 'status');
      const save = button('quiet-link', 'Save');
      save.type = 'submit';
      form.append(save, button('quiet-link', 'Cancel', () => refresh()), note);
      form.addEventListener('submit', async event => {
        event.preventDefault();
        const exercises = routine.exercises.map((exercise, index) => ({
          exercise_id: exercise.exercise_id, name: exercise.exercise_id ? null : exercise.name,
          key: exercise.exercise_id ? null : exercise.key,
          sets: Math.min(Math.max(Math.round(Number(counts[index].value)) || 1, 1), 10),
        }));
        try {
          await put(`/gym/routines/${routine.id}`, { name: name.value.trim(), exercises });
          refresh();
        } catch (error) {
          note.textContent = error?.status === 409 ? 'You already have a routine with that name.' : 'Couldn’t save that, check the name and try again.';
        }
      });
      item.replaceChildren(form);
      name.focus();
    });
    const remove = button('quiet-link', 'Remove', async () => {
      if (!confirm(`Remove the routine “${routine.name}”? Your logged workouts stay.`)) return;
      try { await del(`/gym/routines/${routine.id}`); status.textContent = `${routine.name} removed.`; refresh(); }
      catch { status.textContent = 'Couldn’t remove that routine, try again.'; }
    });
    item.append(change, remove);
    return item;
  }

  async function refresh() {
    root.hidden = !isOnline();
    if (!isOnline()) return;
    let summary, records, routines;
    try {
      [summary, { records }, { routines }] = await Promise.all([
        get(`/gym/summary?${thisWeek()}`), get('/gym/records'), get('/gym/routines'),
      ]);
    } catch {
      body.replaceChildren(node('p', 'gym-note', 'Bloom couldn’t load your gym progress.'));
      return;
    }
    if (!records.length && !routines.length) {
      body.replaceChildren(node('p', 'gym-note', 'Log a workout to see your sets, records and lines here.'));
      return;
    }
    const parts = [node('h3', '', 'This week')];
    const muscles = Object.entries(summary.sets_per_muscle)
      .map(([muscle, value]) => ({ label: muscle, value }))
      .sort((a, b) => b.value - a.value);
    if (muscles.length) parts.push(node('p', 'gym-note gym-chart-note', 'Sets per muscle. A helping muscle counts as half a set.'), bars(muscles, { label: 'Sets per muscle this week (half a set for a helping muscle)', unit: 'sets' }));
    else parts.push(node('p', 'gym-note', 'No sets ticked this week yet.'));
    if (summary.left_out) parts.push(node('p', 'gym-note', `${summary.left_out} ${summary.left_out === 1 ? 'set' : 'sets'} of your own exercises aren’t counted per muscle.`));
    parts.push(node('h3', '', 'Your split'), node('p', 'gym-split', summary.split_text), node('p', 'gym-note', 'From your workouts of the last 4 weeks.'));
    if (records.length) {
      parts.push(node('h3', '', 'Records'), node('p', 'gym-note gym-chart-note', 'Tap an exercise to see its line over 12 weeks.'));
      const list = node('ul', 'gym-records');
      const line = node('div', 'gym-line-place');
      line.setAttribute('aria-live', 'polite');
      for (const record of records) {
        const item = node('li');
        const pick = button('', record.display_name, () => showLine(record, line));
        pick.setAttribute('aria-label', `Show the line for ${record.display_name}`);
        item.append(pick, node('span', '', recordText(record)));
        list.append(item);
      }
      parts.push(list, line);
    }
    if (routines.length) {
      parts.push(node('h3', '', 'Routines'));
      const list = node('ul', 'gym-routine-list');
      for (const routine of routines) list.append(routineItem(routine));
      parts.push(list);
    }
    body.replaceChildren(...parts);
  }

  refresh();
  return { refresh };
}
