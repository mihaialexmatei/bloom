// Today's card from Bloom's proactive engine (POST /proactive/today), with its full reasoning.
// The preview picks "now" from its own controls: a Sunday in the chosen season, at the chosen
// light. ?now=2026-12-06T12:00 overrides it, so any day can be demonstrated.

import { API, el, checkpointList } from './coach.js';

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
    settings: { pace: state.pace, muted: state.idea === 'pause' ? FOOD_TRIGGERS : [] },
    history: state.idea === 'later' && snooze ? [{ ...snooze, created_at: now, status: 'later' }] : [],
    vegetarian: true,
  };
}

export async function fetchToday(state) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(`${API}/proactive/today`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(todayRequest(state)),
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`The engine answered ${response.status}`);
    return response.json();
  } finally { clearTimeout(timer); }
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

const QUIET_TITLES = { G1: 'Bloom waits until you ask.', G2: 'Food ideas are paused.', G3: 'Quiet hours.', G4: 'Enough for today.', G7: 'Tucked away until tomorrow.' };

// Fills the Today card and the Why sheet from the engine's response. Returns the card shown.
export function applyToday(response, state) {
  const card = response.cards[0] || null;
  const result = card ? response.results.find(r => r.card?.id === card.id)
    : response.results.find(r => FOOD_TRIGGERS.includes(r.trigger_id) && r.outcome !== 'not_due')
      || response.results.find(r => r.trigger_id === 'weekly_food_ideas');
  const idea = document.getElementById('daily-idea');
  const rest = document.getElementById('idea-rest');
  idea.hidden = !card;
  rest.hidden = Boolean(card);
  if (card) {
    const title = idea.querySelector('[data-copy="idea-title"]');
    title.textContent = card.title;
    idea.querySelector('[data-copy="idea-body"]').textContent = card.body;
    idea.querySelector('[data-copy="idea-context"]').textContent = card.context_line;
    const action = idea.querySelector('.primary');
    action.href = `#view=${card.action.route}`;
    action.dataset.route = card.action.route;
    action.firstChild.textContent = `${card.action.label} `;
  } else {
    const failed = result?.steps.find(s => s.name === 'gate')?.details.checkpoint.rules.find(r => !r.passed);
    const code = failed?.id.split('.')[0];
    rest.querySelector('h2').textContent = QUIET_TITLES[code] || 'Room to just be.';
    document.getElementById('idea-rest-message').textContent = failed ? failed.detail : `${result?.summary || 'Nothing is due today.'}`;
    const undo = document.getElementById('undo-idea');
    undo.hidden = !(state.idea || state.pace === 'quiet');
  }
  document.getElementById('why-quiet').hidden = Boolean(card);

  document.getElementById('why-title').textContent = card ? 'Picked with you in mind.' : 'Why Bloom is quiet.';
  document.getElementById('why-copy').textContent = card ? card.why : (result?.summary || 'No trigger is due right now.');
  document.querySelector('#why-dialog .sheet-actions').hidden = !card || card.kind !== 'food_ideas';
  const sources = card?.sources.map(s => el('li', {}, el('a', { href: s.url, target: '_blank', rel: 'noreferrer', text: `${s.publisher} (${s.year}) ↗` }), ' ', el('q', { text: s.quote }))) || [];
  const trace = document.getElementById('why-trace');
  trace.replaceChildren(...[
    sources.length ? el('ul', { class: 'plain why-sources' }, sources) : null,
    el('p', { class: 'list-title', text: 'How Bloom decided' }),
    stepList(result ? result.steps : []),
    card ? null : el('ul', { class: 'plain fine' }, response.results.filter(r => r !== result).map(r => el('li', {}, el('code', { text: r.trigger_id }), `: ${r.summary}`))),
  ].filter(Boolean));
  document.getElementById('why-note').textContent = `Live from Bloom's engine · rules only, no language model · ${response.local_label} · ${response.engine_version}`;
  return card;
}
