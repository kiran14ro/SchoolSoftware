from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from django.db.models import Sum, Q, F, DecimalField, Count, Max, Value
from django.db.models.functions import Coalesce, Concat, Substr
from django.db.models import Subquery, OuterRef
from datetime import datetime
from decimal import Decimal
from django.utils import timezone

from apps.fees.models import Invoice, FeeHead, Expense, Refund, NEPAL_MONTHS, InvoiceItem, CarryForwardDue
from apps.students.models import Student, ClassRoom
from apps.payments.models import Payment
from apps.attendance.models import Attendance
from apps.accounts.models import User
from apps.hr.models import Employee, Payslip, SalaryStructure
from apps.accounting.models import ChartOfAccount, BankAccount
from apps.utils.date_utils import ad_to_bs


CLASS_SORT_ORDER = ['PG','Nursery','LKG','UKG','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten']


def _int_param(request, key):
    """Return an ID query param as int, or 400 instead of a raw ValueError 500."""
    raw = request.query_params.get(key)
    if raw is None or raw == '':
        return None
    try:
        return int(raw)
    except (TypeError, ValueError):
        raise ValidationError({key: 'Must be a numeric ID.'})


def _session_rows(qs, year, date_field='date'):
    """Scope money rows (payments, expenses) to one academic session.

    Filtering these on the `academic_year` FK reports a silent zero: payments
    are booked against the session that raised the invoice, so a fee collected
    this session for last session's invoice lands on the old year, and
    expenses are routinely saved with `academic_year` NULL at all.  Neither FK
    answers "when did the cash actually move", which is what a dashboard's
    income and expense tiles mean - the session's date window does.
    """
    if year is None:
        return qs
    return qs.filter(**{
        f'{date_field}__gte': year.start_date,
        f'{date_field}__lte': year.end_date,
    })


def _bs_month(ad_date, bs_date):
    """The Bikram Sambat month (1..12) a row belongs to, or None.

    `date_bs` is what every screen displays, so it wins here; the Gregorian
    date is only converted when a row predates the column being filled in.
    """
    text = (bs_date or '').strip()
    month = 0
    if len(text) >= 7 and text[4] == '-':
        try:
            month = int(text[5:7])
        except ValueError:
            month = 0
    if not 1 <= month <= 12:
        try:
            month = int((ad_to_bs(ad_date) or '')[5:7])
        except (TypeError, ValueError):
            return None
    return month if 1 <= month <= 12 else None


def _income_expense_data(current_year):
    """Income vs expense per Bikram Sambat month, for one academic session.

    Bucketed on the stored Bikram Sambat date, not on `date__month`.  Two
    things used to go wrong together here: NEPAL_MONTHS is a list of Django
    choices, so `'month': month_name` serialized as the array
    `['Baisakh', 'Baisakh']` and the app had no label to draw; and the buckets
    were Gregorian months wearing Nepali names, so Baisakh carried January's
    money.  The rows are scoped by the session's date window for the reason
    spelled out in `_session_rows`.
    """
    payment_map, expense_map = {}, {}
    for ad, bs, amount in _session_rows(
        Payment.objects.filter(is_reversed=False), current_year
    ).values_list('date', 'date_bs', 'amount'):
        month = _bs_month(ad, bs)
        if month:
            payment_map[month] = payment_map.get(month, Decimal('0.00')) + Decimal(amount or 0)
    for ad, bs, amount in _session_rows(
        Expense.objects.all(), current_year
    ).values_list('date', 'date_bs', 'amount'):
        month = _bs_month(ad, bs)
        if month:
            expense_map[month] = expense_map.get(month, Decimal('0.00')) + Decimal(amount or 0)
    return [{
        'month': month_choice[0],
        'income': payment_map.get(i, Decimal('0.00')),
        'expense': expense_map.get(i, Decimal('0.00')),
    } for i, month_choice in enumerate(NEPAL_MONTHS, start=1)]


class OutstandingReportView(APIView):
    def get(self, request):
        academic_year_id = _int_param(request, 'academic_year')
        class_room_id = _int_param(request, 'class_room')
        student_id = _int_param(request, 'student_id')
        section = request.query_params.get('section')
        all_sessions = request.query_params.get('all_sessions') in ('1', 'true', 'True')

        invoice_qs = Invoice.objects.select_related('student', 'student__current_class')

        if academic_year_id:
            invoice_qs = invoice_qs.filter(academic_year_id=academic_year_id)
        elif all_sessions:
            # "All Sessions" in the due-list filter must not be silently
            # narrowed to the current academic year by the middleware.
            pass
        elif request.academic_year:
            invoice_qs = invoice_qs.filter(academic_year=request.academic_year)
        else:
            invoice_qs = invoice_qs.none()
        if class_room_id:
            invoice_qs = invoice_qs.filter(student__current_class_id=class_room_id)
        if student_id:
            invoice_qs = invoice_qs.filter(student_id=student_id)

        students = Student.objects.filter(is_active=True).select_related('current_class', 'section')
        if class_room_id:
            students = students.filter(current_class_id=class_room_id)
        if student_id:
            students = students.filter(id=student_id)
        if section:
            students = students.filter(section__name__iexact=section)

        student_invoices = {}
        for inv in invoice_qs:
            sid = inv.student_id
            if sid not in student_invoices:
                student_invoices[sid] = {
                    'student': inv.student,
                    'invoices': [],
                }
            student_invoices[sid]['invoices'].append(inv)

        result = []
        for student in students:
            info = student_invoices.get(student.id)
            if not info:
                continue
            invoices = info['invoices']
            total_invoice = Decimal('0.00')
            total_paid = Decimal('0.00')
            total_discount = Decimal('0.00')
            total_fine = Decimal('0.00')
            for inv in invoices:
                inv_total = sum((Decimal(ii.amount or 0) for ii in inv.items.all()), Decimal('0.00'))
                total_invoice += inv_total
                total_paid += Decimal(inv.amount_paid or 0)
                total_discount += Decimal(inv.discount or 0)
                total_fine += Decimal(inv.fine or 0)
            outstanding = total_invoice - total_discount + total_fine - total_paid
            if outstanding <= 0:
                continue
            cls_name = student.current_class.name if student.current_class else ''
            sec_name = student.section.name if student.section else ''
            result.append({
                'student_id': student.id,
                'class_room_id': student.current_class_id,
                'admission_no': student.admission_no,
                'student_name': student.full_name,
                'class_name': cls_name,
                'section_name': sec_name,
                'class_sort': CLASS_SORT_ORDER.index(cls_name) if cls_name in CLASS_SORT_ORDER else 99,
                'total_invoice': total_invoice,
                'total_paid': total_paid,
                'discount': total_discount,
                'fine': total_fine,
                'outstanding': max(outstanding, Decimal('0.00')),
                'credit': max(-outstanding, Decimal('0.00')),
            })

        result.sort(key=lambda x: (x['class_sort'], x['section_name'], x['student_name']))

        total_outstanding = sum(r['outstanding'] for r in result)
        total_credit = sum(r['credit'] for r in result)
        sections = sorted(set(r['section_name'] for r in result if r['section_name']))

        return Response({
            'results': result,
            'summary': {
                'total_students': len(result),
                'total_outstanding': total_outstanding,
                'total_credit': total_credit,
            },
            'sections': sections,
        })

    @action(detail=False, methods=['get'])
    def student_fees_detail(self, request):
        academic_year_id = _int_param(request, 'academic_year')
        class_room_id = _int_param(request, 'class_room')

        invoices = Invoice.objects.select_related('student', 'student__current_class')

        if academic_year_id:
            invoices = invoices.filter(academic_year_id=academic_year_id)
        if class_room_id:
            invoices = invoices.filter(student__current_class_id=class_room_id)

        data = invoices.values(
            'student__id', 'student__admission_no', 'student__first_name',
            'student__last_name', 'student__current_class__name'
        ).annotate(
            total_invoice=Coalesce(Sum('items__amount'), Decimal('0'), output_field=DecimalField()),
            total_paid=Coalesce(Sum('amount_paid'), Decimal('0'), output_field=DecimalField()),
            total_discount=Coalesce(Sum('discount'), Decimal('0'), output_field=DecimalField()),
            total_fine=Coalesce(Sum('fine'), Decimal('0'), output_field=DecimalField()),
        ).order_by('student__admission_no')

        result = []
        for row in data:
            outstanding = Decimal(row['total_invoice']) - Decimal(row['total_discount']) + Decimal(row['total_fine']) - Decimal(row['total_paid'])
            result.append({
                'student_id': row['student__id'],
                'admission_no': row['student__admission_no'],
                'student_name': f"{row['student__first_name']} {row['student__last_name']}",
                'class_name': row['student__current_class__name'] or '',
                'total_invoice': Decimal(row['total_invoice']),
                'total_paid': Decimal(row['total_paid']),
                'discount': Decimal(row['total_discount']),
                'fine': Decimal(row['total_fine']),
                'outstanding': max(outstanding, Decimal('0.00')),
                'credit': max(-outstanding, Decimal('0.00')),
            })

        total_outstanding = sum(r['outstanding'] for r in result)
        total_credit = sum(r['credit'] for r in result)

        return Response({
            'results': result,
            'summary': {
                'total_students': len(result),
                'total_outstanding': total_outstanding,
                'total_credit': total_credit,
            }
        })


CLASS_SORT_ORDER = ['PG','Nursery','LKG','UKG','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten']


class PartialPaymentsView(APIView):
    def get(self, request):
        class_room_id = _int_param(request, 'class_room')
        student_id = _int_param(request, 'student_id')
        section = request.query_params.get('section')
        academic_year_id = _int_param(request, 'academic_year')
        month = (request.query_params.get('month') or '').strip()

        invoices = Invoice.objects.exclude(
            status='paid'
        ).select_related('student', 'student__current_class', 'academic_year').prefetch_related('items')

        if academic_year_id:
            if str(academic_year_id) != 'all':
                invoices = invoices.filter(academic_year_id=academic_year_id)
        elif request.academic_year:
            invoices = invoices.filter(academic_year=request.academic_year)
        else:
            invoices = invoices.none()

        if month and month.lower() != 'all':
            invoices = invoices.filter(items__month=month).distinct()

        if class_room_id:
            invoices = invoices.filter(student__current_class_id=class_room_id)
        if student_id:
            invoices = invoices.filter(student_id=student_id)

        result = []
        for inv in invoices:
            cls_name = inv.student.current_class.name if inv.student.current_class else ''
            sec_name = inv.student.section.name if inv.student.section else ''
            if section and sec_name.upper() != section.upper():
                continue
            inv_total = sum((Decimal(ii.amount or 0) for ii in inv.items.all()), Decimal('0.00'))
            inv_paid = Decimal(inv.amount_paid or 0)
            inv_disc = sum((Decimal(ii.discount or 0) for ii in inv.items.all()), Decimal('0.00'))
            inv_fine = sum((Decimal(ii.fine or 0) for ii in inv.items.all()), Decimal('0.00'))
            inv_due = inv_total - inv_disc + inv_fine - inv_paid
            item_months = sorted(
                {str(ii.month).strip() for ii in inv.items.all() if str(ii.month or '').strip()},
                key=lambda m: ([x[0] for x in NEPAL_MONTHS].index(m) if m in [x[0] for x in NEPAL_MONTHS] else 99, m),
            )
            result.append({
                'invoice_id': inv.id,
                'invoice_no': inv.invoice_no,
                'student_id': inv.student.id,
                'student_name': inv.student.full_name,
                'admission_no': inv.student.admission_no,
                'class_name': cls_name,
                'section_name': sec_name,
                'class_sort': CLASS_SORT_ORDER.index(cls_name) if cls_name in CLASS_SORT_ORDER else 99,
                'academic_year_name': inv.academic_year.name if inv.academic_year else '',
                'months': item_months,
                'total_amount': inv_total,
                'amount_paid': inv_paid,
                'due': max(inv_due, Decimal('0.00')),
                'discount': Decimal(inv.discount or 0),
                'fine': Decimal(inv.fine or 0),
                'status': inv.status,
            })

        result.sort(key=lambda x: (x['class_sort'], x['section_name'], x['student_name']))

        total_due = sum(r['due'] for r in result)
        total_paid = sum(r['amount_paid'] for r in result)
        total_invoiced = sum(r['total_amount'] for r in result)

        sections = sorted(set(r['section_name'] for r in result if r['section_name']))

        return Response({
            'results': result,
            'summary': {
                'total_invoices': len(result),
                'total_invoiced': total_invoiced,
                'total_paid': total_paid,
                'total_due': total_due,
            },
            'sections': sections,
        })


class CollectionSummaryView(APIView):
    def get(self, request):
        academic_year_id = _int_param(request, 'academic_year')
        student_id = _int_param(request, 'student_id')

        invoices = Invoice.objects.select_related('student', 'student__current_class').prefetch_related('items__fee_head')

        if academic_year_id:
            invoices = invoices.filter(academic_year_id=academic_year_id)
        elif request.academic_year:
            invoices = invoices.filter(academic_year=request.academic_year)
        else:
            invoices = invoices.none()
        if student_id:
            invoices = invoices.filter(student_id=student_id)

        summary = invoices.aggregate(
            total_invoices=Count('id'),
            total_amount=Coalesce(Sum('items__amount'), Decimal('0'), output_field=DecimalField()),
            total_collected=Coalesce(Sum('amount_paid'), Decimal('0'), output_field=DecimalField()),
            total_discount=Coalesce(Sum('discount'), Decimal('0'), output_field=DecimalField()),
            total_fine=Coalesce(Sum('fine'), Decimal('0'), output_field=DecimalField()),
        )

        by_status = invoices.values('status').annotate(count=Count('id'))

        by_class = invoices.values(
            'student__current_class__name'
        ).annotate(
            count=Count('id'),
            total=Coalesce(Sum('items__amount'), Decimal('0'), output_field=DecimalField()),
            collected=Coalesce(Sum('amount_paid'), Decimal('0'), output_field=DecimalField()),
        ).order_by('student__current_class__name')

        by_fee_head = Invoice.objects.filter(
            **({'academic_year_id': academic_year_id} if academic_year_id else {})
        ).values(
            'items__fee_head__name'
        ).annotate(
            total=Coalesce(Sum('items__amount'), Decimal('0'), output_field=DecimalField()),
            collected=Coalesce(Sum('items__amount_paid'), Decimal('0'), output_field=DecimalField()),
            discount=Coalesce(Sum('items__discount'), Decimal('0'), output_field=DecimalField()),
            fine=Coalesce(Sum('items__fine'), Decimal('0'), output_field=DecimalField()),
            count=Count('items__id'),
        ).order_by('-total')

        # Legacy key kept for compatibility.
        monthly_summary = invoices.values(
            'student_id', 'academic_year_id',
            'student__admission_no', 'student__current_class__name',
            'academic_year__name',
        ).annotate(
            student_name=Concat('student__first_name', Value(' '), 'student__last_name'),
            total_amount=Coalesce(Sum('items__amount'), Decimal('0'), output_field=DecimalField()),
            total_discount=Coalesce(Sum('items__discount'), Decimal('0'), output_field=DecimalField()),
            total_fine=Coalesce(Sum('items__fine'), Decimal('0'), output_field=DecimalField()),
            total_collected=Coalesce(Sum('amount_paid'), Decimal('0'), output_field=DecimalField()),
        ).annotate(
            total_due=F('total_amount') - F('total_discount') + F('total_fine') - F('total_collected')
        )

        payments = Payment.objects.filter(is_reversed=False, hidden=False)
        if academic_year_id:
            payments = payments.filter(academic_year_id=academic_year_id)
        elif request.academic_year:
            payments = payments.filter(academic_year=request.academic_year)
        else:
            payments = payments.none()
        if student_id:
            payments = payments.filter(student_id=student_id)

        monthly_collection = payments.annotate(
            month_bs=Substr('date_bs', 1, 7)
        ).values('month_bs').annotate(
            receipt_count=Count('id', distinct=True),
            student_count=Count('student_id', distinct=True),
            total_amount=Coalesce(Sum('amount'), Decimal('0'), output_field=DecimalField()),
            total_discount=Coalesce(Sum('discount'), Decimal('0'), output_field=DecimalField()),
            total_fine=Coalesce(Sum('fine'), Decimal('0'), output_field=DecimalField()),
            total_advance=Coalesce(Sum('advance'), Decimal('0'), output_field=DecimalField()),
            cash_amount=Coalesce(Sum('amount', filter=Q(payment_mode='cash')), Decimal('0'), output_field=DecimalField()),
            digital_amount=Coalesce(Sum('amount', filter=~Q(payment_mode='cash')), Decimal('0'), output_field=DecimalField()),
        ).order_by('-month_bs')

        yearly_collection = payments.annotate(
            year_bs=Substr('date_bs', 1, 4)
        ).values('year_bs', 'academic_year_id', 'academic_year__name').annotate(
            receipt_count=Count('id', distinct=True),
            student_count=Count('student_id', distinct=True),
            total_amount=Coalesce(Sum('amount'), Decimal('0'), output_field=DecimalField()),
            total_discount=Coalesce(Sum('discount'), Decimal('0'), output_field=DecimalField()),
            total_fine=Coalesce(Sum('fine'), Decimal('0'), output_field=DecimalField()),
            total_advance=Coalesce(Sum('advance'), Decimal('0'), output_field=DecimalField()),
            cash_amount=Coalesce(Sum('amount', filter=Q(payment_mode='cash')), Decimal('0'), output_field=DecimalField()),
            digital_amount=Coalesce(Sum('amount', filter=~Q(payment_mode='cash')), Decimal('0'), output_field=DecimalField()),
        ).order_by('-year_bs', '-academic_year_id')

        monthwise_fee_summary = []
        
        for invoice in invoices.prefetch_related('items'):
            items_by_month = {}
            total_invoice = invoice.total_amount
            
            for item in invoice.items.all():
                month = item.month or 'Baisakh'
                if month not in items_by_month:
                    items_by_month[month] = {
                        'fee_head_id': item.fee_head_id,
                        'fee_head_name': item.fee_head.name,
                        'fee_head_code': item.fee_head.code,
                        'frequency': item.fee_head.frequency,
                        'amount': 0,
                        'paid': 0,
                        'due': 0,
                    }
                items_by_month[month]['amount'] += Decimal(item.amount or 0)
                items_by_month[month]['paid'] += Decimal(item.amount_paid or 0)
                items_by_month[month]['due'] += (
                    Decimal(item.amount or 0) - Decimal(item.discount or 0)
                    + Decimal(item.fine or 0) - Decimal(item.amount_paid or 0)
                )
            
            monthwise_fee_summary.append({
                'student_id': invoice.student_id,
                'student_name': invoice.student.full_name,
                'admission_no': invoice.student.admission_no,
                'roll_no': invoice.student.roll_no,
                'class_name': invoice.student.current_class.name if invoice.student.current_class else '',
                'section_name': invoice.student.section.name if invoice.student.section else '',
                'academic_year_id': invoice.academic_year_id,
                'academic_year_name': invoice.academic_year.name if invoice.academic_year else '',
                'invoice_id': invoice.id,
                'invoice_no': invoice.invoice_no,
                'issue_date': invoice.issue_date,
                'due_date': invoice.due_date,
                'status': invoice.status,
                'is_paid': invoice.is_paid,
                'total_invoice': Decimal(total_invoice or 0),
                'total_paid': Decimal(invoice.amount_paid or 0),
                'total_due': Decimal((total_invoice or 0) - Decimal(invoice.amount_paid or 0)),
                'items_by_month': list(items_by_month.values()),
            })

        return Response({
            'summary': summary,
            'by_status': list(by_status),
            'by_class': list(by_class),
            'by_fee_head': list(by_fee_head),
            'monthly_summary': list(monthly_summary),
            'monthly_collection': list(monthly_collection),
            'yearly_collection': list(yearly_collection),
            'monthwise_fee_summary': monthwise_fee_summary,
        })


class DashboardView(APIView):
    def get(self, request):
        today = timezone.localdate()
        current_year = request.academic_year

        total_students = Student.objects.filter(is_active=True)
        if current_year:
            total_students = total_students.filter(academic_year=current_year)
        total_students = total_students.count()

        today_attendance_records = Attendance.objects.filter(date=today, student__isnull=False)
        today_present = today_attendance_records.filter(status='Present').count()
        today_total = today_attendance_records.count()
        today_attendance = {
            'present': today_present,
            'total': today_total,
            'percentage': round((today_present / today_total * 100), 2) if today_total > 0 else 0,
        }

        # Reversed (deleted/void) payments must never inflate collections.
        # `date=today` pins these to one day already, so the session FK is not
        # a useful extra filter - it only hid today's rows when they were
        # booked against another session (or none).
        today_payments = Payment.objects.filter(date=today, is_reversed=False)
        today_collection = today_payments.aggregate(
            total=Coalesce(Sum('amount'), Decimal('0'), output_field=DecimalField())
        )['total']
        today_refunds = Refund.objects.filter(date=today)
        if current_year:
            today_refunds = today_refunds.filter(invoice__academic_year=current_year)
        today_collection = Decimal(today_collection) - today_refunds.aggregate(
            total=Coalesce(Sum('amount'), Decimal('0'), output_field=DecimalField())
        )['total']

        # The Gregorian month is already the filter; scoping on the FK as well
        # zeroed the tile whenever the month's payments were booked to another
        # session, which is how seeded and carry-forward fees are recorded.
        monthly_payments = Payment.objects.filter(
            date__year=today.year, date__month=today.month, is_reversed=False
        )
        monthly_collection = monthly_payments.aggregate(
            total=Coalesce(Sum('amount'), Decimal('0'), output_field=DecimalField())
        )['total']
        monthly_refunds = Refund.objects.filter(
            date__year=today.year, date__month=today.month
        )
        if current_year:
            monthly_refunds = monthly_refunds.filter(invoice__academic_year=current_year)
        monthly_collection = Decimal(monthly_collection) - monthly_refunds.aggregate(
            total=Coalesce(Sum('amount'), Decimal('0'), output_field=DecimalField())
        )['total']

        invoices = Invoice.objects.all()
        if current_year:
            invoices = invoices.filter(academic_year=current_year)
        due_amount = sum(
            (Decimal(r['gross']) - Decimal(r['paid'])
             for r in invoices.exclude(status='paid').values('id').annotate(
                 gross=Coalesce(Sum('items__amount'), Value(0), output_field=DecimalField()),
                 paid=F('amount_paid'),
             )
             if Decimal(r['gross']) > Decimal(r['paid'])),
            Decimal('0.00'),
        )

        teacher_count = User.objects.filter(role='TEACHER').count()

        employee_count = Employee.objects.filter(is_active=True).count()

        today_birthdays = []
        students_bday = Student.objects.filter(
            is_active=True,
            date_of_birth__month=today.month,
            date_of_birth__day=today.day,
        )
        for s in students_bday:
            today_birthdays.append({
                'name': s.full_name,
                'type': 'student',
                'id': s.id,
            })

        recent_payments = _session_rows(
            Payment.objects.filter(is_reversed=False), current_year
        ).select_related('student', 'academic_year')
        recent_payments = recent_payments.order_by('-created_at')[:10]
        recent_payments_data = [{
            'payment_no': p.payment_no,
            'student_name': p.student.full_name if p.student else '',
            'amount': Decimal(p.amount or 0),
            'date': p.date,
            'mode': p.payment_mode,
        } for p in recent_payments]

        income_expense_data = _income_expense_data(current_year)

        cash_account = ChartOfAccount.objects.filter(name='Cash in Hand').first()
        cash_opening = Decimal(cash_account.opening_balance or 0) if cash_account else Decimal('0.00')
        # Payment modes are stored lowercase ('cash') and expense modes
        # capitalised ('Cash'), so an exact match here silently dropped every
        # expense out of the cash balance.
        cash_income = Decimal(_session_rows(
            Payment.objects.filter(payment_mode__iexact='cash', is_reversed=False), current_year
        ).aggregate(t=Coalesce(Sum('amount'), Decimal('0'), output_field=DecimalField()))['t'])
        cash_expense = Decimal(_session_rows(
            Expense.objects.filter(payment_mode__iexact='cash'), current_year
        ).aggregate(t=Coalesce(Sum('amount'), Decimal('0'), output_field=DecimalField()))['t'])
        cash_balance = cash_opening + cash_income - cash_expense

        bank_balance = BankAccount.objects.filter(is_active=True).aggregate(
            total=Coalesce(Sum('current_balance'), Decimal('0'), output_field=DecimalField())
        )['total']

        # Session expense total, so the dashboard doesn't have to download every
        # expense row just to sum it in the browser.
        expenses_qs = _session_rows(Expense.objects.all(), current_year)
        total_expenses = expenses_qs.aggregate(
            total=Coalesce(Sum('amount'), Decimal('0'), output_field=DecimalField())
        )['total']

        # Invoice status breakdown
        inv_status = invoices.values('status').annotate(c=Count('id'))
        invoice_status_counts = {r['status']: r['c'] for r in inv_status}
        total_invoices = sum(invoice_status_counts.values())

        # Gender/class breakdown
        student_qs = Student.objects.filter(is_active=True)
        if current_year:
            student_qs = student_qs.filter(academic_year=current_year)
        gender_counts = {
            'male': student_qs.filter(gender='M').count(),
            'female': student_qs.filter(gender='F').count(),
            'other': student_qs.exclude(gender__in=['M','F']).count(),
        }
        class_breakdown = list(
            student_qs.values('current_class__name').annotate(
                total=Count('id'),
                male=Count('id', filter=Q(gender='M')),
                female=Count('id', filter=Q(gender='F')),
            ).order_by('current_class__order', 'current_class__name')
        )
        class_breakdown = [{
            'name': r['current_class__name'] or 'Unassigned',
            'total': r['total'], 'male': r['male'], 'female': r['female']
        } for r in class_breakdown]

        # Expense categories
        exp_cat_qs = _session_rows(Expense.objects.all(), current_year)
        expense_categories = list(exp_cat_qs.values('category').annotate(
            total=Coalesce(Sum('amount'), Decimal('0'), output_field=DecimalField()),
            count=Count('id')
        ).order_by('-total')[:8])
        expense_categories = [{'name': e['category'] or 'Other', 'amount': Decimal(e['total']), 'count': e['count']} for e in expense_categories]

        # Payment modes
        pay_mode_qs = _session_rows(Payment.objects.filter(is_reversed=False), current_year)
        payment_modes = list(pay_mode_qs.values('payment_mode').annotate(
            total=Coalesce(Sum('amount'), Decimal('0'), output_field=DecimalField()),
            count=Count('id')
        ).order_by('-total'))
        payment_modes = [{'name': p['payment_mode'] or 'Cash', 'amount': Decimal(p['total']), 'count': p['count']} for p in payment_modes]

        # Recent expenses
        recent_exp_qs = _session_rows(Expense.objects.all(), current_year)
        recent_expenses = [{
            'id': e.id, 'title': e.title, 'amount': Decimal(e.amount or 0),
            'date': str(e.date), 'category': e.category or 'Other', 'payment_mode': e.payment_mode,
        } for e in recent_exp_qs.order_by('-date', '-id')[:8]]

        # Payroll summary
        paid_payslips = Payslip.objects.filter(status='Paid')
        payroll_summary = {
            'paid_count': paid_payslips.count(),
            'paid_net': Decimal(paid_payslips.aggregate(t=Coalesce(Sum('net_pay'), Decimal('0'), output_field=DecimalField()))['t']),
            'this_month_count': paid_payslips.filter(year=today.year, month=today.month).count(),
            'this_month_net': Decimal(paid_payslips.filter(year=today.year, month=today.month).aggregate(t=Coalesce(Sum('net_pay'), Decimal('0'), output_field=DecimalField()))['t']),
        }
        active_structures = SalaryStructure.objects.filter(is_active=True)
        payroll_summary['monthly_liability'] = Decimal(active_structures.aggregate(t=Coalesce(Sum('net_salary'), Decimal('0'), output_field=DecimalField()))['t'])

        # Top due invoices/students
        top_due = []
        for inv in invoices.exclude(status='paid').select_related('student','student__current_class').annotate(
            gross=Coalesce(Sum('items__amount'), Value(0), output_field=DecimalField())
        ).order_by('-gross')[:30]:
            bal = Decimal(inv.gross or 0) - Decimal(inv.amount_paid or 0)
            if bal > 0:
                top_due.append({
                    'student': inv.student.full_name if inv.student else '',
                    'admission': inv.student.admission_no if inv.student else '',
                    'class': inv.student.current_class.name if inv.student and inv.student.current_class else '',
                    'due': bal, 'status': inv.status,
                })
        top_due = sorted(top_due, key=lambda x: x['due'], reverse=True)[:8]

        return Response({
            'total_students': total_students,
            'today_attendance': today_attendance,
            'today_collection': Decimal(today_collection),
            'monthly_collection': Decimal(monthly_collection),
            'due_amount': due_amount,
            'total_expenses': Decimal(total_expenses),
            'total_teachers': teacher_count,
            'total_employees': employee_count,
            'today_birthdays': today_birthdays,
            'recent_payments': recent_payments_data,
            'income_expense_data': income_expense_data,
            'cash_balance': cash_balance,
            'bank_balance': Decimal(bank_balance),
            'invoice_status_counts': invoice_status_counts,
            'total_invoices': total_invoices,
            'gender_counts': gender_counts,
            'class_breakdown': class_breakdown,
            'expense_categories': expense_categories,
            'payment_modes': payment_modes,
            'recent_expenses': recent_expenses,
            'payroll_summary': payroll_summary,
            'top_due_students': top_due,
        })


class AccountantDashboardView(APIView):
    def get(self, request):
        today = timezone.localdate()
        current_year = request.academic_year

        students_qs = Student.objects.filter(is_active=True)
        if current_year:
            students_qs = students_qs.filter(academic_year=current_year)
        total_students = students_qs.count()

        invoices_qs = Invoice.objects.all()
        if current_year:
            invoices_qs = invoices_qs.filter(academic_year=current_year)

        paid_invoices = invoices_qs.filter(status='paid').count()
        partial_invoices = invoices_qs.filter(status='partial').count()
        unpaid_invoices = invoices_qs.filter(status='unpaid').count()

        total_paid = _session_rows(
            Payment.objects.filter(is_reversed=False), current_year
        ).aggregate(
            total=Coalesce(Sum('amount'), Decimal('0'), output_field=DecimalField())
        )['total']

        total_due = invoices_qs.exclude(status='paid').aggregate(
            total=Coalesce(Sum('items__amount') - Sum('amount_paid'), Decimal('0'), output_field=DecimalField())
        )['total']

        total_expenses = _session_rows(Expense.objects.all(), current_year).aggregate(
            total=Coalesce(Sum('amount'), Decimal('0'), output_field=DecimalField())
        )['total']

        # Reversed (deleted/void) payments must never inflate collections.
        # `date=today` pins these to one day already, so the session FK is not
        # a useful extra filter - it only hid today's rows when they were
        # booked against another session (or none).
        today_payments = Payment.objects.filter(date=today, is_reversed=False)
        today_collection = today_payments.aggregate(
            total=Coalesce(Sum('amount'), Decimal('0'), output_field=DecimalField())
        )['total']
        today_refunds = Refund.objects.filter(date=today)
        if current_year:
            today_refunds = today_refunds.filter(invoice__academic_year=current_year)
        today_collection = Decimal(today_collection) - today_refunds.aggregate(
            total=Coalesce(Sum('amount'), Decimal('0'), output_field=DecimalField())
        )['total']

        today_expenses = Expense.objects.filter(date=today).aggregate(
            total=Coalesce(Sum('amount'), Decimal('0'), output_field=DecimalField())
        )['total']

        total_bank_balance = BankAccount.objects.filter(is_active=True).aggregate(
            total=Coalesce(Sum('current_balance'), Decimal('0'), output_field=DecimalField())
        )['total']

        cash_account = ChartOfAccount.objects.filter(name='Cash in Hand').first()
        cash_opening = Decimal(cash_account.opening_balance or 0) if cash_account else Decimal('0.00')
        # Payment modes are stored lowercase ('cash') and expense modes
        # capitalised ('Cash'), so an exact match here silently dropped every
        # expense out of the cash balance.
        cash_income = Decimal(_session_rows(
            Payment.objects.filter(payment_mode__iexact='cash', is_reversed=False), current_year
        ).aggregate(t=Coalesce(Sum('amount'), Decimal('0'), output_field=DecimalField()))['t'])
        cash_expense = Decimal(_session_rows(
            Expense.objects.filter(payment_mode__iexact='cash'), current_year
        ).aggregate(t=Coalesce(Sum('amount'), Decimal('0'), output_field=DecimalField()))['t'])
        total_cash_balance = cash_opening + cash_income - cash_expense

        total_staff = Employee.objects.filter(is_active=True).count()

        # ---------------- payroll -------------------------------------
        # The accountant needs to answer "what did we pay the teachers" without
        # leaving the dashboard, so the split is by staff_type.category (the
        # Teaching / Non-Teaching flag HR maintains) rather than by job title.
        # A cancelled payslip must never reach these totals.
        paid_payslips = Payslip.objects.filter(status='Paid').select_related(
            'employee', 'employee__staff_type', 'employee__department')

        def _sum(qs, field):
            return qs.aggregate(t=Coalesce(Sum(field), Decimal('0'),
                                           output_field=DecimalField()))['t']

        payroll_all = {
            'count': paid_payslips.count(),
            'gross': Decimal(_sum(paid_payslips, 'gross_pay')),
            'deductions': Decimal(_sum(paid_payslips, 'total_deductions')),
            'net': Decimal(_sum(paid_payslips, 'net_pay')),
        }
        teach_slips = paid_payslips.filter(employee__staff_type__category='Teaching')
        nonteach_slips = paid_payslips.filter(
            Q(employee__staff_type__category='Non-Teaching') | Q(employee__staff_type__isnull=True))
        payroll_teaching = {
            'count': teach_slips.count(),
            'headcount': teach_slips.values('employee_id').distinct().count(),
            'gross': Decimal(_sum(teach_slips, 'gross_pay')),
            'net': Decimal(_sum(teach_slips, 'net_pay')),
        }
        payroll_non_teaching = {
            'count': nonteach_slips.count(),
            'headcount': nonteach_slips.values('employee_id').distinct().count(),
            'gross': Decimal(_sum(nonteach_slips, 'gross_pay')),
            'net': Decimal(_sum(nonteach_slips, 'net_pay')),
        }

        # Committed monthly liability, which is not the same as cash already
        # paid: an employee with no structure still owes a month once structures
        # exist for the rest of the team.
        active_structures = SalaryStructure.objects.filter(is_active=True).select_related(
            'employee', 'employee__staff_type')
        monthly_liability = {
            'all': Decimal(_sum(active_structures, 'net_salary')),
            'teaching': Decimal(_sum(
                active_structures.filter(employee__staff_type__category='Teaching'), 'net_salary')),
            'non_teaching': Decimal(_sum(
                active_structures.filter(employee__staff_type__category='Non-Teaching'), 'net_salary')),
            'staff_without_structure': active_structures.values('employee').distinct().count(),
        }
        employees_with_structure = SalaryStructure.objects.filter(
            is_active=True).values('employee').distinct().count()
        monthly_liability['staff_without_structure'] = max(
            0, total_staff - employees_with_structure)

        # Salary by department, for the "where does the money go" view.
        salary_by_department = [
            {'name': r['employee__department__name'] or 'Unassigned',
             'net': Decimal(r['t'])}
            for r in active_structures.values('employee__department__name')
            .annotate(t=Coalesce(Sum('net_salary'), Decimal('0'), output_field=DecimalField()))
            .order_by('-t')
        ]

        # This month's run-rate, so the dashboard shows the current month and not
        # just a stale total.
        this_month = {
            'year': today.year, 'month': today.month,
            'count': paid_payslips.filter(year=today.year, month=today.month).count(),
            'net': Decimal(_sum(paid_payslips.filter(year=today.year, month=today.month), 'net_pay')),
        }

        # Highest-paid first, so the list answers "who is on the biggest salary".
        top_salary = [
            {'id': s.employee_id,
             'employee_code': s.employee.employee_code,
             'name': s.employee.full_name,
             'staff_type': s.employee.staff_type.name if s.employee.staff_type else '—',
             'category': s.employee.staff_type.category if s.employee.staff_type else '—',
             'department': s.employee.department.name if s.employee.department else '—',
             'gross': Decimal(s.gross_salary), 'net': Decimal(s.net_salary)}
            for s in active_structures.order_by('-net_salary')[:10]
        ]

        recent_payslips = [
            {'id': p.id, 'employee_code': p.employee.employee_code,
             'name': p.employee.full_name, 'payslip_no': p.payslip_no,
             'year': p.year, 'month': p.month,
             'gross': Decimal(p.gross_pay), 'net': Decimal(p.net_pay),
             'status': p.status}
            for p in paid_payslips.order_by('-year', '-month', 'employee__employee_code')[:10]
        ]

        recent_payments = _session_rows(
            Payment.objects.filter(is_reversed=False), current_year
        ).select_related('student', 'academic_year')
        recent_payments = list(recent_payments.order_by('-created_at')[:5])
        recent_payments_data = [{
            'id': p.id,
            'student_name': f"{p.student.first_name} {p.student.last_name}" if p.student else 'Student',
            'amount': Decimal(p.amount or 0),
            'date': str(p.date),
            'mode': p.payment_mode,
        } for p in recent_payments]

        students_per_class = dict(
            students_qs.filter(academic_year=current_year).values('current_class__name').annotate(
                count=Count('id')
            ).values_list('current_class__name', 'count')
        ) if current_year else {}
        students_per_class = {k or 'Unassigned': v for k, v in students_per_class.items()}

        expense_categories = list(
            _session_rows(Expense.objects.all(), current_year).values('category').annotate(
                total=Coalesce(Sum('amount'), Decimal('0'), output_field=DecimalField())
            ).order_by('-total')[:10]
        )

        students_list = list(students_qs.select_related('current_class').order_by('first_name')[:50].values(
            'id', 'first_name', 'middle_name', 'last_name', 'admission_no', 'gender', 'roll_no',
            'father_name', 'phone', 'current_class__name'
        ))
        students_data = [{
            'id': s['id'],
            'full_name': f"{s['first_name']} {s['middle_name'] or ''} {s['last_name']}".strip(),
            'admission_no': s['admission_no'],
            'gender': s['gender'],
            'class_room_name': s['current_class__name'] or '',
            'current_class_name': s['current_class__name'] or '',
            'roll_no': s['roll_no'] or '',
            'father_name': s['father_name'] or '',
            'phone': s['phone'] or '',
        } for s in students_list]

        return Response({
            'total_students': total_students,
            'paid_invoices': paid_invoices,
            'partial_invoices': partial_invoices,
            'unpaid_invoices': unpaid_invoices,
            'total_paid': Decimal(total_paid),
            'total_due': Decimal(total_due),
            'total_expenses': Decimal(total_expenses),
            'today_collection': Decimal(today_collection),
            'today_expenses': Decimal(today_expenses),
            'total_cash_balance': total_cash_balance,
            'total_bank_balance': Decimal(total_bank_balance),
            'total_staff': total_staff,
            'payroll': payroll_all,
            'payroll_teaching': payroll_teaching,
            'payroll_non_teaching': payroll_non_teaching,
            'monthly_liability': monthly_liability,
            'salary_by_department': salary_by_department,
            'this_month_payroll': this_month,
            'top_salary': top_salary,
            'recent_payslips': recent_payslips,
            'recent_payments': recent_payments_data,
            # The accountant screen has no income/expense chart of its own, so
            # the app fell back to an empty list and drew nothing.
            'income_expense_data': _income_expense_data(current_year),
            'students_per_class': students_per_class,
            'expense_categories': [{'name': e['category'] or 'Other', 'amount': Decimal(e['total'])} for e in expense_categories],
            'students': students_data,
        })


class CarryForwardDuesReportView(APIView):
    def get(self, request):
        to_academic_year_id = _int_param(request, 'to_academic_year')
        from_academic_year_id = _int_param(request, 'from_academic_year')
        student_id = _int_param(request, 'student_id')
        class_room_id = _int_param(request, 'class_room')

        qs = CarryForwardDue.objects.select_related(
            'student', 'student__current_class', 'fee_head',
            'from_academic_year', 'to_academic_year'
        )

        if to_academic_year_id:
            qs = qs.filter(to_academic_year_id=to_academic_year_id)
        if from_academic_year_id:
            qs = qs.filter(from_academic_year_id=from_academic_year_id)
        if student_id:
            qs = qs.filter(student_id=student_id)
        if class_room_id:
            qs = qs.filter(student__current_class_id=class_room_id)

        results = []
        for cf in qs.order_by('student__current_class__order', 'student__admission_no', 'fee_head__name'):
            remaining = Decimal(cf.due_amount or 0) - Decimal(cf.amount_settled or 0)
            results.append({
                'id': cf.id,
                'student_id': cf.student_id,
                'student_name': cf.student.full_name if cf.student else '',
                'admission_no': cf.student.admission_no if cf.student else '',
                'class_name': cf.student.current_class.name if cf.student and cf.student.current_class else '',
                'fee_head': cf.fee_head_name or (cf.fee_head.name if cf.fee_head else ''),
                'month': cf.month,
                'original_amount': Decimal(cf.original_amount or 0),
                'paid_amount': Decimal(cf.paid_amount or 0),
                'due_amount': Decimal(cf.due_amount or 0),
                'amount_settled': Decimal(cf.amount_settled or 0),
                'remaining_due': remaining,
                'is_fully_settled': cf.is_fully_settled,
                'from_session': cf.from_academic_year.name if cf.from_academic_year else '',
                'to_session': cf.to_academic_year.name if cf.to_academic_year else '',
            })

        total_due = sum(r['remaining_due'] for r in results if not r['is_fully_settled'])
        total_settled = sum(r['amount_settled'] for r in results)

        return Response({
            'results': results,
            'summary': {
                'total_records': len(results),
                'total_due': total_due,
                'total_settled': total_settled,
                'unsettled_count': sum(1 for r in results if not r['is_fully_settled']),
            },
        })


class AppliedFinesView(APIView):
    """Report showing all students with fines applied on their invoices."""
    def get(self, request):
        academic_year_id = _int_param(request, 'academic_year')
        class_room_id = _int_param(request, 'class_room')
        student_id = _int_param(request, 'student_id')
        section = request.query_params.get('section')
        month = (request.query_params.get('month') or '').strip()

        # Get invoice items with fines > 0
        items_qs = InvoiceItem.objects.filter(fine__gt=0).select_related(
            'invoice', 'invoice__student', 'invoice__student__current_class',
            'invoice__academic_year', 'fee_head'
        )

        if academic_year_id:
            if str(academic_year_id) != 'all':
                items_qs = items_qs.filter(invoice__academic_year_id=academic_year_id)
        elif request.academic_year:
            items_qs = items_qs.filter(invoice__academic_year=request.academic_year)
        else:
            items_qs = items_qs.none()

        if month and month.lower() != 'all':
            items_qs = items_qs.filter(month=month)

        if class_room_id:
            items_qs = items_qs.filter(invoice__student__current_class_id=class_room_id)
        if student_id:
            items_qs = items_qs.filter(invoice__student_id=student_id)

        # Group by student to aggregate
        from collections import defaultdict
        student_fines = defaultdict(lambda: {
            'student_id': None,
            'student_name': '',
            'admission_no': '',
            'class_name': '',
            'section_name': '',
            'academic_year_name': '',
            'items': [],
            'total_fine': Decimal('0.00'),
            'total_waived': Decimal('0.00'),
            'total_net': Decimal('0.00'),
        })

        for item in items_qs:
            inv = item.invoice
            student = inv.student
            sid = student.id
            if student_fines[sid]['student_id'] is None:
                student_fines[sid]['student_id'] = sid
                student_fines[sid]['student_name'] = student.full_name
                student_fines[sid]['admission_no'] = student.admission_no
                student_fines[sid]['class_name'] = student.current_class.name if student.current_class else ''
                student_fines[sid]['section_name'] = student.section.name if student.section else ''
                student_fines[sid]['academic_year_name'] = inv.academic_year.name if inv.academic_year else ''

            fine_amount = Decimal(item.fine or 0)
            waived_amount = Decimal(item.fine_waived or 0)
            student_fines[sid]['items'].append({
                'invoice_id': inv.id,
                'invoice_no': inv.invoice_no,
                'invoice_status': inv.status,
                'fee_head': item.fee_head.name if item.fee_head else '',
                'month': item.month,
                'fine': fine_amount,
                'fine_waived': waived_amount,
                'net': fine_amount - waived_amount,
                'fine_paid': Decimal(item.amount_paid or 0),  # amount_paid on the item
            })
            student_fines[sid]['total_fine'] += fine_amount
            student_fines[sid]['total_waived'] += waived_amount
            student_fines[sid]['total_net'] += fine_amount - waived_amount

        # Filter by section
        if section:
            student_fines = {k: v for k, v in student_fines.items()
                           if v['section_name'].upper() == section.upper()}

        # Sort by class, section, name
        result = list(student_fines.values())
        result.sort(key=lambda x: (
            CLASS_SORT_ORDER.index(x['class_name']) if x['class_name'] in CLASS_SORT_ORDER else 99,
            x['section_name'],
            x['student_name'],
        ))

        # Calculate section list for filter dropdown
        sections = sorted(set(r['section_name'] for r in result if r['section_name']))

        total_fine = sum(r['total_fine'] for r in result)
        total_waived = sum(r['total_waived'] for r in result)

        return Response({
            'results': result,
            'summary': {
                'total_students': len(result),
                'total_fine': total_fine,
                'total_waived': total_waived,
                'total_net': total_fine - total_waived,
                'total_entries': sum(len(r['items']) for r in result),
            },
            'sections': sections,
        })


class AppliedFinesSummaryView(APIView):
    """Summary of fines by fee head."""
    def get(self, request):
        academic_year_id = _int_param(request, 'academic_year')
        month = (request.query_params.get('month') or '').strip()

        items_qs = InvoiceItem.objects.filter(fine__gt=0).select_related('fee_head', 'invoice__academic_year')

        if academic_year_id:
            if str(academic_year_id) != 'all':
                items_qs = items_qs.filter(invoice__academic_year_id=academic_year_id)
        elif request.academic_year:
            items_qs = items_qs.filter(invoice__academic_year=request.academic_year)
        else:
            items_qs = items_qs.none()

        if month and month.lower() != 'all':
            items_qs = items_qs.filter(month=month)

        by_fee_head = items_qs.values('fee_head__name').annotate(
            total_fine=Coalesce(Sum('fine'), Decimal('0'), output_field=DecimalField()),
            count=Count('id'),
        ).order_by('-total_fine')

        by_month = items_qs.values('month').annotate(
            total_fine=Coalesce(Sum('fine'), Decimal('0'), output_field=DecimalField()),
            count=Count('id'),
        ).order_by('month')

        return Response({
            'by_fee_head': list(by_fee_head),
            'by_month': list(by_month),
        })


class YearlyCollectionReportView(APIView):
    """Year-wise collection summary and student-wise drill-down from live payments."""

    def get(self, request):
        academic_year_id = _int_param(request, 'academic_year')
        year_bs = (request.query_params.get('year_bs') or '').strip()
        search = (request.query_params.get('search') or '').strip()
        class_room_id = _int_param(request, 'class_room')
        section_id = _int_param(request, 'section')
        student_id = _int_param(request, 'student_id')

        payments = Payment.objects.filter(is_reversed=False, hidden=False)
        if academic_year_id:
            payments = payments.filter(academic_year_id=academic_year_id)
        if student_id:
            payments = payments.filter(student_id=student_id)
        if class_room_id:
            payments = payments.filter(student__current_class_id=class_room_id)
        if section_id:
            payments = payments.filter(student__section_id=section_id)
        if year_bs:
            payments = payments.filter(date_bs__startswith=str(year_bs)[:4])

        if search:
            payments = payments.filter(
                Q(student__first_name__icontains=search) |
                Q(student__last_name__icontains=search) |
                Q(student__middle_name__icontains=search) |
                Q(student__admission_no__icontains=search) |
                Q(payment_no__icontains=search) |
                Q(receipt_no__icontains=search)
            )

        base = payments.annotate(year_bs_val=Substr('date_bs', 1, 4))

        yearly_summary = base.values('year_bs_val', 'academic_year_id', 'academic_year__name').annotate(
            year_bs=F('year_bs_val'),
            receipt_count=Count('id'),
            student_count=Count('student_id', distinct=True),
            total_amount=Coalesce(Sum('amount'), Decimal('0.00'), output_field=DecimalField()),
            total_discount=Coalesce(Sum('discount'), Decimal('0.00'), output_field=DecimalField()),
            total_fine=Coalesce(Sum('fine'), Decimal('0.00'), output_field=DecimalField()),
            total_advance=Coalesce(Sum('advance'), Decimal('0.00'), output_field=DecimalField()),
            cash_amount=Coalesce(Sum('amount', filter=Q(payment_mode='cash')), Decimal('0.00'), output_field=DecimalField()),
            digital_amount=Coalesce(Sum('amount', filter=~Q(payment_mode='cash')), Decimal('0.00'), output_field=DecimalField()),
        ).order_by('-year_bs_val', 'academic_year__name')

        yearly_rows = []
        for row in yearly_summary:
            item = dict(row)
            item.pop('year_bs_val', None)
            yearly_rows.append(item)

        student_rows = base.values(
            'year_bs_val', 'student_id', 'student__admission_no',
            'student__first_name', 'student__middle_name', 'student__last_name',
            'student__current_class__name', 'student__section__name',
            'academic_year_id', 'academic_year__name',
        ).annotate(
            year_bs=F('year_bs_val'),
            receipt_count=Count('id'),
            total_amount=Coalesce(Sum('amount'), Decimal('0.00'), output_field=DecimalField()),
            total_discount=Coalesce(Sum('discount'), Decimal('0.00'), output_field=DecimalField()),
            total_fine=Coalesce(Sum('fine'), Decimal('0.00'), output_field=DecimalField()),
            total_advance=Coalesce(Sum('advance'), Decimal('0.00'), output_field=DecimalField()),
            cash_amount=Coalesce(Sum('amount', filter=Q(payment_mode='cash')), Decimal('0.00'), output_field=DecimalField()),
            digital_amount=Coalesce(Sum('amount', filter=~Q(payment_mode='cash')), Decimal('0.00'), output_field=DecimalField()),
            last_payment_bs=Max('date_bs'),
        ).order_by('-year_bs_val', 'student__current_class__name', 'student__first_name', 'student__last_name')

        students = []
        for row in student_rows:
            item = dict(row)
            item.pop('year_bs_val', None)
            first = (item.pop('student__first_name', '') or '').strip()
            middle = (item.pop('student__middle_name', '') or '').strip()
            last = (item.pop('student__last_name', '') or '').strip()
            item['student_name'] = ' '.join([p for p in [first, middle, last] if p])
            item['class_name'] = item.pop('student__current_class__name', '') or ''
            item['section_name'] = item.pop('student__section__name', '') or ''
            students.append(item)

        summary = base.aggregate(
            receipt_count=Count('id'),
            student_count=Count('student_id', distinct=True),
            total_amount=Coalesce(Sum('amount'), Decimal('0.00'), output_field=DecimalField()),
            total_discount=Coalesce(Sum('discount'), Decimal('0.00'), output_field=DecimalField()),
            total_fine=Coalesce(Sum('fine'), Decimal('0.00'), output_field=DecimalField()),
            cash_amount=Coalesce(Sum('amount', filter=Q(payment_mode='cash')), Decimal('0.00'), output_field=DecimalField()),
            digital_amount=Coalesce(Sum('amount', filter=~Q(payment_mode='cash')), Decimal('0.00'), output_field=DecimalField()),
        )

        return Response({
            'summary': summary,
            'yearly_summary': yearly_rows,
            'students': students,
        })


class ClassWiseCollectionReportView(APIView):
    """Class-wise collection report from live payments, with invoice due context."""

    def get(self, request):
        academic_year_id = _int_param(request, 'academic_year')
        class_room_id = _int_param(request, 'class_room')
        date_from = (request.query_params.get('date_from') or request.query_params.get('from_date') or '').strip()
        date_to = (request.query_params.get('date_to') or request.query_params.get('to_date') or '').strip()
        search = (request.query_params.get('search') or '').strip()

        payments = Payment.objects.filter(is_reversed=False, hidden=False)
        if academic_year_id:
            payments = payments.filter(academic_year_id=academic_year_id)
        if class_room_id:
            payments = payments.filter(student__current_class_id=class_room_id)
        if date_from:
            payments = payments.filter(date__gte=date_from[:10])
        if date_to:
            payments = payments.filter(date__lte=date_to[:10])
        if search:
            payments = payments.filter(
                Q(student__current_class__name__icontains=search) |
                Q(student__section__name__icontains=search)
            )

        payment_rows = payments.values(
            'student__current_class_id', 'student__current_class__name'
        ).annotate(
            class_id=F('student__current_class_id'),
            class_name=F('student__current_class__name'),
            receipt_count=Count('id'),
            student_count=Count('student_id', distinct=True),
            total_collected=Coalesce(Sum('amount'), Decimal('0.00'), output_field=DecimalField()),
            total_discount=Coalesce(Sum('discount'), Decimal('0.00'), output_field=DecimalField()),
            total_fine=Coalesce(Sum('fine'), Decimal('0.00'), output_field=DecimalField()),
            cash_amount=Coalesce(Sum('amount', filter=Q(payment_mode='cash')), Decimal('0.00'), output_field=DecimalField()),
            digital_amount=Coalesce(Sum('amount', filter=~Q(payment_mode='cash')), Decimal('0.00'), output_field=DecimalField()),
        ).order_by('student__current_class__name')

        by_class = {}
        for row in payment_rows:
            item = dict(row)
            item.pop('student__current_class_id', None)
            item.pop('student__current_class__name', None)
            item['class_name'] = item.get('class_name') or 'Unassigned'
            item['total_due'] = Decimal('0.00')
            item['total_invoice'] = Decimal('0.00')
            key = item.get('class_id') or f"unassigned-{item['class_name']}"
            by_class[key] = item

        invoices = Invoice.objects.all()
        if academic_year_id:
            invoices = invoices.filter(academic_year_id=academic_year_id)
        if class_room_id:
            invoices = invoices.filter(student__current_class_id=class_room_id)
        invoice_rows = invoices.values('student__current_class_id', 'student__current_class__name').annotate(
            total_invoice=Coalesce(Sum('items__amount'), Decimal('0.00'), output_field=DecimalField()),
            total_paid_invoice=Coalesce(Sum('amount_paid'), Decimal('0.00'), output_field=DecimalField()),
        )
        for row in invoice_rows:
            class_id = row.get('student__current_class_id')
            name = row.get('student__current_class__name') or 'Unassigned'
            key = class_id or f"unassigned-{name}"
            if key not in by_class:
                by_class[key] = {
                    'class_id': class_id,
                    'class_name': name,
                    'receipt_count': 0,
                    'student_count': 0,
                    'total_collected': Decimal('0.00'),
                    'total_discount': Decimal('0.00'),
                    'total_fine': Decimal('0.00'),
                    'cash_amount': Decimal('0.00'),
                    'digital_amount': Decimal('0.00'),
                }
            total_invoice = row.get('total_invoice') or Decimal('0.00')
            total_paid_invoice = row.get('total_paid_invoice') or Decimal('0.00')
            due = total_invoice - total_paid_invoice
            by_class[key]['total_invoice'] = total_invoice
            by_class[key]['total_due'] = due if due > 0 else Decimal('0.00')

        rows = list(by_class.values())
        if search:
            s = search.lower()
            rows = [r for r in rows if s in str(r.get('class_name', '')).lower()]
        rows.sort(key=lambda r: (str(r.get('class_name') or ''),))

        summary = {
            'class_count': len(rows),
            'receipt_count': sum(int(r.get('receipt_count') or 0) for r in rows),
            'student_count': sum(int(r.get('student_count') or 0) for r in rows),
            'total_collected': sum((r.get('total_collected') or Decimal('0.00')) for r in rows),
            'cash_amount': sum((r.get('cash_amount') or Decimal('0.00')) for r in rows),
            'digital_amount': sum((r.get('digital_amount') or Decimal('0.00')) for r in rows),
            'total_due': sum((r.get('total_due') or Decimal('0.00')) for r in rows),
        }

        return Response({'summary': summary, 'rows': rows})


class RefundReportView(APIView):
    """Refund history: real Refund records plus reversed fee receipts.

    Reversing a receipt is the most common way a refund is recorded, so the
    report must include both sources; otherwise "Refund Report" either shows
    ordinary payments (wrong) or an empty list (misses real refunds).
    """

    def get(self, request):
        academic_year_id = _int_param(request, 'academic_year')
        class_room_id = _int_param(request, 'class_room')

        refunds = Refund.objects.select_related(
            'invoice__student__current_class', 'invoice__academic_year', 'payment'
        ).all()
        reversed_payments = Payment.objects.filter(is_reversed=True).select_related(
            'student__current_class', 'academic_year'
        )

        if academic_year_id:
            refunds = refunds.filter(invoice__academic_year_id=academic_year_id)
            reversed_payments = reversed_payments.filter(academic_year_id=academic_year_id)
        elif request.academic_year:
            refunds = refunds.filter(invoice__academic_year=request.academic_year)
            reversed_payments = reversed_payments.filter(academic_year=request.academic_year)
        if class_room_id:
            refunds = refunds.filter(invoice__student__current_class_id=class_room_id)
            reversed_payments = reversed_payments.filter(student__current_class_id=class_room_id)

        # A Refund may point at the original payment; don't list that receipt twice.
        linked_payment_ids = set(refunds.values_list('payment_id', flat=True))

        rows = []
        for r in refunds:
            inv = r.invoice
            student = inv.student if inv else None
            rows.append({
                'id': f'refund-{r.id}',
                'refund_no': r.refund_no or f'REFUND-{r.id}',
                'student_name': student.full_name if student else '',
                'class_name': student.current_class.name if student and student.current_class else '',
                'academic_year_name': inv.academic_year.name if inv and inv.academic_year else '',
                'amount': r.amount,
                'reason': r.reason or '—',
                'refund_mode': r.refund_mode,
                'source': 'Refund',
                'date_bs': r.date_bs or str(r.date),
            })

        for p in reversed_payments:
            if p.id in linked_payment_ids:
                continue
            rows.append({
                'id': f'reversal-{p.id}',
                'refund_no': p.receipt_no or p.payment_no,
                'student_name': p.student.full_name if p.student else '',
                'class_name': p.student.current_class.name if p.student and p.student.current_class else '',
                'academic_year_name': p.academic_year.name if p.academic_year else '',
                'amount': p.amount,
                'reason': p.reversal_remarks or 'Receipt reversed / refunded',
                'refund_mode': p.get_payment_mode_display(),
                'source': 'Reversed Receipt',
                'date_bs': p.date_bs or str(p.date),
            })

        rows.sort(key=lambda row: str(row.get('date_bs') or ''), reverse=True)
        return Response({
            'count': len(rows),
            'next': None,
            'previous': None,
            'results': rows,
            'summary': {
                'refund_count': len(rows),
                'total_refunded': sum((r['amount'] for r in rows), Decimal('0.00')),
            },
        })
