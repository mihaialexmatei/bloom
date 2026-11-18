// The plant on the sill grows as Bloom is used: a new day counts for two, a question or a diary
// note for one. The count stays on this device only.
const KEY = 'bloom-plant-v1';
const STAGES = [0, 3, 8, 15, 25];
const LEFT = 'M0 0c-22 2-24-18-22-27 16-2 26 11 22 27Z';
const RIGHT = 'M0 0c-2-22 11-28 22-26 2 16-9 28-22 26Z';

function read() {
  try { return JSON.parse(localStorage.getItem(KEY)) || { points: 0, day: '' }; } catch { return { points: 0, day: '' }; }
}

function write(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* The plant simply stays as it is. */ }
}

export function plantStage() {
  const { points } = read();
  return STAGES.filter((need) => points >= need).length - 1;
}

export function plantDrawing(stage) {
  const height = [30, 42, 56, 68, 76][stage];
  const leaves = [[0.46, 'L', 1], [0.86, 'R', 1], [0.2, 'R', 0.62], [0.62, 'L', 0.74], [0.38, 'R', 0.7], [0.74, 'L', 0.6]].slice(0, stage + 2);
  const drawn = leaves.map(([at, side, size]) => `<g transform="translate(0 ${(-38 - height * at).toFixed(1)}) scale(${size})"><path d="${side === 'L' ? LEFT : RIGHT}" fill="${side === 'L' ? '#a9c39b' : '#bfd4ae'}"/></g>`).join('');
  const top = -38 - height;
  const bud = stage === 3 ? `<path d="M0 ${top + 2}q-6-6 0-15 6 9 0 15Z" fill="#e8b8a8"/>` : '';
  const flower = stage === 4
    ? `<g transform="translate(0 ${top - 6})"><g fill="#f0c9b8">${[0, 60, 120, 180, 240, 300].map((turn) => `<ellipse cy="-8" rx="4.600" ry="7.400" transform="rotate(${turn})"/>`).join('')}</g><circle r="4.400" fill="#f1cb94"/></g>`
    : '';
  return `<ellipse cx="0" cy="1.500" rx="31" ry="5.200" fill="#6b575b" opacity=".12"/>
    <ellipse cx="0" cy="-.5" rx="24" ry="4.200" fill="#c9a888"/><ellipse cx="0" cy="-1.400" rx="20" ry="3" fill="#b4916f"/>
    <path d="M-23-35l5.400 31q.8 3.600 5.600 3.600h24q4.800 0 5.600-3.600l5.400-31Z" fill="#6f8a86"/>
    <path d="M9-35l-3.400 34.600h6.400q4.800 0 5.600-3.600l5.400-31Z" fill="#5b7673" opacity=".7"/>
    <path d="M-16-28l3.600 22" stroke="#a9c0bb" stroke-width="2.600" stroke-linecap="round" opacity=".7"/>
    <path d="M-23.400-36h46.800l-1.200 7q-3 6-6.400.4-2.600-4.400-5.400.6-3.200 6.400-7 0-2.800-4.400-5.600 1-3.200 5.600-6.400-.8-2.800-4.800-5.800.4-3.400 5.400-7.800-1.200Z" fill="#f1e6d2"/>
    <path d="M-24-39.600h48q1.600 0 1.600 1.800t-1.600 1.800h-48q-1.600 0-1.600-1.800t1.600-1.800Z" fill="#fbf5ea"/>
    <ellipse cx="0" cy="-38" rx="20" ry="2.400" fill="#6e5546"/>
    <g class="sprout" stroke="#6f8a67" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
      <path d="M0-38V${top}" fill="none"/>${drawn}${bud}${flower}
    </g>`;
}

function grow(points) {
  const before = plantStage();
  const state = read();
  state.points += points;
  write(state);
  const after = plantStage();
  if (after === before) return;
  document.querySelectorAll('.scene-plant').forEach((node) => {
    node.innerHTML = plantDrawing(after);
    node.classList.remove('grew');
    node.getBoundingClientRect();
    node.classList.add('grew');
  });
}

export function initPlant() {
  const state = read();
  const today = new Date().toISOString().slice(0, 10);
  if (state.day !== today) {
    state.day = today;
    write(state);
    grow(2);
  }
  document.getElementById('question-form')?.addEventListener('submit', () => grow(1));
  document.getElementById('diary-form')?.addEventListener('submit', () => grow(1));
}
