from django.contrib import admin
from .models import Category, Product, StockMovement, Purchase, StockAdjustment, Supplier


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ['name', 'description']
    search_fields = ['name']


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = ['name', 'sku', 'category', 'current_stock', 'min_stock_level', 'selling_price', 'is_active']
    list_filter = ['category', 'is_active']
    search_fields = ['name', 'sku', 'barcode']


@admin.register(StockMovement)
class StockMovementAdmin(admin.ModelAdmin):
    list_display = ['product', 'movement_type', 'quantity', 'reference_no', 'created_at']
    list_filter = ['movement_type']
    search_fields = ['product__name', 'reference_no']
    readonly_fields = ['created_at']


@admin.register(Purchase)
class PurchaseAdmin(admin.ModelAdmin):
    list_display = ['product', 'quantity', 'unit_price', 'total_amount', 'supplier', 'purchase_date']
    list_filter = ['purchase_date']
    search_fields = ['product__name', 'supplier', 'invoice_no']
    readonly_fields = ['created_at']


@admin.register(StockAdjustment)
class StockAdjustmentAdmin(admin.ModelAdmin):
    list_display = ['product', 'old_quantity', 'new_quantity', 'difference', 'reason', 'created_at']
    search_fields = ['product__name', 'reason']
    readonly_fields = ['created_at']


@admin.register(Supplier)
class SupplierAdmin(admin.ModelAdmin):
    list_display = ['name', 'company', 'phone', 'email', 'is_active']
    list_filter = ['is_active']
    search_fields = ['name', 'company', 'phone']
