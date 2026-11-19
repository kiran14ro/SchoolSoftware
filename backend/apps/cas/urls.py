from django.urls import path, include
from rest_framework.routers import DefaultRouter
from . import views

app_name = 'cas'

router = DefaultRouter()
router.register('terms', views.CASTermViewSet)
router.register('rubrics', views.CASRubricLevelViewSet)
router.register('indicators', views.LearningIndicatorViewSet)
router.register('frameworks', views.AssessmentFrameworkViewSet)
router.register('batches', views.CASBatchViewSet)
router.register('assessments', views.CASAssessmentViewSet)
router.register('remedials', views.RemedialAssessmentViewSet)

urlpatterns = [
    path('', include(router.urls)),
    path('dashboard/', views.CASDashboardView.as_view(), name='cas-dashboard'),
    path('progress/', views.CASProgressView.as_view(), name='cas-progress'),
    path('class-report/', views.CASClassReportView.as_view(), name='cas-class-report'),
]
