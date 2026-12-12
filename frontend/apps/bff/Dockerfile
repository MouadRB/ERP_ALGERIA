# Build context: frontend/ (the pnpm workspace), e.g.
#   docker build -f apps/bff/Dockerfile frontend
# npm cannot install this package on its own: it depends on @ferza/shared via workspace:*.
FROM node:20-alpine
RUN corepack enable && corepack prepare pnpm@9.0.0 --activate
WORKDIR /repo

COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
# The root postinstall hook runs scripts/postinstall.js.
COPY scripts scripts
COPY apps/bff/package.json apps/bff/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile --prod --filter @ferza/bff...

COPY packages/shared packages/shared
COPY apps/bff/src apps/bff/src

# Without this, the BFF loads .env.development, where USE_MOCK=true.
ENV NODE_ENV=production
WORKDIR /repo/apps/bff
# Unprivileged user from the base image; the app only reads its files.
USER node
EXPOSE 4000
CMD ["node", "src/index.js"]
