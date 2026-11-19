"""Seed default income categories (mapped to chart of accounts) and income
RBAC permissions. Idempotent: safe to run repeatedly."""
from django.core.management.base import BaseCommand
from django.db import transaction

from apps.accounting.models import ChartOfAccount
from apps.accounts.models import Permission, Role
from apps.income.models import IncomeCategory

INCOME_PERMISSIONS = [
    ('income.view', 'View Income'),
    ('income.create', 'Create Income'),
    ('income.edit', 'Edit Income'),
    ('income.approve', 'Approve Income'),
    ('income.post', 'Post Income'),
    ('income.cancel', 'Cancel Income'),
    ('income.reverse', 'Reverse Income'),
    ('income.delete', 'Delete Income'),
    ('income.export', 'Export Income'),
    ('income.print', 'Print Income Receipt'),
    ('income.viewLedger', 'View Income Ledger/Journal'),
]

# (category_name, code, account_code_to_use_or_create, account_name, tax_applicable)
CATEGORIES = [
    ('Student Fee', 'STUDENT_FEE', '41200', 'Tuition Fee', False),
    ('Admission Fee', 'ADMISSION_FEE', '41100', 'Admission Fee', False),
    ('Exam Fee', 'EXAM_FEE', '41300', 'Exam Fee', False),
    ('Transport Fee', 'TRANSPORT_FEE', '41400', 'Transport Fee', False),
    ('Hostel Fee', 'HOSTEL_FEE', '41500', 'Hostel Fee', False),
    ('Library Fee', 'LIBRARY_FEE', '41600', 'Library Fee', False),
    ('Computer Lab Fee', 'COMPUTER_LAB_FEE', '41700', 'Computer Lab Fee', False),
    ('Late Fee', 'LATE_FEE', '41800', 'Late Fee Fine', False),
    ('Library Fine', 'LIBRARY_FINE', '41901', 'Library Fine', False),
    ('Application Fee', 'APPLICATION_FEE', '41902', 'Application Fee', False),
    ('Registration Fee', 'REGISTRATION_FEE', '41903', 'Registration Fee', False),
    ('Sale of Forms', 'SALE_FORMS', '41904', 'Sale of Forms', False),
    ('Sale of Books', 'SALE_BOOKS', '41905', 'Sale of Books', False),
    ('Sale of Uniform', 'SALE_UNIFORM', '41906', 'Sale of Uniform', False),
    ('Sale of Stationery', 'SALE_STATIONERY', '41907', 'Sale of Stationery', False),
    ('Certificate Charge', 'CERTIFICATE_CHARGE', '41908', 'Certificate Issuance Fee', False),
    ('Donation', 'DONATION', '42100', 'Donation/Sponsorship', False),
    ('Grant', 'GRANT', '42101', 'Grant Income', False),
    ('Sponsorship', 'SPONSORSHIP', '42102', 'Sponsorship Income', False),
    ('Interest Income', 'INTEREST', '42200', 'Interest Income', False),
    ('Rental Income', 'RENTAL', '42301', 'Rental Income', False),
    ('Event Income', 'EVENT', '42302', 'Event Income', False),
    ('Miscellaneous Income', 'MISC', '42300', 'Miscellaneous Income', False),
    ('Other Income', 'OTHER', '42300', 'Miscellaneous Income', False),
]


def _get_or_create_account(code, name, account_type, parent_code=None):
    acc = ChartOfAccount.objects.filter(code=code).first()
    if acc:
        return acc
    parent = None
    if parent_code:
        parent = ChartOfAccount.objects.filter(code=parent_code).first()
    return ChartOfAccount.objects.create(
        code=code, name=name, account_type=account_type,
        is_group=False, parent=parent,
    )


class Command(BaseCommand):
    help = 'Seed default income categories, account mapping and RBAC permissions'

    @transaction.atomic
    def handle(self, *args, **options):
        # --- default categories + account mapping --------------------------
        for name, code, acc_code, acc_name, tax in CATEGORIES:
            account = None
            if acc_code in ('41901', '41902', '41903', '41904', '41905', '41906', '41907'):
                account = _get_or_create_account(acc_code, acc_name, 'Income', parent_code='41900')
            elif acc_code in ('42101', '42102'):
                account = _get_or_create_account(acc_code, acc_name, 'Income', parent_code='42000')
            elif acc_code in ('42301', '42302'):
                account = _get_or_create_account(acc_code, acc_name, 'Income', parent_code='42000')
            else:
                account = ChartOfAccount.objects.filter(code=acc_code).first()
                if not account:
                    account = ChartOfAccount.objects.filter(
                        account_type='Income', is_group=False, name=acc_name
                    ).first()
                if not account:
                    account = _get_or_create_account(acc_code, acc_name, 'Income', parent_code='42000')

            IncomeCategory.objects.update_or_create(
                code=code,
                defaults={
                    'name': name,
                    'income_account': account,
                    'default_payment_method': 'Cash',
                    'tax_applicable': tax,
                    'tax_rate': 0,
                    'is_active': True,
                    'description': f'Default income category: {name}',
                },
            )
        self.stdout.write(self.style.SUCCESS(f'Seeded {len(CATEGORIES)} income categories'))

        # --- RBAC permissions ----------------------------------------------
        perms = {}
        for codename, name in INCOME_PERMISSIONS:
            perm, _ = Permission.objects.get_or_create(
                codename=codename, defaults={'name': name, 'module': 'income'}
            )
            perms[codename] = perm

        admin_role, _ = Role.objects.get_or_create(name='Admin', defaults={'is_system': True})
        admin_role.permissions.add(*perms.values())

        accountant_role, _ = Role.objects.get_or_create(name='Accountant', defaults={'is_system': True})
        accountant_perm_names = [
            'income.view', 'income.create', 'income.edit',
            'income.cancel', 'income.export', 'income.print', 'income.viewLedger',
        ]
        accountant_role.permissions.add(*[perms[c] for c in accountant_perm_names])
        self.stdout.write(self.style.SUCCESS('Income RBAC permissions seeded (Accountant: record/edit/print only; Admin: approve/post/reverse)'))