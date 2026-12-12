# Keycloak realm (local development)

`realm-export.json` is imported by docker-compose on first start (`--import-realm`).
It defines the `ferza` realm, the official role list, the `ferza-web` login client and
one demo user per role (username = role in kebab case, e.g. `product-manager`,
password `ferza123`, tenant `default`).

**Never import this file into a shared or production Keycloak**: the demo passwords are public.

Tokens issued to `ferza-web` carry:
- `aud` including `ferza-api` (checked by the BFF and the engines),
- `realm_access.roles` (the user's roles),
- `tenant_id` (from the user attribute of the same name).

## Service accounts (outbox events)

engine-a and mdm-service authenticate the events they send with their own
confidential clients, `ferza-engine-a` and `ferza-mdm-service` (OAuth2 client
credentials, set via `OUTBOX_TOKEN_URI`, `OUTBOX_CLIENT_ID`, `OUTBOX_CLIENT_SECRET`).

- Their tokens carry `aud: ferza-api` and the realm role `EVENT_PUBLISHER`. A service
  receiving events should require that role, so a signed-in user cannot post events.
- The secrets in `realm-export.json` (`dev-only-…-change-me`) are for local use only.
  Anywhere else, regenerate them in Keycloak and pass them through the environment.
- Compose sets `KC_HOSTNAME_URL=http://localhost:8180`. Without it, a token fetched over
  the compose network (`keycloak:8080`) gets that hostname as its issuer, and every
  service, which expects `http://localhost:8180/realms/ferza`, would reject it.
