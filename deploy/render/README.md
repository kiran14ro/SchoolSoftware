# Mobile without the laptop — free cloud deployment (Render + Neon)

The Android app normally talks to the Mac through a Cloudflare tunnel. That
stops working when the laptop sleeps or shuts down. This folder deploys the
same Django backend to **Render** (free, always-on web service) with a free
**Neon** PostgreSQL database, so the phone works from anywhere without the Mac.

The Render image builds the React app too, so web and API share one origin:

```
https://schoolsoftware.onrender.com/        -> React admin UI
https://schoolsoftware.onrender.com/api/    -> Django REST API (Android)
https://schoolsoftware.onrender.com/admin/  -> Django admin
https://schoolsoftware.onrender.com/static/SchoolSoftware.apk
https://schoolsoftware.onrender.com/static/app_version.json
```

No domain purchase is needed — you get a free `onrender.com` HTTPS URL.

---

## 1. Push the code to GitHub

Render deploys from the GitHub repository. Push the current working tree
(which is ahead of `origin/main`):

```bash
cd /Users/alex/schoolSoftware/schoolSoftware
git add -A
git commit -m "Deploy: mobile cloud setup, date fixes, BS mirrors"
git push origin main
```

If Git asks for a password, use a **Personal Access Token** (GitHub → Settings
→ Developer settings → Personal access tokens → Fine-grained tokens → repo
`kiran14ro/SchoolSoftware`, permission: Contents = Read and write).

## 2. Create the free database (Neon)

1. Sign up at <https://neon.tech> with GitHub (no card).
2. Create a project (region: Singapore or Frankfurt).
3. Copy the **connection string**, it looks like:
   `postgresql://user:pass@ep-xxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require`

Neon's free plan does not expire. It suspends after inactivity and wakes in
about a second.

## 3. Deploy on Render

1. Sign up at <https://render.com> with GitHub (no card for free services).
2. **New → Blueprint**, pick `kiran14ro/SchoolSoftware`.
3. Render reads `render.yaml` and asks for `DATABASE_URL` — paste the Neon
   string from step 2.
4. **Apply**. The first Docker build takes 5–10 minutes.
5. Open the service URL. If the name `schoolsoftware` is taken, Render adds a
   suffix; that full URL is what the app will use.

Render injects `RENDER_EXTERNAL_URL`, so `ALLOWED_HOSTS`, CORS and CSRF trust
the generated URL automatically.

## 4. Keep the free instance awake

Free Render services sleep after ~15 minutes idle, and the first request then
takes ~50 seconds (the Android app may time out). Create a free monitor at
<https://uptimerobot.com>:

- Monitor type: HTTPS
- URL: `https://<your-service>.onrender.com/health/`
- Interval: 5 or 10 minutes

That is 744 hours/month, within Render's 750 free hours.

## 5. Move the existing school data

On the Mac, with the laptop setup still running:

```bash
cd /Users/alex/schoolSoftware/schoolSoftware
sh deploy/render/export_local_db.sh
sh deploy/render/restore_neon.sh backend/db_backups/render_export.dump '<NEON_DATABASE_URL>'
```

Then restart the Render service (Dashboard → Manual Deploy → Deploy latest
commit, or just wait for the next deploy). `entrypoint.sh` runs `migrate` and
`sync_bs_dates` automatically.

Verify:

```bash
curl https://<your-service>.onrender.com/health/
curl https://<your-service>.onrender.com/static/app_version.json
```

## 6. Point the Android app at Render

```bash
cd /Users/alex/schoolSoftware/schoolSoftware
echo 'https://<your-service>.onrender.com/api' > mobile-server-url.txt
sh publish_apk.sh
```

`publish_apk.sh` bakes that URL into `BuildConfig.DEFAULT_SERVER_URL`, bumps the
version and copies the APK to `~/Desktop`. Existing installs still update
through `/static/app_version.json`.

## Notes / limits of the free tier

- **512 MB RAM / shared CPU** — fine for a school of this size, slower on
  report/PDF generation.
- **Ephemeral disk** — uploaded photos/documents under `media/` disappear on
  redeploy. Move media to Cloudflare R2 / S3 before relying on uploads.
- **No Celery worker** — this project currently has no `.delay()` tasks, so the
  web process is enough.
- **Cold starts** — solved by the uptime monitor in step 4.
- **Backups** — the in-app backup folder is ephemeral too. Use Neon's built-in
  point-in-time restore, or download `pg_dump` regularly.

If you later buy a domain, add it in Render → Settings → Custom Domain and set
`SECURE_HSTS_SECONDS=31536000` in the environment.
