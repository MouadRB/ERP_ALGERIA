const { AsyncLocalStorage } = require('node:async_hooks');
const { AppError } = require('../errors/AppError');

/**
 * Per-request context: holds the caller's Keycloak access token so services can
 * forward it to the engines without threading `req` through every function.
 */
const requestContext = new AsyncLocalStorage();

/** Runs `fn` (normally Express's `next`) with the caller's access token in context. */
const runWithAccessToken = (accessToken, fn) => requestContext.run({ accessToken }, fn);

/**
 * fetch() for engine-a / engine-b calls: adds the current user's bearer token so the
 * engines can authenticate and authorize the user themselves. Use it only for engine
 * URLs, never for third parties, or the user's token would leak.
 */
const engineFetch = (url, options = {}) => {
  const headers = new Headers(options.headers);
  const accessToken = requestContext.getStore()?.accessToken;
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
  return fetch(url, { ...options, headers });
};

const PASS_THROUGH = { 401: 'UNAUTHORIZED', 403: 'FORBIDDEN', 404: 'NOT_FOUND', 409: 'CONFLICT' };

/**
 * Calls an engine and returns its parsed JSON body (the engines' ApiResult envelope).
 * Engine refusals become AppErrors the web app understands: 4xx keep their status and
 * the engine's (already localized) message; 5xx and network failures become 502.
 */
const engineRequest = async (url, options = {}) => {
  let res;
  try {
    res = await engineFetch(url, options);
  } catch {
    throw new AppError('ENGINE_UNAVAILABLE', 'Service métier indisponible.', 502);
  }
  const body = await res.json().catch(() => null);
  if (res.ok) return body;
  if (res.status >= 500) {
    throw new AppError('ENGINE_ERROR', 'Le service métier a rencontré une erreur.', 502);
  }
  throw new AppError(
    PASS_THROUGH[res.status] ?? 'ENGINE_REJECTED',
    body?.message ?? `Requête refusée (${res.status}).`,
    res.status,
  );
};

/** For BFF features whose engine endpoint does not exist yet (real mode only). */
const notAvailableYet = (feature) =>
  new AppError('NOT_AVAILABLE', `${feature} : pas encore disponible côté moteur.`, 501);

module.exports = { engineFetch, engineRequest, notAvailableYet, runWithAccessToken };
