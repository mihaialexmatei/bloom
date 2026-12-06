const touch = matchMedia('(pointer: coarse)').matches || matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const wide = window.top === window.self && !touch && (window.innerWidth >= 700 || (window.innerWidth >= 420 && matchMedia('(pointer: fine)').matches));

function signInCard(phone) {
  const card = document.createElement('aside');
  card.className = 'desk-signin';
  card.hidden = true;
  card.setAttribute('aria-labelledby', 'desk-signin-title');
  card.innerHTML = `<p class="eyebrow">Welcome to Bloom</p>
    <h2 id="desk-signin-title">Sign in to chat and log</h2>
    <p>For every Howest student and teacher. Your meals and questions stay yours.</p>
    <button type="button" class="primary">Sign in with Howest</button>
    <button type="button" class="quiet-link">Look around first</button>`;
  card.querySelector('.primary').addEventListener('click', async () => {
    const { probe, signIn } = await import('./api.js');
    await probe();
    signIn();
  });
  card.querySelector('.quiet-link').addEventListener('click', () => { card.hidden = true; phone.focus(); });
  window.addEventListener('bloom-sign-in-asked', () => { card.hidden = false; card.querySelector('.primary').focus(); });
  return card;
}

function caption() {
  const aside = document.createElement('aside');
  aside.className = 'desk-caption';
  aside.setAttribute('aria-labelledby', 'desk-caption-title');
  aside.innerHTML = `<h1 id="desk-caption-title">Bloom</h1>
    <p class="desk-lede">A calm AI health coach for students.</p>
    <section class="desk-qr" aria-labelledby="desk-qr-title">
      <h2 id="desk-qr-title">Try on your phone</h2>
      <p>Scan to open Bloom.</p>
      <img src="icons/qr.svg" width="176" height="176" alt="QR code that opens Bloom on your phone">
    </section>`;
  return aside;
}

function followFrame(phone) {
  window.addEventListener('bloom-view-changed', () => {
    const hash = phone.contentWindow.location.hash;
    if (hash !== window.location.hash) history.replaceState(null, '', window.location.pathname + hash);
  });
  window.addEventListener('hashchange', () => {
    const frame = phone.contentWindow.location;
    if (frame.hash !== window.location.hash) frame.hash = window.location.hash;
  });
}

if (wide) {
  const phone = document.createElement('iframe');
  phone.className = 'phone';
  phone.title = 'Bloom';
  phone.src = window.location.href;
  history.replaceState(null, '', window.location.pathname + window.location.hash);
  followFrame(phone);
  const shell = document.createElement('div');
  shell.className = 'phone-shell';
  shell.append(phone);
  shell.append(signInCard(phone));
  document.body.className = 'desk';
  document.body.replaceChildren(caption(), shell);
} else {
  import('./app.js');
}
