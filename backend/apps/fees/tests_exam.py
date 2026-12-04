from datetime import date
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APIClient

from apps.students.models import AcademicYear, ClassRoom
from apps.payments.services import process_payment
from apps.fees.models import FeeHead, FeeStructure
from apps.fees.services import FeeCalculationService, resync_class_charges


class ExamFeeDynamicTests(TestCase):
    """Exam Fee must exist ONLY for months with a configured exam in the
    current session (class-aware), never monthly by default."""

    def setUp(self):
        from apps.students.models import Student
        from apps.examination.models import Exam, ExamType
        self.year = AcademicYear.objects.create(
            name='2096/2097', start_date='2039-04-01',
            end_date='2040-03-31', is_current=True,
        )
        self.room = ClassRoom.objects.create(name='Test-Five', order=96)
        self.tuition = FeeHead.objects.create(name='Tuition Five', code='TTN5', condition='monthly', frequency='monthly')
        self.exam_head = FeeHead.objects.create(name='Exam Fee', code='EXM5', condition='exam', frequency='monthly')
        FeeStructure.objects.create(class_room=self.room, academic_year=self.year, fee_head=self.tuition, amount=Decimal('1600.00'))
        FeeStructure.objects.create(class_room=self.room, academic_year=self.year, fee_head=self.exam_head, amount=Decimal('500.00'))
        self.student = Student.objects.create(admission_no='TST400', first_name='N', last_name='S', current_class=self.room, academic_year=self.year)

        t1 = ExamType.objects.create(name='First Terminal', code='FT1', academic_year=self.year)
        self.exam1 = Exam.objects.create(
            name='First Terminal Exam', exam_type=t1, academic_year=self.year,
            month='Ashadh', start_date=date(2026, 6, 20), end_date=date(2026, 6, 25),
        )
        self.user = get_user_model().objects.create_user(username='tester', password='x')
        self.client = APIClient()
        self.client.force_authenticate(self.user)

    def _generate(self, months):
        url = reverse('fees:invoice-generate')
        resp = self.client.post(url, {
            'student_ids': [self.student.id], 'academic_year': self.year.id,
            'fee_head_ids': [self.tuition.id, self.exam_head.id],
            'issue_date': '2026-06-01', 'due_date': '2026-06-30',
            'months': months,
        }, format='json')
        self.assertEqual(resp.status_code, 201, resp.content)

    def _items(self):
        from apps.fees.models import InvoiceItem
        return list(InvoiceItem.objects.filter(invoice__student=self.student).select_related('fee_head').order_by('id'))

    def test_no_exam_month_no_exam_fee(self):
        # TC1 & TC6: Jestha/Shrawan have no exam -> no exam fee even though requested
        self._generate(['Jestha', 'Shrawan'])
        items = self._items()
        self.assertFalse([i for i in items if i.fee_head_id == self.exam_head.id])
        self.assertTrue([i for i in items if i.fee_head_id == self.tuition.id])

    def test_exam_month_gets_named_exam_fee_and_no_duplicates(self):
        # TC2 + duplicate prevention (TC rule 4)
        self._generate(['Ashadh'])
        self._generate(['Ashadh'])
        exam_items = [i for i in self._items() if i.fee_head_id == self.exam_head.id]
        self.assertEqual(len(exam_items), 1)
        self.assertEqual(exam_items[0].month, 'Ashadh')
        self.assertIn('First Terminal', exam_items[0].description)

    def test_partial_payment_carries_labelled_due_forward(self):
        # TC3 + TC4: pay 300/500 -> due 200; later month shows labelled previous due
        self._generate(['Ashadh'])
        inv = self.student.invoices.get()
        process_payment(
            student=self.student, academic_year=self.year,
            amount=Decimal('300.00'), payment_mode='Cash',
            date=date(2026, 7, 10), date_bs='2083-03-25',
            invoice_items=[{'invoice_id': inv.id, 'fee_head_id': self.exam_head.id, 'month': 'Ashadh'}],
        )
        item = inv.items.get(fee_head=self.exam_head)
        self.assertEqual(item.balance, Decimal('200.00'))

        calc = FeeCalculationService(self.student, self.year, 'Kartik').calculate()
        prev = [(r['fee_head_name'], r['label'], r['month'], r['due']) for r in calc['previous_dues']]
        self.assertIn(('Exam Fee', 'First Terminal Exam', 'Ashadh', Decimal('200.00')), prev)

    def test_second_terminal_appears_in_its_month(self):
        # TC5: Second Terminal configured for Ashwin appears only there
        from apps.examination.models import Exam, ExamType
        t2 = ExamType.objects.create(name='Second Terminal', code='ST1', academic_year=self.year)
        Exam.objects.create(name='Second Terminal Exam', exam_type=t2, academic_year=self.year,
                            month='Ashwin', start_date=date(2026, 10, 10), end_date=date(2026, 10, 15))
        calc = FeeCalculationService(self.student, self.year, 'Ashwin').calculate()
        exam_head = next(h for h in calc['fee_heads'] if h['condition'] == 'exam')
        ashwin_line = next(l for l in exam_head['months'] if l['month'] == 'Ashwin')
        self.assertEqual(ashwin_line['label'], 'Second Terminal Exam')
        self.assertEqual(ashwin_line['due'], Decimal('500.00'))
        # other months must NOT project an exam line at all
        all_exam_months = {l['month'] for h in calc['fee_heads'] if h['condition'] == 'exam' for l in h['months']}
        self.assertIn('Ashwin', all_exam_months)
        self.assertTrue(all_exam_months <= {'Ashadh', 'Ashwin'})

    def test_structure_change_keeps_paid_exam_fee_frozen(self):
        # TC7: paid exam fee stays; unpaid future exam fee follows new rate
        self._generate(['Ashadh'])
        # create future Poush exam too
        from apps.examination.models import Exam, ExamType
        t3 = ExamType.objects.create(name='Third Terminal', code='TT9', academic_year=self.year)
        Exam.objects.create(name='Third Terminal Exam', exam_type=t3, academic_year=self.year,
                            month='Poush', start_date=date(2027, 1, 10), end_date=date(2027, 1, 15))
        self._generate(['Poush'])
        from apps.fees.models import InvoiceItem
        inv = self.student.invoices.order_by('id').first()
        process_payment(
            student=self.student, academic_year=self.year,
            amount=Decimal('500.00'), payment_mode='Cash',
            date=date(2026, 7, 10), date_bs='2083-03-25',
            invoice_items=[{'invoice_id': inv.id, 'fee_head_id': self.exam_head.id, 'month': 'Ashadh'}],
        )
        fs = FeeStructure.objects.get(fee_head=self.exam_head)
        fs.amount = Decimal('700.00')
        fs.save()
        resync_class_charges(fee_head=self.exam_head, class_room_id=self.room.id,
                             academic_year_id=self.year.id, structure_amount=Decimal('700.00'))
        ashadh_item = InvoiceItem.objects.get(invoice__student=self.student, fee_head=self.exam_head, month='Ashadh')
        poush_item = InvoiceItem.objects.get(invoice__student=self.student, fee_head=self.exam_head, month='Poush')
        self.assertEqual(ashadh_item.amount, Decimal('500.00'))   # paid history frozen
        self.assertEqual(poush_item.amount, Decimal('700.00'))    # unpaid follows new rate
