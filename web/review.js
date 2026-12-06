// Weekly review (UC7): Bloom looks back on a week. The server counts, writes and checks; this
// only shows the review, keeps the student's Accept / Not now, and opens the trace on request.
import { get, isOnline, localIso, post, probe } from './api.js';
import { el } from './coach.js';
import { currentPhase } from './cycle.js';

const DAY_MS = 86400000;
const FACT_CHIPS = [
  ['gym.workouts', (n) => `${n} gym workout${n === 1 ? '' : 's'}`],
  ['sport.minutes', (n) => `${n} min of sport`],
  ['meals.days_logged', (n) => `meals on ${n} day${n === 1 ? '' : 's'}`],
];
const STEP_TITLES = {
  tool: 'Looked up', search: 'Searched', facts: 'Facts', draft: 'Draft', check: 'Checks', fallback: 'Kept what passed',
};
const CHECKS = {
  'R-NUM': 'Every number comes from your logs',
  'R-CITE': 'Every idea has a source',
  'R-LOAD': 'No more weight after hard sessions or pain',
  'R-STEP': 'Steps stay small',
  'R-BODY': 'No weight or calorie advice',
  'R-TONE': 'Kind words only',
  'R-DOSE': 'No supplement doses',
};

// The week to look back on: this one on Sunday, otherwise the last full week.
export function reviewMonday(now = new Date()) {
  const day = new Date(now);
  day.setHours(0, 0, 0, 0);
  const back = (day.getDay() + 6) % 7 + (day.getDay() === 0 ? 0 : 7);
  day.setDate(day.getDate() - back);
  return day;
}

function weekLabel(monday) {
  const sunday = new Date(monday.getTime() + 6 * DAY_MS);
  const fmt = (d) => d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  return `${fmt(monday)} – ${fmt(sunday)}`;
}

function button(className, text, onClick) {
  const node = el('button', { type: 'button', class: className, text });
  node.addEventListener('click', onClick);
  return node;
}

function factValue(review, id) {
  return review.facts.find((f) => f.id === id)?.value;
}

function sourceOf(review, idea) {
  const found = review.sources.find((s) => s.id === idea.source_label);
  if (found?.url?.startsWith('https://')) {
    return el('a', { class: 'goal-source', href: found.url, target: '_blank', rel: 'noopener', text: found.publisher || found.title || 'Source' });
  }
  const fact = review.facts.find((f) => f.id === idea.source_label);
  return el('span', { class: 'goal-source review-own', title: fact?.label || '', text: 'From your logs' });
}

function stepBody(step) {
  const d = step.detail;
  switch (step.name) {
    case 'tool':
    case 'facts': {
      if (d.sources) return el('ul', { class: 'plain' }, d.sources.map((s) => el('li', {}, el('code', { text: s.id }), ` ${s.publisher}: ${s.title}`)));
      if (d.tool === 'search_guidelines') return el('p', { text: 'No passages found.' });
      const rows = Object.entries(d.facts || {});
      return rows.length
        ? el('ul', { class: 'plain' }, rows.map(([id, value]) => el('li', {}, el('code', { text: id }), ` ${value}`)))
        : el('p', { text: 'Nothing for this week.' });
    }
    case 'draft':
      return el('p', { text: d.source === 'template' ? 'Written by code from the facts (no model).' : `Written by ${step.usage?.model || 'the model'}.` });
    case 'check':
      return d.results.length
        ? el('ul', { class: 'plain' }, d.results.map((r) => el('li', { class: 'fail' }, el('strong', { text: r.check }), ` ${r.reason}`)))
        : el('ul', { class: 'plain' }, Object.entries(CHECKS).map(([id, text]) => el('li', { class: 'ok' }, el('strong', { text: id }), ` ${text}`)));
    default:
      return el('p', { text: step.summary });
  }
}

async function traceInto(container, traceId) {
  container.replaceChildren(el('p', { class: 'goal-note', text: 'Loading…' }));
  try {
    const trace = await get(`/review/traces/${traceId}`);
    container.replaceChildren(el('ol', { class: 'trace-list live-trace' }, trace.steps.map((step, i) => el('li', {},
      el('details', {},
        el('summary', {}, el('span', { class: 'step', text: `${i + 1}` }),
          el('span', { class: 'trace-copy' }, el('strong', { text: STEP_TITLES[step.name] || step.name }), el('span', { text: step.summary }))),
        el('div', { class: 'step-body' }, stepBody(step)))))));
  } catch {
    container.replaceChildren(el('p', { class: 'goal-note', text: 'Bloom can’t load how it got this right now.' }));
  }
}

function ideaRow(review, index, onChoice) {
  const idea = review.ideas[index];
  const accepted = review.accepted.includes(index);
  const dismissed = review.dismissed.includes(index);
  const choose = (choice) => async (event) => {
    event.currentTarget.disabled = true;
    await onChoice(index, choice);
  };
  const accept = button('size-choice', accepted ? 'Accepted' : 'Accept', choose('accept'));
  accept.setAttribute('aria-pressed', String(accepted));
  const later = button('size-choice', 'Not now', choose('dismiss'));
  later.setAttribute('aria-pressed', String(dismissed));
  return el('li', { class: `review-idea${dismissed ? ' dismissed' : ''}` },
    el('p', { text: idea.text }),
    sourceOf(review, idea),
    el('div', { class: 'meal-card-sizes review-choices', role: 'group', 'aria-label': 'Keep this idea for next week?' }, accept, later));
}

export function initReview() {
  const section = document.getElementById('review');
  const body = document.getElementById('review-body');
  const status = document.getElementById('review-status');
  const monday = reviewMonday();
  const weekStart = localIso(monday);
  document.getElementById('review-week').textContent = weekLabel(monday);

  function render(review) {
    const chips = FACT_CHIPS
      .map(([id, text]) => [factValue(review, id), text])
      .filter(([value]) => value > 0)
      .map(([value, text]) => el('span', { class: 'review-fact', text: text(value) }));
    const active = factValue(review, 'goals.active');
    if (active) chips.push(el('span', { class: 'review-fact', text: `${factValue(review, 'goals.met')} of ${active} goals met` }));
    const trace = el('div', { class: 'why-trace' });
    const why = el('details', { class: 'fold' },
      el('summary', {}, el('span', { text: 'How I got this' }), el('span', { class: 'fold-mark', 'aria-hidden': 'true', text: '⌄' })),
      trace);
    why.addEventListener('toggle', () => { if (why.open && !trace.childElementCount) traceInto(trace, review.trace_id); });
    const onChoice = async (index, choice) => {
      try {
        render(await post(`/review/${review.id}/ideas/${index}`, { choice }));
      } catch {
        status.textContent = 'That didn’t save. Try again in a moment.';
        render(review);
      }
    };
    body.replaceChildren(el('article', { class: 'soft-card review-card' },
      chips.length ? el('div', { class: 'review-facts' }, chips) : null,
      el('p', { class: 'review-summary', text: review.summary }),
      review.ideas.length ? el('p', { class: 'list-title', text: 'Ideas for next week' }) : null,
      review.ideas.length ? el('ol', { class: 'review-ideas' }, review.ideas.map((_, i) => ideaRow(review, i, onChoice))) : null,
      review.status === 'draft' ? button('quiet-link', 'Look again', make) : null,
      why));
  }

  function offer() {
    const which = new Date().getDay() === 0 ? 'this week' : 'last week';
    body.replaceChildren(button('secondary', `Look back on ${which}`, make));
  }

  async function make() {
    if (!isOnline()) { status.textContent = 'Sign in to look back on your week.'; return; }
    status.textContent = 'Bloom is looking back on your week…';
    body.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    try {
      const phase = currentPhase();
      render(await post('/review/week', { week_start: weekStart, ...(phase ? { cycle_phase: phase } : {}) }, 60000));
      status.textContent = '';
    } catch (error) {
      status.textContent = error?.status === 429
        ? 'Bloom has answered a lot today. Try again tomorrow.'
        : 'Bloom can’t look back on the week right now. Try again in a moment.';
      offer();
    }
  }

  async function refresh() {
    status.textContent = '';
    if (!(await probe())) { offer(); return; }
    try {
      render(await get(`/review/week?week_start=${encodeURIComponent(weekStart)}`));
    } catch (error) {
      if (error?.status !== 404) status.textContent = 'Bloom can’t load your review right now.';
      offer();
    }
  }

  const view = section.closest('[data-view]');
  new MutationObserver(() => { if (!view.hidden) refresh(); }).observe(view, { attributes: true, attributeFilter: ['hidden'] });
  if (!view.hidden) refresh();
  return { refresh, make };
}
