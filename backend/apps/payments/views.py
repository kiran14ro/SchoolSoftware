from decimal import Decimal

from rest_framework import viewsets, status, serializers
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response


def require_cashier(request):
    """Only the finance desk may move money; readers may still see receipts."""
    if getattr(request.user, 'role', None) not in ('ADMIN', 'ACCOUNTANT', 'RECEPTIONIST'):
        raise PermissionDenied('Only admins, accountants and receptionists can record, reverse or hide payments.')
from django.db import transaction, IntegrityError
from .models import Payment, PaymentGatewayConfig, OnlinePaymentTransaction
from .serializers import (PaymentSerializer, PaymentListSerializer,
                          RecordPaymentSerializer, BulkRecordPaymentSerializer,
                          PaymentGatewayConfigSerializer, OnlinePaymentTransactionSerializer)
from rest_framework.permissions import IsAuthenticated


class PaymentGatewayConfigViewSet(viewsets.ModelViewSet):
    queryset = PaymentGatewayConfig.objects.all()
    serializer_class = PaymentGatewayConfigSerializer
    permission_classes = [IsAuthenticated]

    def perform_create(self, serializer):
        require_cashier(self.request)
        serializer.save()

    def perform_update(self, serializer):
        require_cashier(self.request)
        serializer.save()

    def perform_destroy(self, instance):
        require_cashier(self.request)
        instance.delete()


class OnlinePaymentTransactionViewSet(viewsets.ModelViewSet):
    queryset = OnlinePaymentTransaction.objects.select_related('student', 'invoice').all()
    serializer_class = OnlinePaymentTransactionSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ['gateway', 'status']
    search_fields = ['transaction_id', 'reference_id', 'student__first_name', 'student__last_name']


class PaymentViewSet(viewsets.ModelViewSet):
    queryset = Payment.objects.select_related('student', 'student__current_class', 'student__section', 'academic_year', 'received_by') \
                              .prefetch_related('items__fee_head', 'items__invoice').all()

    def get_serializer_class(self):
        return PaymentListSerializer if self.action == 'list' else PaymentSerializer

    filterset_fields = ['student', 'payment_mode', 'academic_year', 'student__current_class', 'student__section']
    search_fields = ['payment_no', 'student__first_name', 'student__last_name', 'student__admission_no']
    ordering_fields = ['date', 'date_bs', 'created_at', 'student__current_class__order']

    def get_queryset(self):
        qs = super().get_queryset().order_by('student__current_class__order', 'student__admission_no', '-date_bs')
        if not self.request.query_params.get('academic_year'):
            if self.request.academic_year:
                qs = qs.filter(academic_year=self.request.academic_year)
        # Hide soft-deleted payments from normal lists (include_hidden=true shows them)
        if self.request.query_params.get('include_hidden') != 'true':
            qs = qs.filter(hidden=False)
        date_bs_from = self.request.query_params.get('date_bs_from')
        date_bs_to = self.request.query_params.get('date_bs_to')
        if date_bs_from:
            qs = qs.filter(date_bs__gte=date_bs_from)
        if date_bs_to:
            qs = qs.filter(date_bs__lte=date_bs_to)
        return qs

    def perform_create(self, serializer):
        require_cashier(self.request)
        serializer.save(received_by=self.request.user)

    def perform_update(self, serializer):
        require_cashier(self.request)
        serializer.save()

    def perform_destroy(self, instance):
        require_cashier(self.request)
        instance.delete()

    @action(detail=False, methods=['get'])
    def carry_forward_dues(self, request):
        from apps.students.models import Student, AcademicYear
        from apps.fees.models import CarryForwardDue

        student_id = request.query_params.get('student_id')
        to_academic_year_id = request.query_params.get('academic_year_id')

        if not student_id or not to_academic_year_id:
            return Response({'error': 'student_id and academic_year_id are required'}, status=400)

        dues = CarryForwardDue.objects.filter(
            student_id=student_id,
            to_academic_year_id=to_academic_year_id,
            is_fully_settled=False,
        ).select_related('fee_head', 'from_academic_year', 'to_academic_year').order_by('created_at')

        result = []
        total_previous_due = Decimal('0.00')
        for d in dues:
            remaining = Decimal(d.due_amount or 0) - Decimal(d.amount_settled or 0)
            if remaining > 0:
                result.append({
                    'id': d.id,
                    'fee_head': d.fee_head.name if d.fee_head else d.fee_head_name,
                    'fee_head_id': d.fee_head_id,
                    'month': d.month,
                    'original_amount': Decimal(d.original_amount or 0),
                    'paid_amount': Decimal(d.paid_amount or 0),
                    'due_amount': Decimal(d.due_amount or 0),
                    'amount_settled': Decimal(d.amount_settled or 0),
                    'remaining_due': remaining,
                    'from_session': d.from_academic_year.name if d.from_academic_year else '',
                })
                total_previous_due += remaining

        return Response({
            'carry_forward_dues': result,
            'total_previous_due': total_previous_due,
        })

    @action(detail=False, methods=['get'])
    def today_collection(self, request):
        from django.utils import timezone
        from django.db.models import Sum, Count
        from decimal import Decimal
        from apps.fees.models import Expense

        today = timezone.now().date()
        current_year = self.request.academic_year

        from apps.fees.models import Expense, Refund

        # Hidden payments are soft-deleted (e.g. after a refund) — counting them
        # overstates the day's actual cash and net income.
        payments_today = Payment.objects.filter(
            date=today, is_reversed=False, hidden=False,
        ).select_related('student').prefetch_related('items__fee_head')
        if current_year:
            payments_today = payments_today.filter(academic_year=current_year)
        expenses_today = Expense.objects.filter(date=today)
        if current_year:
            expenses_today = expenses_today.filter(academic_year=current_year)
        refunds_today = Refund.objects.filter(date=today).select_related('invoice', 'invoice__student')
        if current_year:
            refunds_today = refunds_today.filter(invoice__academic_year=current_year)

        total_collected = sum((Decimal(p.amount) for p in payments_today), Decimal('0.00'))
        total_expenses = sum((Decimal(e.amount) for e in expenses_today), Decimal('0.00'))
        total_refunded = sum((Decimal(r.amount) for r in refunds_today), Decimal('0.00'))
        payment_count = payments_today.count()
        expense_count = expenses_today.count()
        refund_count = refunds_today.count()

        payment_list = []
        for p in payments_today:
            fee_heads = list(set(pi.fee_head.name for pi in p.items.all() if pi.fee_head))
            payment_list.append({
                'id': p.id,
                'payment_no': p.payment_no,
                'student_name': p.student.full_name if p.student else '',
                'class_name': p.student.current_class.name if p.student and p.student.current_class else '',
                'amount': Decimal(p.amount),
                'payment_mode': p.payment_mode,
                'fee_heads': fee_heads,
                'date': str(p.date),
            })

        expense_list = []
        for e in expenses_today:
            expense_list.append({
                'id': e.id,
                'title': e.title,
                'category': e.category,
                'amount': Decimal(e.amount),
                'paid_to': e.paid_to,
                'payment_mode': e.payment_mode,
            })

        refund_list = []
        for r in refunds_today:
            refund_list.append({
                'id': r.id,
                'invoice_no': r.invoice.invoice_no if r.invoice else '',
                'student_name': r.invoice.student.full_name if r.invoice and r.invoice.student else '',
                'amount': Decimal(r.amount),
                'refund_mode': r.refund_mode,
                'reason': r.reason,
            })

        return Response({
            'date': str(today),
            'total_collected': total_collected,
            'total_expenses': total_expenses,
            'total_refunded': total_refunded,
            'net_income': total_collected - total_expenses - total_refunded,
            'payment_count': payment_count,
            'expense_count': expense_count,
            'refund_count': refund_count,
            'payments': payment_list,
            'expenses': expense_list,
            'refunds': refund_list,
        })

    @action(detail=False, methods=['post'])
    def record(self, request):
        require_cashier(request)
        serializer = RecordPaymentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        from apps.students.models import Student, AcademicYear
        try:
            student = Student.objects.get(id=data['student_id'])
            academic_year = AcademicYear.objects.get(id=data['academic_year_id'])
        except (Student.DoesNotExist, AcademicYear.DoesNotExist):
            return Response(
                {'detail': 'Invalid student or academic year.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if data['amount'] <= 0:
            return Response(
                {'detail': 'Payment amount must be positive.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        from .services import process_payment, build_payment_receipt, _existing_payment_result
        try:
            result = process_payment(
                student=student,
                academic_year=academic_year,
                amount=data['amount'],
                payment_mode=data['payment_mode'],
                date=data['date'],
                date_bs=data.get('date_bs', ''),
                discount=data.get('discount', 0),
                discount_pct=data.get('discount_pct'),
                discount_fixed=data.get('discount_fixed'),
                fine=data.get('fine', 0),
                invoice_items=data.get('invoice_items', []),
                transaction_id=data.get('transaction_id', ''),
                remarks=data.get('remarks', ''),
                idempotency_key=data.get('idempotency_key', '') or None,
                user=request.user,
            )
        except ValueError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        except IntegrityError:
            # Two identical requests can race past the idempotency lookup; the
            # unique idempotency_key makes one of them fail here. Replay the
            # committed payment instead of returning a 500 to the cashier.
            key = (data.get('idempotency_key') or '').strip() or None
            existing = key and Payment.objects.filter(idempotency_key=key).first()
            if not existing:
                raise
            result = _existing_payment_result(existing)
            result['duplicate'] = True

        payment = result['payment']
        response_data = PaymentSerializer(payment).data
        response_data.update({
            'carry_forward_settled': str(result['carry_forward_settled']),
            'current_session_paid': str(result['current_session_paid']),
            'advance_created': result['advance_created'].id if result['advance_created'] else None,
            'advance': str(payment.advance),
            'advance_consumed': str(result.get('advance_consumed') or 0),
            'allocation': result['allocation'],
            'duplicate': bool(result.get('duplicate')),
            'receipt': build_payment_receipt(payment),
        })
        return Response(response_data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['get'])
    def receipt(self, request, pk=None):
        """Authoritative receipt for a payment (single source of truth)."""
        from .services import build_payment_receipt
        payment = self.get_object()
        return Response(build_payment_receipt(payment))

    @action(detail=False, methods=['post'])
    def bulk_record(self, request):
        require_cashier(request)
        serializer = BulkRecordPaymentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        from apps.students.models import Student, AcademicYear
        try:
            academic_year = AcademicYear.objects.get(id=data['academic_year_id'])
        except AcademicYear.DoesNotExist:
            return Response({'detail': 'Invalid academic year'}, status=status.HTTP_400_BAD_REQUEST)

        from .services import process_payment
        created_payments = []
        skipped = []
        with transaction.atomic():
            for idx, p_data in enumerate(data['payments']):
                if p_data['amount'] <= 0:
                    skipped.append({'index': idx, 'reason': 'Amount must be positive.'})
                    continue
                try:
                    student = Student.objects.get(id=p_data['student_id'])
                except Student.DoesNotExist:
                    skipped.append({'index': idx, 'reason': 'Student not found.'})
                    continue
                try:
                    result = process_payment(
                        student=student,
                        academic_year=academic_year,
                        amount=p_data['amount'],
                        payment_mode=data['payment_mode'],
                        date=data['date'],
                        date_bs=data.get('date_bs', ''),
                        discount=p_data.get('discount', 0),
                        discount_pct=p_data.get('discount_pct'),
                        discount_fixed=p_data.get('discount_fixed'),
                        fine=p_data.get('fine', 0),
                        invoice_items=p_data.get('invoice_items', []),
                        transaction_id=data.get('transaction_id', ''),
                        remarks=data.get('remarks', ''),
                        user=request.user,
                    )
                except ValueError as exc:
                    raise serializers.ValidationError(
                        f"Row {idx}: {exc}"
                    )
                created_payments.append(result['payment'])

        return Response({
            'created_count': len(created_payments),
            'skipped': skipped,
            'total_amount': str(sum((Decimal(p.amount) for p in created_payments), Decimal('0.00'))),
            'message': f'{len(created_payments)} payments recorded successfully'
        }, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'])
    def reverse(self, request, pk=None):
        require_cashier(request)
        payment = self.get_object()
        from .services import reverse_payment
        try:
            refunds_deleted = reverse_payment(
                payment,
                user=request.user,
                remarks=request.data.get('remarks', ''),
            )
        except ValueError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        data = PaymentSerializer(payment).data
        data['refunds_deleted'] = refunds_deleted or 0
        return Response(data)

    @action(detail=True, methods=['post'])
    def hide(self, request, pk=None):
        """Soft-delete a payment: mark hidden so it no longer appears in lists.

        Use after a refund has been recorded. The refund already corrected
        invoice balances, so we just hide the receipt — no accounting reversal
        needed (reversing would double-count against the refund).
        """
        require_cashier(request)
        payment = self.get_object()
        if payment.hidden:
            return Response({'detail': 'Payment is already hidden.'}, status=status.HTTP_200_OK)
        if payment.is_reversed:
            return Response(
                {'detail': 'Cannot hide a reversed payment. Use its existing reversed status.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        payment.hidden = True
        payment.save(update_fields=['hidden'])
        data = PaymentSerializer(payment).data
        return Response(data)

    def destroy(self, request, *args, **kwargs):
        return Response(
            {
                'detail': (
                    'Payments cannot be deleted. Use the reverse action '
                    '(POST /api/payments/{id}/reverse/) instead.'
                )
            },
            status=status.HTTP_400_BAD_REQUEST,
        )
