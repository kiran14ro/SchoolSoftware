from .base import BaseTool


class GetSchoolSummaryTool(BaseTool):
    name = 'get_school_summary'
    description = 'Get overall school summary. Shows total students, teachers, classes, attendance today, fee collection today, upcoming events. Use for daily summary or school overview questions.'
    parameters = {
        'type': 'object',
        'properties': {},
        'required': [],
    }
    required_roles = ['ADMIN', 'ACCOUNTANT', 'TEACHER', 'STAFF', 'PRINCIPAL']

    def execute(self, **kwargs):
        from apps.students.models import Student
        from apps.attendance.models import Attendance
        from apps.payments.models import Payment
        from apps.fees.models import Invoice
        from apps.examination.models import Exam
        from apps.accounts.models import User
        from django.db.models import Sum, Count, Q, F
        from django.utils import timezone

        total_students = Student.objects.filter(is_active=True).count()
        total_teachers = User.objects.filter(role='TEACHER', is_active=True).count()
        total_staff = User.objects.filter(role__in=['STAFF', 'ACCOUNTANT', 'LIBRARIAN', 'RECEPTIONIST'], is_active=True).count()

        today_ad = timezone.now().date()
        today_attendance = Attendance.objects.filter(created_at__date=today_ad)
        present_today = today_attendance.filter(status='Present').count()
        absent_today = today_attendance.filter(status='Absent').count()

        today_payments = Payment.objects.filter(created_at__date=today_ad, is_reversed=False)
        today_collection = today_payments.aggregate(total=Sum('amount'))['total'] or 0

        outstanding = Invoice.objects.filter(status__in=['unpaid', 'partial']).aggregate(
            total=Sum(F('items__amount') - F('items__amount_paid'))
        )['total'] or 0

        upcoming_exams = Exam.objects.filter(is_published=True, start_date_bs__gte=str(timezone.now().date())).count()

        summary = {
            'total_students': total_students,
            'total_teachers': total_teachers,
            'total_staff': total_staff,
            'present_today': present_today,
            'absent_today': absent_today,
            'attendance_rate': round((present_today / (present_today + absent_today) * 100), 1) if (present_today + absent_today) > 0 else 0,
            'today_collection': float(today_collection),
            'total_outstanding': float(outstanding),
            'upcoming_exams': upcoming_exams,
        }

        message = (
            f"School Summary:\n"
            f"- Students: {total_students} (Present today: {present_today}, Absent: {absent_today})\n"
            f"- Teachers: {total_teachers}\n"
            f"- Today's Collection: NPR {today_collection:,.0f}\n"
            f"- Outstanding Fees: NPR {outstanding:,.0f}\n"
            f"- Upcoming Exams: {upcoming_exams}"
        )
        return self.format_result(summary, message)


class GetTeacherDashboardTool(BaseTool):
    name = 'get_teacher_dashboard'
    description = 'Get teacher-specific dashboard data. Shows classes taught, pending homework submissions, students needing attention, upcoming exams. Use for teacher assistant questions.'
    parameters = {
        'type': 'object',
        'properties': {},
        'required': [],
    }
    required_roles = ['TEACHER']

    def execute(self, **kwargs):
        from apps.students.models import TeacherSubject, Student
        from apps.attendance.models import Attendance
        from apps.examination.models import MarksEntry
        from django.db.models import Count, Q
        from django.utils import timezone

        teacher_subjects = TeacherSubject.objects.filter(teacher=self.user).select_related('subject', 'academic_year')
        subjects = [ts.subject.name for ts in teacher_subjects]

        today_ad = timezone.now().date()
        today_attendance = Attendance.objects.filter(
            teacher=self.user,
            created_at__date=today_ad
        )
        present = today_attendance.filter(status='Present').count()
        absent = today_attendance.filter(status='Absent').count()
        late = today_attendance.filter(status='Late').count()

        recent_marks = MarksEntry.objects.filter(
            exam__teacher_subject__teacher=self.user
        ).select_related('student', 'subject', 'exam')[:10]

        dashboard = {
            'subjects': subjects,
            'attendance_today': {
                'present': present,
                'absent': absent,
                'late': late,
            },
            'recent_marks_entries': [
                {
                    'student': m.student.full_name if m.student else '',
                    'subject': m.subject.name if m.subject else '',
                    'exam': m.exam.name if m.exam else '',
                    'marks': float(m.total_marks or 0),
                }
                for m in recent_marks
            ],
        }

        message = (
            f"Teacher Dashboard:\n"
            f"- Subjects: {', '.join(subjects) if subjects else 'None assigned'}\n"
            f"- Today's attendance: {present} present, {absent} absent, {late} late"
        )
        return self.format_result(dashboard, message)


class GenerateReportTool(BaseTool):
    name = 'generate_report'
    description = 'Generate various school reports. Supports attendance report, fee collection report, exam performance report, student list report. Specify report type and filters.'
    parameters = {
        'type': 'object',
        'properties': {
            'report_type': {
                'type': 'string',
                'enum': ['attendance', 'fee_collection', 'exam_performance', 'student_list', 'outstanding_fees'],
                'description': 'Type of report to generate'
            },
            'class_room_id': {'type': 'integer', 'description': 'Filter by classroom'},
            'date_from': {'type': 'string', 'description': 'Start date (BS format)'},
            'date_to': {'type': 'string', 'description': 'End date (BS format)'},
            'exam_id': {'type': 'integer', 'description': 'Exam ID for performance reports'},
        },
        'required': ['report_type'],
    }
    required_roles = ['ADMIN', 'ACCOUNTANT', 'TEACHER']

    def execute(self, report_type, class_room_id=None, date_from=None, date_to=None, exam_id=None, **kwargs):
        if report_type == 'attendance':
            return self._attendance_report(class_room_id, date_from, date_to)
        elif report_type == 'fee_collection':
            return self._fee_report(date_from, date_to)
        elif report_type == 'exam_performance':
            return self._exam_report(exam_id, class_room_id)
        elif report_type == 'student_list':
            return self._student_list(class_room_id)
        elif report_type == 'outstanding_fees':
            return self._outstanding_report(class_room_id)
        else:
            return self.format_error(f'Unknown report type: {report_type}')

    def _attendance_report(self, class_room_id, date_from, date_to):
        from apps.attendance.models import Attendance
        from django.db.models import Count, Q
        qs = Attendance.objects.all()
        if class_room_id:
            qs = qs.filter(student__current_class_id=class_room_id)
        if date_from:
            qs = qs.filter(date_bs__gte=date_from)
        if date_to:
            qs = qs.filter(date_bs__lte=date_to)
        stats = qs.aggregate(
            total=Count('id'),
            present=Count('id', filter=Q(status='Present')),
            absent=Count('id', filter=Q(status='Absent')),
            late=Count('id', filter=Q(status='Late')),
        )
        return self.format_result({
            'report_type': 'attendance',
            'total_records': stats['total'] or 0,
            'present': stats['present'] or 0,
            'absent': stats['absent'] or 0,
            'late': stats['late'] or 0,
            'attendance_rate': round((stats['present'] or 0) / (stats['total'] or 1) * 100, 1),
        }, 'Attendance report generated')

    def _fee_report(self, date_from, date_to):
        from apps.payments.models import Payment
        from django.db.models import Sum, Count
        qs = Payment.objects.all()
        if date_from:
            qs = qs.filter(date_bs__gte=date_from)
        if date_to:
            qs = qs.filter(date_bs__lte=date_to)
        stats = qs.aggregate(total=Sum('amount'), count=Count('id'))
        return self.format_result({
            'report_type': 'fee_collection',
            'total_collected': float(stats['total'] or 0),
            'total_payments': stats['count'] or 0,
        }, 'Fee collection report generated')

    def _exam_report(self, exam_id, class_room_id):
        if not exam_id:
            return self.format_error('exam_id required for exam performance report')
        return GetClassPerformanceTool(user=self.user).execute(exam_id=exam_id, class_room_id=class_room_id)

    def _student_list(self, class_room_id):
        return GetStudentsTool(user=self.user).execute(class_room_id=class_room_id, limit=50)

    def _outstanding_report(self, class_room_id):
        return GetOutstandingFeesTool(user=self.user).execute(class_room_id=class_room_id)
