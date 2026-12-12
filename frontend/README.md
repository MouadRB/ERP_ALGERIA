# Ferza ERP Frontend

This repository contains the ERP frontend and supporting packages following the provided architecture.

## Install and run

```bash
corepack enable
pnpm install
cp apps/web/.env.local.example apps/web/.env.local   # mock mode by default
pnpm dev                                             # web on :3000, BFF on :4000
```

To run against the real backend (Keycloak and the engines), see the root README.md.

## Structure

- `apps/web`: Next.js 14 App Router frontend
- `apps/bff`: Node.js/Express BFF: checks Keycloak tokens, forwards them to the engines, and serves mock data in mock mode
- `packages/shared`: Shared types, constants, and utilities

## Adding New Modules

1. Create a new module under `apps/web/modules/{module}` with `components/`, `hooks/`, and `index.ts`.
2. Add routes under `apps/web/app/[locale]/(app)/{module}` with `page.tsx` and `loading.tsx`.
3. Add translation keys under `apps/web/messages/{locale}/{module}.json`.
4. Create hooks that use mock data until the backend is ready.
