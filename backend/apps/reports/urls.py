from django.urls import path
from . import views

app_name = 'reports'

urlpatterns = [
    path('outstanding/', views.OutstandingReportView.as_view(), name='outstanding'),
    path('partial-payments/', views.PartialPaymentsView.as_view(), name='partial-payments'),
    path('collection/', views.CollectionSummaryView.as_view(), name='collection'),
    path('dashboard/', views.DashboardView.as_view(), name='dashboard'),
    path('accountant-dashboard/', views.AccountantDashboardView.as_view(), name='accountant-dashboard'),
    path('carry-forward-dues/', views.CarryForwardDuesReportView.as_view(), name='carry-forward-dues'),
    path('applied-fines/', views.AppliedFinesView.as_view(), name='applied-fines'),
    path('applied-fines/summary/', views.AppliedFinesSummaryView.as_view(), name='applied-fines-summary'),
    path('yearly-collection/', views.YearlyCollectionReportView.as_view(), name='yearly-collection-report'),
    path('refund/', views.RefundReportView.as_view(), name='refund-report'),
    path('class-wise-collection/', views.ClassWiseCollectionReportView.as_view(), name='class-wise-collection'),
]
