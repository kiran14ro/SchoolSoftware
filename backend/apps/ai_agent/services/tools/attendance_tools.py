from django.db.models import Q
from .base import BaseTool


class GetAttendanceTool(BaseTool):
    name = 'get_attendance'
    description = 'Get attendance records. Can filter by student, class, date range, and status. Returns attendance status (Present/Absent/Late/Leave/Holiday) for each record.'
    parameters = {
        'type': 'object',
        'properties': {
            'student_id': {'type': 'integer', 'description': 'Filter by student ID'},
            'class_room_id': {'type': 'integer', 'description': 'Filter by classroom ID'},
            'date_bs': {'type': 'string', 'description': 'Filter by specific BS date (YYYY-MM-DD)'},
            'date_from': {'type': 'string', 'description': 'Start date in BS format'},
            'date_to': {'type': 'string', 'description': 'End date in BS format'},
            'status': {'type': 'string', 'enum': ['Present', 'Absent', 'Late', 'Leave', 'Holiday'], 'description': 'Filter by status'},
            'limit': {'type': 'integer', 'description': 'Max records (default 50)'},
        },
        'required': [],
    }
    required_roles = ['ADMIN', 'ACCOUNTANT', 'TEACHER', 'STAFF', 'STUDENT', 'PARENT']

    def execute(self, student_id=None, class_room_id=None, date_bs=None, date_from=None, date_to=None, status=None, limit=50, **kwargs):
        from apps.attendance.models import Attendance
        from apps.students.models import Student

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
            if student_id:
                if student_id not in children.values_list('id', flat=True):
                    return self.format_error('Access denied')
            else:
                child_ids = list(children.values_list('id', flat=True))
                if not child_ids:
                    return self.format_error('No children linked')
                student_id = child_ids[0]

        qs = Attendance.objects.select_related('student', 'teacher').all()
        if student_id:
            qs = qs.filter(student_id=student_id)
        if class_room_id:
            qs = qs.filter(student__current_class_id=class_room_id)
        if date_bs:
            qs = qs.filter(date_bs=date_bs)
        if date_from:
            qs = qs.filter(date_bs__gte=date_from)
        if date_to:
            qs = qs.filter(date_bs__lte=date_to)
        if status:
            qs = qs.filter(status=status)

        records = qs.order_by('-date_bs')[:limit]
        results = []
        for r in records:
            results.append({
                'student_name': r.student.full_name if r.student else '',
                'date_bs': r.date_bs or '',
                'status': r.status,
                'check_in': str(r.check_in) if r.check_in else '',
                'check_out': str(r.check_out) if r.check_out else '',
            })
        return self.format_result(results, f'Found {len(results)} attendance records')


class GetAttendanceSummaryTool(BaseTool):
    name = 'get_attendance_summary'
    description = 'Get attendance summary for a student or class. Shows total present, absent, late, leave days and percentage. Useful for checking attendance trends.'
    parameters = {
        'type': 'object',
        'properties': {
            'student_id': {'type': 'integer', 'description': 'Student ID for individual summary'},
            'class_room_id': {'type': 'integer', 'description': 'Classroom ID for class summary'},
            'month': {'type': 'string', 'description': 'BS month (YYYY-MM) for monthly summary'},
        },
        'required': [],
    }
    required_roles = ['ADMIN', 'ACCOUNTANT', 'TEACHER', 'STAFF', 'STUDENT', 'PARENT']

    def execute(self, student_id=None, class_room_id=None, month=None, **kwargs):
        from apps.attendance.models import Attendance
        from apps.students.models import Student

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

        qs = Attendance.objects.all()
        if student_id:
            qs = qs.filter(student_id=student_id)
        if class_room_id:
            qs = qs.filter(student__current_class_id=class_room_id)
        if month:
            qs = qs.filter(date_bs__startswith=month)

        from django.db.models import Count, Q
        stats = qs.aggregate(
            total=Count('id'),
            present=Count('id', filter=Q(status='Present')),
            absent=Count('id', filter=Q(status='Absent')),
            late=Count('id', filter=Q(status='Late')),
            leave=Count('id', filter=Q(status='Leave')),
            holiday=Count('id', filter=Q(status='Holiday')),
        )

        total = stats['total'] or 0
        present = stats['present'] or 0
        attendance_pct = round((present / total * 100), 1) if total > 0 else 0

        summary = {
            'student_id': student_id,
            'class_room_id': class_room_id,
            'month': month or 'All time',
            'total_days': total,
            'present': present,
            'absent': stats['absent'] or 0,
            'late': stats['late'] or 0,
            'leave': stats['leave'] or 0,
            'holiday': stats['holiday'] or 0,
            'attendance_percentage': attendance_pct,
            'status': 'Good' if attendance_pct >= 75 else 'Warning' if attendance_pct >= 60 else 'Critical',
        }

        message = f"Attendance: {attendance_pct}% ({present}/{total} days present)"
        if attendance_pct < 75:
            message += " - WARNING: Below 75% threshold"
        return self.format_result(summary, message)


class GetLowAttendanceStudentsTool(BaseTool):
    name = 'get_low_attendance_students'
    description = 'Find students with attendance below a given threshold. Useful for identifying at-risk students. Returns list of students with their attendance percentage.'
    parameters = {
        'type': 'object',
        'properties': {
            'class_room_id': {'type': 'integer', 'description': 'Filter by classroom ID'},
            'threshold': {'type': 'number', 'description': 'Attendance percentage threshold (default 75)'},
            'month': {'type': 'string', 'description': 'BS month (YYYY-MM)'},
        },
        'required': [],
    }
    required_roles = ['ADMIN', 'TEACHER', 'STAFF']

    def execute(self, class_room_id=None, threshold=75, month=None, **kwargs):
        from apps.attendance.models import Attendance
        from apps.students.models import Student
        from django.db.models import Count, Q

        qs = Student.objects.filter(is_active=True).select_related('current_class', 'section')
        if class_room_id:
            qs = qs.filter(current_class_id=class_room_id)

        low_attendance = []
        for student in qs:
            att_qs = Attendance.objects.filter(student=student)
            if month:
                att_qs = att_qs.filter(date_bs__startswith=month)
            stats = att_qs.aggregate(
                total=Count('id'),
                present=Count('id', filter=Q(status='Present')),
            )
            total = stats['total'] or 0
            if total < 5:
                continue
            present = stats['present'] or 0
            pct = round((present / total * 100), 1)
            if pct < threshold:
                low_attendance.append({
                    'student_id': student.id,
                    'full_name': student.full_name,
                    'admission_no': student.admission_no,
                    'class_name': student.current_class.name if student.current_class else '',
                    'section_name': student.section.name if student.section else '',
                    'total_days': total,
                    'present': present,
                    'absent': total - present,
                    'attendance_pct': pct,
                })

        low_attendance.sort(key=lambda x: x['attendance_pct'])
        return self.format_result(low_attendance, f'Found {len(low_attendance)} students below {threshold}% attendance')
