"""Keep Examination Setup in step with the Exam Fee collection calendar.

The Exam Fee head is billed on a fixed set of BS months (e.g. the quarterly
Ashadh / Ashwin / Poush / Chaitra calendar).  Every one of those months must
carry an exam name on the fee-collection screen, otherwise the cashier sees a
bare "Exam Fee — Ashadh" line next to a fully labelled "First Terminal" line.

This module is the single place that turns the configured collection months
into a serial exam schedule:

    Ashadh  -> First Terminal
    Ashwin  -> Second Terminal
    Poush   -> Third Terminal
    Chaitra -> Final Examination

Existing Exam rows are updated in place so marks, routines and progress cards
that point at them stay intact; a missing terminal (e.g. the third one) is
created only when the calendar actually has that month.
"""
from datetime import date, timedelta

from django.db import transaction
from django.db.models import Q
from apps.school.dates import parse_date_value as parse_date
from django.utils import timezone

# Approximate day offsets from Baisakh 1 (the start of the Nepali school year).
# Used only to give a newly aligned exam a sensible AD date range; the BS month
# name on the Exam/ExamType is what the fee engine reads.
_MONTH_DAY_OFFSETS = {
    'Baisakh': 0,
    'Jestha': 30,
    'Ashadh': 61,
    'Shrawan': 92,
    'Bhadra': 123,
    'Ashwin': 153,
    'Kartik': 184,
    'Mangsir': 214,
    'Poush': 245,
    'Magh': 275,
    'Falgun': 306,
    'Chaitra': 336,
}

DEFAULT_EXAM_MONTHS = ['Ashadh', 'Ashwin', 'Poush', 'Chaitra']

_ORDINALS = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth']


def to_bs_date(d):
    """Best-effort AD -> BS (YYYY-MM-DD). Empty string when unavailable."""
    try:
        import nepali_datetime
        return nepali_datetime.date.from_datetime_date(d).strftime('%Y-%m-%d')
    except Exception:
        return ''


def exam_schedule_months():
    """Exam Fee collection months, falling back to the school's quarter calendar."""
    from apps.fees.models import FeeHead

    head = FeeHead.objects.filter(condition='exam', is_active=True).order_by('id').first()
    months = [m.strip() for m in (head.collection_months or '').split(',') if m.strip()] if head else []
    return months or list(DEFAULT_EXAM_MONTHS)


def serial_exam_names(months):
    """['First Terminal', 'Second Terminal', ..., 'Final Examination']."""
    count = len(months)
    if count == 0:
        return []
    if count == 1:
        return ['Final Examination']
    names = []
    for i in range(count - 1):
        names.append(f'{_ORDINALS[i] if i < len(_ORDINALS) else i + 1} Terminal')
    names.append('Final Examination')
    return names


@transaction.atomic
def align_exams_for_year(year, months=None):
    """Align one academic year's exams with the Exam Fee collection months.

    Returns ``{exam_code: Exam}``. Existing exams keep their primary key (and
    therefore every marks/routine row attached to them); only their name,
    month, exam type and dates are brought into line.
    """
    from .models import Exam, ExamType

    months = exam_schedule_months() if months is None else list(months)
    names = serial_exam_names(months)
    aligned = {}

    for index, (month, name) in enumerate(zip(months, names)):
        code = 'FINAL' if index == len(months) - 1 else f'TERM{index + 1}'

        exam_type, _ = ExamType.objects.get_or_create(
            code=code,
            academic_year=year,
            defaults={'name': name, 'month': month, 'order': index + 1},
        )
        if exam_type.name != name or exam_type.month != month or exam_type.order != index + 1:
            exam_type.name = name
            exam_type.month = month
            exam_type.order = index + 1
            exam_type.save(update_fields=['name', 'month', 'order'])

        year_start = year.start_date
        if isinstance(year_start, str):
            year_start = parse_date(year_start) or timezone.localdate()
        start = year_start + timedelta(days=_MONTH_DAY_OFFSETS.get(month, 0) + 10)
        end = start + timedelta(days=7)
        full_name = f'{name} {year.name}'

        exam = Exam.objects.filter(academic_year=year, exam_type=exam_type).order_by('id').first()
        if exam is None:
            # A seed created before this helper existed may have the right exam
            # under a differently coded type. Reuse it rather than orphaning its
            # marks/routines by creating a second Exam for the same term.
            exam = Exam.objects.filter(academic_year=year, name=full_name).order_by('id').first()
        if exam is None:
            exam = Exam(academic_year=year, exam_type=exam_type, is_published=True)

        exam.exam_type = exam_type
        exam.name = full_name
        exam.month = month
        exam.start_date = start
        exam.end_date = end
        exam.start_date_bs = to_bs_date(start)
        exam.end_date_bs = to_bs_date(end)
        exam.save()
        aligned[code] = exam

    # Already-raised exam charges carry the exam name in InvoiceItem.description.
    # Re-label them too, so receipts and the payment history show the corrected
    # serial heading instead of the old, out-of-order one. Amounts are untouched.
    from apps.fees.models import InvoiceItem

    label_by_month = {month: f'{name} {year.name}' for month, name in zip(months, names)}
    for item in InvoiceItem.objects.filter(invoice__academic_year=year, fee_head__condition='exam'):
        label = label_by_month.get((item.month or '').strip())
        if label and item.description != label:
            item.description = label
            item.save(update_fields=['description'])

    return aligned


@transaction.atomic
def ensure_exam_for(year, class_room, exam_type):
    """Find (or create) the class-specific Exam for an exam type.

    Used by the Excel importer when the sheet names an exam type that has no
    Exam row yet. The month comes from the ExamType so fee heads and marks
    stay on the same schedule.
    """
    from .models import Exam

    exam = Exam.objects.filter(
        academic_year=year,
        exam_type=exam_type,
    ).filter(Q(class_room=class_room) | Q(class_room__isnull=True)).order_by('id').first()
    if exam:
        return exam

    months = exam_schedule_months()
    month = (exam_type.month or '').strip()
    if month not in months:
        month = months[0] if months else ''
    year_start = year.start_date
    if isinstance(year_start, str):
        year_start = parse_date(year_start) or timezone.localdate()
    start = year_start + timedelta(days=_MONTH_DAY_OFFSETS.get(month, 0) + 10)
    end = start + timedelta(days=7)

    return Exam.objects.create(
        name=f'{exam_type.name} - {class_room.name} ({year.name})',
        exam_type=exam_type,
        academic_year=year,
        class_room=class_room,
        month=month,
        start_date=start,
        end_date=end,
        start_date_bs=to_bs_date(start),
        end_date_bs=to_bs_date(end),
        is_published=False,
    )
