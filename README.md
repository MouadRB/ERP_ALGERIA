# Ferza ERP (ERP_ALGERIA)

ERP for Algerian e-commerce: cash-on-delivery orders, stock, products and local
carriers (Yalidine, ZR Express, Ecotrack, Maystro). The interface is in French and Arabic.

## Status

| Part | Folder | State |
|---|---|---|
| Web app (Next.js 14) | `frontend/apps/web` | Works. In real mode, only the OMS (orders) screens use live data; the other modules use mock data or are placeholders. |
| BFF (Node/Express) | `frontend/apps/bff` | Works. It checks Keycloak tokens and passes them on to the engines. |
| engine-a (Spring Boot 4, Java 25) | `engine-a` | Real code: orders (OMS), inventory, products (PIM), catalogue. |
| mdm-service (Spring Boot 4, Java 25) | `mdm-service` | Real code: shared master data (wilayas, SKUs, suppliers, tax rules). |
| engine-b (.NET 10) | `engine-b` | Empty placeholder (meant for finance, CRM, procurement, returns). |
| integration-hub (Spring Boot 4) | `integration-hub/hub` | Empty placeholder (payments, SMS, carriers). |

## Run the whole stack (Docker)

You need Docker with Compose v2.

```bash
docker compose -f infrastructure/docker-compose/docker-compose.yml up -d --build
```

The first build takes several minutes, and Keycloak needs about a minute to start. Then
open http://localhost:3000 and sign in with one of the demo users below.

| Service | URL on your machine |
|---|---|
| Web app | http://localhost:3000 |
| BFF | http://localhost:4000 |
| Keycloak (admin console: `admin` / `admin`) | http://localhost:8180 |
| mdm-service | http://localhost:8081 |
| engine-a (API docs: `/swagger-ui/index.html`) | http://localhost:8082 |
| engine-b | http://localhost:8083 |
| PostgreSQL (`erp_admin` / `local_dev_password`, database `erp_db`) | localhost:5432 |
| Redis, OpenSearch | localhost:6379, localhost:9200 |

Flyway creates the database schema at startup (`*/src/main/resources/db/migration`).
Stop the stack with `docker compose -f infrastructure/docker-compose/docker-compose.yml down`.
Add `-v` to that command to also delete the data.

### Demo users

The Keycloak realm is imported from `infrastructure/auth/keycloak/realm-export.json`.
There is one user per role, and every password is `ferza123`:

`super-admin`, `product-manager`, `catalogue-manager`, `inventory-manager`,
`warehouse-manager`, `warehouse-operator`, `warehouse-staff`, `logistics-manager`,
`sales-manager`, `cs-agent`, `crm-agent`, `procurement-manager`, `finance-manager`, `analyst`

These users, the client secrets in the realm export, and the database password are
for local use only. See `infrastructure/auth/keycloak/README.md`.

## Frontend only, with mock data

No backend is needed: the BFF serves mock data.

```bash
cd frontend
corepack enable
pnpm install
cp apps/web/.env.local.example apps/web/.env.local   # NEXT_PUBLIC_USE_MOCK=true
pnpm dev                                             # web on :3000, BFF on :4000
```

In mock mode, the user and role come from `NEXT_PUBLIC_MOCK_USER_ROLE` in
`apps/web/.env.local` and `MOCK_USER_ROLE` in `apps/bff/.env.development`.

## Run a Java service outside Docker

You need Java 25 and Maven 3.9. Each service lists its settings in `.env.example`.
The Keycloak issuer and keys URL are required, so a service won't start without them.

```bash
cd engine-a        # or mdm-service
mvn spring-boot:run
```

When you run them outside Docker:
- Each service uses the same port as in Compose (mdm-service 8081, engine-a 8082), and
  the Compose database and Keycloak by default, so you can mix services started here
  with ones started by Compose. Set `KEYCLOAK_ISSUER_URI` and `KEYCLOAK_JWK_SET_URI`
  (see `.env.example`); the engines refuse to start without them.
- `API_DOCS_ENABLED=true` turns on Swagger UI and `/v3/api-docs` (off by default).
- Logs are at INFO by default; set `APP_LOG_LEVEL=DEBUG` for more.

## Tests and checks

These are the same commands CI runs (`.github/workflows`):

```bash
(cd engine-a && mvn verify)
(cd mdm-service && mvn verify)
(cd integration-hub/hub && mvn verify)
cd frontend && pnpm install --frozen-lockfile
pnpm --filter @ferza/shared typecheck
pnpm --filter @ferza/bff lint && pnpm --filter @ferza/bff test
pnpm --filter @ferza/web lint && pnpm --filter @ferza/web typecheck && pnpm --filter @ferza/web build
```

## How the parts fit

- **Sign-in:** the browser signs in with Keycloak (PKCE). The BFF checks the token on every
  request and forwards it, and the engines check it again (issuer, audience `ferza-api`,
  expiry). Roles come from the token's realm roles.
- **Events:** engine-a and mdm-service write events to an outbox table and deliver them
  over HTTP, authenticated with their own Keycloak service accounts. Their target,
  engine-b, is still empty, so those deliveries fail and are retried until marked dead.
- **Database:** one PostgreSQL database. engine-a uses the `catalog_schema`,
  `inventory_schema`, `oms_schema`, `pim_schema` and `shared_schema` schemas, and
  mdm-service uses `mdm_schema`. Keycloak keeps its own tables in the same database.

## Before production

The Compose file is a local development stack. It publishes every port on 127.0.0.1
only, and its secrets are public dev values. A production setup still needs:

- **Secrets.** Set `POSTGRES_PASSWORD` and `KEYCLOAK_ADMIN_PASSWORD` (environment or a
  `.env` file next to the Compose file). The service-account secrets
  (`ENGINE_A_CLIENT_SECRET`, `MDM_SERVICE_CLIENT_SECRET`) must also be changed in
  Keycloak: the realm export holds the dev values.
- **Keycloak** started with `start` (not `start-dev`), a real hostname and TLS.
- **OpenSearch** with its security plugin on.
- **Only the web app and the BFF reachable from outside**, behind a reverse proxy with
  TLS. Set the BFF's `TRUST_PROXY` to match that proxy (the default trusts proxies on
  loopback and private networks; the rate limits key on the client IP it reports).
- **API docs off** (`API_DOCS_ENABLED` unset). `/actuator/metrics` needs SUPER_ADMIN;
  only `/actuator/health` and `/actuator/info` are public.
- **Tenants.** A user's tenant comes from the Keycloak user attribute `tenant_id`.
  Users cannot change it today only because they have no Keycloak account-management
  roles; granting those (or the account console) would let users pick their tenant, so
  make the attribute read-only for users first.
- **engine-b.** Until it exists, set `OUTBOX_ENGINE_B_ENABLED=false` on engine-a and
  mdm-service, or every event is queued for it and ends up DEAD (dead events are deleted
  after `OUTBOX_DEAD_RETENTION_DAYS`, 30 by default).

## Known gaps

- engine-b and integration-hub are empty, so the finance, CRM, procurement and
  reconciliation features have no backend.
- In real mode, the BFF answers 501 (not implemented) for features engine-a doesn't
  support yet: order list filters other than status, return actions, and creating orders
  from the back office.
- The documents under `docs/` are empty files.
