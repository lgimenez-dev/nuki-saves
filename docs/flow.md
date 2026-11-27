# Request flow & database

How a download travels through the system, and the PostgreSQL schema. Paths are relative to `nuki-saves-back/`.

## How a download works

The frontend submits a URL and immediately receives a `jobId`. In the browser every call goes to `/api/...`; the Vite dev proxy (or nginx in Docker/production) strips `/api` before forwarding to Express, which mounts its routes at the root. The download happens in the background — the frontend polls a status endpoint until the job finishes and then fetches the file's download URL.

### 1. Initial request

```
POST /download
Body: { "url": "https://youtu.be/...", "mode": "single", "resolution": "1080", "audioOnly": false, "writeThumbnail": true, "captchaToken": "..." }
```

**Middleware chain (in order):**

| Middleware | File | Purpose |
|---|---|---|
| `basicLimiter` | `middleware/rateLimiter.js` | General per-IP rate limit |
| `validateUrl` | `middleware/validateUrl.js` | Checks the domain against the allowlist |
| `verifyRecaptcha` | `middleware/recaptcha.js` | Validates the Google reCAPTCHA v2 token (only if `RECAPTCHA_ENABLED=true`) |
| `advancedDownloadLimiter` | `middleware/rateLimiter.js` | Daily per-IP limit + cooldown between downloads |

If any middleware fails, the request is rejected before reaching the controller.

### 2. Controller — `submit`

**File:** `src/controllers/downloadController.js`

1. Extracts `url`, `mode` and the download options (`audioOnly`, `audioFormat`, `audioQuality`, `resolution`, `videoFormat`, `format`, `writeThumbnail`) from the body.
2. Detects the platform (`youtube` for YouTube / YouTube Music, `twitter` for X) with `utils/platformDetector.js`.
3. Generates a UUID as `jobId`.
4. Inserts a record into PostgreSQL with status `processing` via `logService.createDownloadLog()`.
5. Adds a job to the BullMQ queue (`downloadQueue`) with payload `{ url, options, logId }`, using the `jobId` as the job ID. `mode: "multiple"` sets `options.playlist = true`.
6. **Responds immediately** with `202 Accepted`:
   ```json
   { "jobId": "uuid", "status": "queued" }
   ```
   The download hasn't happened yet — it's processed in the background.

### 3. Worker — background processing

**File:** `src/workers/downloadWorker.js`

BullMQ dispatches the job to the worker, which runs independently of the HTTP request cycle.

1. Receives the payload `{ url, options, logId }`.
2. Calls `ytDlpService.downloadMedia(url, options)` — or `downloadPlaylist()` when `options.playlist` is set (see [Playlist mode](#playlist-mode)).

**Inside `ytDlpService.downloadMedia`** (`src/services/ytDlpService.js`):

1. Generates a new UUID for the output filename.
2. Builds the yt-dlp args:
   ```
   yt-dlp --no-playlist --quiet --js-runtimes node --output public/temp/<uuid>.%(ext)s \
          [--format ...] [--merge-output-format mp4] [--extract-audio --audio-format mp3 --audio-quality 0] \
          [--write-thumbnail --convert-thumbnails jpg] [--cookies <file>] <url>
   ```
3. Spawns yt-dlp as a child process with `child_process.spawn` (no shell — protects against command injection).
4. yt-dlp downloads the file to `public/temp/<uuid>.<ext>`.
5. When the process exits with code 0, scans `public/temp/` with `fs.readdir` to find the file starting with the UUID.
6. Returns `{ filePath, thumbnailPath }` (`thumbnailPath` is only set when `writeThumbnail` was requested).

3. The worker calls `logService.updateDownloadLog()` with status `success` (or `failed`), the file size and the processing time.

### 4. Frontend polling

```
GET /status/:jobId
```

**File:** `src/controllers/downloadController.js` — `status` method

The frontend polls until it gets a terminal status (every 4 s in single mode, every 60 s in playlist mode). A job can be cancelled while in progress with `DELETE /download/:jobId` (kills the yt-dlp process and removes partial files; `409` if it already finished).

| BullMQ status | Response |
|---|---|
| `waiting` / `active` / … | `{ jobId, status: "<state>" }` |
| `completed` | `{ jobId, status: "completed", downloadUrl: "/files/<filename>", thumbnailUrl? }` |
| `failed` | `{ jobId, status: "failed", error: "..." }` |

### 5. File download

```
GET /files/<filename>
```

Express serves the file from `public/temp/` via `res.download()` (`path.basename` prevents path traversal).

### 6. Automatic cleanup

**File:** `src/workers/cleanupWorker.js`
**Schedule:** `src/jobs/scheduleJobs.js` — every 5 minutes

A repeating BullMQ job (`cleanupQueue`) deletes files in `public/temp/` older than `MAX_FILE_AGE_MINS` (default: 60 minutes).

### Playlist mode

With `mode: "multiple"` (YouTube / YouTube Music playlists), `downloadPlaylist()`:

1. Downloads every entry into `public/temp/<uuid>/` named `%(playlist_index)s - %(title)s.%(ext)s`, with `--embed-metadata --embed-thumbnail` (ffmpeg required).
2. Zips the folder with `archiver` (no compression) into `public/temp/<uuid>.zip` and deletes the folder.
3. Returns `{ filePath: <zip> }`, so the worker and status endpoint treat it like a single file. `writeThumbnail` is ignored in this mode.

### Simplified diagram

```
Frontend
  │
  ├─ POST /download ──────────────────────────────────────────────┐
  │     └─ middleware chain                                        │
  │     └─ controller: creates PG log + enqueues BullMQ job        │
  │     └─ 202 { jobId } ←─────────────────────────────────────── ┘
  │
  ├─ GET /status/:jobId (polling)          Worker (background)
  │     └─ queries BullMQ                   └─ downloadMedia()
  │                                           └─ spawn yt-dlp
  │                                           └─ file → public/temp/
  │                                           └─ updateLog PG
  │
  └─ GET /files/:filename
        └─ res.download() from public/temp/
```

### Format options

The frontend sends high-level options (`resolution`, `videoFormat`, `audioOnly`, `audioFormat`, `audioQuality`), which are validated against allowlists in `ytDlpService.js` before being turned into yt-dlp flags. A raw `format` field, if present, is passed as `--format` and takes precedence over `resolution`:

```json
{ "url": "...", "format": "bestvideo[ext=mp4]+bestaudio/best[ext=mp4]" }
{ "url": "...", "audioOnly": true }
```

---

## Database (PostgreSQL)

### Requirements

- PostgreSQL running locally (or on a server)
- The database created before running migrations

> With Docker, PostgreSQL runs in the `postgres` service and migrations run automatically on backend start — skip these steps.

### 1. Create the database

```sql
CREATE DATABASE social_downloader;
```

### 2. Configure environment variables

```env
PG_HOST=localhost
PG_PORT=5432
PG_DATABASE=social_downloader
PG_USER=postgres
PG_PASSWORD=your_password
```

### 3. Run migrations

```bash
pnpm migrate
```

This creates the `download_logs` table with its indexes in the configured database.

### Schema

```sql
CREATE TABLE download_logs (
    id               SERIAL PRIMARY KEY,
    timestamp        TIMESTAMPTZ DEFAULT NOW(),
    ip_address       TEXT NOT NULL,
    user_agent       TEXT,
    requested_url    TEXT NOT NULL,
    platform         TEXT NOT NULL,   -- youtube, twitter (X)
    media_type       TEXT,            -- currently unused
    status           TEXT NOT NULL,   -- processing, success, failed
    file_size        INTEGER,         -- bytes
    processing_time  INTEGER,         -- milliseconds
    job_id           TEXT,
    error_message    TEXT
);
```

Each row corresponds to one `/download` request. `status` starts as `processing` when the job is enqueued and is updated to `success` or `failed` once the worker finishes.
