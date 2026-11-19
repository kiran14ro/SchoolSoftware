from rest_framework import serializers
from .models import DatabaseBackup


class DatabaseBackupSerializer(serializers.ModelSerializer):
    file_size_display = serializers.SerializerMethodField()
    created_by_name = serializers.CharField(source='created_by.username', read_only=True, default='')

    class Meta:
        model = DatabaseBackup
        fields = [
            'id', 'name', 'backup_type', 'file', 'file_size',
            'file_size_display', 'status', 'notes', 'created_by',
            'created_by_name', 'created_at',
        ]
        read_only_fields = ['id', 'file_size', 'status', 'created_by', 'created_at']

    def get_file_size_display(self, obj):
        if obj.file_size < 1024:
            return f"{obj.file_size} B"
        elif obj.file_size < 1024 * 1024:
            return f"{obj.file_size / 1024:.1f} KB"
        else:
            return f"{obj.file_size / (1024 * 1024):.1f} MB"
