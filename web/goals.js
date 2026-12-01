// Goals (UC5): a goal grows as a ladder of small steps, ticked by your logs and moved by a weekly
// check-in. Nothing here counts or decides: the server does, and says why in the trace.
import { del, get, isOnline, localIso, post, put } from './api.js';
import { el } from './coach.js';

const STAGES = { seed: 'Seed', sprout: 'Sprout', bloom: 'Bloom' };
const UNITS = { sport_minutes: 'min', sport_distance: 'km', gym_sets: 'sets', gym_reps: 'reps', gym_kg: 'kg', food_group: 'meals' };
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const FEELINGS = [['easy', 'Easy'], ['ok', 'Ok'], ['hard', 'Hard']];
// Picking a measure fills in an example sentence the student can change.
const MEASURES = {
  sport_minutes: ['Minutes of a sport', 'Walk 20 minutes a day'],
  sport_distance: ['Distance', 'Run 5 km'],
  gym_sets: ['Sets of an exercise', 'My first pull-up'],
  gym_reps: ['Reps of an exercise', '5 pull-ups'],
  gym_kg: ['Weight on an exercise', 'Squat 60 kg'],
  food_group: ['Meals with a food group', 'Vegetables at 2 meals a day'],
};
const STARTERS = {
  energy: 'Walk 20 minutes a day',
  eat_better: 'Vegetables at 2 meals a day',
  stronger: 'My first pull-up',
  event: 'Run 5 km',
};
const FALLBACK_STARTER = 'Walk 20 minutes a day';

function mondayIso(now = new Date()) {
  const day = new Date(now);
  day.setHours(0, 0, 0, 0);
  day.setDate(day.getDate() - ((day.getDay() + 6) % 7));
  return localIso(day);
}

const todayIso = () => localIso(new Date()).slice(0, 10);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
// Units read as words: 1 meal, 2 meals; min and km stay as they are.
const unitFor = (name, n) => (n === 1 && UNITS[name].endsWith('s') ? UNITS[name].slice(0, -1) : UNITS[name]);

function button(className, text, onClick) {
  const node = el('button', { type: 'button', class: className, text });
  if (onClick) node.addEventListener('click', onClick);
  return node;
}

function sourceChip(source) {
  if (!source?.url?.startsWith('https://')) return null;
  return el('a', { class: 'goal-source', href: source.url, target: '_blank', rel: 'noopener', text: source.title || source.publisher || 'Source' });
}

function stepText(step) {
  return step.edited ? `${step.amount} ${unitFor(step.measure.name, step.amount)}, ${plural(step.times_per_week, 'day')} a week` : step.label;
}

function friendly(error) {
  if (error?.status === 409) return 'You have 5 goals already. Archive one to start another.';
  if (error?.status === 429) return 'Bloom has answered a lot today. Try again tomorrow.';
  if (error?.status === 503) return 'Bloom can’t plan that right now. Try again in a moment.';
  if (error?.status === 422 && Array.isArray(error.detail?.reasons)) {
    return `A step grows faster than Bloom’s safety limits allow (${error.detail.reasons.join('; ')}).`;
  }
  return 'That didn’t work. Try again in a moment.';
}

// The goal card in the new-goal sheet, and inside a chat reply when the chat hears a goal.
export async function openGoalCard({ text = '', container, onSaved }) {
  container.hidden = false;
  const input = el('input', { id: `goal-text-${Math.random().toString(36).slice(2)}`, type: 'text', maxlength: '300', autocomplete: 'off', placeholder: 'Walk 20 minutes a day' });
  input.value = text;
  const status = el('p', { class: 'meal-form-note', role: 'status' });
  const form = el('form', { class: 'meal-form goal-form', novalidate: '' },
    el('label', { for: input.id, text: 'What would you like to grow?' }),
    el('div', { class: 'meal-form-row' }, input, el('button', { type: 'submit', class: 'primary', text: 'Plan it' })),
    status);
  const result = el('div', { class: 'goal-draft' });
  container.replaceChildren(form, result);

  async function plan() {
    const goal = input.value.trim();
    if (!goal) { status.textContent = 'Tell Bloom what you’d like to grow.'; input.focus(); return; }
    status.textContent = 'Planning small steps…';
    result.replaceChildren();
    try {
      const draft = await post('/goals/draft', { text: goal }, 60000);
      status.textContent = '';
      showDraft(result, draft, { input, plan, onSaved });
    } catch (error) {
      status.textContent = friendly(error);
    }
  }

  form.addEventListener('submit', (event) => { event.preventDefault(); plan(); });
  if (text) await plan(); else input.focus();
}

function showDraft(result, draft, { input, plan, onSaved }) {
  if (draft.outcome === 'guarded') {
    result.replaceChildren(el('p', { class: 'goal-reply', text: draft.reply }));
    return;
  }
  if (draft.outcome === 'needs_measure') {
    const pills = draft.measures.map((name) => button('size-choice', MEASURES[name][0], () => {
      input.value = MEASURES[name][1];
      input.focus();
      plan();
    }));
    result.replaceChildren(
      el('p', { text: 'Bloom couldn’t find something to count in that yet. Which of these fits?' }),
      el('div', { class: 'meal-card-sizes goal-measures', role: 'group', 'aria-label': 'What to count' }, pills));
    return;
  }

  const steps = draft.steps.map((step) => ({ ...step }));
  const title = el('input', { type: 'text', maxlength: '60', 'aria-label': 'Goal name' });
  title.value = draft.spec.title;
  const unit = UNITS[draft.spec.measure.name];
  const ladder = el('ol', { class: 'goal-ladder goal-ladder-edit' });
  // Seed first, Bloom last, Sprout between: redrawn when a step is left out.
  const stageOf = (index) => (index === 0 ? 'seed' : index === steps.length - 1 ? 'bloom' : 'sprout');
  function drawRows() {
    ladder.replaceChildren(...steps.map((step, index) => {
      const amount = el('input', { type: 'number', min: '0.1', step: 'any', inputmode: 'decimal', 'aria-label': `Step ${index + 1} amount in ${UNITS[step.measure.name]}` });
      amount.value = step.amount;
      const times = el('select', { 'aria-label': `Step ${index + 1} days a week` },
        [1, 2, 3, 4, 5, 6, 7].map((n) => { const option = el('option', { value: String(n), text: `${n}× a week` }); option.selected = n === step.times_per_week; return option; }));
      const label = el('p', { class: 'goal-step-label', text: stepText(step) });
      const edited = () => { step.amount = Number(amount.value); step.times_per_week = Number(times.value); step.edited = true; label.textContent = stepText(step); };
      amount.addEventListener('change', edited);
      times.addEventListener('change', edited);
      // The last step is the goal itself; a ladder keeps at least three steps.
      const leave = index < steps.length - 1 && steps.length > 3
        ? button('quiet-link meal-card-leave', 'Leave out', () => { steps.splice(index, 1); drawRows(); })
        : null;
      leave?.setAttribute('aria-label', `Leave out step ${index + 1}`);
      const stage = stageOf(index);
      return el('li', { class: `goal-step goal-step-${stage}` },
        el('span', { class: 'goal-stage', text: STAGES[stage] }),
        el('div', { class: 'goal-step-body' }, label,
          el('div', { class: 'goal-step-fields' }, amount, el('span', { class: 'goal-unit', text: UNITS[step.measure.name] }), times, leave),
          sourceChip(step.source)));
    }));
  }
  drawRows();
  const status = el('p', { class: 'form-status', role: 'status' });
  const save = button('primary', 'Save goal', async () => {
    save.disabled = true;
    status.textContent = '';
    // The last step is the target: changing it changes the goal.
    const last = steps[steps.length - 1];
    const spec = {
      ...draft.spec,
      title: title.value.trim() || draft.spec.title,
      target_amount: last.amount,
      target_times_per_week: last.times_per_week,
    };
    const clean = steps.map(({ edited, ...step }) => (edited ? { ...step, label: stepText({ ...step, edited }) } : step));
    try {
      await post('/goals', { spec, steps: clean, trace_id: draft.trace_id });
      result.replaceChildren(el('p', { class: 'msg-saved', text: 'Saved. Your first step is ready.' }));
      onSaved?.();
    } catch (error) {
      status.textContent = friendly(error);
      save.disabled = false;
    }
  });
  const origin = draft.ladder_source === 'model'
    ? 'Drafted from the guidelines and checked against Bloom’s safety limits.'
    : 'Built from Bloom’s step table, within its safety limits.';
  result.replaceChildren(
    el('label', { class: 'goal-title-field' }, el('span', { text: 'Name' }), title),
    el('p', { class: 'goal-unit-note', text: `${steps.every((s) => s.measure.name === draft.spec.measure.name) ? `Counted in ${unit}.` : 'Counted from your workouts.'} The next step comes only when this one feels easy.` }),
    ladder,
    el('p', { class: 'sheet-note', text: origin }),
    el('div', { class: 'activity-form-actions' }, save),
    status);
}

// The "Your goals" section in the Log screen.
export function initGoals({ openDialog }) {
  const section = document.getElementById('goals');
  const list = document.getElementById('goal-list');
  const status = document.getElementById('goal-status');
  const content = document.getElementById('goal-content');
  const dialog = document.getElementById('goal-dialog');
  let loading = null;

  function newGoal(text = '') {
    openDialog('goal-dialog');
    openGoalCard({ text, container: content, onSaved: () => { setTimeout(() => dialog.close(), 900); refresh(); } });
  }

  document.getElementById('goal-new').addEventListener('click', () => newGoal());

  async function starter() {
    let goal = null;
    try { goal = (await get('/profile')).goal; } catch { /* the starter falls back */ }
    const text = STARTERS[goal] || FALLBACK_STARTER;
    return el('div', { class: 'activity-empty goal-empty' },
      el('p', { text: 'No goals yet. Small ones grow best.' }),
      button('secondary', `Try: ${text}`, () => newGoal(text)));
  }

  function card(goal) {
    const step = goal.steps[goal.current_step];
    const note = el('p', { class: 'goal-note', role: 'status' });
    const rungs = goal.steps.map((s, i) => el('li', {
      class: `goal-rung${i < goal.current_step ? ' done' : ''}${i === goal.current_step ? ' now' : ''}`,
      'aria-current': i === goal.current_step ? 'step' : 'false',
      title: s.label,
    }));
    const days = goal.week ? goal.week.days.map((done, i) => el('span', {
      class: `goal-day${done ? ' done' : ''}`, role: 'img', 'aria-label': `${DAYS[i]}: ${done ? 'counted' : 'not yet'}`,
    })) : [];
    const parts = [
      el('div', { class: 'goal-head' },
        el('h3', { text: goal.title }),
        el('span', { class: `goal-stage goal-stage-${goal.stage}`, text: STAGES[goal.stage] })),
      el('ol', { class: 'goal-ladder', 'aria-label': `Step ${goal.current_step + 1} of ${goal.steps.length}` }, rungs),
      el('p', { class: 'goal-step-label', text: goal.status === 'reached' ? 'You reached this goal. It’s in bloom.' : step.label }),
    ];
    if (goal.week && goal.status === 'active') {
      parts.push(el('div', { class: 'goal-week' },
        el('div', { class: 'goal-days' }, days),
        el('span', { text: `${goal.week.count} of ${plural(goal.week.times_per_week, 'day')} this week` })));
    }
    if (goal.last_change) parts.push(el('p', { class: 'goal-why', text: goal.last_change.summary }));
    parts.push(sourceChip(step.source));

    if (goal.checkin_due) {
      const pills = FEELINGS.map(([value, label]) => button('size-choice', label, async () => {
        pills.forEach((pill) => { pill.disabled = true; });
        try {
          const answer = await post(`/goals/${goal.id}/checkin`, { week_start: mondayIso(), feeling: value });
          note.textContent = answer.summary;
          setTimeout(refresh, 1600);
        } catch (error) {
          note.textContent = friendly(error);
          pills.forEach((pill) => { pill.disabled = false; });
        }
      }));
      parts.push(el('div', { class: 'goal-checkin' },
        el('p', { text: 'How did this step feel this week?' }),
        el('div', { class: 'meal-card-sizes', role: 'group', 'aria-label': 'How did this step feel?' }, pills)));
    }

    const actions = el('div', { class: 'goal-actions' });
    if (goal.status === 'active') {
      if (goal.week?.swap_today) {
        note.textContent = 'Today has a smaller step. It still counts.';
      } else {
        actions.append(button('quiet-link', 'Not feeling it today', async (event) => {
          event.currentTarget.disabled = true;
          try {
            const { amount } = await post(`/goals/${goal.id}/swap`, { day: todayIso() });
            note.textContent = `Today’s smaller step: ${amount} ${unitFor(step.measure.name, amount)}. It still counts.`;
          } catch (error) {
            note.textContent = friendly(error);
            event.currentTarget.disabled = false;
          }
        }));
      }
    }
    actions.append(button('quiet-link', 'Archive', async () => {
      try { await put(`/goals/${goal.id}`, { status: 'archived' }); refresh(); } catch (error) { note.textContent = friendly(error); }
    }));
    let confirming = false;
    const remove = button('quiet-link', 'Delete', async () => {
      if (!confirming) { confirming = true; remove.textContent = 'Delete for good?'; return; }
      try { await del(`/goals/${goal.id}`); refresh(); } catch (error) { note.textContent = friendly(error); }
    });
    actions.append(remove);
    parts.push(actions, note);
    return el('article', { class: 'soft-card goal-card' }, parts);
  }

  async function refresh() {
    if (!isOnline()) {
      list.replaceChildren();
      status.textContent = 'Sign in to keep goals.';
      return;
    }
    if (loading) return loading;
    loading = (async () => {
      try {
        const { goals } = await get(`/goals?week_start=${encodeURIComponent(mondayIso())}`);
        status.textContent = '';
        list.replaceChildren(...(goals.length ? goals.map(card) : [await starter()]));
      } catch {
        status.textContent = 'Bloom can’t load your goals right now.';
      } finally {
        loading = null;
      }
    })();
    return loading;
  }

  // Refresh when the Log screen opens and after anything there is logged (the list redraws).
  const view = section.closest('[data-view]');
  new MutationObserver(() => { if (!view.hidden) refresh(); }).observe(view, { attributes: true, attributeFilter: ['hidden'] });
  let timer = null;
  new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(refresh, 300); })
    .observe(document.getElementById('activity-list'), { childList: true });
  if (!view.hidden) refresh();
  return { refresh };
}
