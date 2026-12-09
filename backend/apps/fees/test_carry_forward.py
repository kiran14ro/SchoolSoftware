"""The Carry Forward Dues list must answer 200 with readable rows.

The viewset had no serializer_class, so DRF raised AssertionError and both the
web and Android screens showed "Request failed". This pins the endpoint.
"""
from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.fees.models import CarryForwardDue, FeeHead
from apps.students.models import AcademicYear, Student

User = get_user_model()


class CarryForwardDueApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.client.force_authenticate(User.objects.create_user(
            username='cf-admin', password='x', role='ADMIN'))
        self.from_year = AcademicYear.objects.create(
            name='2081/2082', start_date='2024-04-13', end_date='2025-04-13')
        self.to_year = AcademicYear.objects.create(
            name='2082/2083', start_date='2025-04-14', end_date='2026-04-13')
        self.student = Student.objects.create(
            admission_no='CF001', first_name='Ram', last_name='Sharma')
        self.head = FeeHead.objects.create(name='Tuition', code='TUI')
        CarryForwardDue.objects.create(
            student=self.student,
            from_academic_year=self.from_year,
            to_academic_year=self.to_year,
            fee_head=self.head,
            fee_head_name='Tuition',
            original_amount=500,
            paid_amount=400,
            due_amount=100,
        )

    def test_list_returns_rows_with_display_names(self):
        response = self.client.get(
            '/api/fees/carry-forward-dues/',
            {'to_academic_year': self.to_year.id},
        )

        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.data['count'], 1)
        row = response.data['results'][0]
        self.assertEqual(row['student_name'], 'Ram Sharma')
        self.assertEqual(row['admission_no'], 'CF001')
        self.assertEqual(row['to_academic_year_name'], '2082/2083')
        self.assertEqual(float(row['due_amount']), 100.0)
