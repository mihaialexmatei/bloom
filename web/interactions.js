// Event-driven motion: CSS owns the frames. No render loop, timers or particle pool.
export function initRoomMotion({ navigate, openDialog }) {
  const root = document.documentElement;
  const room = document.querySelector('.room-art');
  const today = document.querySelector('[data-view="today"]');
  const toggle = document.getElementById('ambient-toggle');
  const motionSelect = document.getElementById('motion-style');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const options = ['living', 'paper', 'ripple'];
  const preferenceKey = 'bloom-room-motion-v1';
  const diaryKey = 'bloom-room-diary-v1';
  let preferences = {};
  try { preferences = JSON.parse(sessionStorage.getItem(preferenceKey)) || {}; } catch { /* Optional storage. */ }
  const requested = new URLSearchParams(location.search).get('motion');
  let variant = options.includes(requested) ? requested : options.includes(preferences.variant) ? preferences.variant : 'living';
  let paused = preferences.paused === true;
  let onScreen = false;

  function savePreference() {
    try { sessionStorage.setItem(preferenceKey, JSON.stringify({ variant, paused })); } catch { /* Motion works without storage. */ }
  }
  function syncMotion() {
    const resting = paused || reduced.matches || document.hidden || !onScreen || today.hidden || Boolean(document.querySelector('dialog[open]'));
    root.dataset.ambient = resting ? 'paused' : 'running';
    if (reduced.matches || document.hidden || !onScreen || today.hidden) {
      room.removeAttribute('data-interaction');
      room.querySelector('.touch-ripple').getAnimations().forEach(animation => animation.cancel());
    }
    toggle.setAttribute('aria-pressed', String(paused || reduced.matches));
    toggle.disabled = reduced.matches;
    toggle.title = reduced.matches ? 'Motion is off for your reduced-motion setting' : paused ? 'Resume scene motion' : 'Pause scene motion';
    toggle.setAttribute('aria-label', toggle.title);
  }
  function applyVariant() {
    root.dataset.motion = variant;
    document.querySelector('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue('--bg').trim();
    motionSelect.value = variant;
    const url = new URL(location.href);
    url.searchParams.set('motion', variant);
    history.replaceState(null, '', url);
    room.removeAttribute('data-interaction');
    savePreference();
  }
  motionSelect.addEventListener('change', () => {
    if (!options.includes(motionSelect.value)) return;
    variant = motionSelect.value;
    applyVariant();
  });
  addEventListener('popstate', () => {
    const choice = new URLSearchParams(location.search).get('motion');
    if (options.includes(choice) && choice !== variant) { variant = choice; applyVariant(); }
  });
  toggle.addEventListener('click', () => { paused = !paused; savePreference(); syncMotion(); });
  reduced.addEventListener('change', syncMotion);
  document.addEventListener('visibilitychange', syncMotion);
  const observer = new IntersectionObserver(entries => {
    onScreen = entries[0].isIntersecting && entries[0].intersectionRatio > .05;
    syncMotion();
  }, { threshold: [0, .05] });
  observer.observe(room);
  const stateObserver = new MutationObserver(syncMotion);
  stateObserver.observe(today, { attributes: true, attributeFilter: ['hidden'] });
  document.querySelectorAll('dialog').forEach(dialog => stateObserver.observe(dialog, { attributes: true, attributeFilter: ['open'] }));

  function respond(kind, event) {
    if (reduced.matches) return;
    room.dataset.interaction = kind;
    if (variant !== 'ripple') return;
    const box = room.getBoundingClientRect();
    const target = event.currentTarget.getBoundingClientRect();
    let x = (event.detail === 0 ? target.x + target.width / 2 : event.clientX) - box.left;
    let y = (event.detail === 0 ? target.y + target.height / 2 : event.clientY) - box.top;
    if (kind === 'window') {
      x = Math.max(box.width * .4, Math.min(x, box.width * .7));
      y = Math.max(box.height * .64, Math.min(y, box.height * .7));
    }
    const ripple = room.querySelector('.touch-ripple');
    ripple.style.setProperty('--tap-x', `${x}px`);
    ripple.style.setProperty('--tap-y', `${y}px`);
    ripple.getAnimations().forEach(animation => animation.cancel());
    const response = ripple.animate([
      { transform: 'translate(-50%, -50%) scale(.15)', opacity: .38 },
      { transform: `translate(-50%, -50%) scale(${kind === 'window' ? '2.5,.65' : '2'})`, opacity: 0 },
    ], { duration: 620, easing: 'cubic-bezier(.16,.7,.3,1)' });
    response.addEventListener('finish', () => {
      if (room.dataset.interaction === 'window') room.removeAttribute('data-interaction');
    }, { once: true });
  }
  room.addEventListener('animationend', event => {
    if (event.animationName.endsWith('acknowledge')) room.removeAttribute('data-interaction');
  });
  document.getElementById('water-button').addEventListener('click', event => respond('window', event));
  document.getElementById('mug-button').addEventListener('click', event => {
    respond('mug', event);
    root.dataset.transition = 'gentle';
    setTimeout(() => {
      navigate('ask');
      if (!document.getElementById('question-form').checkVisibility()) document.getElementById('back-to-question').click();
      setTimeout(() => root.removeAttribute('data-transition'), 900);
    }, reduced.matches ? 0 : 260);
  });
  const diary = document.getElementById('diary-dialog');
  const note = document.getElementById('diary-note');
  const status = document.getElementById('diary-status');
  try { note.value = sessionStorage.getItem(diaryKey) || ''; } catch { /* Keep the note in memory when storage is unavailable. */ }
  document.getElementById('diary-button').addEventListener('click', event => {
    respond('diary', event);
    const origin = event.currentTarget.getBoundingClientRect();
    diary.style.setProperty('--diary-origin-x', `${origin.x + origin.width / 2}px`);
    openDialog('diary-dialog', event.currentTarget);
    // Start on the heading; mobile keyboards should appear only when the note is tapped.
    const heading = document.getElementById('diary-title');
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  });
  note.addEventListener('input', () => {
    diary.removeAttribute('data-saved');
    status.textContent = '';
  });
  document.getElementById('diary-form').addEventListener('submit', event => {
    event.preventDefault();
    if (!note.value.trim()) { status.textContent = 'A word or two is enough.'; note.focus(); return; }
    try {
      sessionStorage.setItem(diaryKey, note.value);
      status.textContent = 'Tucked away for this visit.';
    } catch { status.textContent = 'Kept while this page stays open.'; }
    diary.dataset.saved = 'true';
  });
  applyVariant();
  syncMotion();
}
