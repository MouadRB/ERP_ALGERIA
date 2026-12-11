"use client";

import { useState } from "react";
import { Alert, Box, Button, Typography } from "@mui/material";
import { getAuthorizationUrl } from "@/lib/keycloak";
import { createPkceRequest } from "@/lib/pkce";

/** sessionStorage key for the in-flight login (PKCE verifier + state). */
export const PENDING_LOGIN_KEY = "ferza.auth.pending";

export const callbackUrl = (locale: string): string =>
  `${window.location.origin}/${locale}/auth/callback`;

export default function KeycloakLoginButton({ locale }: { locale: string }) {
  const [error, setError] = useState<string | null>(null);

  const login = async () => {
    try {
      const { verifier, challenge, state } = await createPkceRequest();
      sessionStorage.setItem(PENDING_LOGIN_KEY, JSON.stringify({ verifier, state }));
      window.location.assign(getAuthorizationUrl(locale, callbackUrl(locale), challenge, state));
    } catch {
      setError("Impossible de démarrer la connexion. Réessayez.");
    }
  };

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <Typography variant="h5" fontWeight={700}>
        Connexion
      </Typography>
      <Typography variant="body2" color="text.secondary">
        Vous allez être redirigé vers la page de connexion sécurisée Ferza.
      </Typography>
      {error && <Alert severity="error">{error}</Alert>}
      <Button variant="contained" size="large" onClick={login} sx={{ backgroundColor: "#4D3C8B" }}>
        Se connecter
      </Button>
    </Box>
  );
}
