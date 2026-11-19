from django.db import models
from django.conf import settings

BACKUP_STATUS = [
    ('running', 'Running'),
    ('completed', 'Completed'),
    ('failed', 'Failed'),
]

BACKUP_TYPE = [
    ('full', 'Full Database'),
    ('schema', 'Schema Only'),
    ('data', 'Data Only'),
    ('media', 'Media Files Only'),
]


class DatabaseBackup(models.Model):
    name = models.CharField(max_length=100)
    backup_type = models.CharField(max_length=10, choices=BACKUP_TYPE, default='full')
    file = models.FileField(upload_to='backups/', null=True, blank=True)
    file_size = models.BigIntegerField(default=0)
    status = models.CharField(max_length=10, choices=BACKUP_STATUS, default='running')
    notes = models.TextField(blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'database_backups'
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.name} ({self.get_backup_type_display()}) - {self.status}"
