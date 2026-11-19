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

    class Meta:
        model = ChartOfAccount
        fields = [
            'id', 'name', 'code', 'account_type', 'parent', 'parent',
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

    class Meta:
        model = VoucherItem
        fields = [
            'id', 'voucher', 'account', 'debit', 'credit',
            'narration', 'student',
        ]
        read_only_fields = ['id']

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

    class Meta:
        model = Voucher
        fields = [
            'id', 'voucher_no', 'voucher_type', 'date', 'fiscal_year',
            'description', 'total_amount', 'status', 'created_by',
            'approved_by', 'ref_no', 'created_at', 'updated_at', 'items',
        ]
        read_only_fields = [
            'voucher_no', 'created_by', 'created_at', 'updated_at', 'items',
        ]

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
    class Meta:
        model = LedgerReport
        fields = [
            'id', 'account', 'fiscal_year', 'opening_balance',
            'total_debit', 'total_credit', 'closing_balance', 'last_updated',
        ]
        read_only_fields = [
            'id', 'opening_balance', 'total_debit', 'total_credit',
            'closing_balance', 'last_updated',
        ]


class BankReconciliationSerializer(serializers.ModelSerializer):
    class Meta:
        model = BankReconciliation
        fields = [
            'id', 'account', 'statement_date', 'bank_balance',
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
