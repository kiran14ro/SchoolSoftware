from django.core.management.base import BaseCommand
from django.db import transaction

from apps.accounting.models import ChartOfAccount


ACCOUNTS = [
    # Assets (10000-19999)
    {'code': '11000', 'name': 'Current Assets', 'account_type': 'Asset', 'is_group': True, 'parent_code': None},
    {'code': '11100', 'name': 'Cash in Hand', 'account_type': 'Asset', 'is_group': False, 'parent_code': '11000'},
    {'code': '11200', 'name': 'Petty Cash', 'account_type': 'Asset', 'is_group': False, 'parent_code': '11000'},
    {'code': '11300', 'name': 'Bank Accounts', 'account_type': 'Asset', 'is_group': False, 'parent_code': '11000'},
    {'code': '11400', 'name': 'Student Accounts Receivable', 'account_type': 'Asset', 'is_group': False, 'parent_code': '11000'},
    {'code': '11500', 'name': 'Advance & Prepayments', 'account_type': 'Asset', 'is_group': False, 'parent_code': '11000'},
    {'code': '11600', 'name': 'Inventory', 'account_type': 'Asset', 'is_group': False, 'parent_code': '11000'},

    {'code': '12000', 'name': 'Fixed Assets', 'account_type': 'Asset', 'is_group': True, 'parent_code': None},
    {'code': '12100', 'name': 'Land & Building', 'account_type': 'Asset', 'is_group': False, 'parent_code': '12000'},
    {'code': '12200', 'name': 'Furniture & Fixtures', 'account_type': 'Asset', 'is_group': False, 'parent_code': '12000'},
    {'code': '12300', 'name': 'Computers & Equipment', 'account_type': 'Asset', 'is_group': False, 'parent_code': '12000'},
    {'code': '12400', 'name': 'Vehicles', 'account_type': 'Asset', 'is_group': False, 'parent_code': '12000'},

    {'code': '13000', 'name': 'Other Assets', 'account_type': 'Asset', 'is_group': True, 'parent_code': None},
    {'code': '13100', 'name': 'Security Deposits', 'account_type': 'Asset', 'is_group': False, 'parent_code': '13000'},
    {'code': '13200', 'name': 'TDS Receivable', 'account_type': 'Asset', 'is_group': False, 'parent_code': '13000'},

    # Liabilities (20000-29999)
    {'code': '21000', 'name': 'Current Liabilities', 'account_type': 'Liability', 'is_group': True, 'parent_code': None},
    {'code': '21100', 'name': 'Advance Fee', 'account_type': 'Liability', 'is_group': False, 'parent_code': '21000'},
    {'code': '21200', 'name': 'Security Deposit from Students', 'account_type': 'Liability', 'is_group': False, 'parent_code': '21000'},
    {'code': '21300', 'name': 'Salary Payable', 'account_type': 'Liability', 'is_group': False, 'parent_code': '21000'},
    {'code': '21400', 'name': 'Accounts Payable', 'account_type': 'Liability', 'is_group': False, 'parent_code': '21000'},
    {'code': '21500', 'name': 'Tax Payable', 'account_type': 'Liability', 'is_group': False, 'parent_code': '21000'},
    {'code': '21600', 'name': 'PF/SSF Payable', 'account_type': 'Liability', 'is_group': False, 'parent_code': '21000'},

    {'code': '22000', 'name': 'Long Term Liabilities', 'account_type': 'Liability', 'is_group': True, 'parent_code': None},
    {'code': '22100', 'name': 'Bank Loan', 'account_type': 'Liability', 'is_group': False, 'parent_code': '22000'},
    {'code': '22200', 'name': 'Other Liabilities', 'account_type': 'Liability', 'is_group': False, 'parent_code': '22000'},

    # Equity (30000-39999)
    {'code': '31000', 'name': 'Capital Account', 'account_type': 'Equity', 'is_group': True, 'parent_code': None},
    {'code': '31100', 'name': "Owner's Capital", 'account_type': 'Equity', 'is_group': False, 'parent_code': '31000'},
    {'code': '31200', 'name': 'Retained Earnings', 'account_type': 'Equity', 'is_group': False, 'parent_code': '31000'},

    # Income (40000-49999)
    {'code': '41000', 'name': 'Fee Income', 'account_type': 'Income', 'is_group': True, 'parent_code': None},
    {'code': '41100', 'name': 'Admission Fee', 'account_type': 'Income', 'is_group': False, 'parent_code': '41000'},
    {'code': '41200', 'name': 'Tuition Fee', 'account_type': 'Income', 'is_group': False, 'parent_code': '41000'},
    {'code': '41300', 'name': 'Exam Fee', 'account_type': 'Income', 'is_group': False, 'parent_code': '41000'},
    {'code': '41400', 'name': 'Transport Fee', 'account_type': 'Income', 'is_group': False, 'parent_code': '41000'},
    {'code': '41500', 'name': 'Hostel Fee', 'account_type': 'Income', 'is_group': False, 'parent_code': '41000'},
    {'code': '41600', 'name': 'Library Fee', 'account_type': 'Income', 'is_group': False, 'parent_code': '41000'},
    {'code': '41700', 'name': 'Computer Lab Fee', 'account_type': 'Income', 'is_group': False, 'parent_code': '41000'},
    {'code': '41800', 'name': 'Late Fee Fine', 'account_type': 'Income', 'is_group': False, 'parent_code': '41000'},
    {'code': '41900', 'name': 'Other Fee', 'account_type': 'Income', 'is_group': False, 'parent_code': '41000'},

    {'code': '42000', 'name': 'Other Income', 'account_type': 'Income', 'is_group': True, 'parent_code': None},
    {'code': '42100', 'name': 'Donation/Sponsorship', 'account_type': 'Income', 'is_group': False, 'parent_code': '42000'},
    {'code': '42200', 'name': 'Interest Income', 'account_type': 'Income', 'is_group': False, 'parent_code': '42000'},
    {'code': '42300', 'name': 'Miscellaneous Income', 'account_type': 'Income', 'is_group': False, 'parent_code': '42000'},

    # Expenses (50000-59999)
    {'code': '51000', 'name': 'Operating Expenses', 'account_type': 'Expense', 'is_group': True, 'parent_code': None},
    {'code': '51100', 'name': 'Salary & Benefits', 'account_type': 'Expense', 'is_group': False, 'parent_code': '51000'},
    {'code': '51200', 'name': 'Electricity', 'account_type': 'Expense', 'is_group': False, 'parent_code': '51000'},
    {'code': '51300', 'name': 'Water', 'account_type': 'Expense', 'is_group': False, 'parent_code': '51000'},
    {'code': '51400', 'name': 'Internet & Telephone', 'account_type': 'Expense', 'is_group': False, 'parent_code': '51000'},
    {'code': '51500', 'name': 'Fuel & Transportation', 'account_type': 'Expense', 'is_group': False, 'parent_code': '51000'},
    {'code': '51600', 'name': 'Stationery & Printing', 'account_type': 'Expense', 'is_group': False, 'parent_code': '51000'},
    {'code': '51700', 'name': 'Repairs & Maintenance', 'account_type': 'Expense', 'is_group': False, 'parent_code': '51000'},
    {'code': '51800', 'name': 'Rent', 'account_type': 'Expense', 'is_group': False, 'parent_code': '51000'},
    {'code': '51900', 'name': 'Insurance', 'account_type': 'Expense', 'is_group': False, 'parent_code': '51000'},

    {'code': '52000', 'name': 'Administrative Expenses', 'account_type': 'Expense', 'is_group': True, 'parent_code': None},
    {'code': '52100', 'name': 'Office Supplies', 'account_type': 'Expense', 'is_group': False, 'parent_code': '52000'},
    {'code': '52200', 'name': 'Legal & Professional Fees', 'account_type': 'Expense', 'is_group': False, 'parent_code': '52000'},
    {'code': '52300', 'name': 'Bank Charges', 'account_type': 'Expense', 'is_group': False, 'parent_code': '52000'},
    {'code': '52400', 'name': 'Audit Fees', 'account_type': 'Expense', 'is_group': False, 'parent_code': '52000'},

    {'code': '53000', 'name': 'Other Expenses', 'account_type': 'Expense', 'is_group': True, 'parent_code': None},
    {'code': '53100', 'name': 'Depreciation', 'account_type': 'Expense', 'is_group': False, 'parent_code': '53000'},
    {'code': '53200', 'name': 'Miscellaneous Expenses', 'account_type': 'Expense', 'is_group': False, 'parent_code': '53000'},
]


class Command(BaseCommand):
    help = 'Seed the Chart of Accounts with Nepal-standard structure'

    @transaction.atomic
    def handle(self, *args, **options):
        created = 0
        skipped = 0

        for acc in ACCOUNTS:
            parent = None
            if acc['parent_code']:
                try:
                    parent = ChartOfAccount.objects.get(code=acc['parent_code'])
                except ChartOfAccount.DoesNotExist:
                    self.stdout.write(
                        self.style.WARNING(f"Parent {acc['parent_code']} not found for {acc['code']}, creating as top-level")
                    )

            _, is_new = ChartOfAccount.objects.get_or_create(
                code=acc['code'],
                defaults={
                    'name': acc['name'],
                    'account_type': acc['account_type'],
                    'is_group': acc['is_group'],
                    'parent': parent,
                }
            )

            if is_new:
                created += 1
            else:
                skipped += 1

        self.stdout.write(
            self.style.SUCCESS(f'Chart of Accounts seeded: {created} created, {skipped} already exist')
        )
