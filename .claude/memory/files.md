# Archivos del proyecto

Rutas relativas a `nuki-saves-back/` salvo que se indique.

## Phase 1 + Phase 2

| Archivo | Qué hace |
|---|---|
| `src/db/index.js` | pg Pool |
| `src/db/migrate.js` | Script de migración |
| `src/db/migrations/001_create_download_logs.sql` | Schema PostgreSQL |
| `src/services/queueService.js` | `downloadQueue` + `cleanupQueue` + `connection` |
| `src/services/logService.js` | `createDownloadLog` / `updateDownloadLog` |
| `src/workers/downloadWorker.js` | Procesa descargas, actualiza log con file_size y processing_time |
| `src/workers/cleanupWorker.js` | Borra archivos viejos en `public/temp` |
| `src/jobs/scheduleJobs.js` | Programa cleanup cada 5 min al startup |
| `src/middleware/validateUrl.js` | Allowlist de dominios |
| `src/middleware/rateLimiter.js` | Rate limit global + daily limit por IP + cooldown |
| `src/middleware/recaptcha.js` | Verificación reCAPTCHA v2 |
| `src/services/ytDlpService.js` | downloadMedia / downloadPlaylist / getMediaInfo / cancelDownload |
| `src/utils/platformDetector.js` | Detecta plataforma desde URL |
| `src/controllers/healthController.js` | `check` → responde `{ status: 'ok' }` |
| `src/controllers/downloadController.js` | `submit`, `status`, `cancel`, `serveFile` |

## Docker / repo

| Archivo | Qué hace |
|---|---|
| `Dockerfile` | Imagen backend (node 22 + ffmpeg + yt-dlp) |
| `docker-entrypoint.sh` | Corre migraciones y arranca el server |
| `../nuki-saves-front/Dockerfile` | Build Vite + nginx |
| `../nuki-saves-front/nginx.conf` | SPA fallback + proxy `/api/` → `backend:3000/` |
| `../docker-compose.yml` | postgres + redis + backend + frontend |
| `../docs/features.md` | Desglose de cada feature; el README raíz solo lista los nombres y linkea acá (2026-12-02) |
| `../docs/running-locally.md` | Guía única para correr con/sin Docker: claves a completar en cada .env (test keys reCAPTCHA), deps de sistema, comandos útiles, troubleshooting. Los 3 README solo linkean acá (2026-12-02) |
| `../docs/*.md` | flow (deploy.md y youtube-bot-detection.md: locales, ignorados) |
| `../docs/architecture-light.html` + `.png` | Diagrama de arquitectura usado en el README raíz (fondo blanco, colores de marca, 4:3). El PNG se genera con Edge headless: `msedge --headless=new --force-device-scale-factor=2 --window-size=1272,954 --screenshot=...` |
| `../docs/architecture.html` + `.png` | Variante oscura (paleta water.css) del mismo diagrama, no usada en el README |
