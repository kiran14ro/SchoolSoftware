from decimal import Decimal

from django.db.models import Count, Q, Sum
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.students.models import AdmissionApplication, ClassRoom, Section, Student
from apps.fees.models import Invoice
from apps.attendance.models import Attendance, LeaveRequest
from apps.examination.models import Exam, MarksEntry, ProgressCard, Subject
from apps.hr.models import Employee, EmployeeLeave, Payslip
from apps.payments.models import Payment
from apps.library.models import LibraryIssue
from apps.transport.models import TransportAllocation
from apps.hostel.models import HostelAllocation

from .serializers import (
    PortalStudentProfileSerializer, PortalInvoiceSerializer,
    PortalAttendanceSerializer, PortalExamResultSerializer,
    PortalPaymentSerializer, PortalLibrarySerializer,
    PortalTransportSerializer, PortalHostelSerializer,
)


def get_students_for_user(user):
    """Every student linked to this portal user (a parent may have several)."""
    if user.role == 'STUDENT':
        student = Student.objects.filter(user=user).first()
        return [student] if student else []
    if user.role == 'PARENT':
        phone = (user.phone or '').strip()
        if not phone:
            return []
        return list(
            Student.objects.filter(guardian_phone=phone)
            .select_related('current_class', 'section', 'academic_year')
            .order_by('first_name')
        )
    return []


def get_student_for_user(user):
    """Backwards-compatible helper used by the older single-student endpoints."""
    students = get_students_for_user(user)
    return students[0] if students else None


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def portal_children(request):
    """Real data for the parent dashboard - replaces the old mock list."""
    if request.user.role not in ('STUDENT', 'PARENT'):
        return Response({'detail': 'Not a portal user.'}, status=status.HTTP_403_FORBIDDEN)
    serializer = PortalStudentProfileSerializer(get_students_for_user(request.user), many=True)
    return Response(serializer.data)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def portal_dashboard(request):
    """Children plus server-computed stats. Nothing is randomised in the browser."""
    if request.user.role not in ('STUDENT', 'PARENT'):
        return Response({'detail': 'Not a portal user.'}, status=status.HTTP_403_FORBIDDEN)

    children = get_students_for_user(request.user)
    today = timezone.localdate()
    present = Attendance.objects.filter(student__in=children, date=today, status='Present').count()

    pending = sum(
        (invoice.balance for invoice in Invoice.objects.filter(student__in=children).prefetch_related('items')),
        Decimal('0.00'),
    )
    paid = (Payment.objects.filter(student__in=children).aggregate(total=Sum('amount'))['total']
            or Decimal('0.00'))

    class_names = []
    for child in children:
        name = getattr(getattr(child, 'current_class', None), 'name', None)
        if name and name not in class_names:
            class_names.append(name)

    return Response({
        'children': PortalStudentProfileSerializer(children, many=True).data,
        'stats': {
            'totalChildren': len(children),
            'todayAttendance': present,
            'pendingFees': str(pending),
            'totalPayments': str(paid),
            'classNames': class_names,
        },
    })


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def portal_profile(request):
    if request.user.role not in ('STUDENT', 'PARENT'):
        return Response({'detail': 'Not a portal user.'}, status=status.HTTP_403_FORBIDDEN)
    student = get_student_for_user(request.user)
    if not student:
        return Response({'detail': 'Student not found.'}, status=status.HTTP_404_NOT_FOUND)
    serializer = PortalStudentProfileSerializer(student)
    return Response(serializer.data)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def portal_invoices(request):
    user = request.user
    if user.role not in ('STUDENT', 'PARENT'):
        return Response({'detail': 'Not a portal user.'}, status=status.HTTP_403_FORBIDDEN)
    student = get_student_for_user(user)
    if not student:
        return Response({'detail': 'Student not found.'}, status=status.HTTP_404_NOT_FOUND)
    invoices = Invoice.objects.filter(student=student).select_related('academic_year').prefetch_related('items__fee_head')
    status_filter = request.query_params.get('status')
    if status_filter:
        invoices = invoices.filter(status=status_filter)
    serializer = PortalInvoiceSerializer(invoices, many=True)
    return Response(serializer.data)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def portal_attendance(request):
    user = request.user
    if user.role not in ('STUDENT', 'PARENT'):
        return Response({'detail': 'Not a portal user.'}, status=status.HTTP_403_FORBIDDEN)
    student = get_student_for_user(user)
    if not student:
        return Response({'detail': 'Student not found.'}, status=status.HTTP_404_NOT_FOUND)
    attendance = Attendance.objects.filter(student=student).order_by('-date')[:60]
    serializer = PortalAttendanceSerializer(attendance, many=True)
    return Response(serializer.data)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def portal_exam_results(request):
    user = request.user
    if user.role not in ('STUDENT', 'PARENT'):
        return Response({'detail': 'Not a portal user.'}, status=status.HTTP_403_FORBIDDEN)
    student = get_student_for_user(user)
    if not student:
        return Response({'detail': 'Student not found.'}, status=status.HTTP_404_NOT_FOUND)
    marks = MarksEntry.objects.filter(student=student).select_related('exam', 'subject').order_by('-exam__start_date')
    serializer = PortalExamResultSerializer(marks, many=True)
    return Response(serializer.data)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def portal_progress(request):
    user = request.user
    if user.role not in ('STUDENT', 'PARENT'):
        return Response({'detail': 'Not a portal user.'}, status=status.HTTP_403_FORBIDDEN)
    student = get_student_for_user(user)
    if not student:
        return Response({'detail': 'Student not found.'}, status=status.HTTP_404_NOT_FOUND)
    progress = ProgressCard.objects.filter(student=student).select_related('exam').order_by('-exam__start_date')
    return Response([
        {
            'exam_name': p.exam.name,
            'total_marks_obtained': str(p.total_marks_obtained),
            'total_full_marks': str(p.total_full_marks),
            'percentage': str(p.percentage),
            'grade': p.grade,
            'gpa': str(p.gpa),
            'rank': p.rank,
            'remarks': p.remarks,
        }
        for p in progress
    ])


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def portal_payments(request):
    user = request.user
    if user.role not in ('STUDENT', 'PARENT'):
        return Response({'detail': 'Not a portal user.'}, status=status.HTTP_403_FORBIDDEN)
    student = get_student_for_user(user)
    if not student:
        return Response({'detail': 'Student not found.'}, status=status.HTTP_404_NOT_FOUND)
    payments = Payment.objects.filter(student=student).order_by('-date')
    serializer = PortalPaymentSerializer(payments, many=True)
    return Response(serializer.data)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def portal_library(request):
    user = request.user
    if user.role not in ('STUDENT', 'PARENT'):
        return Response({'detail': 'Not a portal user.'}, status=status.HTTP_403_FORBIDDEN)
    student = get_student_for_user(user)
    if not student:
        return Response({'detail': 'Student not found.'}, status=status.HTTP_404_NOT_FOUND)
    issues = LibraryIssue.objects.filter(member__student=student).select_related('book').order_by('-issue_date')
    serializer = PortalLibrarySerializer(issues, many=True)
    return Response(serializer.data)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def portal_transport(request):
    user = request.user
    if user.role not in ('STUDENT', 'PARENT'):
        return Response({'detail': 'Not a portal user.'}, status=status.HTTP_403_FORBIDDEN)
    student = get_student_for_user(user)
    if not student:
        return Response({'detail': 'Student not found.'}, status=status.HTTP_404_NOT_FOUND)
    allocations = TransportAllocation.objects.filter(student=student).select_related('route', 'stop', 'vehicle')
    serializer = PortalTransportSerializer(allocations, many=True)
    return Response(serializer.data)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def portal_hostel(request):
    user = request.user
    if user.role not in ('STUDENT', 'PARENT'):
        return Response({'detail': 'Not a portal user.'}, status=status.HTTP_403_FORBIDDEN)
    student = get_student_for_user(user)
    if not student:
        return Response({'detail': 'Student not found.'}, status=status.HTTP_404_NOT_FOUND)
    allocations = HostelAllocation.objects.filter(student=student).select_related('building', 'room', 'bed')
    serializer = PortalHostelSerializer(allocations, many=True)
    return Response(serializer.data)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def portal_leave_request(request):
    user = request.user
    if user.role not in ('STUDENT', 'PARENT'):
        return Response({'detail': 'Not a portal user.'}, status=status.HTTP_403_FORBIDDEN)
    student = get_student_for_user(user)
    if not student:
        return Response({'detail': 'Student not found.'}, status=status.HTTP_404_NOT_FOUND)
    data = request.data.copy()
    data['student'] = student.id
    serializer = LeaveRequestSerializer(data=data)
    if serializer.is_valid():
        serializer.save()
        return Response(serializer.data, status=status.HTTP_201_CREATED)
    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


def _payslip_rows(queryset, limit=5):
    return [
        {
            'id': p.id,
            'payslip_no': p.payslip_no,
            'month': p.month,
            'year': p.year,
            'gross_pay': str(p.gross_pay),
            'total_deductions': str(p.total_deductions),
            'net_pay': str(p.net_pay),
            'status': p.status,
            'payment_date': p.payment_date,
        }
        for p in queryset[:limit]
    ]


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def teacher_dashboard(request):
    """Everything a teacher needs on one page - scoped to their own subjects."""
    if request.user.role not in ('TEACHER', 'ADMIN'):
        return Response({'detail': 'Not a teacher.'}, status=status.HTTP_403_FORBIDDEN)

    teacher = request.user
    teacher_subjects = (teacher.teacher_subjects
                        .select_related('subject')
                        .prefetch_related('subject__class_rooms'))
    subjects = []
    class_ids = set()
    for ts in teacher_subjects:
        classes = list(ts.subject.class_rooms.all())
        class_ids.update(c.id for c in classes)
        subjects.append({
            'id': ts.subject.id,
            'name': ts.subject.name,
            'code': ts.subject.code,
            'classes': [c.name for c in classes],
            'class': ', '.join(c.name for c in classes) or '—',
        })

    today = timezone.localdate()
    students = Student.objects.filter(current_class_id__in=class_ids, is_active=True)
    marked_today = Attendance.objects.filter(marked_by=teacher, date=today, is_student=True)
    present_today = marked_today.filter(status='Present').count()
    marked_count = marked_today.count()

    employee = (Employee.objects.filter(user=teacher)
                .select_related('designation', 'department').first())
    upcoming_exams = (Exam.objects
                      .filter(start_date__gte=today)
                      .filter(Q(class_room_id__in=class_ids) | Q(class_room__isnull=True))
                      .order_by('start_date')[:5])

    return Response({
        'teacher': {
            'name': teacher.get_full_name() or teacher.username,
            'employee_code': employee.employee_code if employee else '',
            'designation': employee.designation.name if employee and employee.designation else 'Teacher',
            'department': employee.department.name if employee and employee.department else '',
            'photo': employee.photo.url if employee and employee.photo else None,
        },
        'subjects': subjects,
        'total_subjects': len(subjects),
        'total_students': students.count(),
        'total_classes': len(class_ids),
        'today_attendance': {
            'present': present_today,
            'absent': marked_count - present_today,
            'marked': marked_count,
        },
        'pending_leaves': EmployeeLeave.objects.filter(
            employee__user=teacher, status='pending').count(),
        'payslips': _payslip_rows(Payslip.objects.filter(employee__user=teacher)
                                  .order_by('-year', '-month')),
        'upcoming_exams': [
            {'id': e.id, 'name': e.name, 'start_date': e.start_date, 'end_date': e.end_date}
            for e in upcoming_exams
        ],
    })


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def teacher_payslips(request):
    """A teacher's own salary slips — never anyone else's."""
    user = request.user
    if user.role != 'TEACHER':
        return Response({'detail': 'Not a teacher.'}, status=status.HTTP_403_FORBIDDEN)

    slips = (Payslip.objects.filter(employee__user=user)
             .order_by('-year', '-month')
             .values('id', 'payslip_no', 'month', 'year', 'gross_pay',
                     'total_deductions', 'net_pay', 'status', 'payment_date'))
    return Response(list(slips))


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def teacher_students(request):
    if request.user.role not in ('TEACHER', 'ADMIN'):
        return Response({'detail': 'Not a teacher.'}, status=status.HTTP_403_FORBIDDEN)
    subject_id = request.query_params.get('subject')
    if not subject_id:
        return Response({'detail': 'Subject ID required.'}, status=status.HTTP_400_BAD_REQUEST)

    # A teacher may only inspect classes for a subject they actually teach.
    owns_subject = (request.user.role == 'ADMIN' or
                    request.user.teacher_subjects.filter(subject_id=subject_id).exists())
    if not owns_subject:
        return Response({'detail': 'You do not teach this subject.'},
                        status=status.HTTP_403_FORBIDDEN)

    try:
        subject = Subject.objects.get(id=subject_id)
    except Subject.DoesNotExist:
        return Response({'detail': 'Subject not found.'}, status=status.HTTP_404_NOT_FOUND)

    students = (Student.objects
                .filter(current_class__in=subject.class_rooms.all(), is_active=True)
                .select_related('current_class')
                .order_by('roll_no', 'first_name'))
    return Response([
        {
            'id': s.id,
            'admission_no': s.admission_no,
            'roll_no': s.roll_no,
            'full_name': s.full_name,
            'class_name': s.current_class.name if s.current_class else '',
            'photo': s.photo.url if s.photo else None,
        }
        for s in students
    ])


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def staff_dashboard(request):
    """Non-teaching staff: own employee record, attendance, leave and payslips."""
    if request.user.role not in ('STAFF', 'ADMIN'):
        return Response({'detail': 'Not a staff member.'}, status=status.HTTP_403_FORBIDDEN)

    user = request.user
    employee = (Employee.objects.filter(user=user)
                .select_related('designation', 'department', 'staff_type').first())
    if not employee:
        return Response({
            'employee': None,
            'attendance': {'today': None, 'month_present': 0, 'month_total': 0, 'percentage': 0},
            'pending_leaves': 0,
            'leaves': [],
            'payslips': [],
            'library_issues': [],
        })

    today = timezone.localdate()
    today_record = Attendance.objects.filter(teacher=employee, date=today).first()
    month_records = Attendance.objects.filter(
        teacher=employee, date__year=today.year, date__month=today.month)
    month_total = month_records.count()
    month_present = month_records.filter(status='Present').count()

    leaves = (EmployeeLeave.objects.filter(employee=employee)
              .select_related('leave_type').order_by('-created_at')[:5])
    issues = (LibraryIssue.objects
              .filter(member__employee=employee, status__in=['issued', 'overdue'])
              .select_related('book')[:5])

    return Response({
        'employee': {
            'id': employee.id,
            'employee_code': employee.employee_code,
            'name': employee.full_name,
            'designation': employee.designation.name if employee.designation else '',
            'department': employee.department.name if employee.department else '',
            'staff_type': employee.staff_type.name if employee.staff_type else '',
            'joining_date': employee.joining_date,
            'phone': employee.phone,
            'email': employee.email,
            'photo': employee.photo.url if employee.photo else None,
        },
        'attendance': {
            'today': today_record.status if today_record else None,
            'check_in': today_record.check_in if today_record else None,
            'check_out': today_record.check_out if today_record else None,
            'month_present': month_present,
            'month_total': month_total,
            'percentage': round(month_present / month_total * 100, 1) if month_total else 0,
        },
        'pending_leaves': EmployeeLeave.objects.filter(
            employee=employee, status='pending').count(),
        'leaves': [
            {
                'id': l.id,
                'leave_type': l.leave_type.name,
                'start_date': l.start_date,
                'end_date': l.end_date,
                'total_days': l.total_days,
                'status': l.status,
                'reason': l.reason,
            }
            for l in leaves
        ],
        'payslips': _payslip_rows(Payslip.objects.filter(employee=employee)
                                  .order_by('-year', '-month')),
        'library_issues': [
            {
                'id': i.id,
                'book': i.book.title,
                'issue_date': i.issue_date,
                'due_date': i.due_date,
                'status': i.status,
            }
            for i in issues
        ],
    })


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def receptionist_dashboard(request):
    """Front-desk overview: admissions, applications and today's collections."""
    if request.user.role not in ('RECEPTIONIST', 'ADMIN'):
        return Response({'detail': 'Not a receptionist.'}, status=status.HTTP_403_FORBIDDEN)

    today = timezone.localdate()
    students = Student.objects.filter(is_active=True)
    applications = AdmissionApplication.objects.all()
    today_payments = Payment.objects.filter(date=today, is_reversed=False)

    monthly_payments = Payment.objects.filter(
        date__year=today.year, date__month=today.month, is_reversed=False)

    recent_students = (students.select_related('current_class')
                       .order_by('-created_at')[:5])
    recent_applications = applications.select_related('applying_for_class')[:5]

    return Response({
        'stats': {
            'total_students': students.count(),
            'new_students_this_month': students.filter(
                admission_date__year=today.year, admission_date__month=today.month).count(),
            'pending_applications': applications.filter(
                status__in=['pending', 'reviewing']).count(),
            'applications_today': applications.filter(applied_date=today).count(),
            'today_collection': str(today_payments.aggregate(
                total=Sum('amount'))['total'] or Decimal('0.00')),
            'today_receipts': today_payments.count(),
            'month_collection': str(monthly_payments.aggregate(
                total=Sum('amount'))['total'] or Decimal('0.00')),
            'total_classes': ClassRoom.objects.count(),
            'total_sections': Section.objects.count(),
        },
        'students_by_class': list(
            students.values('current_class__name')
            .annotate(count=Count('id'))
            .order_by('-count')[:8]
        ),
        'recent_students': [
            {
                'id': s.id,
                'admission_no': s.admission_no,
                'full_name': s.full_name,
                'class_name': s.current_class.name if s.current_class else '',
                'admission_date': s.admission_date,
                'photo': s.photo.url if s.photo else None,
            }
            for s in recent_students
        ],
        'recent_applications': [
            {
                'id': a.id,
                'application_no': a.application_no,
                'full_name': f'{a.first_name} {a.last_name}'.strip(),
                'class_name': a.applying_for_class.name if a.applying_for_class else '',
                'status': a.status,
                'applied_date': a.applied_date,
            }
            for a in recent_applications
        ],
    })



from apps.attendance.serializers import LeaveRequestSerializer
