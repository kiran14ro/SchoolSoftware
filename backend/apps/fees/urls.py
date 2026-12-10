from django.urls import path, include
from rest_framework.routers import DefaultRouter
from . import views

app_name = 'fees'

router = DefaultRouter()
router.register('heads', views.FeeHeadViewSet)
router.register('structure', views.FeeStructureViewSet)
router.register('invoices', views.InvoiceViewSet)
router.register('refunds', views.RefundViewSet)
router.register('expenses', views.ExpenseViewSet)
router.register('categories', views.FeeCategoryViewSet)
router.register('discounts', views.DiscountViewSet)
router.register('fines', views.FineViewSet)
router.register('carry-forward-dues', views.CarryForwardDueViewSet)
router.register('student-fee-setups', views.StudentFeeSetupViewSet)
router.register('advance-payments', views.AdvancePaymentViewSet, basename='advance-payment')
router.register('facilities', views.FacilityViewSet)
router.register('student-facilities', views.StudentFacilityViewSet)

urlpatterns = [
    path('receipt-settings/', views.ReceiptSettingView.as_view({
        'get': 'list', 'patch': 'partial_update', 'put': 'partial_update'}),
        name='receipt-settings'),
    path('', include(router.urls)),
]
