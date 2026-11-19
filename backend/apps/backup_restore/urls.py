from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import AutoBackupView, BackupViewSet

router = DefaultRouter()
router.register(r'', BackupViewSet)

urlpatterns = [
    # Keep this above the router so `/api/backup/auto/` is not swallowed by
    # the ViewSet's detail route.
    path('auto/', AutoBackupView.as_view(), name='backup-auto'),
    path('', include(router.urls)),
]
