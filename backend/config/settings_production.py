"""Production settings.  Usage:

    DJANGO_ENV_FILE=.env.production \
    DJANGO_SETTINGS_MODULE=config.settings_production \
    gunicorn config.wsgi:application --bind 0.0.0.0:8000

The checks below fail fast if the deployment still carries development defaults.
"""
from decouple import config, Csv

from .settings import *  # noqa: F401,F403  (base configuration)

DEBUG = False

if (SECRET_KEY.startswith('django-insecure-')  # noqa: F405
        or 'CHANGE_ME' in SECRET_KEY
        or len(SECRET_KEY) < 50):
    raise RuntimeError(
        'SECRET_KEY is missing or insecure. Generate one with: '
        "python -c \"from django.core.management.utils import get_random_secret_key; print(get_random_secret_key())\""
    )

if 'CHANGE_ME' in (DATABASE_URL or '') or 'CHANGE_ME' in config('DB_PASSWORD', default=''):  # noqa: F405
    raise RuntimeError('Replace the CHANGE_ME database password in .env.production')

if not ALLOWED_HOSTS or ALLOWED_HOSTS == ['*']:  # noqa: F405
    raise RuntimeError('Set ALLOWED_HOSTS to your real domain name(s) in .env.production')

CORS_ALLOW_ALL_ORIGINS = False
# Same-origin deployments (Render image serves the React build itself) need no
# CORS, but the header library still wants a sane default. FRONTEND_URL already
# points at the site, so use it unless an explicit list is supplied.
CORS_ALLOWED_ORIGINS = config('CORS_ALLOWED_ORIGINS', default=FRONTEND_URL, cast=Csv())  # noqa: F405
CSRF_TRUSTED_ORIGINS = config('CSRF_TRUSTED_ORIGINS', default='', cast=Csv()) or list(CORS_ALLOWED_ORIGINS)

# Render injects RENDER_EXTERNAL_URL (https://<service>.onrender.com). Trusting
# it here means a fresh deploy works without editing settings by hand.
_render_url = config('RENDER_EXTERNAL_URL', default='').rstrip('/')
if _render_url:
    if _render_url not in CORS_ALLOWED_ORIGINS:
        CORS_ALLOWED_ORIGINS.append(_render_url)
    if _render_url not in CSRF_TRUSTED_ORIGINS:
        CSRF_TRUSTED_ORIGINS.append(_render_url)
    from urllib.parse import urlparse
    _render_host = urlparse(_render_url).hostname
    if _render_host and _render_host not in ALLOWED_HOSTS:  # noqa: F405
        ALLOWED_HOSTS.append(_render_host)  # noqa: F405
    FRONTEND_URL = _render_url  # noqa: F405

# TLS / cookies / headers (reverse proxy terminates TLS)
SECURE_SSL_REDIRECT = config('SECURE_SSL_REDIRECT', default=True, cast=bool)
SECURE_HSTS_SECONDS = config('SECURE_HSTS_SECONDS', default=31536000, cast=int)
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = 'same-origin'
# HTTPS-only cookies are the default; the switches let a local smoke test run
# over plain HTTP without weakening production.
SESSION_COOKIE_SECURE = config('SESSION_COOKIE_SECURE', default=True, cast=bool)
CSRF_COOKIE_SECURE = config('CSRF_COOKIE_SECURE', default=True, cast=bool)
X_FRAME_OPTIONS = 'DENY'
USE_X_FORWARDED_HOST = True
# Render's internal health probe arrives over HTTP without the proxy header.
SECURE_REDIRECT_EXEMPT = [r'^health/$']

# WhiteNoise: compressed + hashed static assets. Requires `collectstatic`.
STATICFILES_STORAGE = 'whitenoise.storage.CompressedManifestStaticFilesStorage'

# The Render image ships the React build in frontend_dist. WhiteNoise serves
# its assets from /assets/... and Django falls back to index.html for SPA
# routes, so the browser and the mobile app share one origin.
FRONTEND_DIST = BASE_DIR / 'frontend_dist'  # noqa: F405
if (FRONTEND_DIST / 'index.html').exists():
    WHITENOISE_ROOT = str(FRONTEND_DIST)
    TEMPLATES[0]['DIRS'] = [str(FRONTEND_DIST)]  # noqa: F405
