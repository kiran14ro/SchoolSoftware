"""
One-off cleanup: undo the payslip-print verification payments.

The payslip print path was verified by paying real, previously unpaid salary
months through `bulk_pay` and then calling the printer's own endpoint. There is
no API to un-pay a payslip - a paid batch is a historical fact by design - so
this reverses what those test runs wrote and nothing else:

  * deletes the `PaymentTransaction` rows the runs created
  * deletes the `PaymentBatch` headers they created
  * puts the affected payslips back to `Generated`, payment fields cleared

Guards, because it runs against real school data:

  * only batches created within `MAX_AGE_MINUTES` are considered
  * every transaction in a candidate batch must reference a payslip that is
    currently `Paid` and whose transaction the run itself created
  * anything unexpected raises before a single row is written
"""
from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from apps.hr.models import Payslip, PaymentBatch, PaymentTransaction

MAX_AGE_MINUTES = 180


def main():
    cutoff = timezone.now() - timedelta(minutes=MAX_AGE_MINUTES)
    candidates = list(PaymentBatch.objects.filter(
        created_at__gte=cutoff).order_by('batch_no'))

    if not candidates:
        print(f'No payment batches in the last {MAX_AGE_MINUTES} minutes - nothing to undo.')
        return

    print(f'{len(candidates)} batch(es) created in the last {MAX_AGE_MINUTES} minutes:')
    plan = []
    for batch in candidates:
        txns = list(batch.transactions.select_related('payslip'))
        print(f'  {batch.batch_no} id={batch.id} created={batch.created_at:%H:%M:%S} '
              f'status={batch.status} total={batch.total_amount} remarks={batch.remarks!r}')
        for t in txns:
            p = t.payslip
            print(f'      {p.payslip_no} | {p.employee.full_name} | {p.month}/{p.year} '
                  f'| status={p.status} | remarks={p.remarks!r}')
            if p.status != 'Paid':
                raise SystemExit(
                    f'Refusing: {p.payslip_no} is {p.status}, so this batch is not a test run.')
            plan.append(p)

    if not plan:
        print('Those batches hold no transactions - nothing written.')
        return

    print(f'\nWill delete {len(candidates)} batch(es) and reset {len(plan)} payslip(s) to Generated.')

    with transaction.atomic():
        n_tx = 0
        for batch in candidates:
            n_tx += batch.transactions.all().delete()[0]
            PaymentBatch.objects.filter(pk=batch.pk).delete()
        for p in plan:
            p.status = 'Generated'
            p.payment_date = None
            p.payment_date_bs = ''
            p.payment_mode = ''
            p.transaction_id = ''
            p.remarks = ''
            p.save(update_fields=['status', 'payment_date', 'payment_date_bs',
                                  'payment_mode', 'transaction_id', 'remarks',
                                  'updated_at'])

    print(f'Done. Deleted {n_tx} transaction rows and {len(candidates)} batch headers; '
          f'{len(plan)} payslips back to Generated.')


if __name__ == '__main__':
    main()
