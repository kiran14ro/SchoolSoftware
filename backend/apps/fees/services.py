"""Fee engine: the SINGLE authoritative calculation used by every fee screen.

Principles:
  - InvoiceItem.amount is historical truth after invoice generation. FeeStructure
    is used ONLY to project fees that have not been invoiced yet.
  - Net receivable per line = amount - discount + fine.
  - Due per line = max(0, net receivable - amount_paid).
  - Student-specific rates (StudentFeeSetup) take priority over the class
    FeeStructure when projecting new charges.
  - Carry-forward dues are returned per current session, oldest first.
"""
import logging

from decimal import Decimal, ROUND_HALF_UP

from django.db import models, transaction

logger = logging.getLogger(__name__)

from .models import (
    FeeHead, FeeStructure, Invoice, InvoiceItem, CarryForwardDue,
    NEPAL_MONTHS, StudentFeeSetup, AdvancePayment, Refund, StudentLedger,
    RefundPaymentItem,
)
from .money import (
    CENT, RUPEE, DISCOUNT_FIXED, DISCOUNT_PERCENTAGE, DISCOUNT_NONE,
    BENEFIT_PLAIN, BENEFIT_TYPE_CHOICES, is_scholarship_benefit,
    qr as _qr_money, q2 as _q2_money, pct_amount, validate_money,
    validate_pct, discount_for, line_net, line_due, discount_label,
)

# Imported for its side effect of being importable without a circular dependency:
# accommodation reads FeeHead, and the fees package owns FeeHead, so the import
# is deliberately local to the one place that needs the reverse direction.
from apps.hostel.models import HostelFeeSetup

CENT = Decimal('0.01')


def _d(value):
    return Decimal(value or 0)


def _q(value):
    return _d(value).quantize(CENT, rounding=ROUND_HALF_UP)


# Sentinel for "the caller did not supply this row, go and look it up". It has
# to be distinguishable from None, because None means a real answer here: the
# fee setup was looked up and does not exist.
_UNFETCHED = object()


def get_exams_for_academic_year(academic_year, class_room=None):
    """Examination Setup is the single source of truth for exam fees.

    Returns [(bs_month, 'Exam Name A, Exam Name B'), ...] sorted by BS month,
    for the given session. When class_room is given, school-wide exams
    (class_room NULL) plus exams targeted at exactly that class are included.
    """
    from apps.examination.models import Exam
    from django.db.models import Q

    _month_order = {m[0]: i for i, m in enumerate(NEPAL_MONTHS)}
    qs = Exam.objects.filter(academic_year=academic_year)
    if class_room is not None:
        qs = qs.filter(Q(class_room__isnull=True) | Q(class_room=class_room))
    exams_by_month: dict = {}
    for exam in qs.select_related('exam_type'):
        month = (exam.month or '').strip() or ((exam.exam_type.month or '').strip() if exam.exam_type else '')
        if not month:
            continue
        name = (exam.name or (exam.exam_type.name if exam.exam_type else '') or '').strip()
        names = exams_by_month.setdefault(month, [])
        if name and name not in names:
            names.append(name)
    return sorted(exams_by_month.items(), key=lambda kv: _month_order.get(kv[0], 99))


def get_exam_months_for_academic_year(academic_year, class_room=None):
    """Return sorted BS month names where exams are configured for this academic year.

    Queries the Exam model and extracts unique months. Falls back to
    ExamType.month when Exam.month is blank. Returns empty list if no
    exams are configured.
    """
    return [m for m, _names in get_exams_for_academic_year(academic_year, class_room=class_room)]


def get_current_bs_month():
    """Return the current Nepali BS month name (e.g. 'Bhadra'). Falls back to 'Baisakh'."""
    try:
        from nepali_datetime import date as bs_date
        _names = [m[0] for m in NEPAL_MONTHS]
        today = bs_date.today()
        return _names[(today.month - 1) % 12]
    except Exception:
        return 'Baisakh'


def next_invoice_no():
    """Concurrency-safe invoice number (INV-######) via DocumentSequence."""
    from apps.payments.services import next_document_no
    from django.db.models import Max

    def _seed():
        last = Invoice.objects.aggregate(m=Max('id'))['m']
        return last or 0

    return next_document_no('invoice', prefix='INV', seed_max=_seed)


def ledger_entry(student, academic_year, txn_type, ref_no, date, date_bs,
                 description, debit=0, credit=0, payment=None, invoice=None):
    """Append a running-balance StudentLedger entry for the student."""
    last = StudentLedger.objects.filter(student=student).order_by('id').last()
    prev_balance = _d(last.balance if last else 0)
    balance = prev_balance + _d(credit) - _d(debit)
    StudentLedger.objects.create(
        student=student,
        academic_year=academic_year,
        transaction_type=txn_type,
        ref_no=ref_no,
        date=date,
        date_bs=date_bs,
        description=description,
        debit=_q(debit),
        credit=_q(credit),
        balance=_q(balance),
        invoice=invoice,
        payment=payment,
    )


def refresh_invoice_status(invoice, payment_date=None):
    """Authoritative invoice status update: keeps status/is_paid/paid_date and
    the discount/fine/amount_paid rollups in sync."""
    items = list(InvoiceItem.objects.filter(invoice=invoice))
    gross = sum((_d(i.amount) for i in items), Decimal('0.00'))
    discount = sum((_d(i.discount) for i in items), Decimal('0.00'))
    fine = sum((_d(i.fine) for i in items), Decimal('0.00'))
    fine_waived = sum((_d(i.fine_waived) for i in items), Decimal('0.00'))
    paid = sum((_d(i.amount_paid) for i in items), Decimal('0.00'))
    net = _q(gross - discount + fine - fine_waived)

    invoice.amount_paid = _q(paid)
    invoice.discount = _q(discount)
    invoice.fine = _q(fine)

    if net > 0 and paid >= net:
        invoice.status = 'paid'
        invoice.is_paid = True
        if payment_date and not invoice.paid_date:
            invoice.paid_date = payment_date
    elif paid > 0:
        invoice.status = 'partial'
        invoice.is_paid = False
        invoice.paid_date = None
    else:
        invoice.status = 'unpaid'
        invoice.is_paid = False
        invoice.paid_date = None
    invoice.save()
    return invoice


def is_transport_applicable(student, academic_year):
    """A student pays transport fees only if they actually use transport."""
    if getattr(student, 'is_bus_holder', False):
        return True
    try:
        from apps.transport.models import TransportAllocation
        return TransportAllocation.objects.filter(
            student=student, academic_year=academic_year, is_active=True,
        ).exists()
    except Exception:
        return False


def _fetch_setup(student, fee_head, academic_year):
    try:
        return StudentFeeSetup.objects.filter(
            student=student, fee_head=fee_head, academic_year=academic_year
        ).first()
    except StudentFeeSetup.DoesNotExist:
        return None


def effective_fee_amount(student, fee_head, academic_year, fs_amount, setup=_UNFETCHED):
    """Priority for projecting a NEW charge: StudentFeeSetup > FeeStructure.

    `setup` is an optimisation hook: pass the row if the caller already has it,
    and the database is not touched. Projecting a whole session loops over every
    fee head and every month, and without this each of those iterations issued
    its own query - which `_setup_discount` then repeated identically. That is
    what made `/fees/invoices/stats/` run over a thousand queries for a single
    school roll.
    """
    amount = _d(fs_amount)
    if setup is _UNFETCHED:
        setup = _fetch_setup(student, fee_head, academic_year)
    if setup:
        student_rate = _d(setup.student_rate)
        if student_rate > 0:
            return student_rate
        rate = _d(setup.rate)
        if rate > 0:
            return rate
    return amount


def _benefit_of(setup):
    """(benefit_type, benefit_label) for a StudentFeeSetup row.

    A pending row contributes nothing at all. Approval is the gate: a concession
    nobody signed off is not a concession, and letting it reach billing would let
    anyone reduce a family's bill by editing a setup row.
    """
    if setup is None or getattr(setup, 'requires_approval', False):
        return BENEFIT_PLAIN, ''
    return (
        getattr(setup, 'benefit_type', None) or BENEFIT_PLAIN,
        getattr(setup, 'benefit_label', '') or '',
    )


def _setup_discount_basis(student, fee_head, academic_year, amount, setup=_UNFETCHED):
    """Projected discount for a NEW charge from StudentFeeSetup.

    Returns (amount, discount_type, discount_value) — the full snapshot
    basis so historical lines keep their rate even if the setup changes.

    The benefit identity comes from `benefit_of(setup)` and is stamped onto the
    invoice item by the caller, so a reprint years later still says whether the
    reduction was a scholarship or a sibling discount.
    """
    if setup is _UNFETCHED:
        setup = _fetch_setup(student, fee_head, academic_year)
    if setup is None:
        return Decimal('0.00'), DISCOUNT_NONE, Decimal('0')
    if getattr(setup, 'requires_approval', False):
        # Withheld until approved. Not zero-on-purpose: the caller still stamps
        # benefit_type, so an approver can see what is waiting.
        return Decimal('0.00'), DISCOUNT_NONE, Decimal('0')
    amount = _d(amount)
    pct = _d(setup.discount_pct)
    if pct > 0:
        return pct_amount(amount, pct), DISCOUNT_PERCENTAGE, _q(pct)
    fixed = _q(_d(setup.discount))
    if fixed > 0:
        return fixed, DISCOUNT_FIXED, fixed
    return Decimal('0.00'), DISCOUNT_NONE, Decimal('0')


def _setup_discount(student, fee_head, academic_year, amount, setup=_UNFETCHED):
    """Projected discount amount for a NEW charge (backward compatible)."""
    amount_out, _dtype, _dvalue = _setup_discount_basis(
        student, fee_head, academic_year, amount, setup=setup)
    return amount_out


def accommodation_head_ids_for(academic_year):
    """Fee heads a bus fare or a hostel bed posts to.

    Matched two ways, exactly as the projection matches them: whatever condition
    the head carries, and whichever heads this session's hostel fee setup links to.
    The second is needed because a school may have created its own hostel heads
    before the condition existed. Matching only one of the two is how a bus fare
    ends up read as an ordinary class fee - and there is no per-class bus fare, so
    it would silently bill nothing.
    """
    ids = set(FeeHead.objects.filter(
        condition__in=('transport', 'hostel'),
        is_active=True).values_list('id', flat=True))
    ids.update(HostelFeeSetup.objects.filter(
        academic_year=academic_year, is_active=True, fee_head__isnull=False
    ).values_list('fee_head_id', flat=True))
    return ids


def pending_accommodation_items(*, student, academic_year, requested_heads=None,
                                 requested_months=None, already_billed=None):
    """Which accommodation charges for a student are missing and may be raised.

    Split from the write so the caller can decide whether it has anything to do
    before it opens an invoice - an invoice with no items on it is a thing the
    collection screens then have to special-case.

    Returns (pending, skipped). `already_billed` is an optional extra set of
    (fee_head_id, month) keys the caller is holding in memory but has not written
    yet, so the same charge cannot be billed twice in one request.
    """
    from .accommodation import billable_accommodation_lines
    from .models import DeletedFeeCharge

    lines = billable_accommodation_lines(
        student, academic_year,
        wanted_heads=requested_heads, wanted_months=requested_months)
    if not lines:
        return [], []

    seen = {
        (row[0], (row[1] or '').strip())
        for row in InvoiceItem.objects.filter(
            invoice__student=student, invoice__academic_year=academic_year
        ).values_list('fee_head_id', 'month')
    }
    seen.update(already_billed or ())
    # A tombstone is a deliberate "do not bill this again"; a waived bed must not
    # reappear just because the student still holds an allocation.
    tombstoned = {
        (t.fee_head_id, (t.month or '').strip())
        for t in DeletedFeeCharge.objects.filter(
            student=student, academic_year=academic_year)
    }

    pending, skipped = [], []
    for head_id, month, amount, note in lines:
        key = (head_id, (month or '').strip())
        if key in tombstoned:
            skipped.append({
                'fee_head_id': head_id, 'fee_head_name': note, 'month': month,
                'reason': 'deleted',
                'detail': 'This charge was deleted/waived. Restore it first to bill again.',
            })
        elif key in seen:
            skipped.append({
                'fee_head_id': head_id, 'fee_head_name': note, 'month': month,
                'reason': 'already_billed',
                'detail': 'This charge is already billed.',
            })
        else:
            # Two components posting to the same head in the same month would both
            # clear this check, so the key is claimed as the row is queued.
            seen.add(key)
            pending.append({
                'fee_head_id': head_id, 'month': month,
                'amount': _q(amount), 'description': note,
            })
    return pending, skipped


def write_accommodation_items(*, invoice, student, academic_year, pending):
    """Put resolved accommodation charges onto an invoice.

    The amount is stored as resolved rather than recomputed: the whole point of
    resolving it from the allocation was so the invoice carries the same figure
    the fee screen quoted, and resolving twice could disagree.
    """
    if not pending:
        return []

    heads = {
        h.id: h for h in FeeHead.objects.filter(
            id__in={p['fee_head_id'] for p in pending})
    }
    created = []
    for entry in pending:
        head = heads.get(entry['fee_head_id'])
        if head is None:
            # A component with no finance head behind it has nowhere to post.
            # Skipping beats inventing a head at billing time.
            continue
        amount = entry['amount']
        setup = _fetch_setup(student, head, academic_year)
        disc_amt, disc_type, disc_value = _setup_discount_basis(
            student, head, academic_year, amount, setup=setup)
        benefit_type, benefit_label = _benefit_of(setup)
        InvoiceItem.objects.create(
            invoice=invoice,
            fee_head=head,
            amount=amount,
            discount=disc_amt,
            discount_type=disc_type,
            discount_value=disc_value,
            benefit_type=benefit_type,
            benefit_label=benefit_label,
            month=entry['month'] or None,
            description=entry['description'],
        )
        created.append({**entry, 'fee_head_name': head.name})

    if created:
        refresh_invoice_status(invoice)
    return created


def resync_accommodation_charges(*, academic_year_id):
    """Bring raised transport/hostel charges back in line with the current rates.

    A bus fare and a hostel bed are resolved from the student's allocation, so a
    change to the fare setup - or the removal of a duplicated rate - does not
    reach charges already sitting on an invoice. It has to be flowed in the same
    way a fee-structure edit is.

    - Only UNPAID items are touched. A partly-paid line is real money history and
      the family's balance must not move underneath them.
    - An item whose charge no longer resolves at all is reported and left alone.
      Removing money from an invoice is a decision for the school, not for a
      resync; a bill that says "no accommodation this month" has to be raised as a
      deletion, which keeps an audit trail.
    - Discounts are recomputed against the new amount, so a scholarship keeps
      waiving the right share.

    Returns {'updated': n, 'unresolved': [(invoice_no, description), ...]}.
    """
    from .accommodation import billable_accommodation_lines
    from .models import Invoice as _Invoice
    from apps.students.models import AcademicYear

    year = AcademicYear.objects.filter(id=academic_year_id).first()
    if year is None:
        return {'updated': 0, 'unresolved': []}

    heads = accommodation_head_ids_for(year)
    if not heads:
        return {'updated': 0, 'unresolved': []}

    items = InvoiceItem.objects.filter(
        invoice__academic_year_id=academic_year_id,
        fee_head_id__in=heads,
        amount_paid=0,
    ).select_related('invoice', 'invoice__student', 'fee_head')

    # One resolution per student rather than per item: the schedule is a property
    # of the student, and a student with twelve unpaid months would otherwise be
    # resolved twelve times.
    resolved_by_student = {}
    students = {i.invoice.student_id: i.invoice.student for i in items}
    for sid, student in students.items():
        resolved_by_student[sid] = {
            (h, m): (a, n) for h, m, a, n in billable_accommodation_lines(student, year)
        }

    updated = 0
    unresolved = []
    touched_invoices = set()
    for item in items:
        found = resolved_by_student[item.invoice.student_id].get(
            (item.fee_head_id, item.month or ''))
        if found is None:
            unresolved.append((item.invoice.invoice_no, item.description or item.month))
            continue
        want, note = found
        new_amount = _q(want)
        disc_amt, disc_type, disc_value = _setup_discount_basis(
            item.invoice.student, item.fee_head, year, new_amount)
        # The description names the rate the line was billed at, so it moves with
        # the rate - a receipt that still read "Hostel Mess" after that component
        # was renamed would show a parent a charge that no longer exists.
        description_changed = (item.description or '') != note
        if (_q(item.amount) == new_amount
                and _q(item.discount) == _q(disc_amt)
                and item.discount_type == disc_type
                and _q(item.discount_value) == _q(disc_value)
                and not description_changed):
            continue
        item.amount = new_amount
        item.discount = _q(disc_amt)
        item.discount_type = disc_type
        item.discount_value = _q(disc_value)
        if description_changed:
            item.description = note
        item.save(update_fields=['amount', 'discount', 'discount_type',
                                 'discount_value', 'description'])
        touched_invoices.add(item.invoice_id)
        updated += 1

    for inv_id in touched_invoices:
        refresh_invoice_status(_Invoice.objects.get(id=inv_id))
    return {'updated': updated, 'unresolved': unresolved}


SCHOLARSHIP_LABEL = 'Scholarship'


def apply_scholarship_to_fee_setups(student, academic_year, pct, label=SCHOLARSHIP_LABEL):
    """Mirror a student-level scholarship percentage onto every active fee head.

    A concession is a property of the student, not of any one charge, so it has to
    reach every head the student will ever be billed for. StudentFeeSetup is the
    only place the engine reads a student-specific percentage from, so this is
    where the percentage has to land - the same route a Scholarship record takes.

    The rows are created with the concession only: `rate`/`student_rate` stay 0 so
    the class FeeStructure still decides what the charge costs. A scholarship
    waives part of a fee, it does not reprice it.

    Returns the number of fee heads written.
    """
    if academic_year is None:
        return 0
    pct = _d(pct)
    if pct <= 0:
        return 0
    # validate_pct rejects anything over 100, which is exactly the rule wanted
    # here: nobody gets a 150% scholarship.
    pct = _d(validate_pct(pct))

    written = 0
    for fh in FeeHead.objects.filter(is_active=True):
        setup, created = StudentFeeSetup.objects.get_or_create(
            student=student, fee_head=fh, academic_year=academic_year,
        )
        setup.discount_pct = pct
        setup.discount = Decimal('0.00')
        setup.scholarship = label
        setup.save() if created else setup.save(
            update_fields=['discount_pct', 'discount', 'scholarship'])
        written += 1
    return written


def clear_scholarship_fee_setups(student, academic_year, label=SCHOLARSHIP_LABEL):
    """Take a scholarship back off a student without touching their other discounts.

    Scoped by the label rather than by "any non-zero discount", because a discount
    typed in by hand on the Student Fee Setup screen is not a scholarship and has
    to survive one being withdrawn.
    """
    if academic_year is None:
        return 0
    return StudentFeeSetup.objects.filter(
        student=student, academic_year=academic_year, scholarship=label,
    ).update(discount_pct=Decimal('0.00'), discount=Decimal('0.00'), scholarship='')


def sync_student_scholarship(student):
    """Bring the fee engine in line with the scholarship flags on a student.

    Called after a student is saved. `is_scholarship` together with
    `scholarship_percent` promises the same thing as a Scholarship row, so it is
    projected the same way - and then flowed into charges already sitting on
    invoices that nobody has paid, otherwise the concession would only ever appear
    on next month's bill and the fee screens would look as if nothing happened.

    Returns the number of unpaid invoice lines that changed.
    """
    year = student.academic_year
    if year is None:
        return 0
    if student.is_scholarship and _d(student.scholarship_percent) > 0:
        apply_scholarship_to_fee_setups(student, year, student.scholarship_percent)
    else:
        clear_scholarship_fee_setups(student, year)
    return resync_student_charges(
        student_id=student.id, academic_year_id=year.id)


def resync_student_charges(*, student_id, academic_year_id):
    """Recompute the discount on one student's UNPAID lines after their concession changed.

    Mirrors resync_class_charges, scoped to one student. Paid and partly-paid lines
    are left alone - that money history is real - and so is a fixed or cashier
    discount, which records something that actually happened rather than a rate.

    Returns the number of lines changed.
    """
    items = InvoiceItem.objects.filter(
        invoice__student_id=student_id,
        invoice__academic_year_id=academic_year_id,
        amount_paid=0,
    ).select_related('invoice', 'fee_head')

    setups = {
        s.fee_head_id: s
        for s in StudentFeeSetup.objects.filter(
            student_id=student_id, academic_year_id=academic_year_id)
    }

    affected_invoices = set()
    changed = 0
    for item in items:
        setup = setups.get(item.fee_head_id)
        if setup is not None and _d(setup.discount_pct) > 0:
            new_discount = pct_amount(_d(item.amount), _d(setup.discount_pct))
            new_dtype, new_dvalue = DISCOUNT_PERCENTAGE, _q(_d(setup.discount_pct))
        elif setup is not None and _d(setup.discount) > 0:
            new_discount = _q(_d(setup.discount))
            new_dtype, new_dvalue = DISCOUNT_FIXED, new_discount
        elif _d(item.discount) == 0:
            # Nothing to take away and nothing was given: leave the line alone.
            continue
        else:
            new_discount = Decimal('0.00')
            new_dtype, new_dvalue = DISCOUNT_NONE, Decimal('0.00')

        if (_q(item.discount) != _q(new_discount)
                or item.discount_type != new_dtype
                or _q(item.discount_value) != _q(new_dvalue)):
            item.discount = _q(new_discount)
            item.discount_type = new_dtype
            item.discount_value = _q(new_dvalue)
            item.save(update_fields=['discount', 'discount_type', 'discount_value'])
            affected_invoices.add(item.invoice_id)
            changed += 1

    for inv_id in affected_invoices:
        refresh_invoice_status(Invoice.objects.get(id=inv_id))
    return changed


def resync_class_charges(*, fee_head, class_room_id, academic_year_id, structure_amount):
    """Flow a fee-structure edit into charges that already exist on invoices
    but have NOT received a single rupee (amount_paid == 0).

    - Paid/partial history is NEVER touched.
    - StudentFeeSetup still outranks the class structure (rate priority),
      mirroring how projections work.
    - Percentage discounts recompute against the new amount; fixed/cashier
      discounts are preserved.
    - Fine stays as-is (it records real events).

    Returns the number of lines changed.
    """
    items = InvoiceItem.objects.filter(
        invoice__student__current_class_id=class_room_id,
        invoice__academic_year_id=academic_year_id,
        fee_head=fee_head,
        amount_paid=0,
    ).select_related('invoice', 'invoice__student')

    setups = {
        s.student_id: s
        for s in StudentFeeSetup.objects.filter(
            fee_head=fee_head,
            academic_year_id=academic_year_id,
            student__current_class_id=class_room_id,
        )
    }

    affected_invoices = set()
    changed = 0
    for item in items:
        setup = setups.get(item.invoice.student_id)
        if setup is not None:
            student_rate = _d(setup.student_rate)
            rate = _d(setup.rate)
            new_amount = student_rate if student_rate > 0 else (rate if rate > 0 else _d(structure_amount))
        else:
            new_amount = _d(structure_amount)

        new_discount = _d(item.discount)
        new_dtype, new_dvalue = item.discount_type, _d(item.discount_value)
        if setup is not None and _d(setup.discount_pct) > 0:
            new_discount = pct_amount(new_amount, _d(setup.discount_pct))
            new_dtype, new_dvalue = DISCOUNT_PERCENTAGE, _q(_d(setup.discount_pct))

        if (_q(item.amount) != _q(new_amount) or _q(new_discount) != _q(_d(item.discount))
                or item.discount_type != new_dtype or _q(item.discount_value) != _q(new_dvalue)):
            item.amount = _q(new_amount)
            item.discount = _q(new_discount)
            item.discount_type = new_dtype
            item.discount_value = _q(new_dvalue)
            item.save(update_fields=['amount', 'discount', 'discount_type', 'discount_value'])
            affected_invoices.add(item.invoice_id)
            changed += 1

    for inv_id in affected_invoices:
        refresh_invoice_status(Invoice.objects.get(id=inv_id))
    return changed


class FeeCalculationService:
    """Single authoritative fee calculation engine for one student/session."""

    def __init__(self, student, academic_year, current_bs_month=None):
        self.student = student
        self.academic_year = academic_year
        self.current_bs_month = current_bs_month or get_current_bs_month()
        self.month_names = [m[0] for m in NEPAL_MONTHS]
        self.month_idx_map = {name: idx for idx, name in enumerate(self.month_names)}
        self.current_month_idx = self.month_idx_map.get(self.current_bs_month, 0)

    def calculate(self, summary_only=False):
        """Full per-month breakdown, or just the summary totals when
        `summary_only` is true.

        The summary path exists for the statistics endpoints: five of the
        screens' numbers come out of `summary`, and assembling the twelve-month
        per-head breakdown the collection screens render is most of the engine's
        cost. Skipping that assembly (while keeping every total identical) cut
        the stats request from ~150 queries and seconds of dict-shuffling per
        roll to the ~16 queries that matter.
        """
        student = self.student
        year = self.academic_year

        fee_structures = FeeStructure.objects.filter(
            class_room=student.current_class,
            academic_year=year,
            fee_head__is_active=True,
        ).select_related('fee_head').order_by('fee_head__order', 'fee_head__name')

        existing_items = InvoiceItem.objects.filter(
            invoice__student=student,
            invoice__academic_year=year,
        ).select_related('fee_head', 'invoice')

        item_lookup = {}
        for item in existing_items:
            key = (item.fee_head_id, item.month or '')
            current = item_lookup.get(key)
            if current is None or _d(item.amount_paid) > _d(current.amount_paid):
                item_lookup[key] = item

        # Deleted/waived charges (tombstones): explicitly removed by the
        # cashier. They are excluded from EVERYTHING below (no projection,
        # no totals, no selection) until restored — so a deleted fee can
        # never silently resurface as a fresh virtual charge.
        from .models import DeletedFeeCharge
        tombstones = DeletedFeeCharge.objects.filter(
            student=student, academic_year=year,
        ).select_related('fee_head')
        tombstoned = {(t.fee_head_id, (t.month or '').strip()) for t in tombstones}

        refunded_tombstoned = set()
        refunds_qs = Refund.objects.filter(
            invoice__student=student,
            invoice__academic_year=year,
        ).exclude(refunded_items=[])
        for refund in refunds_qs.only('refunded_items'):
            for snap in (refund.refunded_items or []):
                refunded_tombstoned.add((snap.get('fee_head_id'), (snap.get('month') or '').strip()))

        waived_list = [{
            'fee_head_id': t.fee_head_id,
            'fee_head_name': t.fee_head_name or (t.fee_head.name if t.fee_head else ''),
            'month': t.month or '',
            'waived_amount': _q(_d(t.waived_amount)),
            'reason': t.reason or '',
            'waived_at': t.created_at.strftime('%Y-%m-%d %H:%M') if t.created_at else '',
            'waived_by': (getattr(t.created_by, 'full_name', '') or getattr(t.created_by, 'username', '')) if t.created_by_id else '',
        } for t in tombstones]

        # Fee heads that accommodation charges post to. Collected before the
        # class loop so a head with a leftover per-class structure cannot also
        # produce a class line - the family would be charged twice for the bus or
        # the bed. Matched two ways: whatever condition the head carries, and
        # whichever heads the hostel fee setup actually links to. The second is
        # needed because a school may have created its own hostel heads before
        # the condition existed.
        accommodation_head_ids = set(
            FeeHead.objects.filter(
                condition__in=('transport', 'hostel'),
                is_active=True).values_list('id', flat=True)
        )
        accommodation_head_ids.update(
            HostelFeeSetup.objects.filter(
                academic_year=year, is_active=True, fee_head__isnull=False
            ).values_list('fee_head_id', flat=True)
        )

        # One query for every student-specific rate and discount this student
        # has, instead of two per fee head per month further down. The rows are
        # unique per (student, fee_head, year), so a plain lookup by fee head is
        # the whole index.
        setups = {
            s.fee_head_id: s
            for s in StudentFeeSetup.objects.filter(student=student, academic_year=year)
        }

        result_fee_heads = []
        processed_pairs = set()
        # Per-month running totals for the whole session (index = month_idx).
        # Kept unconditionally - a handful of Decimal adds per line - so the
        # stats screens get a month view without the cost of the per-month
        # breakdown dicts that `summary_only` deliberately skips.
        monthly_totals = [
            {'month': name, 'gross': Decimal('0.00'), 'discount': Decimal('0.00'),
             'fine': Decimal('0.00'), 'paid': Decimal('0.00'),
             'net': Decimal('0.00'), 'due': Decimal('0.00')}
            for name in self.month_names
        ]
        total_gross = Decimal('0.00')
        total_discount = Decimal('0.00')
        total_fine = Decimal('0.00')
        total_paid = Decimal('0.00')
        total_due = Decimal('0.00')
        total_due_all_months = Decimal('0.00')
        total_required = Decimal('0.00')
        total_required_all_months = Decimal('0.00')

        for fs in fee_structures:
            fee_head = fs.fee_head
            condition = fee_head.condition or 'monthly'
            frequency = fee_head.frequency or 'monthly'
            base_amount = _d(fs.amount or 0)

            has_existing = any(k[0] == fee_head.id for k in item_lookup)
            if base_amount <= 0 and not has_existing:
                continue
            # Accommodation is resolved from the student's own allocation below,
            # not from a per-class amount. A class fee for a bus seat or a hostel
            # bed cannot be right - two students in one class sit on different
            # routes and sleep in different rooms at different rates - so these
            # heads are skipped here and the block below produces them instead.
            if condition in ('transport', 'hostel') or fee_head.id in accommodation_head_ids:
                continue

            exams_by_month = {}
            if condition == 'exam':
                # Exam schedule supplies labels. The fee structure's configured
                # collection months (e.g. quarterly calendar) drive which months
                # are billed, so the collect/bill screen follows the structure;
                # fall back to exam-schedule months only when none are configured.
                exams_by_month = dict(get_exams_for_academic_year(year, class_room=student.current_class))
                if fee_head.collection_months and fee_head.collection_months.strip():
                    collection_months = [m.strip() for m in fee_head.collection_months.split(',') if m.strip()]
                else:
                    collection_months = list(exams_by_month.keys())
                if not collection_months:
                    continue
            elif condition in ('transport', 'computer_lab', 'library'):
                collection_months = fee_head.get_collection_months()
            else:
                collection_months = fee_head.get_collection_months()

            if frequency == 'one_time':
                # A one-time charge already invoiced with no month (the way
                # admission/exam/library fees are raised) lives in item_lookup
                # under (head, ''). Projecting it into Baisakh here as well
                # would bill it twice: once from the structure above and once
                # more when the orphan sweep at the end of this method adds the
                # blank-month line that the loop below never visited. Skip it —
                # the sweep counts that line exactly once, and monthly rows stay
                # free of charges that belong to no month.
                if (fee_head.id, '') in item_lookup:
                    continue
                applicable_months = [collection_months[0]] if collection_months else ['Baisakh']
            else:
                applicable_months = collection_months

            head_months = []
            head_has_lines = False
            head_gross = Decimal('0.00')
            head_discount = Decimal('0.00')
            head_fine = Decimal('0.00')
            head_paid = Decimal('0.00')
            head_due = Decimal('0.00')
            head_due_all_months = Decimal('0.00')
            head_required = Decimal('0.00')
            head_required_all_months = Decimal('0.00')

            for month_name in applicable_months:
                month_idx = self.month_idx_map.get(month_name, -1)
                if month_idx < 0:
                    continue
                is_refunded = (fee_head.id, (month_name or '').strip()) in refunded_tombstoned
                is_tombstoned = (fee_head.id, (month_name or '').strip()) in tombstoned
                # A fully refunded charge was deleted by create_refund. It must
                # not be re-projected from the fee structure as a fresh due —
                # that would let the same fee be collected a second time.
                if is_tombstoned or is_refunded:
                    continue
                is_past_or_current = month_idx <= self.current_month_idx
                is_future = month_idx > self.current_month_idx

                key = (fee_head.id, month_name)
                inv_item = item_lookup.get(key)

                if inv_item:
                    amount = _d(inv_item.amount)
                    discount = _d(inv_item.discount)
                    fine = _d(inv_item.fine)
                    paid = _d(inv_item.amount_paid)
                    fine_waived = _d(inv_item.fine_waived)
                    invoice_item_id = inv_item.id
                    invoice_id = inv_item.invoice_id
                else:
                    setup = setups.get(fee_head.id)
                    amount = effective_fee_amount(student, fee_head, year, base_amount, setup=setup)
                    discount = _setup_discount(student, fee_head, year, amount, setup=setup)
                    fine = Decimal('0.00')
                    fine_waived = Decimal('0.00')
                    paid = Decimal('0.00')
                    invoice_item_id = 0
                    invoice_id = 0

                net = _q(amount - discount + fine - fine_waived)
                due = _q(max(net - paid, Decimal('0.00'))) if net > paid else Decimal('0.00')

                if is_refunded:
                    status = 'refunded'
                elif is_future and paid <= 0:
                    status = 'future'
                elif due <= 0:
                    status = 'paid'
                elif paid > 0:
                    status = 'partial'
                else:
                    status = 'due'

                display_net = net if is_past_or_current else Decimal('0.00')
                display_due = due if is_past_or_current else Decimal('0.00')

                if 0 <= month_idx < len(monthly_totals):
                    mr = monthly_totals[month_idx]
                    mr['gross'] += _q(amount)
                    mr['discount'] += _q(discount)
                    mr['fine'] += _q(fine - fine_waived)
                    mr['paid'] += _q(paid)
                    mr['net'] += _q(net)
                    mr['due'] += _q(due)

                head_has_lines = True
                processed_pairs.add((fee_head.id, month_name))
                if not summary_only:
                    head_months.append({
                        'month': month_name,
                        'month_idx': month_idx,
                        'invoice_item_id': invoice_item_id,
                        'invoice_id': invoice_id,
                        'invoice_no': inv_item.invoice.invoice_no if inv_item else '',
                        'label': ', '.join(exams_by_month.get(month_name, [])),
                        'amount': _q(amount),
                        'discount': _q(discount),
                        'fine': _q(fine),
                        'fine_waived': _q(fine_waived),
                        'paid': _q(paid),
                        'net': net,
                        'due': due,
                        'required': display_net,
                        'status': status,
                        'is_future': is_future,
                    })

                head_gross += _q(amount)
                head_discount += _q(discount)
                head_fine += _q(fine)
                head_paid += _q(paid)
                head_due += display_due
                head_due_all_months += _q(due)
                head_required += display_net
                head_required_all_months += _q(net)

            if not (head_months or (summary_only and head_has_lines)):
                continue

            if not summary_only:
                result_fee_heads.append({
                    'id': fee_head.id,
                    'name': fee_head.name,
                    'code': fee_head.code,
                    'frequency': frequency,
                    'condition': condition,
                    'amount_per_month': _q(base_amount),
                    'months': head_months,
                    'total_gross': head_gross,
                    'total_discount': head_discount,
                    'total_fine': head_fine,
                    'total_paid': head_paid,
                    'total_required': head_required,
                    'total_required_all_months': head_required_all_months,
                    'total_due': head_due,
                    'total_due_all_months': head_due_all_months,
                    'status': 'paid' if head_due <= 0 else 'partial' if head_paid > 0 else 'due',
                })

            total_gross += head_gross
            total_discount += head_discount
            total_fine += head_fine
            total_paid += head_paid
            total_required += head_required
            total_required_all_months += head_required_all_months
            total_due += head_due
            total_due_all_months += head_due_all_months

        # ------------------------------------------------------------------
        # Accommodation charges (transport fare, hostel components).
        #
        # These are deliberately not in the loop above. That loop reads a flat
        # amount off FeeStructure, which is keyed by class - but a bus fare
        # depends on which route and pickup point the student was allotted, and a
        # hostel charge on which building and room type they live in. Neither has
        # a per-class figure, so they are resolved from the student's own
        # allocation and the session's fare setup instead.
        #
        # The result shape is identical to a class fee head, so the ledger, the
        # collection screen and the receipt need no special case for them.
        # ------------------------------------------------------------------
        from .accommodation import (
            BS_MONTHS, transport_charge_for_month, hostel_charge_for_month,
            active_transport_allocation, active_hostel_allocation,
            has_hostel_prefix,
        )

        bs_year_of_session = None
        if year.start_date:
            from .accommodation import bs_parts as _bs_parts
            bs_year_of_session = _bs_parts(year.start_date)[0]

        accommodation_specs = []

        if bs_year_of_session:
            # Shared per-student caches for the accommodation month loop. Each of
            # the twelve month calls used to re-query the whole chain - transport
            # settings, the student's allocations, the resolved fare, the hostel
            # components and the fee-head lookups - which is what made
            # `/fees/invoices/stats/` run ~150 queries for a bus-rider or a
            # boarder instead of a handful.
            from apps.transport.models import (
                TransportAllocation as _TransportAllocation,
                TransportSetting as _TransportSetting,
            )
            from apps.hostel.models import HostelAllocation as _HostelAllocation
            settings = _TransportSetting.load()
            transport_rows = list(_TransportAllocation.objects.filter(
                student=student, academic_year=year, is_active=True,
            ).select_related('route', 'stop', 'vehicle'))
            hostel_rows = list(_HostelAllocation.objects.filter(
                student=student, academic_year=year, is_active=True,
            ).select_related('building', 'room', 'bed'))
            fare_cache = {}
            components_cache = {}
            head_cache = {}
            def head_lookup(hid):
                if not hid:
                    return None
                if hid not in head_cache:
                    head_cache[hid] = FeeHead.objects.filter(id=hid).first()
                return head_cache[hid]

            t_alloc = active_transport_allocation(student, year)
            if t_alloc is not None:
                head = FeeHead.objects.filter(condition='transport', is_active=True).first()
                if head is not None:
                    months = []
                    for m in range(1, 13):
                        charge = transport_charge_for_month(
                            t_alloc, year, bs_year_of_session, m,
                            settings=settings, allocation_rows=transport_rows,
                            fare_cache=fare_cache, from_session_start=True)
                        if charge is None:
                            continue
                        month_name = BS_MONTHS[m - 1]
                        months.append((month_name, charge['amount'], charge))
                    if months:
                        accommodation_specs.append((
                            head, months, 'Transport',
                            lambda c: f"{c['fare']['source']}"
                                      + (f" · prorated {c['days_used']}/{c['days_in_month']} days"
                                         if c.get('prorated') else ''),
                        ))

            h_alloc = active_hostel_allocation(student, year)
            if h_alloc is not None:
                for m in range(1, 13):
                    charge = hostel_charge_for_month(
                        h_alloc, year, bs_year_of_session, m,
                        settings=settings, allocation_rows=hostel_rows,
                        components_cache=components_cache, from_session_start=True)
                    if charge is None:
                        continue
                    month_name = BS_MONTHS[m - 1]
                    for comp in charge['components']:
                        if comp['charged'] <= 0:
                            continue
                        head = head_lookup(comp['fee_head_id'])
                        if head is None:
                            # A component with no finance head behind it has
                            # nowhere to post. Skipping it is safer than
                            # inventing a head at billing time, and the setup
                            # screen says which components need one.
                            continue
                        accommodation_specs.append((
                            head, [(month_name, comp['charged'], {'component': comp['name'],
                                                                    'prorated': charge.get('prorated'),
                                                                    'days_used': charge.get('days_used'),
                                                                    'days_in_month': charge.get('days_in_month')})],
                            # A component already named "Hostel Mess" should not
                            # become "Hostel: Hostel Mess" - the fee heads are
                            # created with the prefix already on them.
                            (comp['name'] if has_hostel_prefix(comp['name'])
                             else f"Hostel: {comp['name']}"),
                            lambda c: c['component']
                                      + (f" · prorated {c['days_used']}/{c['days_in_month']} days"
                                         if c.get('prorated') else ''),
                        ))

        # Group by fee head so a head carrying several months reads as one line
        # on the statement, the way a class fee does.
        grouped = {}
        for head, months, display_label, note_fn in accommodation_specs:
            entry = grouped.setdefault(head.id, {
                'head': head, 'months': {}, 'label': display_label, 'note': note_fn,
            })
            for month_name, amount, meta in months:
                entry['months'][month_name] = (amount, meta)

        for entry in grouped.values():
            head = entry['head']
            applicable_months = [m[0] for m in NEPAL_MONTHS]
            frequency = head.frequency or 'monthly'

            head_months = []
            head_has_lines = False
            head_gross = Decimal('0.00')
            head_discount = Decimal('0.00')
            head_fine = Decimal('0.00')
            head_paid = Decimal('0.00')
            head_due = Decimal('0.00')
            head_due_all_months = Decimal('0.00')
            head_required = Decimal('0.00')
            head_required_all_months = Decimal('0.00')
            any_month_amount = Decimal('0.00')

            for month_name in applicable_months:
                month_idx = self.month_idx_map.get(month_name, -1)
                if month_idx < 0:
                    continue
                if (head.id, (month_name or '').strip()) in tombstoned:
                    continue

                pair = entry['months'].get(month_name)
                if pair is None:
                    # No seat, no bed - not a zero the family should be shown.
                    continue
                amount, meta = pair
                amount = _q(amount)

                is_refunded = (head.id, (month_name or '').strip()) in refunded_tombstoned
                key = (head.id, month_name)
                inv_item = item_lookup.get(key)

                if inv_item:
                    # An invoice already raised this line. Its figure is the
                    # record of what was charged, so it stands even if the route
                    # or fare has changed since - the student can contest the
                    # original invoice rather than finding it quietly rewritten.
                    amount = _d(inv_item.amount)
                    discount = _d(inv_item.discount)
                    fine = _d(inv_item.fine)
                    fine_waived = _d(inv_item.fine_waived)
                    paid = _d(inv_item.amount_paid)
                    invoice_item_id = inv_item.id
                    invoice_id = inv_item.invoice_id
                else:
                    setup = setups.get(head.id)
                    discount = _setup_discount(student, head, year, amount, setup=setup)
                    fine = Decimal('0.00')
                    fine_waived = Decimal('0.00')
                    paid = Decimal('0.00')
                    invoice_item_id = 0
                    invoice_id = 0

                net = _q(amount - discount + fine - fine_waived)
                due = _q(max(net - paid, Decimal('0.00'))) if net > paid else Decimal('0.00')
                is_past_or_current = month_idx <= self.current_month_idx
                is_future = month_idx > self.current_month_idx

                if is_refunded:
                    status = 'refunded'
                elif is_future and paid <= 0:
                    status = 'future'
                elif due <= 0:
                    status = 'paid'
                elif paid > 0:
                    status = 'partial'
                else:
                    status = 'due'

                display_net = net if is_past_or_current else Decimal('0.00')
                display_due = due if is_past_or_current else Decimal('0.00')

                if 0 <= month_idx < len(monthly_totals):
                    mr = monthly_totals[month_idx]
                    mr['gross'] += _q(amount)
                    mr['discount'] += _q(discount)
                    mr['fine'] += _q(fine - fine_waived)
                    mr['paid'] += _q(paid)
                    mr['net'] += _q(net)
                    mr['due'] += _q(due)

                head_has_lines = True
                processed_pairs.add((head.id, month_name))
                if not summary_only:
                    head_months.append({
                        'month': month_name,
                        'month_idx': month_idx,
                        'invoice_item_id': invoice_item_id,
                        'invoice_id': invoice_id,
                        'invoice_no': inv_item.invoice.invoice_no if inv_item else '',
                        'label': entry['note'](meta),
                        'amount': _q(amount),
                        'discount': _q(discount),
                        'fine': _q(fine),
                        'fine_waived': _q(fine_waived),
                        'paid': _q(paid),
                        'net': net,
                        'due': due,
                        'required': display_net,
                        'status': status,
                        'is_future': is_future,
                    })

                any_month_amount += amount
                head_gross += _q(amount)
                head_discount += _q(discount)
                head_fine += _q(fine)
                head_paid += _q(paid)
                head_due += display_due
                head_due_all_months += _q(due)
                head_required += display_net
                head_required_all_months += _q(net)

            if not (head_months or (summary_only and head_has_lines)):
                continue

            if not summary_only:
                result_fee_heads.append({
                    'id': head.id,
                    'name': entry['label'],
                    'code': head.code,
                    'frequency': frequency,
                    'condition': head.condition,
                    'amount_per_month': _q(any_month_amount / max(len(head_months), 1)),
                    'months': head_months,
                    'total_gross': head_gross,
                    'total_discount': head_discount,
                    'total_fine': head_fine,
                    'total_paid': head_paid,
                    'total_required': head_required,
                    'total_required_all_months': head_required_all_months,
                    'total_due': head_due,
                    'total_due_all_months': head_due_all_months,
                    'status': 'paid' if head_due <= 0 else 'partial' if head_paid > 0 else 'due',
                    'is_accommodation': True,
                })

            total_gross += head_gross
            total_discount += head_discount
            total_fine += head_fine
            total_paid += head_paid
            total_required += head_required
            total_required_all_months += head_required_all_months
            total_due += head_due
            total_due_all_months += head_due_all_months

        # ------------------------------------------------------------------
        # Orphaned charges: stored invoice items whose (fee_head, month) is
        # NOT part of the head's currently applicable collection months
        # (e.g. exam fees billed before exam months were configured). They
        # are real historical charges and MUST keep counting toward dues.
        # ------------------------------------------------------------------
        visited = ({(h['id'], ln['month']) for h in result_fee_heads for ln in h['months']}
                   if not summary_only else processed_pairs)
        heads_by_id = {h['id']: h for h in result_fee_heads}
        seen_orphans = set()
        for item in existing_items:
            key = (item.fee_head_id, item.month or '')
            if key in visited or key in seen_orphans:
                continue
            if (item.fee_head_id, (item.month or '').strip()) in tombstoned or (item.fee_head_id, (item.month or '').strip()) in refunded_tombstoned:
                continue
            seen_orphans.add(key)

            if not summary_only:
                fh = item.fee_head
                entry = heads_by_id.get(item.fee_head_id)
                if entry is None:
                    entry = {
                        'id': fh.id, 'name': fh.name, 'code': fh.code,
                        'frequency': fh.frequency or 'monthly',
                        'condition': fh.condition or 'monthly',
                        'amount_per_month': Decimal('0.00'),
                        'months': [],
                        'total_gross': Decimal('0.00'), 'total_discount': Decimal('0.00'),
                        'total_fine': Decimal('0.00'), 'total_paid': Decimal('0.00'),
                        'total_required': Decimal('0.00'), 'total_required_all_months': Decimal('0.00'),
                        'total_due': Decimal('0.00'), 'total_due_all_months': Decimal('0.00'),
                        'status': 'due',
                    }
                    heads_by_id[item.fee_head_id] = entry
                    result_fee_heads.append(entry)

            amount = _d(item.amount)
            discount = _d(item.discount)
            fine = _d(item.fine)
            fine_waived = _d(item.fine_waived)
            paid = _d(item.amount_paid)
            month_name = item.month or ''
            m_idx = self.month_idx_map.get(month_name, -1)
            net = _q(amount - discount + fine - fine_waived)
            due = _q(max(net - paid, Decimal('0.00')))
            is_future = m_idx >= 0 and m_idx > self.current_month_idx
            status = 'future' if is_future and paid <= 0 else (
                'paid' if due <= 0 else ('partial' if paid > 0 else 'due'))
            display_net = Decimal('0.00') if is_future else net
            display_due = Decimal('0.00') if is_future else due

            if 0 <= m_idx < len(monthly_totals):
                mr = monthly_totals[m_idx]
                mr['gross'] += _q(amount)
                mr['discount'] += _q(discount)
                mr['fine'] += _q(fine - fine_waived)
                mr['paid'] += _q(paid)
                mr['net'] += _q(net)
                mr['due'] += _q(due)

            if not summary_only:
                entry['months'].append({
                    'month': month_name,
                    'month_idx': m_idx,
                    'invoice_item_id': item.id,
                    'invoice_id': item.invoice_id,
                    'invoice_no': item.invoice.invoice_no,
                    'amount': _q(amount),
                    'discount': _q(discount),
                    # The benefit identity is a snapshot off the invoice line, so a
                    # fee statement can say scholarship rather than 'discount' even
                    # after the benefit itself has been withdrawn.
                    'benefit_type': item.benefit_type or BENEFIT_PLAIN,
                    'benefit_label': item.benefit_label or '',
                    'fine': _q(fine),
                    'fine_waived': _q(fine_waived),
                    'paid': _q(paid),
                    'net': net,
                    'due': due,
                    'required': display_net,
                    'status': status,
                    'is_future': is_future,
                })
                entry['total_gross'] += _q(amount)
                entry['total_discount'] += _q(discount)
                entry['total_fine'] += _q(fine)
                entry['total_paid'] += _q(paid)
                entry['total_required'] += display_net
                entry['total_required_all_months'] += net
                entry['total_due'] += display_due
                entry['total_due_all_months'] += due
                entry['status'] = 'paid' if entry['total_due'] <= 0 else (
                    'partial' if entry['total_paid'] > 0 else 'due')

            total_gross += _q(amount)
            total_discount += _q(discount)
            total_fine += _q(fine)
            total_paid += _q(paid)
            total_required += display_net
            total_required_all_months += net
            total_due += display_due
            total_due_all_months += due

        if not summary_only:
            for entry in result_fee_heads:
                entry['months'].sort(key=lambda ln: ln['month_idx'])

        # Carry-forward dues for THIS session
        carry_forward = []
        cf_total = Decimal('0.00')
        cf_remaining = Decimal('0.00')
        try:
            cf_dues = CarryForwardDue.objects.filter(
                student=student,
                to_academic_year=year,
                is_fully_settled=False,
            ).select_related('fee_head').order_by('from_academic_year__start_date', 'created_at')
            for cf in cf_dues:
                remaining = _q(_d(cf.due_amount) - _d(cf.amount_settled))
                if remaining > 0:
                    if not summary_only:
                        carry_forward.append({
                            'id': cf.id,
                            'fee_head': cf.fee_head_name or (cf.fee_head.name if cf.fee_head else ''),
                            'month': cf.month or '',
                            'original_amount': _q(_d(cf.original_amount)),
                            'paid_amount': _q(_d(cf.paid_amount)),
                            'due_amount': _q(_d(cf.due_amount)),
                            'amount_settled': _q(_d(cf.amount_settled)),
                            'remaining': remaining,
                            'from_session': cf.from_academic_year.name if cf.from_academic_year else '',
                        })
                    cf_remaining += remaining
                    cf_total += remaining
        except Exception:
            # Never silently under-report what a family owes.
            logger.exception('Failed to calculate carry-forward dues for student %s', getattr(self.student, 'pk', '?'))

        # Student advance (credit): only the UNUSED remainder offsets dues.
        # Consumed portions (amount_used) already settled older charges and
        # must not offset again.
        advance_items = []
        advance_balance = Decimal('0.00')
        try:
            advances = AdvancePayment.objects.filter(
                student=student, academic_year=year
            ).order_by('date', 'id')
            for adv in advances:
                remaining_adv = _q(_d(adv.total_amount) - _d(adv.amount_used))
                if not summary_only:
                    advance_items.append({
                        'id': adv.id,
                        'date': str(adv.date),
                        'date_bs': adv.date_bs or '',
                        'amount': _q(_d(adv.total_amount)),
                        'used': _q(_d(adv.amount_used)),
                        'remaining': remaining_adv,
                        'payment_method': adv.payment_method,
                    })
                advance_balance += remaining_adv
            advance_balance = _q(advance_balance)
        except Exception:
            logger.exception('Failed to calculate student advances for student %s', getattr(self.student, 'pk', '?'))

        net_due = _q(total_due)
        grand_due = _q(max(net_due + cf_remaining - advance_balance, Decimal('0.00')))

        # ------------------------------------------------------------------
        # Charge-level previous outstanding dues (THE authoritative split used
        # by every collection screen). A previous charge contributes ONLY its
        # unresolved remainder: due = max(0, base - discount + fine - paid).
        # The original/net amount is never re-charged.
        #
        # Skipped entirely in summary mode: the breakdown payloads it reads have
        # not been assembled, and the only consumers of summary mode are the
        # stats queries, which read just the `summary` block above.
        # ------------------------------------------------------------------
        previous_dues = []
        previous_due_total = Decimal('0.00')
        current_month_net = Decimal('0.00')
        current_month_due = Decimal('0.00')
        if not summary_only:
            for head in result_fee_heads:
                for line in head['months']:
                    if line.get('is_future'):
                        continue
                    m_idx = line['month_idx']
                    line_net = _q(_d(line['amount']) - _d(line['discount']) + _d(line['fine'])
                                  - _d(line.get('fine_waived', 0)))
                    if m_idx < self.current_month_idx:
                        if _q(line['due']) > 0:
                            previous_dues.append({
                                'invoice_id': line['invoice_id'] or None,
                                'invoice_item_id': line['invoice_item_id'],
                                'fee_head_id': head['id'],
                                'fee_head_name': head['name'],
                                'label': line.get('label', ''),
                                'month': line['month'],
                                'month_idx': m_idx,
                                'base_amount': _q(line['amount']),
                                'discount': _q(line['discount']),
                                'fine': _q(line['fine']),
                                'net_payable': line_net,
                                'paid': _q(line['paid']),
                                'due': _q(line['due']),
                                'is_carry_forward': False,
                            })
                            previous_due_total += _q(line['due'])
                    elif m_idx == self.current_month_idx:
                        current_month_net += line_net
                        current_month_due += _q(max(line_net - _d(line['paid']), Decimal('0.00')))

            # Cross-session carry-forward dues count as previous dues as well
            for cf in carry_forward:
                previous_dues.append({
                    'invoice_id': None,
                    'invoice_item_id': None,
                    'fee_head_id': None,
                    'fee_head_name': cf['fee_head'],
                    'month': cf['month'],
                    'month_idx': -1,
                    'base_amount': cf['original_amount'],
                    'discount': Decimal('0.00'),
                    'fine': Decimal('0.00'),
                    'net_payable': cf['due_amount'],
                    'paid': _q(cf['amount_settled']),
                    'due': cf['remaining'],
                    'is_carry_forward': True,
                })
                previous_due_total += _q(cf['remaining'])

            previous_dues.sort(key=lambda r: (r['month_idx'], r['fee_head_name']))

        return {
            'fee_heads': result_fee_heads,
            'summary': {
                'total_gross': total_gross,
                'total_discount': total_discount,
                'total_fine': total_fine,
                'total_paid': total_paid,
                'total_required': total_required,
                'total_required_all_months': _q(total_required_all_months),
                'total_due': total_due,
                'total_due_all_months': _q(total_due_all_months),
                'net_due': net_due,
                'fully_paid': _q(total_due_all_months + cf_remaining - advance_balance) <= 0,
            },
            'carry_forward': {
                'items': carry_forward,
                'total': cf_remaining,
                'remaining': cf_remaining,
            },
            'advance': {
                'items': advance_items,
                'balance': advance_balance,
            },
            'previous_dues': previous_dues,
            'previous_due_total': _q(previous_due_total),
            'current_month_net': _q(current_month_net),
            'current_month_due': _q(current_month_due),
            'grand_due': grand_due,
            'current_month': self.current_bs_month,
            'current_month_idx': self.current_month_idx,
            'waived': waived_list,
            'monthly': monthly_totals,
        }


def calculate_student_fees(student, academic_year, current_bs_month=None,
                           summary_only=False):
    """Backward-compatible wrapper around the single engine.

    `summary_only` skips assembling the per-head/month breakdowns, leaving just
    the `summary` block - used by the roll-wide stats endpoint.
    """
    return FeeCalculationService(
        student, academic_year, current_bs_month).calculate(summary_only=summary_only)


def calculate_student_bill(student, academic_year, billing_month=None,
                           payment_amount=0, extra_discount=0, extra_fine=0):
    """Consolidated billing — the SINGLE source of truth for Fee Collection,
    Receipt, Ledger, Dashboard and Reports.

    Flow (one consolidated bill, fee heads tracked separately internally):
        Applicable Fees (up to billing month, future excluded, paid NOT re-charged)
          -> Gross Total
          -> Less Discount
          -> Add Fine
          -> Add Previous Due (past-month remainders + cross-session carry-forward)
          -> TOTAL PAYABLE
          -> Less Current Payment
          -> REMAINING DUE

    - `billing_month` defaults to the current BS month. Only months with
      month_idx <= billing month are applicable; future months are listed
      separately and never added to the bill.
    - Already-paid amounts are subtracted per line (due = net - paid), so a
      paid month is never charged again.
    - `extra_discount` / `extra_fine` model cashier input for THIS payment
      preview (validated: discount can never exceed the billable amount).
    - `payment_amount` is only used to preview remaining_due / advance.
    """
    billing_month = billing_month or get_current_bs_month()
    calc = FeeCalculationService(student, academic_year, billing_month).calculate()

    # Applicable ONLY up to the billing month: future months are never part
    # of Gross/Discount/Fine/Paid (summary totals span the whole year, so
    # they must NOT be used here — otherwise e.g. Gross 914 appears while
    # the per-head breakdown correctly sums 484).
    nf_gross = Decimal('0.00')
    nf_disc = Decimal('0.00')
    nf_fine = Decimal('0.00')
    nf_paid = Decimal('0.00')
    nf_due = Decimal('0.00')
    for head in calc['fee_heads']:
        for ln in head['months']:
            if ln.get('is_future'):
                continue
            nf_gross += _d(ln['amount'])
            nf_disc += _d(ln['discount'])
            # A waived fine is not payable. Keep it out of the preview totals
            # (m.due already subtracts it) so the bill never asks for money the
            # school wrote off.
            nf_fine += max(_d(ln['fine']) - _d(ln.get('fine_waived', 0)), Decimal('0.00'))
            nf_paid += _d(ln['paid'])
            nf_due += _q(max(_q(_d(ln['amount']) - _d(ln['discount']) + _d(ln['fine'])
                                 - _d(ln.get('fine_waived', 0))) - _d(ln['paid']), Decimal('0.00')))
    gross_fee = _q(nf_gross)
    base_discount = _q(nf_disc)
    base_fine = _q(nf_fine)
    session_paid = _q(nf_paid)
    session_due = _q(nf_due)

    cf_remaining = _q(calc['carry_forward']['remaining'])
    advance_balance = _q(calc['advance']['balance'])
    previous_due_total = _q(calc['previous_due_total'])
    current_month_net = _q(calc['current_month_net'])
    current_month_due = _q(calc['current_month_due'])

    # Per-head breakdown for transparency (applicable months only).
    breakdown = []
    for head in calc['fee_heads']:
        lines = [ln for ln in head['months'] if not ln.get('is_future')]
        if not lines:
            continue
        b_gross = _q(sum((_d(ln['amount']) for ln in lines), Decimal('0.00')))
        b_disc = _q(sum((_d(ln['discount']) for ln in lines), Decimal('0.00')))
        b_fine = _q(sum((max(_d(ln['fine']) - _d(ln.get('fine_waived', 0)), Decimal('0.00'))
                         for ln in lines), Decimal('0.00')))
        b_waived = _q(sum((_d(ln.get('fine_waived', 0)) for ln in lines), Decimal('0.00')))
        b_paid = _q(sum((_d(ln['paid']) for ln in lines), Decimal('0.00')))
        b_net = _q(b_gross - b_disc + b_fine)
        b_due = _q(max(b_net - b_paid, Decimal('0.00')))
        if b_gross <= 0 and b_paid <= 0 and b_due <= 0:
            continue
        breakdown.append({
            'fee_head_id': head['id'],
            'fee_head_name': head['name'],
            'fee_head_code': head.get('code', ''),
            'condition': head.get('condition', ''),
            'gross': b_gross,
            'discount': b_disc,
            'fine': b_fine,
            'fine_waived': b_waived,
            'net': b_net,
            'paid': b_paid,
            'due': b_due,
            'months': [ln['month'] for ln in lines],
        })
    breakdown.sort(key=lambda r: r['fee_head_name'])

    # Cashier adjustments for this payment preview.
    extra_discount = _q(extra_discount)
    extra_fine = _q(extra_fine)
    discount_total = _q(base_discount + extra_discount)
    fine_total = _q(base_fine + extra_fine)

    # Current bill total = applicable net + cashier fine - cashier discount.
    # (Base discount/fine are already inside the stored lines.)
    current_bill_total = _q(gross_fee - discount_total + fine_total)
    # Amount already settled on applicable lines never re-enters the bill.
    unpaid_current = _q(max(current_bill_total - session_paid, Decimal('0.00')))

    # TOTAL PAYABLE = unpaid current session dues + cross-session previous
    # due + cashier FINE - cashier discount - usable advance.
    #
    # Prior advance can settle existing dues only; the allocation engine never
    # lets it pay a fine keyed in by this cashier (services.py: adv_cap =
    # net_due - fine). Subtracting the whole advance from a total that INCLUDES
    # extra_fine used to suggest Rs 0 cash for a fine that must be paid in cash.
    base_payable = max(session_due + cf_remaining - extra_discount, Decimal('0.00'))
    usable_advance = min(advance_balance, base_payable)
    total_payable = _q(max(base_payable - usable_advance, Decimal('0.00')) + extra_fine)
    check_base = max(previous_due_total + current_month_due - extra_discount, Decimal('0.00'))
    check_total = _q(max(check_base - usable_advance, Decimal('0.00')) + extra_fine)

    payment_amount = _q(payment_amount)
    if payment_amount > 0:
        remaining_due = _q(max(total_payable - payment_amount, Decimal('0.00')))
        advance_after = _q(max(payment_amount - total_payable, Decimal('0.00')))
    else:
        remaining_due = total_payable
        advance_after = Decimal('0.00')

    validations = []
    if discount_total > gross_fee + fine_total:
        validations.append('discount_exceeds_billable')
    if discount_total < 0 or extra_fine < 0 or payment_amount < 0:
        validations.append('negative_input')
    if check_total != total_payable:
        validations.append('totals_mismatch')
    if payment_amount > total_payable and total_payable > 0:
        validations.append('overpayment_becomes_advance')

    future_items = []
    for head in calc['fee_heads']:
        for ln in head['months']:
            if ln.get('is_future') and _q(ln['net']) > 0:
                future_items.append({
                    'fee_head_id': head['id'],
                    'fee_head_name': head['name'],
                    'month': ln['month'],
                    'net': _q(ln['net']),
                })

    return {
        'student_id': getattr(student, 'id', None),
        'academic_year_id': getattr(academic_year, 'id', None),
        'academic_year_name': getattr(academic_year, 'name', ''),
        'billing_month': billing_month,
        'billing_month_idx': calc['current_month_idx'],
        'fee_breakdown': breakdown,
        'gross_fee': gross_fee,
        'discount': discount_total,
        'base_discount': base_discount,
        'extra_discount': extra_discount,
        'after_discount': _q(gross_fee - discount_total),
        'fine': fine_total,
        'base_fine': base_fine,
        'extra_fine': extra_fine,
        'current_bill_total': current_bill_total,
        'session_paid': session_paid,
        'session_due': session_due,
        'unpaid_current': unpaid_current,
        'previous_dues': calc['previous_dues'],
        'previous_due_total': previous_due_total,
        'carry_forward_remaining': cf_remaining,
        'current_month_net': current_month_net,
        'current_month_due': current_month_due,
        'advance_balance': advance_balance,
        'total_payable': total_payable,
        'payment_amount': payment_amount,
        'remaining_due': remaining_due,
        'advance_after_payment': advance_after,
        'future_items': future_items,
        'future_excluded_total': _q(sum((_d(f['net']) for f in future_items), Decimal('0.00'))),
        'waived': calc.get('waived', []),
        'grand_due': calc['grand_due'],
        'validations': validations,
        'balanced': check_total == total_payable,
    }


@transaction.atomic
def create_refund(*, invoice, amount, reason, refund_mode='Cash', date, date_bs='',
                  payment=None, fee_head=None, created_by=None,
                  expected_academic_year=None):
    """Create a refund, reduce the exact paid amounts (FIFO per line), append a
    student-ledger debit and refresh invoice status. Returns the Refund row.

    - `fee_head` (optional FeeHead): restrict the deduction to that head's lines.
    - `expected_academic_year` (optional AcademicYear): when given, refuse to
      refund an invoice that does not belong to that session.
    - The refunded amount is also attributed to the original payments of the
      invoice (oldest first) via RefundPaymentItem so each payment exposes a
      correct refunded_amount/refund_status.

    Raises ValueError when the amount is invalid or exceeds what is paid.
    """
    from apps.payments.models import Payment

    if expected_academic_year is not None:
        invoice_year = invoice.academic_year
        if invoice_year is None or invoice_year != expected_academic_year:
            raise ValueError(
                'Refund denied: this invoice belongs to a different academic '
                f'session ({invoice_year.name if invoice_year else "unknown"}).'
            )

    # Serialize concurrent refunds on the same invoice so a double submit can
    # never deduct the same money twice.
    invoice = Invoice.objects.select_for_update().get(pk=invoice.pk)

    if payment is not None and not Payment.objects.filter(
        pk=payment.pk, items__invoice=invoice,
    ).exists():
        raise ValueError('The original payment does not belong to this invoice.')

    amount = _q(amount)
    if amount <= 0:
        raise ValueError('Refund amount must be positive.')
    if amount > _d(invoice.amount_paid):
        raise ValueError(
            f'Refund amount Rs {amount} exceeds the amount paid '
            f'(Rs {invoice.amount_paid}).'
        )

    from apps.payments.services import next_document_no
    refund_no = next_document_no(
        'refund', prefix='REFUND',
        seed_max=lambda: Refund.objects.aggregate(m=models.Max('id'))['m'] or 0,
    )

    refund = Refund.objects.create(
        invoice=invoice,
        payment=payment,
        refund_no=refund_no,
        fee_head=fee_head,
        amount=amount,
        reason=reason,
        refund_mode=refund_mode,
        date=date,
        date_bs=date_bs,
        created_by=created_by,
    )

    # --- reduce paid amounts on invoice lines (FIFO) ------------------------
    items = invoice.items.filter(amount_paid__gt=0)
    if fee_head is not None:
        items = items.filter(fee_head=fee_head)
    remaining = amount
    deleted_snapshots = []
    for item in items.order_by('id'):
        if remaining <= 0:
            break
        original_paid = _d(item.amount_paid)
        cut = _q(min(original_paid, remaining))
        item.amount_paid = _q(original_paid - cut)
        if item.amount_paid == 0:
            deleted_snapshots.append({
                'fee_head_id': item.fee_head_id,
                'fee_head_name': item.fee_head.name if item.fee_head_id else '',
                'amount': str(item.amount),
                'discount': str(item.discount),
                'fine': str(item.fine),
                'fine_waived': str(item.fine_waived or 0),
                'benefit_type': item.benefit_type or BENEFIT_PLAIN,
                'benefit_label': item.benefit_label or '',
                'month': item.month or '',
                'amount_paid_before_refund': str(original_paid),
                'refund_cut': str(cut),
            })
            # Keep a tombstone so neither the fee projection nor invoice
            # generation can bring this fully-refunded charge back as a due.
            from apps.fees.models import DeletedFeeCharge
            DeletedFeeCharge.objects.create(
                student=invoice.student, academic_year=invoice.academic_year,
                fee_head_id=item.fee_head_id,
                fee_head_name=item.fee_head.name if item.fee_head_id else '',
                month=item.month or '', waived_amount=item.amount,
                reason=f'Refund {refund_no}',
            )
            item.delete()
        else:
            item.save(update_fields=['amount_paid'])
        remaining -= cut
    if remaining > 0:
        raise ValueError(
            'Refund cannot be fully deducted: insufficient paid amount under '
            'the selected fee head.'
        )

    if deleted_snapshots:
        refund.refunded_items = deleted_snapshots
        refund.save(update_fields=['refunded_items'])

    # --- attribute the refund to the original payments (FIFO) ---------------
    from apps.payments.models import Payment, PaymentItem as _PaymentItem
    payments = Payment.objects.filter(
        items__invoice=invoice, status='Active', is_reversed=False,
    ).exclude(id=payment.id if payment else None).distinct().order_by('date', 'id')
    if payment is not None:
        payments = list(payments)
        payments.insert(0, payment)
    leftover = amount
    for pmt in payments:
        if leftover <= 0:
            break
        already = sum(
            (_d(i.amount) for i in pmt.refund_payment_items.all()), Decimal('0.00')
        )
        attrib_total = sum(
            (_d(pi.amount) + _d(pi.fine) for pi in
             pmt.items.filter(invoice=invoice).all()), Decimal('0.00')
        )
        avail = _q(max(attrib_total - already, Decimal('0.00')))
        if avail <= 0:
            continue
        draw = _q(min(avail, leftover))
        RefundPaymentItem.objects.create(refund=refund, payment=pmt, amount=draw)
        leftover -= draw

    ledger_entry(
        invoice.student, invoice.academic_year, 'refund', refund_no,
        date, date_bs, f"Refund - {reason}",
        debit=amount, payment=payment, invoice=invoice,
    )

    refresh_invoice_status(invoice)
    return refund


def void_refund(refund):
    """Delete a refund, putting the money back onto its invoice lines.

    Returns (restored_amount, invoice). Caller handles ledger/audit entries.
    """
    from apps.fees.models import InvoiceItem

    inv = refund.invoice
    # One budget for the whole refund. Adding the full refund to every restored
    # line used to credit four times the money when a refund covered four lines.
    remaining = _d(refund.amount)

    # Recreate any invoice items that were deleted when this refund was
    # processed, then put back only what each restored line can still absorb.
    if getattr(refund, 'refunded_items', None):
        for snap in refund.refunded_items:
            item = InvoiceItem.objects.filter(
                invoice=inv,
                fee_head_id=snap.get('fee_head_id'),
                month=(snap.get('month') or '').strip() or None,
            ).first()
            from apps.fees.models import DeletedFeeCharge
            DeletedFeeCharge.objects.filter(
                student=inv.student, academic_year=inv.academic_year,
                fee_head_id=snap.get('fee_head_id'),
                month=(snap.get('month') or '').strip(),
                reason__startswith='Refund',
            ).delete()
            if item is None:
                item = InvoiceItem.objects.create(
                    invoice=inv,
                    fee_head_id=snap.get('fee_head_id'),
                    amount=_q(snap.get('amount') or 0),
                    discount=_q(snap.get('discount') or 0),
                    fine=_q(snap.get('fine') or 0),
                    # Restored from the refund's snapshot, so the benefit identity
                    # and any waived fine come back with it rather than reverting
                    # the charge to an unexplained discount.
                    fine_waived=_q(snap.get('fine_waived') or 0),
                    benefit_type=snap.get('benefit_type') or BENEFIT_PLAIN,
                    benefit_label=snap.get('benefit_label') or '',
                    amount_paid=_q(0),
                    month=(snap.get('month') or '').strip() or None,
                )
            room = _q(max(_d(item.amount) - _d(item.amount_paid), Decimal('0.00')))
            add = _q(min(room, remaining))
            if add > 0:
                item.amount_paid = _q(_d(item.amount_paid) + add)
                item.save(update_fields=['amount_paid'])
                remaining -= add

    for item in inv.items.order_by('id'):
        if remaining <= 0:
            break
        room = _q(max(_d(item.amount) - _d(item.amount_paid), Decimal('0.00')))
        add = _q(min(room, remaining))
        if add > 0:
            item.amount_paid = _q(_d(item.amount_paid) + add)
            item.save(update_fields=['amount_paid'])
            remaining -= add
    restored = _q(_d(refund.amount) - remaining)
    RefundPaymentItem.objects.filter(refund=refund).delete()
    refund.delete()
    refresh_invoice_status(inv)
    return restored, inv

