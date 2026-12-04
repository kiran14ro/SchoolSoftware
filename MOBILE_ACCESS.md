# Mobile access (different Wi-Fi / no Wi-Fi)

The app can reach the backend in two ways.

## A) Internet available (mobile data or any Wi-Fi) — recommended

1. On the laptop run:

   ```bash
   cd /Users/alex/schoolSoftware/schoolSoftware
   ./start_mobile_access.sh --build-apk
   ```

   This starts the backend on `0.0.0.0:8000`, starts a public tunnel, prints the
   current URL, bakes it into the app, and writes the new APK to:
   - `/Users/alex/Desktop/SchoolSoftware.apk`
   - `/Users/alex/schoolSoftware/schoolSoftware/SchoolSoftware.apk`

   The backend and tunnel are **launchd services** (`KeepAlive`), so they stay
   running after the terminal closes and restart automatically if they crash.
   Useful commands: `./start_mobile_access.sh` (just show URL),
   `./start_mobile_access.sh --rebuild-only` (rebuild APK with the *current*
   URL without changing the tunnel), `./start_mobile_access.sh --stop` (stop
   both services). The script also restarts PostgreSQL if needed.

2. Install that APK on the phone and open it. The Server URL is already set.
3. Login: `admin` / `admin123`.

The current URL is also saved in `mobile-server-url.txt`. The URL is random and
changes whenever the tunnel restarts (reboot, Mac sleep, rate-limit, crash). If
the app says the host cannot be reached, run `./start_mobile_access.sh
--build-apk` again and reinstall, or just type the newly printed URL in the
app's **Server URL** field on the login screen (it is saved on the device).
"Cloudflare is currently unable to reach the host" means the tunnel process had
stopped — the launchd `KeepAlive` setup now prevents that.

If a URL does not resolve on a particular Wi-Fi, switch to mobile data or set
the phone's private DNS to `1.1.1.1`.

## B) Zero internet (USB cable only)

1. Connect the phone to the laptop with USB and enable USB debugging.
2. On the laptop:

   ```bash
   /Users/alex/Library/Android/sdk/platform-tools/adb reverse tcp:8000 tcp:8000
   ```

3. In the app's **Server URL** field set:

   ```text
   http://127.0.0.1:8000/api
   ```

   `adb reverse` forwards the phone's localhost to the laptop's port 8000, so
   this works with no Wi-Fi at all. Re-run the `adb reverse` command after
   unplugging/replugging the cable or rebooting.

## C) Automatic app update (no Play Store)

Every rebuild via `./start_mobile_access.sh --build-apk` (or `--rebuild-only`):
- bumps `versionCode`,
- publishes the APK at `/static/SchoolSoftware.apk`,
- publishes `/static/app_version.json` with the new version.

On startup the app checks that manifest; if a newer version exists it offers
**Update**, downloads the APK through the tunnel and opens the system installer.
Allow "Install unknown apps" for SchoolSoftware once when prompted. The app also
applies the newly baked server URL after an update, so an old saved URL cannot
keep pointing at a dead tunnel.

Note: quick-tunnel hostnames change on restart. If the app cannot reach the old
URL at all, open it once and paste the newly printed URL in **Server URL**;
after that the automatic update check works again.

## Notes

- Backend process: `python manage.py runserver 0.0.0.0:8000` with
  `ALLOWED_HOSTS='*'` (script does this for you).
- Logs: `logs/backend.log`, `logs/cloudflared.log` (or `logs/pinggy.log`).
- `cloudflared` binary lives in `tools/`. If Cloudflare quick tunnels are rate
  limited, the script falls back to Pinggy (free tunnel, ~60 minute lifetime).
