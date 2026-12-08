from django.urls import path, include
from rest_framework.routers import DefaultRouter

from . import views

app_name = 'homework'

router = DefaultRouter()
router.register(r'homeworks', views.HomeworkViewSet, basename='homework')

urlpatterns = [
    path('', include(router.urls)),
]
