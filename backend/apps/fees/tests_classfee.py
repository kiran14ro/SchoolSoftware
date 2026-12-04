from datetime import date
from decimal import Decimal

from django.test import TestCase

from apps.students.models import AcademicYear, ClassRoom, Student
from apps.payments.services import process_payment
from apps.fees.models import FeeHead, FeeStructure, Invoice, InvoiceItem
from apps.fees.services import FeeCalculationService, resync_class_charges


class ClassFeeSourceOfTruthTests(TestCase):
    """/finance/class-fee (FeeStructure) is the single source of truth for
    /finance/finance-collection projections; history stays frozen."""

    def setUp(self):
        self.year = AcademicYear.objects.create(
            name='2095/2096', start_date='2038-04-01',
            end_date='2039-03-31', is_current=True,
        )
        self.room5 = ClassRoom.objects.create(name='Test-Class5', order=95)
        self.room10 = ClassRoom.objects.create(name='Test-Class10', order=94)
        self.tuition = FeeHead.objects.create(name='Tuition SOT', code='TSOT', condition='monthly', frequency='monthly')
        FeeStructure.objects.create(class_room=self.room5, academic_year=self.year, fee_head=self.tuition, amount=Decimal('1600.00'))
        FeeStructure.objects.create(class_room=self.room10, academic_year=self.year, fee_head=self.tuition, amount=Decimal('2000.00'))
        self.s5 = Student.objects.create(admission_no='TST500', first_name='K', last_name='C', current_class=self.room5, academic_year=self.year)
        self.s10 = Student.objects.create(admission_no='TST501', first_name='M', last_name='D', current_class=self.room10, academic_year=self.year)

    def _months(self, calc):
        return {l['month']: l for h in calc['fee_heads'] for l in h['months']}

    def test_tc1_added_heading_applies_to_its_class_only(self):
        calc_before = FeeCalculationService(self.s5, self.year, 'Bhadra').calculate()
        self.assertNotIn('Sports SOT', [h['name'] for h in calc_before['fee_heads']])

        sports = FeeHead.objects.create(name='Sports SOT', code='SPT1', condition='monthly', frequency='monthly')
        FeeStructure.objects.create(class_room=self.room5, academic_year=self.year, fee_head=sports, amount=Decimal('500.00'))

        calc5 = FeeCalculationService(self.s5, self.year, 'Bhadra').calculate()
        names5 = {h['name']: h for h in calc5['fee_heads']}
        self.assertIn('Sports SOT', names5)
        self.assertEqual(names5['Sports SOT']['amount_per_month'], Decimal('500.00'))
        # Class 10 must NOT receive Class 5's new heading
        calc10 = FeeCalculationService(self.s10, self.year, 'Bhadra').calculate()
        self.assertNotIn('Sports SOT', [h['name'] for h in calc10['fee_heads']])

    def test_tc2_tc5_amount_change_updates_new_and_freezes_history(self):
        # Historical Baisakh charge, partially paid -> due 600
        inv = Invoice.objects.create(student=self.s5, academic_year=self.year, invoice_no='INV-S1',
                                     issue_date=date(2026, 6, 1), due_date=date(2026, 6, 30))
        InvoiceItem.objects.create(invoice=inv, fee_head=self.tuition, amount=Decimal('1600.00'), month='Baisakh')
        process_payment(student=self.s5, academic_year=self.year, amount=Decimal('1000.00'),
                        payment_mode='Cash', date=date(2026, 7, 1), date_bs='2083-03-16',
                        invoice_items=[{'invoice_id': inv.id, 'fee_head_id': self.tuition.id, 'month': 'Baisakh'}])

        # Admin changes class fee 1600 -> 1800
        fs = FeeStructure.objects.get(class_room=self.room5, fee_head=self.tuition)
        fs.amount = Decimal('1800.00')
        fs.save()
        resync_class_charges(fee_head=self.tuition, class_room_id=self.room5.id,
                             academic_year_id=self.year.id, structure_amount=Decimal('1800.00'))

        calc = FeeCalculationService(self.s5, self.year, 'Jestha').calculate()
        months = self._months(calc)
        # New applicable charge uses the updated config
        self.assertEqual(months['Jestha']['amount'], Decimal('1800.00'))
        # Historical charge & previous due untouched
        self.assertEqual(months['Baisakh']['amount'], Decimal('1600.00'))
        prev = {(r['month'], r['due']) for r in calc['previous_dues']}
        self.assertIn(('Baisakh', Decimal('600.00')), prev)

    def test_tc3_deactivated_heading_stops_new_charges_keeps_history(self):
        comp = FeeHead.objects.create(name='Computer SOT', code='CMP2', condition='monthly', frequency='monthly')
        FeeStructure.objects.create(class_room=self.room5, academic_year=self.year, fee_head=comp, amount=Decimal('900.00'))
        inv = Invoice.objects.create(student=self.s5, academic_year=self.year, invoice_no='INV-S2',
                                     issue_date=date(2026, 6, 1), due_date=date(2026, 6, 30))
        InvoiceItem.objects.create(invoice=inv, fee_head=comp, amount=Decimal('900.00'), month='Ashwin')

        comp.is_active = False
        comp.save()

        calc = FeeCalculationService(self.s5, self.year, 'Ashwin').calculate()
        # The head must NOT project new charges for other months anymore
        comp_entry = next((h for h in calc['fee_heads'] if h['id'] == comp.id), None)
        self.assertIsNotNone(comp_entry)  # kept only via orphan sweep
        self.assertEqual({l['month'] for l in comp_entry['months']}, {'Ashwin'})
        self.assertEqual(comp_entry['total_due'], Decimal('900.00'))
        # future month projection must not exist
        calc_later = FeeCalculationService(self.s5, self.year, 'Falgun').calculate()
        later_comp = next((h for h in calc_later['fee_heads'] if h['id'] == comp.id), None)
        if later_comp is not None:
            self.assertEqual({l['month'] for l in later_comp['months']} & {'Falgun'}, set())

    def test_tc4_class_isolation_of_amounts(self):
        c5 = FeeCalculationService(self.s5, self.year, 'Ashadh').calculate()
        c10 = FeeCalculationService(self.s10, self.year, 'Ashadh').calculate()
        m5 = self._months(c5)['Ashadh']['amount']
        m10 = self._months(c10)['Ashadh']['amount']
        self.assertEqual(m5, Decimal('1600.00'))
        self.assertEqual(m10, Decimal('2000.00'))

    def test_tc6_engine_reads_live_config_each_call(self):
        months = FeeCalculationService(self.s5, self.year, 'Falgun').calculate()['summary']
        self.assertGreater(months['total_required_all_months'], 0)
        FeeStructure.objects.filter(class_room=self.room5, fee_head=self.tuition).update(amount=Decimal('2500.00'))
        fresh = FeeCalculationService(self.s5, self.year, 'Falgun').calculate()
        self.assertEqual(self._months(fresh)['Falgun']['amount'], Decimal('2500.00'))
