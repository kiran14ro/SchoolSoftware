"""
Tests for FeeStructure model and serializers
Academic Year: 2083/2084 - Enhanced Fee Structure
"""
from django.core.exceptions import ValidationError
from django.db.utils import IntegrityError
from django.test import TestCase
from django.utils import timezone
from decimal import Decimal
from unittest.mock import Mock

from apps.fees.models import FeeHead, FeeStructure
from apps.students.models import ClassRoom, AcademicYear
from apps.fees.serializers import (
    FeeHeadSerializer, ClassRoomSerializer, AcademicYearSerializer,
    FeeStructureSerializer, FeeStructureListSerializer
)


class AcademicYearManagerTests(TestCase):
    """Test cases for AcademicYear model"""

    def setUp(self):
        self.academic_year_data = {
            'name': '2083/2084',
            'start_date': '2024-04-01',
            'end_date': '2025-03-31',
            'is_current': True,
            'fiscal_year': '2084'
        }

    def test_create_academic_year(self):
        """Test creating an academic year"""
        academic_year = AcademicYear.objects.create(**self.academic_year_data)
        self.assertEqual(academic_year.name, '2083/2084')
        self.assertTrue(academic_year.is_current)

    def test_academic_year_string_representation(self):
        """Test academic year string representation"""
        academic_year = AcademicYear.objects.create(**self.academic_year_data)
        self.assertEqual(str(academic_year), '2083/2084')

    def test_academic_year_validation(self):
        """The name is read as a year by the receipt numbering, so it has to
        look like one."""
        academic_year = AcademicYear(name='invalid', start_date='2024-01-01',
                                     end_date='2024-12-31')
        with self.assertRaises(ValidationError):
            academic_year.full_clean()

    def test_a_dashed_session_name_is_accepted(self):
        """`2081-2082` is already in use alongside `2081/2082`."""
        academic_year = AcademicYear(name='2081-2082', start_date='2025-04-01',
                                     end_date='2026-03-31')
        academic_year.full_clean()  # must not raise

    def test_a_bare_year_is_accepted(self):
        AcademicYear(name='2083', start_date='2026-04-01',
                     end_date='2027-04-13').full_clean()

    def test_only_one_session_is_current(self):
        """Two current sessions makes every "this year's fees" query ambiguous."""
        first = AcademicYear.objects.create(
            name='2083/2084', start_date='2026-04-01', end_date='2027-04-13',
            is_current=True)
        second = AcademicYear.objects.create(
            name='2084/2085', start_date='2027-04-14', end_date='2028-04-12',
            is_current=True)

        first.refresh_from_db()
        second.refresh_from_db()
        self.assertFalse(first.is_current)
        self.assertTrue(second.is_current)
        self.assertEqual(
            AcademicYear.objects.filter(is_current=True).count(), 1)


class FeeHeadTests(TestCase):
    """Test cases for FeeHead model"""

    def setUp(self):
        self.fee_head_data = {
            'name': 'Exam Fee',
            'code': 'EXAM01',
            # `condition` is what the fee is for, `frequency` is how often it is
            # collected. The older `category` / `is_mandatory` / `description`
            # trio these tests used is gone from the model.
            'condition': 'exam',
            'frequency': 'one_time',
            'is_active': True,
        }

    def test_create_fee_head(self):
        """Test creating a fee head"""
        fee_head = FeeHead.objects.create(**self.fee_head_data)
        self.assertEqual(fee_head.name, 'Exam Fee')
        self.assertEqual(fee_head.code, 'EXAM01')
        # `condition` is what the fee is for, `frequency` how often it is
        # collected. Together they replaced the older category/is_mandatory pair.
        self.assertEqual(fee_head.condition, 'exam')
        self.assertEqual(fee_head.frequency, 'one_time')
        self.assertTrue(fee_head.is_active)

    def test_fee_head_string_representation(self):
        """Test fee head string representation"""
        fee_head = FeeHead.objects.create(**self.fee_head_data)
        self.assertEqual(str(fee_head), 'Exam Fee (EXAM01)')

    def test_fee_head_unique_code(self):
        """Test fee head code uniqueness"""
        FeeHead.objects.create(**self.fee_head_data)
        with self.assertRaises(IntegrityError):
            FeeHead.objects.create(
                name='Transport Fee', code='EXAM01', condition='transport')

    def test_collection_months_default_to_all_twelve(self):
        """An empty month list means "every month", not "never"."""
        fee_head = FeeHead.objects.create(**self.fee_head_data)
        self.assertEqual(len(fee_head.get_collection_months()), 12)

    def test_collection_months_reads_the_list(self):
        fee_head = FeeHead.objects.create(**self.fee_head_data)
        fee_head.collection_months = 'Baisakh, Jestha ,Ashadh'
        fee_head.save()
        self.assertEqual(fee_head.get_collection_months(),
                         ['Baisakh', 'Jestha', 'Ashadh'])


class ClassRoomTests(TestCase):
    """Test cases for ClassRoom model"""

    def setUp(self):
        self.class_room_data = {
            # A class room is a name and an order now; grade and section live
            # on the student, not on the room.
            'name': 'Grade 1',
            'order': 1,
        }

    def test_create_class_room(self):
        """Test creating a class room"""
        class_room = ClassRoom.objects.create(**self.class_room_data)
        self.assertEqual(class_room.name, 'Grade 1')
        self.assertEqual(class_room.order, 1)

    def test_class_room_string_representation(self):
        """Test class room string representation"""
        class_room = ClassRoom.objects.create(**self.class_room_data)
        self.assertEqual(str(class_room), 'Grade 1')

    def test_class_room_name_is_unique(self):
        """Two rooms cannot share a name, or a fee structure row is ambiguous."""
        ClassRoom.objects.create(**self.class_room_data)
        with self.assertRaises(IntegrityError):
            ClassRoom.objects.create(name='Grade 1', order=2)

    def test_rooms_are_ordered(self):
        ClassRoom.objects.create(name='Grade 3', order=3)
        first = ClassRoom.objects.create(name='Grade 1', order=1)
        middle = ClassRoom.objects.create(name='Grade 2', order=2)
        self.assertEqual([c.name for c in ClassRoom.objects.all()],
                         [first.name, middle.name, 'Grade 3'])


class FeeStructureTests(TestCase):
    """Test cases for FeeStructure model

    A fee structure is one amount for one fee head in one class for one
    session. It used to be a single row carrying a column per component -
    `exam_fee`, `transport_fee`, `library_fee`, `vat_rate`, `fine_amount` -
    and those components are now fee heads in their own right, each with its
    own row here. So a class's total is the sum across its heads, and that sum
    is what these tests check.
    """

    def setUp(self):
        self.academic_year = AcademicYear.objects.create(
            name='2083/2084',
            start_date='2024-04-01',
            end_date='2025-03-31',
            is_current=True,
            fiscal_year='2084'
        )
        self.other_year = AcademicYear.objects.create(
            name='2084/2085',
            start_date='2025-04-01',
            end_date='2026-03-31',
        )

        self.exam = FeeHead.objects.create(
            name='Exam Fee', code='EXAM01', condition='exam', frequency='one_time')
        self.tuition = FeeHead.objects.create(
            name='Tuition Fee', code='TTN01', condition='monthly',
            frequency='monthly')
        self.transport = FeeHead.objects.create(
            name='Transport Fee', code='TRN01', condition='transport',
            frequency='monthly')

        self.class_room = ClassRoom.objects.create(name='Grade 1', order=1)

        self.fee_structure_data = {
            'class_room': self.class_room,
            'fee_head': self.exam,
            'academic_year': self.academic_year,
            'amount': Decimal('1500.00'),
        }

    def test_create_fee_structure(self):
        """Test creating a fee structure"""
        fee_structure = FeeStructure.objects.create(**self.fee_structure_data)
        self.assertEqual(fee_structure.class_room, self.class_room)
        self.assertEqual(fee_structure.fee_head, self.exam)
        self.assertEqual(fee_structure.academic_year, self.academic_year)
        self.assertEqual(fee_structure.amount, Decimal('1500.00'))

    def test_fee_structure_string_representation(self):
        """Test fee structure string representation"""
        fee_structure = FeeStructure.objects.create(**self.fee_structure_data)
        self.assertIn('Grade 1', str(fee_structure))
        self.assertIn('Exam Fee', str(fee_structure))
        self.assertIn('1500', str(fee_structure))

    def test_a_classes_total_is_the_sum_across_its_fee_heads(self):
        """The old per-component columns are now separate rows; a class's bill
        is whatever they add up to."""
        FeeStructure.objects.create(class_room=self.class_room,
                                    fee_head=self.exam,
                                    academic_year=self.academic_year,
                                    amount=Decimal('1500.00'))
        FeeStructure.objects.create(class_room=self.class_room,
                                    fee_head=self.tuition,
                                    academic_year=self.academic_year,
                                    amount=Decimal('2000.00'))
        FeeStructure.objects.create(class_room=self.class_room,
                                    fee_head=self.transport,
                                    academic_year=self.academic_year,
                                    amount=Decimal('500.00'))

        total = sum(FeeStructure.objects.filter(
            class_room=self.class_room,
            academic_year=self.academic_year).values_list('amount', flat=True),
            Decimal('0.00'))
        self.assertEqual(total, Decimal('4000.00'))

    def test_a_fee_is_configured_separately_for_each_session(self):
        """Last year's price must not quietly price this year."""
        FeeStructure.objects.create(**self.fee_structure_data)
        FeeStructure.objects.create(
            class_room=self.class_room, fee_head=self.exam,
            academic_year=self.other_year, amount=Decimal('1600.00'))

        this_year = FeeStructure.objects.get(
            class_room=self.class_room, fee_head=self.exam,
            academic_year=self.academic_year)
        next_year = FeeStructure.objects.get(
            class_room=self.class_room, fee_head=self.exam,
            academic_year=self.other_year)
        self.assertEqual(this_year.amount, Decimal('1500.00'))
        self.assertEqual(next_year.amount, Decimal('1600.00'))

    def test_one_row_per_class_head_and_session(self):
        """Re-saving the same fee is a duplicate, not a second charge."""
        FeeStructure.objects.create(**self.fee_structure_data)
        with self.assertRaises(IntegrityError):
            FeeStructure.objects.create(**self.fee_structure_data)

    def test_the_same_head_may_be_set_for_two_different_classes(self):
        FeeStructure.objects.create(**self.fee_structure_data)
        other_room = ClassRoom.objects.create(name='Grade 2', order=2)
        FeeStructure.objects.create(
            class_room=other_room, fee_head=self.exam,
            academic_year=self.academic_year, amount=Decimal('1700.00'))
        self.assertEqual(
            FeeStructure.objects.filter(fee_head=self.exam).count(), 2)


class AutoApplyNewFeeTests(TestCase):
    """A fee added for one class automatically reaches every class.

    The school's rule: the moment any new fee is added, it is in force for all
    months and for every student. Because a structure is keyed (class, head,
    year), "every student" means filling every class that does not yet carry
    the head - while leaving a class an admin has explicitly priced alone.
    """

    def setUp(self):
        self.year = AcademicYear.objects.create(
            name='2083/2084', start_date='2024-04-01', end_date='2025-03-31',
            is_current=True, fiscal_year='2084')
        self.g1 = ClassRoom.objects.create(name='Grade 1', order=1)
        self.g2 = ClassRoom.objects.create(name='Grade 2', order=2)
        self.g3 = ClassRoom.objects.create(name='Grade 3', order=3)
        self.head = FeeHead.objects.create(
            name='Lab Fee', code='LAB01', condition='monthly', frequency='monthly')

        from apps.fees.views import FeeStructureViewSet
        self.view = FeeStructureViewSet()

    def test_a_fee_typed_for_one_class_reaches_every_class(self):
        self.view._auto_apply_to_all_classes(self.head, self.year.id, Decimal('500.00'))
        self.assertEqual(
            FeeStructure.objects.filter(fee_head=self.head, academic_year=self.year).count(),
            3)
        for cls in (self.g1, self.g2, self.g3):
            self.assertEqual(
                FeeStructure.objects.get(
                    class_room=cls, fee_head=self.head).amount,
                Decimal('500.00'))

    def test_a_class_the_admin_priced_is_not_overwritten(self):
        FeeStructure.objects.create(
            class_room=self.g2, fee_head=self.head, academic_year=self.year,
            amount=Decimal('300.00'))
        self.view._auto_apply_to_all_classes(self.head, self.year.id, Decimal('500.00'))
        self.assertEqual(
            FeeStructure.objects.get(
                class_room=self.g2, fee_head=self.head).amount,
            Decimal('300.00'))
        self.assertEqual(
            FeeStructure.objects.filter(fee_head=self.head, academic_year=self.year).count(),
            3)

    def test_service_heads_are_never_a_class_fee(self):
        transport = FeeHead.objects.create(
            name='Bus Fee', code='BUS01', condition='transport', frequency='monthly')
        hostel = FeeHead.objects.create(
            name='Room Fee', code='ROOM01', condition='hostel', frequency='monthly')
        self.view._auto_apply_to_all_classes(transport, self.year.id, Decimal('900.00'))
        self.view._auto_apply_to_all_classes(hostel, self.year.id, Decimal('5000.00'))
        self.assertEqual(FeeStructure.objects.filter(fee_head=transport).count(), 0)
        self.assertEqual(FeeStructure.objects.filter(fee_head=hostel).count(), 0)


class FeeHeadSerializerTests(TestCase):
    """Test cases for FeeHeadSerializer"""

    def setUp(self):
        self.fee_head = FeeHead.objects.create(
            name='Exam Fee',
            code='EXAM01',
            condition='exam',
            frequency='one_time',
        )

    def test_serializer_valid_data(self):
        """Test serializer with valid data"""
        data = {
            'name': 'Transport Fee',
            'code': 'TRANS01',
            'condition': 'transport',
            'frequency': 'monthly',
        }

        serializer = FeeHeadSerializer(data=data)
        self.assertTrue(serializer.is_valid(), serializer.errors)
        fee_head = serializer.save()
        self.assertEqual(fee_head.name, 'Transport Fee')
        self.assertEqual(fee_head.code, 'TRANS01')
        self.assertEqual(fee_head.condition, 'transport')

    def test_serializer_invalid_condition(self):
        """A condition outside the model's choices must not be accepted."""
        data = {
            'name': 'Test Fee',
            'code': 'TEST01',
            'condition': 'nonsense',
            'frequency': 'monthly',
        }

        serializer = FeeHeadSerializer(data=data)
        self.assertFalse(serializer.is_valid())
        self.assertIn('condition', serializer.errors)

    def test_one_time_condition_cannot_repeat(self):
        """A one-off fee billed twelve times a year is a configuration mistake,
        not a discount."""
        data = {
            'name': 'Admission Fee',
            'code': 'ADM01',
            'condition': 'one_time',
            'frequency': 'monthly',
        }
        serializer = FeeHeadSerializer(data=data)
        self.assertFalse(serializer.is_valid())
        self.assertIn('non_field_errors', serializer.errors)

    def test_one_time_frequency_must_match_one_time_condition(self):
        """`condition` and `frequency` are two views of the same idea: a
        one-off fee is collected once, so the two must agree."""
        data = {
            'name': 'Admission Fee',
            'code': 'ADM02',
            'condition': 'monthly',
            'frequency': 'one_time',
        }
        serializer = FeeHeadSerializer(data=data)
        self.assertFalse(serializer.is_valid())
        self.assertIn('non_field_errors', serializer.errors)

    def test_a_one_off_exam_fee_is_accepted(self):
        """The most ordinary one-off fee there is. This used to be rejected,
        which left a school unable to save its exam fee at all."""
        data = {
            'name': 'Exam Fee',
            'code': 'EXAM99',
            'condition': 'exam',
            'frequency': 'one_time',
            'collection_months': 'Ashadh',
        }
        serializer = FeeHeadSerializer(data=data)
        self.assertTrue(serializer.is_valid(), serializer.errors)
        self.assertEqual(serializer.save().frequency, 'one_time')

    def test_a_monthly_transport_fee_is_accepted(self):
        data = {
            'name': 'Transport Fee',
            'code': 'TRN99',
            'condition': 'transport',
            'frequency': 'monthly',
        }
        serializer = FeeHeadSerializer(data=data)
        self.assertTrue(serializer.is_valid(), serializer.errors)

    def test_collection_months_rejects_an_invented_month(self):
        """A typo'd month would silently collect the fee in the wrong month."""
        data = {
            'name': 'Tuition Fee',
            'code': 'TTN99',
            'condition': 'monthly',
            'frequency': 'monthly',
            'collection_months': 'Baisakh, Jesthaa',
        }
        serializer = FeeHeadSerializer(data=data)
        self.assertFalse(serializer.is_valid())
        self.assertIn('collection_months', serializer.errors)

    def test_collection_months_accepts_real_months(self):
        data = {
            'name': 'Tuition Fee',
            'code': 'TTN98',
            'condition': 'monthly',
            'frequency': 'monthly',
            'collection_months': 'Baisakh, Jestha, Ashadh',
        }
        serializer = FeeHeadSerializer(data=data)
        self.assertTrue(serializer.is_valid(), serializer.errors)
        fee_head = serializer.save()
        self.assertEqual(fee_head.get_collection_months(),
                         ['Baisakh', 'Jestha', 'Ashadh'])

    def test_serializer_serialize(self):
        """Test serializer output"""
        serializer = FeeHeadSerializer(self.fee_head)
        data = serializer.data
        self.assertEqual(data['name'], 'Exam Fee')
        self.assertEqual(data['code'], 'EXAM01')
        self.assertEqual(data['condition'], 'exam')
        self.assertEqual(data['frequency'], 'one_time')
        # Blank means every month, and says so.
        self.assertEqual(len(data['collection_months_display']), 12)


class FeeStructureSerializerTests(TestCase):
    """Test cases for FeeStructureSerializer"""

    def setUp(self):
        self.academic_year = AcademicYear.objects.create(
            name='2083/2084',
            start_date='2024-04-01',
            end_date='2025-03-31',
            is_current=True
        )
        self.fee_head = FeeHead.objects.create(
            name='Exam Fee', code='EXAM01', condition='exam',
            frequency='one_time', collection_months='Baisakh, Ashadh',
        )
        self.class_room = ClassRoom.objects.create(name='Grade 1', order=1)
        self.fee_structure = FeeStructure.objects.create(
            class_room=self.class_room,
            fee_head=self.fee_head,
            academic_year=self.academic_year,
            amount=Decimal('1500.00'),
        )

    def test_serializer_valid_data(self):
        """Test serializer with valid data"""
        transport = FeeHead.objects.create(
            name='Transport Fee', code='TRN01', condition='transport',
            frequency='monthly')

        data = {
            'class_room': self.class_room.id,
            'fee_head': transport.id,
            'academic_year': self.academic_year.id,
            'amount': Decimal('500.00'),
        }

        serializer = FeeStructureSerializer(data=data, context={'request': Mock()})
        self.assertTrue(serializer.is_valid(), serializer.errors)
        fee_structure = serializer.save()
        self.assertEqual(fee_structure.amount, Decimal('500.00'))
        self.assertEqual(fee_structure.fee_head, transport)

    def test_serializer_rejects_a_duplicate_for_the_same_class_and_session(self):
        """Re-posting the same fee is a double charge, not a new one."""
        data = {
            'class_room': self.class_room.id,
            'fee_head': self.fee_head.id,
            'academic_year': self.academic_year.id,
            'amount': Decimal('1500.00'),
        }
        serializer = FeeStructureSerializer(data=data, context={'request': Mock()})
        self.assertFalse(serializer.is_valid())
        self.assertIn('non_field_errors', serializer.errors)

    def test_serializer_serialization(self):
        """Test serializer output"""
        serializer = FeeStructureSerializer(self.fee_structure)
        data = serializer.data

        self.assertEqual(data['class_room_name'], 'Grade 1')
        self.assertEqual(data['fee_head_name'], 'Exam Fee')
        self.assertEqual(data['academic_year_name'], '2083/2084')
        self.assertEqual(data['amount'], '1500.00')
        # The head's own rules travel with the row, so the fee setup screen can
        # show them without a second request.
        self.assertEqual(data['fee_head_condition'], 'exam')
        self.assertEqual(data['fee_head_frequency'], 'one_time')
        self.assertEqual(data['fee_head_collection_months'], 'Baisakh, Ashadh')

    def test_serializer_validation_negative_amount(self):
        """A negative fee is a credit note typed by mistake."""
        transport = FeeHead.objects.create(
            name='Transport Fee', code='TRN02', condition='transport',
            frequency='monthly')
        data = {
            'class_room': self.class_room.id,
            'fee_head': transport.id,
            'academic_year': self.academic_year.id,
            'amount': Decimal('-100.00'),
        }

        serializer = FeeStructureSerializer(data=data, context={'request': Mock()})
        self.assertFalse(serializer.is_valid())
        self.assertIn('amount', serializer.errors)


class FeeStructureListSerializerTests(TestCase):
    """Test cases for FeeStructureListSerializer"""

    def setUp(self):
        self.academic_year = AcademicYear.objects.create(
            name='2083/2084',
            start_date='2024-04-01',
            end_date='2025-03-31',
            is_current=True
        )
        self.fee_head = FeeHead.objects.create(
            name='Exam Fee', code='EXAM01', condition='exam',
            frequency='one_time')
        self.class_room = ClassRoom.objects.create(name='Grade 1', order=1)
        self.fee_structure = FeeStructure.objects.create(
            class_room=self.class_room,
            fee_head=self.fee_head,
            academic_year=self.academic_year,
            amount=Decimal('1500.00'),
        )

    def test_list_serializer_serialization(self):
        """Test list serializer output"""
        serializer = FeeStructureListSerializer(self.fee_structure)
        data = serializer.data

        self.assertEqual(data['class_room_name'], 'Grade 1')
        self.assertEqual(data['fee_head_name'], 'Exam Fee')
        self.assertEqual(data['academic_year_name'], '2083/2084')
        self.assertEqual(data['amount'], '1500.00')

    def test_list_serializer_fields(self):
        """The list view is for scanning, so it carries only what a row needs."""
        serializer = FeeStructureListSerializer(self.fee_structure)
        self.assertEqual(
            set(serializer.fields),
            {'id', 'class_room_name', 'fee_head_name', 'academic_year_name',
             'amount'})

# ---------------------------------------------------------------------------
# Previous-due carry-forward business rules (spec: TEST 1-7)
# ---------------------------------------------------------------------------
from datetime import date

from apps.payments.services import process_payment
from apps.payments.models import Payment, PaymentItem
from apps.fees.services import FeeCalculationService
from apps.fees.models import Invoice, InvoiceItem, StudentFeeSetup


class PreviousDueCarryForwardTests(TestCase):
    """Only the unresolved remainder of a previous charge may carry forward:
    netPayable = base - discount + fine; due = max(0, netPayable - paid)."""

    def _mk_invoice(self, no, month, amount, discount, fine):
        inv = Invoice.objects.create(
            student=self.student, academic_year=self.year, invoice_no=no,
            issue_date=date(2026, 6, 1), due_date=date(2026, 6, 30),
        )
        InvoiceItem.objects.create(
            invoice=inv, fee_head=self.tuition, amount=amount,
            discount=discount, fine=fine, month=month,
        )
        return inv

    def setUp(self):
        from apps.students.models import Student
        self.year = AcademicYear.objects.create(
            name='2083/2084', start_date='2024-04-01',
            end_date='2025-03-31', is_current=True,
        )
        self.room = ClassRoom.objects.create(name='Test-Nursery', order=1)
        self.student = Student.objects.create(
            admission_no='TST001', first_name='Ram', last_name='Bahadur',
            current_class=self.room, academic_year=self.year,
            date_of_birth=date(2019, 1, 1),
        )
        self.tuition = FeeHead.objects.create(
            name='Tuition Fee', code='TTN', condition='monthly', frequency='monthly',
        )
        FeeStructure.objects.create(
            class_room=self.room, academic_year=self.year,
            fee_head=self.tuition, amount=Decimal('1600.00'),
        )
        # Student-specific discount Rs 100 on every projected charge (Jestha)
        StudentFeeSetup.objects.create(
            student=self.student, fee_head=self.tuition,
            academic_year=self.year, student_rate=Decimal('1600.00'),
            discount=Decimal('100.00'),
        )

    def test_previous_due_only_carry_forward(self):
        # --- TEST 1 & 2: Baisakh net 1500 (1600-200+100), paid 1000 -> due 500;
        # Jestha projects independently at net 1500 (1600-100).
        baisakh = self._mk_invoice('INV-T1', 'Baisakh', Decimal('1600'), Decimal('200'), Decimal('100'))
        process_payment(
            student=self.student, academic_year=self.year,
            amount=Decimal('1000.00'), payment_mode='Cash',
            date=date(2026, 6, 15), date_bs='2083-03-15',
            invoice_items=[{'invoice_id': baisakh.id, 'fee_head_id': self.tuition.id, 'month': 'Baisakh'}],
        )
        calc_jestha = FeeCalculationService(self.student, self.year, 'Jestha').calculate()

        prev = calc_jestha['previous_dues']
        self.assertEqual(len(prev), 1)
        row = prev[0]
        self.assertEqual(row['month'], 'Baisakh')
        self.assertEqual(row['net_payable'], Decimal('1500.00'))
        self.assertEqual(row['paid'], Decimal('1000.00'))
        self.assertEqual(row['due'], Decimal('500.00'))
        self.assertEqual(calc_jestha['previous_due_total'], Decimal('500.00'))

        jestha_line = next(l for h in calc_jestha['fee_heads'] for l in h['months'] if l['month'] == 'Jestha')
        self.assertEqual(jestha_line['net'], Decimal('1500.00'))  # 1600 - 100 setup discount
        self.assertEqual(jestha_line['due'], Decimal('1500.00'))

        # --- TEST 3: pay 1200 -> Baisakh cleared (500) + Jestha 700 (due 800)
        jestha_inv = self._mk_invoice('INV-T2', 'Jestha', Decimal('1600'), Decimal('100'), Decimal('0'))
        result = process_payment(
            student=self.student, academic_year=self.year,
            amount=Decimal('1200.00'), payment_mode='Cash',
            date=date(2026, 7, 15), date_bs='2083-04-30',
            invoice_items=[
                {'invoice_id': baisakh.id, 'fee_head_id': self.tuition.id, 'month': 'Baisakh'},
                {'invoice_id': jestha_inv.id, 'fee_head_id': self.tuition.id, 'month': 'Jestha'},
            ],
        )
        alloc = {a['month']: a for a in result['allocation']}
        self.assertEqual(alloc['Baisakh']['amount'], Decimal('500.00'))
        self.assertEqual(alloc['Baisakh']['due_after'], Decimal('0.00'))
        self.assertEqual(alloc['Jestha']['amount'], Decimal('700.00'))
        self.assertEqual(alloc['Jestha']['due_after'], Decimal('800.00'))

        # --- TEST 4: next screen (current=Ashadh) carries ONLY Jestha's 800
        calc_ashadh = FeeCalculationService(self.student, self.year, 'Ashadh').calculate()
        prev2 = calc_ashadh['previous_dues']
        dues = {(r['month'], r['due']) for r in prev2}
        self.assertIn(('Jestha', Decimal('800.00')), dues)
        self.assertNotIn(('Baisakh', Decimal('1500.00')), dues)
        self.assertNotIn(('Baisakh', Decimal('1600.00')), dues)
        self.assertNotIn(('Jestha', Decimal('1500.00')), dues)
        self.assertEqual(calc_ashadh['previous_due_total'], Decimal('800.00'))

        # --- TEST 7: allocation sums exactly equal the payment
        total_alloc = sum((pi.amount + pi.fine) for pi in PaymentItem.objects.filter(payment=result['payment']))
        self.assertEqual(total_alloc, result['payment'].amount)

    def test_fine_not_duplicated_and_structure_change_isolated(self):
        # --- TEST 5: an extra fine event on Jestha applies once.
        jestha = self._mk_invoice('INV-F1', 'Jestha', Decimal('1600'), Decimal('100'), Decimal('0'))
        item = jestha.items.get()
        item.fine = Decimal('50.00')  # new valid fine event
        item.save(update_fields=['fine'])
        calc = FeeCalculationService(self.student, self.year, 'Ashadh').calculate()
        jrow = next(r for r in calc['previous_dues'] if r['month'] == 'Jestha')
        self.assertEqual(jrow['fine'], Decimal('50.00'))
        self.assertEqual(jrow['due'], Decimal('1550.00'))  # 1600-100+50, unpaid
        again = FeeCalculationService(self.student, self.year, 'Ashadh').calculate()
        jrow2 = next(r for r in again['previous_dues'] if r['month'] == 'Jestha')
        self.assertEqual(jrow2['fine'], Decimal('50.00'))  # not re-applied

        # --- TEST 6: changing the structure never rewrites stored charges.
        # Remove the student-specific setup so the class FeeStructure governs
        # NEW projections (StudentFeeSetup outranks FeeStructure by design).
        StudentFeeSetup.objects.all().delete()
        self._mk_invoice('INV-F0', 'Baisakh', Decimal('1600'), Decimal('200'), Decimal('100'))
        fs = FeeStructure.objects.get(class_room=self.room, fee_head=self.tuition)
        fs.amount = Decimal('1800.00')
        fs.save(update_fields=['amount'])
        calc2 = FeeCalculationService(self.student, self.year, 'Ashwin').calculate()
        by_month = {l['month']: l for h in calc2['fee_heads'] for l in h['months']}
        self.assertEqual(by_month['Baisakh']['amount'], Decimal('1600.00'))
        self.assertEqual(by_month['Jestha']['amount'], Decimal('1600.00'))
        self.assertEqual(by_month['Ashwin']['amount'], Decimal('1800.00'))  # new charge uses new config


class ExactScenarioTests(TestCase):
    """Exact scenarios from the requirement spec."""

    def _mk_invoice(self, student, no, month, amount, discount=Decimal('0'), fine=Decimal('0'), paid_now=None):
        from apps.fees.models import Invoice, InvoiceItem
        from apps.payments.services import process_payment
        inv = Invoice.objects.create(
            student=student, academic_year=self.year, invoice_no=no,
            issue_date=date(2026, 6, 1), due_date=date(2026, 6, 30),
        )
        InvoiceItem.objects.create(
            invoice=inv, fee_head=self.tuition, amount=amount,
            discount=discount, fine=fine, month=month,
        )
        if paid_now:
            process_payment(
                student=student, academic_year=self.year,
                amount=paid_now, payment_mode='Cash',
                date=date(2026, 7, 1), date_bs='2083-03-16',
                invoice_items=[{'invoice_id': inv.id, 'fee_head_id': self.tuition.id, 'month': month}],
            )
        return inv

    def setUp(self):
        from apps.students.models import Student
        self.year = AcademicYear.objects.create(
            name='2099/2100', start_date='2042-04-01',
            end_date='2043-03-31', is_current=True,
        )
        self.room = ClassRoom.objects.create(name='Test-Two', order=99)
        self.tuition = FeeHead.objects.create(
            name='Tuition Two', code='TTN2', condition='monthly', frequency='monthly',
        )
        FeeStructure.objects.create(
            class_room=self.room, academic_year=self.year,
            fee_head=self.tuition, amount=Decimal('1600.00'),
        )
        self.student = Student.objects.create(
            admission_no='TST100', first_name='Hari', last_name='Sharma',
            current_class=self.room, academic_year=self.year,
        )
        self.student2 = Student.objects.create(
            admission_no='TST101', first_name='Gita', last_name='Karki',
            current_class=self.room, academic_year=self.year,
        )

    def test_bhadra_due_1200_then_ashwin(self):
        # TEST 2: Bhadra fee 2000, paid 800 -> due 1200. All earlier months
        # fully paid; Ashwin must carry exactly Bhadra's 1200 (+ its own
        # 1600), never 2000 again.
        for i, m in enumerate(['Baisakh', 'Jestha', 'Ashadh', 'Shrawan']):
            self._mk_invoice(self.student, f'INV-P{i}', m, Decimal('1600'), paid_now=Decimal('1600'))
        self._mk_invoice(self.student, 'INV-B1', 'Bhadra', Decimal('2000'), paid_now=Decimal('800'))
        calc = FeeCalculationService(self.student, self.year, 'Ashwin').calculate()
        prev = calc['previous_dues']
        self.assertEqual(len(prev), 1)
        self.assertEqual(prev[0]['month'], 'Bhadra')
        self.assertEqual(prev[0]['net_payable'], Decimal('2000.00'))
        self.assertEqual(prev[0]['paid'], Decimal('800.00'))
        self.assertEqual(prev[0]['due'], Decimal('1200.00'))
        self.assertEqual(calc['previous_due_total'], Decimal('1200.00'))
        ashwin = next(l for h in calc['fee_heads'] for l in h['months'] if l['month'] == 'Ashwin')
        self.assertEqual(ashwin['net'], Decimal('1600.00'))

    def test_multi_month_oldest_first_allocation_and_preserved_debt(self):
        # TEST 3/4/5: Baisakh 500, Jestha 700, Ashadh 300 dues + Shrawan 1600.
        b = self._mk_invoice(self.student2, 'INV-M1', 'Baisakh', Decimal('500'))
        j = self._mk_invoice(self.student2, 'INV-M2', 'Jestha', Decimal('700'))
        a = self._mk_invoice(self.student2, 'INV-M3', 'Ashadh', Decimal('300'))
        s = self._mk_invoice(self.student2, 'INV-M4', 'Shrawan', Decimal('1600'))

        # Debt preservation: paying ONLY Shrawan leaves every old due intact.
        p0 = process_payment(
            student=self.student2, academic_year=self.year,
            amount=Decimal('200.00'), payment_mode='Cash',
            date=date(2026, 8, 9), date_bs='2083-04-24',
            invoice_items=[{'invoice_id': s.id, 'fee_head_id': self.tuition.id, 'month': 'Shrawan'}],
        )
        self.assertEqual(p0['allocation'][0]['month'], 'Shrawan')
        calc_before = FeeCalculationService(self.student2, self.year, 'Bhadra').calculate()
        prev_before = {(r['month'], r['due']) for r in calc_before['previous_dues']}
        self.assertIn(('Baisakh', Decimal('500.00')), prev_before)
        self.assertIn(('Jestha', Decimal('700.00')), prev_before)
        self.assertIn(('Ashadh', Decimal('300.00')), prev_before)

        result = process_payment(
            student=self.student2, academic_year=self.year,
            amount=Decimal('1800.00'), payment_mode='Cash',
            date=date(2026, 8, 10), date_bs='2083-04-25',
            invoice_items=[
                {'invoice_id': x.id, 'fee_head_id': self.tuition.id, 'month': m}
                for x, m in [(b, 'Baisakh'), (j, 'Jestha'), (a, 'Ashadh'), (s, 'Shrawan')]
            ],
        )
        alloc = result['allocation']
        self.assertEqual([(x['month'], x['amount']) for x in alloc],
                         [('Baisakh', Decimal('500.00')), ('Jestha', Decimal('700.00')),
                          ('Ashadh', Decimal('300.00')), ('Shrawan', Decimal('300.00'))])
        by_month = {x['month']: x for x in alloc}
        self.assertEqual(by_month['Shrawan']['due_after'], Decimal('1100.00'))

        # After the covering payment the old dues are gone; only Shrawan's
        # remainder (1600 - 200 - 300 = 1100) stays traceable.
        calc = FeeCalculationService(self.student2, self.year, 'Bhadra').calculate()
        prev = {(r['month'], r['due']) for r in calc['previous_dues']}
        self.assertIn(('Shrawan', Decimal('1100.00')), prev)
        self.assertNotIn(('Baisakh', Decimal('500.00')), prev)
        self.assertNotIn(('Jestha', Decimal('700.00')), prev)
        self.assertNotIn(('Ashadh', Decimal('300.00')), prev)


class OrphanedChargeTests(TestCase):
    """Charges whose month falls outside the head's current collection config
    must still count toward dues (regression: hidden Rs 800 exam dues)."""

    def setUp(self):
        from apps.students.models import Student
        self.year = AcademicYear.objects.create(
            name='2098/2099', start_date='2041-04-01',
            end_date='2042-03-31', is_current=True,
        )
        self.room = ClassRoom.objects.create(name='Test-Three', order=98)
        self.tuition = FeeHead.objects.create(
            name='Tuition Three', code='TTN3', condition='monthly', frequency='monthly',
        )
        FeeStructure.objects.create(
            class_room=self.room, academic_year=self.year,
            fee_head=self.tuition, amount=Decimal('1600.00'),
        )
        self.student = Student.objects.create(
            admission_no='TST200', first_name='Sita', last_name='Thapa',
            current_class=self.room, academic_year=self.year,
        )

    def test_orphaned_exam_items_count_toward_due_and_previous(self):
        from apps.fees.models import Invoice, InvoiceItem
        exam = FeeHead.objects.create(name='Exam Three', code='EXM3', condition='exam', frequency='monthly')
        # No Exam rows exist -> exam head has NO applicable months and the main
        # loop skips it entirely; the stored item must still be counted.
        inv = Invoice.objects.create(
            student=self.student, academic_year=self.year, invoice_no='INV-O1',
            issue_date=date(2026, 6, 1), due_date=date(2026, 6, 30),
        )
        item = InvoiceItem.objects.create(invoice=inv, fee_head=exam, amount=Decimal('200.00'), month='Baisakh')
        self.assertEqual(item.fee_head_id, exam.id)

        calc = FeeCalculationService(self.student, self.year, 'Bhadra').calculate()
        exam_entry = next((h for h in calc['fee_heads'] if h['id'] == exam.id), None)
        self.assertIsNotNone(exam_entry)
        self.assertEqual(exam_entry['months'][0]['due'], Decimal('200.00'))
        self.assertEqual(exam_entry['total_due'], Decimal('200.00'))
        prev = {(r['fee_head_name'], r['month'], r['due']) for r in calc['previous_dues']}
        self.assertIn(('Exam Three', 'Baisakh', Decimal('200.00')), prev)
        # Tuition projects 12 x 1600 = 19200 + orphaned exam 200
        self.assertEqual(calc['summary']['total_due_all_months'], Decimal('19400.00'))


class StructureResyncTests(TestCase):
    """Changing a class fee structure must flow into UNPAID invoice charges
    (paid/partial history stays frozen)."""

    def setUp(self):
        from apps.students.models import Student
        from apps.fees.models import Invoice, InvoiceItem
        self.year = AcademicYear.objects.create(
            name='2097/2098', start_date='2040-04-01',
            end_date='2041-03-31', is_current=True,
        )
        self.room = ClassRoom.objects.create(name='Test-Four', order=97)
        self.head = FeeHead.objects.create(
            name='Tuition Four', code='TTN4', condition='monthly', frequency='monthly',
        )
        FeeStructure.objects.create(
            class_room=self.room, academic_year=self.year,
            fee_head=self.head, amount=Decimal('1600.00'),
        )
        self.s1 = Student.objects.create(admission_no='TST300', first_name='A', last_name='B', current_class=self.room, academic_year=self.year)
        self.s2 = Student.objects.create(admission_no='TST301', first_name='C', last_name='D', current_class=self.room, academic_year=self.year)
        for i, st in enumerate([self.s1, self.s2]):
            inv = Invoice.objects.create(
                student=st, academic_year=self.year, invoice_no=f'INV-R{i}',
                issue_date=date(2026, 6, 1), due_date=date(2026, 6, 30),
            )
            InvoiceItem.objects.create(invoice=inv, fee_head=self.head, amount=Decimal('1600.00'), month='Ashwin')

    def test_resync_updates_unpaid_only(self):
        from apps.fees.models import InvoiceItem
        from apps.fees.services import resync_class_charges
        from apps.payments.services import process_payment

        # s2 partially pays Ashwin -> must stay frozen
        inv2 = self.s2.invoices.get()
        process_payment(
            student=self.s2, academic_year=self.year,
            amount=Decimal('100.00'), payment_mode='Cash',
            date=date(2026, 9, 1), date_bs='2083-05-16',
            invoice_items=[{'invoice_id': inv2.id, 'fee_head_id': self.head.id, 'month': 'Ashwin'}],
        )

        fs = FeeStructure.objects.get(class_room=self.room, fee_head=self.head)
        fs.amount = Decimal('1800.00')
        fs.save()
        resync_class_charges(
            fee_head=self.head, class_room_id=self.room.id,
            academic_year_id=self.year.id, structure_amount=Decimal('1800.00'),
        )

        item1 = InvoiceItem.objects.get(invoice__student=self.s1)
        item2 = InvoiceItem.objects.get(invoice__student=self.s2)
        self.assertEqual(item1.amount, Decimal('1800.00'))
        self.assertEqual(item1.balance, Decimal('1800.00'))
        self.assertEqual(item2.amount, Decimal('1600.00'))  # paid history untouched
        self.assertEqual(item2.amount_paid, Decimal('100.00'))

    def test_resync_recomputes_pct_discount(self):
        from apps.fees.models import InvoiceItem, StudentFeeSetup
        from apps.fees.services import resync_class_charges
        StudentFeeSetup.objects.create(
            student=self.s1, fee_head=self.head, academic_year=self.year,
            discount_pct=Decimal('10.00'),
        )
        # give s1's unpaid line a pct-based discount at old amount
        item1 = InvoiceItem.objects.get(invoice__student=self.s1)
        item1.discount = Decimal('160.00')
        item1.save(update_fields=['discount'])

        fs = FeeStructure.objects.get(class_room=self.room, fee_head=self.head)
        fs.amount = Decimal('2000.00')
        fs.save()
        resync_class_charges(
            fee_head=self.head, class_room_id=self.room.id,
            academic_year_id=self.year.id, structure_amount=Decimal('2000.00'),
        )

        item1.refresh_from_db()
        self.assertEqual(item1.amount, Decimal('2000.00'))
        self.assertEqual(item1.discount, Decimal('200.00'))  # 10% of new amount
