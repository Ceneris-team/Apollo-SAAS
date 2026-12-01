FROM node:22-alpine

WORKDIR /app

RUN apk add --no-cache openssl && corepack enable

COPY . .

RUN pnpm install --frozen-lockfile
RUN pnpm --filter @apollo/shared build && pnpm --filter api build

ENV NODE_ENV=production
WORKDIR /app/apps/api
EXPOSE 3000

CMD ["sh", "-c", "pnpm exec prisma migrate deploy && node dist/main.js"]
