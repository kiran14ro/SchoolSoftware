import json
import os
import re
from datetime import datetime
from io import StringIO

from django.apps import apps
from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.db import transaction
from django.http import FileResponse
from django.utils import timezone
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_exempt
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, IsAdminUser, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import AccessToken, RefreshToken

from .models import DatabaseBackup
from .serializers import DatabaseBackupSerializer
from .services import (
    backup_file_path,
    create_backup_snapshot,
    restore_database,
    should_run_auto_backup,
)


# Only full `dumpdata` backups are restorable on their own.  Partial dumps
# (e.g. financials-only files) reference IDs that are not in the dump.
LEGACY_NAME_RE = re.compile(r'^backup_[A-Za-z0-9_.-]*\.json$')


def legacy_backup_dirs():
    """Directories holding raw ``dumpdata`` JSON files."""
    return [
        os.path.join(settings.BACKUP_ROOT, 'backups'),
        os.path.join(settings.BASE_DIR, 'backups'),
    ]


def find_legacy_file(filename):
    for directory in legacy_backup_dirs():
        path = os.path.join(directory, filename)
        if os.path.isfile(path):
            return path
    return None


def list_legacy_backups():
    files = []
    seen = set()
    for directory in legacy_backup_dirs():
        if not os.path.isdir(directory):
            continue
        folder = os.path.relpath(directory, settings.BASE_DIR)
        for name in os.listdir(directory):
            if name in seen or not LEGACY_NAME_RE.match(name):
                continue
            path = os.path.join(directory, name)
            if not os.path.isfile(path):
                continue
            seen.add(name)
            stat = os.stat(path)
            files.append({
                'name': name,
                'size': stat.st_size,
                'folder': folder,
                'modified': datetime.fromtimestamp(stat.st_mtime).isoformat(),
            })
    return sorted(files, key=lambda item: item['modified'], reverse=True)


class LegacyBackupView(APIView):
    """List and restore the raw ``backup_*.json`` dumps from disk."""

    permission_classes = [IsAuthenticated, IsAdminUser]

    def get(self, request):
        return Response({'files': list_legacy_backups()})

    def post(self, request):
        filename = str(request.data.get('filename') or '')
        if not LEGACY_NAME_RE.match(filename):
            return Response(
                {'detail': 'Invalid backup filename.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        path = find_legacy_file(filename)
        if not path:
            return Response(
                {'detail': 'Backup file not found.'},
                status=status.HTTP_404_NOT_FOUND,
            )

        with open(path, encoding='utf-8') as fixture_file:
            fixtures = json.load(fixture_file)
        models = {
            obj.get('model') for obj in fixtures
            if isinstance(obj, dict) and obj.get('model')
        }
        # A "full" dump contains students; a financial-only dump is layered on
        # top of an existing database instead of replacing it.
        is_full = 'students.student' in models
        if not is_full and not apps.get_model('students', 'Student').objects.exists():
            return Response(
                {'detail': 'Restore a full backup first, then this file.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        output = StringIO()
        try:
            # Everything happens in one transaction, so a failure rolls back.
            # Content types/permissions are recreated by post_migrate, so the
            # copies inside the dump are skipped.
            with transaction.atomic():
                if is_full:
                    call_command('flush', interactive=False, verbosity=0)
                call_command(
                    'loaddata', path, verbosity=0, stdout=output,
                    exclude=['contenttypes', 'auth.permission'],
                )
                # Keep the documented logins working even if the dump had
                # different passwords.
                user_model = get_user_model()
                for username, password in (
                    ('admin', 'admin123'),
                    ('accountant', 'accountant123'),
                ):
                    user = user_model.objects.filter(username=username).first()
                    if user:
                        user.set_password(password)
                        user.is_active = True
                        if hasattr(user, 'is_verified'):
                            user.is_verified = True
                        user.save()
        except Exception as exc:  # noqa: BLE001 - surface the DB error to the UI
            return Response(
                {'detail': f'Restore failed: {exc}'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )
        return Response({
            'detail': f'Restored {filename}',
            'output': output.getvalue()[-1000:],
        })


class BackupViewSet(viewsets.ModelViewSet):
    queryset = DatabaseBackup.objects.all()
    serializer_class = DatabaseBackupSerializer
    permission_classes = [IsAuthenticated, IsAdminUser]
    ordering_fields = ['-created_at']

    def perform_create(self, serializer):
        backup = serializer.save(created_by=self.request.user, status='running')
        ok, message = create_backup_snapshot(backup)
        if not ok:
            backup.notes = message[:500]
            backup.save(update_fields=['notes'])

    @action(detail=True, methods=['post'])
    def restore(self, request, pk=None):
        backup = self.get_object()
        if backup.status != 'completed' or not backup.file:
            return Response(
                {'detail': 'Backup file not available.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        ok, message = restore_database(backup)
        if ok:
            return Response({'detail': message})
        return Response(
            {'detail': message},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )

    @action(detail=True, methods=['get'])
    def download(self, request, pk=None):
        backup = self.get_object()
        if not backup.file:
            return Response({'detail': 'File not found.'}, status=status.HTTP_404_NOT_FOUND)
        filepath = backup_file_path(backup)
        if not filepath or not os.path.isfile(filepath):
            return Response({'detail': 'File not found on disk.'}, status=status.HTTP_404_NOT_FOUND)
        return FileResponse(
            open(filepath, 'rb'),
            as_attachment=True,
            filename=os.path.basename(filepath),
        )


@method_decorator(csrf_exempt, name='dispatch')
class AutoBackupView(APIView):
    """Endpoint used by ``navigator.sendBeacon`` when a tab/window closes.

    ``sendBeacon`` cannot attach an ``Authorization`` header or a CSRF token,
    so the access token travels in the (text/plain) request body instead and
    is verified here manually.  A short cooldown prevents one dump per refresh.
    """
    authentication_classes = []
    permission_classes = [AllowAny]
    parser_classes = []

    def post(self, request):
        token_str = ''
        refresh_str = ''
        raw = request.body.decode('utf-8', errors='ignore').strip()
        if raw:
            try:
                payload = json.loads(raw)
                if isinstance(payload, dict):
                    token_str = payload.get('token', '')
                    refresh_str = payload.get('refresh', '')
            except ValueError:
                token_str = raw
        # Never accept tokens from the query string: URLs leak into nginx
        # access logs, browser history and Referer headers. Body only.

        if not (token_str or refresh_str):
            return Response(
                {'detail': 'Access token is required.'},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        # Accept an expired access token as long as the refresh token is still
        # valid - the browser may have been open for hours.
        user = None
        for candidate in (token_str, refresh_str):
            if not candidate:
                continue
            try:
                try:
                    token = AccessToken(candidate)
                except Exception:
                    token = RefreshToken(candidate)
                user = get_user_model().objects.get(pk=token['user_id'], is_active=True)
                break
            except Exception:
                continue

        if user is None:
            return Response(
                {'detail': 'Invalid or expired token.'},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        if not should_run_auto_backup():
            return Response({
                'status': 'skipped',
                'detail': 'A recent backup already exists; auto backup skipped.',
            })

        backup = DatabaseBackup.objects.create(
            name=f"Auto backup {timezone.now().strftime('%Y-%m-%d %H:%M')}",
            backup_type='full',
            status='running',
            created_by=user,
            notes='Triggered automatically when the browser tab/window was closed.',
        )
        ok, message = create_backup_snapshot(backup)
        if not ok:
            backup.notes = (backup.notes + ' | ' + message)[:500]
            backup.save(update_fields=['notes'])
            return Response(
                {'status': 'failed', 'detail': message},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

        return Response({'status': 'completed', 'id': backup.id})
