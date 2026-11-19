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
CORS_ALLOWED_ORIGINS = config('CORS_ALLOWED_ORIGINS', default='', cast=Csv())
if not CORS_ALLOWED_ORIGINS:
    raise RuntimeError('Set CORS_ALLOWED_ORIGINS to your frontend origin in .env.production')
CSRF_TRUSTED_ORIGINS = config('CSRF_TRUSTED_ORIGINS', default='', cast=Csv()) or list(CORS_ALLOWED_ORIGINS)

# TLS / cookies / headers (reverse proxy terminates TLS)
SECURE_SSL_REDIRECT = config('SECURE_SSL_REDIRECT', default=True, cast=bool)
SECURE_HSTS_SECONDS = config('SECURE_HSTS_SECONDS', default=31536000, cast=int)
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = 'same-origin'
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
X_FRAME_OPTIONS = 'DENY'
USE_X_FORWARDED_HOST = True

# WhiteNoise: compressed + hashed static assets. Requires `collectstatic`.
STATICFILES_STORAGE = 'whitenoise.storage.CompressedManifestStaticFilesStorage'
