# syntax=docker/dockerfile:1
# Build context: repository root.
FROM node:24-alpine AS build
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable
WORKDIR /repo

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/client/package.json apps/client/package.json
COPY packages/game-templates/package.json packages/game-templates/package.json
COPY packages/schemas/package.json packages/schemas/package.json
COPY packages/shared/package.json packages/shared/package.json
COPY packages/ui/package.json packages/ui/package.json
RUN --mount=type=cache,id=apollo-pnpm,target=/pnpm/store,sharing=locked \
    pnpm --filter client... install --frozen-lockfile --store-dir /pnpm/store

COPY apps/client/ apps/client/
COPY apps/api/src/empresas/tema.ts apps/api/src/empresas/tema.ts
COPY apps/worker/fixtures/ apps/worker/fixtures/
COPY packages/game-templates/ packages/game-templates/
COPY packages/schemas/ packages/schemas/
COPY packages/shared/ packages/shared/
COPY packages/ui/ packages/ui/
ARG VITE_APOLLO_DEFAULT_TENANT=
ENV VITE_APOLLO_DEFAULT_TENANT=$VITE_APOLLO_DEFAULT_TENANT
RUN pnpm --filter client... run build

FROM nginxinc/nginx-unprivileged:1.30-alpine AS runtime
COPY apps/client/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/apps/client/dist /usr/share/nginx/html
EXPOSE 8080
