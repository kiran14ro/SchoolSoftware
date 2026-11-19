# SchoolSoftware — Online Deployment Guide

This project is deployed as **one origin**: nginx serves the React build and proxies
`/api/` and `/media/` to Django. The frontend production build uses `VITE_API_URL=/api`,
so a reverse proxy is required (static-only hosting will not work).

Two supported paths:

---

## A. Docker Compose (recommended)

1. Copy the root env template and fill in real values:
   ```bash
   cp .env.example .env
   # edit .env: POSTGRES_PASSWORD, DJANGO_SECRET_KEY, ALLOWED_HOSTS, FRONTEND_URL,
   #            CORS_ALLOWED_ORIGINS, CSRF_TRUSTED_ORIGINS
   ```
   Generate a secret key with:
   ```bash
   python3 -c "from django.core.management.utils import get_random_secret_key; print(get_random_secret_key())"
   ```
   Use an alphanumeric DB password (no `#`, `@`, `/`) so the URL stays valid.

2. Build and start:
   ```bash
   docker compose up -d --build
   docker compose logs -f backend
   ```

3. Create the first admin user:
   ```bash
   docker compose exec backend python manage.py createsuperuser
   ```

4. Open `http://your-domain/`. Put TLS in front (e.g. nginx proxy manager or
   add a certbot container). Keep `SECURE_SSL_REDIRECT=False` and
   `SECURE_HSTS_SECONDS=0` until HTTPS actually works, then set them to
   `True` and `31536000` respectively in `.env` and `docker compose up -d --force-recreate backend`.

Volumes: `pgdata` (database), `redisdata`, `media_data` (uploads), `static_data`
(collected static). Backend entrypoint waits for Postgres, migrates and runs
`collectstatic`, then starts gunicorn.

---

## B. Plain VPS (Ubuntu 22.04+, no Docker)

1. Copy the project to `/var/www/schoolsoftware`.
2. Run the interactive setup script as root:
   ```bash
   sudo bash /var/www/schoolsoftware/deploy/setup_server.sh
   ```
   It installs packages, creates the DB/user, writes `backend/.env.production`,
   migrates, collects static files, builds the frontend, installs a systemd
   service for gunicorn and an nginx site. It can also run certbot for HTTPS.

3. Create the admin account when prompted (or `cd backend && source venv/bin/activate &&
   DJANGO_ENV_FILE=.env.production DJANGO_SETTINGS_MODULE=config.settings_production
   python manage.py createsuperuser`).

4. Verify:
   ```bash
   bash deploy/verify.sh https://your-domain.com
   ```

Updates: `bash deploy/deploy.sh` (pull → migrate → collectstatic → rebuild frontend → restart).

---

## Environment variables

| Variable | Where | Purpose |
|---|---|---|
| `DJANGO_SETTINGS_MODULE` | server | `config.settings_production` enables all security hardening |
| `DJANGO_ENV_FILE` | server | `.env.production` (path relative to `backend/`) |
| `SECRET_KEY` | both | long random value; production refuses insecure defaults |
| `DEBUG` | both | `False` in production |
| `ALLOWED_HOSTS` | both | your real domain(s), never `*` |
| `CORS_ALLOWED_ORIGINS` / `CSRF_TRUSTED_ORIGINS` | both | frontend origin(s) |
| `DATABASE_URL` **or** `DB_*` | both | PostgreSQL connection (`DATABASE_URL` wins) |
| `REDIS_URL` | both | Celery broker/result backend + optional shared cache |
| `USE_REDIS_CACHE` | both | `True` recommended with multiple workers |
| `GEMINI_API_KEY` | backend | optional; AI chat stays in demo mode without it |
| `OLLAMA_BASE_URL` | backend | optional local Ollama endpoint |
| `VITE_API_URL` | frontend | `/api` for single-origin; full URL only with CORS configured |

Templates: `backend/.env.example` (local dev), `backend/.env.production.example`, `.env.example` (docker-compose).

---

## What was fixed for production

- `config/settings_production.py`: HTTPS redirect, HSTS, secure cookies, strict
  CORS/CSRF, WhiteNoise hashed static files; refuses weak SECRET_KEY / wildcard hosts.
- `config/settings.py`: `DATABASE_URL` support, env-file selection, configurable
  Redis/Celery, token blacklist app, no hardcoded URLs.
- Token refresh: added `/api/auth/token/refresh/` (frontend used it; backend only had `/auth/refresh/`).
- Parent dashboard: real `/api/portal/dashboard/` data instead of randomized mock data.
- Login quick-login buttons and JWT-in-URL auto-login are development-only (stripped from production build).
- AI providers: removed fake `key=demo` calls and hardcoded demo API key.
- `dist/` must be rebuilt from current source (`npm ci && npm run build`) — the
  checked-in build was stale. Docker/VPS scripts do this automatically.

## Operations

- **Health check:** `GET /health/` returns `{"status":"ok"}` (no auth). Docker's
  healthcheck uses it; monitoring tools should too.
- **Logs (VPS):** gunicorn logs go to journald — `journalctl -u schoolsoftware -f`.
- **Backups:** app-generated dumps now live in the **private** `BACKUP_ROOT/backups`
  directory (default `backend/db_backups/backups`), never in the public `/media`
  tree. nginx explicitly denies `/media/backups/`. For scheduled backups install
  `deploy/cron.example` (daily `dumpdata` with 30-day retention) via `crontab -e`.

## Before you go live (manual, important)

1. Replace **all** default passwords (`admin/admin123`, `accountant/accountant123`,
   etc.) — `LOGIN_CREDENTIALS.txt` lists them. Delete/rotate the seeded demo users.
2. Remove `LOGIN_CREDENTIALS.txt` and `DBConection.txt` from the server/public repo.
3. Put the **real project root** under git (the old `SchoolSoftware/` subfolder
   held only an empty initial commit). `.gitignore` now excludes secrets, venvs,
   `node_modules`, `dist`, media and collected static files.
4. Add TLS, restrict SSH/firewall, and set up automated `pg_dump` backups.
