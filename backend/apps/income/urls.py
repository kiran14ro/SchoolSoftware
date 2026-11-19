from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    IncomeCategoryViewSet,
    IncomeTransactionViewSet,
    IncomeDashboardView,
    IncomeReportView,
)

router = DefaultRouter()
router.register(r'categories', IncomeCategoryViewSet, basename='incomecategory')
router.register(r'transactions', IncomeTransactionViewSet, basename='incometransaction')

urlpatterns = [
    path('', include(router.urls)),
    path('transactions/', IncomeTransactionViewSet.as_view({'get': 'list', 'post': 'create'}), name='income-list'),
    path('dashboard/', IncomeDashboardView.as_view(), name='income-dashboard'),
    path('reports/', IncomeReportView.as_view(), name='income-reports'),
]