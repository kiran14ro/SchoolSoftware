from django.test import TestCase

from apps.examination.exam_schedule import align_exams_for_year, serial_exam_names
from apps.examination.models import Exam, ExamType
from apps.fees.models import FeeHead
from apps.students.models import AcademicYear


class ExamScheduleAlignmentTests(TestCase):
    def setUp(self):
        self.year = AcademicYear.objects.create(
            name='2090/2091',
            start_date='2033-04-14',
            end_date='2034-04-13',
            is_current=True,
        )
        FeeHead.objects.create(
            name='Exam Fee', code='EXM', condition='exam',
            frequency='quarterly', collection_months='Ashadh,Ashwin,Poush,Chaitra',
        )

    def test_four_quarter_calendar_gets_serial_terminal_names(self):
        self.assertEqual(
            serial_exam_names(['Ashadh', 'Ashwin', 'Poush', 'Chaitra']),
            ['First Terminal', 'Second Terminal', 'Third Terminal', 'Final Examination'],
        )

        exams = align_exams_for_year(self.year)

        self.assertEqual(
            [(code, exam.month, exam.name) for code, exam in exams.items()],
            [
                ('TERM1', 'Ashadh', 'First Terminal 2090/2091'),
                ('TERM2', 'Ashwin', 'Second Terminal 2090/2091'),
                ('TERM3', 'Poush', 'Third Terminal 2090/2091'),
                ('FINAL', 'Chaitra', 'Final Examination 2090/2091'),
            ],
        )
        self.assertEqual(Exam.objects.filter(academic_year=self.year).count(), 4)
        self.assertEqual(ExamType.objects.filter(academic_year=self.year).count(), 4)

    def test_realign_is_idempotent_and_keeps_exam_rows(self):
        first = align_exams_for_year(self.year)
        ids = {code: exam.id for code, exam in first.items()}

        second = align_exams_for_year(self.year)

        self.assertEqual({code: exam.id for code, exam in second.items()}, ids)
        self.assertEqual(Exam.objects.filter(academic_year=self.year).count(), 4)
