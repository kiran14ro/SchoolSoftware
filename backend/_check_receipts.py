"""Standalone check: every receipt builds and reports honestly.

Run with:  python manage.py shell < _check_receipts.py
"""
from decimal import Decimal

from apps.payments.models import Payment, PaymentItem
from apps.payments.services import build_payment_receipt

payments = list(Payment.objects.select_related('student', 'academic_year').order_by('-id'))
ok = bad = 0
identity_failures = []
messages = []

for p in payments:
    try:
        r = build_payment_receipt(p)
    except Exception as exc:
        bad += 1
        messages.append(f'payment {p.id} ({p.payment_no}) FAILED: {type(exc).__name__}: {exc}')
        continue
    ok += 1
    for row in r['current_items']:
        lhs = row['gross'] - row['discount'] + row['fine'] - row['fine_waived']
        if abs(lhs - row['net']) > Decimal('0.005'):
            identity_failures.append((p.id, row['fee_head'], lhs, row['net']))

fine_mismatch = list(
    PaymentItem.objects.exclude(fine=0)
    .exclude(fine=__import__('django.db.models', fromlist=['F']).F('line_fine'))
    .values_list('id', 'fine', 'line_fine')[:5])

lines = []
lines.append(f'receipts built: {ok} ok, {bad} failed (of {len(payments)} payments)')
for m in messages[:8]:
    lines.append('  ' + m)
lines.append('PaymentItems with benefit snapshot: %d of %d' % (
    PaymentItem.objects.exclude(benefit_type='').count(), PaymentItem.objects.count()))
lines.append('PaymentItems with line totals: %d of %d' % (
    PaymentItem.objects.exclude(line_discount=None).count(), PaymentItem.objects.count()))
lines.append(f'identity failures: {len(identity_failures)}')
for f in identity_failures[:8]:
    lines.append('   %s' % (f,))
lines.append('payments where cash-covered fine != line total fine: %d (sample %s)' % (
    PaymentItem.objects.exclude(fine=0)
    .exclude(fine=__import__('django.db.models', fromlist=['F']).F('line_fine')).count(),
    fine_mismatch))

print('=====REPORT=====')
print('\n'.join(lines))
print('=====END=====')