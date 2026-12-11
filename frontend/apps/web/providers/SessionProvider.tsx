'use client';

import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { FerzaSession } from '@/lib/session';
import { getMockSession, isMockMode } from '@/lib/session';
import { getTokenClaims, rolesFromClaims } from '@/lib/authTokens';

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
    setTokenSession(sessionFromToken());
    setIsLoading(false);
  }, [mock]);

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