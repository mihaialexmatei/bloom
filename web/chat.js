// Bloom chat: one thread where you ask questions or tell Bloom what you ate or did.
import { needsSignIn } from './api.js';
import { ask, el, replyMessage, reveal, scrollMotion } from './coach.js';
import { openMealCard } from './meal-card.js';
import { openSportCard } from './sport-card.js';
import { openGoalCard } from './goals.js';

const FIRST = 'Checking it is safe to answer';
// What Bloom starts on once the named step has finished.
const NEXT = {
  guard: 'Understanding what you need', context: 'Understanding what you need',
  plan: 'Looking through the sources', route: 'Looking through the sources',
  search: 'Choosing what fits you', select: 'Writing a reply', answer: 'Checking every quote',
};
const OFFLINE = 'I can\u2019t reach Bloom right now. Try again in a moment.';
const LIMITED = 'Bloom has answered a lot today. Try again tomorrow.';
const SIGN_IN = 'Sign in to chat with Bloom.';
const NOT_SAVED = 'Not saved. Send it again to log it.';
const STORE_KEY = 'bloom-chat';
const SINCE_KEY = 'bloom-chat-since';
const KEEP_TURNS = 10;
const INPUT_MAX = 138;
const CARDS = {
  log_meal: { open: openMealCard, view: 'food', label: 'See today\u2019s meals' },
  log_sport: { open: openSportCard, view: 'log', label: 'See your log' },
  set_goal: { open: openGoalCard, view: 'log', label: 'See your goals' },
};

function loadTurns() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORE_KEY));
    return Array.isArray(saved) ? saved : [];
  } catch { return []; }
}

function loadSince() {
  try { return sessionStorage.getItem(SINCE_KEY) || null; } catch { return null; }
}

export function forgetChat() {
  try {
    sessionStorage.removeItem(STORE_KEY);
    sessionStorage.setItem(SINCE_KEY, new Date().toISOString());
  } catch {}
}

function isCard(route) {
  return Object.hasOwn(CARDS, route);
}

function savedLine(route) {
  const { view, label } = CARDS[route];
  return el('p', { class: 'msg-saved' }, 'Saved. ', el('a', { href: `#view=${view}`, 'data-route': view, text: label }));
}

export function initChat({ online, onLogged }) {
  const thread = document.getElementById('chat-thread');
  const welcome = document.getElementById('chat-welcome');
  const clear = document.getElementById('chat-clear');
  const ideas = document.getElementById('chat-ideas');
  const form = document.getElementById('question-form');
  const input = document.getElementById('question');
  const send = form.querySelector('.send-button');
  let busy = false;
  const turns = loadTurns();

  function keepTurns() {
    turns.splice(0, Math.max(0, turns.length - KEEP_TURNS));
    try { sessionStorage.setItem(STORE_KEY, JSON.stringify(turns)); } catch {}
  }

  function fresh(node) {
    node.classList.add('is-new');
    node.addEventListener('animationend', (event) => { if (event.target === node) node.classList.remove('is-new'); });
    return node;
  }

  function add(node) {
    thread.append(fresh(node));
    thread.scrollTo({ top: thread.scrollHeight, behavior: scrollMotion() });
    return node;
  }

  function waiting() {
    const list = el('ol', { class: 'wait-steps' });
    const node = el('article', { class: 'msg msg-bloom msg-waiting' }, list);
    let now = null;
    function show(text) {
      if (!text || text === now?.textContent) return;
      now?.classList.remove('now');
      now = list.appendChild(el('li', { class: 'on now', text }));
      thread.scrollTo({ top: thread.scrollHeight, behavior: scrollMotion() });
    }
    show(FIRST);
    return { node, step: (name) => show(NEXT[name]) };
  }

  function fit() {
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, INPUT_MAX)}px`;
  }

  function trouble(error) {
    if (needsSignIn()) {
      return el('article', { class: 'msg msg-bloom' }, el('p', { text: SIGN_IN }),
        el('button', { type: 'button', class: 'primary msg-sign-in', 'data-sign-in': '', text: 'Sign in with Howest' }));
    }
    return el('p', { class: 'msg msg-bloom msg-error', text: error.status === 429 ? LIMITED : OFFLINE });
  }

  async function logCard(reply, turn) {
    const card = el('div', { class: 'meal-confirm meal-card chat-card' });
    reply.lastElementChild.before(card);
    await CARDS[turn.trace.route].open({
      text: turn.question,
      container: card,
      onSaved: () => {
        card.replaceWith(savedLine(turn.trace.route));
        turn.saved = true;
        keepTurns();
        onLogged();
      },
    });
    reveal(reply);
  }

  function restore() {
    for (const turn of turns) {
      try {
        const reply = replyMessage(turn.trace);
        if (isCard(turn.trace.route)) reply.lastElementChild.before(turn.saved ? savedLine(turn.trace.route) : el('p', { class: 'msg-note', text: NOT_SAVED }));
        thread.append(el('p', { class: 'msg msg-you', text: turn.question }), reply);
      } catch {
        thread.replaceChildren();
        turns.length = 0;
        forgetChat();
        break;
      }
    }
    ideas.hidden = turns.length > 0;
    if (welcome) welcome.hidden = turns.length > 0;
    if (clear) clear.hidden = turns.length === 0;
  }

  function stickToEnd() {
    let shown = false;
    new ResizeObserver(() => {
      const visible = thread.clientHeight > 0;
      if (visible && !shown) thread.scrollTop = thread.scrollHeight;
      shown = visible;
    }).observe(thread);
  }

  async function say(text) {
    if (busy || !text) return;
    busy = true;
    send.disabled = true;
    ideas.hidden = true;
    if (welcome) welcome.hidden = true;
    if (clear) clear.hidden = false;
    add(el('p', { class: 'msg msg-you', text }));
    input.value = '';
    fit();
    const wait = waiting();
    add(wait.node);
    try {
      if (!(await online())) throw new Error('offline');
      const trace = await ask(text, wait.step, loadSince());
      const reply = replyMessage(trace);
      const turn = { question: text, trace };
      turns.push(turn);
      keepTurns();
      wait.node.replaceWith(fresh(reply));
      reveal(reply);
      if (isCard(trace.route)) await logCard(reply, turn);
    } catch (error) {
      wait.node.replaceWith(fresh(trouble(error)));
      input.value = text;
      fit();
    } finally {
      busy = false;
      send.disabled = false;
    }
  }

  restore();
  stickToEnd();
  form.addEventListener('submit', (event) => { event.preventDefault(); say(input.value.trim()); });
  input.addEventListener('input', fit);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); form.requestSubmit(); }
  });
  ideas.addEventListener('click', (event) => {
    const idea = event.target.closest('.ask-idea');
    if (idea) say(idea.textContent);
  });
  clear?.addEventListener('click', () => {
    if (busy) return;
    turns.length = 0;
    forgetChat();
    thread.replaceChildren();
    ideas.hidden = false;
    if (welcome) welcome.hidden = false;
    clear.hidden = true;
    input.focus();
  });
  thread.addEventListener('click', (event) => {
    const link = event.target.closest('[data-route]');
    if (link) { event.preventDefault(); location.hash = `view=${link.dataset.route}`; }
  });
}
