// Live answers from the Bloom API (POST /coach/ask), with the full decision trace.
// When the API is not running, the Ask screen keeps its design-preview behaviour.
// Everything from the API is rendered as text, never as HTML.

const params = new URLSearchParams(location.search);
export const API = (params.get('api') || 'http://127.0.0.1:8000').replace(/\/$/, '');

// The sample profile this preview answers for. A signed-in profile replaces it later.
export const SAMPLE_PROFILE = { sex: 'female', age: 21, weight_kg: 62, trains: true };

const STEP_LABELS = {
  OFF_TOPIC: 'Off topic', SUPERSEDED: 'Replaced', WRONG_POPULATION: 'Not for you',
  OTHER_QUESTION: 'Other question', OVER_BUDGET: 'Kept short', BEST_FIT: 'Best fit',
  ADDS_CONTEXT: 'Adds context', EXPLAINS_CONFLICT: 'Explains the difference',
};
const FACETS = {
  amount: 'how much', foods: 'which foods', context: 'who needs more', definition: 'definitions',
  duration: 'whether short bouts count', timing: 'spreading over meals', limit: 'how much is too much',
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

async function withTimeout(promise, ms, controller) {
  const timer = setTimeout(() => controller.abort(), ms);
  try { return await promise; } finally { clearTimeout(timer); }
}

export async function probe() {
  const controller = new AbortController();
  try {
    const response = await withTimeout(fetch(`${API}/health`, { signal: controller.signal }), 1500, controller);
    return response.ok;
  } catch { return false; }
}

export async function ask(question, profile = SAMPLE_PROFILE) {
  const controller = new AbortController();
  const response = await withTimeout(fetch(`${API}/coach/ask`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ question, profile }),
    signal: controller.signal,
  }), 10000, controller);
  if (!response.ok) throw new Error(`The coach answered ${response.status}`);
  return response.json();
}

function sourcesOf(trace) {
  const list = [];
  const index = new Map();
  for (const claim of trace.answer?.claims || []) {
    for (const citation of claim.citations) {
      const key = `${citation.chunk_id}|${citation.quote}`;
      if (!index.has(key)) { index.set(key, list.length + 1); list.push(citation); }
    }
  }
  return { list, index };
}

function renderAnswer(trace, body, sources) {
  if (!trace.answer) {
    body.append(el('p', { class: `coach-reply coach-${trace.kind}`, text: trace.reply }));
    return;
  }
  for (const claim of trace.answer.claims) {
    const p = el('p', { class: `claim claim-${claim.kind}` }, claim.text);
    const refs = [...new Set(claim.citations.map(c => sources.index.get(`${c.chunk_id}|${c.quote}`)))];
    for (const n of refs) {
      p.append(' ', el('a', { class: 'source-link', href: `#source-${n}`, 'aria-label': `Source ${n}`, text: `[${n}]` }));
    }
    if (claim.calculation) p.append(el('span', { class: 'calc', text: ` (${claim.calculation.expression})` }));
    body.append(p);
  }
}

function renderSources(sources, container) {
  container.replaceChildren();
  if (!sources.list.length) return;
  container.append(el('h3', { class: 'eyebrow', text: 'Sources, quoted word for word' }));
  const ol = el('ol', { class: 'source-list' });
  sources.list.forEach((c, i) => {
    ol.append(el('li', { id: `source-${i + 1}` },
      el('span', { class: 'source-number', text: `${i + 1}` }),
      el('div', {},
        el('a', { href: c.url, target: '_blank', rel: 'noreferrer', text: `${c.publisher} (${c.year}) ↗` }),
        el('span', { class: `tier tier-${c.tier}`, text: `Tier ${c.tier}` }),
        el('q', { text: c.quote }),
        el('small', { text: `${c.title} · ${c.locator}` }))));
  });
  container.append(ol);
}

export function checkpointList(checkpoint) {
  return el('div', { class: 'checkpoint' },
    el('p', { class: 'checkpoint-title', text: `Checkpoint ${checkpoint.name} · ${checkpoint.passed ? 'passed' : 'failed'}` }),
    el('ul', {}, checkpoint.rules.map(rule => el('li', { class: rule.passed ? 'ok' : 'fail' },
      el('span', { class: 'mark', 'aria-label': rule.passed ? 'passed' : 'failed', text: rule.passed ? '✓' : '✗' }),
      el('span', {}, el('strong', { text: rule.id }), ` ${rule.detail}`)))));
}

function decisionItem(d) {
  return el('li', { class: `decision decision-${d.verdict}` },
    el('span', { class: 'reason-code', text: STEP_LABELS[d.reason_code] || d.reason_code }),
    el('span', {}, el('strong', { text: `${d.publisher} ${d.year}` }), ` · tier ${d.tier} · `, el('code', { text: d.chunk_id })),
    el('span', { class: 'reason', text: d.reason }));
}

function stepBody(step) {
  const d = step.details;
  switch (step.name) {
    case 'safety':
      return [el('p', { text: `Checked ${d.rules_checked} rules (${d.rules_version}) before anything else. Rules only, no model.` }),
        d.matched.length ? el('ul', { class: 'plain' }, d.matched.map(m => el('li', {}, el('code', { text: m.rule_id }), ` → ${m.category.replace('_', ' ')}`))) : null];
    case 'understand':
      return [
        d.topics.length ? el('p', { text: `Topic: ${d.topics.join(', ')}. Asked: ${d.facets.map(f => FACETS[f] || f).join(', ')}.` })
          : el('p', { text: d.unsupported.length ? `Asks about ${d.unsupported.join(', ')}, which isn't in the reviewed library yet.` : 'No topic from the reviewed library was found.' }),
        el('p', { class: 'chips' }, 'For: ', d.tags.map(t => el('span', { class: 'chip', text: t }))),
        d.context_words.length ? el('p', { text: `Read as context, not topic: “${d.context_words.join('”, “')}”.` }) : null,
        d.tag_notes.length ? el('ul', { class: 'plain' }, d.tag_notes.map(n => el('li', { text: n }))) : null,
        el('p', { class: 'fine', text: `Search terms: ${d.search_terms.join(', ')}` })];
    case 'search':
      return [el('p', { text: `${d.method}. ${d.note}` }),
        el('ol', { class: 'plain candidates' }, d.candidates.slice(0, 8).map(c => el('li', {}, el('code', { text: c.chunk_id }), ` · ${c.publisher} · score ${c.score}`)))];
    case 'choose':
      return [
        el('p', { class: 'fine', text: `Policy ${d.policy_version}: question context first, then tier (1 EU/BE official → 4 user-added), then the narrowest population, then score.` }),
        el('p', { class: 'list-title', text: 'Used' }), el('ul', { class: 'decisions' }, d.used.map(decisionItem)),
        d.conflicts.map(c => el('div', { class: 'conflict' },
          el('p', { class: 'list-title', text: c.kind === 'method' ? 'Sources disagree' : 'Different groups' }),
          el('p', { text: c.values.map(v => `${v.publisher}: ${v.low === v.high ? v.low : `${v.low}–${v.high}`} ${v.unit}`).join(' · ') }),
          el('p', { class: 'fine', text: c.resolution }))),
        d.rejected.length ? [el('p', { class: 'list-title', text: `Set aside (${d.rejected.length})` }), el('ul', { class: 'decisions' }, d.rejected.map(decisionItem))] : null,
        checkpointList(d.checkpoint)];
    case 'answer':
      return [el('p', { text: d.note })];
    case 'check':
      return [checkpointList(d.checkpoint)];
    default:
      return [];
  }
}

function renderTrace(trace, list, note) {
  note.textContent = `Live from Bloom's API · ${trace.model ? `model ${trace.model}` : 'no language model'} · €${trace.cost_eur.toFixed(2)} · ${trace.kb_version}`;
  list.replaceChildren();
  trace.steps.forEach((step, i) => {
    const details = el('details', {},
      el('summary', {}, el('span', { class: 'step', text: `${i + 1}` }),
        el('span', { class: 'trace-copy' }, el('strong', { text: step.title }), el('span', { text: step.summary }))),
      el('div', { class: 'step-body' }, stepBody(step)));
    details.addEventListener('toggle', () => {
      if (details.open) list.querySelectorAll('details').forEach(other => { if (other !== details) other.open = false; });
    });
    list.append(el('li', {}, details));
  });
}

const TITLES = {
  answer: 'Here’s what the sources say.',
  safety: 'Let’s pause here.',
  abstain: 'I’d rather not guess.',
  withheld: 'I couldn’t check this one.',
};

export function showTrace(trace) {
  const sources = sourcesOf(trace);
  document.getElementById('live-question').textContent = trace.question;
  document.getElementById('live-title').textContent = TITLES[trace.kind];
  const body = document.getElementById('live-body');
  body.replaceChildren();
  renderAnswer(trace, body, sources);
  renderSources(sources, document.getElementById('live-sources'));
  renderTrace(trace, document.getElementById('live-trace'), document.getElementById('live-trace-note'));
  document.getElementById('live-trace-panel').hidden = false;
  document.getElementById('live-trace-toggle').setAttribute('aria-expanded', 'true');
}
