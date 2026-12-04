"""Idempotently align the RBAC tables with User.role strings.

Seed data created Role rows with display names (Admin/Accountant/Teacher) but
never created UserRole rows, so has_permission() was always false. This command
creates one Role per canonical role name and attaches every user to it.
"""
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand

from apps.accounts.models import Permission, Role, RolePermission, UserRole

User = get_user_model()

ROLE_PERMISSIONS = {
    'ADMIN': None,  # all permissions
    'ACCOUNTANT': {'fees', 'payments', 'accounts', 'reports', 'income'},
    'TEACHER': {'students', 'attendance', 'examination', 'cas', 'reports'},
    'STUDENT': {'portal'},
    'PARENT': {'portal'},
    'STAFF': {'hostel', 'transport', 'inventory', 'portal'},
    'LIBRARIAN': {'library', 'portal'},
    'RECEPTIONIST': {'students', 'fees', 'payments', 'notification', 'portal'},
}


class Command(BaseCommand):
    help = 'Create canonical roles and attach users to their role'

    def handle(self, *args, **options):
        permissions = list(Permission.objects.all())
        for role_name, modules in ROLE_PERMISSIONS.items():
            role, _ = Role.objects.get_or_create(name=role_name)
            for permission in permissions:
                if modules is None or permission.module in modules:
                    RolePermission.objects.get_or_create(role=role, permission=permission)
            self.stdout.write(f'role {role_name}: ready')

        count = 0
        for user in User.objects.all():
            role_name = getattr(user, 'role', '') or 'PARENT'
            role = Role.objects.filter(name=role_name).first()
            if role is None:
                continue
            UserRole.objects.get_or_create(user=user, role=role)
            count += 1
        self.stdout.write(self.style.SUCCESS(f'users attached to roles: {count}'))
