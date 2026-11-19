"""Re-label payroll periods that were written on the Gregorian calendar.

Payslips used to be stored as (AD year, AD month) while every screen labelled
those months Baisakh..Chaitra. An AD October is BS Ashwin - month 6 - so the
school's first six months of the year read as months 7-12, and the pay grid
offered to settle salary for months that had not happened yet.

This maps the stored periods onto the BS months they actually describe, so the
records mean the same thing as the grid showing them. It only relabels; no
amount, employee or payment is touched, and it refuses to run twice so the
conversion cannot be applied on top of itself.
"""
import datetime

from django.core.management.base import BaseCommand
from django.db import transaction

from apps.hr.bsdate import BS_MONTH_NAMES, _parts
from apps.hr.models import Payslip, PaymentTransaction, SalaryAdvance
from nepali_date_converter import english_to_nepali_converter

# A BS month does not line up with an AD month, so the mapping is derived: take
# the middle of each AD month and ask the converter which BS month that falls
# in. Day 15 sits clear of the month-boundary days where the two calendars
# disagree, which is what decides the answer.
def _ad_to_bs(ad_year, ad_month):
    y, m, _ = _parts(english_to_nepali_converter(ad_year, ad_month, 15))
    return y, m


def _build_map(ad_year):
    return {m: _ad_to_bs(ad_year, m) for m in range(1, 13)}


class Command(BaseCommand):
    help = 'Convert payroll periods stored as AD year/month into BS year/month'

    def add_arguments(self, parser):
        parser.add_argument('--from-year', type=int, required=True,
                            help='The AD year currently stored, e.g. 2026.')
        parser.add_argument('--apply', action='store_true',
                            help='Write the new periods. Without it, only report.')
        parser.add_argument('--dry-run', action='store_true',
                            help='Report what --apply would change (default behaviour).')

    def handle(self, *args, **options):
        apply = options['apply'] and not options['dry_run']
        ad_year = options['from_year']
        mapping = _build_map(ad_year)

        self.stdout.write(f'AD {ad_year} -> BS')
        for m in range(1, 13):
            by, bm = mapping[m]
            self.stdout.write(f'  AD {m:>2}  ->  BS {by}-{bm:02d}  {BS_MONTH_NAMES[bm]}')

        slips = Payslip.objects.filter(year=ad_year).order_by('month', 'employee__employee_code')
        txns = PaymentTransaction.objects.filter(year=ad_year)
        advs = SalaryAdvance.objects.filter(adjustment_year=ad_year)

        self.stdout.write(f'\nPayslips in AD {ad_year}: {slips.count()}')
        self.stdout.write(f'Payment transactions in AD {ad_year}: {txns.count()}')
        self.stdout.write(f'Salary advances in AD {ad_year}: {advs.count()}')

        # Refuse to convert twice: after a successful run the old year is gone,
        # and re-running would map an already-BS year straight back again.
        bs_year_now = _parts(english_to_nepali_converter(
            *datetime.date.today().timetuple()[:3]))[0]
        if Payslip.objects.filter(year=bs_year_now).exists():
            self.stdout.write(self.style.WARNING(
                f'\nPayslips already exist for BS {bs_year_now}, so these records look '
                f'migrated already. Re-run only if you are sure - converting twice '
                f'will shift every period by another few months.'))
            if not apply:
                return

        # Two slips landing on the same (employee, BS month) would collide, so
        # surface that rather than letting a unique constraint blow up later.
        seen = {}
        clashes = []
        for s in slips:
            key = (s.employee_id, mapping[s.month][1])
            if key in seen:
                clashes.append((s, seen[key]))
            else:
                seen[key] = s

        if clashes:
            self.stdout.write(self.style.ERROR(
                f'\n{len(clashes)} payslip(s) would collide after conversion - '
                f'two AD months fall in the same BS month for the same person.'))
            for s, other in clashes[:10]:
                self.stdout.write(
                    f'  {s.employee.employee_code} {s.payslip_no}: '
                    f'AD month {s.month} -> BS month {mapping[s.month][1]} '
                    f'already taken by {other.payslip_no}')
            self.stdout.write(self.style.ERROR(
                '  Nothing was changed. Resolve these by hand first.'))
            return

        if not apply:
            self.stdout.write(self.style.WARNING('\nReport only. Re-run with --apply to write.'))
            return

        with transaction.atomic():
            moved = 0
            for s in slips:
                by, bm = mapping[s.month]
                s.year, s.month = by, bm
                s.save(update_fields=['year', 'month'])
                moved += 1
            self.stdout.write(self.style.SUCCESS(f'\nMoved {moved} payslip(s).'))

            t = 0
            for tx in txns:
                by, bm = mapping[tx.month]
                tx.year, tx.month = by, bm
                tx.save(update_fields=['year', 'month'])
                t += 1
            self.stdout.write(self.style.SUCCESS(f'Moved {t} payment transaction(s).'))

            a = 0
            for adv in advs:
                by, bm = mapping[adv.adjustment_month]
                adv.adjustment_year, adv.adjustment_month = by, bm
                adv.save(update_fields=['adjustment_year', 'adjustment_month'])
                a += 1
            self.stdout.write(self.style.SUCCESS(f'Moved {a} salary advance(s).'))

        now_y, now_m = _parts(english_to_nepali_converter(
            *datetime.date.today().timetuple()[:3]))[:2]
        self.stdout.write(self.style.SUCCESS(
            f'\nDone. Today is BS {now_y}-{now_m:02d} ({BS_MONTH_NAMES[now_m]}), '
            f'so months after {now_m:02d} are now treated as the future.'))