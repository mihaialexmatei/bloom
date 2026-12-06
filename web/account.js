// The Howest account: a welcome sheet when sign-in is needed, the account card in Settings, and
// every "Sign in with Howest" button in the app.
import { account, needsSignIn, probe, signIn, signOut } from './api.js';
import { forgetChat } from './chat.js';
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
      el('p', { text: 'Sign in to chat and log.' }),
      el('button', { type: 'button', class: 'primary', 'data-sign-in': '', text: 'Sign in with Howest' }));
  }
}

// Beside the desktop phone frame there is room for the sign-in, so the room stays in view.
function ask(openDialog) {
  if (window.top !== window.self && window.top.innerWidth >= 1120) window.top.dispatchEvent(new Event('bloom-sign-in-asked'));
  else openDialog('signin-dialog');
}

function askOnce(openDialog) {
  try {
    if (sessionStorage.getItem(ASKED_KEY)) return;
    sessionStorage.setItem(ASKED_KEY, 'yes');
  } catch { /* Then the sheet shows on every visit. */ }
  ask(openDialog);
}

export async function initAccount({ openDialog }) {
  const card = document.getElementById('account-card');
  document.addEventListener('click', (event) => {
    if (event.target.closest('[data-sign-in]')) signIn();
    else if (event.target.closest('[data-sign-out]')) { signOut(); forgetChat(); location.reload(); }
  });
  // Signed out, the log forms look ready; using one asks for the sign-in first.
  for (const type of ['click', 'submit']) {
    document.addEventListener(type, (event) => {
      if (!needsSignIn() || !event.target.closest('[data-sign-in-first]')) return;
      event.preventDefault();
      event.stopPropagation();
      ask(openDialog);
    }, true);
  }
  await probe();
  renderCard(card);
  if (needsSignIn()) askOnce(openDialog);
}
