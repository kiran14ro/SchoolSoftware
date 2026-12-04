from rest_framework import serializers
from apps.students.models import Student
from apps.fees.models import Invoice, InvoiceItem
from apps.attendance.models import Attendance, LeaveRequest
from apps.examination.models import Exam, MarksEntry, ProgressCard
from apps.payments.models import Payment, PaymentItem
from apps.library.models import LibraryIssue
from apps.transport.models import TransportAllocation
from apps.hostel.models import HostelAllocation
from config.serializers import NullSafeRelatedFieldsMixin


class PortalStudentProfileSerializer(NullSafeRelatedFieldsMixin, serializers.ModelSerializer):
    current_class_name = serializers.CharField(source='current_class.name', read_only=True)
    section_name = serializers.CharField(source='section.name', read_only=True)
    academic_year_name = serializers.CharField(source='academic_year.name', read_only=True)

    class Meta:
        model = Student
        fields = [
            'id', 'admission_no', 'roll_no', 'first_name', 'middle_name',
            'last_name', 'full_name', 'date_of_birth', 'gender', 'blood_group',
            'phone', 'email', 'address', 'photo',
            'current_class_name', 'section_name', 'academic_year_name',
            'father_name', 'mother_name', 'guardian_name', 'guardian_phone',
            'is_bus_holder', 'is_scholarship',
        ]


class PortalInvoiceSerializer(serializers.ModelSerializer):
    items = serializers.SerializerMethodField()
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    # Invoice has `total_amount`/`net_amount` properties, not `total`/`grand_total`
    # columns. Keep the old names as read-only aliases so existing portal clients
    # do not break while the serializer actually instantiates.
    total = serializers.DecimalField(source='total_amount', read_only=True, max_digits=12, decimal_places=2)
    grand_total = serializers.DecimalField(source='net_amount', read_only=True, max_digits=12, decimal_places=2)

    class Meta:
        model = Invoice
        fields = [
            'id', 'invoice_no', 'issue_date', 'due_date', 'status',
            'status_display', 'total', 'discount', 'fine', 'grand_total',
            'amount_paid', 'balance', 'is_paid', 'items',
        ]

    def get_items(self, obj):
        return [{'fee_head': i.fee_head.name, 'amount': str(i.amount), 'month': i.month} for i in obj.items.all()]


class PortalAttendanceSerializer(serializers.ModelSerializer):
    class Meta:
        model = Attendance
        fields = ['id', 'date', 'status', 'check_in', 'check_out', 'remarks']


class PortalExamResultSerializer(serializers.ModelSerializer):
    exam_name = serializers.CharField(source='exam.name', read_only=True)
    subject_name = serializers.CharField(source='subject.name', read_only=True)

    class Meta:
        model = MarksEntry
        fields = [
            'id', 'exam_name', 'subject_name', 'theory_marks',
            'practical_marks', 'total_marks', 'grade', 'grade_point',
        ]


class PortalPaymentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Payment
        fields = ['id', 'payment_no', 'date', 'amount', 'payment_mode', 'transaction_id', 'created_at']


class PortalLibrarySerializer(serializers.ModelSerializer):
    book_title = serializers.CharField(source='book.title', read_only=True)
    book_isbn = serializers.CharField(source='book.isbn', read_only=True)

    class Meta:
        model = LibraryIssue
        fields = ['id', 'book_title', 'book_isbn', 'issue_date', 'due_date', 'return_date', 'status']


class PortalTransportSerializer(NullSafeRelatedFieldsMixin, serializers.ModelSerializer):
    route_name = serializers.CharField(source='route.name', read_only=True)
    stop_name = serializers.CharField(source='stop.name', read_only=True)
    vehicle_no = serializers.CharField(source='vehicle.vehicle_no', read_only=True)

    class Meta:
        model = TransportAllocation
        fields = ['id', 'route_name', 'stop_name', 'vehicle_no', 'is_active']


class PortalHostelSerializer(serializers.ModelSerializer):
    building_name = serializers.CharField(source='building.name', read_only=True)
    room_no = serializers.CharField(source='room.room_no', read_only=True)
    bed_no = serializers.CharField(source='bed.bed_no', read_only=True)

    class Meta:
        model = HostelAllocation
        fields = ['id', 'building_name', 'room_no', 'bed_no', 'start_date', 'end_date', 'rent_amount', 'is_active']
