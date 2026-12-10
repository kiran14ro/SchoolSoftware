import logging

from decimal import Decimal

from django.http import HttpResponse

logger = logging.getLogger(__name__)
from django.utils import timezone
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.exceptions import ValidationError, PermissionDenied
from django.db import transaction, models
from django.db.models import Q
from django.db.models.functions import Coalesce
from .models import FeeHead, FeeStructure, Invoice, InvoiceItem, Refund, Expense, FeeCategory, Discount, Fine, CarryForwardDue, NEPAL_MONTHS, StudentFeeSetup, AdvancePayment, AdvanceUsage, AdvancePaymentItem, Facility, StudentFacility
from .services import get_exam_months_for_academic_year
from apps.payments.models import Payment
from .serializers import (FeeHeadSerializer, FeeStructureSerializer,
                          InvoiceSerializer, InvoiceListSerializer,
                          InvoiceItemSerializer, RefundSerializer,
                          GenerateInvoiceSerializer, ExpenseSerializer,
                          FeeCategorySerializer, DiscountSerializer, FineSerializer,
StudentFeeSetupSerializer, AdvancePaymentSerializer,
                          AdvanceUsageSerializer, AdvancePaymentItemSerializer,
                          CarryForwardDueSerializer,
                          FacilitySerializer, StudentFacilitySerializer)


class FeeHeadViewSet(viewsets.ModelViewSet):
    queryset = FeeHead.objects.all()
    serializer_class = FeeHeadSerializer
    filterset_fields = ['condition', 'is_active']
    search_fields = ['name', 'code']

    @action(detail=True, methods=['post'])
    def sync_fee_structures(self, request, pk=None):
        return Response({
            'message': (
                'sync_fee_structures is deprecated and no longer resets amounts. '
                'Update FeeStructure amounts directly; historical invoices are never changed.'
            ),
            'updated': 0,
            'amount': None,
        })


class FeeStructureViewSet(viewsets.ModelViewSet):
    queryset = FeeStructure.objects.select_related('class_room', 'fee_head', 'academic_year').all()
    serializer_class = FeeStructureSerializer
    filterset_fields = ['class_room', 'academic_year', 'fee_head']
    search_fields = ['class_room__name', 'fee_head__name']

    def get_queryset(self):
        qs = super().get_queryset()
        if not self.request.query_params.get('academic_year'):
            if self.request.academic_year:
                qs = qs.filter(academic_year=self.request.academic_year)
        return qs

    SERVICE_CONDITIONS = ('transport', 'hostel')

    def _auto_apply_to_all_classes(self, fee_head, academic_year_id, amount):
        """A new fee applies to the whole session at once.

        A structure is one (class, head, year) row, so a fee typed for a
        single class would otherwise sit there until someone fills the same
        amount into every other class by hand. The school's rule is the
        opposite: the moment any fee is added, it is in force for every class
        - and therefore every student - for all its months.

        Only classes that do NOT have the head yet are filled. Deliberate
        per-class differences an admin typed are left alone, because
        overwriting them would fight the very screen that shows them. Service
        heads (transport, hostel) are skipped entirely: a bus fare follows the
        route and a hostel charge the room, so a per-class figure can never be
        right for them.
        """
        from apps.students.models import AcademicYear, ClassRoom

        if fee_head.condition in self.SERVICE_CONDITIONS:
            return []
        year = AcademicYear.objects.filter(id=academic_year_id).first()
        if year is None:
            return []

        class_ids = list(ClassRoom.objects.values_list('id', flat=True))
        have = set(FeeStructure.objects.filter(
            fee_head=fee_head, academic_year=year,
            class_room_id__in=class_ids,
        ).values_list('class_room_id', flat=True))

        from .services import resync_class_charges
        created = []
        for class_room_id in class_ids:
            if class_room_id in have:
                continue
            obj, _ = FeeStructure.objects.update_or_create(
                class_room_id=class_room_id, fee_head=fee_head,
                academic_year=year, defaults={'amount': amount})
            created.append(obj)
            try:
                resync_class_charges(
                    fee_head=fee_head, class_room_id=class_room_id,
                    academic_year_id=academic_year_id, structure_amount=amount)
            except Exception:
                # Log, never swallow: otherwise unpaid invoices keep stale
                # amounts after a structure change and nobody knows why.
                logger.exception('Fee structure saved but invoice resync failed for class %s, head %s',
                                 class_room_id, fee_head.id)
        return created

    def perform_create(self, serializer):
        instance = serializer.save()
        self._auto_apply_to_all_classes(
            instance.fee_head, instance.academic_year_id, instance.amount)

    def perform_update(self, serializer):
        old_amount = Decimal(serializer.instance.amount or 0)
        instance = serializer.save()
        if Decimal(instance.amount or 0) != old_amount:
            from .services import resync_class_charges
            resync_class_charges(
                fee_head=instance.fee_head,
                class_room_id=instance.class_room_id,
                academic_year_id=instance.academic_year_id,
                structure_amount=instance.amount,
            )

    @action(detail=False, methods=['post'])
    def bulk_create(self, request):
        from apps.students.models import AcademicYear
        structures = request.data.get('structures', [])
        created = []
        errors = []

        for item in structures:
            try:
                amount = Decimal(item.get('amount') or 0)
                if amount < 0:
                    raise ValidationError(f'Amount cannot be negative: {amount}')
                fee_head = FeeHead.objects.filter(
                    id=item.get('fee_head'), is_active=True
                ).first()
                if not fee_head:
                    raise ValidationError(f"Fee head id {item.get('fee_head')} not found or inactive")
                year = AcademicYear.objects.filter(id=item.get('academic_year')).first()
                if not year:
                    raise ValidationError(f"Academic year id {item.get('academic_year')} not found")
                class_room_id = item.get('class_room')
                if not class_room_id:
                    raise ValidationError('class_room is required')
            except ValidationError as exc:
                errors.append({'item': item, 'error': str(exc)})
                continue

            existing = FeeStructure.objects.filter(
                class_room_id=class_room_id,
                fee_head_id=item['fee_head'],
                academic_year_id=item['academic_year'],
            ).first()
            old_amount = existing.amount if existing else None

            obj, _ = FeeStructure.objects.update_or_create(
                class_room_id=class_room_id,
                fee_head_id=item['fee_head'],
                academic_year_id=item['academic_year'],
                defaults={'amount': amount},
            )
            created.append(FeeStructureSerializer(obj).data)

            # A new fee reaches every class on its own - the Class Fee screen
            # should not have to repeat one amount twelve times. Fills only the
            # classes that do not have the head yet and never touches service
            # (transport/hostel) heads.
            self._auto_apply_to_all_classes(
                fee_head, item['academic_year'], amount)

            # A structure edit must reach UNPAID charges already sitting on
            # invoices (paid history stays untouched).
            if old_amount is None or Decimal(old_amount or 0) != amount:
                from .services import resync_class_charges
                try:
                    resync_class_charges(
                        fee_head=fee_head,
                        class_room_id=class_room_id,
                        academic_year_id=item['academic_year'],
                        structure_amount=amount,
                    )
                except Exception:
                    logger.exception('Fee structure edit saved but unpaid invoice resync failed '
                                     '(head=%s, class=%s)', fee_head.id, class_room_id)

        if errors:
            return Response(
                {'detail': 'Some structures were invalid.', 'errors': errors},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response({'created': created, 'count': len(created)})

    @action(detail=False, methods=['post'], url_path='reset-financials')
    def reset_financials(self, request):
        """Wipe ALL financial records for one class + academic year.

        Used when fee structures are redefined from scratch: deletes refunds,
        payments (+their income rows), advances, carry-forward dues, invoices
        (+items), credit/debit notes (+items) and student-ledger entries for
        every student currently in the class. FeeStructures/FeeHeads stay.
        Accounting vouchers are intentionally left untouched.

        Body: {class_room, academic_year, dry_run?} — dry_run=true only counts.
        """
        from apps.students.models import Student
        from apps.payments.models import (
            Payment, PaymentItem, PaymentCarryForwardSettlement)
        from apps.income.models import IncomeTransaction
        from .models import (
            Refund, RefundPaymentItem, Invoice, InvoiceItem,
            AdvancePayment, CarryForwardDue, CreditNote, DebitNote,
            CreditNoteItem, DebitNoteItem, StudentLedger, DeletedFeeCharge)
        if getattr(request.user, 'role', None) not in ('ADMIN', 'ACCOUNTANT'):
            raise PermissionDenied('Only admins/accountants can reset financial data.')
        class_room_id = request.data.get('class_room')
        academic_year_id = request.data.get('academic_year')
        if not class_room_id or not academic_year_id:
            return Response({'detail': 'class_room and academic_year are required.'},
                            status=status.HTTP_400_BAD_REQUEST)
        dry = str(request.data.get('dry_run', '')).lower() in ('1', 'true', 'yes')
        counts = {}
        with transaction.atomic():
            student_ids = list(Student.objects.filter(
                current_class_id=class_room_id).values_list('id', flat=True))
            pay_ids = list(Payment.objects.filter(
                student_id__in=student_ids,
                academic_year_id=academic_year_id).values_list('id', flat=True))
            inv_ids = list(Invoice.objects.filter(
                student_id__in=student_ids,
                academic_year_id=academic_year_id).values_list('id', flat=True))

            def wipe(qs, name):
                counts[name] = qs.count()
                if not dry:
                    qs.delete()

            wipe(RefundPaymentItem.objects.filter(refund__invoice_id__in=inv_ids),
                 'refund_items')
            wipe(Refund.objects.filter(invoice_id__in=inv_ids), 'refunds')
            wipe(PaymentCarryForwardSettlement.objects.filter(payment_id__in=pay_ids),
                 'cf_settlements')
            wipe(PaymentItem.objects.filter(payment_id__in=pay_ids), 'payment_items')
            wipe(IncomeTransaction.objects.filter(payment_id__in=pay_ids),
                 'income_transactions')
            wipe(Payment.objects.filter(id__in=pay_ids), 'payments')
            wipe(AdvancePayment.objects.filter(
                student_id__in=student_ids, academic_year_id=academic_year_id), 'advances')
            wipe(CarryForwardDue.objects.filter(
                student_id__in=student_ids,
                to_academic_year_id=academic_year_id), 'carry_forward_dues')
            wipe(DeletedFeeCharge.objects.filter(
                student_id__in=student_ids,
                academic_year_id=academic_year_id), 'deleted_fee_charges')
            wipe(InvoiceItem.objects.filter(invoice_id__in=inv_ids), 'invoice_items')
            wipe(Invoice.objects.filter(id__in=inv_ids), 'invoices')
            wipe(CreditNoteItem.objects.filter(
                credit_note__student_id__in=student_ids,
                credit_note__academic_year_id=academic_year_id), 'credit_note_items')
            wipe(CreditNote.objects.filter(
                student_id__in=student_ids,
                academic_year_id=academic_year_id), 'credit_notes')
            wipe(DebitNoteItem.objects.filter(
                debit_note__student_id__in=student_ids,
                debit_note__academic_year_id=academic_year_id), 'debit_note_items')
            wipe(DebitNote.objects.filter(
                student_id__in=student_ids,
                academic_year_id=academic_year_id), 'debit_notes')
            wipe(StudentLedger.objects.filter(
                student_id__in=student_ids,
                academic_year_id=academic_year_id), 'ledger_entries')
        counts['students'] = len(student_ids)
        counts['dry_run'] = dry
        return Response(counts)


class InvoiceViewSet(viewsets.ModelViewSet):
    queryset = Invoice.objects.select_related('student', 'academic_year').prefetch_related('items__fee_head', 'refunds').all()

    def get_serializer_class(self):
        if self.action == 'list':
            return InvoiceListSerializer
        return InvoiceSerializer

    filterset_fields = ['student', 'academic_year', 'student__current_class']
    search_fields = ['invoice_no', 'student__first_name', 'student__last_name', 'student__admission_no']
    ordering_fields = ['created_at', 'due_date', 'status']

    def perform_destroy(self, instance):
        if getattr(self.request.user, 'role', None) not in ('ADMIN', 'ACCOUNTANT'):
            raise PermissionDenied('Only admins/accountants can delete an invoice.')
        if Decimal(instance.amount_paid or 0) > 0 or instance.status in ('paid', 'partial'):
            raise ValidationError(
                'Invoices with payments cannot be deleted. '
                'Reverse the payment first, or cancel the invoice.'
            )
        if instance.refunds.exists():
            raise ValidationError('Invoices with refunds cannot be deleted.')
        # The validations above were the WHOLE method once: DRF's
        # DestroyModelMixin still returned 204, so the UI reported a delete
        # that never happened and the invoice stayed on every list.
        # Only the billing document goes — the underlying fee keeps
        # projecting as due until it is waived through the waive flow
        # (which writes the DeletedFeeCharge tombstone).
        instance.delete()

    @action(detail=False, methods=['post'], url_path='waive-fine')
    def waive_fine(self, request):
        """Agree not to collect some or all of a line's fine.

        Kept separate from `discount` on purpose. A waived fine is the school
        choosing not to enforce something; a discount is a concession on the fee
        itself. Filing a waiver under discount would tell the parent they were
        given money off when in fact nothing was owed.

        Body: {invoice_id, item_id, amount (optional - omit for the whole fine),
               reason (required), restate_paid (optional bool)}
        """
        from .services import refresh_invoice_status

        if getattr(request.user, 'role', None) not in ('ADMIN', 'ACCOUNTANT'):
            raise PermissionDenied('Only admins/accountants can waive a fine.')

        reason = (request.data.get('reason') or '').strip()
        if not reason:
            return Response({'detail': 'A reason is required for a waiver.'},
                            status=status.HTTP_400_BAD_REQUEST)

        item_id = request.data.get('item_id')
        invoice_id = request.data.get('invoice_id')
        if not item_id:
            return Response({'detail': 'item_id is required.'},
                            status=status.HTTP_400_BAD_REQUEST)

        try:
            item = InvoiceItem.objects.select_related(
                'invoice', 'invoice__student', 'fee_head').get(id=item_id)
        except InvoiceItem.DoesNotExist:
            return Response({'detail': 'That fee line does not exist.'},
                            status=status.HTTP_400_BAD_REQUEST)

        if invoice_id and str(item.invoice_id) != str(invoice_id):
            return Response({'detail': 'That fee line is not on this invoice.'},
                            status=status.HTTP_400_BAD_REQUEST)

        current_fine = Decimal(item.fine or 0)
        if current_fine <= 0:
            return Response({'detail': 'There is no fine on this line to waive.'},
                            status=status.HTTP_400_BAD_REQUEST)

        already = Decimal(item.fine_waived or 0)
        remaining = current_fine - already
        if remaining <= 0:
            return Response({'detail': 'The whole fine is already waived.'},
                            status=status.HTTP_400_BAD_REQUEST)

        # No amount means "waive the rest". Explicit amounts are clamped rather
        # than rejected so a rounded-off figure from the UI still saves sensibly.
        if request.data.get('amount') in (None, ''):
            amount = remaining
        else:
            try:
                amount = Decimal(str(request.data['amount']))
            except (TypeError, ValueError, ArithmeticError):
                return Response({'detail': 'amount must be a number.'},
                                status=status.HTTP_400_BAD_REQUEST)
            if amount <= 0:
                return Response({'detail': 'amount must be greater than zero.'},
                                status=status.HTTP_400_BAD_REQUEST)
            if amount > remaining:
                amount = remaining

        before_net = item.net_amount
        item.fine_waived = already + amount
        # Once any part is waived, the line reads as a fine waiver rather than a
        # generic reduction, so the receipt names it correctly.
        item.benefit_type = 'fine_waiver'
        item.benefit_label = (item.benefit_label or 'Fine Waived')[:60]
        item.save(update_fields=['fine_waived', 'benefit_type', 'benefit_label'])
        refresh_invoice_status(item.invoice)

        item.refresh_from_db()
        _audit_best_effort(
            user=request.user, action='UPDATE', module='FINANCE',
            model_name='InvoiceItem', object_id=item.id,
            object_repr=f'{item.invoice.invoice_no} / {item.fee_head.name}',
            before_data={'fine': str(current_fine), 'fine_waived': str(already),
                         'net': str(before_net)},
            after_data={'fine_waived': str(item.fine_waived),
                        'net': str(item.net_amount)},
            description=f'Waived Rs.{amount} fine on {item.invoice.invoice_no}',
            remarks=reason, request=request)

        return Response({
            'id': item.id,
            'fine': str(item.fine),
            'fine_waived': str(item.fine_waived),
            'remaining_fine': str(item.fine - item.fine_waived),
            'net_amount': str(item.net_amount),
            'invoice_status': item.invoice.status,
        })

    @action(detail=False, methods=['post'], url_path='recalculate')
    def recalculate(self, request):
        """Recompute invoice line paid amounts from live records.

        paid(line) = active-payment attributions − refunds (FIFO).
        Fixes books corrupted by out-of-band edits. dry_run=true only reports.
        Body: {student_id?, invoice_ids?[], academic_year?, dry_run?}
        """
        from apps.payments.models import PaymentItem
        from .services import refresh_invoice_status
        if getattr(request.user, 'role', None) not in ('ADMIN', 'ACCOUNTANT'):
            raise PermissionDenied('Only admins/accountants can recalculate.')
        dry = str(request.data.get('dry_run', '')).lower() in ('1', 'true', 'yes')
        inv_ids = request.data.get('invoice_ids') or []
        qs = Invoice.objects.all()
        if inv_ids:
            qs = qs.filter(id__in=inv_ids)
        else:
            sid = request.data.get('student_id')
            if not sid:
                return Response(
                    {'detail': 'student_id or invoice_ids is required.'},
                    status=status.HTTP_400_BAD_REQUEST)
            qs = qs.filter(student_id=sid)
            if request.data.get('academic_year'):
                qs = qs.filter(academic_year_id=request.data.get('academic_year'))
        report = []
        with transaction.atomic():
            for inv in qs.select_related('student', 'academic_year'):
                paid_map = {}
                for pi in PaymentItem.objects.filter(
                        invoice=inv, payment__status='Active',
                        payment__is_reversed=False):
                    key = (pi.fee_head_id, pi.month or '')
                    paid_map[key] = paid_map.get(key, Decimal('0.00')) + pi.amount + pi.fine
                lines = list(inv.items.order_by('id'))
                for ln in lines:
                    target = paid_map.get((ln.fee_head_id, ln.month or ''),
                                          Decimal('0.00'))
                    ln._calc = min(Decimal(ln.amount), target)
                for ref in inv.refunds.order_by('id'):
                    rem = Decimal(ref.amount)
                    cands = [ln for ln in lines
                             if ln._calc > 0 and (ref.fee_head_id is None
                                                 or ln.fee_head_id == ref.fee_head_id)]
                    for ln in cands:
                        if rem <= 0:
                            break
                        cut = min(ln._calc, rem)
                        ln._calc -= cut
                        rem -= cut
                before = Decimal(inv.amount_paid or 0)
                changed = 0
                for ln in lines:
                    if Decimal(ln.amount_paid or 0) != ln._calc:
                        changed += 1
                        if not dry:
                            ln.amount_paid = ln._calc
                            ln.save(update_fields=['amount_paid'])
                if changed and not dry:
                    refresh_invoice_status(Invoice.objects.get(id=inv.id))
                after = (sum((ln._calc for ln in lines), Decimal('0.00'))
                         if dry else Decimal(Invoice.objects.get(id=inv.id).amount_paid or 0))
                report.append({'invoice': inv.invoice_no, 'before_paid': str(before),
                               'after_paid': str(after), 'lines_changed': changed})
        return Response({'dry_run': dry, 'invoices': report})

    def get_queryset(self):
        qs = super().get_queryset()
        status_param = self.request.query_params.get('status')
        if status_param:
            if status_param in ('paid', 'partial'):
                qs = qs.filter(amount_paid__gt=0)
            else:
                qs = qs.filter(amount_paid=0)
        # `all_years=true` is the explicit opt-out for the "All Years" filter —
        # without it the session middleware would silently scope to the active
        # year, so the option on the invoice screen could never show old rows.
        if (not self.request.query_params.get('academic_year')
                and self.request.query_params.get('all_years') != 'true'):
            if self.request.academic_year:
                qs = qs.filter(academic_year=self.request.academic_year)
        return qs

    @action(detail=True, methods=['get'])
    def pdf(self, request, pk=None):
        """Printable invoice PDF — the detail screen's PDF button uses this."""
        invoice = self.get_object()
        try:
            from apps.reports.pdf_utils import generate_invoice_pdf
            pdf = generate_invoice_pdf(invoice)
        except Exception as exc:
            return Response({'detail': f'Could not build PDF: {exc}'},
                            status=status.HTTP_500_INTERNAL_SERVER_ERROR)
        response = HttpResponse(pdf.getvalue(), content_type='application/pdf')
        response['Content-Disposition'] = f'attachment; filename="{invoice.invoice_no}.pdf"'
        return response

    @action(detail=False, methods=['get'])
    def student_outstanding(self, request):
        from .services import FeeCalculationService, get_current_bs_month
        student_id = request.query_params.get('student_id')
        academic_year_id = request.query_params.get('academic_year')
        current_bs_month = request.query_params.get('current_bs_month') or get_current_bs_month()

        if not student_id:
            return Response({'error': 'student_id is required'}, status=status.HTTP_400_BAD_REQUEST)

        from apps.students.models import AcademicYear, Student

        if academic_year_id:
            year = AcademicYear.objects.filter(id=academic_year_id).first()
        else:
            year = self.request.academic_year

        if not year:
            return Response({'error': 'No academic year found'}, status=status.HTTP_400_BAD_REQUEST)

        student = Student.objects.filter(id=student_id).first()
        if not student:
            return Response({'error': 'Student not found'}, status=status.HTTP_404_NOT_FOUND)

        calc = FeeCalculationService(student, year, current_bs_month).calculate()

        items = []
        for head in calc['fee_heads']:
            for line in head['months']:
                if line['status'] in ('due', 'partial', 'paid'):
                    items.append({
                        'invoice_id': line['invoice_id'] or None,
                        'invoice_no': line.get('invoice_no') or '',
                        'month': line['month'],
                        'label': line.get('label', ''),
                        'fee_head_id': head['id'],
                        'fee_head_name': head['name'],
                        'total': line['amount'],
                        'discount': line['discount'],
                        'fine': line['fine'],
                        'paid': line['paid'],
                        'due': line['due'],
                    })

        for cf in calc['carry_forward']['items']:
            items.append({
                'invoice_id': None,
                'invoice_no': '',
                'month': cf.get('month') or '',
                'fee_head_id': None,
                'fee_head_name': cf.get('fee_head') or 'Carry Forward',
                'total': cf['due_amount'],
                'discount': 0,
                'fine': 0,
                'paid': cf['amount_settled'],
                'due': cf['remaining'],
            })

        items.sort(key=lambda x: (0 if x['month'] == current_bs_month else 1, x['fee_head_name']))

        return Response({
            'items': items,
            'total_due': calc['grand_due'],
            'current_month': current_bs_month,
            'advance_balance': calc['advance']['balance'],
            'previous_dues': calc.get('previous_dues', []),
            'previous_due_total': calc.get('previous_due_total', 0),
            'current_month_net': calc.get('current_month_net', 0),
            'current_month_due': calc.get('current_month_due', 0),
        })

    @action(detail=False, methods=['post'], url_path='reset-student-financials')
    def reset_student_financials(self, request):
        """Wipe ALL financial records for ONE student + academic year.

        Deletes refunds, payments (+their income rows), advances, advance
        usages, carry-forward dues, invoices (+items), credit/debit notes
        (+items) and student-ledger entries for the student. FeeStructures /
        FeeHeads / StudentFeeSetups stay, so the fee engine will simply
        project the charges again as unpaid (Previously Paid goes empty).

        Accounting vouchers are intentionally left untouched.

        Body: {student_id, academic_year, dry_run?} — dry_run=true only counts.
        """
        from apps.students.models import Student
        from apps.payments.models import (
            Payment, PaymentItem, PaymentCarryForwardSettlement)
        from apps.income.models import IncomeTransaction
        from .models import (
            Refund, RefundPaymentItem, Invoice, InvoiceItem,
            AdvancePayment, AdvanceUsage, CarryForwardDue, CreditNote, DebitNote,
            CreditNoteItem, DebitNoteItem, StudentLedger, DeletedFeeCharge)
        if getattr(request.user, 'role', None) not in ('ADMIN', 'ACCOUNTANT'):
            raise PermissionDenied('Only admins/accountants can reset financial data.')
        student_id = request.data.get('student_id')
        academic_year_id = request.data.get('academic_year')
        if not student_id or not academic_year_id:
            return Response({'detail': 'student_id and academic_year are required.'},
                            status=status.HTTP_400_BAD_REQUEST)
        if not Student.objects.filter(id=student_id).exists():
            return Response({'detail': 'Student not found.'},
                            status=status.HTTP_404_NOT_FOUND)
        dry = str(request.data.get('dry_run', '')).lower() in ('1', 'true', 'yes')
        counts = {}
        with transaction.atomic():
            pay_ids = list(Payment.objects.filter(
                student_id=student_id,
                academic_year_id=academic_year_id).values_list('id', flat=True))
            inv_ids = list(Invoice.objects.filter(
                student_id=student_id,
                academic_year_id=academic_year_id).values_list('id', flat=True))

            def wipe(qs, name):
                counts[name] = qs.count()
                if not dry:
                    qs.delete()

            wipe(AdvanceUsage.objects.filter(payment_id__in=pay_ids),
                 'advance_usages')
            wipe(RefundPaymentItem.objects.filter(refund__invoice_id__in=inv_ids),
                 'refund_items')
            wipe(Refund.objects.filter(invoice_id__in=inv_ids), 'refunds')
            wipe(PaymentCarryForwardSettlement.objects.filter(payment_id__in=pay_ids),
                 'cf_settlements')
            wipe(PaymentItem.objects.filter(payment_id__in=pay_ids), 'payment_items')
            wipe(IncomeTransaction.objects.filter(payment_id__in=pay_ids),
                 'income_transactions')
            wipe(Payment.objects.filter(id__in=pay_ids), 'payments')
            wipe(AdvancePayment.objects.filter(
                student_id=student_id, academic_year_id=academic_year_id), 'advances')
            wipe(CarryForwardDue.objects.filter(
                student_id=student_id,
                to_academic_year_id=academic_year_id), 'carry_forward_dues')
            wipe(DeletedFeeCharge.objects.filter(
                student_id=student_id,
                academic_year_id=academic_year_id), 'deleted_fee_charges')
            wipe(InvoiceItem.objects.filter(invoice_id__in=inv_ids), 'invoice_items')
            wipe(Invoice.objects.filter(id__in=inv_ids), 'invoices')
            wipe(CreditNoteItem.objects.filter(
                credit_note__student_id=student_id,
                credit_note__academic_year_id=academic_year_id), 'credit_note_items')
            wipe(CreditNote.objects.filter(
                student_id=student_id,
                academic_year_id=academic_year_id), 'credit_notes')
            wipe(DebitNoteItem.objects.filter(
                debit_note__student_id=student_id,
                debit_note__academic_year_id=academic_year_id), 'debit_note_items')
            wipe(DebitNote.objects.filter(
                student_id=student_id,
                academic_year_id=academic_year_id), 'debit_notes')
            wipe(StudentLedger.objects.filter(
                student_id=student_id,
                academic_year_id=academic_year_id), 'ledger_entries')
        counts['student_id'] = student_id
        counts['academic_year_id'] = academic_year_id
        counts['dry_run'] = dry
        return Response(counts)

    @action(detail=False, methods=['post'], url_path='reset-student-all-sessions')
    def reset_student_all_sessions(self, request):
        """Wipe ALL financial records for ONE student across ALL academic years.

        Body: {student_id, dry_run?} — dry_run=true only counts.
        """
        from apps.students.models import Student
        from apps.payments.models import (
            Payment, PaymentItem, PaymentCarryForwardSettlement)
        from apps.income.models import IncomeTransaction
        from .models import (
            Refund, RefundPaymentItem, Invoice, InvoiceItem,
            AdvancePayment, AdvanceUsage, CarryForwardDue, CreditNote, DebitNote,
            CreditNoteItem, DebitNoteItem, StudentLedger, DeletedFeeCharge)
        if getattr(request.user, 'role', None) not in ('ADMIN', 'ACCOUNTANT'):
            raise PermissionDenied('Only admins/accountants can reset financial data.')
        student_id = request.data.get('student_id')
        if not student_id:
            return Response({'detail': 'student_id is required.'},
                            status=status.HTTP_400_BAD_REQUEST)
        if not Student.objects.filter(id=student_id).exists():
            return Response({'detail': 'Student not found.'},
                            status=status.HTTP_404_NOT_FOUND)
        dry = str(request.data.get('dry_run', '')).lower() in ('1', 'true', 'yes')
        counts = {}
        with transaction.atomic():
            pay_ids = list(Payment.objects.filter(
                student_id=student_id).values_list('id', flat=True))
            inv_ids = list(Invoice.objects.filter(
                student_id=student_id).values_list('id', flat=True))

            def wipe(qs, name):
                counts[name] = qs.count()
                if not dry:
                    qs.delete()

            wipe(AdvanceUsage.objects.filter(payment_id__in=pay_ids),
                 'advance_usages')
            wipe(RefundPaymentItem.objects.filter(refund__invoice_id__in=inv_ids),
                 'refund_items')
            wipe(Refund.objects.filter(invoice_id__in=inv_ids), 'refunds')
            wipe(PaymentCarryForwardSettlement.objects.filter(payment_id__in=pay_ids),
                 'cf_settlements')
            wipe(PaymentItem.objects.filter(payment_id__in=pay_ids), 'payment_items')
            wipe(IncomeTransaction.objects.filter(payment_id__in=pay_ids),
                 'income_transactions')
            wipe(Payment.objects.filter(id__in=pay_ids), 'payments')
            wipe(AdvancePayment.objects.filter(student_id=student_id), 'advances')
            wipe(CarryForwardDue.objects.filter(student_id=student_id),
                 'carry_forward_dues')
            wipe(DeletedFeeCharge.objects.filter(student_id=student_id),
                 'deleted_fee_charges')
            wipe(InvoiceItem.objects.filter(invoice_id__in=inv_ids), 'invoice_items')
            wipe(Invoice.objects.filter(id__in=inv_ids), 'invoices')
            wipe(CreditNoteItem.objects.filter(
                credit_note__student_id=student_id), 'credit_note_items')
            wipe(CreditNote.objects.filter(student_id=student_id), 'credit_notes')
            wipe(DebitNoteItem.objects.filter(
                debit_note__student_id=student_id), 'debit_note_items')
            wipe(DebitNote.objects.filter(student_id=student_id), 'debit_notes')
            wipe(StudentLedger.objects.filter(student_id=student_id),
                 'ledger_entries')
        counts['student_id'] = student_id
        counts['all_sessions'] = True
        counts['dry_run'] = dry
        return Response(counts)

    @action(detail=False, methods=['get'])
    def stats(self, request):
        from .services import get_current_bs_month
        academic_year_id = request.query_params.get('academic_year')
        current_bs_month = request.query_params.get('current_bs_month') or get_current_bs_month()

        from apps.students.models import Student, AcademicYear
        from apps.fees.models import FeeStructure

        if academic_year_id:
            try:
                year = AcademicYear.objects.filter(id=int(academic_year_id)).first()
            except (TypeError, ValueError):
                return Response({'detail': 'Invalid academic_year'}, status=status.HTTP_400_BAD_REQUEST)
        else:
            year = self.request.academic_year

        student_map = {}

        if year:
            from .services import calculate_student_fees
            refund_agg = Refund.objects.filter(
                invoice__academic_year=year
            ).values('invoice__student').annotate(
                total=models.Sum('amount')
            )
            refund_map = {r['invoice__student']: r['total'] for r in refund_agg}

            # Actual money still owed on invoices already raised. The projection
            # above (`total_due_all_months`) includes future months and is right
            # for the cashier, but a refund screen must not show a student as
            # "partial" when every invoice they hold is fully settled.
            # Alias: a later block in this method rebinds `InvoiceItem` locally.
            from .models import InvoiceItem as _Item
            item_totals = {
                r['invoice__student']: r
                for r in _Item.objects.filter(
                    invoice__academic_year=year).values('invoice__student').annotate(
                        gross=models.Sum('amount'),
                        disc=models.Sum('discount'),
                        fine=models.Sum('fine'),
                        waived=models.Sum('fine_waived'),
                    )
            }
            paid_totals = {
                r['student']: r['paid']
                for r in Invoice.objects.filter(academic_year=year).values(
                    'student').annotate(paid=models.Sum('amount_paid'))
            }
            invoice_balance_map = {}
            for sid, items in item_totals.items():
                net = ((items['gross'] or Decimal('0.00'))
                       - (items['disc'] or Decimal('0.00'))
                       + (items['fine'] or Decimal('0.00'))
                       - (items['waived'] or Decimal('0.00')))
                invoice_balance_map[sid] = max(
                    net - (paid_totals.get(sid) or Decimal('0.00')), Decimal('0.00'))

            # How much each student has actually been let off this session, split
            # out from their total discount. Two queries for the whole roll rather
            # than one per student: the (student, fee_head) pairs that carry a
            # scholarship, and the discount already booked against every line. Imported
            # here because a later block in this method rebinds InvoiceItem as a
            # local name, which would shadow the module-level import here.
            # values_list, not values: values() hands back dicts, and unpacking one
            # yields its field NAMES - the lookup keys would be 'student_id'.
            # A scholarship is defined by the percentage on the student's fee
            # setup — not by the line's `discount`, which also absorbs the
            # cashier's own concession at payment time and therefore changes
            # when a payment is recorded.
            scholarship_map = {}
            for setup in StudentFeeSetup.objects.filter(academic_year=year).exclude(scholarship=''):
                pct = Decimal(str(setup.discount_pct or 0))
                if pct <= 0:
                    continue
                gross = _Item.objects.filter(
                    invoice__academic_year=year,
                    invoice__student_id=setup.student_id,
                    fee_head_id=setup.fee_head_id,
                ).aggregate(total=models.Sum('amount'))['total'] or Decimal('0.00')
                waived = gross * pct / Decimal('100')
                if waived:
                    scholarship_map[setup.student_id] = (
                        scholarship_map.get(setup.student_id, Decimal('0.00')) + waived)

            students = Student.objects.filter(
                current_class__isnull=False,
                academic_year=year,
                is_active=True,
            ).select_related('current_class')
            # Whole-roll month view: one row per BS month summing every
            # student's charge/payment for that month. Fills the Fee Collection
            # screen's "this month yati remaining" panel without a second scan
            # - the engine already keeps these six totals per month.
            monthly_agg = [
                {'month': m, 'gross': Decimal('0.00'), 'discount': Decimal('0.00'),
                 'fine': Decimal('0.00'), 'paid': Decimal('0.00'),
                 'net': Decimal('0.00'), 'due': Decimal('0.00')}
                for m in ['Baisakh', 'Jestha', 'Ashadh', 'Shrawan', 'Bhadra', 'Ashwin',
                          'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra']
            ]
            for student in students:
                calc = calculate_student_fees(
                    student, year, current_bs_month, summary_only=True)
                for i, mrow in enumerate(calc.get('monthly') or ()):
                    if i >= len(monthly_agg):
                        break
                    agg = monthly_agg[i]
                    for k in ('gross', 'discount', 'fine', 'paid', 'net', 'due'):
                        agg[k] += Decimal(str(mrow[k]))
                total_fee = calc['summary']['total_required_all_months']
                total_paid = calc['summary']['total_paid']
                total_due = calc['summary']['total_due_all_months']
                fully_paid = calc['summary']['fully_paid']
                if total_paid <= 0:
                    status = 'unpaid'
                elif fully_paid:
                    status = 'paid'
                elif total_due <= 0:
                    status = 'paid'
                else:
                    status = 'partial'
                # A student counts as holding a scholarship on the strength of the
                # flag on their record, not on whether the percentage happens to be
                # zero, so the fee screen and the admission form never disagree.
                has_scholarship = bool(student.is_scholarship)
                student_map[student.id] = {
                    'total_fee': total_fee,
                    'total_paid': total_paid,
                    'total_due': total_due,
                    'fully_paid': fully_paid,
                    'total_refunded': refund_map.get(student.id, 0),
                    'invoice_balance': invoice_balance_map.get(student.id, Decimal('0.00')),
                    'status': status,
                    'total_discount': calc['summary']['total_discount'],
                    'is_scholarship': has_scholarship,
                    'scholarship_percent': (
                        Decimal(student.scholarship_percent or 0) if has_scholarship
                        else Decimal('0.00')),
                    # Fee setups store a scholarship percentage, so many
                    # scholars have no booked discount yet. Fall back to the
                    # discount the engine actually applied for this session —
                    # otherwise the fee screen reports "Rs 0 waived" for a
                    # student who really does hold a scholarship.
                    'scholarship_amount': scholarship_map.get(student.id) or (
                        calc['summary']['total_discount'] if has_scholarship else Decimal('0.00')
                    ),
                }

        fee_heads = []
        if year:
            from apps.fees.models import InvoiceItem, FeeHead
            fee_head_agg = InvoiceItem.objects.filter(
                invoice__academic_year=year,
                fee_head__isnull=False,
            ).values(
                'fee_head__id', 'fee_head__name'
            ).annotate(
                charged=models.Sum('amount'),
                discount=models.Sum('discount'),
                fine=models.Sum('fine'),
                paid=models.Sum('amount_paid'),
            ).order_by('fee_head__name')
            seen_ids = set()
            for row in fee_head_agg:
                charged = row['charged'] or 0
                discount = row['discount'] or 0
                fine = row['fine'] or 0
                paid = row['paid'] or 0
                fee_heads.append({
                    'id': row['fee_head__id'],
                    'name': row['fee_head__name'] or f'Fee #{row["fee_head__id"]}',
                    'total': charged,
                    'discount': discount,
                    'fine': fine,
                    'paid': paid,
                    'due': charged - discount + fine - paid,
                })
                seen_ids.add(row['fee_head__id'])

            for fh in FeeHead.objects.filter(is_active=True).order_by('order', 'name'):
                if fh.id not in seen_ids:
                    fee_heads.append({
                        'id': fh.id,
                        'name': fh.name,
                        'total': 0,
                        'discount': 0,
                        'fine': 0,
                        'paid': 0,
                        'due': 0,
                    })

        grand_total = sum(fh['total'] for fh in fee_heads)
        grand_paid = sum(fh['paid'] for fh in fee_heads)
        grand_discount = sum(fh['discount'] for fh in fee_heads)
        grand_fine = sum(fh['fine'] for fh in fee_heads)
        grand_due = sum(fh['due'] for fh in fee_heads)

        return Response({
            'students': student_map,
            'fee_heads': fee_heads,
            'grand_total': grand_total,
            'grand_paid': grand_paid,
            'grand_discount': grand_discount,
            'grand_fine': grand_fine,
            'grand_due': grand_due,
            'monthly': monthly_agg,
        })

    @action(detail=True, methods=['post'])
    def add_refund(self, request, pk=None):
        if getattr(request.user, 'role', None) not in ('ADMIN', 'ACCOUNTANT'):
            raise PermissionDenied('Only admins/accountants can issue refunds.')
        from .services import create_refund
        invoice = self.get_object()
        serializer = RefundSerializer(data={**request.data, 'invoice': invoice.id})
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        try:
            refund = create_refund(
                invoice=invoice,
                amount=data['amount'],
                reason=data.get('reason') or '',
                refund_mode=data.get('refund_mode') or '',
                date=data.get('date'),
                date_bs=data.get('date_bs') or '',
                payment=data.get('payment'),
                fee_head=data.get('fee_head'),
                created_by=request.user,
                expected_academic_year=request.academic_year,
            )
            return Response(RefundSerializer(refund).data)
        except ValueError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=False, methods=['post'])
    def generate(self, request):
        from config.permissions import require_roles
        require_roles(request, 'ADMIN', 'ACCOUNTANT')
        serializer = GenerateInvoiceSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        from apps.students.models import Student, AcademicYear
        from apps.fees.models import FeeStructure
        from .services import (effective_fee_amount, _setup_discount,
                               _setup_discount_basis,
                               is_transport_applicable, next_invoice_no,
                               get_exams_for_academic_year,
                               accommodation_head_ids_for,
                               pending_accommodation_items,
                               write_accommodation_items,
                               _benefit_of, _fetch_setup as _setup_for)

        students = Student.objects.filter(id__in=data['student_ids'])
        academic_year = AcademicYear.objects.get(id=data['academic_year'])
        created_invoices = []

        requested_months = data.get('months', [])

        # Fee heads a bus fare or a hostel bed posts to, identified the same way
        # the projection identifies them.
        accommodation_head_ids = accommodation_head_ids_for(academic_year)

        def _to_bs(ad_date):
            if not ad_date:
                return ''
            try:
                from nepali_datetime import date as _nd
                return _nd.from_datetime_date(ad_date).strftime('%Y-%m-%d')
            except Exception:
                return ''

        with transaction.atomic():
            all_skipped = []
            for student in students:
                fee_structures = FeeStructure.objects.filter(
                    class_room=student.current_class,
                    academic_year=academic_year,
                    fee_head_id__in=data['fee_head_ids'],
                ).select_related('fee_head')

                existing_items = InvoiceItem.objects.filter(
                    invoice__student=student,
                    invoice__academic_year=academic_year,
                )
                existing_lookup = set()
                for ei in existing_items.select_related('fee_head'):
                    existing_lookup.add((ei.fee_head_id, ei.month or ''))
                # Deleted/waived charges must never be regenerated until
                # explicitly restored (see restore-items).
                from .models import DeletedFeeCharge
                tombstoned = {
                    (t.fee_head_id, (t.month or '').strip())
                    for t in DeletedFeeCharge.objects.filter(
                        student=student, academic_year=academic_year)
                }

                def _is_deleted(fee_head_id, month):
                    return (fee_head_id, (month or '').strip()) in tombstoned

                def _skip_deleted(fee_head_id, fee_head_name, month):
                    skipped.append({
                        'fee_head_id': fee_head_id,
                        'fee_head_name': fee_head_name,
                        'month': month,
                        'reason': 'deleted',
                        'detail': 'This charge was deleted/waived. Restore it first to bill again.',
                    })

                new_items = []
                skipped = []
                accommodation_items = []
                for fs in fee_structures:
                    if fs.fee_head.condition == 'transport' and not is_transport_applicable(student, academic_year):
                        for m in (requested_months or ['Baisakh']):
                            skipped.append({
                                'fee_head_id': fs.fee_head_id,
                                'fee_head_name': fs.fee_head.name,
                                'month': m,
                                'reason': 'not_applicable',
                                'detail': 'Transport is not applicable to this student.',
                            })
                        continue
                    if fs.fee_head.condition == 'exam':
                        exams_by_month = dict(get_exams_for_academic_year(
                            academic_year, class_room=student.current_class
                        ))
                        # Respect the fee structure's configured collection months
                        # (e.g. quarterly calendar) so billing follows the
                        # structure; exam schedule still supplies labels. Fall
                        # back to exam-schedule months only when none configured.
                        if fs.fee_head.collection_months and fs.fee_head.collection_months.strip():
                            struct_months = [m.strip() for m in fs.fee_head.collection_months.split(',') if m.strip()]
                            valid_months = set(struct_months) | set(exams_by_month.keys())
                            wanted = requested_months or struct_months
                            months = [m for m in wanted if m in valid_months]
                            if not months:
                                for m in (requested_months or struct_months or ['']):
                                    skipped.append({
                                        'fee_head_id': fs.fee_head_id,
                                        'fee_head_name': fs.fee_head.name,
                                        'month': m,
                                        'reason': 'not_applicable',
                                        'detail': 'No applicable exam month for the selected month(s).',
                                    })
                                continue
                        else:
                            if not exams_by_month:
                                for m in (requested_months or ['']):
                                    skipped.append({
                                        'fee_head_id': fs.fee_head_id,
                                        'fee_head_name': fs.fee_head.name,
                                        'month': m,
                                        'reason': 'not_applicable',
                                        'detail': 'No exam is configured for this class/session.',
                                    })
                                continue
                            wanted = requested_months or list(exams_by_month.keys())
                            months = [m for m in wanted if m in exams_by_month]
                            if not months:
                                for m in (requested_months or ['']):
                                    skipped.append({
                                        'fee_head_id': fs.fee_head_id,
                                        'fee_head_name': fs.fee_head.name,
                                        'month': m,
                                        'reason': 'not_applicable',
                                        'detail': 'No exam is configured for the selected month(s).',
                                    })
                                continue
                    elif fs.fee_head.condition == 'transport':
                        # Transport is billed once (Baisakh) by business rule.
                        months = ['Baisakh']
                    else:
                        # Monthly-type heads (monthly, computer_lab, library,
                        # ...): bill the requested months, falling back to the
                        # head's configured collection months. These MUST match
                        # the fee-calculation projection, otherwise the collect
                        # screen offers dues that can never be billed.
                        months = requested_months or fs.fee_head.get_collection_months()
                    exam_label_for = (lambda m: ', '.join(exams_by_month.get(m, []))) if fs.fee_head.condition == 'exam' else (lambda m: '')
                    if fs.fee_head.frequency == 'one_time':
                        # A one-time fee is charged once per session. It must
                        # not depend on which months happened to be ticked —
                        # re-running with a different month used to duplicate it.
                        month = 'Baisakh'
                        already_billed = any(fid == fs.fee_head_id for fid, _m in existing_lookup)
                        if _is_deleted(fs.fee_head_id, month):
                            _skip_deleted(fs.fee_head_id, fs.fee_head.name, month)
                        elif not already_billed:
                            new_items.append((fs, month, exam_label_for(month)))
                            existing_lookup.add((fs.fee_head_id, month))
                        else:
                            skipped.append({
                                'fee_head_id': fs.fee_head_id,
                                'fee_head_name': fs.fee_head.name,
                                'month': month,
                                'reason': 'already_billed',
                                'detail': 'This charge is already billed.',
                            })
                    else:
                        for month in months:
                            if _is_deleted(fs.fee_head_id, month):
                                _skip_deleted(fs.fee_head_id, fs.fee_head.name, month)
                            elif (fs.fee_head_id, month) not in existing_lookup:
                                new_items.append((fs, month, exam_label_for(month)))
                                existing_lookup.add((fs.fee_head_id, month))
                            else:
                                skipped.append({
                                    'fee_head_id': fs.fee_head_id,
                                    'fee_head_name': fs.fee_head.name,
                                    'month': month,
                                    'reason': 'already_billed',
                                    'detail': 'This charge is already billed.',
                                })

                # Accommodation charges - the bus fare and the hostel components.
                #
                # Deliberately not in the loop above: that one reads a flat amount
                # off FeeStructure, which is keyed by class, and no class has a
                # meaningful bus fare or bed rate - two students in one class ride
                # different routes and sleep in different rooms. These resolve from
                # the student's own allocation instead, so they can only be produced
                # here. Before this block they were projected as due on the fee
                # screen and then refused at billing time, which meant a bus fare
                # and a hostel bed could never actually be invoiced.
                accommodation_heads = {
                    h for h in data['fee_head_ids'] if h in accommodation_head_ids
                }
                if accommodation_heads:
                    pending, acc_skipped = pending_accommodation_items(
                        student=student, academic_year=academic_year,
                        requested_heads=accommodation_heads,
                        requested_months=requested_months,
                        already_billed=existing_lookup)
                    accommodation_items.extend(pending)
                    for s in acc_skipped:
                        s['student_id'] = student.id
                    all_skipped.extend(acc_skipped)

                kept_items = []
                for fs, month, label in new_items:
                    if effective_fee_amount(student, fs.fee_head, academic_year, fs.amount) > 0:
                        kept_items.append((fs, month, label))
                    else:
                        skipped.append({
                            'fee_head_id': fs.fee_head_id,
                            'fee_head_name': fs.fee_head.name,
                            'month': month,
                            'reason': 'zero_amount',
                            'detail': 'Configured fee amount is zero for this student.',
                        })
                new_items = kept_items

                for s in skipped:
                    s['student_id'] = student.id
                all_skipped.extend(skipped)

                if not new_items and not accommodation_items:
                    continue

                invoice = Invoice.objects.create(
                    student=student,
                    academic_year=academic_year,
                    invoice_no=next_invoice_no(),
                    issue_date=data['issue_date'],
                    issue_date_bs=_to_bs(data['issue_date']),
                    due_date=data['due_date'],
                    due_date_bs=_to_bs(data['due_date']),
                    remarks=data.get('remarks', ''),
                    created_by=request.user,
                )

                for fs, month, exam_label in new_items:
                    amount = effective_fee_amount(student, fs.fee_head, academic_year, fs.amount)
                    setup = _setup_for(student, fs.fee_head, academic_year)
                    disc_amt, disc_type, disc_value = _setup_discount_basis(
                        student, fs.fee_head, academic_year, amount, setup=setup)
                    benefit_type, benefit_label = _benefit_of(setup)
                    InvoiceItem.objects.create(
                        invoice=invoice,
                        fee_head=fs.fee_head,
                        amount=amount,
                        discount=disc_amt,
                        discount_type=disc_type,
                        discount_value=disc_value,
                        benefit_type=benefit_type,
                        benefit_label=benefit_label,
                        month=month or None,
                        description=exam_label,
                    )

                write_accommodation_items(
                    invoice=invoice, student=student,
                    academic_year=academic_year, pending=accommodation_items)

                created_invoices.append(invoice)

        return Response({
            'message': f'{len(created_invoices)} invoices generated',
            'invoices': InvoiceListSerializer(created_invoices, many=True).data,
            'skipped': all_skipped,
        }, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=['post'], url_path='delete-items')
    def delete_items(self, request):
        """Delete/waive SELECTED charges (invoice items) for one student.

        Body: {student_id, academic_year, items: [{fee_head_id, month, invoice_id?, reason?}]}
        Only UNPAID items (amount_paid <= 0) on invoices without refunds are
        deleted. Paid/partial items are skipped and reported. Invoices left
        with zero items are deleted as well.

        Every successful delete ALSO writes a DeletedFeeCharge tombstone, so
        the charge never resurfaces as a fresh virtual projection (and is
        never auto-selected for payment) until explicitly restored via
        restore-items. Unbilled (virtual, invoice_id=0) rows only waive
        future projection — reported as waived, never as skipped.
        """
        from .services import refresh_invoice_status, effective_fee_amount
        if getattr(request.user, 'role', None) not in ('ADMIN', 'ACCOUNTANT'):
            raise PermissionDenied('Only admins/accountants can delete fee charges.')
        student_id = request.data.get('student_id')
        academic_year_id = request.data.get('academic_year')
        items = request.data.get('items') or []
        if not student_id or not academic_year_id:
            return Response({'detail': 'student_id and academic_year are required.'},
                            status=status.HTTP_400_BAD_REQUEST)
        if not items:
            return Response({'detail': 'items is required (non-empty).'},
                            status=status.HTTP_400_BAD_REQUEST)
        from apps.students.models import Student
        from .models import DeletedFeeCharge, FeeHead, FeeStructure
        try:
            student = Student.objects.select_related('current_class').get(id=student_id)
        except Student.DoesNotExist:
            return Response({'detail': 'Student not found.'},
                            status=status.HTTP_404_NOT_FOUND)
        struct_map = {
            fs.fee_head_id: fs
            for fs in FeeStructure.objects.filter(
                class_room=student.current_class,
                academic_year_id=academic_year_id,
            ).select_related('fee_head')
        }
        deleted = 0
        deleted_invoices = 0
        waived = 0
        skipped = []
        with transaction.atomic():
            affected_inv_ids = set()
            for entry in items:
                fee_head_id = entry.get('fee_head_id')
                month = (entry.get('month') or '').strip()
                invoice_id = entry.get('invoice_id') or None
                reason = (entry.get('reason') or '').strip()[:200]
                if not fee_head_id:
                    skipped.append({**entry, 'reason': 'fee_head_id missing'})
                    continue
                try:
                    fee_head_id = int(fee_head_id)
                except (TypeError, ValueError):
                    skipped.append({**entry, 'reason': 'invalid fee_head_id'})
                    continue
                qs = InvoiceItem.objects.filter(
                    invoice__student_id=student_id,
                    invoice__academic_year_id=academic_year_id,
                    fee_head_id=fee_head_id,
                    month=month,
                )
                if invoice_id:
                    qs = qs.filter(invoice_id=invoice_id)
                item = qs.select_related('invoice', 'fee_head').first()
                if item:
                    if float(item.amount_paid or 0) > 0:
                        skipped.append({**entry, 'reason': 'paid — reverse payment first',
                                        'invoice_no': item.invoice.invoice_no})
                        continue
                    if item.invoice.refunds.exists():
                        skipped.append({**entry, 'reason': 'invoice has refunds',
                                        'invoice_no': item.invoice.invoice_no})
                        continue
                    waived_amount = item.amount
                    head_name = item.fee_head.name if item.fee_head else ''
                    affected_inv_ids.add(item.invoice_id)
                    item.delete()
                    deleted += 1
                else:
                    # Nothing stored: waive the projection itself.
                    fs = struct_map.get(fee_head_id)
                    head_name = fs.fee_head.name if fs else ''
                    waived_amount = (
                        effective_fee_amount(student, fs.fee_head, fs.academic_year, fs.amount)
                        if fs else Decimal('0.00')
                    )
                head = FeeHead.objects.filter(id=fee_head_id).first()
                DeletedFeeCharge.objects.get_or_create(
                    student_id=student_id,
                    academic_year_id=academic_year_id,
                    fee_head_id=fee_head_id,
                    month=month,
                    defaults={
                        'fee_head_name': head_name or (head.name if head else ''),
                        'waived_amount': waived_amount or Decimal('0.00'),
                        'reason': reason,
                        'created_by': request.user,
                    },
                )
                waived += 1
            for inv_id in affected_inv_ids:
                try:
                    inv = Invoice.objects.get(id=inv_id)
                except Invoice.DoesNotExist:
                    continue
                if not inv.items.exists():
                    inv.delete()
                    deleted_invoices += 1
                else:
                    refresh_invoice_status(Invoice.objects.get(id=inv_id))
        return Response({
            'deleted_items': deleted,
            'deleted_empty_invoices': deleted_invoices,
            'waived_items': waived,
            'skipped': skipped,
        })

    @action(detail=False, methods=['post'], url_path='restore-items')
    def restore_items(self, request):
        """Restore previously deleted/waived charges (remove tombstones).

        Body: {student_id, academic_year, items: [{fee_head_id, month}]}
        The charges project again as normal virtual dues on the next fee
        calculation (they are NOT rebilled automatically — use generate).
        """
        if getattr(request.user, 'role', None) not in ('ADMIN', 'ACCOUNTANT'):
            raise PermissionDenied('Only admins/accountants can restore fee charges.')
        from .models import DeletedFeeCharge
        student_id = request.data.get('student_id')
        academic_year_id = request.data.get('academic_year')
        items = request.data.get('items') or []
        if not student_id or not academic_year_id:
            return Response({'detail': 'student_id and academic_year are required.'},
                            status=status.HTTP_400_BAD_REQUEST)
        restored = 0
        with transaction.atomic():
            for entry in items:
                try:
                    fee_head_id = int(entry.get('fee_head_id'))
                except (TypeError, ValueError):
                    continue
                month = (entry.get('month') or '').strip()
                restored += DeletedFeeCharge.objects.filter(
                    student_id=student_id,
                    academic_year_id=academic_year_id,
                    fee_head_id=fee_head_id,
                    month=month,
                ).delete()[0]
        return Response({'restored_items': restored})

    @action(detail=False, methods=['get'])
    def fee_calculation(self, request):
        from .services import get_current_bs_month
        student_id = request.query_params.get('student_id')
        academic_year_id = request.query_params.get('academic_year')
        current_bs_month = request.query_params.get('current_bs_month') or get_current_bs_month()

        if not student_id:
            return Response({'error': 'student_id is required'}, status=status.HTTP_400_BAD_REQUEST)

        from apps.students.models import Student, AcademicYear

        try:
            student = Student.objects.get(id=student_id)
        except Student.DoesNotExist:
            return Response({'error': 'Student not found'}, status=status.HTTP_404_NOT_FOUND)

        if academic_year_id:
            year = AcademicYear.objects.filter(id=academic_year_id).first()
        else:
            year = self.request.academic_year

        if not year:
            return Response({'error': 'No academic year found'}, status=status.HTTP_400_BAD_REQUEST)

        from .services import calculate_student_fees
        result = calculate_student_fees(student, year, current_bs_month)

        result['student'] = {
            'id': student.id,
            'full_name': f'{student.first_name} {student.last_name}'.strip(),
            'admission_no': student.admission_no or '',
            'class_name': student.current_class.name if student.current_class else '',
            'section_name': student.section.name if student.section else '',
        }

        return Response(result)

    @action(detail=False, methods=['get'], url_path='student_bill')
    def student_bill(self, request):
        """Consolidated billing summary — SINGLE source of truth.

        Applicable Fees -> Gross -> Less Discount -> Add Fine
        -> Add Previous Due -> TOTAL PAYABLE -> Less Payment -> REMAINING DUE.

        Params: student_id (required), academic_year (defaults to session),
        current_bs_month/billing_month (defaults to current BS month),
        payment_amount, discount, fine (optional preview inputs).
        """
        from decimal import Decimal
        from .services import get_current_bs_month, calculate_student_bill
        student_id = request.query_params.get('student_id')
        academic_year_id = request.query_params.get('academic_year')
        billing_month = (
            request.query_params.get('billing_month')
            or request.query_params.get('current_bs_month')
            or get_current_bs_month()
        )
        if not student_id:
            return Response({'error': 'student_id is required'}, status=status.HTTP_400_BAD_REQUEST)

        from apps.students.models import Student, AcademicYear
        try:
            student = Student.objects.select_related('current_class', 'section').get(id=student_id)
        except Student.DoesNotExist:
            return Response({'error': 'Student not found'}, status=status.HTTP_404_NOT_FOUND)

        if academic_year_id:
            year = AcademicYear.objects.filter(id=academic_year_id).first()
        else:
            year = self.request.academic_year
        if not year:
            return Response({'error': 'No academic year found'}, status=status.HTTP_400_BAD_REQUEST)

        def _num(key):
            try:
                return Decimal(str(request.query_params.get(key, '0') or '0'))
            except Exception:
                return Decimal('0')

        bill = calculate_student_bill(
            student, year, billing_month,
            payment_amount=_num('payment_amount'),
            extra_discount=_num('discount'),
            extra_fine=_num('fine'),
        )
        bill['student'] = {
            'id': student.id,
            'full_name': f'{student.first_name} {student.last_name}'.strip(),
            'admission_no': student.admission_no or '',
            'class_name': student.current_class.name if student.current_class else '',
            'section_name': student.section.name if student.section else '',
        }
        return Response(bill)

    @action(detail=False, methods=['get'])
    def exam_months(self, request):
        """Return the BS month names where exams are configured for the given academic year."""
        from apps.students.models import AcademicYear
        academic_year_id = request.query_params.get('academic_year')
        if not academic_year_id:
            return Response({'error': 'academic_year is required'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            year = AcademicYear.objects.get(id=academic_year_id)
        except AcademicYear.DoesNotExist:
            return Response({'error': 'Academic year not found'}, status=status.HTTP_404_NOT_FOUND)
        months = get_exam_months_for_academic_year(year)
        return Response({'exam_months': months})

    @action(detail=False, methods=['get'])
    def monthly_register(self, request):
        from apps.students.models import Student, AcademicYear

        NEPAL_MONTHS = ['Baisakh','Jestha','Ashadh','Shrawan','Bhadra','Ashwin','Kartik','Mangsir','Poush','Magh','Falgun','Chaitra']

        academic_year_id = request.query_params.get('academic_year')
        class_id = request.query_params.get('class_room')
        search = request.query_params.get('search', '').strip()

        if academic_year_id:
            year = AcademicYear.objects.filter(id=academic_year_id).first()
        elif request.query_params.get('all_years') == 'true':
            year = None  # "All Years" — combine charges from every session
        else:
            year = self.request.academic_year

        students_qs = Student.objects.filter(is_active=True).select_related('current_class', 'section')
        if class_id:
            students_qs = students_qs.filter(current_class_id=class_id)
        if search:
            from django.db.models import Q
            students_qs = students_qs.filter(
                Q(first_name__icontains=search) |
                Q(last_name__icontains=search) |
                Q(admission_no__icontains=search)
            )
        section = request.query_params.get('section', '').strip()
        if section:
            students_qs = students_qs.filter(section__name=section)
        students_qs = students_qs.order_by('current_class__name', 'first_name')

        results = []
        for student in students_qs:
            items = InvoiceItem.objects.filter(
                invoice__student=student,
            )
            if year:
                items = items.filter(invoice__academic_year=year)

            month_data = {}
            for m in NEPAL_MONTHS:
                mi = items.filter(month=m)
                total = Decimal(mi.aggregate(t=models.Sum('amount'))['t'] or 0)
                paid = Decimal(mi.aggregate(p=models.Sum('amount_paid'))['p'] or 0)
                discount = Decimal(mi.aggregate(d=models.Sum('discount'))['d'] or 0)
                fine = Decimal(mi.aggregate(f=models.Sum('fine'))['f'] or 0)
                waived = Decimal(mi.aggregate(w=models.Sum('fine_waived'))['w'] or 0)
                month_data[m] = {'total': total, 'paid': paid,
                                 'due': max(total - discount + fine - waived - paid, Decimal('0.00'))}

            total_all = sum(d['total'] for d in month_data.values())
            paid_all = sum(d['paid'] for d in month_data.values())
            agg = items.aggregate(
                d=models.Sum('discount'), f=models.Sum('fine'),
                w=models.Sum('fine_waived'),
            )
            discount_all = Decimal(agg['d'] or 0)
            waived_all = Decimal(agg['w'] or 0)
            fine_all = Decimal(agg['f'] or 0) - waived_all  # waived fine was never charged
            net_all = total_all - discount_all + fine_all
            balance_all = max(net_all - paid_all, Decimal('0.00'))

            results.append({
                'student_id': student.id,
                'student_name': f'{student.first_name} {student.last_name}'.strip(),
                'admission_no': student.admission_no or '',
                'class_name': student.current_class.name if student.current_class else '',
                'class_id': student.current_class_id,
                'section_name': student.section.name if student.section else '',
                'months': month_data,
                'total': total_all,
                'discount': discount_all,
                'fine': fine_all,
                'net': net_all,
                'paid': paid_all,
                'balance': balance_all,
                # A student with no charges at all is not "paid" — that label
                # belongs to a real bill that was fully settled.
                'status': 'paid' if total_all > 0 and balance_all <= 0
                          else 'partial' if paid_all > 0 else 'unpaid',
            })

        return Response({
            'results': results,
            'months': NEPAL_MONTHS,
            'total_students': len(results),
        })

    @action(detail=False, methods=['get'])
    def student_ledger(self, request):
        """Complete per-student fee ledger.

        Reconstructed chronologically from the source of truth so it always
        reconciles to the student's outstanding balance:
        opening balance (carry-forward due), invoice charges (fee / discount /
        fine), payments (incl. advance and carry-forward settlements),
        refunds and payment reversals — each row with a running balance.

        Params: student (required), academic_year (defaults to current session).
        """
        from datetime import date as _date
        from apps.payments.models import Payment
        from apps.students.models import Student, AcademicYear
        from .models import CarryForwardDue, Refund
        from .services import _q, _d

        PAY_MODE_LABEL = {c: name for c, name in Payment.MODE_CHOICES}
        REFUND_MODE_LABEL = dict(Refund._meta.get_field('refund_mode').choices or [])

        def person_name(user):
            return (getattr(user, 'full_name', '') or user.username) if user else ''

        def to_bs(ad_date):
            """AD date -> BS 'YYYY-MM-DD'; falls back to stored BS if any."""
            if not ad_date:
                return ''
            try:
                from nepali_datetime import date as _nd
                return _nd.from_datetime_date(ad_date).strftime('%Y-%m-%d')
            except Exception:
                return ''

        student_id = request.query_params.get('student')
        if not student_id:
            return Response({'detail': 'student is required'}, status=400)

        academic_year = request.query_params.get('academic_year')
        if academic_year and str(academic_year).lower() != 'all':
            year_id = academic_year
        elif request.academic_year:
            year_id = request.academic_year.id
        else:
            return Response({'detail': 'No academic year selected'}, status=400)

        student = Student.objects.select_related('current_class', 'section').filter(pk=student_id).first()
        if not student:
            return Response({'detail': 'Student not found'}, status=404)
        year_obj = AcademicYear.objects.filter(pk=year_id).first()

        rows = []
        session_start = year_obj.start_date if year_obj else _date(2000, 1, 1)

        def add(date, seq, date_bs='', **kw):
            rows.append((date or session_start, seq, {**kw, 'date_bs': date_bs or to_bs(date)}))

        # 1. Opening balance (carry-forward dues into this session)
        for cf in CarryForwardDue.objects.filter(student=student, to_academic_year_id=year_id):
            add(cf.to_academic_year.start_date, 0, type='opening',
                description=f"Opening balance - {cf.fee_head_name or cf.fee_head.name}" + (f" ({cf.month})" if cf.month else ''),
                fee_head_id=cf.fee_head_id,
                fee_head_name=cf.fee_head_name or (cf.fee_head.name if cf.fee_head else ''),
                debit=_q(cf.due_amount), credit=Decimal('0.00'))

        # 2. Invoice charges: fee, discount, fine per invoice line
        for it in InvoiceItem.objects.filter(
            invoice__student=student, invoice__academic_year_id=year_id
        ).select_related('invoice', 'fee_head').order_by('invoice__issue_date', 'id'):
            inv = it.invoice
            head = it.fee_head.name if it.fee_head else 'Fee'
            m = f" ({it.month})" if it.month else ''
            add(inv.issue_date, 1, inv.issue_date_bs or '', type='invoice',
                description=f"Fee - {head}{m}", ref=inv.invoice_no,
                fee_head_id=it.fee_head_id, fee_head_name=head,
                debit=_q(it.amount), credit=Decimal('0.00'))
            if _d(it.discount) > 0:
                add(inv.issue_date, 1, inv.issue_date_bs or '', type='discount',
                    description=f"Discount applied - {head}{m}", ref=inv.invoice_no,
                    fee_head_id=it.fee_head_id, fee_head_name=head,
                    debit=Decimal('0.00'), credit=_q(it.discount))
            if _d(it.fine) > 0:
                add(inv.issue_date, 1, inv.issue_date_bs or '', type='fine',
                    description=f"Fine charged - {head}{m}", ref=inv.invoice_no,
                    fee_head_id=it.fee_head_id, fee_head_name=head,
                    debit=_q(it.fine), credit=Decimal('0.00'))

        # 3. Payments (active payments only)
        for p in Payment.objects.filter(student=student, academic_year_id=year_id).exclude(status='Reversed').select_related('received_by').prefetch_related('items__fee_head', 'cf_settlements__carry_forward_due__fee_head'):
            pcommon = {
                'payment_mode': p.payment_mode,
                'payment_mode_display': PAY_MODE_LABEL.get(p.payment_mode, p.payment_mode),
                'receipt_no': p.receipt_no,
                'received_by': person_name(p.received_by),
                'transaction_id': p.transaction_id,
                'remarks': p.remarks,
            }
            for pi in p.items.all():
                head = pi.fee_head.name if pi.fee_head else 'Fee'
                m = f" ({pi.month})" if pi.month else ''
                add(p.date, 2, p.date_bs or '', type='payment',
                    description=f"Payment - {head}{m}", ref=p.payment_no,
                    fee_head_id=pi.fee_head_id, fee_head_name=head,
                    debit=Decimal('0.00'), credit=_q(pi.amount + pi.fine), **pcommon)
            for s in p.cf_settlements.all():
                cf = s.carry_forward_due
                cf_name = cf.fee_head_name or (cf.fee_head.name if cf.fee_head else '')
                add(p.date, 2, p.date_bs or '', type='payment',
                    description=f"Carry-forward settlement - {cf_name}", ref=p.payment_no,
                    fee_head_id=cf.fee_head_id, fee_head_name=cf_name,
                    debit=Decimal('0.00'), credit=_q(s.amount), **pcommon)
            if _d(p.advance) > 0:
                add(p.date, 2, p.date_bs or '', type='advance',
                    description='Advance payment (leftover)', ref=p.payment_no,
                    fee_head_id=None, fee_head_name='Advance',
                    debit=Decimal('0.00'), credit=_q(p.advance), **pcommon)

        # 4. Refunds
        for r in Refund.objects.filter(invoice__student=student, invoice__academic_year_id=year_id).select_related('invoice', 'fee_head', 'created_by'):
            add(r.date, 3, r.date_bs or '', type='refund',
                description=f"Refund - {r.reason or 'fee refund'}", ref=r.refund_no,
                fee_head_id=r.fee_head_id, fee_head_name=r.fee_head.name if r.fee_head else '',
                refund_mode=r.refund_mode,
                refund_mode_display=REFUND_MODE_LABEL.get(r.refund_mode, r.refund_mode),
                reason=r.reason,
                processed_by=person_name(r.created_by),
                debit=_q(r.amount), credit=Decimal('0.00'))

        # 5. Payment reversals
        for p in Payment.objects.filter(student=student, academic_year_id=year_id, status='Reversed').select_related('received_by', 'reversed_by').prefetch_related('items__fee_head'):
            pcommon = {
                'payment_mode': p.payment_mode,
                'payment_mode_display': PAY_MODE_LABEL.get(p.payment_mode, p.payment_mode),
                'receipt_no': p.receipt_no,
                'received_by': person_name(p.received_by),
                'transaction_id': p.transaction_id,
                'reversal_remarks': p.reversal_remarks,
                'reversed_by': person_name(p.reversed_by),
            }
            for pi in p.items.all():
                head = pi.fee_head.name if pi.fee_head else 'Fee'
                m = f" ({pi.month})" if pi.month else ''
                add(p.date, 4, p.date_bs or '', type='reversal',
                    description=f"Reversal - {head}{m}", ref=p.payment_no,
                    fee_head_id=pi.fee_head_id, fee_head_name=head,
                    debit=_q(pi.amount + pi.fine), credit=Decimal('0.00'), **pcommon)
            # NOTE: no advance reversal row here. The original payment is excluded
            # from section 3 (status=Reversed), so its advance credit never enters
            # the balance; adding a reversal debit would double-count it.

        rows.sort(key=lambda r: (r[0], r[1]))
        balance = Decimal('0.00')
        entries = []
        for date, _seq, e in rows:
            balance = balance + _d(e['debit']) - _d(e['credit'])
            entries.append({
                'type': e['type'],
                'date': date.isoformat(),
                'date_bs': e['date_bs'],
                'ref': e.get('ref', ''),
                'description': e.get('description', ''),
                'fee_head_id': e.get('fee_head_id'),
                'fee_head_name': e.get('fee_head_name', ''),
                'debit': _q(e['debit']),
                'credit': _q(e['credit']),
                'balance': _q(balance),
                'payment_mode': e.get('payment_mode', ''),
                'payment_mode_display': e.get('payment_mode_display', ''),
                'receipt_no': e.get('receipt_no', ''),
                'received_by': e.get('received_by', ''),
                'transaction_id': e.get('transaction_id', ''),
                'remarks': e.get('remarks', ''),
                'refund_mode': e.get('refund_mode', ''),
                'refund_mode_display': e.get('refund_mode_display', ''),
                'reason': e.get('reason', ''),
                'processed_by': e.get('processed_by', ''),
                'reversal_remarks': e.get('reversal_remarks', ''),
                'reversed_by': e.get('reversed_by', ''),
            })

        summary = {
            'opening': _q(sum(_d(x['debit']) for x in entries if x['type'] == 'opening')),
            'charged': _q(sum(_d(x['debit']) for x in entries if x['type'] == 'invoice')),
            'discount': _q(sum(_d(x['credit']) for x in entries if x['type'] == 'discount')),
            'fine': _q(sum(_d(x['debit']) for x in entries if x['type'] == 'fine')),
            'paid': _q(sum(_d(x['credit']) for x in entries if x['type'] in ('payment', 'advance'))),
            'refunded': _q(sum(_d(x['debit']) for x in entries if x['type'] == 'refund')),
            'reversed': _q(sum(_d(x['debit']) for x in entries if x['type'] == 'reversal')),
            'closing_balance': _q(balance),
            'count': len(entries),
        }
        summary['net_payable'] = _q(sum(_d(x['debit']) for x in entries if x['type'] == 'invoice')
                                   - sum(_d(x['credit']) for x in entries if x['type'] == 'discount'))

        # "Due now" — fees payable up to the current BS month (matches the
        # fee calculation screen), plus carry-forward remaining, minus any
        # advance balance. The running-balance closing figure above is the
        # full-year outstanding.
        from .services import get_current_bs_month
        MONTH_IDX = {m[0]: idx for idx, m in enumerate(NEPAL_MONTHS)}
        cur_month = get_current_bs_month()
        cur_idx = MONTH_IDX.get(cur_month, 0)

        due_now = Decimal('0.00')
        for it in InvoiceItem.objects.filter(
            invoice__student=student, invoice__academic_year_id=year_id
        ):
            if MONTH_IDX.get(it.month or '', 0) > cur_idx:
                continue
            net = _d(it.amount) - _d(it.discount) + _d(it.fine) - _d(it.fine_waived)
            due_now += max(net - _d(it.amount_paid), Decimal('0.00'))

        cf_remaining = Decimal('0.00')
        for cf in CarryForwardDue.objects.filter(student=student, to_academic_year_id=year_id):
            cf_remaining += max(_d(cf.due_amount) - _d(cf.amount_settled), Decimal('0.00'))

        from .models import AdvancePayment
        # Only the unused part of an advance can settle a due — not the
        # original amount that was already consumed on earlier months.
        adv_balance = sum(
            (max(_d(a.total_amount) - _d(a.amount_used), Decimal('0.00'))
             for a in AdvancePayment.objects.filter(
                 student=student, academic_year_id=year_id)),
            Decimal('0.00'),
        )

        summary['due_now'] = _q(due_now)
        summary['carry_forward_remaining'] = _q(cf_remaining)
        summary['advance_balance'] = _q(adv_balance)
        summary['grand_due'] = _q(max(due_now + cf_remaining - adv_balance, Decimal('0.00')))
        summary['current_bs_month'] = cur_month

        return Response({
            'student': {
                'id': student.id,
                'full_name': student.full_name,
                'admission_no': student.admission_no,
                'roll_no': student.roll_no,
                'class_name': student.current_class.name if student.current_class else '',
                'section_name': student.section.name if student.section else '',
                'guardian_name': student.guardian_name or student.father_name or '',
                'guardian_relation': student.guardian_relation or '',
                'phone': student.phone or student.guardian_phone or student.father_phone or '',
            },
            'academic_year_id': int(year_id),
            'academic_year_name': year_obj.name if year_obj else '',
            'session_start': year_obj.start_date.isoformat() if year_obj and year_obj.start_date else '',
            'session_end': year_obj.end_date.isoformat() if year_obj and year_obj.end_date else '',
            'session_start_bs': to_bs(year_obj.start_date) if year_obj else '',
            'session_end_bs': to_bs(year_obj.end_date) if year_obj else '',
            'entries': entries,
            'summary': summary,
        })


class RefundViewSet(viewsets.ModelViewSet):
    queryset = Refund.objects.select_related(
        'invoice', 'invoice__student', 'invoice__academic_year', 'created_by'
    ).all()
    serializer_class = RefundSerializer
    filterset_fields = ['invoice', 'refund_mode', 'invoice__academic_year', 'invoice__student']

    def get_queryset(self):
        qs = super().get_queryset()
        academic_year = self.request.query_params.get('invoice__academic_year')
        if academic_year:
            qs = qs.filter(invoice__academic_year_id=academic_year)
        elif self.request.academic_year:
            qs = qs.filter(invoice__academic_year=self.request.academic_year)
        else:
            qs = qs.none()
        return qs

    def create(self, request, *args, **kwargs):
        if getattr(request.user, 'role', None) not in ('ADMIN', 'ACCOUNTANT'):
            raise PermissionDenied('Only admins/accountants can issue refunds.')
        from .services import create_refund
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        try:
            refund = create_refund(
                invoice=data['invoice'],
                amount=data['amount'],
                reason=data.get('reason') or '',
                refund_mode=data.get('refund_mode') or 'Cash',
                date=data.get('date'),
                date_bs=data.get('date_bs') or '',
                payment=data.get('payment'),
                fee_head=data.get('fee_head'),
                created_by=request.user,
                expected_academic_year=request.academic_year,
            )
        except ValueError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(RefundSerializer(refund).data, status=status.HTTP_201_CREATED)

    def perform_destroy(self, instance):
        from .services import void_refund, ledger_entry
        if getattr(self.request.user, 'role', None) not in ('ADMIN', 'ACCOUNTANT'):
            raise PermissionDenied('Only admins/accountants can delete refunds.')
        ref_no = instance.refund_no or f'REFUND-{instance.pk}'
        restored, inv = void_refund(instance)
        ledger_entry(
            inv.student, inv.academic_year, 'refund_reversal', ref_no,
            instance.date, instance.date_bs or '',
            f"Refund {ref_no} deleted by {self.request.user.username}",
            credit=restored, invoice=inv,
        )


class ExpenseViewSet(viewsets.ModelViewSet):
    queryset = Expense.objects.select_related('created_by').all()
    serializer_class = ExpenseSerializer
    filterset_fields = ['category', 'payment_mode', 'academic_year']
    search_fields = ['title', 'paid_to', 'bill_no']
    ordering_fields = ['date', 'amount', 'created_at']

    def _require_finance_role(self):
        if getattr(self.request.user, 'role', None) not in ('ADMIN', 'ACCOUNTANT'):
            raise PermissionDenied('Only admins/accountants can manage expenses.')

    def get_queryset(self):
        qs = super().get_queryset()
        all_years = self.request.query_params.get('all_years') == 'true'
        if not all_years and not self.request.query_params.get('academic_year'):
            if self.request.academic_year:
                # Older demo expenses have no session — keep them visible
                # alongside this year's instead of hiding them entirely.
                qs = qs.filter(Q(academic_year=self.request.academic_year) | Q(academic_year__isnull=True))
        date_from = self.request.query_params.get('date_from')
        date_to = self.request.query_params.get('date_to')
        if date_from:
            qs = qs.filter(date__gte=date_from)
        if date_to:
            qs = qs.filter(date__lte=date_to)
        month = self.request.query_params.get('month')
        if month:
            if str(month).isdigit():
                qs = qs.filter(date__month=int(month))
            else:
                qs = qs.filter(date_bs__icontains=month)
        return qs

    @action(detail=False, methods=['get'], url_path='categories')
    def categories(self, request):
        """Per-category count and spend, aggregated in SQL over the full ledger."""
        qs = self.filter_queryset(self.get_queryset())
        rows = (qs.values('category')
                  .annotate(count=models.Count('id'),
                            total=Coalesce(models.Sum('amount'), Decimal('0.00')))
                  .order_by('category'))
        return Response([
            {'id': i + 1, 'name': r['category'] or '', 'description': '',
             'is_active': True, 'count': r['count'], 'total': r['total']}
            for i, r in enumerate(rows)
        ])

    def perform_create(self, serializer):
        self._require_finance_role()
        serializer.save(academic_year=self.request.academic_year,
                        created_by=self.request.user)

    def perform_update(self, serializer):
        self._require_finance_role()
        # Keep the original session — editing an old expense must not silently
        # move it into the currently active year.
        serializer.save(created_by=serializer.instance.created_by or self.request.user)

    def perform_destroy(self, instance):
        self._require_finance_role()
        instance.delete()


class FeeCategoryViewSet(viewsets.ModelViewSet):
    queryset = FeeCategory.objects.all()
    serializer_class = FeeCategorySerializer
    filterset_fields = ['is_active']
    search_fields = ['name']


class DiscountViewSet(viewsets.ModelViewSet):
    queryset = Discount.objects.all()
    serializer_class = DiscountSerializer
    filterset_fields = ['discount_type', 'is_active']
    search_fields = ['name', 'description']

    @action(detail=False, methods=['get'])
    def student_discounts(self, request):
        """Applied per-student discounts.

        Source of truth is InvoiceItem.discount (the exact amounts fee
        collection deducts: net per line = amount - discount + fine), grouped
        per invoice line. Discount type/percentage is derived from
        StudentFeeSetup when a percentage setup exists for that
        student+fee_head+session.

        Scoped to the current academic session by default; pass
        `academic_year=<id>` to view a specific session, or `academic_year=all`
        to include every session.
        """
        from django.db.models import Q
        from .services import _q

        qs = InvoiceItem.objects.filter(discount__gt=0).select_related(
            'invoice', 'invoice__student', 'invoice__student__current_class',
            'invoice__student__section', 'fee_head', 'invoice__academic_year',
            'invoice__created_by',
        )

        academic_year = request.query_params.get('academic_year')
        if academic_year and str(academic_year).lower() != 'all':
            qs = qs.filter(invoice__academic_year_id=academic_year)
        elif not academic_year and request.academic_year:
            qs = qs.filter(invoice__academic_year=request.academic_year)

        class_room = request.query_params.get('class_room')
        if class_room:
            qs = qs.filter(invoice__student__current_class_id=class_room)
        section = request.query_params.get('section')
        if section:
            qs = qs.filter(invoice__student__section_id=section)
        fee_head = request.query_params.get('fee_head')
        if fee_head:
            qs = qs.filter(fee_head_id=fee_head)
        status = request.query_params.get('status')
        if status:
            qs = qs.filter(invoice__status=status)
        search = request.query_params.get('search', '').strip()
        if search:
            qs = qs.filter(
                Q(invoice__student__first_name__icontains=search)
                | Q(invoice__student__last_name__icontains=search)
                | Q(invoice__student__admission_no__icontains=search)
                | Q(invoice__invoice_no__icontains=search)
            )

        page_size = int(request.query_params.get('page_size') or 500)
        items = list(qs.order_by('-invoice__issue_date', 'id')[:page_size])

        from .models import StudentFeeSetup
        setup_map = {}
        if items:
            setups = StudentFeeSetup.objects.filter(
                academic_year_id__in={i.invoice.academic_year_id for i in items},
                student_id__in={i.invoice.student_id for i in items},
                fee_head_id__in={i.fee_head_id for i in items},
            )
            setup_map = {(s.student_id, s.fee_head_id, s.academic_year_id): s for s in setups}

        results = []
        for item in items:
            inv = item.invoice
            st = inv.student
            setup = setup_map.get((st.id, item.fee_head_id, inv.academic_year_id))
            pct = _q(setup.discount_pct) if setup else Decimal('0.00')
            dtype = 'percentage' if pct > 0 else 'fixed'
            original = _q(item.amount)
            discount_amt = _q(item.discount)
            results.append({
                'id': item.id,
                'invoice_id': inv.id,
                'invoice_no': inv.invoice_no,
                'student_id': st.id,
                'student_name': st.full_name,
                'admission_no': st.admission_no,
                'roll_no': st.roll_no,
                'class_id': st.current_class_id,
                'class_name': st.current_class.name if st.current_class else '',
                'section_id': st.section_id,
                'section_name': st.section.name if st.section else '',
                'fee_head_id': item.fee_head_id,
                'fee_head_name': item.fee_head.name if item.fee_head else '',
                'discount_type': dtype,
                'discount_pct': pct,
                'discount_amount': discount_amt,
                'original_amount': original,
                'discounted_amount': _q(original - discount_amt),
                'fine': _q(item.fine),
                'month': item.month or '',
                'invoice_date': inv.issue_date,
                'invoice_date_bs': inv.issue_date_bs or '',
                'academic_year_id': inv.academic_year_id,
                'academic_year_name': inv.academic_year.name if inv.academic_year else '',
                'status': inv.status,
                'reason': inv.remarks or '',
                'created_by_name': (inv.created_by.full_name or inv.created_by.username) if inv.created_by else '',
            })

        return Response({
            'count': len(results),
            'results': results,
            'summary': {
                'count': len(results),
                'student_count': len({r['student_id'] for r in results}),
                'total_discount': sum((r['discount_amount'] for r in results), Decimal('0.00')),
                'total_original': sum((r['original_amount'] for r in results), Decimal('0.00')),
                'total_discounted': sum((r['discounted_amount'] for r in results), Decimal('0.00')),
            },
        })


class FineViewSet(viewsets.ModelViewSet):
    queryset = Fine.objects.all()
    serializer_class = FineSerializer
    filterset_fields = ['fine_type', 'is_active']
    search_fields = ['name']


class StudentFeeSetupViewSet(viewsets.ModelViewSet):
    queryset = StudentFeeSetup.objects.select_related('student', 'fee_head', 'academic_year').all()
    serializer_class = StudentFeeSetupSerializer
    filterset_fields = ['student', 'fee_head', 'academic_year']
    search_fields = ['student__first_name', 'student__admission_no', 'fee_head__name']

    def get_queryset(self):
        qs = super().get_queryset()
        academic_year = self.request.query_params.get('academic_year')
        if academic_year:
            qs = qs.filter(academic_year_id=academic_year)
        elif self.request.academic_year:
            qs = qs.filter(academic_year=self.request.academic_year)
        student = self.request.query_params.get('student')
        if student:
            qs = qs.filter(student_id=student)
        return qs


class CarryForwardDueViewSet(viewsets.ModelViewSet):
    queryset = CarryForwardDue.objects.select_related(
        'student', 'fee_head', 'from_academic_year', 'to_academic_year'
    ).all()
    serializer_class = CarryForwardDueSerializer
    filterset_fields = ['student', 'from_academic_year', 'to_academic_year', 'is_fully_settled']
    search_fields = ['student__first_name', 'student__admission_no', 'fee_head_name']

    def get_queryset(self):
        qs = super().get_queryset()
        academic_year = self.request.query_params.get('to_academic_year')
        if academic_year:
            qs = qs.filter(to_academic_year_id=academic_year)
        elif self.request.academic_year:
            qs = qs.filter(to_academic_year=self.request.academic_year)
        else:
            qs = qs.none()
        return qs


class AdvancePaymentViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = AdvancePayment.objects.select_related(
        'student', 'student__current_class', 'academic_year', 'payment'
    ).prefetch_related('items__fee_head', 'usages__payment').all()
    serializer_class = AdvancePaymentSerializer
    filterset_fields = ['student', 'academic_year', 'payment_method']
    search_fields = ['student__first_name', 'student__last_name', 'student__admission_no']

    def get_queryset(self):
        qs = super().get_queryset()
        academic_year = self.request.query_params.get('academic_year')
        if academic_year:
            qs = qs.filter(academic_year_id=academic_year)
        elif self.request.academic_year:
            qs = qs.filter(academic_year=self.request.academic_year)
        else:
            qs = qs.none()
        student_id = self.request.query_params.get('student')
        if student_id:
            qs = qs.filter(student_id=student_id)
        has_balance = self.request.query_params.get('has_balance')
        if has_balance == 'true':
            qs = qs.filter(total_amount__gt=models.F('amount_used'))
        return qs

    @action(detail=True, methods=['get'])
    def usages(self, request, pk=None):
        advance = self.get_object()
        usages = advance.usages.select_related('payment').all()
        serializer = AdvanceUsageSerializer(usages, many=True)
        return Response(serializer.data)

    @action(detail=False, methods=['get'])
    def summary(self, request):
        qs = self.get_queryset()
        total_advanced = qs.aggregate(total=models.Sum('total_amount'))['total'] or 0
        total_used = qs.aggregate(total=models.Sum('amount_used'))['total'] or 0
        total_remaining = qs.filter(total_amount__gt=models.F('amount_used')).aggregate(
            total=models.Sum(models.F('total_amount') - models.F('amount_used'))
        )['total'] or 0
        return Response({
            'total_advanced': total_advanced,
            'total_used': total_used,
            'total_remaining': total_remaining,
            'count': qs.count(),
        })


def record_audit(*, user=None, action='OTHER', module='FINANCE', model_name='',
                 record_type='', object_id='', object_repr='', changes=None,
                 before_data=None, after_data=None, description='', remarks='',
                 request=None):
    """Thin wrapper over the central audit service.

    Imported lazily so the fees app keeps working even if the audit app is
    removed, and wrapped in try/except at every call site: an audit write must
    never be the reason a fee change fails to save.
    """
    from apps.audit_log.services import record_audit as _record
    return _record(
        user=user, action=action, module=module, model_name=model_name,
        record_type=record_type, object_id=object_id, object_repr=object_repr,
        changes=changes, before_data=before_data, after_data=after_data,
        description=description, remarks=remarks, request=request)


def _audit_best_effort(**kwargs):
    """Fire-and-forget audit write. Never raises.

    Losing an audit row is bad; refusing a scholarship because the audit insert
    failed would be worse. The failure is left visible in the server log.
    """
    try:
        record_audit(**kwargs)
    except Exception as exc:  # pragma: no cover - defensive
        import logging
        logging.getLogger('fees.audit').warning('audit write failed: %s', exc)


def _facility_repr(row):
    return f'{row.student} - {row.facility}'


class FacilityViewSet(viewsets.ModelViewSet):
    """The configurable facility master.

    Deliberately open: this is the one place a school is expected to add rows
    without a developer. Transport, hostel and library are NOT listed here -
    they have modules that own their records - so a row added for one of those
    categories is for the extras (a bus pass, a spare blanket) rather than for
    the service itself.
    """

    queryset = Facility.objects.select_related('fee_head').prefetch_related(
        'enrollments', 'enrollments__student').all()
    serializer_class = FacilitySerializer
    filterset_fields = ['category', 'is_active', 'is_fee_applicable']
    search_fields = ['name', 'code']
    ordering_fields = ['sort_order', 'name', 'category']

    def perform_create(self, serializer):
        obj = serializer.save()
        _audit_best_effort(user=self.request.user, action='CREATE', module='FINANCE',
                           model_name='Facility', object_id=obj.id,
                           object_repr=str(obj),
                           after_data={'name': obj.name, 'code': obj.code,
                                       'category': obj.category,
                                       'fee_head': obj.fee_head_id},
                           description=f'Facility type "{obj.name}" added',
                           request=self.request)
        return None

    def perform_update(self, serializer):
        before = {k: getattr(serializer.instance, k, None) for k in
                  ('name', 'code', 'category', 'fee_head_id', 'is_fee_applicable',
                   'requires_approval', 'is_active')}
        obj = serializer.save()
        after = {k: getattr(obj, k, None) for k in before}
        _audit_best_effort(user=self.request.user, action='UPDATE', module='FINANCE',
                          model_name='Facility', object_id=obj.id,
                          object_repr=str(obj),
                          before_data={k: str(v) for k, v in before.items()},
                          after_data={k: str(v) for k, v in after.items()},
                          description=f'Facility type "{obj.name}" updated',
                          request=self.request)

    def perform_destroy(self, instance):
        """Deactivate rather than delete: enrolments are a student's history."""
        instance.is_active = False
        instance.save(update_fields=['is_active'])
        _audit_best_effort(user=self.request.user, action='DELETE', module='FINANCE',
                           model_name='Facility', object_id=instance.id,
                           object_repr=str(instance),
                           before_data={'is_active': 'True'},
                           after_data={'is_active': 'False'},
                           description=f'Facility "{instance.name}" deactivated '
                                       f'(not deleted - enrolments kept)',
                           request=self.request)


class StudentFacilityViewSet(viewsets.ModelViewSet):
    """Who is enrolled in what, per session, with the history kept intact.

    Ending an assignment sets its end date and status rather than deleting it, so
    "Bus-01 from Baisakh to Ashadh, Bus-03 from Shrawan" stays answerable.
    """

    queryset = StudentFacility.objects.select_related(
        'student', 'student__current_class', 'facility', 'facility__fee_head',
        'academic_year', 'created_by', 'approved_by').all()
    serializer_class = StudentFacilitySerializer
    filterset_fields = ['student', 'facility', 'academic_year', 'status']
    search_fields = ['student__first_name', 'student__last_name',
                     'student__admission_no', 'facility__name', 'detail']
    ordering_fields = ['academic_year', 'start_date', 'created_at']

    def get_queryset(self):
        qs = super().get_queryset()
        academic_year = self.request.query_params.get('academic_year')
        all_sessions = self.request.query_params.get('all_sessions') in ('1', 'true', 'True')
        if academic_year:
            qs = qs.filter(academic_year_id=academic_year)
        elif all_sessions:
            # The UI offers an explicit "All Sessions" option. Without this flag
            # the academic-year middleware silently narrowed it to the current
            # session, so assignments from older sessions were invisible.
            pass
        elif self.request.academic_year:
            qs = qs.filter(academic_year=self.request.academic_year)
        else:
            qs = qs.none()

        status = self.request.query_params.get('status')
        if status:
            qs = qs.filter(status=status)
        elif self.request.query_params.get('active_only') == 'true':
            # "Active" means in force today, not merely status='active' - an
            # enrolment whose end date has passed is history and must not be
            # counted as a current one.
            today = timezone.localdate()
            qs = qs.filter(status='active').filter(
                Q(start_date__isnull=True) | Q(start_date__lte=today)).filter(
                Q(end_date__isnull=True) | Q(end_date__gte=today))
        return qs

    def perform_create(self, serializer):
        facility = serializer.validated_data.get('facility')
        # A facility that needs sign-off starts pending, not active. Letting it
        # arrive active would let an enrolment become financial fact without
        # anyone ever seeing it.
        status = serializer.validated_data.get('status')
        if facility and facility.requires_approval and status == 'active':
            row = serializer.save(status='pending', created_by=self.request.user,
                                  updated_by=self.request.user)
        else:
            row = serializer.save(created_by=self.request.user,
                                  updated_by=self.request.user)
        _audit_best_effort(user=self.request.user, action='CREATE', module='FINANCE',
                           model_name='StudentFacility', object_id=row.id,
                           object_repr=_facility_repr(row),
                           after_data={'facility': row.facility.name,
                                       'session': row.academic_year.name,
                                       'status': row.status,
                                       'detail': row.detail},
                           description=f'{row.student} enrolled in '
                                       f'"{row.facility.name}"',
                           request=self.request)

    @action(detail=False, methods=['post'], url_path='assign-class')
    def assign_class(self, request):
        """Give one facility to every student in a class, for one session.

        A class-wide meal plan or sports team is one decision, not forty trips to
        the single-student form. Every row still goes through StudentFacilitySerializer
        - so approval, date and duplicate rules cannot be bypassed - and a student
        who already has an open assignment is reported as skipped instead of
        blocking the rest of the class. Rows are written in one transaction: a
        server error leaves no half-assigned class behind.
        """
        from apps.students.models import AcademicYear, ClassRoom, Student

        class_room_id = request.data.get('class_room')
        facility_id = request.data.get('facility')
        year_id = request.data.get('academic_year') or getattr(request, 'academic_year', None)
        if not class_room_id or not facility_id or not year_id:
            return Response(
                {'detail': 'class_room, facility and academic_year are required.'},
                status=status.HTTP_400_BAD_REQUEST)

        class_room = ClassRoom.objects.filter(id=class_room_id).first()
        facility = Facility.objects.filter(id=facility_id).first()
        year = AcademicYear.objects.filter(id=year_id).first()
        if class_room is None or facility is None or year is None:
            return Response({'detail': 'Unknown class, facility or session.'},
                            status=status.HTTP_400_BAD_REQUEST)
        if not facility.is_active:
            return Response(
                {'detail': f'{facility.name} is inactive and cannot be assigned.'},
                status=status.HTTP_400_BAD_REQUEST)

        students = list(Student.objects.filter(
            academic_year=year, current_class=class_room
        ).order_by('roll_no', 'first_name', 'last_name'))
        if not students:
            return Response({
                'detail': f'No students in {class_room.name} for {year.name}.',
                'class_room': class_room.name, 'facility': facility.name,
                'session': year.name, 'total': 0, 'count': 0,
                'created': [], 'skipped': [],
            }, status=status.HTTP_400_BAD_REQUEST)

        common = {
            'facility': facility.pk,
            'academic_year': year.pk,
            'start_date': request.data.get('start_date') or None,
            'end_date': request.data.get('end_date') or None,
            'detail': (request.data.get('detail') or '')[:120],
        }
        new_status = 'pending' if facility.requires_approval else 'active'
        created, skipped = [], []

        with transaction.atomic():
            for student in students:
                serializer = StudentFacilitySerializer(
                    data=dict(common, student=student.pk))
                try:
                    serializer.is_valid(raise_exception=True)
                except ValidationError as exc:
                    skipped.append({'student_id': student.pk,
                                    'student': str(student),
                                    'reason': str(exc.detail)})
                    continue
                row = serializer.save(status=new_status,
                                      created_by=request.user,
                                      updated_by=request.user)
                created.append(StudentFacilitySerializer(row).data)
                _audit_best_effort(
                    user=request.user, action='CREATE', module='FINANCE',
                    model_name='StudentFacility', object_id=row.id,
                    object_repr=_facility_repr(row),
                    after_data={'facility': facility.name, 'session': year.name,
                                'status': row.status, 'detail': row.detail,
                                'source': f'class {class_room.name}'},
                    description=f'{student} enrolled in "{facility.name}" '
                                f'by class {class_room.name}',
                    request=request)

        return Response({
            'class_room': class_room.name,
            'facility': facility.name,
            'session': year.name,
            'total': len(students),
            'count': len(created),
            'created': created,
            'skipped': skipped,
        }, status=status.HTTP_201_CREATED)

    def perform_update(self, serializer):
        before = {k: getattr(serializer.instance, k, None) for k in
                  ('status', 'detail', 'start_date', 'end_date')}
        row = serializer.save(updated_by=self.request.user)
        after = {k: getattr(row, k, None) for k in before}
        if {k: str(v) for k, v in before.items()} != {k: str(v) for k, v in after.items()}:
            _audit_best_effort(user=self.request.user, action='UPDATE',
                               module='FINANCE', model_name='StudentFacility',
                               object_id=row.id, object_repr=_facility_repr(row),
                               before_data={k: str(v) for k, v in before.items()},
                               after_data={k: str(v) for k, v in after.items()},
                               description=f'"{row.facility.name}" assignment changed',
                               request=self.request)

    def perform_destroy(self, instance):
        """End, never delete. The row is how a past term stays readable."""
        ended_on = instance.end_date or timezone.localdate()
        instance.status = 'ended'
        instance.end_date = ended_on
        instance.updated_by = self.request.user
        instance.save(update_fields=['status', 'end_date', 'updated_by', 'updated_at'])
        _audit_best_effort(user=self.request.user, action='DELETE', module='FINANCE',
                           model_name='StudentFacility', object_id=instance.id,
                           object_repr=_facility_repr(instance),
                           before_data={'status': 'active'},
                           after_data={'status': 'ended', 'end_date': str(ended_on)},
                           description=f'"{instance.facility.name}" ended '
                                       f'(kept for history, not deleted)',
                           request=self.request)

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        row = self.get_object()
        if row.status == 'active':
            return Response({'detail': 'Already active.'},
                            status=status.HTTP_400_BAD_REQUEST)

        # Approving must not create a second live row. Rows could reach the
        # queue before the duplicate check existed, so confirm at approval time
        # rather than trusting whatever state the list was in.
        live_clash = StudentFacility.objects.filter(
            student=row.student, facility=row.facility,
            academic_year=row.academic_year, status='active',
        ).exclude(pk=row.pk)
        if live_clash.exists():
            return Response(
                {'detail': 'This student already has an active assignment for '
                           'this facility. End that one first.'},
                status=status.HTTP_400_BAD_REQUEST)

        row.status = 'active'
        row.approved_by = request.user
        row.approved_at = timezone.now()
        row.rejection_reason = ''
        row.updated_by = request.user
        row.save(update_fields=['status', 'approved_by', 'approved_at',
                                'rejection_reason', 'updated_by', 'updated_at'])
        _audit_best_effort(user=request.user, action='APPROVE', module='FINANCE',
                           model_name='StudentFacility', object_id=row.id,
                           object_repr=_facility_repr(row),
                           before_data={'status': 'pending'},
                           after_data={'status': 'active'},
                           description=f'"{row.facility.name}" approved for {row.student}',
                           request=request)
        return Response(StudentFacilitySerializer(row).data)

    @action(detail=True, methods=['post'])
    def reject(self, request, pk=None):
        row = self.get_object()
        reason = (request.data.get('reason') or '').strip()
        if not reason:
            return Response({'detail': 'A reason is required so the student can be told.'},
                            status=status.HTTP_400_BAD_REQUEST)
        row.status = 'rejected'
        row.rejection_reason = reason
        row.approved_by = request.user
        row.approved_at = timezone.now()
        row.updated_by = request.user
        row.save(update_fields=['status', 'rejection_reason', 'approved_by',
                                'approved_at', 'updated_by', 'updated_at'])
        _audit_best_effort(user=request.user, action='REJECT', module='FINANCE',
                           model_name='StudentFacility', object_id=row.id,
                           object_repr=_facility_repr(row),
                           before_data={'status': 'pending'},
                           after_data={'status': 'rejected', 'reason': reason},
                           description=f'"{row.facility.name}" rejected for {row.student}',
                           remarks=reason, request=request)
        return Response(StudentFacilitySerializer(row).data)

    @action(detail=False, methods=['get'])
    def history(self, request):
        """Every assignment for one student, newest session first.

        Separate from the list endpoint because history must never be narrowed
        to the current session by a default filter - that default is what makes
        "what bus was he on in Ashadh?" unanswerable.
        """
        student_id = request.query_params.get('student')
        if not student_id:
            return Response({'detail': 'student is required.'},
                            status=status.HTTP_400_BAD_REQUEST)
        rows = StudentFacility.objects.filter(
            student_id=student_id).select_related(
            'facility', 'academic_year').order_by('-academic_year__start_date', '-id')
        return Response(StudentFacilitySerializer(rows, many=True).data)

    @action(detail=False, methods=['get'])
    def summary(self, request):
        """Counts for the dashboard: per facility, per category."""
        qs = self.get_queryset()
        per_facility = (
            qs.values('facility_id', 'facility__name', 'facility__category')
            .annotate(count=models.Count('id')).order_by('-count')
        )
        per_category = (
            qs.values('facility__category')
            .annotate(count=models.Count('id')).order_by('-count')
        )
        return Response({
            'total': qs.count(),
            'pending': qs.filter(status='pending').count(),
            'by_facility': [
                {'facility_id': r['facility_id'], 'name': r['facility__name'],
                 'category': r['facility__category'], 'count': r['count']}
                for r in per_facility
            ],
            'by_category': [
                {'category': r['facility__category'], 'count': r['count']}
                for r in per_category
            ],
        })

    @action(detail=False, methods=['get'])
    def report(self, request):
        """Facility-wise report: one row per student per facility, filterable.

        Built for the school office's question "who is on the football team and
        who still owes a club fee?", so the class and session filters are the
        ones an office actually uses.
        """
        qs = self.get_queryset()
        class_room = request.query_params.get('class_room')
        if class_room:
            qs = qs.filter(student__current_class_id=class_room)
        search = (request.query_params.get('search') or '').strip()
        if search:
            qs = qs.filter(
                Q(student__first_name__icontains=search)
                | Q(student__last_name__icontains=search)
                | Q(student__admission_no__icontains=search)
                | Q(facility__name__icontains=search))

        rows = [{
            'student_id': e.student_id,
            'admission_no': e.student.admission_no,
            'student_name': e.student.full_name,
            'class_name': e.student.current_class.name if e.student.current_class_id else '',
            'section_name': e.student.section.name if e.student.section_id else '',
            'facility': e.facility.name,
            'facility_code': e.facility.code,
            'category': e.facility.category,
            'detail': e.detail,
            'status': e.status,
            'start_date': e.start_date,
            'end_date': e.end_date,
            'is_live': e.is_live,
            'fee_head': e.facility.fee_head.name if e.facility.fee_head_id else '',
            'is_fee_applicable': e.facility.is_fee_applicable,
        } for e in qs.select_related('student', 'student__current_class',
                                     'student__section', 'facility')[:2000]]

        return Response({
            'count': len(rows),
            'results': rows,
            'summary': {
                'live': sum(1 for r in rows if r['is_live']),
                'pending': sum(1 for r in rows if r['status'] == 'pending'),
                'fee_applicable': sum(1 for r in rows if r['is_fee_applicable']),
            },
        })

    @action(detail=False, methods=['get'], url_path='benefit-report')
    def benefit_report(self, request):
        """Benefit-wise report: how much each kind of concession was given.

        Answers the question a single undifferentiated Discount total cannot:
        how much did we give away as scholarships versus sibling discounts this
        session. Grouped from the charge lines themselves, so it reflects what was
        actually billed rather than what is configured.
        """
        academic_year = request.query_params.get('academic_year')
        all_sessions = request.query_params.get('all_sessions') in ('1', 'true', 'True')
        if academic_year:
            base = InvoiceItem.objects.filter(invoice__academic_year_id=academic_year)
        elif all_sessions:
            base = InvoiceItem.objects.all()
        else:
            year_id = getattr(request, 'academic_year', None)
            base = (InvoiceItem.objects.filter(invoice__academic_year_id=year_id)
                    if year_id else InvoiceItem.objects.none())
        qs = base.exclude(discount=0)
        class_room = request.query_params.get('class_room')
        if class_room:
            qs = qs.filter(invoice__student__current_class_id=class_room)

        agg = qs.values('benefit_type').annotate(
            total=models.Sum('discount'),
            lines=models.Count('id'),
            students=models.Count('invoice__student_id', distinct=True),
        ).order_by('-total')

        by_head = qs.values('fee_head__name').annotate(
            total=models.Sum('discount'),
            lines=models.Count('id'),
        ).order_by('-total')[:50]

        waived_fine = base.exclude(fine_waived=0).aggregate(
            total=models.Sum('fine_waived'), count=models.Count('id'))

        return Response({
            'by_benefit': [{'benefit_type': r['benefit_type'],
                             'total': r['total'], 'lines': r['lines'],
                             'students': r['students']} for r in agg],
            'by_fee_head': [{'fee_head_name': r['fee_head__name'],
                             'total': r['total'], 'lines': r['lines']}
                            for r in by_head],
            'fine_waived': {'total': waived_fine['total'] or 0,
                            'count': waived_fine['count']},
            'grand_total': sum((r['total'] for r in agg), Decimal('0.00')),
        })


class ReceiptSettingView(viewsets.ViewSet):
    """One receipt settings row, read and written at the same URL."""
    from .models import ReceiptSetting as _Model
    from .serializers import ReceiptSettingSerializer as _Serializer

    def list(self, request):
        return Response(self._Serializer(self._Model.load()).data)

    def _save(self, request):
        ser = self._Serializer(self._Model.load(), data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ser.data)

    update = _save
    partial_update = _save
