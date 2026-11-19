#!/usr/bin/env bash
# Scheduled logical backup (run from cron). Stores dumps in the PRIVATE
# BACKUP_ROOT/backups directory - never under the public /media tree.
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/schoolsoftware}"
BACKUP_DIR="$APP_DIR/backend/db_backups/backups"
RETENTION_DAYS="${RETENTION_DAYS:-30}"
mkdir -p "$BACKUP_DIR"

cd "$APP_DIR/backend"
source venv/bin/activate
export DJANGO_ENV_FILE=.env.production
export DJANGO_SETTINGS_MODULE=config.settings_production

STAMP=$(date +%Y%m%d_%H%M%S)
python manage.py dumpdata --indent 2 \
    --exclude contenttypes --exclude auth.Permission \
    -o "$BACKUP_DIR/scheduled_${STAMP}.json"

find "$BACKUP_DIR" -type f -mtime "+$RETENTION_DAYS" -delete
echo "$(date -Is) backup ok: scheduled_${STAMP}.json"
