# Reel worker: Node + Chromium (headless shell via Remotion) + FFmpeg. Build context: repo root.
FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates curl bzip2 python3 python3-venv ffmpeg poppler-utils fonts-noto-core fonts-noto-color-emoji \
      libnss3 libdbus-1-3 libatk1.0-0 libatk-bridge2.0-0 libgbm1 libasound2 libxrandr2 libxkbcommon0 \
      libxfixes3 libxcomposite1 libxdamage1 libpango-1.0-0 libcairo2 libcups2 libdrm2 libxshmfence1 \
    && rm -rf /var/lib/apt/lists/*
RUN corepack enable && corepack prepare pnpm@10.28.0 --activate
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile
# Generator 2.0: Python for the sound (the voice itself comes from ElevenLabs)
RUN packages/generator2/setup.sh
# fetch Chrome and pre-bundle the video project at build time (no work at boot)
RUN cd apps/worker && ./node_modules/.bin/tsx src/prebuild.ts
ENV REMOTION_BUNDLE=/app/remotion-bundle
ENV NODE_ENV=production
CMD ["sh", "-c", "cd /app/apps/worker && exec ./node_modules/.bin/tsx src/index.ts"]
