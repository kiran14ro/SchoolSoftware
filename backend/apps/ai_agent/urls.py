from django.urls import path, include
from rest_framework.routers import DefaultRouter
from . import views

router = DefaultRouter()
router.register(r'settings', views.AISettingsViewSet, basename='ai-settings')
router.register(r'conversations', views.ConversationViewSet, basename='ai-conversations')
router.register(r'tool-logs', views.AIToolLogViewSet, basename='ai-tool-logs')
router.register(r'usage-logs', views.AIUsageLogViewSet, basename='ai-usage-logs')
router.register(r'agents', views.AIAgentViewSet, basename='ai-agents')
router.register(r'tasks', views.AITaskViewSet, basename='ai-tasks')
router.register(r'task-logs', views.AITaskLogViewSet, basename='ai-task-logs')
router.register(r'audit-logs', views.AIAuditLogViewSet, basename='ai-audit-logs')
router.register(r'notifications', views.AINotificationViewSet, basename='ai-notifications')

urlpatterns = [
    path('', include(router.urls)),
    path('dashboard-stats/', views.ai_dashboard_stats, name='ai-dashboard-stats'),
]
