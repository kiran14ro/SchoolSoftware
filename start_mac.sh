#!/usr/bin/env bash
# =============================================================
#  SchoolSoftware - macOS one-click start (OFFLINE-FIRST)
#  Double-click "Start SchoolSoftware.command" or run:
#      cd <this folder> && bash start_mac.sh
#
#  No sudo. No start.bat. No internet required to start:
#  Python packages are in backend/venv_mac and frontend packages are
#  already in frontend/node_modules. Never runs pip/npm install here.
# =============================================================
set -euo pipefail

# ---------- user-space tools (no sudo) ----------
if [ -x "$HOME/.local/node/bin/npm" ]; then
    export PATH="$HOME/.local/node/bin:$PATH"
fi
if [ -x "$HOME/.homebrew/bin/brew" ]; then
    export PATH="$HOME/.homebrew/bin:$PATH"
fi
for pgbin in "$HOME"/.homebrew/opt/postgresql@*/bin; do
    [ -x "$pgbin/psql" ] && export PATH="$pgbin:$PATH" && break
done

ROOT="$(cd "$(dirname "$0")" && pwd)"
BE="$ROOT/backend"
FE="$ROOT/frontend"
PYBIN="$BE/venv_mac/bin/python"
VITE="$FE/node_modules/.bin/vite"

say() { printf '\n==> %s\n' "$*"; }
fail() { printf '\n[ERROR] %s\n' "$*" >&2; exit 1; }

say "Checking offline-ready bundle"
missing=0
if [ ! -x "$PYBIN" ]; then
    echo "  [MISSING] $PYBIN  (local Python environment)"
    missing=1
else
    echo "  [OK] Python env: $PYBIN"
fi
if [ ! -x "$VITE" ]; then
    echo "  [MISSING] $VITE  (local frontend dependencies)"
    missing=1
else
    echo "  [OK] Frontend: $VITE"
fi
if [ ! -d "$FE/node_modules/@esbuild/darwin-arm64" ] && [ ! -d "$FE/node_modules/@esbuild/darwin-x64" ]; then
    echo "  [MISSING] macOS esbuild binary in frontend/node_modules"
    missing=1
else
    echo "  [OK] macOS esbuild binary present"
fi
for c in node npm pg_isready psql curl lsof; do
    if command -v "$c" >/dev/null 2>&1; then
        echo "  [OK] $c"
    else
        echo "  [MISSING] $c"
        missing=1
    fi
done
if [ "$missing" -ne 0 ]; then
    fail "Offline bundle is incomplete. Restore venv_mac/ and frontend/node_modules/ from a working copy, then run again."
fi

# ---------- PostgreSQL ----------
if ! pg_isready -h 127.0.0.1 -p 5432 >/dev/null 2>&1; then
    say "Starting PostgreSQL (local service, no internet)"
    if command -v brew >/dev/null 2>&1; then
        brew services start postgresql@16 2>/dev/null \
            || brew services start postgresql@15 2>/dev/null \
            || brew services start postgresql@14 2>/dev/null \
            || brew services start postgresql 2>/dev/null \
            || true
    fi
    for _ in $(seq 1 25); do
        pg_isready -h 127.0.0.1 -p 5432 >/dev/null 2>&1 && break
        sleep 1
    done
fi
if ! pg_isready -h 127.0.0.1 -p 5432 >/dev/null 2>&1; then
    fail "PostgreSQL is not running on port 5432. Start it with: $(command -v brew >/dev/null 2>&1 && echo 'brew services start postgresql@16' || echo 'your local PostgreSQL service')"
fi
say "PostgreSQL is running"

# ---------- read DATABASE_URL from backend/.env ----------
read -r DB_USER DB_PASS DB_NAME DB_HOST DB_PORT < <("$PYBIN" - "$BE/.env" <<'PY'
import sys
from pathlib import Path
from urllib.parse import urlparse, unquote

value = ""
p = Path(sys.argv[1])
if p.exists():
    for line in p.read_text().splitlines():
        if line.startswith("DATABASE_URL="):
            value = line.split("=", 1)[1].strip().strip('"').strip("'")
            break
u = urlparse(value)
print(
    unquote(u.username or "postgres"),
    unquote(u.password or ""),
    unquote(u.path.lstrip("/")) or "schoolsoftware",
    u.hostname or "localhost",
    u.port or 5432,
)
PY
)
echo "  DB: $DB_USER@$DB_HOST:$DB_PORT/$DB_NAME"

# ---------- free old SchoolSoftware ports ----------
say "Freeing ports 8000 and 3001 (if an older run is still open)"
for port in 8000 3001; do
    pids="$(lsof -ti tcp:$port 2>/dev/null || true)"
    if [ -n "$pids" ]; then
        echo "  stopping old process(es) on :$port -> $pids"
        kill $pids 2>/dev/null || true
    fi
done
sleep 1

# ---------- role + database ----------
say "Ensuring role and database exist"
export PGPASSWORD="$DB_PASS"
psql -h "$DB_HOST" -p "$DB_PORT" -d postgres -v ON_ERROR_STOP=1 \
    -v db_user="$DB_USER" -v db_pass="$DB_PASS" <<'SQL' >/dev/null
SELECT format('CREATE ROLE %I WITH LOGIN SUPERUSER PASSWORD %L', :'db_user', :'db_pass')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'db_user') \gexec
SELECT format('ALTER ROLE %I WITH LOGIN SUPERUSER PASSWORD %L', :'db_user', :'db_pass') \gexec
SQL

if ! psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d postgres -tAc \
        "SELECT 1 FROM pg_database WHERE datname = '$DB_NAME'" | grep -q 1; then
    psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d postgres \
        -c "CREATE DATABASE \"$DB_NAME\" OWNER \"$DB_USER\";" >/dev/null
    echo "  [OK] database created"
else
    echo "  [OK] database already exists"
fi

# ---------- migrations + preserved logins + free AI default ----------
say "Running migrations (offline)"
cd "$BE"
export DJANGO_ENV_FILE=.env
"$PYBIN" manage.py migrate --noinput

say "Ensuring login users and free/offline AI are ready"
"$PYBIN" manage.py shell <<'PY'
from apps.accounts.models import User
from apps.ai_agent.models import AISettings

u, _ = User.objects.get_or_create(
    username="accountant",
    defaults={
        "email": "accountant@schoolsoftware.com",
        "first_name": "Account",
        "last_name": "User",
        "role": "ACCOUNTANT",
        "is_active": True,
        "is_verified": True,
    },
)
u.set_password("accountant123")
u.role, u.is_active, u.is_verified = "ACCOUNTANT", True, True
u.save()

a, _ = User.objects.get_or_create(
    username="admin",
    defaults={
        "email": "admin@school.com",
        "role": "ADMIN",
        "is_staff": True,
        "is_superuser": True,
        "is_active": True,
        "is_verified": True,
    },
)
a.set_password("admin123")
a.role, a.is_staff, a.is_superuser = "ADMIN", True, True
a.is_active, a.is_verified = True, True
a.save()

ai = AISettings.load()
if ai.provider not in ("auto", "pollinations", "ollama"):
    ai.provider = "auto"
if not ai.model or ai.model == "openai":
    ai.model = "openai-fast"
ai.is_enabled = True
ai.save()
print("  admin / admin123  and  accountant / accountant123  ready")
print(f"  AI provider: {ai.provider} (free/offline fallback enabled)")
PY

# One verified demo login per role (admin, accountant, teacher, staff,
# student, parent, librarian, receptionist).
"$PYBIN" manage.py ensure_all_logins

# ---------- start servers ----------
say "Starting backend  -> http://localhost:8000"
(cd "$BE" && "$PYBIN" manage.py runserver 0.0.0.0:8000 --noreload) >"$ROOT/backend_mac.log" 2>&1 &
BE_PID=$!

say "Starting frontend -> http://localhost:3001"
(cd "$FE" && "$VITE" --host 0.0.0.0 --port 3001) >"$ROOT/frontend_mac.log" 2>&1 &
FE_PID=$!

trap 'kill $BE_PID $FE_PID 2>/dev/null || true; echo; echo "Servers stopped."' EXIT INT TERM

# ---------- wait until both are really up ----------
say "Waiting for servers"
BE_UP=0 FE_UP=0
for _ in $(seq 1 60); do
    [ "$BE_UP" -eq 0 ] && [ "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8000/ 2>/dev/null)" != "000" ] && BE_UP=1
    [ "$FE_UP" -eq 0 ] && [ "$(curl -s -o /dev/null -w '%{http_code}' http://localhost:3001/ 2>/dev/null)" != "000" ] && FE_UP=1
    [ "$BE_UP" -eq 1 ] && [ "$FE_UP" -eq 1 ] && break
    sleep 1
done

FRONT_URL="http://localhost:3001"
if [ "$FE_UP" -eq 0 ]; then
    ALT_PORT=$(grep -oE 'http://localhost:[0-9]+' "$ROOT/frontend_mac.log" 2>/dev/null | head -1 | grep -oE '[0-9]+$' || true)
    [ -n "$ALT_PORT" ] && FRONT_URL="http://localhost:$ALT_PORT"
fi
if [ "$BE_UP" -eq 0 ]; then
    echo "  Backend log tail:"
    tail -20 "$ROOT/backend_mac.log" 2>/dev/null || true
    fail "Backend did not start on :8000"
fi

# ---------- open browser ----------
OPEN_URL="$FRONT_URL/login?fresh=1"
say "Opening browser -> $OPEN_URL"
open "$OPEN_URL" 2>/dev/null || true

echo ""
echo "============================================"
echo "  SchoolSoftware is running (offline-ready)"
echo "  Project  : $ROOT"
echo "  Frontend : $FRONT_URL/login"
echo "  Backend  : http://localhost:8000"
echo "  Login    : accountant / accountant123"
echo "             admin / admin123"
echo "  Logs     : backend_mac.log, frontend_mac.log"
echo "  Stop     : Ctrl+C"
echo "============================================"

# Keep this terminal alive. The trap above stops both servers on Ctrl+C;
# without this wait the script would exit and kill them immediately.
wait
