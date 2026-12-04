#!/bin/sh
# Restore an exported dump into Neon (or any managed Postgres).
#
#   NEON_DATABASE_URL='postgresql://...' sh deploy/render/restore_neon.sh
#   sh deploy/render/restore_neon.sh path/to/render_export.dump 'postgresql://...'
#
# The URL must include ?sslmode=require (Neon provides it).
set -e

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
DUMP="${1:-$ROOT/backend/db_backups/render_export.dump}"
DB_URL="${2:-$NEON_DATABASE_URL}"

if [ ! -f "$DUMP" ]; then
  echo "Dump not found: $DUMP" >&2
  exit 1
fi
if [ -z "$DB_URL" ]; then
  echo "Pass the Neon connection string as the 2nd argument or NEON_DATABASE_URL." >&2
  exit 1
fi

PG_RESTORE=/Users/alex/.homebrew/opt/postgresql@16/bin/pg_restore
[ -x "$PG_RESTORE" ] || PG_RESTORE=pg_restore

DATABASE_URL="$DB_URL" "$ROOT/backend/venv_mac/bin/python" - <<'PY'
import os
from urllib.parse import urlparse
url = os.environ['DATABASE_URL']
p = urlparse(url)
print(f"Target: {p.scheme}://{p.username}@{p.hostname}:{p.port or 5432}{p.path}")
if p.hostname in {'localhost', '127.0.0.1'}:
    raise SystemExit('Refusing to restore into the local database.')
PY

echo "Restoring $DUMP ..."
"$PG_RESTORE" --no-owner --no-privileges --clean --if-exists --dbname="$DB_URL" "$DUMP" || {
  status=$?
  # pg_restore returns 1 for benign "already exists" notices when --clean is
  # used on a freshly created database.
  echo "pg_restore exited with $status; check the output above for real errors."
}

echo "Done. Render runs 'migrate' + 'sync_bs_dates' automatically on the next boot."
