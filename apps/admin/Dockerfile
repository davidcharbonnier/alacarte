# syntax=docker/dockerfile:1

# Dev stage: Vite dev server with HMR (docker-compose only).
# Production deploys to Cloudflare Pages (`.github/workflows/deploy-admin.yml`) — no Docker image needed.
# Build context is the repo root (pnpm workspace).
FROM node:24-alpine
WORKDIR /app
RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/admin/package.json apps/admin/
COPY packages/tsconfig packages/tsconfig
RUN pnpm install --frozen-lockfile --ignore-scripts --filter @alacarte/admin...

COPY apps/admin apps/admin

WORKDIR /app/apps/admin
EXPOSE 3000
CMD ["pnpm", "dev"]
