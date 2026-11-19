from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    AuditLogViewSet, LoginHistoryViewSet, UserSessionViewSet,
    SecurityLogViewSet, UserActivityLogViewSet, AuditDashboardView,
)

router = DefaultRouter()
router.register(r'logs', AuditLogViewSet)
router.register(r'login-history', LoginHistoryViewSet)
router.register(r'sessions', UserSessionViewSet)
router.register(r'security', SecurityLogViewSet)
router.register(r'activities', UserActivityLogViewSet)
router.register(r'dashboard', AuditDashboardView, basename='audit-dashboard')

urlpatterns = [
    path('', include(router.urls)),
]
