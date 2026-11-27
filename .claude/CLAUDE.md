# nuki-saves

Social media downloader monorepo: Express v5 + BullMQ + yt-dlp + PostgreSQL backend, React 19 + Vite frontend.
Supported platforms: YouTube, YouTube Music (including playlists → ZIP), X.

## Map

| Folder | What | Entry point | Config | Dev command |
|---|---|---|---|---|
| `nuki-saves-back/` | API + BullMQ workers | `src/index.js` | `src/config/index.js` (only place reading `process.env`) | `pnpm dev` (port 3000) |
| `nuki-saves-front/` | React app | `src/main.tsx` | `src/constants.ts` (only place reading `import.meta.env`) | `pnpm dev` (port 5173) |
| `docs/` | Cross-project docs | `flow.md` | | |
| root | Docker | `docker-compose.yml`, `.env.example` | | `docker compose up --build` (port 8080) |

Key backend files:
- `src/services/ytDlpService.js`: the download engine, a custom `child_process.spawn` wrapper.
- `src/utils/logger.js`: winston logger, never use `console.log`.
- `src/jobs/` + `src/workers/`: queue definitions and workers.
- `src/db/`: raw SQL with `pg`, no ORM.

The frontend always calls `/api/*`. The Vite proxy and the nginx in `nuki-saves-front/nginx.conf` strip that prefix.

## Skills

- Work in `nuki-saves-back/`: use the `backend` skill (`.claude/skills/backend/SKILL.md`).
- Work in `nuki-saves-front/`: use the `frontend` skill (`.claude/skills/frontend/SKILL.md`).
- Changes that span both (e.g. a new API field): apply both skills, change the backend first, then `types.ts` / `api.ts` in the front.

## Keep in sync

- **New or renamed env var:**
  - backend `config/index.js`
  - backend `.env.example`
  - root `.env.example` + `docker-compose.yml`
  - the env table in `nuki-saves-back/README.md`
- **New endpoint or response field:** backend README API table, `docs/flow.md`, front `types.ts`.
- **Supported platform change:** root README, both project READMEs, `validateUrl.js`, `platformDetector.js`.

## Memory

Project memory lives in `.claude/memory/` at the repo root. Read `MEMORY.md` there before starting any task, and update it (and `files.md`) after finishing.
Never write to global Claude memory paths outside this repository.
