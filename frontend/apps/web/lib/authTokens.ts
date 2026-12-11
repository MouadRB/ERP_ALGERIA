/**
 * Browser-side storage for the Keycloak tokens (real mode only).
 *
 * Tokens live in sessionStorage: they survive a reload but not a closed tab, and are
 * never put in a cookie. The `ferza_session` cookie is only a "logged in" marker that
 * lets middleware.ts redirect anonymous visitors to the login page; it holds no
 * secret. Every real check happens in the BFF and the engines.
 */
import { ROLES, type Role } from '@ferza/shared';
import { getLogoutUrl, refreshAccessToken } from './keycloak';

const STORAGE_KEY = 'ferza.auth';
const SESSION_COOKIE = 'ferza_session';
/** Refresh this long before expiry so a request never leaves with a dying token. */
const REFRESH_MARGIN_MS = 30_000;

interface StoredTokens {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
}

export interface TokenClaims {
  sub: string;
  name?: string;
  preferred_username?: string;
  name_ar?: string;
  realm_access?: { roles?: string[] };
}

const read = (): StoredTokens | null => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as StoredTokens) : null;
  } catch {
    return null;
  }
};

export const saveTokens = (t: { accessToken: string; refreshToken?: string; expiresIn: number }): void => {
  const stored: StoredTokens = {
    accessToken: t.accessToken,
    refreshToken: t.refreshToken ?? read()?.refreshToken,
    expiresAt: Date.now() + t.expiresIn * 1000,
  };
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
  document.cookie = `${SESSION_COOKIE}=1; Path=/; SameSite=Lax`;
};

export const clearTokens = (): void => {
  if (typeof window === 'undefined') return;
  sessionStorage.removeItem(STORAGE_KEY);
  document.cookie = `${SESSION_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
};

let refreshing: Promise<string | null> | null = null;

/**
 * Returns a valid access token, refreshing it first if it is about to expire.
 * Returns null when the user is not logged in or the session can't be refreshed.
 */
export const getAccessToken = async (): Promise<string | null> => {
  const stored = read();
  if (!stored) return null;
  if (stored.expiresAt - Date.now() > REFRESH_MARGIN_MS) return stored.accessToken;
  if (!stored.refreshToken) {
    clearTokens();
    return null;
  }
  // One refresh at a time, shared by all concurrent requests.
  refreshing ??= refreshAccessToken(stored.refreshToken)
    .then((t) => {
      saveTokens(t);
      return t.accessToken;
    })
    .catch(() => {
      clearTokens();
      return null;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
};

/** Reads (without verifying) the claims of the stored access token, for display only. */
export const getTokenClaims = (): TokenClaims | null => {
  const token = read()?.accessToken;
  if (!token) return null;
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = decodeURIComponent(
      atob(part)
        .split('')
        .map((c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`)
        .join(''),
    );
    return JSON.parse(json) as TokenClaims;
  } catch {
    return null;
  }
};

/** The user's official roles, in ROLES order (the first one is the primary role). */
export const rolesFromClaims = (claims: TokenClaims): Role[] => {
  const realmRoles = claims.realm_access?.roles ?? [];
  return ROLES.filter((r) => realmRoles.includes(r));
};

/** Clears local tokens and ends the Keycloak session. */
export const logout = (locale: string): void => {
  clearTokens();
  window.location.assign(getLogoutUrl(`${window.location.origin}/${locale}/login`));
};
