import { getRecipe } from './recipes.js';
import { del, get, isOnline, post, probe } from './api.js';
import { openMealCard } from './meal-card.js';

// A local preview of choosing meals and confirming a cooked-meal diary entry.
// There are no network calls. Storage failure leaves the current page usable.
export function initFood({ getState, openDialog, onShoppingChange = () => {} }) {
  const selectionKey = 'bloom-room-food-selection-v1';
  const dialog = document.getElementById('recipe-dialog');
  const content = document.getElementById('recipe-content');
  const excludedIds = new Set();
  let entries = [];
  let currentRecipe = null;
  let latestEntryId = null;

  try {
    const saved = JSON.parse(sessionStorage.getItem(selectionKey));
    if (Array.isArray(saved)) saved.filter(id => typeof id === 'string' && getRecipe(id)).forEach(id => excludedIds.add(id));
  } catch { /* Default to all three ideas in the shopping list. */ }

  const node = (tag, className, text) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  };
  const button = (id, className, text) => {
    const element = node('button', className, text);
    element.type = 'button';
    element.id = id;
    return element;
  };
  function persist(key, value) {
    try { sessionStorage.setItem(key, JSON.stringify(value)); return true; }
    catch { return false; }
  }
  function localDay(value) {
    const date = new Date(value);
    return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
  }
  function entryToday(recipeId) {
    return entries.find(entry => entry.recipeId === recipeId && localDay(entry.createdAt) === localDay(Date.now()));
  }
  function isSelected(id) { return !excludedIds.has(id); }
  function focus(element) {
    element.tabIndex = -1;
    element.focus({ preventScroll: true });
  }
  function updateSelection() {
    const selection = document.getElementById('recipe-shopping');
    const selected = isSelected(currentRecipe.id);
    selection.setAttribute('aria-pressed', String(selected));
    selection.textContent = selected ? 'On your shopping list ✓' : 'Add to shopping list';
  }
  function updateMadeButton() {
    const made = document.getElementById('recipe-made');
    if (!made || !currentRecipe) return;
    made.disabled = Boolean(entryToday(currentRecipe.id));
    made.textContent = made.disabled ? 'In your diary ✓' : 'I made this';
  }

  // Today's meals come from the server, so they survive a reload. Shown in the Food tab and the diary.
  const logContainers = [document.getElementById('food-log'), document.getElementById('diary-meals')].filter(Boolean);
  let meals = [];
  let removed = null;
  let removedTimer = null;
  let listStatus = '';

  // An ISO date-time in local time with its offset: the server counts the day the way the user does.
  function localIso(date) {
    const pad = n => String(n).padStart(2, '0');
    const offset = -date.getTimezoneOffset();
    const abs = Math.abs(offset);
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
      + `${offset >= 0 ? '+' : '-'}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
  }
  function todayWindow() {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    return `from=${encodeURIComponent(localIso(start))}&to=${encodeURIComponent(localIso(end))}`;
  }
  const mealNames = meal => meal.items.map(item => item.display_name).join(', ');

  function renderToday() {
    for (const container of logContainers) {
      container.replaceChildren();
      container.hidden = !meals.length && !removed && !listStatus;
      if (container.hidden) continue;
      container.classList.add('meal-log');
      const heading = node('h3', '', container.id === 'diary-meals' ? 'From your kitchen' : 'Today');
      heading.tabIndex = -1;
      const list = node('ul', 'meal-log-list');
      for (const meal of meals) {
        const item = node('li', 'meal-log-item');
        const text = node('div');
        const names = mealNames(meal);
        const time = node('time', '', new Date(meal.occurred_at).toLocaleTimeString('en', { hour: 'numeric', minute: '2-digit' }));
        time.dateTime = meal.occurred_at;
        text.append(node('p', '', names), time);
        const remove = node('button', 'quiet-link', 'Remove');
        remove.type = 'button';
        remove.dataset.removeMeal = meal.id;
        remove.setAttribute('aria-label', `Remove ${names}`);
        item.append(text, remove);
        list.append(item);
      }
      const status = node('p', 'meal-log-status', listStatus);
      status.setAttribute('role', 'status');
      if (removed) {
        status.textContent = 'Removed. ';
        const undo = node('button', 'quiet-link', 'Undo');
        undo.type = 'button';
        undo.dataset.undoMeal = removed.id;
        status.append(undo);
      }
      container.append(heading, list, status);
    }
  }

  async function loadToday() {
    if (!isOnline()) { meals = []; renderToday(); return; }
    try {
      meals = (await get(`/meals?${todayWindow()}`)).meals;
      listStatus = '';
    } catch { listStatus = 'Bloom couldn’t load today’s meals.'; }
    renderToday();
  }

  function forgetRemoved() {
    clearTimeout(removedTimer);
    removed = null;
  }

  async function removeMeal(id) {
    const meal = meals.find(item => item.id === id);
    if (!meal) return;
    try { await del(`/meals/${id}`); }
    catch { listStatus = 'Couldn’t remove that, try again.'; renderToday(); return; }
    forgetRemoved();
    meals = meals.filter(item => item.id !== id);
    removed = meal;
    listStatus = '';
    removedTimer = setTimeout(() => { removed = null; renderToday(); }, 8000);
    renderToday();
  }

  async function undoRemove() {
    const meal = removed;
    if (!meal) return;
    forgetRemoved();
    const items = meal.items.map(item => ({
      catalog_id: item.catalog_id,
      name: item.catalog_id ? null : item.name,
      grams: item.catalog_id ? item.grams : null,
      amount_source: item.amount_source,
    }));
    try { await post('/meals', { items, occurred_at: meal.occurred_at }); }
    catch { listStatus = 'Couldn’t put that back, try again.'; removed = meal; }
    await loadToday();
  }

  function removeEntry(id) {
    entries = entries.filter(entry => entry.id !== id);
    updateMadeButton();
    if (id === latestEntryId) latestEntryId = null;
  }

  function showRecipe(recipe, opener) {
    currentRecipe = recipe;
    latestEntryId = null;
    const eyebrow = node('p', 'eyebrow', 'From the seasonal kitchen');
    const title = node('h2', '', recipe.title);
    title.id = 'recipe-title';
    title.tabIndex = -1;
    const meta = node('p', 'recipe-meta', `About ${recipe.minutes} min · Makes ${recipe.servings} portions`);
    const description = node('p', 'recipe-description', recipe.description);
    const selection = button('recipe-shopping', 'quiet-link recipe-selection', '');
    const ingredients = node('section', 'recipe-section');
    const ingredientsTitle = node('h3', '', 'What you’ll need');
    const ingredientList = node('ul', 'recipe-ingredients');
    recipe.ingredients.forEach(item => {
      const row = node('li');
      row.append(node('span', '', item.name), node('span', '', item.amount));
      ingredientList.append(row);
    });
    ingredients.append(ingredientsTitle, ingredientList);
    const method = node('section', 'recipe-section');
    const steps = node('ol', 'recipe-steps');
    recipe.steps.forEach(step => steps.append(node('li', '', step)));
    method.append(node('h3', '', 'At your pace'), steps);
    const actions = node('div', 'recipe-actions');
    const made = button('recipe-made', 'primary', 'I made this');
    const confirmation = node('div', 'meal-confirm');
    confirmation.id = 'meal-confirm';
    confirmation.hidden = true;
    confirmation.setAttribute('role', 'group');
    confirmation.setAttribute('aria-labelledby', 'meal-confirm-title');
    const confirmTitle = node('h3', '', 'Keep a cooking note?');
    confirmTitle.id = 'meal-confirm-title';
    const confirmText = node('p', '', `Add “${recipe.title}” to today’s diary as something you made.`);
    const confirmActions = node('div', 'recipe-confirm-actions');
    const save = button('meal-save', 'primary', 'Save to diary');
    const cancel = button('meal-cancel', 'quiet-link', 'Cancel');
    confirmActions.append(save, cancel);
    confirmation.append(confirmTitle, confirmText, confirmActions);
    const status = node('p', 'form-status');
    status.id = 'recipe-status';
    status.setAttribute('role', 'status');
    const undo = button('recipe-undo', 'quiet-link', 'Undo');
    undo.hidden = true;
    actions.append(made, confirmation, status, undo);
    const note = node('p', 'sheet-note', 'Example recipe · quantities make the whole recipe.');
    content.replaceChildren(eyebrow, title, meta, description, selection, ingredients, method, actions, note);
    updateSelection();
    updateMadeButton();

    selection.addEventListener('click', () => {
      if (isSelected(recipe.id)) excludedIds.add(recipe.id);
      else excludedIds.delete(recipe.id);
      persist(selectionKey, [...excludedIds]);
      updateSelection();
      onShoppingChange();
    });
    made.addEventListener('click', () => {
      status.textContent = '';
      undo.hidden = true;
      made.hidden = true;
      confirmation.hidden = false;
      focus(confirmTitle);
      confirmation.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'nearest' });
    });
    cancel.addEventListener('click', () => {
      confirmation.hidden = true;
      made.hidden = false;
      made.focus({ preventScroll: true });
    });
    save.addEventListener('click', () => {
      // Repeated clicks or reopening a recipe cannot add the same meal twice today.
      if (!entryToday(recipe.id)) {
        const entry = {
          id: globalThis.crypto?.randomUUID?.() || `meal-${Date.now()}-${entries.length}`,
          recipeId: recipe.id,
          createdAt: new Date().toISOString(),
        };
        entries = [...entries, entry].slice(-50);
        latestEntryId = entry.id;
        status.textContent = 'Added to your diary while this page stays open.';
      } else status.textContent = 'This recipe is already in today’s diary.';
      confirmation.hidden = true;
      made.hidden = false;
      updateMadeButton();
      undo.hidden = !latestEntryId;
      focus(status);
    });
    undo.addEventListener('click', () => {
      if (!latestEntryId) return;
      removeEntry(latestEntryId);
      undo.hidden = true;
      status.textContent = 'Cooking note removed.';
      made.focus({ preventScroll: true });
    });
    openDialog('recipe-dialog', opener);
    dialog.scrollTop = 0;
    title.focus({ preventScroll: true });
  }

  document.getElementById('meal-list').addEventListener('click', event => {
    const opener = event.target.closest('[data-recipe-id]');
    if (!opener) return;
    const recipe = getRecipe(opener.dataset.recipeId);
    const state = getState();
    if (recipe && recipe.region === state.region && recipe.season === state.season) showRecipe(recipe, opener);
  });
  for (const container of logContainers) {
    container.addEventListener('click', async event => {
      const remove = event.target.closest('[data-remove-meal]');
      const undo = event.target.closest('[data-undo-meal]');
      if (remove) {
        await removeMeal(remove.dataset.removeMeal);
        const again = container.querySelector('[data-undo-meal]');
        focus(again || container.querySelector('h3') || document.getElementById('food-title'));
      } else if (undo) {
        await undoRemove();
        focus(container.hidden ? document.getElementById('food-title') : container.querySelector('h3'));
      }
    });
  }
  // "What did you eat?": a sentence becomes the confirm card. Needs the Bloom server.
  const mealForm = document.getElementById('meal-form');
  const mealText = document.getElementById('meal-text');
  const mealNote = document.getElementById('meal-note');
  const mealCard = document.getElementById('meal-card');
  function updateMealForm() {
    const online = isOnline();
    for (const control of mealForm.elements) control.disabled = !online;
    if (!online) mealNote.textContent = 'Logging needs the Bloom server.';
    else if (mealNote.textContent === 'Logging needs the Bloom server.') mealNote.textContent = '';
  }
  function mealSaved() {
    mealText.value = '';
    mealNote.textContent = 'Saved to today.';
    focus(mealNote);
    loadToday();
  }
  mealForm.addEventListener('submit', event => {
    event.preventDefault();
    const text = mealText.value.trim();
    if (!text) { mealNote.textContent = 'Write what you ate first.'; mealText.focus(); return; }
    mealNote.textContent = '';
    openMealCard({ text, container: mealCard, onSaved: mealSaved });
  });
  updateMealForm();
  const goOnline = () => { updateMealForm(); loadToday(); };
  if (!isOnline()) probe().then(goOnline);
  // The server may start later: try again when the Food tab opens.
  addEventListener('hashchange', () => {
    if (!isOnline() && location.hash.includes('view=food')) probe().then(goOnline);
  });

  loadToday();
  return { isSelected, refreshLogs: loadToday };
}
