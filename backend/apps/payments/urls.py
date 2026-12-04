from django.urls import path, include
from rest_framework.routers import DefaultRouter
from . import views

app_name = 'payments'

router = DefaultRouter()
# Register named prefixes before the catch-all empty prefix; otherwise the
# PaymentViewSet detail route swallows /payments/gateway-configs/ etc.
router.register('gateway-configs', views.PaymentGatewayConfigViewSet, basename='gateway-config')
router.register('online-transactions', views.OnlinePaymentTransactionViewSet, basename='online-transaction')
router.register('', views.PaymentViewSet)

urlpatterns = [
    path('', include(router.urls)),
]
