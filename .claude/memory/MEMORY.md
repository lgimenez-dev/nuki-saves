# Nuki Saves — Project Memory

Monorepo: `nuki-saves-back/` (API + workers) and `nuki-saves-front/` (React). Backend paths below are relative to `nuki-saves-back/`.

## Stack
- Node.js ESM (`"type": "module"`) — always `import`/`export`
- Express v5 | pnpm | BullMQ + Redis | PostgreSQL | yt-dlp | Winston

## Project Structure
```
src/
  index.js                          # App entry: middleware, Bull Board, workers, scheduleJobs
  config/index.js                   # All env vars — only place that reads process.env
  routes/index.js                   # GET /health, POST /download, GET /status/:jobId, DELETE /download/:jobId, GET /files/:filename
  controllers/healthController.js    # check → GET /health
  controllers/downloadController.js # submit (enqueue + log), status (query BullMQ), serveFile
  services/
    ytDlpService.js                 # downloadMedia(), getMediaInfo() via child_process.spawn
    queueService.js                 # downloadQueue, cleanupQueue, connection
    logService.js                   # createDownloadLog(), updateDownloadLog() — PostgreSQL
  workers/
    downloadWorker.js               # Procesa descargas, actualiza log
    cleanupWorker.js                # Borra archivos viejos de public/temp
  jobs/
    scheduleJobs.js                 # Cleanup repeating job cada 5 min
  middleware/                       # SINGULAR — no 'middlewares'
    validateUrl.js                  # Allowlist de dominios permitidos
    recaptcha.js                    # Google reCAPTCHA v2 (skip si RECAPTCHA_ENABLED != 'true')
    rateLimiter.js                  # basicLimiter + advancedDownloadLimiter (daily + cooldown)
  db/
    index.js                        # pg Pool
    migrate.js                      # Script de migración (pnpm migrate)
    migrations/001_create_download_logs.sql
  utils/
    logger.js                       # Winston — siempre usar esto, nunca console.log
    platformDetector.js             # detectPlatform(url) → youtube|twitter (tiktok/instagram/facebook: legacy, sin soporte)
public/
  logs/                             # error.log, combined.log
  temp/                             # Archivos descargados (auto-limpieza)
```

## Key Config (.env)
- PORT, NODE_ENV, FRONTEND_ORIGIN
- TRUST_PROXY (default: unset — número de hops; en docker-compose = 1 porque nginx del front hace de proxy)
- REDIS_HOST, REDIS_PORT, REDIS_PASSWORD
- PG_HOST, PG_PORT, PG_DATABASE, PG_USER, PG_PASSWORD
- YT_DLP_PATH (default: yt-dlp)
- YT_DLP_COOKIES_PATH (default: null — si está seteada, agrega --cookies a downloadMedia/downloadPlaylist/getMediaInfo)
- MAX_FILE_AGE_MINS (default: 60)
- RATE_LIMIT_WINDOW_MS, RATE_LIMIT_MAX, DOWNLOAD_PER_DAY_LIMIT, DOWNLOAD_COOLDOWN_SECS
- RECAPTCHA_ENABLED, RECAPTCHA_SECRET_KEY

## Request Flow
POST /download → basicLimiter → validateUrl → verifyRecaptcha → advancedDownloadLimiter → submit
  → createDownloadLog (processing) → downloadQueue.add({ url, options, logId }, { jobId })
Worker → downloadMedia() → updateDownloadLog (success/failed)
GET /status/:jobId → job.getState() → if completed: { downloadUrl: /files/<filename> }
GET /files/:filename → res.download() from public/temp/

## Decisions & Patterns
- yt-dlp spawned via child_process.spawn con shell: false (sin riesgo de inyección)
- Output filename usa UUID para evitar colisiones
- ALLOWED_OPTIONS set en ytDlpService protege contra flag injection
- ALLOWED_AUDIO_FORMATS y ALLOWED_RESOLUTIONS en ytDlpService validan valores antes de pasarlos a yt-dlp
- Workers importados como side-effects en index.js
- Bull Board en /admin/queues (sin auth): solo se monta si config.bullBoardEnabled — BULL_BOARD_ENABLED=true/false, default on en dev y off en production (2026-11-26)
- downloadMedia() retorna { filePath, thumbnailPath } — thumbnailPath es undefined si writeThumbnail no fue pedido
- Thumbnail detectado por extensión de imagen (.jpg/.jpeg/.webp/.png) en el readdir post-descarga
- status endpoint incluye thumbnailUrl solo si thumbnailPath está presente en job.returnvalue
- downloadPlaylist() retorna { filePath: zipPath } — misma forma que downloadMedia para que el worker no distinga
- mode: "multiple" en el body de POST /download activa playlist mode; cualquier otro valor usa single
- Playlist: yt-dlp descarga a subdir UUID, se zipea con archiver (level 0), subdir se elimina, queda solo el .zip
- writeThumbnail se ignora silenciosamente en modo playlist
- --restrict-filenames en playlist mode para evitar caracteres problemáticos en nombres de archivo
- YT_DLP_COOKIES_PATH opcional: workaround para "Sign in to confirm you're not a bot" de YouTube en VPS (IP de datacenter). Notas personales en docs/youtube-bot-detection.md (local, en .gitignore, no referenciarlo)

## Frontend (nuki-saves-front/)
- React 19 + TS + Vite, Zustand persist (key `smedia_job`), react-router (/welcome, /app)
- Todas las llamadas a `API_BASE = '/api'`; el proxy de Vite / nginx pela el prefijo
- El form exige token de reCAPTCHA siempre (botón deshabilitado sin token) → hace falta VITE_RECAPTCHA_SITE_KEY (build-time)

## Docker (2026-11-26)
- `docker-compose.yml` en la raíz: postgres, redis, backend (init: true, 127.0.0.1:3000), frontend nginx (8080)
- Backend image: node:22-bookworm-slim + python3 + ffmpeg + yt-dlp latest; entrypoint corre migrate y luego index.js; WORKDIR /app
- `.env.example` raíz usa las test keys públicas de reCAPTCHA de Google para que funcione out-of-the-box
- Gotcha: si la IPv4 pública está flaggeada por YouTube (CGNAT), en el host anda (IPv6) pero en contenedores falla con "not a bot" → cookies o correr sin Docker

## Docs / README (2026-11-27)
- README raíz: badges shields.io (for-the-badge) del stack en sección `## Technologies` (debajo de la descripción) + diagrama `docs/architecture-light.png` en "How it works". Sin secciones "Repository layout" ni "Documentation" ni tabla de carpetas (quitadas 2026-12-02)
- Si cambia la arquitectura: editar `docs/architecture-light.html` (SVG a mano) y regenerar el PNG (ver files.md)
- Estilo preferido por el usuario: bordes rectos, colores planos de marca por producto, endpoints en recuadro azul outline con texto gris bold
- README raíz: Instagram y TikTok listados como "🔜 Coming soon" en Supported platforms (solo doc, sin soporte en código) (2026-12-02)
- README raíz: sección Features es solo una lista de nombres; el detalle vive en `docs/features.md` (mantener ambos en sync) (2026-12-02)
- Instrucciones de setup centralizadas en `docs/running-locally.md`; README raíz solo tiene quick start Docker + link; back/front README no repiten pasos de instalación (2026-12-02)
- README back: conciso — intro con links a flow.md y running-locally.md (una vez), Stack, API (solo tabla de endpoints, sin body de POST /download), Scripts, Env vars, Project structure. Sin Scope, Docker ni Further reading (2026-12-02)
- README front: intro (links a features.md + running-locally.md) + screenshot, Stack, Features (detalles propios del front), How it talks to the API, Env vars, Scripts, Project structure. Sin Supported platforms, Download options ni Docker (2026-12-02)
- Project structure en ambos README: árbol ASCII con box-drawing (├── └── │), 📁 carpetas / 📄 archivos, comentarios `#` alineados. El usuario lo prefiere a imágenes JPEG (2026-12-02)
- Gotcha: `.env.example` del back/front no traen las test keys de reCAPTCHA (back RECAPTCHA_ENABLED=true con placeholder) → la guía indica qué completar

## Scripts
- `pnpm dev` — nodemon
- `pnpm migrate` — corre migraciones PostgreSQL

## Phase Status
- Phase 1 (MVP): COMPLETO
- Phase 2 (Seguridad): COMPLETO
- Phase 3 (Frontend): COMPLETO (nuki-saves-front)
- Phase 4 (Features avanzadas): PENDIENTE
- Phase 5 (Producción): EN CURSO — Docker Compose listo (2026-11-26)

## Decisiones pendientes
- ApiResponse/Result pattern para JSON estandarizado (discutido, diferido)

## Ver también
- `.claude/memory/files.md` — tabla de archivos con descripción
- `docs/` — flow.md (deploy.md y youtube-bot-detection.md son notas personales del VPS: existen local pero están en .gitignore, no referenciarlos)
