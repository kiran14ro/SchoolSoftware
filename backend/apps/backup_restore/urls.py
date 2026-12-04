from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import AutoBackupView, BackupViewSet, LegacyBackupView

router = DefaultRouter()
router.register(r'', BackupViewSet)

urlpatterns = [
    # Keep these above the router so they are not swallowed by the ViewSet's
    # detail route (e.g. `/api/backup/legacy/`).
    path('auto/', AutoBackupView.as_view(), name='backup-auto'),
    path('legacy/', LegacyBackupView.as_view(), name='backup-legacy'),
    path('', include(router.urls)),
]
