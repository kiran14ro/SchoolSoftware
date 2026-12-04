"""Create/refresh the seeded demo login for every supported role.

Called by start_mac.sh / start.bat after migrations so a fresh install always
has one working account per role. Passwords match the values in seed_data.py.
"""
from django.core.management.base import BaseCommand

from apps.accounts.models import User

ACCOUNTS = [
    ("admin", "admin@school.com", "admin123", "ADMIN", "System", "Admin", True, True),
    ("accountant", "accountant@schoolsoftware.com", "accountant123", "ACCOUNTANT", "Account", "User", False, False),
    ("teacher1", "teacher@school.com", "teacher123", "TEACHER", "Sita", "Thapa", False, False),
    ("staff1", "staff@school.com", "staff123", "STAFF", "Hari", "Khadka", False, False),
    ("student1", "student@school.com", "student123", "STUDENT", "Gita", "Rai", False, False),
    ("parent1", "parent@school.com", "parent123", "PARENT", "Bhim", "Lama", False, False),
    ("librarian", "librarian@school.com", "librarian123", "LIBRARIAN", "Krishna", "Poudel", False, False),
    ("receptionist", "receptionist@school.com", "receptionist123", "RECEPTIONIST", "Rita", "Gurung", False, False),
]


class Command(BaseCommand):
    help = "Ensure one working login exists for every role"

    def handle(self, *args, **options):
        for username, email, password, role, first, last, is_staff, is_superuser in ACCOUNTS:
            user, created = User.objects.get_or_create(
                username=username,
                defaults={
                    "email": email,
                    "first_name": first,
                    "last_name": last,
                    "role": role,
                    "is_staff": is_staff,
                    "is_superuser": is_superuser,
                    "is_active": True,
                    "is_verified": True,
                },
            )
            user.set_password(password)
            user.role = role
            user.is_staff = is_staff
            user.is_superuser = is_superuser
            user.is_active = True
            user.is_verified = True
            user.save()
            self.stdout.write(
                f"{'Created' if created else 'Ready  '} "
                f"{username} / {password} ({role})"
            )
