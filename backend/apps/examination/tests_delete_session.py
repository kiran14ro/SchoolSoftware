from datetime import date, time

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.examination.models import (
    ClassRoutine, Exam, ExamPlacement, ExamType, MarksEntry, ProgressCard,
    Remark, Subject,
)
from apps.students.models import AcademicYear, ClassRoom, Student


class DeleteSessionDataTests(TestCase):
    def setUp(self):
        user = get_user_model().objects.create_user(username='deleter', password='x')
        self.client = APIClient()
        self.client.force_authenticate(user)
        self.year = AcademicYear.objects.create(
            name='2090/2091', start_date=date(2033, 4, 14),
            end_date=date(2034, 4, 13), is_current=True,
        )
        self.other_year = AcademicYear.objects.create(
            name='2091/2092', start_date=date(2034, 4, 14),
            end_date=date(2035, 4, 13),
        )
        self.room = ClassRoom.objects.create(name='Ten', order=1)
        self.student = Student.objects.create(
            admission_no='A1', first_name='Ram', last_name='Thapa',
            current_class=self.room, academic_year=self.year,
        )
        self.exam_type = ExamType.objects.create(
            name='First Terminal', code='TERM1', academic_year=self.year, month='Ashadh', order=1,
        )
        self.subject = Subject.objects.create(
            name='English', code='ENG', academic_year=self.year, full_marks=100,
        )
        self.exam = Exam.objects.create(
            name='First Terminal 2090/2091', exam_type=self.exam_type,
            academic_year=self.year, class_room=self.room,
            start_date=date(2033, 6, 25), end_date=date(2033, 7, 2),
        )
        MarksEntry.objects.create(exam=self.exam, student=self.student, subject=self.subject, theory_marks=80)
        ProgressCard.objects.create(
            exam=self.exam, student=self.student, total_marks_obtained=80,
            total_full_marks=100, percentage=80, grade='A', grade_point=4,
            rank=1, gpa=4,
        )
        Remark.objects.create(exam=self.exam, student=self.student, gpa=4, percentage=80, grade='A')
        ClassRoutine.objects.create(
            academic_year=self.year, class_room=self.room, day='Sunday',
            period_number=1, start_time=time(9, 0), end_time=time(10, 0), subject=self.subject,
        )
        ExamPlacement.objects.create(academic_year=self.year, student=self.student)

        # Another session's data must survive.
        other_exam = Exam.objects.create(
            name='Final 2091/2092', exam_type=self.exam_type,
            academic_year=self.other_year, start_date=date(2035, 3, 1), end_date=date(2035, 3, 8),
        )
        MarksEntry.objects.create(exam=other_exam, student=self.student, subject=self.subject, theory_marks=70)

        self.url = '/api/examination/exams/delete_session_data/'

    def test_deletes_only_the_selected_session_data(self):
        resp = self.client.post(self.url, {'academic_year': self.year.id}, format='json')
        self.assertEqual(resp.status_code, 200, resp.content)

        self.assertFalse(Exam.objects.filter(academic_year=self.year).exists())
        self.assertFalse(MarksEntry.objects.filter(exam__academic_year=self.year).exists())
        self.assertFalse(ProgressCard.objects.filter(exam__academic_year=self.year).exists())
        self.assertFalse(Remark.objects.filter(exam__academic_year=self.year).exists())
        self.assertFalse(ClassRoutine.objects.filter(academic_year=self.year).exists())
        self.assertFalse(ExamPlacement.objects.filter(academic_year=self.year).exists())

        # Setup survives.
        self.assertTrue(ExamType.objects.filter(id=self.exam_type.id).exists())
        self.assertTrue(Subject.objects.filter(id=self.subject.id).exists())

        # Other session untouched.
        self.assertTrue(Exam.objects.filter(academic_year=self.other_year).exists())
        self.assertEqual(MarksEntry.objects.filter(exam__academic_year=self.other_year).count(), 1)

    def test_requires_a_year(self):
        resp = self.client.post(self.url, {}, format='json')
        self.assertEqual(resp.status_code, 400)
