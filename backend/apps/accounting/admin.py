from django.contrib import admin

from .models import (
    AccountSeed,
    BankAccount,
    BankReconciliation,
    ChartOfAccount,
    LedgerReport,
    Voucher,
    VoucherItem,
)


@admin.register(ChartOfAccount)
class ChartOfAccountAdmin(admin.ModelAdmin):
    list_display = ['code', 'name', 'account_type', 'is_group', 'is_active']
    list_filter = ['account_type', 'is_group', 'is_active']
    search_fields = ['code', 'name']
    ordering = ['code']


class VoucherItemInline(admin.TabularInline):
    model = VoucherItem
    extra = 1
    fields = ['account', 'debit', 'credit', 'narration', 'student']


@admin.register(Voucher)
class VoucherAdmin(admin.ModelAdmin):
    list_display = ['voucher_no', 'voucher_type', 'date', 'total_amount', 'status']
    list_filter = ['voucher_type', 'status', 'date']
    search_fields = ['voucher_no', 'ref_no', 'description']
    readonly_fields = ['voucher_no', 'created_at', 'updated_at']
    inlines = [VoucherItemInline]


@admin.register(VoucherItem)
class VoucherItemAdmin(admin.ModelAdmin):
    list_display = ['voucher', 'account', 'debit', 'credit']
    list_filter = ['account']
    search_fields = ['voucher__voucher_no', 'account__name', 'narration']


@admin.register(LedgerReport)
class LedgerReportAdmin(admin.ModelAdmin):
    list_display = ['account', 'fiscal_year', 'opening_balance', 'total_debit', 'total_credit', 'closing_balance']
    list_filter = ['fiscal_year']
    search_fields = ['account__name', 'account__code']


@admin.register(BankReconciliation)
class BankReconciliationAdmin(admin.ModelAdmin):
    list_display = ['account', 'statement_date', 'bank_balance', 'book_balance', 'is_reconciled']
    list_filter = ['is_reconciled', 'statement_date']


@admin.register(AccountSeed)
class AccountSeedAdmin(admin.ModelAdmin):
    list_display = ['seeded', 'created_at']


@admin.register(BankAccount)
class BankAccountAdmin(admin.ModelAdmin):
    list_display = ['bank_name', 'account_name', 'account_no', 'account_type', 'current_balance', 'is_active']
    list_filter = ['account_type', 'is_active']
    search_fields = ['bank_name', 'account_name', 'account_no']
