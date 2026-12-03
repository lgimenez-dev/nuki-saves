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

# Nuki Saves

Self-hosted web app for downloading videos and audio from social media. You paste a link, pick the quality or audio format, and the server downloads it in the background with [yt-dlp](https://github.com/yt-dlp/yt-dlp). The browser polls for progress and gets a preview and a download button when the file is ready.

## How it works

<p align="center">
  <img src="docs/architecture-light.png" alt="Architecture: Browser → Vite proxy / nginx → Express API → PostgreSQL and BullMQ (Redis) → download worker → yt-dlp + ffmpeg → temp storage, served back through GET /status and GET /files; a cleanup worker deletes old files every 5 minutes">
</p>

The full request lifecycle is in [docs/flow.md](docs/flow.md).

### Supported platforms

| Platform | Single video | Audio only | Playlist → ZIP |
|---|:---:|:---:|:---:|
| YouTube | ✓ | ✓ | ✓ |
| YouTube Music | ✓ | ✓ | ✓ (albums / playlists) |
| X (Twitter) | ✓ | ✓ | — |
| Instagram | Coming soon | | |
| TikTok | Coming soon | | |


### Features

- Single download
- Playlist mode
- Asynchronous jobs
- Preview
- Temporary storage
- Abuse protection
- Logging
- Queue dashboard

Details for each one in [docs/features.md](docs/features.md).

## Running locally

Quick start with Docker:

```bash
git clone https://github.com/lgimenez-dev/nuki-saves.git
cd nuki-saves
cp .env.example .env
docker compose up --build    # http://localhost:8080
```

The full guide, with and without Docker, the keys to fill in and troubleshooting, is in [docs/running-locally.md](docs/running-locally.md).

### Out of scope / known limitations

- No user accounts: everything is anonymous and limited per IP.
- Bull Board has **no authentication**, so it is off in production unless `BULL_BOARD_ENABLED=true`. Only enable it on a private interface.
- From some IPs (datacenters, shared/CGNAT IPv4), YouTube may ask to *"confirm you're not a bot"*. The workaround is a cookies file exported from a logged-in browser session (`YT_DLP_COOKIES_PATH`, see [troubleshooting](docs/running-locally.md#troubleshooting)).
- yt-dlp has to be kept up to date. Sites change often and old versions break.

## Disclaimer

Nuki Saves is meant for downloading content you have the right to download. You are responsible for following each platform's terms of service and copyright law.
