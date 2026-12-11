"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Alert, Box, CircularProgress, Link } from "@mui/material";
import { callbackUrl, PENDING_LOGIN_KEY } from "@/components/auth/KeycloakLoginButton";
import { exchangeCodeForToken } from "@/lib/keycloak";
import { saveTokens } from "@/lib/authTokens";

/** Keycloak redirects here with ?code&state after login (PKCE authorization code flow). */
export default function AuthCallbackPage() {
  return (
    <Suspense fallback={null}>
      <AuthCallback />
    </Suspense>
  );
}

function AuthCallback() {
  const params = useParams();
  const search = useSearchParams();
  const router = useRouter();
  const locale = typeof params?.locale === "string" ? params.locale : "fr";
  const [error, setError] = useState<string | null>(null);
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current) return; // codes are single-use; avoid a second exchange in dev StrictMode
    handled.current = true;

    const pending = sessionStorage.getItem(PENDING_LOGIN_KEY);
    sessionStorage.removeItem(PENDING_LOGIN_KEY);
    const code = search.get("code");
    const state = search.get("state");

    let expected: { verifier: string; state: string } | null = null;
    try {
      expected = pending ? JSON.parse(pending) : null;
    } catch {
      expected = null;
    }

    if (search.get("error") || !code || !expected || state !== expected.state) {
      setError("La connexion a échoué ou a expiré. Veuillez réessayer.");
      return;
    }

    exchangeCodeForToken(code, callbackUrl(locale), expected.verifier)
      .then((tokens) => {
        saveTokens(tokens);
        router.replace(`/${locale}`);
      })
      .catch(() => setError("La connexion a échoué. Veuillez réessayer."));
  }, [locale, router, search]);

  return (
    <Box sx={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", p: 3 }}>
      {error ? (
        <Alert severity="error">
          {error} <Link href={`/${locale}/login`}>Retour à la connexion</Link>
        </Alert>
      ) : (
        <CircularProgress />
      )}
    </Box>
  );
}
