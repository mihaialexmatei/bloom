// On a phone the app starts at once. On a wide screen it is shown inside a phone-sized frame,
// because Bloom is designed for a phone.
const wide = window.top === window.self && window.innerWidth >= 700;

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

if (wide) {
  const phone = document.createElement('iframe');
  phone.className = 'phone';
  phone.title = 'Bloom';
  phone.src = window.location.href;
  // The app inside the frame finishes a sign-in; the address bar keeps only the view.
  history.replaceState(null, '', window.location.pathname + window.location.hash);
  const shell = document.createElement('div');
  shell.className = 'phone-shell';
  shell.append(phone);
  shell.append(signInCard(phone));
  document.body.className = 'desk';
  document.body.replaceChildren(shell);
} else {
  import('./app.js');
}
