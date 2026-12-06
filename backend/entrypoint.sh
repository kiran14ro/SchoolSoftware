#!/bin/sh
set -e

# Render (and most PaaS) inject PORT and expect the process to bind to it.
BIND_PORT="${PORT:-8000}"
WORKERS="${GUNICORN_WORKERS:-2}"

# Static files do not need the database, so collect them first.
echo "Collecting static files..."
python manage.py collectstatic --noinput

# Migrations must not hold the port hostage. Render fails a release whose
# container has not opened a port in time, and a sleeping Neon database can
# take a while to wake. Apply migrations in the background and serve the
# already-migrated schema meanwhile; if the database is unreachable the
# process keeps retrying instead of failing the whole deploy.
(
    tries=0
    until python manage.py migrate --noinput; do
        tries=$((tries + 1))
        if [ "$tries" -ge 60 ]; then
            echo "migrations still failing after $tries attempts - giving up"
            exit 0
        fi
        echo "  migrations failed - retrying in 5s ($tries)"
        sleep 5
    done
    # Keep every BS mirror in step with its AD date (safe + idempotent).
    echo "Syncing BS date mirrors..."
    python manage.py sync_bs_dates || echo "sync_bs_dates skipped"
) &

echo "Starting gunicorn on 0.0.0.0:${BIND_PORT} with ${WORKERS} worker(s)..."
exec gunicorn config.wsgi:application \
    --bind "0.0.0.0:${BIND_PORT}" \
    --workers "${WORKERS}" \
    --timeout 120 \
    --access-logfile - \
    --error-logfile -
