'use client';

import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { FerzaSession } from '@/lib/session';
import { getMockSession, isMockMode } from '@/lib/session';
import { clearTokens, getTokenClaims, rolesFromClaims } from '@/lib/authTokens';
import { isPublicPath } from '@/lib/publicPaths';

/** Builds the display session from the Keycloak access token (real mode). */
const sessionFromToken = (): FerzaSession | null => {
  const claims = getTokenClaims();
  if (!claims) return null;
  const [role] = rolesFromClaims(claims);
  if (!role) return null;
  const name = claims.name ?? claims.preferred_username ?? '';
  const locale = window.location.pathname.split('/')[1] === 'ar' ? 'ar' : 'fr';
  return { userId: claims.sub, nameFr: name, nameAr: claims.name_ar ?? name, role, locale };
};

interface SessionContextValue {
  session: FerzaSession | null;
  isLoading: boolean;
}

const SessionContext = createContext<SessionContextValue>({
  session: null,
  isLoading: false,
});

export const useSession = (): SessionContextValue =>
  useContext(SessionContext);

type SessionProviderProps = {
  children: React.ReactNode;
  initialSession?: FerzaSession | null;
};

export default function SessionProvider({
  children,
  initialSession = null,
}: SessionProviderProps) {
  const mock = isMockMode();
  // Real mode: tokens live in sessionStorage, so the session is only known in the browser.
  const [tokenSession, setTokenSession] = useState<FerzaSession | null>(null);
  const [isLoading, setIsLoading] = useState(!mock && !initialSession);

  useEffect(() => {
    if (mock) return;
    const current = sessionFromToken();
    // The ferza_session marker cookie is shared by every tab, but tokens are kept per
    // tab (sessionStorage). A tab opened with the marker and no tokens would render
    // signed out: drop the stale marker and go to login instead.
    const { pathname } = window.location;
    if (!current && !initialSession && !isPublicPath(pathname)) {
      clearTokens();
      const locale = pathname.split('/')[1] || 'fr';
      window.location.replace(`/${locale}/login`);
      return;
    }
    setTokenSession(current);
    setIsLoading(false);
  }, [mock, initialSession]);

  const session = mock ? getMockSession() : tokenSession ?? initialSession;

  const value = useMemo(
    () => ({ session, isLoading }),
    [session, isLoading],
  );

  return (
    <SessionContext.Provider value={value}>
      {children}
    </SessionContext.Provider>
  );
}