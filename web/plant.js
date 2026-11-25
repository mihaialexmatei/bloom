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
  const dots = [[-13, -28], [0, -30], [13, -28], [-7, -19], [7, -19], [-11, -9], [0, -8], [11, -9]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.200" fill="#e7b75f"/>`).join('');
  return `<ellipse cx="0" cy="1.500" rx="31" ry="5.200" fill="#6b575b" opacity=".12"/>
    <ellipse cx="0" cy="-.500" rx="20" ry="3.600" fill="#5c4f6c"/>
    <path d="M-24-36C-28-26-18-20-22-12C-25-5-16-1-12-1H12C16-1 25-5 22-12C18-20 28-26 24-36Z" fill="#8d7aa0"/>
    <path d="M10-36H24C28-26 18-20 22-12C25-5 16-1 12-1H8C14-6 12-14 15-22C17-28 14-33 10-36Z" fill="#6f5d86" opacity=".55"/>
    ${dots}<path d="M-16-31l3 20" stroke="#b6a8c5" stroke-width="2.400" stroke-linecap="round" opacity=".6"/>
    <path d="M-26-40h52v3.500q-4.333 4-8.667 0q-4.333 4-8.667 0q-4.333 4-8.667 0q-4.333 4-8.667 0q-4.333 4-8.667 0q-4.333 4-8.667 0Z" fill="#a08ab4"/>
    <ellipse cx="0" cy="-40" rx="26" ry="3" fill="#b6a8c5"/><ellipse cx="0" cy="-39.600" rx="21" ry="2.200" fill="#6e5546"/>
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
