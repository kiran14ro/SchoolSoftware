"""Re-label exams to match the Exam Fee collection calendar."""
from django.core.management.base import BaseCommand

from apps.examination.exam_schedule import align_exams_for_year, exam_schedule_months, serial_exam_names
from apps.examination.models import Exam
from apps.students.models import AcademicYear


class Command(BaseCommand):
    help = (
        'Align Examination Setup with the Exam Fee collection months '
        '(e.g. Ashadh=First Terminal, Ashwin=Second Terminal, '
        'Poush=Third Terminal, Chaitra=Final Examination). '
        'Existing exams and billed charges are kept, only re-labelled.'
    )

    def handle(self, *args, **options):
        months = exam_schedule_months()
        self.stdout.write(f'Exam Fee months: {", ".join(months)}')
        self.stdout.write(f'Serial labels:   {", ".join(serial_exam_names(months))}')

        for year in AcademicYear.objects.all().order_by('id'):
            if not Exam.objects.filter(academic_year=year).exists():
                continue
            aligned = align_exams_for_year(year, months=months)
            summary = ', '.join(
                f'{code}={exam.month} ({exam.name})' for code, exam in aligned.items()
            )
            self.stdout.write(self.style.SUCCESS(f'{year.name}: {summary}'))

        self.stdout.write(self.style.SUCCESS('Exam schedule aligned.'))
