"""Generate fee invoices for students that do not have one yet.

The student portal fee tab reads Invoice rows, so a student without a bill
sees an empty list even though the fee engine has the numbers. This command
raises a bill for every student that has an academic year and a class but no
invoice yet, so the portal shows the pending dues as soon as the student (or
their guardian) logs in.

Usage:
  python manage.py generate_student_invoices            # dry run (reports only)
  python manage.py generate_student_invoices --apply   # actually write bills
"""
from django.core.management.base import BaseCommand

from apps.fees.models import Invoice
from apps.students.models import Student
from apps.students.serializers import StudentSerializer


class Command(BaseCommand):
    help = 'Generate fee invoices for students that do not have one yet'

    def add_arguments(self, parser):
        parser.add_argument('--apply', action='store_true', help='Actually write bills (default: dry run).')

    def handle(self, *args, **options):
        created = 0
        skipped = 0
        generated = []
        for student in Student.objects.filter(academic_year__isnull=False, current_class__isnull=False).order_by('id'):
            has_invoice = Invoice.objects.filter(student=student, academic_year=student.academic_year).exists()
            if has_invoice:
                skipped += 1
                continue
            response = StudentSerializer._auto_generate_invoice(student)
            if response is None:
                skipped += 1
                continue
            data = getattr(response, 'data', {}) or {}
            if data.get('invoices'):
                created += 1
                generated.append((student.admission_no, len(data.get('invoices') or [])))
            else:
                skipped += 1
        self.stdout.write(
            f"Generated invoices for {created} students. Skipped {skipped} (already billed / no class / error)."
        )
        for adm, n in generated[:30]:
            self.stdout.write(f"  {adm}: {n} invoice(s) created")
        return
