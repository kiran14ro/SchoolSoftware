from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import SMSLogViewSet, EmailLogViewSet, NotificationViewSet, SMSTemplateViewSet, EmailTemplateViewSet

router = DefaultRouter()
router.register(r'sms-logs', SMSLogViewSet)
router.register(r'email-logs', EmailLogViewSet)
router.register(r'notifications', NotificationViewSet, basename='notification')
router.register(r'sms-templates', SMSTemplateViewSet)
router.register(r'email-templates', EmailTemplateViewSet)

urlpatterns = [
    path('', include(router.urls)),
]
