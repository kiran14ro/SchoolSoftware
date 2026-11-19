"""Backup / restore helpers shared by the manual button and the auto-backup
that fires when the browser tab is closed.

Dumps are written to ``BACKUP_ROOT/backups/`` — a PRIVATE directory that is
never served by nginx (``/media/`` is public, so dumps must not live there).
The path stored on the ``DatabaseBackup`` row still matches the file on disk
(download + restore both rely on that). If the PostgreSQL client tools are not installed /
reachable we fall back to Django's ``dumpdata``/``loaddata`` so the feature
still works on a plain development machine.
"""
import os
import subprocess
from datetime import datetime, timedelta

from django.conf import settings
from django.core.management import call_command
from django.utils import timezone

from .models import DatabaseBackup


def _backup_dir():
    path = os.path.join(settings.BACKUP_ROOT, 'backups')
    os.makedirs(path, exist_ok=True)
    return path


def backup_file_path(backup):
    """Resolve a backup row to a real file, including legacy MEDIA_ROOT dumps."""
    if not backup.file:
        return ''
    name = backup.file.name
    candidates = [
        os.path.join(settings.BACKUP_ROOT, name),
        os.path.join(settings.MEDIA_ROOT, name),  # legacy installations
        os.path.join(settings.BASE_DIR, name),
    ]
    for candidate in candidates:
        if os.path.isfile(candidate):
            return candidate
    return candidates[0]


def _timestamp():
    # Milliseconds keep simultaneous manual + auto backups from colliding.
    return datetime.now().strftime('%Y%m%d_%H%M%S_%f')[:-3]


def _pg_env(db):
    env = os.environ.copy()
    if db.get('PASSWORD'):
        env['PGPASSWORD'] = str(db['PASSWORD'])
    return env


def _pg_client(setting_name, default):
    return getattr(settings, setting_name, '') or default


def create_backup_snapshot(backup):
    """Create the dump for ``backup``.

    Returns ``(ok, message)``.  On success the backup row is updated with the
    file path / size and ``status='completed'``.  Notes are left untouched so
    callers can add their own context (e.g. "triggered on browser close").
    """
    db = settings.DATABASES['default']
    stamp = _timestamp()
    message = ''

    is_sqlite = db.get('ENGINE', '').endswith('sqlite3')
    if not is_sqlite:
        filename = f'backup_{stamp}.sql'
        filepath = os.path.join(_backup_dir(), filename)
        try:
            result = subprocess.run(
                [
                    _pg_client('PG_DUMP_PATH', 'pg_dump'),
                    '-h', db.get('HOST') or 'localhost',
                    '-p', str(db.get('PORT') or 5432),
                    '-U', db.get('USER') or '',
                    '-d', db.get('NAME') or '',
                    '-f', filepath,
                ],
                env=_pg_env(db),
                capture_output=True,
                text=True,
                timeout=300,
            )
            if (result.returncode == 0 and os.path.isfile(filepath)
                    and os.path.getsize(filepath) > 0):
                backup.file = f'backups/{filename}'
                backup.file_size = os.path.getsize(filepath)
                backup.status = 'completed'
                backup.save(update_fields=['file', 'file_size', 'status'])
                return True, ''
            message = (result.stderr or 'pg_dump failed').strip()
        except FileNotFoundError:
            message = 'pg_dump not found on PATH; used Django dumpdata instead.'
        except subprocess.TimeoutExpired:
            message = 'pg_dump timed out; used Django dumpdata instead.'
        except Exception as exc:  # pragma: no cover - defensive
            message = str(exc)
        # Remove a partial/failed dump before falling back.
        if os.path.exists(filepath):
            try:
                os.remove(filepath)
            except OSError:
                pass

    # Fallback (also the primary path for SQLite): portable JSON dump.
    filename = f'backup_{stamp}.json'
    filepath = os.path.join(_backup_dir(), filename)
    try:
        with open(filepath, 'w', encoding='utf-8') as fh:
            call_command('dumpdata', indent=2, stdout=fh)
    except Exception as exc:
        if os.path.exists(filepath):
            try:
                os.remove(filepath)
            except OSError:
                pass
        backup.status = 'failed'
        backup.save(update_fields=['status'])
        return False, (message + ' | ' if message else '') + str(exc)[:500]

    backup.file = f'backups/{filename}'
    backup.file_size = os.path.getsize(filepath)
    backup.status = 'completed'
    backup.save(update_fields=['file', 'file_size', 'status'])
    return True, message


def restore_database(backup):
    """Restore ``backup``. Returns ``(ok, message)``."""
    filepath = backup_file_path(backup)
    if not filepath or not os.path.isfile(filepath):
        return False, 'Backup file not found on disk.'

    # JSON dumps produced by dumpdata are loaded with loaddata.
    if filepath.lower().endswith('.json'):
        try:
            # Let Django's loaddata discover fixtures relative to the file too.
            call_command('loaddata', filepath, verbosity=0)
            return True, 'Database restored successfully.'
        except Exception as exc:
            return False, f'Restore failed: {exc}'[:500]

    db = settings.DATABASES['default']
    try:
        result = subprocess.run(
            [
                _pg_client('PSQL_PATH', 'psql'),
                '-h', db.get('HOST') or 'localhost',
                '-p', str(db.get('PORT') or 5432),
                '-U', db.get('USER') or '',
                '-d', db.get('NAME') or '',
                '-f', filepath,
            ],
            env=_pg_env(db),
            capture_output=True,
            text=True,
            timeout=300,
        )
    except Exception as exc:
        return False, f'Restore failed: {exc}'[:500]

    if result.returncode == 0:
        return True, 'Database restored successfully.'
    return False, f"Restore failed: {(result.stderr or '').strip()[:500]}"


def should_run_auto_backup():
    """Throttle auto backups.

    Refreshing the page or switching pages also fires ``pagehide``, so without
    a short cooldown we would produce a dump on every navigation.  The interval
    is configurable through ``AUTO_BACKUP_MIN_INTERVAL_MINUTES``.
    """
    minutes = int(getattr(settings, 'AUTO_BACKUP_MIN_INTERVAL_MINUTES', 10))
    cutoff = timezone.now() - timedelta(minutes=minutes)
    return not DatabaseBackup.objects.filter(
        status__in=['running', 'completed'],
        created_at__gte=cutoff,
    ).exists()
