# Build context: frontend/ (the pnpm workspace), e.g.
#   docker build -f apps/web/Dockerfile frontend
FROM node:20-alpine AS build
RUN corepack enable && corepack prepare pnpm@9.0.0 --activate
WORKDIR /repo

# Dependencies first, so source changes reuse this layer.
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
# The root postinstall hook runs scripts/postinstall.js.
COPY scripts scripts
# xlsx comes from this tarball (pinned by hash in the lockfile), not from a CDN.
COPY vendor vendor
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

# Runtime: only Next.js's standalone server (the files it actually uses), not the
# workspace's node_modules. Runs as the unprivileged "node" user.
FROM node:20-alpine AS runtime
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
WORKDIR /app
COPY --from=build --chown=node:node /repo/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=node:node /repo/apps/web/public ./apps/web/public
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
