import json
import os

from django.conf import settings
from django.contrib.auth import get_user_model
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
