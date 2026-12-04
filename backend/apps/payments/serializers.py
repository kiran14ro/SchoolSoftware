from decimal import Decimal

from rest_framework import serializers
from .models import Payment, PaymentItem, PaymentGatewayConfig, OnlinePaymentTransaction


def _q2(value):
    try:
        return Decimal(value or 0)
    except Exception:
        return Decimal('0.00')


class PaymentItemSerializer(serializers.ModelSerializer):
    fee_head_name = serializers.CharField(source='fee_head.name', read_only=True)
    invoice_no = serializers.CharField(source='invoice.invoice_no', read_only=True)
    invoice_amount = serializers.SerializerMethodField()
    invoice_paid = serializers.SerializerMethodField()
    invoice_discount = serializers.SerializerMethodField()
    invoice_fine = serializers.SerializerMethodField()
    due_after = serializers.SerializerMethodField()

    class Meta:
        model = PaymentItem
        fields = ['id', 'invoice', 'invoice_no', 'invoice_amount', 'invoice_paid', 'invoice_discount',
                  'invoice_fine', 'fee_head', 'fee_head_name', 'amount', 'discount', 'discount_type',
                  'discount_value', 'fine', 'month',
                  'gross_amount', 'net_payable', 'paid_before', 'due_after', 'advance_amount']
        read_only_fields = ['id']

    def _line(self, obj):
        """The matching InvoiceItem for this line, from the batch cache when the
        surrounding list serializer preloaded it.

        These five fields all looked up the same row. Each did its own
        `InvoiceItem.objects.filter(...).first()`, so a page of 18 payments
        issued ~650 queries and dominated the response time. PaymentBulkListSerializer
        now loads every line for the page in a single query and indexes it here.
        """
        cache = getattr(self.root, '_invoice_line_cache', None)
        if cache is not None:
            return cache.get((obj.invoice_id, obj.fee_head_id, obj.month))
        from apps.fees.models import InvoiceItem
        try:
            return InvoiceItem.objects.filter(
                invoice=obj.invoice, fee_head=obj.fee_head, month=obj.month
            ).first()
        except Exception:
            return None

    def get_invoice_amount(self, obj):
        item = self._line(obj)
        if item:
            return Decimal(item.amount or 0)
        return Decimal(obj.invoice.total_amount or 0)

    def get_invoice_paid(self, obj):
        item = self._line(obj)
        if item:
            return Decimal(item.amount_paid or 0)
        return Decimal(obj.invoice.amount_paid or 0)

    def get_invoice_discount(self, obj):
        item = self._line(obj)
        if item:
            return Decimal(item.discount or 0)
        return Decimal('0.00')

    def get_invoice_fine(self, obj):
        item = self._line(obj)
        if item:
            return Decimal(item.fine or 0)
        return Decimal('0.00')

    def get_due_after(self, obj):
        # Prefer the immutable snapshot taken at payment time; fall back to
        # live state only for legacy rows without snapshots.
        if obj.due_after is not None:
            return Decimal(obj.due_after)
        item = self._line(obj)
        if item:
            net = (Decimal(item.amount or 0) - Decimal(item.discount or 0)
                   + Decimal(item.fine or 0) - Decimal(getattr(item, 'fine_waived', 0) or 0))
            return max(net - Decimal(item.amount_paid or 0), Decimal('0.00'))
        return Decimal('0.00')


class PaymentSerializer(serializers.ModelSerializer):
    items = PaymentItemSerializer(many=True, read_only=True)
    invoice_items = serializers.SerializerMethodField()
    student_name = serializers.CharField(source='student.full_name', read_only=True)
    student_admission = serializers.CharField(source='student.admission_no', read_only=True)
    class_name = serializers.CharField(source='student.current_class.name', read_only=True, default='')
    section_name = serializers.SerializerMethodField()
    father_name = serializers.SerializerMethodField()
    guardian_phone = serializers.SerializerMethodField()
    roll_no = serializers.SerializerMethodField()
    academic_year_name = serializers.CharField(source='academic_year.name', read_only=True, default='')
    received_by_name = serializers.SerializerMethodField()
    created_at_time = serializers.SerializerMethodField()

    class Meta:
        model = Payment
        fields = '__all__'
        read_only_fields = ['id', 'payment_no', 'receipt_no', 'received_by', 'created_at']

    def get_invoice_items(self, obj):
        from apps.fees.models import InvoiceItem
        invoice_ids = set(obj.items.values_list('invoice_id', flat=True))
        if not invoice_ids:
            return []
        items = InvoiceItem.objects.filter(
            invoice_id__in=invoice_ids
        ).select_related('fee_head').order_by('month', 'fee_head__name')
        paid_map = {}
        for pi in obj.items.all():
            key = (pi.invoice_id, pi.fee_head_id, pi.month)
            # Total applied by THIS payment on the line: cash + consumed
            # advance + fine (previously only the cash base was reported,
            # which made receipts disagree with the payment amount).
            paid_map[key] = _q2(pi.amount) + _q2(pi.advance_amount) + _q2(pi.fine)
        return [{
            'fee_head_name': i.fee_head.name if i.fee_head else '',
            'month': i.month,
            'amount': Decimal(i.amount or 0),
            'discount': Decimal(i.discount or 0),
            'fine': Decimal(i.fine or 0),
            'amount_paid': Decimal(i.amount_paid or 0),
            'this_payment': paid_map.get((i.invoice_id, i.fee_head_id, i.month), 0),
        } for i in items]

    def get_section_name(self, obj):
        try:
            return obj.student.section.name if obj.student.section else ''
        except Exception:
            return ''

    def get_father_name(self, obj):
        try:
            return getattr(obj.student, 'father_name', '') or ''
        except Exception:
            return ''

    def get_guardian_phone(self, obj):
        try:
            return getattr(obj.student, 'phone', '') or getattr(obj.student, 'father_phone', '') or ''
        except Exception:
            return ''

    def get_roll_no(self, obj):
        try:
            return getattr(obj.student, 'roll_no', '') or ''
        except Exception:
            return ''

    def get_received_by_name(self, obj):
        try:
            if obj.received_by:
                return getattr(obj.received_by, 'full_name', '') or obj.received_by.username
        except Exception:
            pass
        return ''

    def get_created_at_time(self, obj):
        try:
            return obj.created_at.strftime('%I:%M %p') if obj.created_at else ''
        except Exception:
            return ''


class PaymentBulkListSerializer(serializers.ListSerializer):
    """Loads every invoice line touched by the page in a single query.

    Without this, every `PaymentItemSerializer` field and every
    `get_invoice_items` call ran its own `InvoiceItem.objects.filter(...)`, so a
    page of 18 payments issued ~650 queries. This indexes the lines once, keyed
    two ways: by invoice id (for `invoice_items`) and by
    (invoice, fee_head, month) (for the per-line fields).
    """

    def to_representation(self, data):
        from apps.fees.models import InvoiceItem

        invoice_ids = {pi.invoice_id for obj in data for pi in obj.items.all() if pi.invoice_id}
        by_invoice = {}
        by_key = {}
        if invoice_ids:
            for item in InvoiceItem.objects.filter(invoice_id__in=invoice_ids).select_related('fee_head'):
                by_invoice.setdefault(item.invoice_id, []).append(item)
                by_key.setdefault((item.invoice_id, item.fee_head_id, item.month), item)
        self._invoice_item_cache = by_invoice
        self._invoice_line_cache = by_key
        try:
            return super().to_representation(data)
        finally:
            self._invoice_item_cache = None
            self._invoice_line_cache = None


class PaymentListSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.full_name', read_only=True)
    student_admission = serializers.CharField(source='student.admission_no', read_only=True)
    class_name = serializers.CharField(source='student.current_class.name', read_only=True, default='')
    section_name = serializers.SerializerMethodField()
    father_name = serializers.SerializerMethodField()
    guardian_phone = serializers.SerializerMethodField()
    roll_no = serializers.SerializerMethodField()
    academic_year_name = serializers.CharField(source='academic_year.name', read_only=True, default='')
    received_by_name = serializers.SerializerMethodField()
    items = PaymentItemSerializer(many=True, read_only=True)
    invoice_items = serializers.SerializerMethodField()
    created_at_time = serializers.SerializerMethodField()

    class Meta:
        model = Payment
        list_serializer_class = PaymentBulkListSerializer
        fields = ['id', 'payment_no', 'receipt_no', 'student', 'student_name', 'student_admission',
                  'class_name', 'section_name', 'father_name', 'guardian_phone', 'roll_no',
                  'academic_year', 'academic_year_name', 'date', 'date_bs', 'amount',
                  'payment_mode', 'transaction_id', 'discount', 'fine', 'advance',
                  'status', 'is_reversed',
                  'received_by', 'received_by_name', 'items', 'invoice_items', 'created_at', 'created_at_time']

    def get_invoice_items(self, obj):
        from apps.fees.models import InvoiceItem
        # obj.items is prefetched, so read invoice ids off the cache instead of
        # firing a fresh values_list() query for every row.
        invoice_ids = {pi.invoice_id for pi in obj.items.all() if pi.invoice_id}
        if not invoice_ids:
            return []

        # The bulk list serializer pre-loads every invoice line for the whole
        # page in one query; fall back to a direct query for single-object use.
        cache = getattr(self.root, '_invoice_item_cache', None)
        if cache is not None:
            items = []
            for iid in invoice_ids:
                items.extend(cache.get(iid, ()))
            items.sort(key=lambda i: (i.month, i.fee_head.name if i.fee_head else ''))
        else:
            items = InvoiceItem.objects.filter(
                invoice_id__in=invoice_ids
            ).select_related('fee_head').order_by('month', 'fee_head__name')

        paid_map = {}
        for pi in obj.items.all():
            key = (pi.invoice_id, pi.fee_head_id, pi.month)
            # Total applied by THIS payment on the line: cash + consumed
            # advance + fine (previously only the cash base was reported,
            # which made receipts disagree with the payment amount).
            paid_map[key] = _q2(pi.amount) + _q2(pi.advance_amount) + _q2(pi.fine)
        return [{
            'fee_head_name': i.fee_head.name if i.fee_head else '',
            'month': i.month,
            'amount': Decimal(i.amount or 0),
            'discount': Decimal(i.discount or 0),
            'fine': Decimal(i.fine or 0),
            'amount_paid': Decimal(i.amount_paid or 0),
            'this_payment': paid_map.get((i.invoice_id, i.fee_head_id, i.month), 0),
        } for i in items]

    def get_section_name(self, obj):
        try:
            return obj.student.section.name if obj.student.section else ''
        except Exception:
            return ''

    def get_father_name(self, obj):
        try:
            return getattr(obj.student, 'father_name', '') or ''
        except Exception:
            return ''

    def get_guardian_phone(self, obj):
        try:
            return getattr(obj.student, 'phone', '') or getattr(obj.student, 'father_phone', '') or ''
        except Exception:
            return ''

    def get_roll_no(self, obj):
        try:
            return getattr(obj.student, 'roll_no', '') or ''
        except Exception:
            return ''

    def get_received_by_name(self, obj):
        try:
            if obj.received_by:
                return getattr(obj.received_by, 'full_name', '') or obj.received_by.username
        except Exception:
            pass
        return ''

    def get_created_at_time(self, obj):
        try:
            return obj.created_at.strftime('%I:%M %p') if obj.created_at else ''
        except Exception:
            return ''


class RecordPaymentItemSerializer(serializers.Serializer):
    invoice_id = serializers.IntegerField()
    fee_head_id = serializers.IntegerField()
    month = serializers.CharField(max_length=20, required=False, default='', allow_blank=True)


class RecordPaymentSerializer(serializers.Serializer):
    student_id = serializers.IntegerField()
    academic_year_id = serializers.IntegerField()
    date = serializers.DateField()
    date_bs = serializers.CharField(max_length=20, required=False, default='')
    amount = serializers.DecimalField(max_digits=10, decimal_places=2)
    payment_mode = serializers.ChoiceField(choices=Payment.MODE_CHOICES)
    transaction_id = serializers.CharField(max_length=80, required=False, default='', allow_blank=True)
    discount = serializers.DecimalField(max_digits=10, decimal_places=2, default=0)
    discount_pct = serializers.DecimalField(max_digits=5, decimal_places=2, required=False, default=None)
    discount_fixed = serializers.DecimalField(max_digits=10, decimal_places=2, required=False, default=None)
    fine = serializers.DecimalField(max_digits=10, decimal_places=2, default=0)
    remarks = serializers.CharField(max_length=200, required=False, default='', allow_blank=True)
    idempotency_key = serializers.CharField(max_length=64, required=False, default='', allow_blank=True)
    invoice_items = RecordPaymentItemSerializer(many=True, required=False, default=list)


class BulkStudentPaymentSerializer(serializers.Serializer):
    student_id = serializers.IntegerField()
    amount = serializers.DecimalField(max_digits=10, decimal_places=2)
    discount = serializers.DecimalField(max_digits=10, decimal_places=2, default=0)
    discount_pct = serializers.DecimalField(max_digits=5, decimal_places=2, required=False, default=None)
    discount_fixed = serializers.DecimalField(max_digits=10, decimal_places=2, required=False, default=None)
    fine = serializers.DecimalField(max_digits=10, decimal_places=2, default=0)
    invoice_items = serializers.ListField(child=serializers.DictField())


class BulkRecordPaymentSerializer(serializers.Serializer):
    academic_year_id = serializers.IntegerField()
    date = serializers.DateField()
    date_bs = serializers.CharField(max_length=20, required=False, default='')
    payment_mode = serializers.ChoiceField(choices=Payment.MODE_CHOICES)
    transaction_id = serializers.CharField(max_length=80, required=False, default='')
    remarks = serializers.CharField(max_length=200, required=False, default='')
    payments = serializers.ListField(child=BulkStudentPaymentSerializer())


class PaymentGatewayConfigSerializer(serializers.ModelSerializer):
    gateway_display = serializers.CharField(source='get_gateway_display', read_only=True)

    class Meta:
        model = PaymentGatewayConfig
        fields = '__all__'
        read_only_fields = ['created_at', 'updated_at']
        extra_kwargs = {'secret_key': {'write_only': True}}


class OnlinePaymentTransactionSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.full_name', read_only=True, default='')
    admission_no = serializers.CharField(source='student.admission_no', read_only=True, default='')
    gateway_display = serializers.CharField(source='get_gateway_display', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)

    class Meta:
        model = OnlinePaymentTransaction
        fields = '__all__'
        read_only_fields = ['created_at', 'updated_at', 'verified_at']
