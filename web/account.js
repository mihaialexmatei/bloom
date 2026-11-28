// The Howest account: a welcome sheet when sign-in is needed, the account card in Settings, and
// every "Sign in with Howest" button in the app.
import { account, needsSignIn, probe, signIn, signOut } from './api.js';
import { el } from './coach.js';

const ASKED_KEY = 'bloom-signin-asked-v1';

function renderCard(card) {
  const person = account();
  card.hidden = !person && !needsSignIn();
  if (person) {
    card.replaceChildren(
      el('p', { class: 'eyebrow', text: 'Signed in' }),
      el('p', { class: 'account-name', text: person.name }),
      el('p', { class: 'account-email', text: person.preferred_username }),
      el('button', { type: 'button', class: 'quiet-link', 'data-sign-out': '', text: 'Sign out' }));
  } else {
    card.replaceChildren(
      el('p', { text: 'Sign in to chat with Bloom and keep your log.' }),
      el('button', { type: 'button', class: 'primary', 'data-sign-in': '', text: 'Sign in with Howest' }));
  }
}

function askOnce(openDialog) {
  try {
    if (sessionStorage.getItem(ASKED_KEY)) return;
    sessionStorage.setItem(ASKED_KEY, 'yes');
  } catch { /* Then the sheet shows on every visit. */ }
  openDialog('signin-dialog');
}

export async function initAccount({ openDialog }) {
  const card = document.getElementById('account-card');
  document.addEventListener('click', (event) => {
    if (event.target.closest('[data-sign-in]')) signIn();
    else if (event.target.closest('[data-sign-out]')) { signOut(); location.reload(); }
  });
  await probe();
  renderCard(card);
  if (needsSignIn()) askOnce(openDialog);
}
