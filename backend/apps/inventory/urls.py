from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    CategoryViewSet,
    ProductViewSet,
    StockMovementViewSet,
    PurchaseViewSet,
    StockAdjustmentViewSet,
    SupplierViewSet,
    AssetDepreciationViewSet,
)

router = DefaultRouter()
router.register(r'categories', CategoryViewSet)
router.register(r'products', ProductViewSet)
router.register(r'stock-movements', StockMovementViewSet)
router.register(r'purchases', PurchaseViewSet)
router.register(r'stock-adjustments', StockAdjustmentViewSet)
router.register(r'suppliers', SupplierViewSet)
router.register(r'asset-depreciations', AssetDepreciationViewSet)

urlpatterns = [
    path('', include(router.urls)),
]
