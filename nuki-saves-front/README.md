# Nuki Saves — Frontend

Web interface for [Nuki Saves](../README.md). It uses the REST API from [`nuki-saves-back`](../nuki-saves-back/README.md).

<img width="0" height="0" alt="56as4d6asd" src="https://github.com/user-attachments/assets/11526a92-0471-4f22-9d51-6ebfc0954a44" />

## Stack

| | |
|---|---|
| Framework | React 19 + Vite |
| Language | TypeScript |
| Routing | React Router 7 (`/welcome`, `/app`) |
| Styles | Water.css + custom CSS |
| Global state | Zustand (with `persist`, to resume downloads after a page refresh) |
| Anti-abuse | Google reCAPTCHA v2 (`react-google-recaptcha`) |

## Supported platforms

### Single download (`mode: single`)

| Platform | Video | Audio |
|---|---|---|
| YouTube | ✓ | ✓ |
| YouTube Music | ✓ | ✓ |
| X (Twitter) | ✓ | ✓ |

### Playlist / album (`mode: multiple`) → ZIP

- YouTube playlists
- YouTube Music playlists and albums

## Download options

| Option | Applies to | Values |
|---|---|---|
| Resolution | Video (single) | Best / 4K / 1080p / 720p / 480p / 360p |
| Video format | Video (single) | Auto / MP4 / WebM / MKV |
| Audio only | Single and multiple | MP3 / AAC / FLAC / Opus / WAV |
| Audio quality | Audio only | Best (0) → Low (9) |

## Features

- URL input and a Download button. The button is enabled once the reCAPTCHA is solved.
- Automatic job status polling: every 4 s for single downloads, every 60 s for playlists.
- Polling resumes after a page refresh. The `jobId` is kept in `localStorage` through Zustand, under the key `smedia_job`.
- Thumbnail preview and a video/audio player when the job completes.
- Direct download button for the resulting file.
- Job cancellation while in progress (`DELETE /download/:jobId`).
- Clear error messages for 400, 404, 409 and 429 responses.

## How it talks to the API

Every request goes to the relative base `API_BASE = '/api'` (`src/constants.ts`), so the app has no API host built in.

- **Development:** the Vite proxy (`vite.config.ts`) forwards `/api/*` to `VITE_API_URL` and strips the prefix.
- **Docker / production:** nginx does the same (`nginx.conf`: `location /api/` → `proxy_pass http://backend:3000/`).

## Environment variables

| Variable | When it's read | Description |
|---|---|---|
| `VITE_API_URL` | dev server only | Target of the `/api` proxy. Default `http://localhost:3000` |
| `VITE_RECAPTCHA_SITE_KEY` | build time | reCAPTCHA v2 site key. **Required**: without it the form can't be submitted |

For local testing you can use Google's public test site key, `6LeIxAcTAAAAAJcZVRqyHh1Ux6HRDBLCiSR3fpdt`, together with the matching test secret on the backend (see the root `.env.example`).

## Development

```bash
cp .env.example .env
pnpm install
pnpm dev
```

The frontend runs at `http://localhost:5173`. The backend must allow that origin for CORS:

```env
FRONTEND_ORIGIN=http://localhost:5173
```

| Script | Purpose |
|---|---|
| `pnpm dev` | Vite dev server with the `/api` proxy |
| `pnpm build` | Type-check (`tsc -b`) and production build into `dist/` |
| `pnpm lint` | ESLint |
| `pnpm preview` | Serve the build locally (no `/api` proxy) |

## Docker

The `Dockerfile` has two stages:

1. Builds the app with pnpm. `VITE_RECAPTCHA_SITE_KEY` is passed as a build arg.
2. Serves `dist/` with `nginx:alpine`.

`nginx.conf` adds the SPA fallback and proxies `/api/` to `http://backend:3000/`. It's meant to run from the root [`docker-compose.yml`](../docker-compose.yml):

```bash
# from the repo root
docker compose up --build      # http://localhost:8080
```

## Project structure

```
src/
  main.tsx                  # Router: / → /welcome, /welcome, /app
  App.tsx                   # Download screen (form, captcha, result, player)
  App.css / index.css       # Styles
  constants.ts              # API_BASE, POLL_INTERVAL, select options, defaults
  types.ts                  # All shared types (DownloadMode, Phase, API responses…)
  pages/
    WelcomePage.tsx         # Landing page
  components/
    Loader.tsx              # Loading indicator
  services/
    api.ts                  # Typed fetch functions (postDownload, getStatus, deleteDownload)
  hooks/
    useDownloadJob.ts       # Job lifecycle: submit, polling, cancel, reset
    useDownloadOptions.ts   # Form options state + buildBody()
    useCaptcha.ts           # reCAPTCHA token state, auto-reset when a job ends
    useBlobUrl.ts           # Turns a remote URL into a blob URL (image preview)
  store/
    jobStore.ts             # Persisted Zustand store: jobId + mode
  utils/
    getFileType.ts          # File type detection by extension
```
