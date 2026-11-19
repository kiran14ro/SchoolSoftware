from decimal import Decimal

from django.db.models import Sum
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.students.models import Student
from apps.fees.models import Invoice
from apps.attendance.models import Attendance, LeaveRequest
from apps.examination.models import MarksEntry, ProgressCard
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


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def teacher_dashboard(request):
    if request.user.role != 'TEACHER':
        return Response({'detail': 'Not a teacher.'}, status=status.HTTP_403_FORBIDDEN)
    teacher = request.user
    teacher_subjects = teacher.teacher_subjects.select_related('subject', 'subject__class_room').all()
    return Response({
        'subjects': [{'id': ts.subject.id, 'name': ts.subject.name, 'class': ts.subject.class_room.name} for ts in teacher_subjects],
        'total_subjects': teacher_subjects.count(),
    })


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def teacher_payslips(request):
    """A teacher's own salary slips — never anyone else's."""
    user = request.user
    if user.role != 'TEACHER':
        return Response({'detail': 'Not a teacher.'}, status=status.HTTP_403_FORBIDDEN)
    from apps.hr.models import Payslip

    slips = (Payslip.objects.filter(employee__user=user)
             .order_by('-year', '-month')
             .values('id', 'payslip_no', 'month', 'year', 'gross_pay',
                     'total_deductions', 'net_pay', 'status', 'payment_date'))
    return Response(list(slips))


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def teacher_students(request):
    if request.user.role != 'TEACHER':
        return Response({'detail': 'Not a teacher.'}, status=status.HTTP_403_FORBIDDEN)
    subject_id = request.query_params.get('subject')
    if not subject_id:
        return Response({'detail': 'Subject ID required.'}, status=status.HTTP_400_BAD_REQUEST)
    from apps.examination.models import Subject
    try:
        subject = Subject.objects.get(id=subject_id)
    except Subject.DoesNotExist:
        return Response({'detail': 'Subject not found.'}, status=status.HTTP_404_NOT_FOUND)
    students = Student.objects.filter(current_class=subject.class_room).order_by('roll_no')
    return Response([
        {'id': s.id, 'admission_no': s.admission_no, 'roll_no': s.roll_no, 'full_name': s.full_name, 'photo': s.photo.url if s.photo else None}
        for s in students
    ])


from apps.attendance.serializers import LeaveRequestSerializer
