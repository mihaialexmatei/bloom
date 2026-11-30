// Sign-in with a Howest (Microsoft) account: the authorization code flow with PKCE, the flow
// Microsoft recommends for an app in the browser. The ID token tells the Bloom API who you are;
// the refresh token keeps you signed in for a day. Both stay in this browser.
const SESSION_KEY = 'bloom-signin-v1';
const PENDING_KEY = 'bloom-signin-pending-v1';
const SCOPE = 'openid profile email offline_access';
const EARLY_MS = 60000;

const redirectUri = () => `${location.origin}/app/`;
const base64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = () => base64url(crypto.getRandomValues(new Uint8Array(32)));

function read(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}

function write(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch { /* Then the sign-in lasts for this visit only. */ }
}

let session = read(SESSION_KEY);

function keep(next) {
  session = next;
  write(SESSION_KEY, next);
}

// The token's own claims (name, email, expiry). Read only for display and timing: the API checks
// the signature.
export function claims(idToken) {
  const part = idToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(part), (c) => c.charCodeAt(0))));
}

export function who() {
  return session ? claims(session.idToken) : null;
}

export async function startSignIn(config) {
  const pending = { state: random(), nonce: random(), verifier: random() };
  write(PENDING_KEY, pending);
  const challenge = base64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pending.verifier)));
  const query = new URLSearchParams({
    client_id: config.client_id,
    response_type: 'code',
    redirect_uri: redirectUri(),
    response_mode: 'query',
    prompt: 'select_account',
    scope: SCOPE,
    state: pending.state,
    nonce: pending.nonce,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  });
  // Microsoft refuses to load in a frame, and on a wide screen the app runs in one.
  window.top.location.assign(`${config.authority}/oauth2/v2.0/authorize?${query}`);
}

async function tokens(config, fields) {
  const response = await fetch(`${config.authority}/oauth2/v2.0/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: config.client_id, scope: SCOPE, ...fields }),
  });
  if (!response.ok) return null;
  const body = await response.json();
  return body.id_token ? { idToken: body.id_token, refreshToken: body.refresh_token } : null;
}

// Back from Microsoft with ?code=: swap it for tokens once, then clean the address bar.
async function finishSignIn(config) {
  const params = new URLSearchParams(location.search);
  if (!params.has('code') && !params.has('error')) return null;
  const pending = read(PENDING_KEY);
  write(PENDING_KEY, null);
  history.replaceState(null, '', location.pathname + location.hash);
  if (!pending || params.get('state') !== pending.state || !params.has('code')) return null;
  const next = await tokens(config, {
    grant_type: 'authorization_code',
    code: params.get('code'),
    redirect_uri: redirectUri(),
    code_verifier: pending.verifier,
  });
  return next && claims(next.idToken).nonce === pending.nonce ? next : null;
}

export async function refresh(config) {
  const next = session?.refreshToken
    ? await tokens(config, { grant_type: 'refresh_token', refresh_token: session.refreshToken })
    : null;
  keep(next);
  return next?.idToken ?? null;
}

// A valid ID token, or null when the person still has to sign in.
export async function howestToken(config) {
  const fresh = await finishSignIn(config);
  if (fresh) keep(fresh);
  if (!session) return null;
  if (claims(session.idToken).exp * 1000 > Date.now() + EARLY_MS) return session.idToken;
  return refresh(config);
}

export function signOut() {
  keep(null);
}
