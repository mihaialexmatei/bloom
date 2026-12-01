import { post, put } from './api.js';
import { shrinkPhoto } from './photo.js';

// The meal confirm card (design of 3 Nov, "summary first"): one sentence in, a short summary out,
// and nothing is saved until Save. Calories and protein only appear inside the details.
// Any entry point can open it: the Food tab box, a cooked recipe, later Ask. A saved meal from
// today's list opens in the same card to be corrected (editMealCard).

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

// A food with numbers: a catalog food or a scanned product.
const counted = item => Boolean(item.catalog_id || item.barcode);

// Numbers per gram from the parse, so the details follow the sizes without another request.
function withRates(item) {
  const known = counted(item) && item.grams > 0 && item.kcal !== null;
  return {
    ...item,
    kcalPerGram: known ? item.kcal / item.grams : null,
    proteinPerGram: known && item.protein_g !== null ? item.protein_g / item.grams : null,
  };
}

function numbers(item) {
  if (item.kcalPerGram === null) return 'Numbers appear after saving.';
  const kcal = Math.round(item.kcalPerGram * item.grams);
  if (item.proteinPerGram === null) return `≈ ${kcal} kcal`;
  const protein = Math.round(item.proteinPerGram * item.grams * 10) / 10;
  return `≈ ${kcal} kcal · ${protein} g protein`;
}

function nameLine(item, text, onLeaveOut) {
  const line = node('div', 'meal-card-name-row');
  const leave = button('quiet-link meal-card-leave', 'Leave out', onLeaveOut);
  leave.setAttribute('aria-label', `Leave out ${item.name}`);
  line.append(node('p', 'meal-card-name', text), leave);
  return line;
}

function knownRow(item, onChange, onLeaveOut) {
  const row = node('li', 'meal-card-item');
  row.append(nameLine(item, item.name, onLeaveOut));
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

function unknownRow(item, onPick, onLeaveOut) {
  const row = node('li', 'meal-card-item');
  // A saved meal has no suggestions left: the food stays as it was saved, by name.
  if (!item.suggestions?.length) {
    row.append(nameLine(item, item.name, onLeaveOut), node('p', 'meal-card-numbers', 'Saved by name.'));
    return row;
  }
  row.append(nameLine(item, `Is “${item.name}” one of these?`, onLeaveOut));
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
    barcode: item.barcode ?? null,
    name: counted(item) ? null : item.name,
    grams: counted(item) ? item.grams : null,
    amount_source: item.amount_source,
  }));
}

function render(container, session, card, items, onSaved) {
  const title = node('h3', 'meal-card-title', card.title);
  title.tabIndex = -1;
  const parts = session.editing ? [node('p', 'eyebrow', 'Changing a meal'), title] : [title];
  if (card.line) parts.push(node('p', 'meal-card-line', card.line));

  const details = node('details', 'meal-card-details');
  details.append(node('summary', '', 'Foods and amounts'));
  const list = node('ul', 'meal-card-items');
  items.forEach((item, index) => {
    const redraw = changed => {
      if (changed) items[index] = changed;
      else items.splice(index, 1);
      const open = details.open;
      render(container, session, card, items, onSaved);
      container.querySelector('.meal-card-details').open = open;
    };
    const leaveOut = () => redraw(null);
    list.append(counted(item)
      ? knownRow(item, grams => redraw({ ...item, grams, amount_source: 'edited' }), leaveOut)
      : unknownRow(item, suggestion => redraw({
        ...item,
        catalog_id: suggestion.catalog_id,
        name: suggestion.name,
        portion_g: suggestion.portion_g,
        grams: suggestion.portion_g,
        amount_source: 'edited',
        kcalPerGram: null,
        proteinPerGram: null,
      }), leaveOut));
  });
  details.append(list);
  // Open Food Facts data is under the ODbL: say where a product's numbers come from.
  if (items.some(item => item.barcode)) details.append(node('p', 'meal-card-numbers', 'Product data: Open Food Facts (ODbL)'));
  details.open = session.editing;
  parts.push(details);
  if (!items.length) parts.push(node('p', 'meal-card-line', 'Everything is left out. Cancel to keep the meal as it was.'));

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
      const saved = await session.save(payload(items));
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
  if (items.length) actions.append(save);
  actions.append(cancel);
  parts.push(actions, status);
  container.replaceChildren(...parts);
}

// One request becomes one card. `request` returns { card, trace_id }; `texts` holds the copy that
// differs per entry point. The latest-session guard drops an answer for an older card.
async function openRequestCard({ container, onSaved, waiting, request, texts }) {
  const session = { saving: false, editing: false };
  latest.set(container, session);
  container.hidden = false;
  message(container, waiting);
  let body;
  try {
    body = await request();
  } catch (error) {
    if (latest.get(container) !== session) return;
    const byStatus = { 429: error.detail, 503: texts.unavailable };
    message(container, byStatus[error.status] ?? (error.decode ? texts.decode : texts.failed));
    return;
  }
  if (latest.get(container) !== session || body === null) return;
  if (!body.card.items.length) {
    message(container, texts.empty);
    return;
  }
  session.save = items => post('/meals', { items, trace_id: body.trace_id });
  render(container, session, body.card, body.card.items.map(withRates), onSaved);
  container.querySelector('.meal-card-title').focus({ preventScroll: true });
}

const UNAVAILABLE = 'Bloom can’t read that right now, try again in a moment.';

export function openMealCard({ text, container, onSaved }) {
  return openRequestCard({
    container,
    onSaved,
    waiting: 'Reading your meal…',
    request: () => post('/meals/parse', { text, lang: 'en' }, 20000),
    texts: {
      unavailable: UNAVAILABLE,
      failed: 'Something went wrong. Your text is still here.',
      empty: 'I couldn’t find a food in that. Try naming what was on the plate.',
    },
  });
}

// A photo of a meal: shrunk here, read by the server's vision model, then the same confirm card.
export function openPhotoCard({ file, container, onSaved }) {
  return openRequestCard({
    container,
    onSaved,
    waiting: 'Looking at your photo…',
    request: async () => {
      let image;
      try {
        image = await shrinkPhoto(file);
      } catch {
        throw Object.assign(new Error('The photo could not be decoded.'), { decode: true });
      }
      return post('/meals/photo', { image, lang: 'en' }, 60000);
    },
    texts: {
      unavailable: UNAVAILABLE,
      failed: 'Something went wrong. Try again, or type what you ate.',
      decode: 'Bloom can’t open this photo. Try a JPEG or a screenshot.',
      empty: 'I couldn’t see a food in that photo. You can type it instead.',
    },
  });
}

// A scanned or typed barcode: the server looks the product up and answers the same card.
// Unknown, or known without kcal (404): the card closes and onNotFound(name or null) takes over.
export function openBarcodeCard({ code, format = null, container, onSaved, onNotFound }) {
  return openRequestCard({
    container,
    onSaved,
    waiting: 'Looking it up…',
    request: async () => {
      try {
        return await post('/meals/barcode', { code, format, lang: 'en' }, 10000);
      } catch (error) {
        if (error.status === 404) {
          close(container);
          onNotFound(error.detail?.name ?? null);
          return null;
        }
        throw error;
      }
    },
    texts: {
      unavailable: 'Bloom can’t look that up right now, try again in a moment.',
      failed: 'Something went wrong. Try again, or type what you ate.',
      empty: 'Bloom doesn’t know this product yet. You can type what it was.',
    },
  });
}

// A meal from today's list, back in the card: Save writes over it (its time and trace stay).
export function editMealCard({ meal, container, onSaved }) {
  const session = { saving: false, editing: true };
  session.save = items => put(`/meals/${meal.id}`, { items });
  latest.set(container, session);
  container.hidden = false;
  const items = meal.items.map(item => withRates({
    catalog_id: item.catalog_id,
    barcode: item.barcode,
    name: item.display_name,
    grams: item.grams,
    amount_source: item.amount_source,
    kcal: item.kcal,
    protein_g: item.protein_g,
    portion_g: item.portion_g,
    suggestions: [],
  }));
  const card = { title: items.map(item => item.name).join(', '), line: null };
  render(container, session, card, items, onSaved);
  container.querySelector('.meal-card-title').focus({ preventScroll: true });
}
