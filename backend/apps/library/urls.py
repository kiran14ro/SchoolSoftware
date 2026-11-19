from django.urls import path, include
from rest_framework.routers import DefaultRouter

from . import views

app_name = 'library'

router = DefaultRouter()

# Catalogue
router.register('publishers', views.PublisherViewSet)
router.register('authors', views.AuthorViewSet)
router.register('categories', views.LibraryCategoryViewSet)
router.register('subjects', views.LibrarySubjectViewSet)
router.register('languages', views.LibraryLanguageViewSet)

# Location
router.register('locations', views.LibraryLocationViewSet)
router.register('racks', views.LibraryRackViewSet)
router.register('shelves', views.LibraryShelfViewSet)

# Books & copies
router.register('books', views.BookViewSet, basename='book')
router.register('copies', views.BookCopyViewSet)

# Membership
router.register('members', views.LibraryMemberViewSet)
router.register('membership-rules', views.MembershipRuleViewSet)

# Circulation
router.register('issues', views.LibraryIssueViewSet, basename='library-issue')
router.register('fines', views.LibraryFineViewSet)
router.register('reservations', views.LibraryReservationViewSet)

# Lost & damaged
router.register('lost-books', views.LibraryLostBookViewSet)
router.register('damage-records', views.LibraryDamageRecordViewSet)

# Acquisition
router.register('suppliers', views.LibrarySupplierViewSet)
router.register('acquisitions', views.LibraryAcquisitionViewSet)
router.register('donations', views.LibraryDonationViewSet)

# Stock verification
router.register('stock-verifications', views.LibraryStockVerificationViewSet)

# Visits
router.register('visits', views.LibraryVisitViewSet)

# Settings
router.register('settings', views.LibrarySettingViewSet, basename='library-setting')

# Audit log
router.register('audit-logs', views.LibraryAuditLogViewSet)

urlpatterns = [
    path('dashboard/', views.LibraryDashboardView.as_view(), name='library-dashboard'),
    path('', include(router.urls)),
]
