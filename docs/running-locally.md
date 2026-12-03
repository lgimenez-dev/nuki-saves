# Running locally

There are two ways to run Nuki Saves on your machine:

- **[With Docker](#with-docker):** one command starts everything (PostgreSQL, Redis, backend and frontend). Recommended if you just want to use the app.
- **[Without Docker](#without-docker):** you install the services yourself and run the backend and frontend in dev mode with hot reload. Recommended for development.

## With Docker

### Requirements

- Docker with Compose v2.

### Steps

```bash
git clone https://github.com/lgimenez-dev/nuki-saves.git
cd nuki-saves
cp .env.example .env
docker compose up --build
```

| URL | What |
|---|---|
| http://localhost:8080 | Web app |
| http://localhost:3000/health | API health check |
| http://localhost:3000/admin/queues | Bull Board, only if `BULL_BOARD_ENABLED=true` |

Port 3000 is bound to `127.0.0.1` only, so the API and Bull Board are not reachable from other machines.

### Keys to fill in `.env`

The root `.env.example` works as is for local use. These are the values worth reviewing:

| Variable | Value for local use | Notes |
|---|---|---|
| `PG_PASSWORD` | anything, e.g. `change_me` | PostgreSQL only reads it the first time it creates the volume. If you change it later, reset the volume with `docker compose down -v`. |
| `RECAPTCHA_SECRET_KEY` | `6LeIxAcTAAAAAGG-vFI1TnRWxMZNFuojJ4WifJWe` | Google's public **test** secret key (already set). |
| `VITE_RECAPTCHA_SITE_KEY` | `6LeIxAcTAAAAAJcZVRqyHh1Ux6HRDBLCiSR3fpdt` | Google's public **test** site key (already set). It's baked in at build time, so rebuild after changing it. |
| `FRONTEND_ORIGIN` | `http://localhost:8080` | Must match the URL you open in the browser (CORS). Change it if you change `FRONTEND_PORT`. |

The test keys always pass and show a warning banner on the captcha. Replace them with real keys before exposing the app.

### What runs in each container

| Service | Image | Notes |
|---|---|---|
| `postgres` | `postgres:16-alpine` | Data in the `pgdata` volume |
| `redis` | `redis:7-alpine` | Data in the `redisdata` volume |
| `backend` | `node:22-bookworm-slim` + `python3`, `ffmpeg`, latest `yt-dlp` | Runs the database migrations on every start, then the server as the unprivileged `node` user |
| `frontend` | build with pnpm, served by `nginx:alpine` | nginx serves the SPA and proxies `/api/` to `http://backend:3000/` |

### Useful commands

```bash
docker compose logs -f backend            # follow the backend logs
docker compose up --build backend         # backend + postgres + redis only
docker compose build --no-cache backend   # pull a newer yt-dlp (sites break old versions)
docker compose down                       # stop everything
docker compose down -v                    # stop and delete the database and Redis data
```

## Without Docker

### Requirements

- Node.js 20+ and [pnpm](https://pnpm.io/) `10.12.1` (run `corepack enable` and the right version is picked from `package.json`)
- PostgreSQL
- Redis
- `yt-dlp` and `ffmpeg`

Installing the system dependencies on Linux:

```bash
# Redis: Fedora
sudo dnf install redis -y && sudo systemctl enable --now redis

# Redis: Ubuntu/Debian
sudo apt update && sudo apt install redis-server -y && sudo systemctl enable --now redis-server

# ffmpeg: Fedora (needs RPM Fusion) / Ubuntu/Debian
sudo dnf install ffmpeg -y
sudo apt install ffmpeg -y

# yt-dlp (any distro): always install from GitHub Releases, distro packages are usually outdated
sudo curl -L https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp -o /usr/local/bin/yt-dlp
sudo chmod +x /usr/local/bin/yt-dlp
```

Check with `yt-dlp --version` and update it from time to time with `sudo yt-dlp -U`.

### 1. Backend

```bash
cd nuki-saves-back
pnpm install
psql -c "CREATE DATABASE social_downloader;"
cp .env.example .env      # then fill in the keys below
pnpm migrate
pnpm dev                  # http://localhost:3000
```

Keys to fill in `nuki-saves-back/.env`:

| Variable | Value for local use | Notes |
|---|---|---|
| `PG_USER` / `PG_PASSWORD` | your PostgreSQL credentials | The example has `YOUR_PASSWORD_HERE` as a placeholder. |
| `RECAPTCHA_SECRET_KEY` | `6LeIxAcTAAAAAGG-vFI1TnRWxMZNFuojJ4WifJWe` | Google's public **test** secret key. The example has `YOUR_SECRET_KEY_HERE`, which fails every captcha. |
| `FRONTEND_ORIGIN` | `http://localhost:5173` | Already set. Must match the frontend dev server URL (CORS). |

The rest of the variables have working defaults. The full list is in the [backend README](../nuki-saves-back/README.md#environment-variables).

### 2. Frontend

In another terminal:

```bash
cd nuki-saves-front
pnpm install
cp .env.example .env      # then fill in the key below
pnpm dev                  # http://localhost:5173
```

Keys to fill in `nuki-saves-front/.env`:

| Variable | Value for local use | Notes |
|---|---|---|
| `VITE_RECAPTCHA_SITE_KEY` | `6LeIxAcTAAAAAJcZVRqyHh1Ux6HRDBLCiSR3fpdt` | Google's public **test** site key. It's empty in the example, and without it the form can't be submitted. |
| `VITE_API_URL` | `http://localhost:3000` | Already set. Target of the Vite `/api` proxy. |

The site key and the secret key have to be a matching pair: both test keys, or both from the same real reCAPTCHA site.

### 3. Check that it works

1. `curl http://localhost:3000/health` returns `{"status":"ok"}`.
2. Open http://localhost:5173, solve the captcha and download a YouTube video.
3. Bull Board is at http://localhost:3000/admin/queues (on by default in development).

## Troubleshooting

| Problem | Cause and fix |
|---|---|
| YouTube fails with *"Sign in to confirm you're not a bot"* | YouTube flags some IPs (datacenters, shared/CGNAT IPv4). Use a Netscape cookies file exported from a logged-in browser session, ideally a secondary account: set `YT_DLP_COOKIES_PATH` without Docker, or uncomment the `cookies.txt` lines in `docker-compose.yml`. Treat the file as a secret and never commit it. |
| Works with `pnpm dev` but fails in Docker with the bot error | Your public IPv4 is probably flagged while IPv6 works, and containers only reach the internet over IPv4 by default. Check with `yt-dlp -4 --simulate <url>` on the host. Fix it with cookies or run the backend without Docker. |
| Downloads that used to work start failing | yt-dlp is outdated. Run `sudo yt-dlp -U`, or `docker compose build --no-cache backend` in Docker. |
| The Download button stays disabled | The captcha isn't solved or `VITE_RECAPTCHA_SITE_KEY` is empty. In Docker, rebuild the frontend after changing it. |
| Every download fails the captcha check | The backend's `RECAPTCHA_SECRET_KEY` doesn't match the frontend's site key. |
| CORS errors in the browser console | `FRONTEND_ORIGIN` doesn't match the URL you opened (`http://localhost:5173` without Docker, `http://localhost:8080` with Docker). |
| `429 Too Many Requests` | You hit the cooldown or the daily cap. For local testing, lower `DOWNLOAD_COOLDOWN_SECS` or raise `DOWNLOAD_PER_DAY_LIMIT` in `.env`. Since `rateLimiter.js` uses `duration: 0`, the daily counter never expires: flush it from Redis or restart Redis with fresh data. |
