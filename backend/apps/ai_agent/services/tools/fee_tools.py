from django.db.models import Q
from .base import BaseTool


class GetFeeSummaryTool(BaseTool):
    name = 'get_fee_summary'
    description = 'Get fee collection summary. Shows total fee, paid, due amounts. Can filter by class, student, or date range. Useful for financial overview questions.'
    parameters = {
        'type': 'object',
        'properties': {
            'student_id': {'type': 'integer', 'description': 'Filter by specific student'},
            'class_room_id': {'type': 'integer', 'description': 'Filter by classroom'},
            'academic_year_id': {'type': 'integer', 'description': 'Filter by academic year'},
        },
        'required': [],
    }
    required_roles = ['ADMIN', 'ACCOUNTANT', 'TEACHER', 'STUDENT', 'PARENT']

    def execute(self, student_id=None, class_room_id=None, academic_year_id=None, **kwargs):
        from apps.fees.models import Invoice, InvoiceItem
        from apps.students.models import Student
        from django.db.models import Sum, Count, Q

        if self.user and self.user.role == 'STUDENT':
            try:
                student = Student.objects.get(user=self.user)
                student_id = student.id
            except Student.DoesNotExist:
                return self.format_error('Student profile not found')

        if self.user and self.user.role == 'PARENT':
            children = Student.objects.filter(
                Q(father_phone=self.user.phone) | Q(mother_phone=self.user.phone)
            )
            if not children.exists():
                return self.format_error('No children linked')
            if not student_id:
                student_id = children.first().id

        invoices = Invoice.objects.all()
        if student_id:
            invoices = invoices.filter(student_id=student_id)
        if class_room_id:
            invoices = invoices.filter(student__current_class_id=class_room_id)
        if academic_year_id:
            invoices = invoices.filter(academic_year_id=academic_year_id)

        stats = invoices.aggregate(
            total_invoices=Count('id'),
            total_amount=Sum('items__amount'),
            total_paid=Sum('items__amount_paid'),
        )

        total_amount = stats['total_amount'] or 0
        total_paid = stats['total_paid'] or 0
        total_due = total_amount - total_paid

        status_counts = {}
        for status in ['unpaid', 'partial', 'paid']:
            status_counts[status] = invoices.filter(status=status).count()

        summary = {
            'total_invoices': stats['total_invoices'] or 0,
            'total_amount': float(total_amount),
            'total_paid': float(total_paid),
            'total_due': float(total_due),
            'collection_rate': round((total_paid / total_amount * 100), 1) if total_amount > 0 else 0,
            'status_breakdown': status_counts,
        }

        message = f"Fee Summary: Total NPR {total_amount:,.0f}, Paid NPR {total_paid:,.0f}, Due NPR {total_due:,.0f}"
        return self.format_result(summary, message)


class GetOutstandingFeesTool(BaseTool):
    name = 'get_outstanding_fees'
    description = 'Get list of students with outstanding/pending fees. Shows each student name, class, and amount due. Useful for fee collection follow-up.'
    parameters = {
        'type': 'object',
        'properties': {
            'class_room_id': {'type': 'integer', 'description': 'Filter by classroom'},
            'min_amount': {'type': 'number', 'description': 'Minimum due amount'},
            'limit': {'type': 'integer', 'description': 'Max results (default 30)'},
        },
        'required': [],
    }
    required_roles = ['ADMIN', 'ACCOUNTANT']

    def execute(self, class_room_id=None, min_amount=0, limit=30, **kwargs):
        from apps.fees.models import Invoice
        from django.db.models import Sum, F

        invoices = Invoice.objects.filter(status__in=['unpaid', 'partial']).select_related('student', 'student__current_class', 'student__section')

        if class_room_id:
            invoices = invoices.filter(student__current_class_id=class_room_id)

        student_dues = invoices.values(
            'student_id', 'student__first_name', 'student__middle_name', 'student__last_name',
            'student__admission_no',
            'student__current_class__name', 'student__section__name'
        ).annotate(
            total_due=Sum(F('items__amount') - F('items__amount_paid'))
        ).filter(total_due__gt=min_amount).order_by('-total_due')[:limit]

        results = []
        for d in student_dues:
            parts = [d.get('student__first_name', ''), d.get('student__middle_name', ''), d.get('student__last_name', '')]
            full_name = ' '.join(p for p in parts if p).strip()
            results.append({
                'student_id': d['student_id'],
                'student_name': full_name,
                'admission_no': d['student__admission_no'],
                'class_name': d['student__current_class__name'] or '',
                'section_name': d['student__section__name'] or '',
                'total_due': float(d['total_due']),
            })

        total_outstanding = sum(r['total_due'] for r in results)
        return self.format_result(results, f'{len(results)} students with outstanding fees totaling NPR {total_outstanding:,.0f}')


class GetCollectionTodayTool(BaseTool):
    name = 'get_collection_today'
    description = 'Get today fee collection summary. Shows payments received today including total amount, number of payments, and breakdown by payment mode. Use when asked about today collection.'
    parameters = {
        'type': 'object',
        'properties': {},
        'required': [],
    }
    required_roles = ['ADMIN', 'ACCOUNTANT']

    def execute(self, **kwargs):
        from apps.payments.models import Payment
        from django.db.models import Sum, Count
        from django.utils import timezone

        today = timezone.now().date()
        today_payments = Payment.objects.filter(date_bs__isnull=False)

        from django.utils import timezone as tz
        today_ad = tz.now().date()
        today_payments = Payment.objects.filter(created_at__date=today_ad, is_reversed=False)

        stats = today_payments.aggregate(
            count=Count('id'),
            total=Sum('amount'),
        )

        mode_breakdown = today_payments.values('payment_mode').annotate(
            total=Sum('amount'),
            count=Count('id')
        )

        modes = {m['payment_mode']: {'total': float(m['total'] or 0), 'count': m['count']} for m in mode_breakdown}

        summary = {
            'date': str(today_ad),
            'total_collected': float(stats['total'] or 0),
            'total_payments': stats['count'] or 0,
            'payment_modes': modes,
        }

        message = f"Today's collection: NPR {summary['total_collected']:,.0f} from {summary['total_payments']} payments"
        return self.format_result(summary, message)


class GetMonthlyCollectionTool(BaseTool):
    name = 'get_monthly_collection'
    description = 'Get monthly fee collection comparison. Shows collection for current month vs previous month. Useful for trends and analysis.'
    parameters = {
        'type': 'object',
        'properties': {
            'month': {'type': 'string', 'description': 'BS month in YYYY-MM format'},
        },
        'required': [],
    }
    required_roles = ['ADMIN', 'ACCOUNTANT']

    def execute(self, month=None, **kwargs):
        from apps.payments.models import Payment
        from django.db.models import Sum, Count

        if not month:
            from nepali_date_converter import NepaliDate
            try:
                now = NepaliDate.now()
                month = f"{now.year}-{now.month:02d}"
            except:
                return self.format_error('Could not determine current BS month')

        payments = Payment.objects.filter(date_bs__startswith=month, is_reversed=False)
        stats = payments.aggregate(total=Sum('amount'), count=Count('id'))

        parts = month.split('-')
        year, mon = int(parts[0]), int(parts[1])
        if mon == 1:
            prev_month = f"{year-1}-12"
        else:
            prev_month = f"{year}-{mon-1:02d}"
        prev_payments = Payment.objects.filter(date_bs__startswith=prev_month, is_reversed=False)
        prev_stats = prev_payments.aggregate(total=Sum('amount'), count=Count('id'))

        current_total = float(stats['total'] or 0)
        prev_total = float(prev_stats['total'] or 0)
        change_pct = round(((current_total - prev_total) / prev_total * 100), 1) if prev_total > 0 else 0

        summary = {
            'current_month': month,
            'previous_month': prev_month,
            'current_total': current_total,
            'previous_total': prev_total,
            'change_percentage': change_pct,
            'current_payments': stats['count'] or 0,
            'previous_payments': prev_stats['count'] or 0,
            'trend': 'increasing' if change_pct > 0 else 'decreasing' if change_pct < 0 else 'stable',
        }

        message = f"Collection for {month}: NPR {current_total:,.0f} ({'+' if change_pct > 0 else ''}{change_pct}% vs previous month)"
        return self.format_result(summary, message)
