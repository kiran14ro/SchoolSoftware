from django.contrib import admin
from .models import Payment, PaymentItem


class PaymentItemInline(admin.TabularInline):
    model = PaymentItem
    extra = 0


@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):
    list_display = ['payment_no', 'student', 'amount', 'payment_mode', 'date']
    list_filter = ['payment_mode', 'academic_year']
    search_fields = ['payment_no', 'student__first_name']
    inlines = [PaymentItemInline]

    def has_delete_permission(self, request, obj=None):
        # Never hard-delete: books would orphan. Use the Reverse action instead.
        return False
