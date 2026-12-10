from django.urls import path, include
from rest_framework.routers import DefaultRouter
from . import views

app_name = 'examination'

router = DefaultRouter()
router.register('exam-types', views.ExamTypeViewSet)
router.register('exams', views.ExamViewSet)
router.register('subjects', views.SubjectViewSet)
router.register('marks', views.MarksEntryViewSet)
router.register('grades', views.GradeViewSet)
router.register('progress-cards', views.ProgressCardViewSet)
router.register('remarks', views.RemarkViewSet)
router.register('extra-subject-marks', views.ExtraSubjectMarkViewSet)
router.register('exam-routines', views.ExamRoutineViewSet)
router.register('class-routines', views.ClassRoutineViewSet)
router.register('cas-activities', views.CASActivityViewSet)
router.register('cas-marks', views.CASMarkViewSet)
router.register('learning-evaluations', views.LearningEvaluationViewSet)
router.register('divisions', views.DivisionViewSet)
router.register('exam-placements', views.ExamPlacementViewSet)
router.register('mark-derivations', views.MarkDerivationMethodViewSet)
router.register('evaluation-components', views.EvaluationComponentViewSet)
router.register('cas-titles', views.CASTitleViewSet)

urlpatterns = [
    path('', include(router.urls)),
    path('marks-ledger/', views.MarksLedgerView.as_view(), name='marks-ledger'),
    path('result-publish-settings/', views.ResultPublishSettingView.as_view({
        'get': 'list', 'patch': 'partial_update', 'put': 'partial_update'}),
        name='result-publish-settings'),
]
