import logging

logger = logging.getLogger(__name__)

from datetime import date, timedelta
from decimal import Decimal

from django.db import transaction
from django.db.models import Sum, Count, Q
from django.db.models.functions import TruncDate, TruncMonth
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import BasePermission, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.school.models import FiscalYear, SchoolProfile
from apps.students.models import AcademicYear

from .models import IncomeCategory, IncomeTransaction
from .serializers import (
    IncomeCategorySerializer,
    IncomeTransactionSerializer,
    IncomeTransactionWriteSerializer,
)
from .services import (
    IncomeError,
    approve_income,
    cancel_income,
    post_income,
    reverse_income,
)

POSTED_STATUSES = ['Posted']


class IncomePermission(BasePermission):
    """RBAC for income actions.

    ADMIN has full access. Other roles are granted access based on the
    centrally seeded permissions (e.g. income.view, income.approve). Users
    without explicit role rows fall back to the legacy role-based behaviour.
    """

    ACTION_PERMISSIONS = {
        'list': 'income.view',
        'retrieve': 'income.view',
        'create': 'income.create',
        'update': 'income.edit',
        'partial_update': 'income.edit',
        'destroy': 'income.delete',
        'approve': 'income.approve',
        'post': 'income.post',
        'cancel': 'income.cancel',
        'reverse': 'income.reverse',
        'receipt': 'income.print',
        'journal': 'income.viewLedger',
        'export': 'income.export',
        'update_cheque_status': 'income.edit',
    }

    def has_permission(self, request, view):
        user = request.user
        if not user or not user.is_authenticated:
            return False
        if user.role == 'ADMIN':
            return True
        codename = self.ACTION_PERMISSIONS.get(
            getattr(view, 'action', None) or '', 'income.view'
        )
        if user.has_permission(codename):
            return True
        if not user.user_roles.exists() and user.role == 'ACCOUNTANT':
            return True
        return False


def _audit_action(request, action, tx, description=''):
    try:
        from apps.audit_log.services import record_audit
        record_audit(
            user=request.user, action=action, module='FINANCE',
            model_name='IncomeTransaction', object_id=tx.id,
            object_repr=tx.income_no, description=description, request=request,
        )
    except Exception:
        logger.exception("Audit record write failed")


class IncomeCategoryViewSet(viewsets.ModelViewSet):
    queryset = IncomeCategory.objects.select_related('parent', 'income_account').all()
    serializer_class = IncomeCategorySerializer
    permission_classes = [IsAuthenticated, IncomePermission]
    filterset_fields = ['is_active', 'parent', 'income_account', 'code']
    search_fields = ['name', 'code']
    ordering_fields = ['sort_order', 'name']

    def perform_destroy(self, instance):
        if instance.transactions.exists():
            raise ValidationError(
                f'Category "{instance.name}" is used by income transactions '
                'and cannot be deleted. Deactivate it instead.'
            )
        if instance.children.exists():
            raise ValidationError(
                f'Category "{instance.name}" has subcategories. Remove them first.'
            )
        instance.delete()


class IncomeTransactionViewSet(viewsets.ModelViewSet):
    queryset = IncomeTransaction.objects.select_related(
        'category', 'subcategory', 'student', 'fiscal_year', 'academic_year',
        'bank_account', 'cash_account', 'deposit_account', 'income_account',
        'voucher', 'reversal_voucher', 'payment',
        'created_by', 'updated_by', 'approved_by', 'cancelled_by', 'reversed_by',
    ).prefetch_related('attachments')
    permission_classes = [IsAuthenticated, IncomePermission]
    filterset_fields = [
        'category', 'category__code', 'subcategory', 'status', 'payment_method', 'fiscal_year',
        'academic_year', 'source', 'source_type', 'student', 'bank_account',
        'is_system_generated', 'cheque_status',
    ]
    search_fields = [
        'income_no', 'receipt_no', 'title', 'source_name', 'payer_name',
        'reference_number', 'transaction_reference', 'description',
    ]
    ordering_fields = ['date', 'amount', 'created_at', 'income_no']

    def get_serializer_class(self):
        if self.action in ('create', 'update', 'partial_update'):
            return IncomeTransactionWriteSerializer
        return IncomeTransactionSerializer

    def get_queryset(self):
        qs = super().get_queryset()
        academic_year = self.request.query_params.get('academic_year')
        if not academic_year and getattr(self.request, 'academic_year', None):
            qs = qs.filter(academic_year=self.request.academic_year)
        from_date = self.request.query_params.get('from_date') or self.request.query_params.get('date_from')
        to_date = self.request.query_params.get('to_date') or self.request.query_params.get('date_to')
        if from_date:
            qs = qs.filter(date__gte=from_date)
        if to_date:
            qs = qs.filter(date__lte=to_date)
        bs_from = self.request.query_params.get('date_bs_from')
        bs_to = self.request.query_params.get('date_bs_to')
        if bs_from:
            qs = qs.filter(date_bs__gte=bs_from)
        if bs_to:
            qs = qs.filter(date_bs__lte=bs_to)
        category_codes = self.request.query_params.getlist('category_code') or self.request.query_params.getlist('category_code[]')
        if category_codes:
            if len(category_codes) > 1:
                qs = qs.filter(category__code__in=category_codes)
            else:
                qs = qs.filter(category__code=category_codes[0])
        return qs

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            instance = serializer.save()
        except IncomeError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        _audit_action(request, 'CREATE', instance,
                      description=f'Income {instance.income_no} created via API.')
        out = IncomeTransactionSerializer(instance, context=self.get_serializer_context()).data
        return Response(out, status=status.HTTP_201_CREATED)

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop('partial', False)
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        try:
            instance = serializer.save()
        except IncomeError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        _audit_action(request, 'UPDATE', instance,
                      description=f'Income {instance.income_no} updated via API.')
        out = IncomeTransactionSerializer(instance, context=self.get_serializer_context()).data
        return Response(out)

    def perform_destroy(self, instance):
        if instance.status != 'Draft':
            raise ValidationError(
                f'Only draft income can be deleted. '
                f'Current status: {instance.status}. Use cancel/reverse instead.'
            )
        if instance.voucher_id and instance.voucher.status != 'Draft':
            raise ValidationError('Voucher is posted. Cannot delete income.')
        if instance.voucher_id:
            instance.voucher.delete()
        instance.delete()

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        tx = self.get_object()
        try:
            approve_income(tx, user=request.user)
        except IncomeError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        _audit_action(request, 'APPROVE', tx, description=f'Income {tx.income_no} approved.')
        return Response(IncomeTransactionSerializer(tx, context=self.get_serializer_context()).data)

    @action(detail=True, methods=['post'])
    def post(self, request, pk=None):
        tx = self.get_object()
        try:
            post_income(tx, user=request.user)
        except IncomeError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        _audit_action(request, 'POST', tx,
                      description=f'Income {tx.income_no} posted (voucher {tx.voucher.voucher_no}).')
        return Response(IncomeTransactionSerializer(tx, context=self.get_serializer_context()).data)

    @action(detail=True, methods=['post'])
    def cancel(self, request, pk=None):
        tx = self.get_object()
        reason = request.data.get('reason', '')
        try:
            cancel_income(tx, user=request.user, reason=reason)
        except IncomeError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        _audit_action(request, 'CANCEL', tx, description=f'Income {tx.income_no} cancelled.')
        return Response(IncomeTransactionSerializer(tx, context=self.get_serializer_context()).data)

    @action(detail=True, methods=['post'])
    def reverse(self, request, pk=None):
        tx = self.get_object()
        reason = request.data.get('reason', '')
        try:
            reverse_income(tx, user=request.user, reason=reason)
        except IncomeError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        _audit_action(request, 'REVERSE', tx, description=f'Income {tx.income_no} reversed.')
        return Response(IncomeTransactionSerializer(tx, context=self.get_serializer_context()).data)

    @action(detail=True, methods=['post'])
    def update_cheque_status(self, request, pk=None):
        tx = self.get_object()
        new_status = request.data.get('cheque_status', '')
        allowed = ['Received', 'Deposited', 'Cleared', 'Bounced', 'Cancelled']
        if new_status not in allowed:
            return Response({'detail': 'Invalid cheque status.'},
                            status=status.HTTP_400_BAD_REQUEST)
        if tx.payment_method != 'Cheque':
            return Response({'detail': 'This income is not a cheque payment.'},
                            status=status.HTTP_400_BAD_REQUEST)
        old = tx.cheque_status
        tx.cheque_status = new_status
        tx.updated_by = request.user
        tx.save(update_fields=['cheque_status', 'updated_by', 'updated_at'])
        _audit_action(request, 'UPDATE', tx,
                      description=f'Cheque status changed {old} -> {new_status} ({tx.income_no}).')
        return Response(IncomeTransactionSerializer(tx, context=self.get_serializer_context()).data)

    @action(detail=True, methods=['get'])
    def receipt(self, request, pk=None):
        """Data needed to render/print the income receipt."""
        tx = self.get_object()
        school = SchoolProfile.objects.first()
        from apps.school.serializers import SchoolProfileSerializer
        return Response({
            'income': IncomeTransactionSerializer(tx, context=self.get_serializer_context()).data,
            'school': SchoolProfileSerializer(school, context={'request': request}).data if school else None,
        })

    @action(detail=True, methods=['get'])
    def journal(self, request, pk=None):
        """Voucher + line items for this income (accounting trail)."""
        tx = self.get_object()
        voucher = tx.voucher
        if not voucher:
            return Response({'detail': 'No voucher for this income.'},
                            status=status.HTTP_404_NOT_FOUND)
        from apps.accounting.models import ChartOfAccount
        items = []
        for item in voucher.items.select_related('account', 'student').all():
            items.append({
                'id': item.id,
                'account': item.account_id,
                'account_code': item.account.code if item.account else '',
                'account_name': item.account.name if item.account else '',
                'account_type': item.account.account_type if item.account else '',
                'debit': str(item.debit),
                'credit': str(item.credit),
                'narration': item.narration,
                'student': item.student_id,
                'student_name': str(item.student) if item.student else '',
            })
        return Response({
            'income_no': tx.income_no,
            'voucher': {
                'id': voucher.id,
                'voucher_no': voucher.voucher_no,
                'voucher_type': voucher.voucher_type,
                'date': voucher.date.isoformat() if voucher.date else None,
                'date_bs': voucher.date_bs,
                'status': voucher.status,
                'total_amount': str(voucher.total_amount),
                'fiscal_year': voucher.fiscal_year.name if voucher.fiscal_year else '',
                'description': voucher.description,
                'items': items,
            },
        })


class IncomeDashboardView(APIView):
    permission_classes = [IsAuthenticated, IncomePermission]

    def get(self, request):
        qs = _filtered_income_qs(request)
        now = timezone.now().date()

        def total(q):
            return q.exclude(status__in=['Cancelled', 'Reversed']).aggregate(
                s=Sum('total_amount'))['s'] or Decimal('0.00')

        today_total = total(qs.filter(date=now))
        week_start = now - timedelta(days=now.weekday())
        week_total = total(qs.filter(date__gte=week_start))
        month_total = total(qs.filter(date__year=now.year, date__month=now.month))

        fiscal_year_id = request.query_params.get('fiscal_year')
        fiscal_qs = qs
        if fiscal_year_id:
            fiscal_qs = qs.filter(fiscal_year_id=fiscal_year_id)
        else:
            fy = FiscalYear.objects.filter(is_current=True).first()
            if fy:
                fiscal_qs = qs.filter(fiscal_year=fy)
        fiscal_year_total = total(fiscal_qs)
        current_fy = (FiscalYear.objects.filter(is_current=True).first()
                      or FiscalYear.objects.first())

        session_id = request.query_params.get('academic_year')
        session_qs = qs
        if session_id:
            session_qs = qs.filter(academic_year_id=session_id)
        else:
            ay = AcademicYear.objects.filter(is_current=True).first()
            if ay:
                session_qs = qs.filter(academic_year=ay)
        session_total = total(session_qs)
        current_session = (AcademicYear.objects.filter(is_current=True).first()
                           or AcademicYear.objects.first())

        effective = qs.exclude(status__in=['Cancelled', 'Reversed'])
        cash_total = total(effective.filter(payment_method='Cash'))
        bank_total = total(effective.filter(
            payment_method__in=['Bank', 'Cheque', 'Online Transfer', 'Mobile Banking',
                                'QR', 'Card', 'eSewa', 'Khalti', 'IME Pay']
        ))
        other_total = total(effective.filter(
            payment_method__in=['Other']
        ))

        by_method = list(effective.values('payment_method').annotate(
            total=Sum('total_amount'), count=Count('id')).order_by('-total'))
        by_category = list(effective.values(
            'category__name', 'category__code').annotate(
            total=Sum('total_amount'), count=Count('id')).order_by('-total'))
        by_source = list(effective.values('source_type').annotate(
            total=Sum('total_amount'), count=Count('id')).order_by('-total'))

        return Response({
            'today_total': str(today_total),
            'week_total': str(week_total),
            'month_total': str(month_total),
            'fiscal_year_total': str(fiscal_year_total),
            'session_total': str(session_total),
            'cash_total': str(cash_total),
            'bank_total': str(bank_total),
            'other_total': str(other_total),
            'transaction_count': effective.count(),
            'pending_count': qs.filter(status='Pending').count(),
            'approved_count': qs.filter(status='Approved').count(),
            'posted_count': qs.filter(status='Posted').count(),
            'draft_count': qs.filter(status='Draft').count(),
            'cancelled_count': qs.filter(status='Cancelled').count(),
            'reversed_count': qs.filter(status='Reversed').count(),
            'by_payment_method': by_method,
            'by_category': by_category,
            'by_source': by_source,
            'current_fiscal_year': {
                'id': current_fy.id if current_fy else None,
                'name': current_fy.name if current_fy else '',
            } if current_fy else None,
            'current_academic_year': {
                'id': current_session.id if current_session else None,
                'name': current_session.name if current_session else '',
            } if current_session else None,
        })


def _filtered_income_qs(request):
    qs = IncomeTransaction.objects.all()
    params = request.query_params

    fy = params.get('fiscal_year')
    if fy:
        qs = qs.filter(fiscal_year_id=fy)
    ay = params.get('academic_year')
    if ay:
        qs = qs.filter(academic_year_id=ay)
    from_date = params.get('from_date') or params.get('date_from')
    to_date = params.get('to_date') or params.get('date_to')
    if from_date:
        qs = qs.filter(date__gte=from_date)
    if to_date:
        qs = qs.filter(date__lte=to_date)
    if params.get('date_bs_from'):
        qs = qs.filter(date_bs__gte=params['date_bs_from'])
    if params.get('date_bs_to'):
        qs = qs.filter(date_bs__lte=params['date_bs_to'])
    if params.get('category'):
        qs = qs.filter(category_id=params['category'])
    if params.get('subcategory'):
        qs = qs.filter(subcategory_id=params['subcategory'])
    if params.get('payment_method'):
        qs = qs.filter(payment_method=params['payment_method'])
    if params.get('status'):
        qs = qs.filter(status=params['status'])
    if params.get('account'):
        qs = qs.filter(Q(deposit_account_id=params['account']) | Q(income_account_id=params['account']))
    if params.get('user') or params.get('received_by'):
        qs = qs.filter(created_by_id=params.get('user') or params.get('received_by'))
    if params.get('source'):
        qs = qs.filter(source=params['source'])
    if params.get('source_type'):
        qs = qs.filter(source_type=params['source_type'])
    if params.get('student'):
        qs = qs.filter(student_id=params['student'])
    return qs


class IncomeReportView(APIView):
    permission_classes = [IsAuthenticated, IncomePermission]

    def get(self, request):
        group_by = request.query_params.get('group_by', 'date')
        fmt = request.query_params.get('export', 'json')
        qs = _filtered_income_qs(request)
        effective = qs.exclude(status__in=['Cancelled', 'Reversed'])

        title = 'Income Report'
        rows = []
        if group_by == 'daily':
            title = 'Daily Income Report'
            rows = list(effective.annotate(day=TruncDate('date')).values('day').annotate(
                total=Sum('total_amount'), count=Count('id')).order_by('day'))
        elif group_by == 'monthly':
            title = 'Monthly Income Report'
            rows = list(effective.annotate(month=TruncMonth('date')).values('month').annotate(
                total=Sum('total_amount'), count=Count('id')).order_by('month'))
        elif group_by == 'category':
            title = 'Category-wise Income'
            rows = list(effective.values('category__name', 'category__code').annotate(
                total=Sum('total_amount'), count=Count('id')).order_by('-total'))
        elif group_by == 'account':
            title = 'Account-wise Income'
            rows = list(effective.values('income_account__name', 'income_account__code').annotate(
                total=Sum('total_amount'), count=Count('id')).order_by('-total'))
        elif group_by == 'payment_method':
            title = 'Payment Method-wise Income'
            rows = list(effective.values('payment_method').annotate(
                total=Sum('total_amount'), count=Count('id')).order_by('-total'))
        elif group_by == 'source':
            title = 'Income by Source'
            rows = list(effective.values('source_type', 'source_name').annotate(
                total=Sum('total_amount'), count=Count('id')).order_by('-total'))
        elif group_by == 'session':
            title = 'Academic Session-wise Income'
            rows = list(effective.values('academic_year__name').annotate(
                total=Sum('total_amount'), count=Count('id')).order_by('academic_year__name'))
        elif group_by == 'fiscal_year':
            title = 'Fiscal Year-wise Income'
            rows = list(effective.values('fiscal_year__name').annotate(
                total=Sum('total_amount'), count=Count('id')).order_by('fiscal_year__name'))
        elif group_by == 'student':
            title = 'Student Income Report'
            rows = list(effective.values('student_id', 'student__admission_no', 'student__full_name').annotate(
                total=Sum('total_amount'), count=Count('id')).order_by('-total'))
        else:
            title = 'Income Report'
            detail = list(effective.order_by('-date', '-created_at'))
            rows = [{
                'income_no': t.income_no,
                'receipt_no': t.receipt_no,
                'date': t.date.isoformat(),
                'date_bs': t.date_bs,
                'category': t.category.name if t.category else '',
                'source': t.source_name,
                'payer': t.payer_name,
                'payment_method': t.payment_method,
                'amount': str(t.total_amount),
                'status': t.status,
            } for t in detail]

        grand_total = effective.aggregate(
            s=Sum('total_amount'), c=Count('id'))
        payload = {
            'title': title,
            'group_by': group_by,
            'rows': rows,
            'grand_total': str(grand_total['s'] or Decimal('0.00')),
            'count': grand_total['c'] or 0,
        }

        if fmt == 'json':
            return Response(payload)

        from .reports import export_income_report
        file_response = export_income_report(payload, fmt)
        _audit_export(request, f'Income report ({group_by}) exported as {fmt.upper()}.')
        return file_response

    def post(self, request):
        return self.get(request)


def _audit_export(request, description):
    try:
        from apps.audit_log.services import record_audit
        record_audit(
            user=request.user, action='EXPORT', module='FINANCE',
            model_name='IncomeReport', description=description, request=request,
        )
    except Exception:
        logger.exception("Audit record write failed")