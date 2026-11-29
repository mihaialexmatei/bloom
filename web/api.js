// Talks to the Bloom API. When the API serves this app (under /app/) it is the same origin;
// opened from another static server, it uses ?api= or the local default.
// GET /auth/config says how to sign in: the local dev token (BLOOM_DEV_ROUTES), or a Howest
// account (signin.js). A 401 tries one refresh of the Howest sign-in before giving up.
import { howestToken, refresh, signOut as forget, startSignIn, who } from './signin.js';

const params = new URLSearchParams(location.search);
const sameOrigin = location.pathname.startsWith('/app/');
export const API = (params.get('api') || (sameOrigin ? location.origin : 'http://127.0.0.1:8000')).replace(/\/$/, '');

let config = null;
let token = null;
let probing = null;

// True once probe() has signed in.
export function isOnline() { return token !== null; }

// True when the API is up and wants a Howest sign-in that this browser does not have yet.
export function needsSignIn() { return config?.mode === 'microsoft' && token === null; }

export function account() { return config?.mode === 'microsoft' ? who() : null; }

export function signIn() { if (config?.mode === 'microsoft') startSignIn(config); }

export function signOut() {
  forget();
  token = null;
}

async function timed(url, options, ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try { return await fetch(url, { ...options, signal: controller.signal }); } finally { clearTimeout(timer); }
}

async function connect() {
  try {
    if (!config) {
      const response = await timed(`${API}/auth/config`, {}, 3000);
      if (!response.ok) return false;
      config = await response.json();
    }
    if (config.mode === 'dev') {
      const response = await timed(`${API}/dev/token`, {}, 3000);
      token = response.ok ? (await response.json()).token : null;
    } else if (config.mode === 'microsoft') {
      token = await howestToken(config);
    }
    return token !== null;
  } catch { return false; }
}

// True when the API is up and this browser is signed in. Callers at the same time share one try.
export function probe() {
  probing ??= connect().finally(() => { probing = null; });
  return probing;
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
// It also carries the server's detail when there is one (a goal ladder's refused steps, say).
async function failure(response) {
  const error = new Error(`Bloom answered ${response.status}`);
  error.status = response.status;
  try { error.detail = (await response.json()).detail; } catch { /* no JSON body */ }
  return error;
}

async function open(method, path, body, ms) {
  const call = () => {
    const headers = body === undefined ? {} : { 'content-type': 'application/json' };
    if (token) headers.authorization = `Bearer ${token}`;
    return timed(`${API}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }, ms);
  };
  let response = await call();
  if (response.status === 401 && config?.mode === 'microsoft') {
    token = await refresh(config);
    if (token) response = await call();
  }
  if (!response.ok) throw await failure(response);
  return response;
}

async function send(method, path, body, ms) {
  const response = await open(method, path, body, ms);
  return response.status === 204 ? null : response.json();
}

// A POST whose reply arrives as one JSON object per line; each goes to onLine as it arrives.
// It gives up when nothing arrives for `quiet` milliseconds.
export async function postLines(path, body, onLine, quiet = 60000) {
  const response = await open('POST', path, body, 10000);
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let rest = '';
  for (;;) {
    let timer;
    const silence = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('The reply went quiet')), quiet); });
    const { value, done } = await Promise.race([reader.read(), silence]).finally(() => clearTimeout(timer));
    if (done) break;
    const lines = (rest + value).split('\n');
    rest = lines.pop();
    lines.filter(Boolean).forEach(text => onLine(JSON.parse(text)));
  }
}

export const get = (path, ms = 10000) => send('GET', path, undefined, ms);
export const post = (path, body, ms = 10000) => send('POST', path, body, ms);
export const put = (path, body, ms = 10000) => send('PUT', path, body, ms);
export const del = (path, ms = 10000) => send('DELETE', path, undefined, ms);
