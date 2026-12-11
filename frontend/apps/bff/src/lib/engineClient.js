const { AsyncLocalStorage } = require('node:async_hooks');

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

module.exports = { engineFetch, runWithAccessToken };
