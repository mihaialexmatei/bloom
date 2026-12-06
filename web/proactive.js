// Today's card from Bloom's proactive engine (POST /proactive/today), with its full reasoning.
// The preview picks "now" from its own controls: a Sunday in the chosen season, at the chosen
// light. ?now=2026-12-06T12:00 overrides it, so any day can be demonstrated.

import { post } from './api.js';
import { el, checkpointList } from './coach.js';

const snoozeKey = 'bloom-room-snooze-v1';
const SUNDAYS = { spring: '2026-04-12', summer: '2026-07-12', autumn: '2026-10-25', winter: '2027-01-10' };
const CLOCK = { morning: '07:45', day: '12:30', evening: '19:20', night: '23:40' };
const FOOD_TRIGGERS = ['weekly_food_ideas', 'seasonal_switch'];
const CODES = {
  FITS: 'Fits', NOT_IN_SEASON: 'Not in season', NOT_VEGETARIAN: 'Not vegetarian', DISLIKED: 'You skip it',
  EATEN_OFTEN: 'Had it often', KEPT_SHORT: 'Kept short', LOW_ENERGY: 'Another day',
};

export function previewNow(state) {
  const override = new URLSearchParams(location.search).get('now');
  return override || `${SUNDAYS[state.season]}T${CLOCK[state.time]}`;
}

function readSnooze() {
  try { return JSON.parse(sessionStorage.getItem(snoozeKey)) || null; } catch { return null; }
}

export function rememberSnooze(card) {
  if (!card) return;
  try { sessionStorage.setItem(snoozeKey, JSON.stringify({ trigger_id: card.trigger_id, occurrence: card.occurrence.split(':').slice(1).join(':') })); } catch { /* Optional storage. */ }
}

export function forgetSnooze() {
  try { sessionStorage.removeItem(snoozeKey); } catch { /* Optional storage. */ }
}

export function todayRequest(state) {
  const now = previewNow(state);
  const snooze = readSnooze();
  return {
    now,
    region: state.region,
    settings: { pace: state.pace || 'gentle', muted: state.idea === 'pause' ? FOOD_TRIGGERS : [] },
    history: snooze ? [{ ...snooze, created_at: now, status: 'later' }] : [],
    vegetarian: true,
  };
}

export function fetchToday(state) {
  return post('/proactive/today', todayRequest(state), 5000);
}

function stepBody(step) {
  const d = step.details;
  switch (step.name) {
    case 'trigger':
      return [el('p', {}, el('code', { text: `${d.trigger_id} · ${d.version}` }), ` fires on: ${d.rule.toLowerCase()}.`)];
    case 'gate':
      return [checkpointList({ ...d.checkpoint, name: `${d.gate_version}` })];
    case 'context':
      return [el('ul', { class: 'plain' },
        el('li', { text: `Time: ${d.local_time} (${d.part_of_day})` }),
        el('li', { text: `Season: ${d.season}` }),
        el('li', { text: `Reach-out setting: ${d.pace}` }),
        el('li', { text: `Food: ${d.vegetarian ? 'vegetarian' : 'no preference'}${d.dislikes.length ? `, skips ${d.dislikes.join(', ')}` : ''}` }),
        el('li', { text: `Meals logged this week: ${d.meals_last_7_days}` }))];
    case 'candidates':
      return [el('p', { class: 'fine', text: `From the ${d.source}; ${d.considered} considered.` }),
        el('ul', { class: 'decisions' }, d.decisions.map(c => el('li', { class: `decision decision-${c.verdict}` },
          el('span', { class: 'reason-code', text: CODES[c.reason_code] || c.reason_code }),
          el('strong', { text: c.title }),
          el('span', { class: 'reason', text: c.reason }))))];
    case 'write':
      return [el('p', { text: d.note })];
    case 'tone':
      return [checkpointList({ ...d.checkpoint, name: d.fallback_used ? 'tone/1 · fallback used' : 'tone/1' })];
    default:
      return [];
  }
}

function stepList(steps) {
  const list = el('ol', { class: 'trace-list live-trace' });
  steps.forEach((step, i) => {
    const details = el('details', {},
      el('summary', {}, el('span', { class: 'step', text: `${i + 1}` }),
        el('span', { class: 'trace-copy' }, el('strong', { text: step.title }), el('span', { text: step.summary }))),
      el('div', { class: 'step-body' }, stepBody(step)));
    details.addEventListener('toggle', () => {
      if (details.open) list.querySelectorAll('details').forEach(other => { if (other !== details) other.open = false; });
    });
    list.append(el('li', {}, details));
  });
  return list;
}

const QUIET_TITLES = { G1: 'Bloom waits until you ask', G2: 'Food ideas are paused', G3: 'Quiet hours', G4: 'Enough for today', G7: 'Tucked away until tomorrow' };

export function initProactive({ getState, online }) {
  const box = document.getElementById('proactive-note');
  if (!box) return { refresh() {} };
  let lastKey = '';
  let pending = 0;

  function renderResponse(response) {
    const card = response.cards[0] || null;
    const result = card ? response.results.find(r => r.card?.id === card.id)
      : response.results.find(r => FOOD_TRIGGERS.includes(r.trigger_id) && r.outcome !== 'not_due')
        || response.results.find(r => r.trigger_id === 'weekly_food_ideas');
    const failed = result?.steps.find(s => s.name === 'gate')?.details.checkpoint.rules.find(r => !r.passed);
    const code = failed?.id.split('.')[0];
    const sources = card?.sources.map(s => el('li', {},
      el('a', { href: s.url, target: '_blank', rel: 'noreferrer', text: `${s.publisher} (${s.year}) ↗` }),
      ' ', el('q', { text: s.quote }))) || [];
    const fold = el('details', { class: 'fold proactive-why' },
      el('summary', {}, el('span', { text: card ? 'Why am I seeing this?' : 'Why is Bloom quiet?' }), el('span', { class: 'fold-mark', 'aria-hidden': 'true', text: '⌄' })),
      el('p', { class: 'proactive-why-copy', text: card ? card.why : (result?.summary || 'No trigger is due right now.') }),
      sources.length ? el('ul', { class: 'plain why-sources' }, sources) : null,
      stepList(result ? result.steps : []),
      el('p', { class: 'fine-print', text: `Rules only, no language model · ${response.local_label} · ${response.engine_version}` }),
    );
    if (card) {
      const later = el('button', { type: 'button', class: 'quiet-link proactive-action', text: 'Not today' });
      later.addEventListener('click', () => { rememberSnooze(card); lastKey = ''; refresh(); });
      box.replaceChildren(
        el('div', { class: 'proactive-head' },
          el('p', { class: 'eyebrow', text: card.context_line || 'A gentle note' }),
          later,
        ),
        el('p', { class: 'proactive-body', text: card.body }),
        fold,
      );
    } else {
      const snoozed = Boolean(readSnooze());
      const undo = snoozed ? el('button', { type: 'button', class: 'quiet-link proactive-action', text: 'Show again' }) : null;
      undo?.addEventListener('click', () => { forgetSnooze(); lastKey = ''; refresh(); });
      box.replaceChildren(
        el('div', { class: 'proactive-head' },
          el('p', { class: 'eyebrow', text: QUIET_TITLES[code] || 'Quiet for now' }),
          undo,
        ),
        el('p', { class: 'proactive-quiet', text: failed ? failed.detail : (result?.summary || 'Nothing is due right now.') }),
        fold,
      );
    }
    box.hidden = false;
  }

  async function refresh() {
    const state = getState();
    const key = `${state.region}:${state.season}:${state.time}:${readSnooze()?.occurrence || ''}`;
    if (key === lastKey && !box.hidden) return;
    if (!(await online())) { box.hidden = true; return; }
    const ticket = ++pending;
    try {
      const response = await fetchToday(state);
      if (ticket !== pending) return;
      lastKey = key;
      renderResponse(response);
    } catch {
      if (ticket === pending) box.hidden = true;
    }
  }

  return { refresh };
}
