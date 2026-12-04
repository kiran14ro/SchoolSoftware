#!/bin/sh
set -e

# Render (and most PaaS) inject PORT and expect the process to bind to it.
BIND_PORT="${PORT:-8000}"
WORKERS="${GUNICORN_WORKERS:-2}"

echo "Waiting for PostgreSQL..."
until python -c "
import os, django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', os.environ.get('DJANGO_SETTINGS_MODULE', 'config.settings'))
django.setup()
from django.db import connection
connection.ensure_connection()
" >/dev/null 2>&1; do
    echo "  database not ready yet - retrying in 2s"
    sleep 2
done

echo "Applying migrations..."
python manage.py migrate --noinput

echo "Collecting static files..."
python manage.py collectstatic --noinput

# Keep every BS mirror in step with its AD date (safe + idempotent).
python manage.py sync_bs_dates || echo "sync_bs_dates skipped"

echo "Starting gunicorn on 0.0.0.0:${BIND_PORT} with ${WORKERS} worker(s)..."
exec gunicorn config.wsgi:application \
    --bind "0.0.0.0:${BIND_PORT}" \
    --workers "${WORKERS}" \
    --timeout 120 \
    --access-logfile - \
    --error-logfile -
