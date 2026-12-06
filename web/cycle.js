// Cycle tracking, only when switched on. The dates stay on this device; the phase is an
// estimate from the first day of the last period and the usual cycle length.
const KEY = 'bloom-cycle-v1';
const DAY_MS = 86400000;
const PHASES = [
  { name: 'Your period', note: 'The first days of the cycle.', colour: '#c9836a' },
  { name: 'Follicular phase', note: 'From the end of your period up to ovulation.', colour: '#a9c39b' },
  { name: 'Around ovulation', note: 'The middle of the cycle.', colour: '#f0d58a' },
  { name: 'Luteal phase', note: 'From ovulation until your next period.', colour: '#b6a8c5' },
];
const PHASE_KEYS = ['period', 'follicular', 'ovulation', 'luteal'];

function read() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
}

function write(value) {
  try { localStorage.setItem(KEY, JSON.stringify(value)); } catch { /* Then it lasts for this visit only. */ }
}

function clearSaved() {
  try { localStorage.removeItem(KEY); } catch { /* Optional storage. */ }
}

// Day counts where each phase ends: period, follicular, ovulation window, luteal.
function phaseEnds(length) {
  const ovulation = length - 14;
  return [5, ovulation - 1, ovulation + 1, length];
}

function calendarDay(when) {
  const date = new Date(when);
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS;
}

export function cycleToday({ start, length }, now = Date.now()) {
  const since = calendarDay(now) - calendarDay(`${start}T00:00`);
  if (!Number.isFinite(since) || since < 0) return null;
  const day = (since % length) + 1;
  const phase = phaseEnds(length).findIndex((end) => day <= end);
  return { day, length, phase };
}

// The phase sent with each chat message, or null when tracking is off.
export function currentPhase() {
  const saved = read();
  const now = saved.on && saved.start ? cycleToday({ start: saved.start, length: saved.length || 28 }) : null;
  return now ? PHASE_KEYS[now.phase] : null;
}

// The days before the next period that count as a dip, like the period itself.
export const DIP_DAYS_BEFORE = 3;

// Whether a dip in strength is expected on a workout's day, for the gym rule R: true on period
// days and the last days of the cycle, false on other days, null when tracking is off or the day
// is unknown. The dates stay on this device; only this yes/no goes with a workout.
export function dipOn(when = new Date(), saved = read()) {
  if (!saved.on || !saved.start) return null;
  const length = saved.length || 28;
  const now = cycleToday({ start: saved.start, length }, new Date(when).getTime());
  if (!now) return null;
  return now.phase === 0 || now.day > length - DIP_DAYS_BEFORE;
}

// What a workout sends: the dip only matters (rule R) when an exercise felt hard or too much,
// so on any other workout nothing about the cycle leaves the phone.
export function dipForWorkout(exercises, when = new Date(), saved = read()) {
  const hard = exercises.some(exercise => exercise.rating === 'hard' || exercise.rating === 'too_much');
  return hard ? dipOn(when, saved) : null;
}

function ring({ day, length }) {
  const ends = phaseEnds(length);
  const point = (share, radius) => {
    const angle = share * 2 * Math.PI - Math.PI / 2;
    return [50 + radius * Math.cos(angle), 50 + radius * Math.sin(angle)];
  };
  const arcs = ends.map((end, index) => {
    const from = (index ? ends[index - 1] : 0) / length;
    const to = end / length;
    const [x1, y1] = point(from + 0.006, 40);
    const [x2, y2] = point(to - 0.006, 40);
    return `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)}A40 40 0 ${to - from > 0.5 ? 1 : 0} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="${PHASES[index].colour}" stroke-width="9" stroke-linecap="round" fill="none"/>`;
  }).join('');
  const [x, y] = point((day - 0.5) / length, 40);
  return `<svg viewBox="0 0 100 100" aria-hidden="true">${arcs}<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7" fill="#fffaf0" stroke="#3b3346" stroke-width="2.500"/>
    <text x="50" y="49" text-anchor="middle" class="cycle-number">${day}</text><text x="50" y="62" text-anchor="middle" class="cycle-of">of ${length}</text></svg>`;
}

export function initCycle() {
  const form = document.getElementById('cycle-form');
  const fields = document.getElementById('cycle-fields');
  const card = document.getElementById('cycle-today');
  const intro = document.getElementById('cycle-intro');
  const saved = read();
  form.elements.on.checked = saved.on === true;
  form.elements.start.value = saved.start || '';
  form.elements.days.value = saved.length || 28;
  form.elements.start.max = new Date().toISOString().slice(0, 10);

  function show() {
    const length = Math.min(40, Math.max(21, Number(form.elements.days.value) || 28));
    const on = form.elements.on.checked;
    if (!on) {
      form.elements.start.value = '';
      clearSaved();
    } else {
      write({ on, start: form.elements.start.value, length });
    }
    fields.hidden = !on;
    intro.hidden = on;
    const now = on && form.elements.start.value ? cycleToday({ start: form.elements.start.value, length }) : null;
    card.hidden = !now;
    if (!now) return;
    document.getElementById('cycle-ring').innerHTML = ring(now);
    document.getElementById('cycle-day').textContent = `Day ${now.day} of ${now.length}`;
    document.getElementById('cycle-phase').textContent = PHASES[now.phase].name;
    document.getElementById('cycle-note').textContent = PHASES[now.phase].note;
  }

  form.addEventListener('change', show);
  form.addEventListener('submit', (event) => event.preventDefault());
  show();
}
