# Nuki Saves — Backend

REST API and background workers for [Nuki Saves](../README.md). Users submit a URL (YouTube, YouTube Music, X). The server downloads the media with `yt-dlp` in a job queue. The client polls for the result and fetches the file once it's ready.

## Scope

- Accepts a URL plus download options, detects the platform, and queues a download job. The HTTP request only returns a `jobId`.
- Single mode downloads one video/audio file. Playlist mode (`mode: "multiple"`) downloads every entry and returns a ZIP.
- Every request is logged to PostgreSQL (status, platform, file size, processing time, errors).
- Downloaded files are served temporarily and cleaned up automatically after a configurable age.
- Basic abuse protection:
  - per-IP rate limiting, a daily download cap and a cooldown;
  - a URL allowlist;
  - Google reCAPTCHA v2.

See [docs/flow.md](../docs/flow.md) for the detailed request/worker flow and the database schema.

## Stack & key dependencies

- **Express v5** (ESM): HTTP server
- **BullMQ** (+ Redis via `ioredis`): background job queue for downloads and scheduled cleanup
- **yt-dlp**: download engine, run with `child_process.spawn` (no shell)
- **ffmpeg**: used by yt-dlp to merge streams, extract audio and embed thumbnails
- **PostgreSQL** (`pg`, raw SQL, no ORM): request/download logging
- **@bull-board**: third-party queue monitoring dashboard at `/admin/queues`, development only by default
- **express-rate-limit** / **rate-limiter-flexible**: rate limiting (the latter backed by Redis)
- **helmet**, **cors**: HTTP hardening
- **winston**: logging to the console and `public/logs/`
- **fs-extra**, **archiver**, **uuid**: file handling, ZIPs for playlists, unique filenames

## API

All routes are mounted at the root. The frontend calls them under `/api/...`, and a proxy strips that prefix: the Vite dev proxy, or the frontend's nginx in Docker. Any reverse proxy in front of the backend must do the same, e.g. nginx `location /api/ { proxy_pass http://localhost:3000/; }` (the trailing slash is what strips the prefix).

| Method | Path | Description |
|---|---|---|
| `GET` | `/health` | `{ status: "ok" }` |
| `POST` | `/download` | Queue a download. Returns `202 { jobId, status: "queued" }` |
| `GET` | `/status/:jobId` | Job state. Once completed: `downloadUrl` (+ `thumbnailUrl`) |
| `DELETE` | `/download/:jobId` | Cancel a waiting or running job (`409` if already finished) |
| `GET` | `/files/:filename` | Download a file from `public/temp/` |
| `GET` | `/admin/queues` | Bull Board UI (**no auth**). Only mounted when `BULL_BOARD_ENABLED` resolves to true |

`POST /download` body:

```jsonc
{
  "url": "https://www.youtube.com/watch?v=...",   // required, must be on the allowlist
  "mode": "single",                                // "single" | "multiple" (playlist → ZIP)
  "resolution": "1080",                            // 2160 | 1080 | 720 | 480 | 360
  "videoFormat": "mp4",                            // mp4 | webm | mkv
  "audioOnly": false,
  "audioFormat": "mp3",                            // mp3 | aac | flac | opus | wav
  "audioQuality": 0,                               // 0 (best) … 9
  "writeThumbnail": true,
  "captchaToken": "..."                            // required when RECAPTCHA_ENABLED=true
}
```

Middleware chain on `POST /download`, in order: `basicLimiter` → `validateUrl` → `verifyRecaptcha` → `advancedDownloadLimiter` → `downloadController.submit`.

## Requirements

- Node.js 20+ and [pnpm](https://pnpm.io/) (`pnpm@10.12.1`, via `corepack enable`)
- PostgreSQL, with the database already created
- Redis (used by BullMQ and the download rate limiters)
- `yt-dlp` and `ffmpeg` available on the system

Or skip all of the above and use [Docker](#docker).

## Running locally

```bash
# 1. Install dependencies
pnpm install

# 2. Create the database
psql -c "CREATE DATABASE social_downloader;"

# 3. Configure environment variables
cp .env.example .env
# edit .env with your PG/Redis credentials

# 4. Run migrations
pnpm migrate

# 5. Start the app (http://localhost:3000)
pnpm dev
```

### Scripts

| Script | Command | Purpose |
|---|---|---|
| `pnpm dev` | `nodemon src/index.js` | Start the app in watch mode |
| `pnpm start` | `node src/index.js` | Start the app |
| `pnpm migrate` | `node src/db/migrate.js` | Run database migrations (idempotent) |
| `pnpm clean:temp` | empties `public/temp` | Clear all temporary downloaded files |

### Extra system dependencies (Linux)

```bash
# Redis — Fedora
sudo dnf install redis -y && sudo systemctl enable --now redis

# Redis — Ubuntu/Debian
sudo apt update && sudo apt install redis-server -y && sudo systemctl enable --now redis-server

# ffmpeg — Fedora (RPM Fusion) / Ubuntu/Debian
sudo dnf install ffmpeg -y
sudo apt install ffmpeg -y

# yt-dlp (any distro): always install from GitHub Releases
sudo curl -L https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp -o /usr/local/bin/yt-dlp
sudo chmod +x /usr/local/bin/yt-dlp
```

Check with `yt-dlp --version`. Update it from time to time with `sudo yt-dlp -U`.

## Environment variables

All variables are read in `src/config/index.js`, the only file that touches `process.env`.

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | HTTP port |
| `NODE_ENV` | `development` | `production` lowers the log level to `info` |
| `FRONTEND_ORIGIN` | `http://localhost:5173` | Allowed CORS origin |
| `TRUST_PROXY` | unset | Express `trust proxy` value (e.g. `1`) when running behind a reverse proxy, so rate limits and logs see the real client IP instead of the proxy's. Set it to the number of proxy hops (`1` in Docker Compose). Never set it if the backend is directly reachable, since clients could spoof `X-Forwarded-For` |
| `BULL_BOARD_ENABLED` | on in dev, off in production | `true`/`false` to mount Bull Board at `/admin/queues` regardless of `NODE_ENV`. It has no auth, so never enable it on a public interface |
| `REDIS_HOST` / `REDIS_PORT` / `REDIS_PASSWORD` | `localhost` / `6379` / — | Redis connection |
| `PG_HOST` / `PG_PORT` / `PG_DATABASE` / `PG_USER` / `PG_PASSWORD` | `localhost` / `5432` / `social_downloader` / `postgres` / — | PostgreSQL connection |
| `YT_DLP_PATH` | `yt-dlp` | yt-dlp binary |
| `YT_DLP_COOKIES_PATH` | unset | Netscape cookies file passed as `--cookies`, for when YouTube asks to *"confirm you're not a bot"*. Export it from a browser session (ideally a secondary account) and treat it as a secret: never commit it, restrict its permissions, re-export it when the cookies expire |
| `MAX_FILE_AGE_MINS` | `60` | Age after which temp files are deleted |
| `RATE_LIMIT_WINDOW_MS` / `RATE_LIMIT_MAX` | `900000` / `100` | General per-IP rate limit |
| `DOWNLOAD_PER_DAY_LIMIT` | `10` | Downloads per IP (see note in `rateLimiter.js`: `duration: 0` means the counter never expires) |
| `DOWNLOAD_COOLDOWN_SECS` | `10` | Minimum seconds between downloads per IP |
| `RECAPTCHA_ENABLED` | `false` | `true` to require a valid reCAPTCHA v2 token |
| `RECAPTCHA_SECRET_KEY` | — | reCAPTCHA secret key |

## Project structure

```
src/
  index.js                  # Express setup, Bull Board, imports workers, schedules cleanup
  config/index.js           # All env vars (single source of truth)
  routes/index.js           # Route → middleware → controller wiring
  controllers/
    healthController.js     # GET /health
    downloadController.js   # submit, status, cancel, serveFile
  middleware/
    validateUrl.js          # Hostname allowlist
    recaptcha.js            # reCAPTCHA v2 verification (skipped if disabled)
    rateLimiter.js          # basicLimiter + advancedDownloadLimiter (daily cap + cooldown)
  services/
    ytDlpService.js         # downloadMedia / downloadPlaylist / getMediaInfo / cancelDownload
    queueService.js         # BullMQ queues + Redis connection
    logService.js           # download_logs inserts/updates
  workers/
    downloadWorker.js       # Runs downloads, updates the log row
    cleanupWorker.js        # Deletes old files in public/temp
  jobs/scheduleJobs.js      # Repeating cleanup job (every 5 min)
  db/
    index.js                # pg Pool
    migrate.js              # Runs migrations/*.sql
    migrations/
  utils/
    logger.js               # winston
    platformDetector.js     # URL → platform name
public/
  temp/                     # Downloaded files (git-ignored, auto-cleaned)
  logs/                     # error.log, combined.log (git-ignored)
```

> The URL allowlist (`validateUrl.js`) and `platformDetector.js` still contain entries for TikTok, Instagram and Facebook from early development. Those platforms are **not supported or tested**. Only YouTube, YouTube Music and X are.

## Docker

`Dockerfile` builds a `node:22-bookworm-slim` image that includes:

- `ffmpeg` and `python3`;
- the latest `yt-dlp` release, fetched at build time;
- production dependencies only.

`docker-entrypoint.sh` runs `node src/db/migrate.js` and then starts the server as the unprivileged `node` user, with `WORKDIR /app` (so `./public/temp` resolves correctly).

It's meant to run through the root [`docker-compose.yml`](../docker-compose.yml), which provides PostgreSQL and Redis:

```bash
# from the repo root
docker compose up --build backend      # backend + postgres + redis
docker compose build --no-cache backend  # pull a newer yt-dlp
```

## Further reading

- [docs/flow.md](../docs/flow.md): request/worker lifecycle and database schema
