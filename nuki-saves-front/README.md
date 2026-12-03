# Nuki Saves Frontend

Web interface for [Nuki Saves](../README.md). It uses the REST API from [`nuki-saves-back`](../nuki-saves-back/README.md). What the app does is in [docs/features.md](../docs/features.md), and setup with and without Docker in [docs/running-locally.md](../docs/running-locally.md).

![Download screen: URL input, mode, resolution and format selectors, reCAPTCHA and Search button](../docs/screenshot.png)

## Stack

| | |
|---|---|
| Framework | React 19 + Vite |
| Language | TypeScript |
| Routing | React Router 7 (`/welcome`, `/app`) |
| Styles | Water.css + custom CSS |
| Global state | Zustand (with `persist`, to resume downloads after a page refresh) |
| Anti-abuse | Google reCAPTCHA v2 (`react-google-recaptcha`) |

## Features

- URL input and a Search button. The button is enabled once the reCAPTCHA is solved.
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

## Scripts

| Script | Purpose |
|---|---|
| `pnpm dev` | Vite dev server with the `/api` proxy (`http://localhost:5173`) |
| `pnpm build` | Type-check (`tsc -b`) and production build into `dist/` |
| `pnpm lint` | ESLint |
| `pnpm preview` | Serve the build locally (no `/api` proxy) |

## Project structure

```
📁 src/
├── 📄 main.tsx                   # Router: / → /welcome, /welcome, /app
├── 📄 App.tsx                    # Download screen (form, captcha, result, player)
├── 📄 App.css                    # Download screen styles
├── 📄 index.css                  # Global styles
├── 📄 constants.ts               # API_BASE, POLL_INTERVAL, select options, defaults
├── 📄 types.ts                   # All shared types (DownloadMode, Phase, API responses…)
├── 📁 pages/
│   ├── 📄 WelcomePage.tsx        # Landing page
│   └── 📄 WelcomePage.css
├── 📁 components/
│   ├── 📄 Loader.tsx             # Loading indicator
│   └── 📄 Loader.css
├── 📁 services/
│   └── 📄 api.ts                 # Typed fetch functions (postDownload, getStatus, deleteDownload)
├── 📁 hooks/
│   ├── 📄 useDownloadJob.ts      # Job lifecycle: submit, polling, cancel, reset
│   ├── 📄 useDownloadOptions.ts  # Form options state + buildBody()
│   ├── 📄 useCaptcha.ts          # reCAPTCHA token state, auto-reset when a job ends
│   └── 📄 useBlobUrl.ts          # Turns a remote URL into a blob URL (image preview)
├── 📁 store/
│   └── 📄 jobStore.ts            # Persisted Zustand store: jobId + mode
├── 📁 utils/
│   └── 📄 getFileType.ts         # File type detection by extension
└── 📁 assets/                    # SVG images
```
