from decimal import Decimal

from rest_framework import serializers

from apps.accounting.models import BankAccount, ChartOfAccount
from apps.students.models import AcademicYear, Student
from apps.school.models import FiscalYear

from .models import IncomeAttachment, IncomeCategory, IncomeTransaction


class IncomeCategorySerializer(serializers.ModelSerializer):
    parent_name = serializers.CharField(source='parent.name', read_only=True, default='')
    income_account_name = serializers.CharField(source='income_account.name', read_only=True, default='')
    income_account_code = serializers.CharField(source='income_account.code', read_only=True, default='')
    children_count = serializers.SerializerMethodField()

    class Meta:
        model = IncomeCategory
        fields = [
            'id', 'name', 'code', 'parent', 'parent_name', 'income_account',
            'income_account_name', 'income_account_code', 'default_payment_method',
            'tax_applicable', 'tax_rate', 'description', 'is_active', 'sort_order',
            'children_count', 'created_at', 'updated_at',
        ]
        read_only_fields = ['created_at', 'updated_at']

    def get_children_count(self, obj):
        return obj.children.count()

    def validate_income_account(self, value):
        if value is not None:
            if value.is_group:
                raise serializers.ValidationError(
                    'Cannot map a group account. Select a leaf income ledger.'
                )
            if value.account_type != 'Income':
                raise serializers.ValidationError(
                    'Mapped account must be an Income account.'
                )
        return value

    def validate(self, attrs):
        parent = attrs.get('parent')
        if parent and parent.parent_id is not None:
            raise serializers.ValidationError(
                {'parent': 'Only two levels are supported (category > subcategory).'}
            )
        return attrs


class IncomeAttachmentSerializer(serializers.ModelSerializer):
    uploaded_by_name = serializers.SerializerMethodField()

    class Meta:
        model = IncomeAttachment
        fields = ['id', 'income', 'file', 'name', 'uploaded_by', 'uploaded_by_name', 'created_at']
        read_only_fields = ['uploaded_by', 'created_at']

    def get_uploaded_by_name(self, obj):
        if obj.uploaded_by:
            return getattr(obj.uploaded_by, 'full_name', '') or obj.uploaded_by.username
        return ''


class IncomeTransactionSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source='category.name', read_only=True)
    category_code = serializers.CharField(source='category.code', read_only=True)
    subcategory_name = serializers.CharField(source='subcategory.name', read_only=True, default='')
    income_account_name = serializers.CharField(source='income_account.name', read_only=True, default='')
    income_account_code = serializers.CharField(source='income_account.code', read_only=True, default='')
    deposit_account_name = serializers.CharField(source='deposit_account.name', read_only=True, default='')
    deposit_account_code = serializers.CharField(source='deposit_account.code', read_only=True, default='')
    cash_account_name = serializers.CharField(source='cash_account.name', read_only=True, default='')
    bank_account_name = serializers.CharField(source='bank_account.bank_name', read_only=True, default='')
    bank_account_number = serializers.CharField(source='bank_account.account_no', read_only=True, default='')
    fiscal_year_name = serializers.CharField(source='fiscal_year.name', read_only=True, default='')
    academic_year_name = serializers.CharField(source='academic_year.name', read_only=True, default='')
    voucher_no = serializers.CharField(source='voucher.voucher_no', read_only=True, default='')
    voucher_status = serializers.CharField(source='voucher.status', read_only=True, default='')
    reversal_voucher_no = serializers.CharField(source='reversal_voucher.voucher_no', read_only=True, default='')
    created_by_name = serializers.SerializerMethodField()
    updated_by_name = serializers.SerializerMethodField()
    approved_by_name = serializers.SerializerMethodField()
    cancelled_by_name = serializers.SerializerMethodField()
    reversed_by_name = serializers.SerializerMethodField()
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    payment_method_display = serializers.CharField(source='get_payment_method_display', read_only=True)
    attachments = IncomeAttachmentSerializer(many=True, read_only=True)

    class Meta:
        model = IncomeTransaction
        fields = [
            'id', 'income_no', 'receipt_no', 'title', 'description',
            'reference_number', 'date', 'date_bs', 'fiscal_year', 'fiscal_year_name',
            'academic_year', 'academic_year_name',
            'category', 'category_name', 'category_code',
            'subcategory', 'subcategory_name',
            'source_type', 'source_name', 'source_reference', 'student',
            'student_admission_no', 'student_name', 'class_name', 'section_name',
            'payer_name', 'contact_number', 'address', 'pan_vat_number',
            'amount', 'discount', 'taxable_amount', 'tax_rate', 'tax_amount',
            'net_amount', 'total_amount',
            'payment_method', 'payment_method_display', 'bank_account', 'bank_account_name',
            'bank_account_number', 'cash_account', 'deposit_account', 'deposit_account_name',
            'deposit_account_code', 'cash_account_name', 'income_account',
            'income_account_name', 'income_account_code', 'transaction_reference',
            'cheque_number', 'cheque_bank_name', 'cheque_date', 'cheque_date_bs', 'cheque_status',
            'status', 'status_display', 'source', 'is_system_generated',
            'voucher', 'voucher_no', 'voucher_status', 'reversal_voucher',
            'reversal_voucher_no', 'payment',
            'created_by', 'created_by_name', 'created_at',
            'updated_by', 'updated_by_name', 'updated_at',
            'approved_by', 'approved_by_name', 'approved_at',
            'cancelled_by', 'cancelled_by_name', 'cancelled_at',
            'reversed_by', 'reversed_by_name', 'reversed_at',
            'remarks', 'attachments',
        ]
        read_only_fields = [
            'income_no', 'receipt_no', 'status', 'source', 'is_system_generated',
            'voucher', 'reversal_voucher', 'payment',
            'created_by', 'created_at', 'updated_by', 'updated_at',
            'approved_by', 'approved_at', 'cancelled_by', 'cancelled_at',
            'reversed_by', 'reversed_at',
        ]

    def get_created_by_name(self, obj):
        return _user_name(obj.created_by)

    def get_updated_by_name(self, obj):
        return _user_name(obj.updated_by)

    def get_approved_by_name(self, obj):
        return _user_name(obj.approved_by)

    def get_cancelled_by_name(self, obj):
        return _user_name(obj.cancelled_by)

    def get_reversed_by_name(self, obj):
        return _user_name(obj.reversed_by)


def _user_name(user):
    if not user:
        return ''
    return getattr(user, 'full_name', '') or user.username


class IncomeTransactionWriteSerializer(serializers.ModelSerializer):
    category = serializers.PrimaryKeyRelatedField(
        queryset=IncomeCategory.objects.all(),
        error_messages={'does_not_exist': 'Invalid income category.'},
    )
    subcategory = serializers.PrimaryKeyRelatedField(
        queryset=IncomeCategory.objects.all(), required=False, allow_null=True
    )
    student = serializers.PrimaryKeyRelatedField(
        queryset=Student.objects.all(), required=False, allow_null=True
    )
    fiscal_year = serializers.PrimaryKeyRelatedField(
        queryset=FiscalYear.objects.all(), required=False, allow_null=True
    )
    academic_year = serializers.PrimaryKeyRelatedField(
        queryset=AcademicYear.objects.all(), required=False, allow_null=True
    )
    bank_account = serializers.PrimaryKeyRelatedField(
        queryset=BankAccount.objects.all(), required=False, allow_null=True
    )
    cash_account = serializers.PrimaryKeyRelatedField(
        queryset=ChartOfAccount.objects.all(), required=False, allow_null=True
    )
    deposit_account = serializers.PrimaryKeyRelatedField(
        queryset=ChartOfAccount.objects.all(), required=False, allow_null=True
    )
    income_account = serializers.PrimaryKeyRelatedField(
        queryset=ChartOfAccount.objects.all(), required=False, allow_null=True
    )
    amount = serializers.DecimalField(
        max_digits=15, decimal_places=2, min_value=Decimal('0.01')
    )
    tax_applicable = serializers.BooleanField(required=False)
    status = serializers.ChoiceField(
        choices=['Draft', 'Pending', 'Approved', 'Posted'], required=False, default='Pending'
    )

    class Meta:
        model = IncomeTransaction
        fields = [
            'title', 'description', 'reference_number', 'date', 'date_bs',
            'fiscal_year', 'academic_year', 'category', 'subcategory',
            'source_type', 'source_name', 'source_reference', 'student',
            'payer_name', 'contact_number', 'address', 'pan_vat_number',
            'amount', 'discount', 'tax_rate', 'tax_applicable', 'payment_method',
            'bank_account', 'cash_account', 'deposit_account', 'income_account',
            'transaction_reference', 'cheque_number', 'cheque_bank_name',
            'cheque_date', 'cheque_date_bs', 'cheque_status', 'remarks', 'status',
        ]

    def validate_date(self, value):
        from apps.school.models import FiscalYear
        fy = FiscalYear.objects.filter(start_date__lte=value, end_date__gte=value).first()
        if not fy:
            fy = FiscalYear.objects.filter(is_current=True).first()
        if not fy:
            raise serializers.ValidationError(
                'No fiscal year covers this date. Create/configure fiscal years first.'
            )
        return value

    def validate_reference_number(self, value):
        if value:
            dup = IncomeTransaction.objects.filter(reference_number=value)
            if self.instance:
                dup = dup.exclude(pk=self.instance.pk)
            if dup.exists():
                raise serializers.ValidationError(
                    f'Income with reference number "{value}" already exists (duplicate prevention).'
                )
        return value

    def validate(self, attrs):
        if not attrs.get('title') and not attrs.get('description'):
            raise serializers.ValidationError(
                {'title': 'Title or description is required.'}
            )
        amount = attrs.get('amount') if attrs.get('amount') is not None else getattr(self.instance, 'amount', None)
        discount = attrs.get('discount', 0) or 0
        if amount is not None and discount > amount:
            raise serializers.ValidationError(
                {'discount': 'Discount cannot exceed the amount.'}
            )
        payment_method = attrs.get('payment_method')
        if payment_method in ('Bank', 'Cheque', 'Online Transfer', 'Mobile Banking',
                              'QR', 'Card', 'eSewa', 'Khalti', 'IME Pay'):
            if not attrs.get('bank_account'):
                raise serializers.ValidationError(
                    {'bank_account': 'Select a bank account for this payment method.'}
                )
        if payment_method == 'Cheque' and not attrs.get('cheque_number'):
            raise serializers.ValidationError(
                {'cheque_number': 'Cheque number is required for cheque payments.'}
            )
        return attrs

    def create(self, validated_data):
        from .services import create_income_transaction
        request = self.context.get('request')
        user = request.user if request else None
        create_status = validated_data.pop('status', 'Pending') or 'Pending'
        return create_income_transaction(
            data=validated_data, user=user, status=create_status,
        )

    def update(self, instance, validated_data):
        from .services import update_income_transaction
        request = self.context.get('request')
        user = request.user if request else None
        validated_data.pop('status', None)
        return update_income_transaction(instance, data=validated_data, user=user)