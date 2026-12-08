#!/bin/zsh
# One command after any code change:
#   sh publish_apk.sh                                  -> laptop tunnel URL
#   sh publish_apk.sh --url https://app.onrender.com   -> cloud server URL
# It bakes the URL, bumps versionCode, rebuilds the app and publishes the APK
# to Desktop + backend/static + version manifest.
set -e
ROOT="$(cd "$(dirname "$0")" && pwd)"

URL_ARG=""
if [ "$1" = "--url" ]; then
  URL_ARG="${2%/}"
fi
if [ -z "$URL_ARG" ]; then
  URL_ARG="${APP_SERVER_URL%/}"
fi

if [ -n "$URL_ARG" ]; then
  case "$URL_ARG" in
    */api) ;;
    *) URL_ARG="$URL_ARG/api" ;;
  esac
  echo "$URL_ARG" > "$ROOT/mobile-server-url.txt"
  echo "==> Cloud server URL: $URL_ARG"
  "$ROOT/start_mobile_access.sh" --rebuild-only --use-saved-url
else
  "$ROOT/start_mobile_access.sh" --rebuild-only
fi

APK="$ROOT/android/app/build/outputs/apk/release/SchoolSoftware.apk"
mkdir -p "$HOME/Desktop/SchoolSoftware"
cp "$APK" "$HOME/Desktop/SchoolSoftware.apk"
cp "$APK" "$HOME/Desktop/SchoolSoftware-latest.apk"
cp "$APK" "$HOME/Desktop/SchoolSoftware/SchoolSoftware.apk"
cp "$APK" "$ROOT/SchoolSoftware.apk"
cp "$APK" "$ROOT/backend/static/SchoolSoftware.apk"
CODE=$(grep -oE 'versionCode = [0-9]+' "$ROOT/android/app/build.gradle.kts" | awk '{print $3}')
echo ""
echo "==> Verifying published version"
curl -s --max-time 20 "$(cat "$ROOT/mobile-server-url.txt" | sed 's#/api$##')/static/app_version.json"
echo
shasum -a 256 "$APK" "$HOME/Desktop/SchoolSoftware.apk" "$HOME/Desktop/SchoolSoftware/SchoolSoftware.apk"
echo "APK versionCode=$CODE -> Desktop (root + folder + latest) + backend/static updated"
