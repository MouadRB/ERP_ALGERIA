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
