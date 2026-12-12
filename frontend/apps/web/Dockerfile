# Build context: frontend/ (the pnpm workspace), e.g.
#   docker build -f apps/web/Dockerfile frontend
FROM node:20-alpine AS build
RUN corepack enable && corepack prepare pnpm@9.0.0 --activate
WORKDIR /repo

# Dependencies first, so source changes reuse this layer.
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
# The root postinstall hook runs scripts/postinstall.js.
COPY scripts scripts
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile --filter @ferza/web...

COPY packages/shared packages/shared
COPY apps/web apps/web

# NEXT_PUBLIC_* values are inlined into the browser bundle at build time,
# so they are build arguments, not runtime environment.
ARG NEXT_PUBLIC_USE_MOCK=false
ARG NEXT_PUBLIC_BFF_BASE_URL=http://localhost:4000
ARG NEXT_PUBLIC_KEYCLOAK_ISSUER=http://localhost:8180/realms/ferza
ARG NEXT_PUBLIC_KEYCLOAK_CLIENT_ID=ferza-web
ENV NEXT_PUBLIC_USE_MOCK=$NEXT_PUBLIC_USE_MOCK \
    NEXT_PUBLIC_BFF_BASE_URL=$NEXT_PUBLIC_BFF_BASE_URL \
    NEXT_PUBLIC_KEYCLOAK_ISSUER=$NEXT_PUBLIC_KEYCLOAK_ISSUER \
    NEXT_PUBLIC_KEYCLOAK_CLIENT_ID=$NEXT_PUBLIC_KEYCLOAK_CLIENT_ID \
    NEXT_TELEMETRY_DISABLED=1
RUN pnpm --filter @ferza/web build

ENV NODE_ENV=production
WORKDIR /repo/apps/web
EXPOSE 3000
CMD ["node_modules/.bin/next", "start", "-p", "3000"]
