// A quick guided tour of the room: a soft spotlight on one part of the screen and a small card
// that explains it. Starts by itself on a first visit; the ? button replays it; ?tour forces it.
const seenKey = 'bloom-room-tour-v1';
const exampleQuestion = 'How much iron do I need?';

const STEPS = [
  { view: 'today', target: ['.navigation'], title: 'Welcome to Bloom',
    body: 'A quick look around your little room. There are four places: Today, Ask, Food and Log.' },
  { view: 'today', target: ['#daily-idea', '#idea-rest'], title: 'One gentle idea',
    body: 'Today shows one calm idea, only when it fits your day. “Why this idea?” shows exactly why it appeared.' },
  { view: 'today', target: ['.room-art'], title: 'Your room',
    body: 'The window follows the time and the season. Tap the mug to ask Bloom, or the diary to keep a note.' },
  { view: 'ask', target: ['#question-form'], title: 'Ask Bloom',
    body: 'Ask about food, movement or finding your pace. Answers come only from reviewed sources.',
    action: { label: 'Fill in an example', run: fillExample } },
  { view: 'ask', target: ['#live-trace-toggle', '#trace-toggle', '#example-button'], title: 'How Bloom decided',
    body: 'Every answer shows its steps: what Bloom understood, which sources it used or set aside, and the checks it passed.' },
  { view: 'food', target: ['#meal-list'], title: 'Food ideas',
    body: 'Seasonal meals for where you live. Open one for ingredients and steps, or add it to your shopping list.' },
  { view: 'log', target: ['#activity-types'], title: 'Your log',
    body: 'Keep a note of a walk, a workout or anything else, at your own pace.' },
  { view: 'today', target: ['#preferences-button'], title: 'Make it yours',
    body: 'Choose how often Bloom may reach out, and the light and season. Replay this tour any time with the ? button.' },
];

let dialog, spot, card, index = 0, target = null, navigate = () => {};
const $ = id => document.getElementById(id);

export function initTour(options) {
  navigate = options.navigate;
  build();
  $('tour-button').addEventListener('click', () => start());
  addEventListener('resize', place);
  addEventListener('scroll', place, { passive: true });
  new ResizeObserver(place).observe(document.body);
  if (new URLSearchParams(location.search).has('tour') || !seen()) setTimeout(start, 700);
}

function seen() {
  try { return localStorage.getItem(seenKey) === 'yes'; } catch { return true; /* Without storage, don't insist. */ }
}
function markSeen() {
  try { localStorage.setItem(seenKey, 'yes'); } catch { /* Optional storage. */ }
}
function fillExample() {
  const input = $('question');
  input.value = exampleQuestion;
  input.dispatchEvent(new Event('input'));
}

function build() {
  dialog = document.createElement('dialog');
  dialog.className = 'tour';
  dialog.setAttribute('aria-labelledby', 'tour-title');
  dialog.setAttribute('aria-describedby', 'tour-body');
  dialog.innerHTML = `
    <div class="tour-spot" aria-hidden="true"></div>
    <section class="tour-card">
      <p class="eyebrow" id="tour-count"></p>
      <h2 id="tour-title"></h2>
      <p id="tour-body"></p>
      <button type="button" class="secondary tour-action" id="tour-action" hidden></button>
      <div class="tour-dots" aria-hidden="true"></div>
      <div class="tour-actions">
        <button type="button" class="quiet-link" id="tour-skip">Skip the tour</button>
        <span><button type="button" class="secondary" id="tour-back">Back</button>
        <button type="button" class="primary" id="tour-next">Next</button></span>
      </div>
    </section>`;
  document.body.append(dialog);
  spot = dialog.querySelector('.tour-spot');
  card = dialog.querySelector('.tour-card');
  dialog.querySelector('.tour-dots').append(...STEPS.map(() => document.createElement('span')));
  $('tour-next').addEventListener('click', () => (index < STEPS.length - 1 ? show(index + 1) : dialog.close()));
  $('tour-back').addEventListener('click', () => index > 0 && show(index - 1));
  $('tour-skip').addEventListener('click', () => dialog.close());
  $('tour-action').addEventListener('click', () => { STEPS[index].action?.run(); $('tour-next').focus(); });
  // Arrow keys step through, which also works with a presenter's clicker.
  dialog.addEventListener('keydown', event => {
    if (event.key === 'ArrowRight') { event.preventDefault(); $('tour-next').click(); }
    if (event.key === 'ArrowLeft') { event.preventDefault(); $('tour-back').click(); }
  });
  dialog.addEventListener('close', () => { markSeen(); $('tour-button').focus({ preventScroll: true }); });
}

function start() {
  if (dialog.open || document.querySelector('dialog[open]')) return;
  dialog.showModal();
  show(0);
}

function show(i) {
  index = i;
  const step = STEPS[i];
  navigate(step.view);
  target = step.target.map(selector => document.querySelector(selector)).find(node => node?.checkVisibility()) || null;
  target?.scrollIntoView({ block: 'center', behavior: 'instant' });
  $('tour-count').textContent = `Quick tour · ${i + 1} of ${STEPS.length}`;
  $('tour-title').textContent = step.title;
  $('tour-body').textContent = step.body;
  $('tour-action').hidden = !step.action;
  if (step.action) $('tour-action').textContent = step.action.label;
  $('tour-back').disabled = i === 0;
  $('tour-next').textContent = i === STEPS.length - 1 ? 'Done' : 'Next';
  dialog.querySelectorAll('.tour-dots span').forEach((dot, k) => dot.classList.toggle('on', k === i));
  place();
  $('tour-next').focus({ preventScroll: true });
}

// Puts the spotlight around the target and the card beside it, inside the screen.
function place() {
  if (!dialog?.open) return;
  const pad = 8, gap = 14, edge = 16;
  const box = target?.getBoundingClientRect();
  spot.classList.toggle('tour-spot-none', !box);
  if (box) Object.assign(spot.style, { top: `${box.top - pad}px`, left: `${box.left - pad}px`, width: `${box.width + pad * 2}px`, height: `${box.height + pad * 2}px` });
  const size = card.getBoundingClientRect();
  let top = (innerHeight - size.height) / 2, left = (innerWidth - size.width) / 2;
  if (box) {
    // Below the target, else above it, else beside it, else at the bottom of the screen.
    left = Math.min(Math.max(edge, box.left), innerWidth - size.width - edge);
    top = box.bottom + pad + gap;
    if (top + size.height > innerHeight - edge) top = box.top - pad - gap - size.height;
    if (top < edge) {
      top = Math.min(Math.max(edge, box.top), innerHeight - size.height - edge);
      if (box.right + pad + gap + size.width <= innerWidth - edge) left = box.right + pad + gap;
      else if (box.left - pad - gap - size.width >= edge) left = box.left - pad - gap - size.width;
      else top = innerHeight - size.height - edge;
    }
  }
  card.style.top = `${Math.max(edge, top)}px`;
  card.style.left = `${Math.max(edge, left)}px`;
}
