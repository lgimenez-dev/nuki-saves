# Nuki Saves Backend

REST API and background workers for [Nuki Saves](../README.md). Users submit a URL (YouTube, YouTube Music, X). The server downloads the media with `yt-dlp` in a job queue. The client polls for the result and fetches the file once it's ready.

How a request flows through the queue and workers, and the database schema, are in [docs/flow.md](../docs/flow.md). Setup with and without Docker is in [docs/running-locally.md](../docs/running-locally.md).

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
| `POST` | `/download` | Queue a download (URL + options). Returns `202 { jobId, status: "queued" }` |
| `GET` | `/status/:jobId` | Job state. Once completed: `downloadUrl` (+ `thumbnailUrl`) |
| `DELETE` | `/download/:jobId` | Cancel a waiting or running job (`409` if already finished) |
| `GET` | `/files/:filename` | Download a file from `public/temp/` |
| `GET` | `/admin/queues` | Bull Board UI (**no auth**). Only mounted when `BULL_BOARD_ENABLED` resolves to true |

## Scripts

| Script | Command | Purpose |
|---|---|---|
| `pnpm dev` | `nodemon src/index.js` | Start the app in watch mode |
| `pnpm start` | `node src/index.js` | Start the app |
| `pnpm migrate` | `node src/db/migrate.js` | Run database migrations (idempotent) |
| `pnpm clean:temp` | empties `public/temp` | Clear all temporary downloaded files |

## Environment variables

All variables are read in `src/config/index.js`.

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | HTTP port |
| `NODE_ENV` | `development` | `production` lowers the log level to `info` |
| `FRONTEND_ORIGIN` | `http://localhost:5173` | Allowed CORS origin |
| `TRUST_PROXY` | unset | Number of reverse proxy hops (`1` in Docker Compose), so rate limits see the real client IP. Leave it unset if the backend is directly reachable |
| `BULL_BOARD_ENABLED` | on in dev, off in production | `true`/`false` to override the default. Never enable it on a public interface |
| `REDIS_HOST` / `REDIS_PORT` / `REDIS_PASSWORD` | `localhost` / `6379` / — | Redis connection |
| `PG_HOST` / `PG_PORT` / `PG_DATABASE` / `PG_USER` / `PG_PASSWORD` | `localhost` / `5432` / `social_downloader` / `postgres` / — | PostgreSQL connection |
| `YT_DLP_PATH` | `yt-dlp` | yt-dlp binary |
| `YT_DLP_COOKIES_PATH` | unset | Cookies file for YouTube's bot check, see [troubleshooting](../docs/running-locally.md#troubleshooting). Treat it as a secret |
| `MAX_FILE_AGE_MINS` | `60` | Age after which temp files are deleted |
| `RATE_LIMIT_WINDOW_MS` / `RATE_LIMIT_MAX` | `900000` / `100` | General per-IP rate limit |
| `DOWNLOAD_PER_DAY_LIMIT` | `10` | Downloads per IP. The counter never expires (`duration: 0` in `rateLimiter.js`) |
| `DOWNLOAD_COOLDOWN_SECS` | `10` | Minimum seconds between downloads per IP |
| `RECAPTCHA_ENABLED` | `false` | `true` to require a valid reCAPTCHA v2 token |
| `RECAPTCHA_SECRET_KEY` | — | reCAPTCHA secret key |

## Project structure

```
📁 src/
├── 📄 index.js                              # Express setup, Bull Board, imports workers, schedules cleanup
├── 📁 config/
│   └── 📄 index.js                          # All env vars (single source of truth)
├── 📁 routes/
│   └── 📄 index.js                          # Route → middleware → controller wiring
├── 📁 controllers/
│   ├── 📄 healthController.js               # GET /health
│   └── 📄 downloadController.js             # submit, status, cancel, serveFile
├── 📁 middleware/
│   ├── 📄 validateUrl.js                    # Hostname allowlist
│   ├── 📄 recaptcha.js                      # reCAPTCHA v2 verification (skipped if disabled)
│   └── 📄 rateLimiter.js                    # basicLimiter + advancedDownloadLimiter (daily cap + cooldown)
├── 📁 services/
│   ├── 📄 ytDlpService.js                   # downloadMedia / downloadPlaylist / getMediaInfo / cancelDownload
│   ├── 📄 queueService.js                   # BullMQ queues + Redis connection
│   └── 📄 logService.js                     # download_logs inserts/updates
├── 📁 workers/
│   ├── 📄 downloadWorker.js                 # Runs downloads, updates the log row
│   └── 📄 cleanupWorker.js                  # Deletes old files in public/temp
├── 📁 jobs/
│   └── 📄 scheduleJobs.js                   # Repeating cleanup job (every 5 min)
├── 📁 db/
│   ├── 📄 index.js                          # pg Pool
│   ├── 📄 migrate.js                        # Runs migrations/*.sql
│   └── 📁 migrations/
│       └── 📄 001_create_download_logs.sql  # download_logs table
└── 📁 utils/
    ├── 📄 logger.js                         # winston
    └── 📄 platformDetector.js               # URL → platform name
📁 public/
├── 📁 temp/                                 # Downloaded files (git-ignored, auto-cleaned)
└── 📁 logs/                                 # error.log, combined.log (git-ignored)
```
