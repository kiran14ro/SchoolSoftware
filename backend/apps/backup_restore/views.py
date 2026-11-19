import os
import subprocess
from datetime import datetime

from django.conf import settings
from django.db import connection
from django.http import FileResponse
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated, IsAdminUser
from rest_framework.response import Response

from .models import DatabaseBackup
from .serializers import DatabaseBackupSerializer


class BackupViewSet(viewsets.ModelViewSet):
    queryset = DatabaseBackup.objects.all()
    serializer_class = DatabaseBackupSerializer
    permission_classes = [IsAuthenticated, IsAdminUser]
    ordering_fields = ['-created_at']

    def perform_create(self, serializer):
        backup = serializer.save(created_by=self.request.user, status='running')
        try:
            db_settings = settings.DATABASES['default']
            timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
            filename = f"backup_{timestamp}.sql"
            backup_dir = os.path.join(settings.BASE_DIR, 'backups')
            os.makedirs(backup_dir, exist_ok=True)
            filepath = os.path.join(backup_dir, filename)

            env = os.environ.copy()
            env['PGPASSWORD'] = db_settings['PASSWORD']

            result = subprocess.run(
                [
                    'pg_dump',
                    '-h', db_settings['HOST'],
                    '-p', str(db_settings.get('PORT', '5432')),
                    '-U', db_settings['USER'],
                    '-d', db_settings['NAME'],
                    '-f', filepath,
                ],
                env=env,
                capture_output=True,
                text=True,
            )

            if result.returncode == 0:
                backup.file = f"backups/{filename}"
                backup.file_size = os.path.getsize(filepath)
                backup.status = 'completed'
                backup.save()
            else:
                backup.status = 'failed'
                backup.notes = result.stderr[:500]
                backup.save()
        except Exception as e:
            backup.status = 'failed'
            backup.notes = str(e)[:500]
            backup.save()

    @action(detail=True, methods=['post'])
    def restore(self, request, pk=None):
        backup = self.get_object()
        if backup.status != 'completed' or not backup.file:
            return Response({'detail': 'Backup file not available.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            db_settings = settings.DATABASES['default']
            filepath = os.path.join(settings.MEDIA_ROOT, backup.file.name)

            env = os.environ.copy()
            env['PGPASSWORD'] = db_settings['PASSWORD']

            result = subprocess.run(
                [
                    'psql',
                    '-h', db_settings['HOST'],
                    '-p', str(db_settings.get('PORT', '5432')),
                    '-U', db_settings['USER'],
                    '-d', db_settings['NAME'],
                    '-f', filepath,
                ],
                env=env,
                capture_output=True,
                text=True,
            )

            if result.returncode == 0:
                return Response({'detail': 'Database restored successfully.'})
            else:
                return Response(
                    {'detail': f'Restore failed: {result.stderr[:500]}'},
                    status=status.HTTP_500_INTERNAL_SERVER_ERROR,
                )
        except Exception as e:
            return Response(
                {'detail': f'Restore failed: {str(e)}'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

    @action(detail=True, methods=['get'])
    def download(self, request, pk=None):
        backup = self.get_object()
        if not backup.file:
            return Response({'detail': 'File not found.'}, status=status.HTTP_404_NOT_FOUND)
        return FileResponse(backup.file.open(), as_attachment=True, filename=os.path.basename(backup.file.name))
