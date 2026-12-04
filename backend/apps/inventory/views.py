from rest_framework import viewsets
from rest_framework.permissions import IsAuthenticated
from .models import Category, Product, StockMovement, Purchase, StockAdjustment, Supplier, AssetDepreciation
from .serializers import (
    CategorySerializer,
    ProductListSerializer,
    ProductDetailSerializer,
    StockMovementSerializer,
    PurchaseSerializer,
    StockAdjustmentSerializer,
    SupplierSerializer,
    AssetDepreciationSerializer,
)


class CategoryViewSet(viewsets.ModelViewSet):
    queryset = Category.objects.all()
    serializer_class = CategorySerializer
    permission_classes = [IsAuthenticated]


class ProductViewSet(viewsets.ModelViewSet):
    queryset = Product.objects.select_related('category').all()
    permission_classes = [IsAuthenticated]
    filterset_fields = ['category', 'is_active']
    search_fields = ['name', 'sku']

    def get_serializer_class(self):
        if self.action == 'list':
            return ProductListSerializer
        return ProductDetailSerializer


class StockMovementViewSet(viewsets.ModelViewSet):
    queryset = StockMovement.objects.select_related('product', 'created_by').all()
    serializer_class = StockMovementSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ['product', 'movement_type']


class PurchaseViewSet(viewsets.ModelViewSet):
    queryset = Purchase.objects.select_related('product', 'supplier').all()
    serializer_class = PurchaseSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ['supplier', 'product']

    def get_queryset(self):
        qs = super().get_queryset()
        p = self.request.query_params
        if p.get('from_date'):
            qs = qs.filter(purchase_date__gte=p['from_date'])
        if p.get('to_date'):
            qs = qs.filter(purchase_date__lte=p['to_date'])
        return qs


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


class AssetDepreciationViewSet(viewsets.ModelViewSet):
    queryset = AssetDepreciation.objects.select_related('asset').all()
    serializer_class = AssetDepreciationSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ['asset']
