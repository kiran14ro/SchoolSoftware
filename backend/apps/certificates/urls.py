from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import CertificateTemplateViewSet, CertificateViewSet

router = DefaultRouter()
router.register(r'templates', CertificateTemplateViewSet)
router.register(r'', CertificateViewSet)

urlpatterns = [
    path('', include(router.urls)),
]
