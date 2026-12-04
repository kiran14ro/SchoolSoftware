#!/bin/sh
# Export the local PostgreSQL database in a form that restores cleanly into
# Neon / Render Postgres. Run from anywhere; output defaults to
# backend/db_backups/render_export.dump.
set -e

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
ENV_FILE="$ROOT/backend/.env"
OUT="${1:-$ROOT/backend/db_backups/render_export.dump}"

if [ ! -f "$ENV_FILE" ]; then
  echo "Missing $ENV_FILE" >&2
  exit 1
fi

DB_URL=$(python3 - "$ENV_FILE" <<'PY'
import sys
from pathlib import Path
for line in Path(sys.argv[1]).read_text().splitlines():
    line = line.strip()
    if line.startswith('DATABASE_URL='):
        value = line.split('=', 1)[1].strip().strip('"').strip("'")
        print(value)
        break
PY
)

if [ -z "$DB_URL" ]; then
  echo "DATABASE_URL not found in $ENV_FILE" >&2
  exit 1
fi

PG_DUMP=/Users/alex/.homebrew/opt/postgresql@16/bin/pg_dump
[ -x "$PG_DUMP" ] || PG_DUMP=pg_dump

mkdir -p "$(dirname "$OUT")"
echo "Dumping local database..."
"$PG_DUMP" --no-owner --no-privileges --format=custom --file="$OUT" "$DB_URL"
echo "Wrote $OUT ($(du -h "$OUT" | awk '{print $1}'))"
