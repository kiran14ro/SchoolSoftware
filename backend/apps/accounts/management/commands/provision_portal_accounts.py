"""Create portal logins (student + parent) for every student missing one.

Called after migrations / code changes so a school with existing student rows
ends up with working portal credentials without anyone having to re-enter the
admission form. Safe to re-run: provisioning is idempotent and never duplicates.
"""
from django.core.management.base import BaseCommand

from apps.students.models import Student
from apps.students.serializers import StudentSerializer


class Command(BaseCommand):
    help = "Provision student + parent portal logins for all students"

    def handle(self, *args, **options):
        created_students = 0
        provisioned = 0
        skipped = 0
        for student in Student.objects.all().order_by('id'):
            before_user_id = student.user_id
            user, portal_password, parent_user, parent_password = StudentSerializer._provision_portal_accounts(student)
            if user is None:
                skipped += 1
                continue
            if not before_user_id:
                created_students += 1
            provisioned += 1
            if portal_password and not before_user_id:
                self.stdout.write(
                    f"STUDENT LOGIN  {student.admission_no}: username={user.username} password={portal_password}"
                )
            if parent_user is not None and parent_password:
                self.stdout.write(
                    f"PARENT LOGIN   {student.admission_no}: username={parent_user.username} password={parent_password}"
                )
        self.stdout.write(
            f"Provisioned portal accounts for {provisioned} students "
            f"({created_students} new student accounts created)."
        )
