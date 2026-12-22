/**
 * The single door between the browser and the API.
 *
 * Nothing in the app calls `fetch` directly. Centralising it means the error
 * envelope defined in backend/src/lib/errors.js is decoded in exactly one
 * place, and the auth-token refresh added in Phase 2 has exactly one seam to
 * hook into.
 */

import { solveBotChallenge } from './bot-proof.js';

const BASE_URL = '/v1';

/**
 * A failed API call, carrying the server's machine-readable `code` so screens
 * can branch on it (`FEATURE_NOT_IN_PLAN` → show an upgrade prompt) instead of
 * string-matching a message that is allowed to change.
 */
export class ApiError extends Error {
  constructor({ status, code, message, details, requestId }) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details ?? null;
    this.requestId = requestId ?? null;
  }

  get isNetworkError() {
    return this.code === 'NETWORK_ERROR';
  }

  /** Auth failures are handled globally (redirect to login), not per screen. */
  get isAuthError() {
    return this.status === 401 || this.status === 403;
  }
}

/**
 * The access token lives in a module variable, never in `localStorage`.
 *
 * A 15-minute token held in memory dies with the tab and cannot be read by an
 * injected script the way `localStorage` can. The long-lived refresh token is
 * an httpOnly cookie the JavaScript never sees at all, so a page refresh
 * recovers the session through `/auth/refresh` rather than by persisting a
 * credential where an XSS could reach it.
 */
let accessToken = null;

/** Called by the auth provider when a refresh fails and the session is over. */
let onSessionExpired = null;

export function setAccessToken(token) {
  accessToken = token;
}

/**
 * For the one caller that cannot go through `apiRequest`: file uploads.
 *
 * `fetch` reports no upload progress, so a file transfer has to use
 * `XMLHttpRequest`, which needs the header set by hand. Deliberately narrow —
 * it returns the token rather than storing it anywhere new, and it is still
 * in memory only, never in `localStorage`.
 */
export function getAccessToken() {
  return accessToken;
}

export function setSessionExpiredHandler(handler) {
  onSessionExpired = handler;
}

/**
 * Single-flight refresh.
 *
 * When a token expires, several queries usually 401 at once. Without this, each
 * one would fire its own refresh — and because refresh tokens rotate, the
 * second request would present a token the first had already exchanged, which
 * the backend correctly treats as theft and responds to by killing the session.
 * So: one refresh in flight, everyone waits for it.
 */
let refreshPromise = null;

const sendRefresh = () =>
  fetch(`${BASE_URL}/auth/refresh`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });

async function refreshAccessToken() {
  refreshPromise ??= (async () => {
    try {
      // One at a time across tabs as well: they share the cookie, and two tabs
      // reopened together would each present the same token (2026-12-21).
      const locks = globalThis.navigator?.locks;
      const res = await (locks ? locks.request('auth-refresh', sendRefresh) : sendRefresh());

      if (!res.ok) return null;

      const payload = await res.json();
      accessToken = payload.accessToken;
      return payload;
    } catch {
      return null;
    } finally {
      // Cleared in a microtask so concurrent callers all observe the same
      // promise before the next attempt is allowed to start.
      queueMicrotask(() => {
        refreshPromise = null;
      });
    }
  })();

  return refreshPromise;
}

/**
 * @param {string} path       path below /v1, e.g. "/agents"
 * @param {object} [options]
 * @param {string} [options.method]
 * @param {unknown} [options.body]      serialised as JSON when present
 * @param {Record<string, string|number|boolean|undefined>} [options.query]
 * @param {AbortSignal} [options.signal]
 */
export async function apiRequest(path, options = {}) {
  // The first load asks for a refresh too, twice under React's StrictMode:
  // it joins the one in flight instead of signing the person out.
  if (path === '/auth/refresh') {
    const payload = await refreshAccessToken();
    if (payload) return payload;
    throw new ApiError({ status: 401, code: 'UNAUTHORIZED', message: 'You are not signed in.' });
  }
  try {
    return await performRequest(path, options);
  } catch (error) {
    // Security phase: the API asked this browser to prove it is one. Solve the
    // puzzle in the background and send the same request again, once.
    if (error instanceof ApiError && error.code === 'BOT_CHALLENGE' && !options._proved) {
      const { challenge, difficulty } = error.details ?? {};
      if (typeof challenge === 'string' && Number.isInteger(difficulty)) {
        const proof = await solveBotChallenge(challenge, difficulty);
        return apiRequest(path, {
          ...options,
          _proved: true,
          headers: { ...(options.headers ?? {}), 'X-Bot-Proof': proof },
        });
      }
    }
    // A 401 on a normal call means the short-lived access token aged out.
    // Refresh once, transparently, and replay — the user should never see a
    // login screen just because fifteen minutes passed while they were reading.
    const isExpiredToken = error instanceof ApiError && error.status === 401;
    const isAuthCall = path.startsWith('/auth/');

    if (!isExpiredToken || isAuthCall || options._retried) throw error;

    const refreshed = await refreshAccessToken();
    if (!refreshed) {
      onSessionExpired?.();
      throw error;
    }

    return performRequest(path, { ...options, _retried: true });
  }
}

async function performRequest(
  path,
  { method = 'GET', body, query, signal, headers = {}, raw = false, binary = false } = {},
) {
  const url = new URL(`${BASE_URL}${path}`, window.location.origin);

  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== '') {
      url.searchParams.set(key, String(value));
    }
  }

  let response;
  try {
    response = await fetch(url, {
      method,
      signal,
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : binary ? body : JSON.stringify(body),
    });
  } catch (cause) {
    // fetch only rejects on a transport failure — DNS, offline, CORS, abort.
    if (cause?.name === 'AbortError') throw cause;
    throw new ApiError({
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Could not reach the server. Check your connection and try again.',
    });
  }

  if (response.status === 204) return null;

  const isJson = response.headers.get('content-type')?.includes('application/json');
  const payload = isJson ? await response.json().catch(() => null) : null;

  // File downloads (CSV exports, generated reports) go through the same client
  // so they inherit auth and the refresh-and-replay behaviour, but their body
  // is a Blob, not JSON.
  if (response.ok && raw) return response.blob();

  if (!response.ok) {
    throw new ApiError({
      status: response.status,
      code: payload?.error?.code ?? 'UNKNOWN_ERROR',
      message: readableMessage(payload?.error) ?? `Request failed with status ${response.status}.`,
      details: payload?.error?.details,
      requestId: payload?.error?.requestId ?? response.headers.get('x-request-id'),
    });
  }

  return payload;
}

/**
 * The server's own words, except its catch-all for a form it refused: "The
 * request payload failed validation." tells a person nothing they can fix, so
 * the first reasons it gave are said instead (2026-12-22).
 */
function readableMessage(error) {
  const reasons = Array.isArray(error?.details) ? error.details.map((entry) => entry?.message).filter(Boolean) : [];
  if (error?.code === 'VALIDATION_ERROR' && /payload failed validation/.test(error.message ?? '') && reasons.length) {
    return `Please check the form: ${reasons.slice(0, 2).join(' ')}`;
  }
  return error?.message;
}

export const api = {
  get: (path, options) => apiRequest(path, { ...options, method: 'GET' }),
  post: (path, body, options) => apiRequest(path, { ...options, method: 'POST', body }),
  patch: (path, body, options) => apiRequest(path, { ...options, method: 'PATCH', body }),
  put: (path, body, options) => apiRequest(path, { ...options, method: 'PUT', body }),
  delete: (path, options) => apiRequest(path, { ...options, method: 'DELETE' }),
};
