from django.utils import timezone
"""Keep student / teacher / fee data aligned with the active academic year.

The office picks the running session once (AcademicYear.is_current). Everything
else has to follow it without anyone re-entering data by hand:

- active students are moved onto that session,
- a StudentAcademicRecord is created for each of them,
- teacher subject links are stamped with the session,
- students without any bill get an invoice raised so the portal is never empty.

The module is intentionally dependency-light and all heavy imports happen inside
the functions so it can be used from signals, viewsets and management commands
without circular-import trouble.
"""

from datetime import date


def get_current_academic_year(today=None):
    """The session the school is running right now.

    The admin-set ``is_current`` flag wins, except when it points at a session
    that has already ended while a newer one covers today - in that case the
    calendar is right and the flag is stale, so the covering session is used.
    """
    from apps.students.models import AcademicYear

    today = today or timezone.localdate()
    flagged = AcademicYear.objects.filter(is_current=True).order_by('-start_date').first()
    covering = (AcademicYear.objects
                .filter(start_date__lte=today, end_date__gte=today)
                .order_by('-start_date')
                .first())

    if flagged and covering and flagged.id != covering.id:
        # Flag left on a finished session (e.g. after the new session started).
        return covering
    if flagged:
        return flagged
    if covering:
        return covering
    return AcademicYear.objects.order_by('-start_date').first()


def mark_sole_current(year):
    """Make ``year`` the only session flagged current."""
    from apps.students.models import AcademicYear

    AcademicYear.objects.exclude(pk=year.pk).filter(is_current=True).update(is_current=False)
    if not year.is_current:
        AcademicYear.objects.filter(pk=year.pk).update(is_current=True)
        year.is_current = True


def sync_academic_year(year=None, reassign_students=True, generate_invoices=True,
                       copy_setup=True):
    """Bring students, teachers, bills and setup data onto ``year``.

    Returns a small summary dict so callers (and the management command) can
    report what actually changed. Safe to run repeatedly.
    """
    from apps.students.models import AcademicYear, Student, StudentAcademicRecord, TeacherSubject

    if year is None:
        year = get_current_academic_year()
    if year is None:
        return {'year': None, 'students': 0, 'records': 0, 'teachers': 0, 'invoices': 0}

    if isinstance(year, int):
        year = AcademicYear.objects.get(pk=year)

    mark_sole_current(year)

    summary = {'year': year.name, 'students': 0, 'records': 0, 'teachers': 0, 'invoices': 0}

    # Configuration (fee table, CAS rubric/indicators, salary packages,
    # transport/hostel fares) belongs to the session but rarely changes, so a
    # new session inherits it. Transactions are never copied.
    if copy_setup:
        from apps.school.session_rollover import previous_session, rollover_session
        source = previous_session(year)
        if source is not None:
            # Setup copying must never block the student/invoice sync. A
            # constraint problem is reported in the summary and can be retried
            # from the "Copy previous" button.
            try:
                summary['setup'] = rollover_session(source, year)
            except Exception as exc:  # pragma: no cover - defensive
                summary['setup'] = {}
                summary['setup_error'] = str(exc)

    students = list(Student.objects.filter(is_active=True).select_related('current_class', 'section'))
    for student in students:
        changed = False
        if reassign_students and student.academic_year_id != year.id:
            student.academic_year = year
            changed = True
        if changed:
            student.save(update_fields=['academic_year', 'updated_at'])
            summary['students'] += 1

        if student.current_class_id:
            _, created = StudentAcademicRecord.objects.get_or_create(
                student=student,
                academic_year=year,
                defaults={
                    'class_room': student.current_class,
                    'section': student.section,
                    'roll_no': student.roll_no or '',
                    'status': 'active',
                },
            )
            if created:
                summary['records'] += 1

    # Teacher ↔ subject links belong to the running session too. Only rows with
    # no session are stamped; historical assignments keep their own year.
    stamped = TeacherSubject.objects.filter(academic_year__isnull=True).update(academic_year=year)
    summary['teachers'] = stamped

    try:
        from apps.hr.models import TeacherSubjectAssignment
        summary['teachers'] += TeacherSubjectAssignment.objects.filter(
            academic_year__isnull=True).update(academic_year=year)
    except Exception:
        pass

    if generate_invoices:
        summary['invoices'] = generate_year_invoices(year)

    return summary


def generate_year_invoices(year):
    """Make sure every active student has this session's bill.

    The generate action is idempotent per (student, session, fee head, month),
    so calling it again never double-charges; it only fills in what is missing
    for the running year. Older sessions keep their own invoices untouched.
    """
    from apps.students.models import Student
    from apps.students.serializers import StudentSerializer

    created = 0
    qs = Student.objects.filter(academic_year=year, is_active=True,
                                current_class__isnull=False)
    for student in qs.iterator():
        response = StudentSerializer._auto_generate_invoice(student)
        data = getattr(response, 'data', {}) or {}
        if getattr(response, 'status_code', None) == 201 and data.get('invoices'):
            created += 1
    return created
