from django.contrib import admin

from .models import IncomeAttachment, IncomeCategory, IncomeTransaction


@admin.register(IncomeCategory)
class IncomeCategoryAdmin(admin.ModelAdmin):
    list_display = ['name', 'code', 'income_account', 'default_payment_method',
                    'tax_rate', 'is_active', 'sort_order']
    list_filter = ['is_active', 'tax_applicable']
    search_fields = ['name', 'code']


class IncomeAttachmentInline(admin.TabularInline):
    model = IncomeAttachment
    extra = 0


@admin.register(IncomeTransaction)
class IncomeTransactionAdmin(admin.ModelAdmin):
    list_display = ['income_no', 'receipt_no', 'date', 'category', 'source_name',
                    'payment_method', 'total_amount', 'status', 'created_by']
    list_filter = ['status', 'payment_method', 'source', 'category', 'fiscal_year']
    search_fields = ['income_no', 'receipt_no', 'title', 'source_name', 'payer_name']
    readonly_fields = ['income_no', 'receipt_no', 'created_at', 'updated_at',
                       'approved_at', 'cancelled_at', 'reversed_at']
    inlines = [IncomeAttachmentInline]