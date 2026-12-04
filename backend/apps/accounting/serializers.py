from django.db import transaction
from rest_framework import serializers

from .models import (
    AccountSeed,
    BankAccount,
    BankReconciliation,
    ChartOfAccount,
    LedgerReport,
    Voucher,
    VoucherItem,
)
from .services import VoucherValidationError, validate_voucher_items


class ChartOfAccountSerializer(serializers.ModelSerializer):
    children = serializers.SerializerMethodField()
    parent_name = serializers.CharField(source='parent.name', read_only=True, allow_null=True)

    class Meta:
        model = ChartOfAccount
        fields = [
            'id', 'name', 'code', 'account_type', 'parent', 'parent_name',
            'is_group', 'description', 'opening_balance', 'is_active',
            'created_at', 'updated_at', 'children',
        ]
        read_only_fields = ['created_at', 'updated_at']

    def get_children(self, obj):
        children = obj.children.all()
        if children:
            return ChartOfAccountSerializer(children, many=True).data
        return []


class VoucherItemSerializer(serializers.ModelSerializer):
    voucher = serializers.PrimaryKeyRelatedField(
        queryset=Voucher.objects.all(), required=False
    )
    account_name = serializers.CharField(source='account.name', read_only=True, default='')
    account_code = serializers.CharField(source='account.code', read_only=True, default='')

    class Meta:
        model = VoucherItem
        fields = [
            'id', 'voucher', 'account', 'account_name', 'account_code', 'debit', 'credit',
            'narration', 'student',
        ]
        read_only_fields = ['id', 'account_name', 'account_code']

    def validate(self, attrs):
        debit = attrs.get('debit', 0) or 0
        credit = attrs.get('credit', 0) or 0
        if debit < 0 or credit < 0:
            raise serializers.ValidationError('Debit and credit amounts cannot be negative.')
        if debit > 0 and credit > 0:
            raise serializers.ValidationError(
                'A line item must be either a debit or a credit, not both.'
            )
        if debit == 0 and credit == 0:
            raise serializers.ValidationError('A line item must have a debit or credit amount.')
        return attrs


class VoucherSerializer(serializers.ModelSerializer):
    items = VoucherItemSerializer(many=True, read_only=True)
    total_debit = serializers.SerializerMethodField()
    total_credit = serializers.SerializerMethodField()
    payment_method = serializers.SerializerMethodField()
    created_by_name = serializers.CharField(source='created_by.get_full_name', read_only=True, default='')

    class Meta:
        model = Voucher
        fields = [
            'id', 'voucher_no', 'voucher_type', 'date', 'date_bs', 'fiscal_year',
            'description', 'total_amount', 'total_debit', 'total_credit', 'payment_method', 'status', 'created_by', 'created_by_name',
            'approved_by', 'ref_no', 'created_at', 'updated_at', 'items',
        ]
        read_only_fields = [
            'voucher_no', 'created_by', 'created_by_name', 'created_at', 'updated_at', 'items', 'total_debit', 'total_credit', 'payment_method',
        ]

    def get_total_debit(self, obj):
        items = getattr(obj, '_prefetched_objects_cache', {}).get('items')
        seq = items if items is not None else obj.items.all()
        return sum((i.debit or 0) for i in seq)

    def get_total_credit(self, obj):
        items = getattr(obj, '_prefetched_objects_cache', {}).get('items')
        seq = items if items is not None else obj.items.all()
        return sum((i.credit or 0) for i in seq)

    def get_payment_method(self, obj):
        parts = [obj.description or '', obj.ref_no or '']
        items = getattr(obj, '_prefetched_objects_cache', {}).get('items')
        seq = items if items is not None else obj.items.all()
        for it in seq:
            try:
                parts.append(it.account.name or '')
            except Exception:
                pass
        text = ' '.join(parts).lower()
        for key, label in [('esewa','eSewa'), ('khalti','Khalti'), ('fonepay','FonePay'), ('connectips','ConnectIPS'), ('cheque','Cheque'), ('bank','Bank'), ('cash','Cash')]:
            if key in text:
                return label
        return '' 

    @transaction.atomic
    def create(self, validated_data):
        items_data = validated_data.pop('items', [])
        voucher = Voucher.objects.create(**validated_data)
        for item_data in items_data:
            VoucherItem.objects.create(voucher=voucher, **item_data)
        return voucher


class VoucherWriteSerializer(serializers.ModelSerializer):
    items = VoucherItemSerializer(many=True)

    class Meta:
        model = Voucher
        fields = [
            'id', 'voucher_no', 'voucher_type', 'date', 'fiscal_year',
            'description', 'total_amount', 'status', 'created_by',
            'approved_by', 'ref_no', 'created_at', 'updated_at', 'items',
        ]
        read_only_fields = [
            'voucher_no', 'created_by', 'created_at', 'updated_at',
        ]

    @transaction.atomic
    def create(self, validated_data):
        items_data = validated_data.pop('items')
        voucher = Voucher.objects.create(**validated_data)
        for item_data in items_data:
            VoucherItem.objects.create(voucher=voucher, **item_data)
        return voucher

    def validate(self, attrs):
        items = attrs.get('items', [])
        try:
            validate_voucher_items([{'account': i['account'], 'debit': i.get('debit', 0), 'credit': i.get('credit', 0)} for i in items])
        except VoucherValidationError as exc:
            raise serializers.ValidationError(str(exc))
        return attrs

    @transaction.atomic
    def update(self, instance, validated_data):
        if instance.status != 'Draft':
            raise serializers.ValidationError(
                {'detail': 'Only draft vouchers can be edited.'}
            )
        items_data = validated_data.pop('items', None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()
        if items_data is not None:
            instance.items.all().delete()
            for item_data in items_data:
                VoucherItem.objects.create(voucher=instance, **item_data)
        return instance


class LedgerReportSerializer(serializers.ModelSerializer):
    # The ledger table renders code/name, but the raw FK only exposes an id.
    # Expose the account details so ledger, cash book and print pages show
    # real values instead of '?' / a bare number.
    account_code = serializers.CharField(source='account.code', read_only=True)
    account_name = serializers.CharField(source='account.name', read_only=True)
    account_type = serializers.CharField(source='account.account_type', read_only=True)
    fiscal_year_name = serializers.SerializerMethodField()

    class Meta:
        model = LedgerReport
        fields = [
            'id', 'account', 'account_code', 'account_name', 'account_type',
            'fiscal_year', 'fiscal_year_name', 'opening_balance',
            'total_debit', 'total_credit', 'closing_balance', 'last_updated',
        ]
        read_only_fields = [
            'id', 'account_code', 'account_name', 'account_type',
            'fiscal_year_name', 'opening_balance', 'total_debit',
            'total_credit', 'closing_balance', 'last_updated',
        ]

    def get_fiscal_year_name(self, obj):
        return obj.fiscal_year.name if obj.fiscal_year else ''


class BankReconciliationSerializer(serializers.ModelSerializer):
    account_name = serializers.CharField(source='account.name', read_only=True)

    class Meta:
        model = BankReconciliation
        fields = [
            'id', 'account', 'account_name', 'statement_date', 'bank_balance',
            'book_balance', 'difference', 'is_reconciled',
            'reconciled_date', 'notes', 'created_at',
        ]
        read_only_fields = ['id', 'created_at']


class BankAccountSerializer(serializers.ModelSerializer):
    class Meta:
        model = BankAccount
        fields = '__all__'
        read_only_fields = ['created_at', 'updated_at']


class AccountSeedSerializer(serializers.ModelSerializer):
    class Meta:
        model = AccountSeed
        fields = ['id', 'seeded', 'created_at']
        read_only_fields = ['id', 'created_at']
