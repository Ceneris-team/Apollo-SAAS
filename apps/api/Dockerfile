# syntax=docker/dockerfile:1
# Build context: repository root.
FROM node:24-bookworm-slim AS base
RUN apt-get -o Acquire::Retries=3 update \
    && apt-get -o Acquire::Retries=3 install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /repo

FROM base AS manifests
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY packages/shared/package.json packages/shared/package.json
COPY packages/schemas/package.json packages/schemas/package.json

FROM manifests AS build
COPY apps/api/src/prisma/database-url.ts apps/api/src/prisma/database-url.ts
COPY apps/api/prisma.config.ts apps/api/prisma.config.ts
COPY apps/api/prisma/ apps/api/prisma/
# The install script generates Prisma using a placeholder URL, without connecting.
RUN --mount=type=cache,id=apollo-pnpm,target=/pnpm/store,sharing=locked \
    DATABASE_URL=postgresql://build:build@localhost:5432/build \
    pnpm --filter api... install --frozen-lockfile --store-dir /pnpm/store

COPY apps/api/ apps/api/
COPY packages/shared/ packages/shared/
COPY packages/schemas/ packages/schemas/
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build \
    pnpm --filter api exec prisma generate \
    && pnpm --filter api... run build

FROM build AS migrate
WORKDIR /repo/apps/api
CMD ["pnpm", "db:deploy"]

FROM build AS pdf-browser
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
RUN pnpm --filter api exec playwright install chromium

FROM manifests AS production-dependencies
RUN --mount=type=cache,id=apollo-pnpm,target=/pnpm/store,sharing=locked \
    pnpm --filter api... install --prod --frozen-lockfile --ignore-scripts --store-dir /pnpm/store

FROM base AS runtime
ENV NODE_ENV=production
ENV SOFFICE_PATH=/usr/bin/soffice
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
# ffmpeg incluye ffprobe: sin el, todo MP4 o MOV termina en Error al verificarse (DEF-256).
RUN apt-get -o Acquire::Retries=3 update \
    && apt-get -o Acquire::Retries=3 install -y --no-install-recommends \
      ffmpeg \
      libreoffice-impress \
      fonts-liberation \
      fonts-crosextra-carlito \
      fonts-crosextra-caladea \
    && ffprobe -version > /dev/null \
    && rm -rf /var/lib/apt/lists/*
COPY --from=production-dependencies /repo/node_modules /repo/node_modules
COPY --from=production-dependencies /repo/apps/api/node_modules /repo/apps/api/node_modules
COPY --from=pdf-browser /ms-playwright /ms-playwright
COPY --from=build /repo/packages/shared /repo/packages/shared
COPY --from=build /repo/packages/schemas /repo/packages/schemas
RUN node /repo/apps/api/node_modules/playwright/cli.js install-deps chromium \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /repo/apps/api
COPY --from=build /repo/apps/api/package.json ./
COPY --from=build /repo/apps/api/dist ./dist
COPY --from=build /repo/apps/api/scripts/inspeccionar-material.cjs ./scripts/
# inspeccionar-material.cjs lo requiere en tiempo de ejecucion; sin el, la
# verificacion de cada material falla con MODULE_NOT_FOUND.
COPY --from=build /repo/apps/api/scripts/inspeccion-por-partes.cjs ./scripts/
COPY --from=build /repo/apps/api/scripts/renderizar-diapositivas.mjs ./scripts/
RUN mkdir uploads && chown node:node uploads

USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]