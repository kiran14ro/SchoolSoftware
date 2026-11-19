from datetime import date

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.examination.models import Exam, ExamType, MarksEntry, Subject
from apps.students.models import AcademicYear, ClassRoom, Section, Student


class ExcelMarksImportTests(TestCase):
    def setUp(self):
        user = get_user_model().objects.create_user(username='importer', password='x')
        self.client = APIClient()
        self.client.force_authenticate(user)
        self.year = AcademicYear.objects.create(
            name='2090/2091',
            start_date=date(2033, 4, 14),
            end_date=date(2034, 4, 13),
            is_current=True,
        )
        self.url = '/api/examination/marks/import_excel/'
        self.payload = {
            'academic_year': self.year.id,
            'class_name': 'Ten',
            'section_name': 'A',
            'exam_type_name': 'First Terminal',
            'exam_month': 'Ashadh',
            'subjects': [
                {'name': 'English', 'full_marks': 100, 'practical_marks': 0, 'has_practical': False},
                {'name': 'Science', 'full_marks': 100, 'practical_marks': 50, 'has_practical': True},
            ],
            'rows': [
                {
                    'roll_no': '1',
                    'admission_no': '',
                    'full_name': 'Ram Thapa',
                    'marks': [
                        {'subject': 'English', 'kind': 'theory', 'value': 88},
                        {'subject': 'Science', 'kind': 'theory', 'value': 70},
                        {'subject': 'Science', 'kind': 'practical', 'value': 20},
                    ],
                },
            ],
        }

    def test_creates_missing_fields_then_imports_marks(self):
        resp = self.client.post(self.url, self.payload, format='json')
        self.assertEqual(resp.status_code, 201, resp.content)

        data = resp.json()
        self.assertEqual(data['marks_saved'], 3)
        self.assertTrue(data['created']['class_room'])
        self.assertTrue(data['created']['section'])
        self.assertTrue(data['created']['exam_type'])
        self.assertEqual(sorted(data['created']['subjects']), ['English', 'Science'])
        self.assertEqual(len(data['created']['students']), 1)

        self.assertTrue(ClassRoom.objects.filter(name='Ten').exists())
        self.assertTrue(Section.objects.filter(name='A').exists())
        self.assertTrue(ExamType.objects.filter(name='First Terminal', academic_year=self.year).exists())
        self.assertTrue(Exam.objects.filter(exam_type__name='First Terminal', academic_year=self.year).exists())
        self.assertTrue(Subject.objects.filter(name='English', academic_year=self.year).exists())
        self.assertTrue(Subject.objects.filter(name='Science', academic_year=self.year).exists())
        student = Student.objects.get(first_name='Ram', last_name='Thapa')
        rows = list(
            MarksEntry.objects.filter(student=student)
            .order_by('subject__name')
            .values_list('theory_marks', 'practical_marks', 'total_marks', 'grade')
        )
        self.assertEqual([(t, p, total) for t, p, total, _grade in rows], [(88, 0, 88), (70, 20, 90)])
        # A stale total/grade ("NG") used to survive update_or_create because
        # those computed fields were not in Django's update_fields list.
        self.assertTrue(all(grade != 'NG' for _t, _p, _total, grade in rows))

    def test_same_first_name_students_are_not_merged(self):
        payload = dict(self.payload)
        payload['rows'] = [
            {
                'roll_no': '11', 'admission_no': '', 'full_name': 'Test Auto One',
                'marks': [{'subject': 'English', 'kind': 'theory', 'value': 80}],
            },
            {
                'roll_no': '12', 'admission_no': '', 'full_name': 'Test Auto Two',
                'marks': [{'subject': 'English', 'kind': 'theory', 'value': 90}],
            },
        ]
        resp = self.client.post(self.url, payload, format='json')
        self.assertEqual(resp.status_code, 201, resp.content)
        self.assertEqual(Student.objects.filter(first_name='Test').count(), 2)
        self.assertEqual(resp.json()['marks_saved'], 2)

    def test_reimport_updates_instead_of_duplicating(self):
        self.client.post(self.url, self.payload, format='json')
        resp = self.client.post(self.url, self.payload, format='json')
        self.assertEqual(resp.status_code, 201, resp.content)

        self.assertEqual(Student.objects.filter(first_name='Ram', last_name='Thapa').count(), 1)
        self.assertEqual(MarksEntry.objects.count(), 2)
        self.assertEqual(resp.json()['created']['students'], [])
