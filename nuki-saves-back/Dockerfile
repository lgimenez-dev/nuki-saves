FROM node:22-bookworm-slim

# python3 runs the yt-dlp zipapp, ffmpeg handles audio extraction / stream merging / thumbnail embedding
RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 ffmpeg ca-certificates curl \
    && curl -fsSL https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp -o /usr/local/bin/yt-dlp \
    && chmod +x /usr/local/bin/yt-dlp \
    && apt-get purge -y curl && apt-get autoremove -y \
    && rm -rf /var/lib/apt/lists/*

RUN corepack enable

# Paths like ./public/temp and public/logs are resolved against the cwd
WORKDIR /app

COPY package.json pnpm-lock.yaml ./
RUN pnpm install --prod --frozen-lockfile

COPY src ./src
COPY docker-entrypoint.sh ./
RUN mkdir -p public/temp public/logs && chown -R node:node /app && chmod +x docker-entrypoint.sh

USER node
ENV NODE_ENV=production
EXPOSE 3000

ENTRYPOINT ["./docker-entrypoint.sh"]
