// Live answers from the Bloom API (POST /chat), with the full decision trace.
// When the API is not running, the Ask screen keeps its design-preview behaviour.
// Everything from the API is rendered as text, never as HTML.

import { post } from './api.js';

const STEP_TITLES = { guard: 'Check safety', plan: 'Understand', route: 'Route', search: 'Look up', select: 'Choose', answer: 'Answer', reply: 'Reply' };
const CHECK_TITLES = { evidence: 'Check the evidence', quotes: 'Check the quotes' };
const DECISIONS = { use: 'Used', secondary: 'Background', reject: 'Set aside' };
const REASONS = {
  off_topic: 'off topic', wrong_population: 'written for another group', superseded: 'replaced by newer guidance',
  lower_tier_conflict: 'disagrees with a stronger source', unverified_user_source: 'a source you added, not reviewed',
};
const TITLES = {
  answered: 'Here’s what the sources say.',
  guarded: 'Let’s pause here.',
  not_enough_evidence: 'I’d rather not guess.',
  declined: 'That’s not my field.',
  handoff: 'Let’s log that.',
};

const LOG_TABS = {
  log_meal: { view: 'food', label: 'Open Food' },
  log_sport: { view: 'log', label: 'Open Activity' },
};

export function el(tag, options = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(options)) {
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else node.setAttribute(key, value);
  }
  for (const child of children.flat(Infinity)) if (child != null && child !== false) node.append(child);
  return node;
}

// A model answer takes a few seconds per step, so this waits longer than the other calls.
export function ask(question) {
  return post('/chat', { message: question }, 90000);
}

function renderAnswer(trace, body) {
  const [, ...notes] = trace.answer.split('\n\n');
  if (trace.outcome !== 'answered') {
    body.append(el('div', { class: `coach-reply coach-${trace.outcome}` }, trace.answer.split('\n\n').map(text => el('p', { text }))));
    const tab = LOG_TABS[trace.route];
    if (tab) body.append(el('a', { class: 'primary', href: `#view=${tab.view}`, text: tab.label }));
    return;
  }
  trace.claims.forEach((claim, i) => {
    body.append(el('p', { class: 'claim' }, claim.text, ' ',
      el('a', { class: 'source-link', href: `#source-${i + 1}`, 'aria-label': `Source ${i + 1}`, text: `[${i + 1}]` })));
  });
  for (const text of notes) body.append(el('p', { class: 'claim claim-caveat', text }));
}

function renderSources(claims, container) {
  container.replaceChildren();
  if (!claims.length) return;
  container.append(el('h3', { class: 'eyebrow', text: 'Sources, quoted word for word' }));
  container.append(el('ol', { class: 'source-list' }, claims.map((c, i) => el('li', { id: `source-${i + 1}` },
    el('span', { class: 'source-number', text: `${i + 1}` }),
    el('div', {},
      el('a', { href: c.url, target: '_blank', rel: 'noreferrer', text: `${c.publisher} ↗` }),
      el('span', { class: `tier tier-${c.tier}`, text: `Tier ${c.tier}` }),
      el('q', { text: c.quote }),
      el('small', { text: `${c.title} · ${c.locator}` }))))));
}

export function checkpointList(checkpoint) {
  return el('div', { class: 'checkpoint' },
    el('p', { class: 'checkpoint-title', text: `Checkpoint ${checkpoint.name} · ${checkpoint.passed ? 'passed' : 'failed'}` }),
    el('ul', {}, checkpoint.rules.map(rule => el('li', { class: rule.passed ? 'ok' : 'fail' },
      el('span', { class: 'mark', 'aria-label': rule.passed ? 'passed' : 'failed', text: rule.passed ? '✓' : '✗' }),
      el('span', {}, el('strong', { text: rule.id }), ` ${rule.detail}`)))));
}

const GUARDS = {
  red_flag_model: 'Second check: the plan step read the whole question and saw a symptom that needs a doctor.',
  model_content_filter: "Second check: the model provider's own content filter refused the question.",
};

function stepBody(step) {
  const d = step.detail;
  switch (step.name) {
    case 'guard':
      return [el('p', { text: GUARDS[d.rule] || 'Rules only, checked before anything else. No model is asked.' }),
        d.rule ? el('p', {}, 'Matched ', el('code', { text: d.rule })) : null];
    case 'plan':
      return [el('p', { class: 'list-title', text: 'Searched for' }),
        el('ul', { class: 'plain' }, d.sub_questions.map(text => el('li', { text }))),
        d.concern && d.concern !== 'none' ? el('p', {}, 'Health concern: ', el('code', { text: d.concern })) : null];
    case 'route':
      return [el('p', {}, 'The plan step named the route ', el('code', { text: d.route }), '.')];
    case 'search':
      return [el('p', { text: 'Meaning search and word search over the knowledge base, merged into one ranking.' }),
        el('ol', { class: 'plain candidates' }, d.candidates.map(c => el('li', {},
          el('strong', { text: c.publisher }), ` · ${c.title} · tier ${c.tier} · found by ${[].concat(c.found_by).join(' + ')}`)))];
    case 'select':
      return [el('ul', { class: 'decisions' }, d.verdicts.map(v => el('li', { class: `decision decision-${v.decision === 'reject' ? 'reject' : 'use'}` },
        el('span', { class: 'reason-code', text: DECISIONS[v.decision] + (v.reason ? `: ${REASONS[v.reason] || v.reason}` : '') }),
        el('span', {}, el('strong', { text: v.title }), ` · tier ${v.tier}`),
        el('span', { class: 'reason', text: v.note }))))];
    case 'check':
      return d.checkpoint === 'evidence'
        ? [checkpointList({ name: 'A · evidence', passed: d.passed, rules: [{ id: 'built-in source', passed: d.passed, detail: d.passed ? `${d.support.length} passage(s) from built-in sources support the answer.` : 'No built-in source answers the question.' }] })]
        : [checkpointList({ name: `B · quotes (attempt ${d.attempt})`, passed: d.passed, rules: d.failures.length
          ? d.failures.map(detail => ({ id: 'quote', passed: false, detail }))
          : [{ id: 'quotes', passed: true, detail: 'Every quote is in its source word for word, and every number is in its quote.' }] })];
    case 'answer':
      return [el('ul', { class: 'plain' }, d.claims.map(c => el('li', {}, c.text, ' ', el('q', { text: c.quote }))))];
    default:
      return [];
  }
}

function renderTrace(trace, list, note) {
  const used = trace.steps.filter(step => step.usage);
  const models = [...new Set(used.map(step => step.usage.model))];
  const cost = used.reduce((sum, step) => sum + step.usage.cost_eur, 0);
  const seconds = trace.steps.reduce((sum, step) => sum + step.duration_ms, 0) / 1000;
  note.textContent = `Live from Bloom's API · ${models.length ? models.join(', ') : 'no model call'} · €${cost.toFixed(4)} · ${seconds.toFixed(1)} s`;
  list.replaceChildren();
  trace.steps.filter(step => step.name !== 'reply').forEach((step, i) => {
    const title = step.name === 'check' ? CHECK_TITLES[step.detail.checkpoint] : STEP_TITLES[step.name];
    const details = el('details', {},
      el('summary', {}, el('span', { class: 'step', text: `${i + 1}` }),
        el('span', { class: 'trace-copy' }, el('strong', { text: title }), el('span', { text: step.summary }))),
      el('div', { class: 'step-body' }, stepBody(step)));
    details.addEventListener('toggle', () => {
      if (details.open) list.querySelectorAll('details').forEach(other => { if (other !== details) other.open = false; });
    });
    list.append(el('li', {}, details));
  });
}

export function showTrace(trace, question) {
  document.getElementById('live-question').textContent = question;
  document.getElementById('live-title').textContent = TITLES[trace.outcome];
  const body = document.getElementById('live-body');
  body.replaceChildren();
  renderAnswer(trace, body);
  renderSources(trace.claims, document.getElementById('live-sources'));
  renderTrace(trace, document.getElementById('live-trace'), document.getElementById('live-trace-note'));
  document.getElementById('live-trace-panel').hidden = false;
  document.getElementById('live-trace-toggle').setAttribute('aria-expanded', 'true');
}
