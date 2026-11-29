// Live answers from the Bloom API (POST /chat), with the full decision trace.
// When the API is not running, the Ask screen keeps its design-preview behaviour.
// Everything from the API is rendered as text, never as HTML.

import { postLines } from './api.js';
import { currentPhase } from './cycle.js';

const STEP_TITLES = { guard: 'Check safety', context: 'About you', plan: 'Understand', route: 'Route', search: 'Look up', select: 'Choose', answer: 'Answer', reply: 'Reply' };
const FACTS = { diet: 'Diet', goal: 'Goal', note: 'Note' };
const GOALS = { energy: 'more energy', eat_better: 'eat better', stronger: 'get stronger', event: 'train for an event' };
const CHECK_TITLES = { evidence: 'Check the evidence', quotes: 'Check the quotes' };
const DECISIONS = { use: 'Used', secondary: 'Background', reject: 'Set aside' };
const REASONS = {
  off_topic: 'off topic', wrong_population: 'written for another group', superseded: 'replaced by newer guidance',
  lower_tier_conflict: 'disagrees with a stronger source', unverified_user_source: 'a source you added, not reviewed',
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

// The API sends each step as it finishes (onStep gets its name), then the whole reply.
export async function ask(question, onStep) {
  const phase = currentPhase();
  let trace = null;
  let failed = null;
  await postLines('/chat/stream', phase ? { message: question, cycle_phase: phase } : { message: question }, (event) => {
    if (event.step) onStep(event.step.name);
    if (event.trace) trace = event.trace;
    if (event.error) failed = event;
  });
  if (trace) return trace;
  const error = new Error(failed?.error ?? 'The reply stopped early');
  error.status = failed?.status ?? 503;
  throw error;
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
    case 'context': {
      const facts = Object.entries(d.profile).map(([key, value]) => el('li', {}, el('strong', { text: FACTS[key] }), ` ${GOALS[value] || value}`));
      if (d.cycle_phase) facts.push(el('li', {}, el('strong', { text: 'Cycle' }), ` ${d.cycle_phase} phase`));
      return [el('p', { text: 'What the model was told about you. Your weight is never sent.' }),
        facts.length ? el('ul', { class: 'plain' }, facts) : null,
        d.history.length ? el('p', { class: 'list-title', text: 'Earlier questions, as Bloom understood them' }) : null,
        d.history.length ? el('ol', { class: 'plain' }, d.history.map(h => el('li', { text: h.question }))) : null];
    }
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

function sourceList(claims) {
  return el('ol', { class: 'source-list' }, claims.map((c, i) => el('li', {},
    el('span', { class: 'source-number', text: `${i + 1}` }),
    el('div', {},
      el('a', { href: c.url, target: '_blank', rel: 'noreferrer', text: `${c.publisher} ↗` }),
      el('span', { class: `tier tier-${c.tier}`, text: `Tier ${c.tier}` }),
      el('q', { text: c.quote }),
      el('small', { text: `${c.title} · ${c.locator}` })))));
}

function stepList(trace) {
  const used = trace.steps.filter(step => step.usage);
  const models = [...new Set(used.map(step => step.usage.model))];
  const cost = used.reduce((sum, step) => sum + step.usage.cost_eur, 0);
  const seconds = trace.steps.reduce((sum, step) => sum + step.duration_ms, 0) / 1000;
  const note = `${models.length ? models.join(', ') : 'no model call'} · €${cost.toFixed(4)} · ${seconds.toFixed(1)} s`;
  const list = el('ol', { class: 'trace-list live-trace' }, trace.steps.filter(step => step.name !== 'reply').map((step, i) => {
    const title = step.name === 'check' ? CHECK_TITLES[step.detail.checkpoint] : STEP_TITLES[step.name];
    return el('li', {}, el('details', {},
      el('summary', {}, el('span', { class: 'step', text: `${i + 1}` }),
        el('span', { class: 'trace-copy' }, el('strong', { text: title }), el('span', { text: step.summary }))),
      el('div', { class: 'step-body' }, stepBody(step))));
  }));
  return [el('p', { class: 'trace-note', text: note }), list];
}

function fold(label, content) {
  return el('details', { class: 'fold' }, el('summary', {}, el('span', { text: label }), el('span', { class: 'fold-mark', 'aria-hidden': 'true', text: '⌄' })), content);
}

// One reply from Bloom as a chat message: the answer, then its sources and its reasoning,
// folded away until asked for.
export function replyMessage(trace) {
  const message = el('article', { class: `msg msg-bloom outcome-${trace.outcome}` });
  const [first, ...rest] = trace.answer.split('\n\n');
  const sources = trace.claims.length ? fold(`Sources · ${trace.claims.length}`, sourceList(trace.claims)) : null;
  if (trace.outcome === 'answered') {
    const list = trace.layout === 'list';
    const body = message.appendChild(el(list ? 'ul' : 'p', { class: list ? 'msg-list' : '' }));
    trace.claims.forEach((claim, i) => {
      const chip = el('button', { type: 'button', class: 'cite', 'aria-label': `Source ${i + 1}`, text: `${i + 1}` });
      chip.addEventListener('click', () => { sources.open = true; sources.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); });
      if (list) body.append(el('li', {}, claim.text, ' ', chip));
      else body.append(claim.text, ' ', chip, ' ');
    });
    rest.forEach(text => message.append(el('p', { class: 'msg-note', text })));
  } else {
    [first, ...rest].forEach(text => message.append(el('p', { text })));
  }
  if (sources) message.append(sources);
  message.append(fold('How Bloom decided', stepList(trace)));
  return message;
}
