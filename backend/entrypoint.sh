#!/bin/sh
set -e

# Render (and most PaaS) inject PORT and expect the process to bind to it.
BIND_PORT="${PORT:-8000}"
WORKERS="${GUNICORN_WORKERS:-2}"

echo "Waiting for PostgreSQL..."
tries=0
DB_READY=0
until python -c "
import os, django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', os.environ.get('DJANGO_SETTINGS_MODULE', 'config.settings'))
django.setup()
from django.db import connection
connection.ensure_connection()
" >/dev/null 2>&1; do
    tries=$((tries + 1))
    # Render kills a deploy that has not opened a port within a few minutes.
    # A temporarily unreachable database must not turn into a 20-minute port
    # scan timeout: start the web server and let requests retry instead.
    if [ "$tries" -ge 20 ]; then
        echo "  database still unreachable - starting the web server anyway"
        break
    fi
    echo "  database not ready yet - retrying in 3s"
    sleep 3
done
[ "$tries" -lt 20 ] && DB_READY=1

if [ "$DB_READY" = "1" ]; then
    echo "Applying migrations..."
    python manage.py migrate --noinput

    # Keep every BS mirror in step with its AD date (safe + idempotent).
    echo "Syncing BS date mirrors..."
    python manage.py sync_bs_dates || echo "sync_bs_dates skipped"
else
    echo "Skipping migrations (database unavailable); they will run on the next deploy/restart."
fi

echo "Collecting static files..."
python manage.py collectstatic --noinput

echo "Starting gunicorn on 0.0.0.0:${BIND_PORT} with ${WORKERS} worker(s)..."
exec gunicorn config.wsgi:application \
    --bind "0.0.0.0:${BIND_PORT}" \
    --workers "${WORKERS}" \
    --timeout 120 \
    --access-logfile - \
    --error-logfile -
