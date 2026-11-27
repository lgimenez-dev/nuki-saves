# Nuki Saves

<p align="center">
  <img src="https://img.shields.io/badge/Node.js-5FA04E?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js">
  <img src="https://img.shields.io/badge/Express_5-000000?style=for-the-badge&logo=express&logoColor=white" alt="Express 5">
  <img src="https://img.shields.io/badge/BullMQ-DC382D?style=for-the-badge" alt="BullMQ">
  <img src="https://img.shields.io/badge/Redis-DC382D?style=for-the-badge&logo=redis&logoColor=white" alt="Redis">
  <img src="https://img.shields.io/badge/PostgreSQL-336791?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL">
  <img src="https://img.shields.io/badge/yt--dlp-EFDB43?style=for-the-badge&logoColor=black" alt="yt-dlp">
  <img src="https://img.shields.io/badge/FFmpeg-007808?style=for-the-badge&logo=ffmpeg&logoColor=white" alt="FFmpeg">
  <br>
  <img src="https://img.shields.io/badge/React_19-61DAFB?style=for-the-badge&logo=react&logoColor=black" alt="React 19">
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite">
  <img src="https://img.shields.io/badge/Zustand-443E38?style=for-the-badge" alt="Zustand">
  <img src="https://img.shields.io/badge/nginx-009639?style=for-the-badge&logo=nginx&logoColor=white" alt="nginx">
  <img src="https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white" alt="Docker">
  <img src="https://img.shields.io/badge/pnpm-F69220?style=for-the-badge&logo=pnpm&logoColor=white" alt="pnpm">
</p>

Self-hosted web app for downloading videos and audio from social media. You paste a link, pick the quality or audio format, and the server downloads it in the background with [yt-dlp](https://github.com/yt-dlp/yt-dlp). The browser polls for progress and gets a preview and a download button when the file is ready.

This repository has the two halves of the project:

| Folder | What it is | Stack |
|---|---|---|
| [`nuki-saves-back/`](nuki-saves-back/README.md) | REST API + background download workers | Node.js (ESM), Express 5, BullMQ/Redis, PostgreSQL, yt-dlp |
| [`nuki-saves-front/`](nuki-saves-front/README.md) | Web interface | React 19, TypeScript, Vite, Zustand |

## Scope

### Supported platforms

| Platform | Single video | Audio only | Playlist → ZIP |
|---|:---:|:---:|:---:|
| YouTube | ✓ | ✓ | ✓ |
| YouTube Music | ✓ | ✓ | ✓ (albums / playlists) |
| X (Twitter) | ✓ | ✓ | — |

Other sites are not supported for now.

### Features

- **Single download:**
  - Resolution: best, 4K, 1080p, 720p, 480p or 360p.
  - Container: MP4, WebM or MKV.
  - Audio only: MP3, AAC, FLAC, Opus or WAV, with a quality setting.
- **Playlist mode:** downloads every entry, embeds metadata and cover art, and packs everything into a single ZIP.
- **Asynchronous jobs:**
  - The API returns a `jobId` right away and the work happens in a queue.
  - The UI polls, can cancel a running job, and picks up the job again after a page refresh.
- **Preview:** thumbnail plus video/audio player before downloading.
- **Temporary storage:** files are deleted automatically after `MAX_FILE_AGE_MINS`.
- **Abuse protection:**
  - Per-IP rate limiting, daily download cap and cooldown.
  - Domain allowlist.
  - Google reCAPTCHA v2.
- **Logging:** every request is stored in PostgreSQL (platform, status, size, processing time, error).
- **Queue dashboard:** Bull Board at `/admin/queues`, on by default in development and opt-in in production (`BULL_BOARD_ENABLED`).

### Out of scope / known limitations

- No user accounts: everything is anonymous and limited per IP.
- Bull Board has **no authentication**, so it is off in production unless `BULL_BOARD_ENABLED=true`. Only enable it on a private interface.
- From some IPs (datacenters, shared/CGNAT IPv4), YouTube may ask to *"confirm you're not a bot"*. The workaround is a cookies file exported from a logged-in browser session (`YT_DLP_COOKIES_PATH`, see the [backend README](nuki-saves-back/README.md#environment-variables)).
- yt-dlp has to be kept up to date. Sites change often and old versions break.

## Architecture

<p align="center">
  <img src="docs/architecture-light.png" alt="Architecture: Browser → Vite proxy / nginx → Express API → PostgreSQL and BullMQ (Redis) → download worker → yt-dlp + ffmpeg → temp storage, served back through GET /status and GET /files; a cleanup worker deletes old files every 5 minutes">
</p>

The full request lifecycle is in [docs/flow.md](docs/flow.md).

## Quick start with Docker

Requirements: Docker with Compose v2.

```bash
git clone https://github.com/lgimenez-dev/nuki-saves.git
cd nuki-saves
cp .env.example .env        # defaults work out of the box for local use
docker compose up --build
```

| URL | What |
|---|---|
| http://localhost:8080 | Web app |
| http://localhost:3000/admin/queues | Bull Board, only if `BULL_BOARD_ENABLED=true` in `.env` (bound to localhost) |
| http://localhost:3000/health | API health check |

- The backend runs the database migrations on every start.
- `.env.example` ships Google's public reCAPTCHA **test keys**, which always pass. Replace them before exposing the app.
- Update yt-dlp (sites break old versions): `docker compose build --no-cache backend`.
- Reset the database and Redis: `docker compose down -v`.
- If YouTube downloads work with `pnpm dev` but fail in Docker with a bot error, your public IPv4 is probably flagged while IPv6 works: containers only reach the internet over IPv4 by default. Check with `yt-dlp -4 --simulate <url>` on the host. The fix is a cookies file (uncomment the `cookies.txt` lines in `docker-compose.yml`) or running the backend without Docker.

## Running locally without Docker

You need Node.js + pnpm, PostgreSQL, Redis, yt-dlp and ffmpeg installed on the machine. Each project has its own setup guide:

1. [Backend setup](nuki-saves-back/README.md#running-locally): database, `.env`, migrations, `pnpm dev` (port 3000).
2. [Frontend setup](nuki-saves-front/README.md#development): `pnpm dev` (port 5173, proxies `/api` to the backend).

## Documentation

| Doc | Content |
|---|---|
| [docs/flow.md](docs/flow.md) | Request → queue → worker → file lifecycle, playlist mode, database schema |

## Repository layout

```
.
├── docker-compose.yml   # postgres + redis + backend + frontend
├── .env.example         # variables for docker compose
├── docs/                # cross-project documentation
├── .claude/             # Claude Code config: CLAUDE.md, backend/frontend skills, project memory
├── nuki-saves-back/     # API + workers
└── nuki-saves-front/    # React app
```

## Disclaimer

Nuki Saves is meant for downloading content you have the right to download. You are responsible for following each platform's terms of service and copyright law.
