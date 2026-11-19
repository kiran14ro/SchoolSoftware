from decimal import ROUND_HALF_UP, Decimal

from django.db import migrations

CENT = Decimal('0.01')

# The old `_build` wrote the *percentages* into the payslip's `deductions` JSON
# while storing the money in `total_deductions`. So a slip could carry
# `{"Provident Fund": 10, "Social Security Fund": 10, "CIT": 1}` - which adds up
# to 21 - beside a total of 2.10. The stored number was always right; the
# breakdown beside it was the percentages.
#
# That is not cosmetic. The printed slip folds those headings, so every payslip
# generated before the deduction engine existed shows "Provident Fund -10"
# against "Total deducted -2.10" - which reads as the school owing the teacher
# Rs 8 and is exactly the sort of thing that ends up in a complaint.
#
# Rather than trust the stored percentages, the amounts are recomputed from the
# figures the slip itself already records: its own basic salary and the
# percentages on the structure it was run from. The gap between that and the
# charged total, if any, is shown as one honest "Other deductions" row so the
# printed items still add up to what was actually taken.
#
# Payslips that already carry `PayrollDeduction` lines are left completely
# alone: those were written by the engine, and the lines are the record.
STATUTORY_HEADINGS = [
    ('Provident Fund', 'pf_deduct_percent'),
    ('Social Security Fund', 'ssf_deduct_percent'),
    # History used the short "CIT"; the engine writes the full name. Both are
    # listed so a slip saved by either is understood.
    ('CIT', 'cit_deduct_percent'),
    ('Citizen Investment Trust', 'cit_deduct_percent'),
    ('Tax', 'tax_deduct_percent'),
    ('Income Tax (TDS)', 'tax_deduct_percent'),
]
OTHER_LABEL = 'Other deductions'


def _q(value):
    return Decimal(value or 0).quantize(CENT, rounding=ROUND_HALF_UP)


def repair_percent_headings(apps, schema_editor):
    Payslip = apps.get_model('hr', 'Payslip')
    PayrollDeduction = apps.get_model('hr', 'PayrollDeduction')

    seen = set(PayrollDeduction.objects.values_list('payslip_id', flat=True))
    fixed = 0
    for slip in Payslip.objects.exclude(deductions={}).iterator():
        if slip.id in seen:
            continue

        stored = slip.deductions or {}
        try:
            head_sum = sum((_q(v) for v in stored.values()), Decimal('0'))
        except Exception:
            # Not a dict of numbers we can read. Leave it for a human.
            continue
        total = _q(slip.total_deductions)
        if head_sum == total:
            continue  # already money

        structure = slip.salary_structure
        basic = _q(slip.basic_salary)

        rebuilt, claimed = {}, Decimal('0')
        for label, percent_field in STATUTORY_HEADINGS:
            if label not in stored:
                continue
            # Two labels can map to the same percent field (Tax / Income Tax);
            # only the first one present is charged.
            if any(lbl in rebuilt for lbl, f in STATUTORY_HEADINGS if f == percent_field):
                continue
            amount = _q(basic * _q(getattr(structure, percent_field)) / 100)
            if amount:
                rebuilt[label] = str(amount)
                claimed += amount

        gap = total - claimed
        if gap < 0:
            # The recomputed statutory lines overshoot what was charged, so the
            # charged figure is the one to trust. Scale them back to it.
            if claimed:
                scale = total / claimed
                rebuilt = {k: str(_q(_q(v) * scale)) for k, v in rebuilt.items()}
            else:
                rebuilt = {}
            gap = total - sum((_q(v) for v in rebuilt.values()), Decimal('0'))
        if gap and (rebuilt or stored):
            rebuilt[OTHER_LABEL] = str(_q(gap))

        if rebuilt != stored:
            slip.deductions = rebuilt
            slip.save(update_fields=['deductions'])
            fixed += 1

    return fixed


def keep_repaired_headings(apps, schema_editor):
    # One-way repair. Reverting would put the percentages back.
    pass


class Migration(migrations.Migration):

    dependencies = [
        ('hr', '0015_normalise_late_threshold'),
    ]

    operations = [
        migrations.RunPython(repair_percent_headings, keep_repaired_headings),
    ]
