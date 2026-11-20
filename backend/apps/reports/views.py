from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.decorators import action
from django.db.models import Sum, Q, F, DecimalField, Count, Max, Value
from django.db.models.functions import Coalesce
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


CLASS_SORT_ORDER = ['PG','Nursery','LKG','UKG','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten']


class OutstandingReportView(APIView):
    def get(self, request):
        academic_year_id = request.query_params.get('academic_year')
        class_room_id = request.query_params.get('class_room')
        student_id = request.query_params.get('student_id')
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
        academic_year_id = request.query_params.get('academic_year')
        class_room_id = request.query_params.get('class_room')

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
        class_room_id = request.query_params.get('class_room')
        student_id = request.query_params.get('student_id')
        section = request.query_params.get('section')
        academic_year_id = request.query_params.get('academic_year')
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
        academic_year_id = request.query_params.get('academic_year')
        student_id = request.query_params.get('student_id')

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
            count=Count('items__id'),
        ).order_by('-total')

        monthly_summary = invoices.values('student_id', 'academic_year_id').annotate(
            total_amount=Coalesce(Sum('items__amount'), Decimal('0'), output_field=DecimalField()),
            total_discount=Coalesce(Sum('items__discount'), Decimal('0'), output_field=DecimalField()),
            total_fine=Coalesce(Sum('items__fine'), Decimal('0'), output_field=DecimalField()),
            total_collected=Coalesce(Sum('amount_paid'), Decimal('0'), output_field=DecimalField()),
        ).annotate(
            total_due=F('total_amount') - F('total_discount') + F('total_fine') - F('total_collected')
        )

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
        today_payments = Payment.objects.filter(date=today, is_reversed=False)
        if current_year:
            today_payments = today_payments.filter(academic_year=current_year)
        today_collection = today_payments.aggregate(
            total=Coalesce(Sum('amount'), Decimal('0'), output_field=DecimalField())
        )['total']
        today_refunds = Refund.objects.filter(date=today)
        if current_year:
            today_refunds = today_refunds.filter(invoice__academic_year=current_year)
        today_collection = Decimal(today_collection) - today_refunds.aggregate(
            total=Coalesce(Sum('amount'), Decimal('0'), output_field=DecimalField())
        )['total']

        monthly_payments = Payment.objects.filter(
            date__year=today.year, date__month=today.month, is_reversed=False
        )
        if current_year:
            monthly_payments = monthly_payments.filter(academic_year=current_year)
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

        recent_payments = Payment.objects.filter(is_reversed=False).select_related('student', 'academic_year')
        if current_year:
            recent_payments = recent_payments.filter(academic_year=current_year)
        recent_payments = recent_payments.order_by('-created_at')[:10]
        recent_payments_data = [{
            'payment_no': p.payment_no,
            'student_name': p.student.full_name if p.student else '',
            'amount': Decimal(p.amount or 0),
            'date': p.date,
            'mode': p.payment_mode,
        } for p in recent_payments]

        income_expense_data = []
        payment_months = Payment.objects.filter(date__year=today.year, is_reversed=False)
        if current_year:
            payment_months = payment_months.filter(academic_year=current_year)
        payment_months = payment_months.values('date__month').annotate(
            total=Coalesce(Sum('amount'), Decimal('0'), output_field=DecimalField())
        )
        expense_months = Expense.objects.filter(date__year=today.year)
        if current_year:
            expense_months = expense_months.filter(academic_year=current_year)
        expense_months = expense_months.values('date__month').annotate(
            total=Coalesce(Sum('amount'), Decimal('0'), output_field=DecimalField())
        )
        payment_map = {row['date__month']: Decimal(row['total']) for row in payment_months}
        expense_map = {row['date__month']: Decimal(row['total']) for row in expense_months}
        for i, month_name in enumerate(NEPAL_MONTHS, start=1):
            income_expense_data.append({
                'month': month_name,
                'income': payment_map.get(i, Decimal('0.00')),
                'expense': expense_map.get(i, Decimal('0.00')),
            })

        cash_account = ChartOfAccount.objects.filter(name='Cash in Hand').first()
        cash_opening = Decimal(cash_account.opening_balance or 0) if cash_account else Decimal('0.00')
        cash_income = Decimal(Payment.objects.filter(
            payment_mode='cash', academic_year=current_year, is_reversed=False
        ).aggregate(t=Coalesce(Sum('amount'), Decimal('0'), output_field=DecimalField()))['t']) if current_year else Decimal('0.00')
        cash_expense = Decimal(Expense.objects.filter(
            payment_mode='cash', academic_year=current_year
        ).aggregate(t=Coalesce(Sum('amount'), Decimal('0'), output_field=DecimalField()))['t']) if current_year else Decimal('0.00')
        cash_balance = cash_opening + cash_income - cash_expense

        bank_balance = BankAccount.objects.filter(is_active=True).aggregate(
            total=Coalesce(Sum('current_balance'), Decimal('0'), output_field=DecimalField())
        )['total']

        # Session expense total, so the dashboard doesn't have to download every
        # expense row just to sum it in the browser.
        expenses_qs = Expense.objects.all()
        if current_year:
            expenses_qs = expenses_qs.filter(academic_year=current_year)
        total_expenses = expenses_qs.aggregate(
            total=Coalesce(Sum('amount'), Decimal('0'), output_field=DecimalField())
        )['total']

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

        total_paid = Payment.objects.filter(academic_year=current_year, is_reversed=False).aggregate(
            total=Coalesce(Sum('amount'), Decimal('0'), output_field=DecimalField())
        )['total'] if current_year else Decimal('0')

        total_due = invoices_qs.exclude(status='paid').aggregate(
            total=Coalesce(Sum('items__amount') - Sum('amount_paid'), Decimal('0'), output_field=DecimalField())
        )['total']

        total_expenses = Expense.objects.filter(academic_year=current_year).aggregate(
            total=Coalesce(Sum('amount'), Decimal('0'), output_field=DecimalField())
        )['total'] if current_year else Decimal('0')

        # Reversed (deleted/void) payments must never inflate collections.
        today_payments = Payment.objects.filter(date=today, is_reversed=False)
        if current_year:
            today_payments = today_payments.filter(academic_year=current_year)
        today_collection = today_payments.aggregate(
            total=Coalesce(Sum('amount'), Decimal('0'), output_field=DecimalField())
        )['total']
        today_refunds = Refund.objects.filter(date=today)
        if current_year:
            today_refunds = today_refunds.filter(invoice__academic_year=current_year)
        today_collection = Decimal(today_collection) - today_refunds.aggregate(
            total=Coalesce(Sum('amount'), Decimal('0'), output_field=DecimalField())
        )['total']

        today_expenses = Expense.objects.filter(date=today)
        if current_year:
            today_expenses = today_expenses.filter(academic_year=current_year)
        today_expenses = today_expenses.aggregate(
            total=Coalesce(Sum('amount'), Decimal('0'), output_field=DecimalField())
        )['total']

        total_bank_balance = BankAccount.objects.filter(is_active=True).aggregate(
            total=Coalesce(Sum('current_balance'), Decimal('0'), output_field=DecimalField())
        )['total']

        cash_account = ChartOfAccount.objects.filter(name='Cash in Hand').first()
        cash_opening = Decimal(cash_account.opening_balance or 0) if cash_account else Decimal('0.00')
        cash_income = Decimal(Payment.objects.filter(
            payment_mode='cash', academic_year=current_year, is_reversed=False
        ).aggregate(t=Coalesce(Sum('amount'), Decimal('0'), output_field=DecimalField()))['t']) if current_year else Decimal('0.00')
        cash_expense = Decimal(Expense.objects.filter(
            payment_mode='cash', academic_year=current_year
        ).aggregate(t=Coalesce(Sum('amount'), Decimal('0'), output_field=DecimalField()))['t']) if current_year else Decimal('0.00')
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

        recent_payments = Payment.objects.filter(is_reversed=False).select_related('student', 'academic_year')
        if current_year:
            recent_payments = recent_payments.filter(academic_year=current_year)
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
            Expense.objects.filter(academic_year=current_year).values('category').annotate(
                total=Coalesce(Sum('amount'), Decimal('0'), output_field=DecimalField())
            ).order_by('-total')[:10]
        ) if current_year else []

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
            'students_per_class': students_per_class,
            'expense_categories': [{'name': e['category'] or 'Other', 'amount': Decimal(e['total'])} for e in expense_categories],
            'students': students_data,
        })


class CarryForwardDuesReportView(APIView):
    def get(self, request):
        to_academic_year_id = request.query_params.get('to_academic_year')
        from_academic_year_id = request.query_params.get('from_academic_year')
        student_id = request.query_params.get('student_id')
        class_room_id = request.query_params.get('class_room')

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
        academic_year_id = request.query_params.get('academic_year')
        class_room_id = request.query_params.get('class_room')
        student_id = request.query_params.get('student_id')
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
            student_fines[sid]['items'].append({
                'invoice_id': inv.id,
                'invoice_no': inv.invoice_no,
                'fee_head': item.fee_head.name if item.fee_head else '',
                'month': item.month,
                'fine': fine_amount,
                'fine_paid': Decimal(item.amount_paid or 0),  # amount_paid on the item
            })
            student_fines[sid]['total_fine'] += fine_amount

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

        return Response({
            'results': result,
            'summary': {
                'total_students': len(result),
                'total_fine': total_fine,
            },
            'sections': sections,
        })


class AppliedFinesSummaryView(APIView):
    """Summary of fines by fee head."""
    def get(self, request):
        academic_year_id = request.query_params.get('academic_year')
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
