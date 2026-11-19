from django.contrib import admin
from .models import (FeeHead, FeeStructure, Invoice, InvoiceItem, Refund,
                     Expense, StudentFeeSetup, AdvancePayment, AdvancePaymentItem,
                     DebitNote, DebitNoteItem, CreditNote, CreditNoteItem,
                     FeeCategory, Discount, Fine)


@admin.register(FeeHead)
class FeeHeadAdmin(admin.ModelAdmin):
    list_display = ['name', 'code', 'condition', 'is_active']
    list_filter = ['condition', 'is_active']


@admin.register(FeeStructure)
class FeeStructureAdmin(admin.ModelAdmin):
    list_display = ['class_room', 'fee_head', 'amount', 'academic_year']
    list_filter = ['class_room', 'academic_year']


class InvoiceItemInline(admin.TabularInline):
    model = InvoiceItem
    extra = 0
    can_delete = False
    readonly_fields = ['fee_head', 'amount', 'month']


class RefundInline(admin.TabularInline):
    model = Refund
    extra = 0
    can_delete = False


@admin.register(Invoice)
class InvoiceAdmin(admin.ModelAdmin):
    list_display = ['invoice_no', 'student', 'status', 'amount_paid', 'issue_date', 'due_date']
    list_filter = ['status', 'academic_year']
    search_fields = ['invoice_no', 'student__first_name', 'student__admission_no']
    inlines = [InvoiceItemInline, RefundInline]

    def has_delete_permission(self, request, obj=None):
        # Delete via API (validates paid/refunds) or the reset-financials flow.
        return False


@admin.register(Refund)
class RefundAdmin(admin.ModelAdmin):
    list_display = ['invoice', 'amount', 'refund_mode', 'date']
    list_filter = ['refund_mode']

    def has_delete_permission(self, request, obj=None):
        # Delete via fee-collection (voids + restores invoice) instead.
        return False


@admin.register(Expense)
class ExpenseAdmin(admin.ModelAdmin):
    list_display = ['title', 'category', 'amount', 'date', 'payment_mode']
    list_filter = ['category', 'payment_mode']
    search_fields = ['title', 'paid_to']


@admin.register(StudentFeeSetup)
class StudentFeeSetupAdmin(admin.ModelAdmin):
    list_display = ['student', 'fee_head', 'rate', 'discount', 'student_rate', 'academic_year']
    list_filter = ['academic_year', 'fee_head']
    search_fields = ['student__first_name', 'student__admission_no']


@admin.register(FeeCategory)
class FeeCategoryAdmin(admin.ModelAdmin):
    list_display = ['name', 'is_active']
    list_filter = ['is_active']
    search_fields = ['name']


@admin.register(Discount)
class DiscountAdmin(admin.ModelAdmin):
    list_display = ['name', 'discount_type', 'value', 'is_active']
    list_filter = ['discount_type', 'is_active']
    search_fields = ['name']


@admin.register(Fine)
class FineAdmin(admin.ModelAdmin):
    list_display = ['name', 'fine_type', 'amount', 'is_active']
    list_filter = ['fine_type', 'is_active']
    search_fields = ['name']
