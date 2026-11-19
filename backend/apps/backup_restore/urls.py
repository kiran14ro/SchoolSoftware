from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import BackupViewSet

router = DefaultRouter()
router.register(r'', BackupViewSet)

urlpatterns = [
    path('', include(router.urls)),
]
