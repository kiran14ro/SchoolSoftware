"""Editing a student must never fail because another student shares their name.

The old StudentSerializer rejected an update whenever first_name/last_name
matched another row, so the Android edit form (which posted the whole record)
answered "A student with this name already exists" even when the clerk only
changed a phone number. admission_no is the real unique key; a name is not.
"""
from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.students.models import Student

User = get_user_model()


class StudentUpdateTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        admin = User.objects.create_user(
            username='student-editor', password='x', role='ADMIN')
        self.client.force_authenticate(admin)
        self.first = Student.objects.create(
            admission_no='EDU001', first_name='Sita', last_name='Thapa',
            phone='9800000001')
        self.second = Student.objects.create(
            admission_no='EDU002', first_name='Sita', last_name='Thapa',
            phone='9800000002')

    def test_partial_update_with_same_name_as_another_student(self):
        """Android sends only the edited field on an update."""
        response = self.client.patch(
            f'/api/students/{self.second.id}/',
            {'phone': '9811111111'},
            format='json',
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.second.refresh_from_db()
        self.assertEqual(self.second.phone, '9811111111')

    def test_full_update_with_duplicate_name_is_allowed(self):
        """Even a full POST of the name fields must not be treated as a clash."""
        response = self.client.patch(
            f'/api/students/{self.second.id}/',
            {'first_name': 'Sita', 'last_name': 'Thapa', 'phone': '9822222222'},
            format='json',
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.second.refresh_from_db()
        self.assertEqual(self.second.phone, '9822222222')
