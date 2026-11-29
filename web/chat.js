// Bloom chat: one thread where you ask questions or tell Bloom what you ate or did.
import { needsSignIn } from './api.js';
import { ask, el, replyMessage } from './coach.js';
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
const CARDS = {
  log_meal: { open: openMealCard, view: 'food', label: 'See today\u2019s meals' },
  log_sport: { open: openSportCard, view: 'log', label: 'See your log' },
  set_goal: { open: openGoalCard, view: 'log', label: 'See your goals' },
};

export function initChat({ online, onLogged }) {
  const thread = document.getElementById('chat-thread');
  const ideas = document.getElementById('chat-ideas');
  const form = document.getElementById('question-form');
  const input = document.getElementById('question');
  const send = form.querySelector('.send-button');
  let busy = false;

  function add(node) {
    thread.append(node);
    thread.scrollTo({ top: thread.scrollHeight, behavior: 'smooth' });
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
      thread.scrollTo({ top: thread.scrollHeight, behavior: 'smooth' });
    }
    show(FIRST);
    return { node, step: (name) => show(NEXT[name]) };
  }

  function fit() {
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, 120)}px`;
  }

  function trouble(error) {
    if (needsSignIn()) {
      return el('article', { class: 'msg msg-bloom' }, el('p', { text: SIGN_IN }),
        el('button', { type: 'button', class: 'primary msg-sign-in', 'data-sign-in': '', text: 'Sign in with Howest' }));
    }
    return el('p', { class: 'msg msg-bloom msg-error', text: error.status === 429 ? LIMITED : OFFLINE });
  }

  // A logging message gets Ada's confirm card inside Bloom's reply; nothing is saved until Save.
  async function logCard(reply, route, text) {
    const { open, view, label } = CARDS[route];
    const card = el('div', { class: 'meal-confirm meal-card chat-card' });
    reply.lastElementChild.before(card);
    await open({
      text,
      container: card,
      onSaved: () => {
        card.replaceWith(el('p', { class: 'msg-saved' }, 'Saved. ', el('a', { href: `#view=${view}`, 'data-route': view, text: label })));
        onLogged();
      },
    });
    reply.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  async function say(text) {
    if (busy || !text) return;
    busy = true;
    send.disabled = true;
    ideas.hidden = true;
    add(el('p', { class: 'msg msg-you', text }));
    input.value = '';
    fit();
    const wait = waiting();
    add(wait.node);
    try {
      if (!(await online())) throw new Error('offline');
      const trace = await ask(text, wait.step);
      const reply = replyMessage(trace);
      wait.node.replaceWith(reply);
      reply.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      if (CARDS[trace.route]) await logCard(reply, trace.route, text);
    } catch (error) {
      wait.node.replaceWith(trouble(error));
      input.value = text;
      fit();
    } finally {
      busy = false;
      send.disabled = false;
    }
  }

  form.addEventListener('submit', (event) => { event.preventDefault(); say(input.value.trim()); });
  input.addEventListener('input', fit);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); form.requestSubmit(); }
  });
  ideas.addEventListener('click', (event) => {
    const idea = event.target.closest('.ask-idea');
    if (idea) say(idea.textContent);
  });
  thread.addEventListener('click', (event) => {
    const link = event.target.closest('[data-route]');
    if (link) { event.preventDefault(); location.hash = `view=${link.dataset.route}`; }
  });
}
