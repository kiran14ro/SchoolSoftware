#!/bin/zsh
# Start the SchoolSoftware backend + a public Cloudflare tunnel so the Android
# app works from mobile data, another Wi-Fi, or anywhere with internet.
# Backend and tunnel run as launchd services (KeepAlive), so they survive
# shell sessions and restarts.
#
# Run:  ./start_mobile_access.sh          -> starts/verifies services, prints URL
#       ./start_mobile_access.sh --build-apk  -> also bakes URL into a new APK
#       ./start_mobile_access.sh --stop       -> stop both services

set -e
ROOT="$(cd "$(dirname "$0")" && pwd)"
LOG_DIR="$ROOT/logs"
mkdir -p "$LOG_DIR"
UID_N=$(id -u)
BACKEND_PLIST="$HOME/Library/LaunchAgents/np.schoolsoftware.backend.plist"
TUNNEL_PLIST="$HOME/Library/LaunchAgents/np.schoolsoftware.tunnel.plist"
SKIP_RESTART=0
USE_SAVED_URL=0
for arg in "$@"; do
  case "$arg" in
    --rebuild-only) SKIP_RESTART=1 ;;
    --use-saved-url) USE_SAVED_URL=1; SKIP_RESTART=1 ;;
  esac
done

echo "==> Database (PostgreSQL)"
PG_READY=/Users/alex/.homebrew/opt/postgresql@16/bin/pg_isready
if ! "$PG_READY" -h 127.0.0.1 -p 5432 >/dev/null 2>&1; then
  rm -f /Users/alex/.homebrew/var/postgresql@16/postmaster.pid
  /Users/alex/.homebrew/bin/brew services start postgresql@16 >/dev/null 2>&1 || true
  for i in {1..20}; do
    "$PG_READY" -h 127.0.0.1 -p 5432 >/dev/null 2>&1 && break
    sleep 1
  done
fi
"$PG_READY" -h 127.0.0.1 -p 5432 >/dev/null 2>&1 && echo "    ready" || echo "    WARNING: database not reachable"

if [ "$1" = "--stop" ]; then
  launchctl bootout gui/$UID_N/np.schoolsoftware.tunnel 2>/dev/null || true
  launchctl bootout gui/$UID_N/np.schoolsoftware.backend 2>/dev/null || true
  pkill -f "qr@a.pinggy.io" 2>/dev/null || true
  echo "Services stopped."
  exit 0
fi

echo "==> Backend service (0.0.0.0:8000, ALLOWED_HOSTS=*)"
if ! launchctl list | grep -q "np.schoolsoftware.backend"; then
  launchctl bootstrap gui/$UID_N "$BACKEND_PLIST"
else
  echo "    already running"
fi

echo "==> Tunnel service"
if [ $SKIP_RESTART -eq 0 ]; then
  echo "    restarting for a fresh URL"
  : > "$LOG_DIR/cloudflared.err.log"
  launchctl kickstart -k gui/$UID_N/np.schoolsoftware.tunnel
else
  echo "    using current URL (no restart)"
fi

if [ $USE_SAVED_URL -eq 1 ]; then
  SAVED=$(head -1 "$ROOT/mobile-server-url.txt" 2>/dev/null | tr -d '\r')
  URL="${SAVED%/api}"
  echo "==> Using saved server URL: ${URL}/api"
else
  URL=""
  for i in {1..45}; do
    URL=$(grep -oE 'https://[a-zA-Z0-9-]+\.trycloudflare\.com' "$LOG_DIR/cloudflared.err.log" | tail -1)
    [ -n "$URL" ] && break
    sleep 1
  done

  if [ -z "$URL" ]; then
    echo "==> Cloudflare tunnel unavailable (rate limited), falling back to Pinggy"
    launchctl bootout gui/$UID_N/np.schoolsoftware.tunnel 2>/dev/null || true
    pkill -f "qr@a.pinggy.io" 2>/dev/null || true
    sleep 1
    : > "$LOG_DIR/pinggy.log"
    nohup ssh -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null \
      -p 443 -R0:localhost:8000 qr@a.pinggy.io > "$LOG_DIR/pinggy.log" 2>&1 &
    for i in {1..30}; do
      URL=$(grep -oE 'https://[a-zA-Z0-9-]+\.(run\.pinggy-free\.link|free\.pinggy\.net)' "$LOG_DIR/pinggy.log" | head -1)
      [ -n "$URL" ] && break
      sleep 1
    done
  fi
fi

if [ -z "$URL" ]; then
  echo "ERROR: server URL not found. See $LOG_DIR/cloudflared.err.log"
  exit 1
fi

echo "$URL/api" > "$ROOT/mobile-server-url.txt"
echo ""
echo "============================================================"
echo "  APP SERVER URL (paste into the app's Server URL field):"
echo "  $URL/api"
echo "============================================================"
echo "Saved to: $ROOT/mobile-server-url.txt"
echo "Logs: $LOG_DIR/backend.log  |  $LOG_DIR/cloudflared.err.log"
echo ""
echo "Login: admin / admin123"

if [ "$1" = "--build-apk" ] || [ "$1" = "--rebuild-only" ]; then
  echo ""
  echo "==> Baking URL, bumping version and rebuilding APK"
  python3 - "$URL/api" <<'PY'
import os, re, sys
path = "/Users/alex/schoolSoftware/schoolSoftware/android/app/build.gradle.kts"
url = sys.argv[1]
new = f'buildConfigField("String", "DEFAULT_SERVER_URL", "\\"{url}\\"")'
src = open(path).read()
out = re.sub(r'(?m)^\s*buildConfigField\("String", "DEFAULT_SERVER_URL", .*$', lambda m: "        " + new, src)
m = re.search(r'(?m)^\s*versionCode\s*=\s*(\d+)', out)
if not m:
    raise SystemExit("versionCode not found")
code = int(m.group(1)) + 1
out = out[:m.start()] + f'        versionCode = {code}' + out[m.end():]
# VERSION_NAME overrides the default 1.0.<code> when a release is labelled
# by hand, e.g. VERSION_NAME=1.2 sh publish_apk.sh
name = os.environ.get("VERSION_NAME") or f"1.0.{code}"
m2 = re.search(r'(?m)^\s*versionName\s*=\s*"[^"]*"', out)
if m2:
    out = out[:m2.start()] + f'        versionName = "{name}"' + out[m2.end():]
open(path, "w").write(out)
print(f"versionCode={code}, versionName={name}")
PY
  VERSION_CODE=$(grep -oE 'versionCode = [0-9]+' "$ROOT/android/app/build.gradle.kts" | awk '{print $3}')
  (cd "$ROOT/android" && ./gradlew assembleRelease renameReleaseApk >/dev/null)
  cp "$ROOT/android/app/build/outputs/apk/release/SchoolSoftware.apk" "$ROOT/SchoolSoftware.apk"
  cp "$ROOT/android/app/build/outputs/apk/release/SchoolSoftware.apk" "$HOME/Desktop/SchoolSoftware.apk"
  cp "$ROOT/android/app/build/outputs/apk/release/SchoolSoftware.apk" "$HOME/Desktop/SchoolSoftware-latest.apk"
  mkdir -p "$ROOT/backend/static"
  cp "$ROOT/android/app/build/outputs/apk/release/SchoolSoftware.apk" "$ROOT/backend/static/SchoolSoftware.apk"
  python3 - "$VERSION_CODE" <<'PY'
import json, os, sys
code = int(sys.argv[1])
data = {
    "versionCode": code,
    "versionName": os.environ.get("VERSION_NAME") or f"1.0.{code}",
    "apkUrl": "/static/SchoolSoftware.apk",
}
with open("/Users/alex/schoolSoftware/schoolSoftware/backend/static/app_version.json", "w") as f:
    json.dump(data, f)
print("app_version.json updated:", data)
PY
  echo "APK ready: $HOME/Desktop/SchoolSoftware.apk (versionCode=$VERSION_CODE)"
fi
