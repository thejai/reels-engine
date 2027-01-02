# Dashboard image for Railway. Build context: repo root.
FROM node:22-slim
RUN corepack enable && corepack prepare pnpm@10.28.0 --activate
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile
ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm --filter @reels/web build
ENV NODE_ENV=production
EXPOSE 8080
CMD ["sh", "-c", "cd /app/packages/db && ./node_modules/.bin/tsx src/migrate.ts && echo migrate-done && (./node_modules/.bin/tsx src/seed.ts &) ; echo starting-web && cd /app/apps/web && exec ./node_modules/.bin/next start -H :: -p ${PORT:-8080}"]
