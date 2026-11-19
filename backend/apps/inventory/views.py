from rest_framework import viewsets
from rest_framework.permissions import IsAuthenticated
from .models import Category, Product, StockMovement, Purchase, StockAdjustment, Supplier
from .serializers import (
    CategorySerializer,
    ProductListSerializer,
    ProductDetailSerializer,
    StockMovementSerializer,
    PurchaseSerializer,
    StockAdjustmentSerializer,
    SupplierSerializer,
)


class CategoryViewSet(viewsets.ModelViewSet):
    queryset = Category.objects.all()
    serializer_class = CategorySerializer
    permission_classes = [IsAuthenticated]


class ProductViewSet(viewsets.ModelViewSet):
    queryset = Product.objects.select_related('category').all()
    permission_classes = [IsAuthenticated]

    def get_serializer_class(self):
        if self.action == 'list':
            return ProductListSerializer
        return ProductDetailSerializer


class StockMovementViewSet(viewsets.ModelViewSet):
    queryset = StockMovement.objects.select_related('product', 'created_by').all()
    serializer_class = StockMovementSerializer
    permission_classes = [IsAuthenticated]


class PurchaseViewSet(viewsets.ModelViewSet):
    queryset = Purchase.objects.select_related('product').all()
    serializer_class = PurchaseSerializer
    permission_classes = [IsAuthenticated]


class StockAdjustmentViewSet(viewsets.ModelViewSet):
    queryset = StockAdjustment.objects.select_related('product', 'created_by').all()
    serializer_class = StockAdjustmentSerializer
    permission_classes = [IsAuthenticated]


class SupplierViewSet(viewsets.ModelViewSet):
    queryset = Supplier.objects.all()
    serializer_class = SupplierSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ['is_active']
    search_fields = ['name', 'company', 'phone']
