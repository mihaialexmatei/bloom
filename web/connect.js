// The "Use Bloom from Claude" card in Settings: personal tokens for the MCP endpoint.
import { API, del, get, isOnline, post } from './api.js';
import { el } from './coach.js';

const ADDRESS = `${API}/mcp`;

function copyRow(label, value) {
  const button = el('button', { type: 'button', class: 'quiet-link', text: 'Copy' });
  button.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(value); button.textContent = 'Copied'; } catch { button.textContent = 'Select and copy'; }
  });
  return el('div', { class: 'connect-row' }, el('span', { class: 'connect-label', text: label }), el('code', { text: value }), button);
}

function usedText(token) {
  if (!token.last_used_at) return 'Not used yet';
  return `Last used ${new Date(token.last_used_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`;
}

export async function initConnect() {
  const card = document.getElementById('connect-card');
  if (!isOnline()) return;
  const fresh = el('div', { class: 'connect-fresh', hidden: '' });
  const list = el('ul', { class: 'connect-list' });
  const status = el('p', { class: 'connect-status', role: 'status' });
  const create = el('button', { type: 'button', class: 'secondary', text: 'Create a token' });

  const forget = () => { fresh.replaceChildren(); fresh.hidden = true; };
  window.addEventListener('hashchange', forget);

  async function refresh() {
    const { tokens } = await get('/connect/tokens');
    list.replaceChildren(...tokens.map((token) => {
      const remove = el('button', { type: 'button', class: 'quiet-link', text: 'Remove' });
      remove.addEventListener('click', async () => {
        try { await del(`/connect/tokens/${token.id}`); forget(); await refresh(); } catch { status.textContent = 'That did not work. Try again.'; }
      });
      return el('li', {}, el('span', {}, el('strong', { text: token.name }), el('small', { text: usedText(token) })), remove);
    }));
  }

  create.addEventListener('click', async () => {
    status.textContent = '';
    try {
      const made = await post('/connect/tokens', {});
      fresh.replaceChildren(
        el('p', { text: 'In Claude, add a custom connector with no sign-in and one request header. This token is shown once.' }),
        copyRow('Address', ADDRESS),
        copyRow('Header', 'Authorization'),
        copyRow('Value', `Bearer ${made.token}`));
      fresh.hidden = false;
      await refresh();
    } catch (error) {
      status.textContent = error.status === 409 ? 'You have five tokens. Remove one first.' : 'That did not work. Try again.';
    }
  });

  card.replaceChildren(
    el('p', { class: 'eyebrow', text: 'Other AI apps' }),
    el('h2', { text: 'Use Bloom from Claude' }),
    el('p', { text: 'Ask and log from Claude. What you log there is saved at once and shows up here.' }),
    create, status, fresh, list);
  card.hidden = false;
  try { await refresh(); } catch { status.textContent = 'Your tokens could not be loaded.'; }
}
