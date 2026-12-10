from django.urls import path, include
from rest_framework.routers import DefaultRouter
from . import views

app_name = 'students'

router = DefaultRouter()
router.register('academic-years', views.AcademicYearViewSet)
router.register('classrooms', views.ClassRoomViewSet)
router.register('sections', views.SectionViewSet)
router.register('types', views.StudentTypeViewSet)
router.register('batches', views.StudentBatchViewSet)
router.register('groups', views.StudentGroupViewSet)
router.register('subtypes', views.StudentSubtypeViewSet)
router.register('castes', views.StudentCasteViewSet)
router.register('hobbies', views.StudentHobbyViewSet)
router.register('guardian-relations', views.GuardianRelationViewSet)
router.register('guardian-groups', views.GuardianGroupViewSet)
router.register('faculties', views.FacultyViewSet)
router.register('levels', views.LevelViewSet)
router.register('programs', views.ProgramViewSet)
router.register('document-names', views.DocumentNameViewSet)
router.register('guardians', views.GuardianViewSet)
router.register('documents', views.StudentDocumentViewSet)
router.register('medical', views.StudentMedicalViewSet)
router.register('history', views.StudentHistoryViewSet)
router.register('promotions', views.StudentPromotionViewSet)
router.register('teacher-subjects', views.TeacherSubjectViewSet)
router.register('scholarships', views.ScholarshipViewSet)
router.register('admission-applications', views.AdmissionApplicationViewSet)
router.register('class-subject-mappings', views.ClassSubjectMappingViewSet)
router.register('', views.StudentViewSet)

urlpatterns = [
    path('', include(router.urls)),
]
