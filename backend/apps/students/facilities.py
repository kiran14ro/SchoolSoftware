"""One place that answers "what does this student actually have, and what does it cost?"

The school already runs a module for each of these - Transport, Hostel, Library,
Scholarship, Discount, Medical. What it lacked was a single answer, so a clerk
checking a student had to open five screens to find out whether the child rides a
bus, sleeps in a dormitory or holds a concession. This is that answer, assembled
from the modules rather than re-stated by them.

Two rules shape everything here:

  **Nothing is stored twice.** A bus seat lives on TransportAllocation, a bed on
  HostelAllocation, a concession on StudentFeeSetup. This file only reads them. Add
  a new facility later and it is one more block here - no migration, and no way for
  this summary to drift from the screen that owns the record.

  **Nothing is compulsory.** Every block answers with `enrolled: False` and empty
  detail when the student does not use the service. "Not enrolled" is a normal,
  expected state for the vast majority of students, not a gap to be filled in.

The money comes from the fee engine, never from a figure typed in here. A transport
fare is resolved by `resolve_transport_fare` and a hostel bill by
`resolve_hostel_components`, which are the same functions the billing screens call -
so what this page shows and what the student is charged cannot disagree.
"""
from decimal import Decimal

from django.db.models import Count, Q, Sum
from django.utils import timezone

from .models import AcademicYear, Scholarship, Student, StudentMedical

# A facility with no active record for the session reads as "not enrolled".
# Kept as one shape so the UI can render every block the same way.
NOT_ENROLLED = {'enrolled': False}


def _dec(value):
    return Decimal(value or 0)


def _is_live(record, today=None):
    """Whether an allocation is currently in force, honouring its own window.

    An end date in the past means the student has left the service even though the
    row is still marked active, and the fee screens honour that too. Reporting them
    as enrolled would contradict the bill.
    """
    if record is None:
        return False
    if not getattr(record, 'is_active', True):
        return False
    from django.utils import timezone
    today = today or timezone.now().date()
    start = getattr(record, 'effective_from', None) or getattr(record, 'start_date', None)
    end = getattr(record, 'effective_to', None) or getattr(record, 'end_date', None)
    if start and today < start:
        return False
    if end and today > end:
        return False
    return True


# ---------------------------------------------------------------------------
# One student, in full. This is the profile tab: the money is resolved properly
# because there is only ever one student on the screen.
# ---------------------------------------------------------------------------

def facilities_for_student(student, academic_year):
    """Every facility this student uses this session, with what each one costs."""
    from apps.transport.models import TransportAllocation

    return {
        'academic_year': _year_ref(academic_year),
        'transport': _transport(student, academic_year),
        'hostel': _hostel(student, academic_year),
        'scholarship': _scholarship(student, academic_year),
        'discount': _discount(student, academic_year),
        'library': _library(student, academic_year),
        'medical': _medical(student),
        'other': _generic_facilities(student, academic_year),
    }


def _year_ref(year):
    if year is None:
        return None
    return {'id': year.id, 'name': year.name, 'is_current': year.is_current}


def _generic_facilities(student, academic_year):
    """Meal plans, sports, ECA and the rest of what the school offers.

    Only the generic StudentFacility rows, and only the ones in force today. A
    pending request is deliberately excluded: it is waiting for a signature, so
    showing it as a facility the student has would overstate what is agreed.
    Transport, hostel and library stay in their own modules and are not merged
    into this list - they have their own allocation screens and their own billing.
    """
    from apps.fees.models import StudentFacility

    rows = (StudentFacility.objects
            .filter(student=student, academic_year=academic_year, status='active')
            .select_related('facility')
            .order_by('facility__sort_order', 'facility__name'))

    today = timezone.now().date()
    out = []
    for row in rows:
        start = row.start_date
        end = row.end_date
        if start and start > today:
            continue
        if end and end < today:
            continue
        out.append({
            'id': row.id,
            'facility_id': row.facility_id,
            'name': row.facility.name,
            'code': row.facility.code,
            'category': row.facility.category,
            'emoji': _facility_emoji(row.facility.category),
            'detail': row.detail or '',
            'is_fee_applicable': row.facility.is_fee_applicable,
            'fee_head': row.facility.fee_head.name if row.facility.fee_head_id else '',
            'start_date': start,
            'end_date': end,
            'requires_approval': row.facility.requires_approval,
        })
    return out


# Mirrors Facility.CATEGORY_EMOJI in apps.fees.models. Kept as a dict rather
# than importing the model at module level to avoid an import cycle.
_CATEGORY_EMOJI = {
    'meal': '🍱', 'sports': '🏅', 'eca': '🎨', 'academic': '📚',
    'welfare': '🎒', 'other': '✨',
}


def _facility_emoji(category):
    return _CATEGORY_EMOJI.get(category or '', '✨')


def _transport(student, academic_year):
    """The bus seat, and the fare it is billed at.

    The fare is resolved rather than stored, so raising fares or moving a student
    to another stop needs no edit here and cannot leave a stale number behind.
    """
    from apps.fees.accommodation import resolve_transport_fare
    from apps.transport.models import TransportAllocation

    alloc = (TransportAllocation.objects
             .filter(student=student, academic_year=academic_year, is_active=True)
             .select_related('route', 'stop', 'vehicle')
             .order_by('-id').first())
    if not _is_live(alloc):
        return dict(NOT_ENROLLED, label='Day scholar')

    fare = resolve_transport_fare(alloc, academic_year)
    return {
        'enrolled': True,
        'label': alloc.route.name if alloc.route_id else 'Bus',
        'route': alloc.route.name if alloc.route_id else '',
        'route_code': alloc.route.code if alloc.route_id else '',
        'stop': alloc.stop.name if alloc.stop_id else '',
        'vehicle_no': alloc.vehicle.vehicle_no if alloc.vehicle_id else '',
        'vehicle_model': alloc.vehicle.model if alloc.vehicle_id else '',
        'seat_no': alloc.seat_no or '',
        'effective_from': alloc.effective_from,
        'effective_to': alloc.effective_to,
        'fare_amount': fare['amount'] if fare else 0,
        'fare_frequency': fare['frequency'] if fare else '',
        'fare_source': fare['source'] if fare else '',
        'allocation_id': alloc.id,
    }


def _hostel(student, academic_year):
    """The bed, and the bill broken into the parts a family can read."""
    from apps.fees.accommodation import resolve_hostel_components
    from apps.hostel.models import HostelAllocation

    alloc = (HostelAllocation.objects
             .filter(student=student, academic_year=academic_year, is_active=True)
             .select_related('building', 'room', 'bed')
             .order_by('-id').first())
    if not _is_live(alloc):
        return dict(NOT_ENROLLED, label='Day scholar')

    components = resolve_hostel_components(alloc, academic_year)
    # Spread onto a month so the figure can be compared with the bus fare beside
    # it. A component collected monthly is already a monthly figure; one collected
    # yearly is divided across twelve so the column means the same thing for
    # everyone.
    times_per_year = {'monthly': 12, 'quarterly': 4, 'half_yearly': 2, 'annual': 1}
    monthly = Decimal('0.00')
    for c in components:
        # Decimal / Decimal: a float factor would turn the whole sum into a float
        # and hand the frontend a rounded figure it cannot trust.
        monthly += _dec(c['amount']) * Decimal(times_per_year.get(c['frequency'], 12)) / 12

    return {
        'enrolled': True,
        'label': (f"{alloc.building.code}-{alloc.room.room_no}"
                  if alloc.building_id and alloc.room_id else 'Resident'),
        'building': alloc.building.name if alloc.building_id else '',
        'warden': alloc.building.warden_name if alloc.building_id else '',
        'room_no': alloc.room.room_no if alloc.room_id else '',
        'bed_no': alloc.bed.bed_no if alloc.bed_id else '',
        'room_type': alloc.room.room_type if alloc.room_id else '',
        'start_date': alloc.start_date,
        'end_date': alloc.end_date,
        'charges': [
            {'name': c['name'], 'amount': c['amount'], 'frequency': c['frequency']}
            for c in components
        ],
        'monthly_total': monthly.quantize(Decimal('0.01')),
        'allocation_id': alloc.id,
    }


def _scholarship(student, academic_year):
    """The concession, whether it came from the admission form or a Scholarship record.

    Both routes reach the fee engine the same way, so this reports whichever is in
    force and says which - a clerk wondering why a student pays less deserves an
    answer, not a second place to look.
    """
    records = list(Scholarship.objects.filter(
        student=student, academic_year=academic_year, is_active=True).order_by('-id'))
    on_record = bool(records)

    percent = _dec(student.scholarship_percent) if student.is_scholarship else Decimal('0')
    label = ''
    if records:
        rec = records[0]
        label = rec.get_scholarship_type_display()
        if not percent:
            percent = _dec(rec.percentage)
        if rec.scholarship_type == 'full':
            percent = Decimal('100')

    if not on_record and percent <= 0:
        return dict(NOT_ENROLLED, label='No concession')

    return {
        'enrolled': True,
        # `source` matters: 'admission form' means the percentage came off the
        # student record, 'scholarship record' means a Scholarship row granted it.
        'source': 'scholarship record' if on_record else 'admission form',
        'percent': percent,
        'label': label or 'Concession on admission form',
        'records': [
            {
                'type': r.get_scholarship_type_display(),
                'percentage': r.percentage,
                'amount': r.amount,
                'start_date': r.start_date,
                'end_date': r.end_date,
                'remarks': r.remarks,
            }
            for r in records
        ],
    }


def _discount(student, academic_year):
    """Hand-entered fee concessions, kept apart from the scholarship.

    Separated because they are withdrawn differently: taking back a scholarship must
    not quietly restore a discount the accountant typed in on purpose.
    """
    from apps.fees.models import StudentFeeSetup
    from apps.fees.money import is_scholarship_benefit

    # A setup waiting for approval grants nothing yet (same gate as the fee
    # engine). Do not filter on the legacy `scholarship` marker either - a plain
    # discount has an empty marker but is still a real concession.
    rows = list(StudentFeeSetup.objects.filter(
        student=student, academic_year=academic_year, requires_approval=False))

    pct_rows = [r for r in rows if _dec(r.discount_pct) > 0]
    fixed_rows = [r for r in rows if _dec(r.discount_pct) <= 0 and _dec(r.discount) > 0]
    benefit_rows = pct_rows + fixed_rows

    if not benefit_rows:
        return dict(NOT_ENROLLED, label='No discount')

    best_pct = max((_dec(r.discount_pct) for r in pct_rows), default=Decimal('0'))
    return {
        'enrolled': True,
        'percent': best_pct,
        'fixed': max((_dec(r.discount) for r in fixed_rows), default=Decimal('0')),
        'fee_head_count': len(benefit_rows),
        'scholarship_applied': any(
            is_scholarship_benefit(r.benefit_type) for r in benefit_rows),
    }


def _library(student, academic_year):
    """Membership and what they currently have out on loan."""
    from apps.library.models import LibraryFine, LibraryIssue, LibraryMember

    member = (LibraryMember.objects
              .filter(student=student).select_related('academic_year').order_by('-id').first())
    if member is None:
        return dict(NOT_ENROLLED, label='Not a member')

    # Counted live rather than from a stored figure, which drifts after a book
    # comes back and nothing decrements it. A lost book still counts as out: the
    # family owes for it until it is written off or paid for.
    issued = LibraryIssue.objects.filter(
        member=member, status__in=['issued', 'overdue', 'lost']).count()
    fines = _dec(LibraryFine.objects.filter(
        member=member, status__in=['pending', 'partial']
    ).aggregate(t=Sum('remaining_amount'))['t'])

    return {
        'enrolled': True,
        'label': f'Member {member.member_id}',
        'member_id': member.member_id,
        'card_number': member.card_number or '',
        'status': member.status,
        'max_books': member.max_books,
        'valid_until': member.valid_until,
        'issued': issued,
        'unpaid_fines': fines,
    }


def _medical(student):
    """The health record. Optional - most schools only fill this in when needed."""
    record = StudentMedical.objects.filter(student=student).first()
    blood = (student.blood_group or record.blood_group) if record else student.blood_group
    if record is None and not blood:
        return dict(NOT_ENROLLED, label='No health record')

    return {
        'enrolled': True,
        'label': blood or 'Health record on file',
        'blood_group': blood or '',
        'height': record.height if record else None,
        'weight': record.weight if record else None,
        'allergies': record.allergies if record else '',
        'medical_conditions': record.medical_conditions if record else '',
        'medications': record.medications if record else '',
        'emergency_contact': (record.emergency_contact if record else '') or '',
        'emergency_phone': (record.emergency_phone if record else '') or '',
        'doctor_name': (record.doctor_name if record else '') or '',
        'doctor_phone': (record.doctor_phone if record else '') or '',
    }


# ---------------------------------------------------------------------------
# The whole roll, for the overview screen.
#
# Deliberately does NOT call the per-student functions above: those resolve money
# per allocation, which is fine for one student and ruinous for a thousand. This
# asks the six questions that can be answered with six queries, and reports
# enrolment only. The figures live on the screens that own them, and on the profile
# tab where there is one student to charge the cost of resolving them.
# ---------------------------------------------------------------------------

def facilities_overview(*, academic_year, class_room=None, search=''):
    """Enrolment across every student in a session, plus counts for the header."""
    from apps.fees.models import StudentFeeSetup, StudentFacility
    from apps.hostel.models import HostelAllocation
    from apps.library.models import LibraryIssue, LibraryMember
    from apps.transport.models import TransportAllocation

    students = (Student.objects
                .filter(academic_year=academic_year, current_class__isnull=False)
                .select_related('current_class', 'section')
                .order_by('current_class__order', 'roll_no', 'first_name'))
    if class_room:
        students = students.filter(current_class_id=class_room)
    if search:
        students = students.filter(
            Q(first_name__icontains=search) | Q(last_name__icontains=search)
            | Q(admission_no__icontains=search))

    rows = list(students[:1000])
    ids = [s.id for s in rows]

    def by_student(qs, key='student_id'):
        """Collapse a queryset to {student_id: queryset} with one query, not one each."""
        out = {}
        for row in qs:
            out.setdefault(getattr(row, key), []).append(row)
        return out

    bus = by_student(TransportAllocation.objects.filter(
        student_id__in=ids, academic_year=academic_year, is_active=True
    ).select_related('route', 'stop', 'vehicle'))

    beds = by_student(HostelAllocation.objects.filter(
        student_id__in=ids, academic_year=academic_year, is_active=True
    ).select_related('building', 'room', 'bed'))

    grants = by_student(Scholarship.objects.filter(
        student_id__in=ids, academic_year=academic_year, is_active=True))

    # Every fee setup can carry a benefit, not just the legacy scholarship ones,
    # and a row awaiting approval must not be reported as an active concession.
    setups = by_student(StudentFeeSetup.objects.filter(
        student_id__in=ids, academic_year=academic_year, requires_approval=False))

    # Generic facilities (meal plans, sports, ECA...). One query for the whole
    # page rather than one per student.
    generic = by_student(StudentFacility.objects.filter(
        student_id__in=ids, academic_year=academic_year, status='active'
    ).select_related('facility'))

    members = {m.student_id: m for m in LibraryMember.objects.filter(
        student_id__in=ids).select_related('academic_year')}

    # One query for all health records, not one per student in the loop below.
    medical_by_student = {m.student_id: m for m in StudentMedical.objects.filter(
        student_id__in=ids)}

    # One aggregate for every member's loans, instead of a count per student.
    member_ids = [m.id for m in members.values()]
    issued_counts = dict(
        LibraryIssue.objects.filter(
            member_id__in=member_ids, status__in=['issued', 'overdue', 'lost'])
        .values_list('member_id').annotate(n=Count('id')).values_list('member_id', 'n')
    ) if member_ids else {}

    out_rows = []
    summary = {'total': len(rows), 'transport': 0, 'hostel': 0, 'scholarship': 0,
               'discount': 0, 'library': 0, 'medical': 0, 'other': 0}

    today = timezone.now().date()

    def in_force(row):
        if row.start_date and row.start_date > today:
            return False
        if row.end_date and row.end_date < today:
            return False
        return True

    for s in rows:
        a = next((x for x in reversed(bus.get(s.id, [])) if _is_live(x)), None)
        h = next((x for x in reversed(beds.get(s.id, [])) if _is_live(x)), None)
        g = grants.get(s.id, [])
        fee_rows = setups.get(s.id, [])
        m = members.get(s.id)

        has_scholarship = bool(s.is_scholarship and _dec(s.scholarship_percent) > 0) or bool(g)
        percent = _dec(s.scholarship_percent) if s.is_scholarship else Decimal('0')
        if not percent and g:
            percent = _dec(g[0].percentage)
            if g[0].scholarship_type == 'full':
                percent = Decimal('100')

        has_discount = any(_dec(r.discount) > 0 or _dec(r.discount_pct) > 0
                           for r in fee_rows)
        medical = medical_by_student.get(s.id)
        has_medical = bool(medical) or bool(s.blood_group)

        live_generic = [r for r in generic.get(s.id, []) if in_force(r)]

        if a: summary['transport'] += 1
        if h: summary['hostel'] += 1
        if has_scholarship: summary['scholarship'] += 1
        if has_discount: summary['discount'] += 1
        if m and m.status == 'active': summary['library'] += 1
        if has_medical: summary['medical'] += 1
        if live_generic: summary['other'] += 1

        out_rows.append({
            'id': s.id,
            'admission_no': s.admission_no,
            'full_name': s.full_name,
            'roll_no': s.roll_no,
            'class_room_name': s.current_class.name if s.current_class_id else '',
            'section_name': s.section.name if s.section_id else '',
            'transport': {
                'enrolled': a is not None,
                'label': a.route.name if a and a.route_id else '',
                'vehicle_no': a.vehicle.vehicle_no if a and a.vehicle_id else '',
                'stop': a.stop.name if a and a.stop_id else '',
            },
            'hostel': {
                'enrolled': h is not None,
                'label': (f"{h.building.code}-{h.room.room_no}"
                          if h and h.building_id and h.room_id else ''),
                'building': h.building.name if h and h.building_id else '',
                'room_no': h.room.room_no if h and h.room_id else '',
                'bed_no': h.bed.bed_no if h and h.bed_id else '',
            },
            'scholarship': {
                'enrolled': has_scholarship,
                'percent': percent,
                'label': g[0].get_scholarship_type_display() if g else '',
            },
            'discount': {'enrolled': has_discount},
            'library': {
                'enrolled': bool(m and m.status == 'active'),
                'member_id': m.member_id if m else '',
                'issued': issued_counts.get(m.id, 0) if m else 0,
            },
            'medical': {'enrolled': has_medical, 'blood_group': s.blood_group or ''},
            'other': {
                'enrolled': bool(live_generic),
                'count': len(live_generic),
                'items': [{
                    'id': r.id,
                    'name': r.facility.name,
                    'code': r.facility.code,
                    'category': r.facility.category,
                    'emoji': _facility_emoji(r.facility.category),
                    'detail': r.detail or '',
                    'is_fee_applicable': r.facility.is_fee_applicable,
                } for r in live_generic],
            },
        })

    return {'summary': summary, 'students': out_rows}