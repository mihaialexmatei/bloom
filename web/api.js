// Talks to the Bloom API. When the API serves this app (under /app/) it is the same origin;
// opened from another static server, it uses ?api= or the local default.
// Sign-in here is the local dev sign-in: the API hands out a short-lived dev token when it runs
// with BLOOM_DEV_ROUTES. The token is kept in memory only. Entra sign-in replaces this later.

const params = new URLSearchParams(location.search);
const sameOrigin = location.pathname.startsWith('/app/');
export const API = (params.get('api') || (sameOrigin ? location.origin : 'http://127.0.0.1:8000')).replace(/\/$/, '');

let token = null;

// True once probe() has signed in.
export function isOnline() { return token !== null; }

async function timed(url, options, ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try { return await fetch(url, { ...options, signal: controller.signal }); } finally { clearTimeout(timer); }
}

// True when the API is up and this browser could sign in.
export async function probe() {
  try {
    const health = await timed(`${API}/health`, {}, 1500);
    if (!health.ok) return false;
    const response = await timed(`${API}/dev/token`, {}, 3000);
    if (!response.ok) return false;
    token = (await response.json()).token;
    return true;
  } catch { return false; }
}

// An ISO date-time in local time with its offset: the server counts the day the way the user does.
export function localIso(date) {
  const pad = n => String(n).padStart(2, '0');
  const offset = -date.getTimezoneOffset();
  const abs = Math.abs(offset);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
    + `${offset >= 0 ? '+' : '-'}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

// The error carries the status, so a screen can tell 'model busy' (503) from the rest.
function failure(response) {
  const error = new Error(`Bloom answered ${response.status}`);
  error.status = response.status;
  return error;
}

export async function post(path, body, ms = 10000) {
  const response = await timed(`${API}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  }, ms);
  if (!response.ok) throw failure(response);
  return response.json();
}

export async function get(path, ms = 10000) {
  const response = await timed(`${API}${path}`, { headers: { authorization: `Bearer ${token}` } }, ms);
  if (!response.ok) throw failure(response);
  return response.json();
}

export async function del(path, ms = 10000) {
  const response = await timed(`${API}${path}`, { method: 'DELETE', headers: { authorization: `Bearer ${token}` } }, ms);
  if (!response.ok) throw failure(response);
}

export async function put(path, body, ms = 10000) {
  const response = await timed(`${API}${path}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  }, ms);
  if (!response.ok) throw failure(response);
  return response.json();
}
