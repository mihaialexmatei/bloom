import { post } from './api.js';

// The meal confirm card (design of 3 Nov, "summary first"): one sentence in, a short summary out,
// and nothing is saved until Save. Calories and protein only appear inside the details.
// Any entry point can open it: the Food tab box, a cooked recipe, later Ask.

const SIZES = { small: 0.5, normal: 1, big: 1.5 };
const MAX_GRAMS = 5000;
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

// Numbers per gram from the parse, so the details follow the sizes without another request.
function withRates(item) {
  const known = item.catalog_id && item.grams > 0 && item.kcal !== null;
  return {
    ...item,
    kcalPerGram: known ? item.kcal / item.grams : null,
    proteinPerGram: known ? item.protein_g / item.grams : null,
  };
}

function numbers(item) {
  if (item.kcalPerGram === null) return 'Numbers appear after saving.';
  const kcal = Math.round(item.kcalPerGram * item.grams);
  const protein = Math.round(item.proteinPerGram * item.grams * 10) / 10;
  return `≈ ${kcal} kcal · ${protein} g protein`;
}

function knownRow(item, onChange) {
  const row = node('li', 'meal-card-item');
  row.append(node('p', 'meal-card-name', item.name));
  const sizes = node('div', 'meal-card-sizes');
  sizes.setAttribute('role', 'group');
  sizes.setAttribute('aria-label', `Portion of ${item.name}`);
  for (const [size, factor] of Object.entries(SIZES)) {
    const grams = Math.round(item.portion_g * factor);
    const choice = button('size-choice', size, () => onChange(grams));
    choice.setAttribute('aria-pressed', String(item.grams === grams));
    sizes.append(choice);
  }
  const label = node('label', 'meal-card-grams');
  const input = node('input');
  input.type = 'number';
  input.min = '1';
  input.max = String(MAX_GRAMS);
  input.inputMode = 'numeric';
  input.value = String(Math.round(item.grams));
  input.setAttribute('aria-label', `Grams of ${item.name}`);
  input.addEventListener('change', () => {
    const grams = Number(input.value);
    // The API refuses these; keep the last good amount instead.
    if (!Number.isFinite(grams) || grams <= 0 || grams > MAX_GRAMS) {
      input.value = String(Math.round(item.grams));
      return;
    }
    onChange(grams);
  });
  label.append(input, ' g');
  sizes.append(label);
  row.append(sizes, node('p', 'meal-card-numbers', numbers(item)));
  return row;
}

function unknownRow(item, onPick) {
  const row = node('li', 'meal-card-item');
  row.append(node('p', 'meal-card-name', `I don’t know “${item.name}” yet. Is it one of these?`));
  const choices = node('div', 'meal-card-sizes');
  for (const suggestion of item.suggestions) {
    choices.append(button('size-choice', suggestion.name, () => onPick(suggestion)));
  }
  row.append(choices, node('p', 'meal-card-numbers', 'Otherwise saved by name.'));
  return row;
}

function payload(items) {
  return items.map(item => ({
    catalog_id: item.catalog_id,
    name: item.catalog_id ? null : item.name,
    grams: item.catalog_id ? item.grams : null,
    amount_source: item.amount_source,
  }));
}

function render(container, session, card, traceId, items, onSaved) {
  const title = node('h3', 'meal-card-title', card.title);
  title.tabIndex = -1;
  const parts = [title];
  if (card.line) parts.push(node('p', 'meal-card-line', card.line));

  const details = node('details', 'meal-card-details');
  details.append(node('summary', '', 'Show foods and amounts'));
  const list = node('ul', 'meal-card-items');
  items.forEach((item, index) => {
    const redraw = changed => {
      items[index] = changed;
      const open = details.open;
      render(container, session, card, traceId, items, onSaved);
      container.querySelector('.meal-card-details').open = open;
    };
    list.append(item.catalog_id
      ? knownRow(item, grams => redraw({ ...item, grams, amount_source: 'edited' }))
      : unknownRow(item, suggestion => redraw({
        ...item,
        catalog_id: suggestion.catalog_id,
        name: suggestion.name,
        portion_g: suggestion.portion_g,
        grams: suggestion.portion_g,
        amount_source: 'edited',
        kcalPerGram: null,
        proteinPerGram: null,
      })));
  });
  details.append(list);
  parts.push(details);

  const status = node('p', 'form-status meal-card-status');
  status.setAttribute('role', 'status');
  const actions = node('div', 'recipe-confirm-actions');
  const cancel = button('quiet-link', 'Cancel', () => close(container));
  const save = button('primary', 'Save', async () => {
    // The flag lives on the session, not the button: changing an amount redraws the button.
    if (session.saving) return;
    session.saving = true;
    save.disabled = true;
    status.textContent = '';
    try {
      const saved = await post('/meals', { items: payload(items), trace_id: traceId });
      if (latest.get(container) === session) close(container);
      onSaved(saved);
    } catch {
      session.saving = false;
      if (latest.get(container) !== session) return;
      const now = container.querySelector('.recipe-confirm-actions .primary');
      if (now) now.disabled = false;
      const note = container.querySelector('.meal-card-status');
      if (note) note.textContent = 'Something went wrong. Try saving again.';
    }
  });
  save.disabled = session.saving;
  actions.append(save, cancel);
  parts.push(actions, status);
  container.replaceChildren(...parts);
}

export async function openMealCard({ text, container, onSaved }) {
  const session = { saving: false };
  latest.set(container, session);
  container.hidden = false;
  message(container, 'Reading your meal…');
  let body;
  try {
    body = await post('/meals/parse', { text, lang: 'en' }, 20000);
  } catch (error) {
    if (latest.get(container) !== session) return;
    message(container, error.status === 503
      ? 'Bloom can’t read that right now, try again in a moment.'
      : 'Something went wrong. Your text is still here.');
    return;
  }
  if (latest.get(container) !== session) return;
  if (!body.card.items.length) {
    message(container, 'I couldn’t find a food in that. Try naming what was on the plate.');
    return;
  }
  render(container, session, body.card, body.trace_id, body.card.items.map(withRates), onSaved);
  container.querySelector('.meal-card-title').focus({ preventScroll: true });
}
