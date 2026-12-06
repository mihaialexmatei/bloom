import { getRecipe } from './recipes.js';
import { createIcon } from './icons.js';
import { del, get, isOnline, localIso, needsSignIn, post, probe } from './api.js';
import { openScanner } from './barcode.js';
import { editMealCard, openBarcodeCard, openMealCard, openPhotoCard } from './meal-card.js';

// The Food tab: seasonal recipe ideas and the shopping list (kept in this tab), and meal logging
// through the API: "What did you eat?", "I made this", and today's meals with change, remove and undo.
export function initFood({ getState, openDialog, onShoppingChange = () => {} }) {
  const selectionKey = 'bloom-room-food-selection-v1';
  const dialog = document.getElementById('recipe-dialog');
  const content = document.getElementById('recipe-content');
  const excludedIds = new Set();
  let currentRecipe = null;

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
  // Today's meals come from the server, so they survive a reload. Shown in the Food tab and the diary.
  const logContainers = [document.getElementById('food-log'), document.getElementById('diary-meals')].filter(Boolean);
  let meals = [];
  let removed = null;
  let removedTimer = null;
  let listStatus = '';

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
      const inFood = container.id === 'food-log';
      const empty = !meals.length && !removed && !listStatus;
      container.hidden = empty && !inFood;
      if (container.hidden) continue;
      container.classList.add('meal-log');
      const heading = node(inFood ? 'h2' : 'h3', '', inFood ? 'Today’s meals' : 'From your kitchen');
      if (inFood) heading.id = 'food-log-title';
      heading.tabIndex = -1;
      if (empty) {
        const note = node('div', 'activity-empty meal-log-empty');
        const icon = node('span');
        icon.setAttribute('aria-hidden', 'true');
        icon.append(createIcon('bowl'));
        note.append(icon, node('p', '', 'Nothing logged yet today. Write what you ate above, or cook one of the ideas below.'));
        container.append(heading, note);
        continue;
      }
      const list = node('ul', 'meal-log-list');
      for (const meal of meals) {
        const item = node('li', 'meal-log-item');
        // In the Food tab a meal opens in the card to be corrected; the diary only lists.
        const editable = inFood;
        const text = node(editable ? 'button' : 'div', editable ? 'meal-log-edit' : '');
        const names = mealNames(meal);
        if (editable) {
          text.type = 'button';
          text.dataset.editMeal = meal.id;
          text.setAttribute('aria-label', `Change ${names}`);
        }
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
    // Out of the list before the request, so a second click finds nothing to remove.
    const before = meals;
    meals = meals.filter(item => item.id !== id);
    try { await del(`/meals/${id}`); }
    catch { meals = before; listStatus = 'Couldn’t remove that, try again.'; renderToday(); return; }
    forgetRemoved();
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

  function showRecipe(recipe, opener) {
    currentRecipe = recipe;
    const eyebrow = node('p', 'eyebrow', 'From the seasonal kitchen');
    const title = node('h2', '', recipe.title);
    title.id = 'recipe-title';
    title.tabIndex = -1;
    const meta = node('p', 'recipe-meta', `${recipe.minutes} min · ${recipe.servings} portions`);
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
    const card = node('div', 'meal-confirm meal-card');
    card.hidden = true;
    const status = node('p', 'form-status');
    status.id = 'recipe-status';
    status.setAttribute('role', 'status');
    // A cooked recipe is logged through the same card as a typed meal, from its name.
    made.toggleAttribute('data-sign-in-first', needsSignIn());
    made.disabled = !isOnline() && !needsSignIn();
    if (made.disabled) status.textContent = 'Logging needs the Bloom server.';
    actions.append(made, card, status);
    const note = node('p', 'sheet-note', 'Quantities are for the whole recipe.');
    content.replaceChildren(eyebrow, title, meta, description, selection, ingredients, method, actions, note);
    updateSelection();

    selection.addEventListener('click', () => {
      if (isSelected(recipe.id)) excludedIds.add(recipe.id);
      else excludedIds.delete(recipe.id);
      persist(selectionKey, [...excludedIds]);
      updateSelection();
      onShoppingChange();
    });
    made.addEventListener('click', async () => {
      status.textContent = '';
      made.disabled = true;
      await openMealCard({
        text: recipe.title,
        container: card,
        onSaved: () => {
          status.textContent = 'Saved to today.';
          focus(status);
          loadToday();
        },
      });
      made.toggleAttribute('data-sign-in-first', needsSignIn());
      made.disabled = !isOnline() && !needsSignIn();
      // After the card has loaded, so all of it comes into view.
      card.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'nearest' });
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
      const edit = event.target.closest('[data-edit-meal]');
      if (edit) {
        const meal = meals.find(item => item.id === edit.dataset.editMeal);
        if (!meal) return;
        mealNote.textContent = '';
        editMealCard({
          meal,
          container: mealCard,
          onSaved: () => { mealNote.textContent = 'Changes saved.'; focus(mealNote); loadToday(); },
        });
        mealCard.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
      } else if (remove) {
        await removeMeal(remove.dataset.removeMeal);
        const again = container.querySelector('[data-undo-meal]');
        focus(again || container.querySelector('h2, h3') || document.getElementById('food-title'));
      } else if (undo) {
        await undoRemove();
        focus(container.hidden ? document.getElementById('food-title') : container.querySelector('h2, h3'));
      }
    });
  }
  // "What did you eat?": a sentence becomes the confirm card. Needs the Bloom server.
  const mealForm = document.getElementById('meal-form');
  const mealText = document.getElementById('meal-text');
  const mealNote = document.getElementById('meal-note');
  const mealCard = document.getElementById('meal-card');
  function updateMealForm() {
    const signInFirst = needsSignIn();
    const usable = isOnline() || signInFirst;
    mealForm.toggleAttribute('data-sign-in-first', signInFirst);
    for (const control of mealForm.elements) control.disabled = !usable;
    if (!usable) mealNote.textContent = 'Logging needs the Bloom server.';
    else if (mealNote.textContent === 'Logging needs the Bloom server.') mealNote.textContent = '';
  }
  function mealSaved() {
    mealText.value = '';
    mealNote.textContent = 'Saved to today.';
    focus(mealNote);
    loadToday();
  }
  mealForm.addEventListener('submit', async event => {
    event.preventDefault();
    const text = mealText.value.trim();
    if (!text) { mealNote.textContent = 'Write what you ate first.'; mealText.focus(); return; }
    mealNote.textContent = '';
    // One parse at a time: each one is a model call with the real parser.
    for (const control of mealForm.elements) control.disabled = true;
    await openMealCard({ text, container: mealCard, onSaved: mealSaved });
    updateMealForm();
  });
  // "Add a photo": the same card, from a picture. The picker's value is reset so the same photo can be chosen again.
  const mealPhoto = document.getElementById('meal-photo');
  mealPhoto.addEventListener('change', async () => {
    const file = mealPhoto.files[0];
    mealPhoto.value = '';
    if (!file) return;
    mealNote.textContent = '';
    for (const control of mealForm.elements) control.disabled = true;
    await openPhotoCard({ file, container: mealCard, onSaved: mealSaved });
    updateMealForm();
  });
  // "Scan a barcode": a packaged product with its own label numbers, in the same card.
  // Unknown products go back to the text box, with the name when Open Food Facts had one.
  const scanButton = document.getElementById('meal-scan');
  scanButton.addEventListener('click', () => {
    mealNote.textContent = '';
    openScanner({
      openDialog,
      opener: scanButton,
      onCode: async (code, format) => {
        for (const control of mealForm.elements) control.disabled = true;
        await openBarcodeCard({
          code,
          format,
          container: mealCard,
          onSaved: mealSaved,
          onNotFound: name => {
            if (name) mealText.value = name;
            mealNote.textContent = 'Bloom doesn’t know this product yet. You can type what it was.';
          },
        });
        updateMealForm();
        if (mealCard.hidden) mealText.focus();
      },
    });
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
