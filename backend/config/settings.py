"""
Django settings for SchoolSoftware.

Local development:
    python manage.py runserver            # reads backend/.env

Production (VPS / Docker):
    DJANGO_ENV_FILE=.env.production \
    DJANGO_SETTINGS_MODULE=config.settings_production \
    gunicorn config.wsgi:application --bind 0.0.0.0:8000
"""
import os
from pathlib import Path
from datetime import timedelta
from urllib.parse import urlparse, unquote, parse_qsl

from decouple import Config, RepositoryEnv, RepositoryEmpty, Csv

BASE_DIR = Path(__file__).resolve().parent.parent

# ---------------------------------------------------------------------------
# Which .env file to read.  os.environ ALWAYS wins over the file (python-decouple).
# The default keeps local development working; production sets these explicitly.
# ---------------------------------------------------------------------------
ENV_FILE = os.environ.get('DJANGO_ENV_FILE', '.env')
_env_path = Path(ENV_FILE)
if not _env_path.is_absolute():
    _env_path = BASE_DIR / _env_path
config = Config(RepositoryEnv(_env_path)) if _env_path.is_file() else Config(RepositoryEmpty())

# ---------------------------------------------------------------------------
# Core
# ---------------------------------------------------------------------------
SECRET_KEY = config('SECRET_KEY', default='django-insecure-development-only-change-me')
DEBUG = config('DEBUG', default=False, cast=bool)
ALLOWED_HOSTS = config('ALLOWED_HOSTS', default='localhost,127.0.0.1', cast=Csv())
FRONTEND_URL = config('FRONTEND_URL', default='http://localhost:3001')

INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    'rest_framework',
    'rest_framework_simplejwt',
    'rest_framework_simplejwt.token_blacklist',
    'corsheaders',
    'django_filters',
    'apps.accounts',
    'apps.students',
    'apps.fees',
    'apps.payments',
    'apps.reports',
    'apps.school',
    'apps.attendance',
    'apps.examination',
    'apps.cas',
    'apps.accounting',
    'apps.income',
    'apps.hr',
    'apps.inventory',
    'apps.library',
    'apps.transport',
    'apps.hostel',
    'apps.notification',
    'apps.certificates',
    'apps.audit_log',
    'apps.portal',
    'apps.backup_restore',
    'apps.ai_agent',
    'apps.bell',
    'apps.homework',
]

MIDDLEWARE = [
    'corsheaders.middleware.CorsMiddleware',
    'django.middleware.security.SecurityMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'config.role_middleware.RoleAccessMiddleware',
    'apps.students.middleware.AcademicYearMiddleware',
    'apps.ai_agent.middleware.AIRateLimitMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

# WhiteNoise serves collected static files directly from gunicorn as well.
# Optional import keeps local development working before `pip install -r requirements.txt`.
try:  # pragma: no cover - depends on deployment image
    import whitenoise  # noqa: F401

    MIDDLEWARE.insert(2, 'whitenoise.middleware.WhiteNoiseMiddleware')
except ImportError:
    pass

ROOT_URLCONF = 'config.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.debug',
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'config.wsgi.application'
ASGI_APPLICATION = 'config.asgi.application'

# ---------------------------------------------------------------------------
# Database: DATABASE_URL wins when set (docker-compose / managed Postgres),
# otherwise the individual DB_* variables are used.
# ---------------------------------------------------------------------------
DATABASE_URL = config('DATABASE_URL', default='')

if DATABASE_URL:
    _parsed = urlparse(DATABASE_URL)
    _scheme = _parsed.scheme.split('+')[0]
    _engine = {
        'postgres': 'django.db.backends.postgresql',
        'postgresql': 'django.db.backends.postgresql',
        'sqlite': 'django.db.backends.sqlite3',
    }.get(_scheme, 'django.db.backends.postgresql')
    _name = unquote(_parsed.path.lstrip('/'))
    if _engine == 'django.db.backends.sqlite3' and not _name:
        _name = ':memory:'
    DATABASES = {
        'default': {
            'ENGINE': _engine,
            'NAME': _name,
            'USER': unquote(_parsed.username or ''),
            'PASSWORD': unquote(_parsed.password or ''),
            'HOST': _parsed.hostname or 'localhost',
            'PORT': str(_parsed.port or ('' if _engine.endswith('sqlite3') else 5432)),
        }
    }
else:
    DATABASES = {
        'default': {
            'ENGINE': 'django.db.backends.postgresql',
            'NAME': config('DB_NAME', default='schoolsoftware'),
            'USER': config('DB_USER', default='postgres'),
            'PASSWORD': config('DB_PASSWORD', default='postgres'),
            'HOST': config('DB_HOST', default='localhost'),
            'PORT': config('DB_PORT', default='5432'),
        }
    }

# A managed database (Neon free tier) suspends when idle. Without a connect
# timeout a request can hang for minutes on the first connection instead of
# failing fast and retrying.
if DATABASES['default']['ENGINE'].endswith('postgresql'):
    _db_options = DATABASES['default'].setdefault('OPTIONS', {})
    _db_options['connect_timeout'] = int(config('DB_CONNECT_TIMEOUT', default=10))
    # Django parses DATABASE_URL into separate settings and drops its query
    # string, so carry the TLS options across explicitly. Neon rejects plain
    # (non-TLS) connections.
    if DATABASE_URL:
        _url_params = dict(parse_qsl(urlparse(DATABASE_URL).query))
        for _key in ('sslmode', 'channel_binding'):
            if _url_params.get(_key):
                _db_options[_key] = _url_params[_key]


# Neon's connection pooler can hand out a session whose search_path is empty,
# producing errors that come and go between requests ("relation ... does not
# exist"). Set it on every new connection; the starting options parameter is
# rejected by the pooler, so this has to be a statement after connecting.
from django.db.backends.signals import connection_created  # noqa: E402
from django.dispatch import receiver  # noqa: E402


@receiver(connection_created)
def _pin_postgres_search_path(sender, connection, **kwargs):  # pragma: no cover
    if connection.vendor == 'postgresql':
        with connection.cursor() as cursor:
            cursor.execute('SET search_path TO public')

AUTH_USER_MODEL = 'accounts.User'

REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': (
        'rest_framework_simplejwt.authentication.JWTAuthentication',
    ),
    'DEFAULT_PERMISSION_CLASSES': (
        'rest_framework.permissions.IsAuthenticated',
    ),
    'DEFAULT_FILTER_BACKENDS': (
        'django_filters.rest_framework.DjangoFilterBackend',
        'rest_framework.filters.SearchFilter',
        'rest_framework.filters.OrderingFilter',
    ),
    'DEFAULT_PAGINATION_CLASS': 'config.pagination.StandardPagination',
    'PAGE_SIZE': 50,
}

SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME': timedelta(hours=12),
    'REFRESH_TOKEN_LIFETIME': timedelta(days=7),
    'ROTATE_REFRESH_TOKENS': True,
    'BLACKLIST_AFTER_ROTATION': True,
    'AUTH_HEADER_TYPES': ('Bearer',),
}

# ---------------------------------------------------------------------------
# CORS / CSRF.  Same-origin deployment (nginx serves frontend + /api) needs no
# CORS at all; these exist for local dev and for split-domain deployments.
# ---------------------------------------------------------------------------
CORS_ALLOW_ALL_ORIGINS = config('CORS_ALLOW_ALL_ORIGINS', default=DEBUG, cast=bool)
_default_origins = [
    'http://localhost:3000',
    'http://localhost:3001',
    'http://127.0.0.1:3001',
    'http://localhost:5173',
]
CORS_ALLOWED_ORIGINS = config('CORS_ALLOWED_ORIGINS', default='', cast=Csv()) or _default_origins
CSRF_TRUSTED_ORIGINS = config('CSRF_TRUSTED_ORIGINS', default='', cast=Csv()) or list(CORS_ALLOWED_ORIGINS)
# The app sends the selected academic session on every request. A custom header
# needs to be listed or the browser's preflight blocks the request in dev.
try:  # pragma: no cover - depends on installed packages
    from corsheaders.defaults import default_headers

    CORS_ALLOW_HEADERS = (*default_headers, 'x-academic-year')
except ImportError:
    pass

LANGUAGE_CODE = 'en-us'
TIME_ZONE = 'Asia/Kathmandu'
USE_I18N = True
USE_TZ = True

STATIC_URL = 'static/'
STATIC_ROOT = BASE_DIR / 'staticfiles'
STATICFILES_DIRS = [BASE_DIR / 'static']

MEDIA_URL = 'media/'
MEDIA_ROOT = BASE_DIR / 'media'

# Database dumps are PRIVATE: never store them under MEDIA_ROOT because nginx
# serves /media/ publicly. Override with a path outside the web root on a server.
BACKUP_ROOT = config('BACKUP_ROOT', default=str(BASE_DIR / 'db_backups'))

# ---------------------------------------------------------------------------
# Database backups
# Dumps live in BACKUP_ROOT/backups so the DB path always matches the file.
# On Windows set PG_DUMP_PATH / PSQL_PATH to the full executable path, e.g.
# C:\Program Files\PostgreSQL\16\bin\pg_dump.exe
# If pg_dump is unavailable the app falls back to Django dumpdata/loaddata.
# ---------------------------------------------------------------------------
PG_DUMP_PATH = config('PG_DUMP_PATH', default='')
PSQL_PATH = config('PSQL_PATH', default='')
AUTO_BACKUP_MIN_INTERVAL_MINUTES = config(
    'AUTO_BACKUP_MIN_INTERVAL_MINUTES', default=10, cast=int)

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

# ---------------------------------------------------------------------------
# Redis / Celery / cache
# ---------------------------------------------------------------------------
REDIS_URL = config('REDIS_URL', default='redis://localhost:6379/0')
CELERY_BROKER_URL = config('CELERY_BROKER_URL', default=REDIS_URL)
CELERY_RESULT_BACKEND = config('CELERY_RESULT_BACKEND', default=REDIS_URL)
CELERY_ACCEPT_CONTENT = ['json']
CELERY_TASK_SERIALIZER = 'json'
CELERY_RESULT_SERIALIZER = 'json'

if config('USE_REDIS_CACHE', default=False, cast=bool):
    CACHES = {
        'default': {
            'BACKEND': 'django_redis.cache.RedisCache',
            'LOCATION': REDIS_URL,
            'OPTIONS': {'CLIENT_CLASS': 'django_redis.client.DefaultClient'},
            'KEY_PREFIX': 'schoolsoftware',
        }
    }
else:
    CACHES = {
        'default': {
            'BACKEND': 'django.core.cache.backends.locmem.LocMemCache',
        }
    }

# ---------------------------------------------------------------------------
# Safe-by-default network settings.  config.settings_production hardens these.
# ---------------------------------------------------------------------------
SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
SESSION_COOKIE_HTTPONLY = True
CSRF_COOKIE_HTTPONLY = False

# AI / external services (never hardcode demo keys)
GEMINI_API_KEY = config('GEMINI_API_KEY', default='')
OLLAMA_BASE_URL = config('OLLAMA_BASE_URL', default='http://localhost:11434')

# ---------------------------------------------------------------------------
# Auto-sync AD <-> BS dates on every save (date + date_bs pairs).
# Importing this module connects the pre_save receiver at startup.
# ---------------------------------------------------------------------------
from apps.utils import date_signals  # noqa: F401, E402

