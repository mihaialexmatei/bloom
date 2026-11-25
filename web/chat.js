// Bloom chat: one thread where you ask questions or tell Bloom what you ate or did.
import { ask, el, replyMessage } from './coach.js';

const WAITING = ['Checking it is safe to answer', 'Understanding what you need', 'Working on a reply'];
const OFFLINE = 'I can\u2019t reach Bloom right now. Try again in a moment.';

export function initChat({ online }) {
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
    const steps = WAITING.map((text) => el('li', { text }));
    const node = el('article', { class: 'msg msg-bloom msg-waiting' }, el('ol', { class: 'wait-steps' }, steps));
    steps[0].classList.add('on', 'now');
    let shown = 1;
    const timer = setInterval(() => {
      if (shown >= steps.length) return;
      steps[shown - 1].classList.remove('now');
      steps[shown].classList.add('on', 'now');
      shown += 1;
    }, 900);
    return { node, stop: () => clearInterval(timer) };
  }

  function fit() {
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, 120)}px`;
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
      const reply = replyMessage(await ask(text));
      wait.node.replaceWith(reply);
      reply.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    } catch {
      wait.node.replaceWith(el('p', { class: 'msg msg-bloom msg-error', text: OFFLINE }));
      input.value = text;
      fit();
    } finally {
      wait.stop();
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
