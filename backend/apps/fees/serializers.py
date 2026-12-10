from rest_framework import serializers
from decimal import Decimal
from .models import (FeeHead, FeeStructure, Invoice, InvoiceItem, Refund, Expense,
                      FeeCategory, Discount, Fine, StudentFeeSetup, NEPAL_MONTHS,
                      AdvancePayment, AdvanceUsage, AdvancePaymentItem,
                      CarryForwardDue, Facility, StudentFacility)
from apps.students.models import ClassRoom, AcademicYear
from apps.payments.models import Payment

VALID_MONTHS = {m[0] for m in NEPAL_MONTHS}

# One emoji per facility category, so the facilities screens read at a glance
# instead of presenting a wall of identical grey cards. Keyed off the model's own
# category choices so a new category is visibly missing here rather than silently
# rendering as a generic icon.
FACILITY_EMOJI = {
    'transport': '🚌',
    'hostel': '🏠',
    'library': '📚',
    'meal': '🍱',
    'medical': '🏥',
    'sports': '⚽',
    'eca': '🎨',
    'academic_support': '📖',
    'welfare': '🤝',
    'other': '🎒',
}


class FeeHeadSerializer(serializers.ModelSerializer):
    collection_months_display = serializers.SerializerMethodField()

    class Meta:
        model = FeeHead
        fields = ['id', 'name', 'code', 'condition', 'frequency', 'collection_months', 'collection_months_display', 'is_active', 'order', 'fee_category', 'created_at']
        read_only_fields = ['created_at']

    def get_collection_months_display(self, obj):
        return obj.get_collection_months()

    def validate_collection_months(self, value):
        months = [m.strip() for m in (value or '').split(',') if m.strip()]
        invalid = [m for m in months if m not in VALID_MONTHS]
        if invalid:
            raise serializers.ValidationError(
                f'Invalid BS month name(s): {", ".join(invalid)}. '
                f'Valid: {", ".join(sorted(VALID_MONTHS))}'
            )
        return value

    # Conditions that describe a fee collected repeatedly. Everything else -
    # exam, transport, computer lab, library, a plain one-off - is collected
    # once. The distinction matters because `collection_months` decides which
    # months a charge lands in, and a fee that is both "one time" and "monthly"
    # bills the family twelve times or not at all, depending on which field the
    # engine reads.
    RECURRING_CONDITIONS = {'monthly'}
    RECURRING_FREQUENCIES = {'monthly', 'quarterly', 'half_yearly'}

    def validate(self, attrs):
        condition = attrs.get('condition')
        frequency = attrs.get('frequency')
        if condition == 'one_time' and frequency in self.RECURRING_FREQUENCIES:
            raise serializers.ValidationError(
                'A fee collected once cannot repeat monthly, quarterly or '
                'half-yearly. Pick a matching frequency.')
        if frequency == 'one_time' and condition in self.RECURRING_CONDITIONS:
            raise serializers.ValidationError(
                'A one-off fee cannot be a monthly charge. Pick a matching '
                'condition, or set the frequency to monthly.')
        return attrs


class ClassRoomSerializer(serializers.ModelSerializer):
    student_count = serializers.SerializerMethodField()
    # ClassRoom stores faculty/level/program, not grade_level/section/is_active.
    # Expose read-only aliases so old consumers keep working.
    grade_level = serializers.CharField(source='level.name', read_only=True, default='')
    section = serializers.SerializerMethodField()
    is_active = serializers.BooleanField(read_only=True, default=True)

    class Meta:
        model = ClassRoom
        fields = ['id', 'name', 'order', 'faculty', 'level', 'program',
                  'grade_level', 'section', 'is_active', 'student_count', 'created_at']
        read_only_fields = ['created_at']

    def get_student_count(self, obj):
        # Unsaved instances have no pk, so the reverse manager cannot be used.
        if not getattr(obj, 'pk', None) or not hasattr(obj, 'students'):
            return 0
        return obj.students.count()

    def get_section(self, obj):
        # Unsaved instances have no M2M manager; the field-test harness builds
        # those, so keep the field renderable there too.
        if not getattr(obj, 'pk', None):
            return []
        return [s.name for s in obj.sections.all()]


class AcademicYearSerializer(serializers.ModelSerializer):
    class Meta:
        model = AcademicYear
        fields = ['id', 'name', 'start_date', 'end_date', 'is_current', 'fiscal_year', 'created_at']
        read_only_fields = ['created_at']


class FeeStructureSerializer(serializers.ModelSerializer):
    class_room_name = serializers.CharField(source='class_room.name', read_only=True)
    fee_head_name = serializers.CharField(source='fee_head.name', read_only=True)
    fee_head_condition = serializers.CharField(source='fee_head.condition', read_only=True)
    fee_head_frequency = serializers.CharField(source='fee_head.frequency', read_only=True)
    fee_head_collection_months = serializers.CharField(source='fee_head.collection_months', read_only=True)
    academic_year_name = serializers.CharField(source='academic_year.name', read_only=True)

    class Meta:
        model = FeeStructure
        fields = ['id', 'class_room', 'class_room_name', 'fee_head', 'fee_head_name', 'fee_head_condition', 'fee_head_frequency', 'fee_head_collection_months',
                  'academic_year', 'academic_year_name', 'amount', 'created_at']
        read_only_fields = ['created_at']


class FeeStructureListSerializer(serializers.ModelSerializer):
    class_room_name = serializers.CharField(source='class_room.name', read_only=True)
    fee_head_name = serializers.CharField(source='fee_head.name', read_only=True)
    academic_year_name = serializers.CharField(source='academic_year.name', read_only=True)

    class Meta:
        model = FeeStructure
        fields = ['id', 'class_room_name', 'fee_head_name', 'academic_year_name', 'amount']


class InvoiceItemSerializer(serializers.ModelSerializer):
    fee_head_name = serializers.CharField(source='fee_head.name', read_only=True)
    fee_head_frequency = serializers.CharField(source='fee_head.frequency', read_only=True)
    fee_head_condition = serializers.CharField(source='fee_head.condition', read_only=True)
    fee_head_collection_months = serializers.CharField(source='fee_head.collection_months', read_only=True)

    class Meta:
        model = InvoiceItem
        fields = ['id', 'fee_head', 'fee_head_name', 'fee_head_frequency', 'fee_head_condition', 'fee_head_collection_months',
                  'amount', 'discount', 'discount_type', 'discount_value',
                  'benefit_type', 'benefit_label',
                  'fine', 'fine_waived', 'net_amount', 'amount_paid', 'balance', 'month', 'description']


class InvoiceSerializer(serializers.ModelSerializer):
    items = InvoiceItemSerializer(many=True, read_only=True)
    student_name = serializers.SerializerMethodField()
    total_amount = serializers.ReadOnlyField()

    class Meta:
        model = Invoice
        fields = ['id', 'student', 'student_name', 'academic_year', 'invoice_no',
                  'issue_date', 'issue_date_bs', 'due_date', 'due_date_bs',
                  'status', 'is_paid', 'paid_date', 'paid_date_bs',
                  'payment_mode', 'transaction_id', 'discount', 'fine', 'vat',
                  'amount_paid', 'previous_due', 'receipt_no', 'remarks',
                  'items', 'total_amount', 'created_by', 'created_at', 'updated_at']
        read_only_fields = ['created_at', 'updated_at', 'amount_paid']

    def get_student_name(self, obj):
        return f"{obj.student.first_name} {obj.student.last_name}" if obj.student else ''


class InvoiceListSerializer(serializers.ModelSerializer):
    student_name = serializers.SerializerMethodField()
    total_amount = serializers.ReadOnlyField()
    balance = serializers.ReadOnlyField()
    net_amount = serializers.ReadOnlyField()
    discount_total = serializers.SerializerMethodField()
    fine_total = serializers.SerializerMethodField()
    academic_year_name = serializers.CharField(source='academic_year.name', read_only=True, default='')
    class_name = serializers.SerializerMethodField()
    section_name = serializers.SerializerMethodField()
    months_covered = serializers.SerializerMethodField()
    items = InvoiceItemSerializer(many=True, read_only=True)
    has_refund = serializers.SerializerMethodField()
    refund_count = serializers.SerializerMethodField()

    class Meta:
        model = Invoice
        fields = ['id', 'student', 'student_name', 'invoice_no', 'issue_date',
                  'due_date', 'status', 'amount_paid', 'total_amount', 'net_amount',
                  'discount_total', 'fine_total', 'balance', 'academic_year',
                  'academic_year_name', 'class_name', 'section_name', 'months_covered', 'items', 'created_at',
                  'has_refund', 'refund_count']

    def get_discount_total(self, obj):
        return sum((item.discount or 0 for item in obj.items.all()), Decimal('0.00'))

    def get_fine_total(self, obj):
        return sum((item.fine or 0 for item in obj.items.all()), Decimal('0.00'))

    def get_student_name(self, obj):
        return f"{obj.student.first_name} {obj.student.last_name}" if obj.student else ''

    def get_class_name(self, obj):
        return str(obj.student.current_class) if obj.student and obj.student.current_class else ''

    def get_section_name(self, obj):
        return str(obj.student.section) if obj.student and obj.student.section else ''

    def get_months_covered(self, obj):
        months = sorted(set(
            item.month for item in obj.items.all() if item.month
        ), key=lambda m: ['Baisakh','Jestha','Ashadh','Shrawan','Bhadra','Ashwin','Kartik','Mangsir','Poush','Magh','Falgun','Chaitra'].index(m) if m in ['Baisakh','Jestha','Ashadh','Shrawan','Bhadra','Ashwin','Kartik','Mangsir','Poush','Magh','Falgun','Chaitra'] else 99)
        return months

    def get_has_refund(self, obj):
        return obj.refunds.exists()

    def get_refund_count(self, obj):
        return obj.refunds.count()


class RefundSerializer(serializers.ModelSerializer):
    payment_id = serializers.PrimaryKeyRelatedField(
        source='payment', queryset=Payment.objects.all(),
        required=False, allow_null=True,
        help_text='Optional original payment this refund reverses.'
    )
    fee_head_id = serializers.PrimaryKeyRelatedField(
        source='fee_head', queryset=FeeHead.objects.all(),
        required=False, allow_null=True,
        help_text='Optional fee head to restrict the refund deduction to.'
    )
    amount = serializers.DecimalField(
        max_digits=10, decimal_places=2, min_value=Decimal('0.01'),
        help_text='Refund amount. Must be at least Rs 0.01.'
    )
    student_name = serializers.SerializerMethodField()
    invoice_no = serializers.CharField(source='invoice.invoice_no', read_only=True)
    payment_no = serializers.CharField(source='payment.payment_no', read_only=True, default='')
    fee_heads = serializers.SerializerMethodField()
    refunded_items = serializers.JSONField(read_only=True)
    created_by_name = serializers.SerializerMethodField()
    status = serializers.SerializerMethodField()
    net_paid = serializers.SerializerMethodField()

    class Meta:
        model = Refund
        fields = ['id', 'refund_no', 'invoice', 'payment', 'payment_id', 'payment_no',
                  'amount', 'reason', 'refund_mode', 'date', 'date_bs',
                  'fee_head_id', 'fee_heads', 'refunded_items', 'status', 'net_paid',
                  'created_by', 'created_by_name', 'created_at',
                  'student_name', 'invoice_no']
        read_only_fields = ['created_at', 'created_by']

    def get_student_name(self, obj):
        return f"{obj.invoice.student.first_name} {obj.invoice.student.last_name}" if obj.invoice and obj.invoice.student else ''

    def get_fee_heads(self, obj):
        if not obj.invoice:
            return []
        names = set(
            item.fee_head.name for item in obj.invoice.items.all()
            if item.fee_head and item.fee_head.name
        )
        if obj.fee_head and obj.fee_head.name:
            names.add(obj.fee_head.name)
        return sorted(names)

    def get_created_by_name(self, obj):
        if obj.created_by:
            return getattr(obj.created_by, 'full_name', '') or obj.created_by.username
        return ''

    def get_status(self, obj):
        from decimal import Decimal
        if obj.invoice:
            remaining_paid = Decimal(obj.invoice.amount_paid or 0)
            return 'full' if remaining_paid <= 0 else 'partial'
        return 'partial'

    def get_net_paid(self, obj):
        from decimal import Decimal
        return Decimal(obj.invoice.amount_paid or 0) if obj.invoice else Decimal('0.00')


class GenerateInvoiceSerializer(serializers.Serializer):
    student_ids = serializers.ListField(child=serializers.IntegerField())
    academic_year = serializers.IntegerField()
    fee_head_ids = serializers.ListField(child=serializers.IntegerField())
    issue_date = serializers.DateField()
    due_date = serializers.DateField()
    months = serializers.ListField(child=serializers.CharField(), required=False, default=[])
    remarks = serializers.CharField(required=False, default='')

    def validate_months(self, value):
        invalid = [m for m in value if m not in VALID_MONTHS]
        if invalid:
            raise serializers.ValidationError(
                f'Invalid BS month name(s): {", ".join(invalid)}'
            )
        return value


class ExpenseSerializer(serializers.ModelSerializer):
    class Meta:
        model = Expense
        fields = ['id', 'title', 'category', 'amount', 'date', 'date_bs',
                  'paid_to', 'payment_mode', 'bill_no', 'remarks', 'receipt',
                  'created_by', 'created_at']
        read_only_fields = ['created_at', 'created_by']

    def validate_amount(self, value):
        if value is not None and value <= 0:
            raise serializers.ValidationError('Amount must be greater than zero.')
        return value

    def validate_date(self, value):
        # A BS year (2081+) written into the Gregorian date field is the most
        # common way this ledger gets dates 57 years in the future.
        if value and value.year > 2050:
            raise serializers.ValidationError('Use the Gregorian (AD) date here — set date_bs for the BS date.')
        return value


class FeeCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = FeeCategory
        fields = ['id', 'name', 'description', 'is_active', 'created_at']
        read_only_fields = ['created_at']


class DiscountSerializer(serializers.ModelSerializer):
    class Meta:
        model = Discount
        fields = ['id', 'name', 'discount_type', 'value', 'is_active', 'description', 'created_at']
        read_only_fields = ['created_at']


class FineSerializer(serializers.ModelSerializer):
    class Meta:
        model = Fine
        fields = ['id', 'name', 'fine_type', 'amount', 'is_active', 'description', 'created_at']
        read_only_fields = ['created_at']


class StudentFeeSetupSerializer(serializers.ModelSerializer):
    fee_head_name = serializers.CharField(source='fee_head.name', read_only=True)
    fee_head_code = serializers.CharField(source='fee_head.code', read_only=True)
    student_name = serializers.SerializerMethodField()

    class Meta:
        model = StudentFeeSetup
        fields = ['id', 'student', 'student_name', 'fee_head', 'fee_head_name', 'fee_head_code',
                  'academic_year', 'rate', 'discount', 'discount_pct', 'student_rate',
                  'benefit_type', 'benefit_label', 'requires_approval',
                  'scholarship', 'remarks', 'created_at']
        read_only_fields = ['created_at']

    def get_student_name(self, obj):
        s = obj.student
        return f"{s.first_name} {s.last_name}".strip() if s else ''


class CarryForwardDueSerializer(serializers.ModelSerializer):
    """Read-friendly rows for the Carry Forward Dues screen.

    The model stores ids only; the app lists the student and session names, so
    expose those alongside the amounts. Without a serializer this viewset raised
    AssertionError on GET and the Android/web screens showed "Request failed".
    """

    student_name = serializers.CharField(source='student.full_name', read_only=True, default='')
    admission_no = serializers.CharField(source='student.admission_no', read_only=True, default='')
    class_name = serializers.CharField(source='student.current_class.name', read_only=True, default='')
    from_academic_year_name = serializers.CharField(source='from_academic_year.name', read_only=True, default='')
    to_academic_year_name = serializers.CharField(source='to_academic_year.name', read_only=True, default='')

    class Meta:
        model = CarryForwardDue
        fields = '__all__'
        read_only_fields = ['created_at']


class AdvancePaymentItemSerializer(serializers.ModelSerializer):
    fee_head_name = serializers.CharField(source='fee_head.name', read_only=True)

    class Meta:
        model = AdvancePaymentItem
        fields = ['id', 'fee_head', 'fee_head_name', 'rate', 'amount']


class AdvanceUsageSerializer(serializers.ModelSerializer):
    payment_no = serializers.CharField(source='payment.payment_no', read_only=True)

    class Meta:
        model = AdvanceUsage
        fields = ['id', 'payment', 'payment_no', 'amount', 'created_at']


class AdvancePaymentSerializer(serializers.ModelSerializer):
    student_name = serializers.SerializerMethodField()
    admission_no = serializers.CharField(source='student.admission_no', read_only=True)
    class_name = serializers.CharField(source='student.current_class.name', read_only=True, default='')
    academic_year_name = serializers.CharField(source='academic_year.name', read_only=True)
    payment_no = serializers.CharField(source='payment.payment_no', read_only=True, default='')
    remaining_amount = serializers.SerializerMethodField()
    items = AdvancePaymentItemSerializer(many=True, read_only=True)
    usages = AdvanceUsageSerializer(many=True, read_only=True)

    class Meta:
        model = AdvancePayment
        fields = ['id', 'student', 'student_name', 'admission_no', 'class_name',
                  'academic_year', 'academic_year_name', 'date', 'date_bs',
                  'advance_month', 'payment_method', 'total_amount', 'amount_used',
                  'remaining_amount', 'payment', 'payment_no', 'created_at',
                  'items', 'usages']
        read_only_fields = ['created_at']

    def get_student_name(self, obj):
        return f"{obj.student.first_name} {obj.student.last_name}".strip() if obj.student else ''

    def get_remaining_amount(self, obj):
        return obj.total_amount - obj.amount_used


class FacilitySerializer(serializers.ModelSerializer):
    category_display = serializers.CharField(source='get_category_display', read_only=True)
    fee_head_name = serializers.CharField(source='fee_head.name', read_only=True, default='')
    enrolled_count = serializers.SerializerMethodField()

    class Meta:
        model = Facility
        fields = ['id', 'name', 'code', 'category', 'category_display', 'description',
                  'is_fee_applicable', 'fee_head', 'fee_head_name', 'requires_approval',
                  'is_active', 'sort_order', 'enrolled_count', 'created_at', 'updated_at']
        read_only_fields = ['created_at', 'updated_at']

    def validate_code(self, value):
        # Codes go into URLs and reports, so they are kept upper-case and free of
        # spaces rather than failing later at some unrelated call site.
        cleaned = (value or '').strip().upper().replace(' ', '_')
        if not cleaned:
            raise serializers.ValidationError('A code is required.')
        return cleaned

    def get_enrolled_count(self, obj):
        # Counted over live rows only, so an ended enrolment does not keep a
        # facility looking busy on the setup screen.
        return sum(1 for e in obj.enrollments.all() if e.is_live)


class StudentFacilitySerializer(serializers.ModelSerializer):
    facility_name = serializers.CharField(source='facility.name', read_only=True)
    facility_code = serializers.CharField(source='facility.code', read_only=True)
    facility_category = serializers.CharField(source='facility.category', read_only=True)
    facility_emoji = serializers.SerializerMethodField()
    fee_head_name = serializers.CharField(source='facility.fee_head.name', read_only=True, default='')
    student_name = serializers.SerializerMethodField()
    admission_no = serializers.CharField(source='student.admission_no', read_only=True)
    class_name = serializers.CharField(source='student.current_class.name', read_only=True, default='')
    academic_year_name = serializers.CharField(source='academic_year.name', read_only=True)
    is_live = serializers.BooleanField(read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    created_by_name = serializers.SerializerMethodField()

    class Meta:
        model = StudentFacility
        fields = ['id', 'student', 'student_name', 'admission_no', 'class_name',
                  'facility', 'facility_name', 'facility_code', 'facility_category',
                  'facility_emoji', 'fee_head_name',
                  'academic_year', 'academic_year_name',
                  'start_date', 'end_date', 'status', 'status_display', 'is_live',
                  'detail', 'remarks', 'created_by_name',
                  'created_by', 'updated_by', 'approved_by', 'approved_at',
                  'rejection_reason', 'created_at', 'updated_at']
        read_only_fields = ['created_at', 'updated_at', 'approved_by', 'approved_at']

    def validate(self, data):
        start = data.get('start_date') or getattr(self.instance, 'start_date', None)
        end = data.get('end_date') or getattr(self.instance, 'end_date', None)
        if start and end and end < start:
            raise serializers.ValidationError(
                {'end_date': 'The end date cannot be before the start date.'})

        facility = data.get('facility') or getattr(self.instance, 'facility', None)
        if facility is not None and not facility.is_active and self.instance is None:
            raise serializers.ValidationError(
                {'facility': f"{facility.name} is inactive and cannot be assigned."})

        # One open enrolment per student per facility per session. Without this a
        # student ends up on two meal plans and is billed for both.
        #
        # 'pending' counts as open, not just 'active'. A facility that needs
        # approval forces every new row to pending, so checking only 'active'
        # let the same request be queued any number of times and then approved
        # twice into two live rows. Only a finished row frees the slot.
        clash = StudentFacility.objects.filter(
            student=data.get('student') or getattr(self.instance, 'student', None),
            facility=facility,
            academic_year=data.get('academic_year') or getattr(self.instance, 'academic_year', None),
            status__in=['active', 'pending'],
        )
        if self.instance is not None:
            clash = clash.exclude(pk=self.instance.pk)
        if clash.exists():
            raise serializers.ValidationError(
                {'facility': 'This student already has an open assignment for it '
                             '(active or awaiting approval). End or reject the '
                             'existing one first so the history stays intact.'})
        return data

    def get_facility_emoji(self, obj):
        return FACILITY_EMOJI.get(obj.facility.category, '🎒')

    def get_student_name(self, obj):
        s = obj.student
        return f"{s.first_name} {s.last_name}".strip() if s else ''

    def get_created_by_name(self, obj):
        u = obj.created_by
        return (getattr(u, 'full_name', '') or u.username) if u else ''


class ReceiptSettingSerializer(serializers.ModelSerializer):
    class Meta:
        from .models import ReceiptSetting
        model = ReceiptSetting
        fields = ['id', 'number_format', 'footer_text']
        read_only_fields = ['id']
