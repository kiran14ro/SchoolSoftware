from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (SMSLogViewSet, EmailLogViewSet, NotificationViewSet, SMSTemplateViewSet,
                    EmailTemplateViewSet, SMSSettingView, EmailSettingView,
                    NotificationSettingView)

router = DefaultRouter()
router.register(r'sms-logs', SMSLogViewSet)
router.register(r'email-logs', EmailLogViewSet)
router.register(r'notifications', NotificationViewSet, basename='notification')
router.register(r'sms-templates', SMSTemplateViewSet)
router.register(r'email-templates', EmailTemplateViewSet)

urlpatterns = [
    path('sms-settings/', SMSSettingView.as_view({
        'get': 'list', 'patch': 'partial_update', 'put': 'partial_update'}),
        name='sms-settings'),
    path('notification-settings/', NotificationSettingView.as_view({
        'get': 'list', 'patch': 'partial_update', 'put': 'partial_update'}),
        name='notification-settings'),
    path('email-settings/', EmailSettingView.as_view({
        'get': 'list', 'patch': 'partial_update', 'put': 'partial_update'}),
        name='email-settings'),
    path('', include(router.urls)),
]
