"""Carry a session's *setup* data into the next session.

A school does not re-enter its fee table, CAS rubric, salary packages and
transport fares every year. Only the transactions change; the configuration is
the same until somebody edits it. Without this, switching to a freshly created
session showed empty fee structures, no CAS terms/indicators and a payroll with
no salary package for anybody - which looked exactly like "last session's data
did not come".

The roll-over is deliberately conservative:

* only configuration tables are copied (never invoices, payments, attendance,
  marks or other transactions);
* it is idempotent - an existing row in the target session is left untouched,
  so a half-finished copy can simply be run again;
* dates that describe the session (term start/end, salary effective date) are
  shifted by the gap between the two session start dates;
* student-specific benefits (discounts/scholarships) follow the student.

Callers use :func:`rollover_session`; the management command and the
``is_current`` sync both go through it.
"""

from __future__ import annotations

from datetime import timedelta

from django.db import transaction

# Fields that never belong to the new copy.
_SKIP = {'id', 'pk', 'created_at', 'updated_at', 'academic_year', 'academic_year_id'}


def _shift(date, delta):
    return date + delta if date else date


def _copy_cas_terms(source, target, delta, summary):
    from apps.cas.models import CASTerm

    created = 0
    for term in CASTerm.objects.filter(academic_year=source).order_by('order', 'id'):
        if CASTerm.objects.filter(academic_year=target, name=term.name).exists():
            continue
        CASTerm.objects.create(
            name=term.name,
            code=term.code,
            academic_year=target,
            order=term.order,
            start_date=_shift(term.start_date, delta),
            end_date=_shift(term.end_date, delta),
            is_current=term.is_current,
            status='active' if term.status == 'archived' else term.status,
        )
        created += 1
    summary['cas.CASTerm'] = created


def _copy_cas_rubrics(source, target, delta, summary):
    from apps.cas.models import CASRubricLevel

    created = 0
    for row in CASRubricLevel.objects.filter(academic_year=source).order_by('score'):
        if CASRubricLevel.objects.filter(academic_year=target, score=row.score).exists():
            continue
        CASRubricLevel.objects.create(
            score=row.score,
            label=row.label,
            label_ne=row.label_ne,
            min_avg=row.min_avg,
            max_avg=row.max_avg,
            color=row.color,
            description=row.description,
            academic_year=target,
            order=row.order,
        )
        created += 1
    summary['cas.CASRubricLevel'] = created


def _copy_learning_indicators(source, target, delta, summary):
    from apps.cas.models import LearningIndicator

    created = 0
    for row in LearningIndicator.objects.filter(academic_year=source).order_by('class_room_id', 'subject_id', 'order'):
        exists = LearningIndicator.objects.filter(
            academic_year=target,
            class_room_id=row.class_room_id,
            subject_id=row.subject_id,
            indicator_code=row.indicator_code,
        ).exists()
        if exists:
            continue
        LearningIndicator.objects.create(
            academic_year=target,
            class_room_id=row.class_room_id,
            subject_id=row.subject_id,
            indicator_code=row.indicator_code,
            indicator_name=row.indicator_name,
            description=row.description,
            category=row.category,
            weight=row.weight,
            order=row.order,
            is_active=row.is_active,
        )
        created += 1
    summary['cas.LearningIndicator'] = created


def _copy_cas_frameworks(source, target, delta, summary):
    """Copy frameworks and the indicators attached to each one.

    Terms and indicators got their own rows above, so the links are rebuilt by
    natural key (term name, indicator code) instead of copying ids that point
    at last session.
    """
    from apps.cas.models import AssessmentFramework, CASTerm, FrameworkItem, LearningIndicator

    terms = {t.name: t for t in CASTerm.objects.filter(academic_year=target)}
    indicators = {
        (i.class_room_id, i.subject_id, i.indicator_code): i
        for i in LearningIndicator.objects.filter(academic_year=target)
    }

    created = 0
    for row in AssessmentFramework.objects.filter(academic_year=source).select_related('term'):
        term = terms.get(row.term.name)
        if term is None:
            continue
        if AssessmentFramework.objects.filter(
            academic_year=target,
            class_room_id=row.class_room_id,
            subject_id=row.subject_id,
            term=term,
        ).exists():
            continue
        framework = AssessmentFramework.objects.create(
            name=row.name,
            academic_year=target,
            class_room_id=row.class_room_id,
            subject_id=row.subject_id,
            term=term,
            status='active' if row.status == 'locked' else row.status,
            calculation_note=row.calculation_note,
            created_by=row.created_by,
        )
        for item in FrameworkItem.objects.filter(framework=row):
            indicator = indicators.get(
                (item.indicator.class_room_id, item.indicator.subject_id, item.indicator.indicator_code)
            )
            if indicator is None:
                continue
            FrameworkItem.objects.get_or_create(
                framework=framework,
                indicator=indicator,
                defaults={'weight_override': item.weight_override, 'order': item.order},
            )
        created += 1
    summary['cas.AssessmentFramework'] = created


def _copy_salary_structures(source, target, delta, summary):
    from apps.hr.models import SalaryStructure

    created = 0
    for row in SalaryStructure.objects.filter(academic_year=source):
        if SalaryStructure.objects.filter(academic_year=target, employee_id=row.employee_id).exists():
            continue
        SalaryStructure.objects.create(
            employee_id=row.employee_id,
            academic_year=target,
            effective_from=_shift(row.effective_from, delta),
            basic_salary=row.basic_salary,
            house_rent=row.house_rent,
            dearness_allowance=row.dearness_allowance,
            transport_allowance=row.transport_allowance,
            medical_allowance=row.medical_allowance,
            education_allowance=row.education_allowance,
            bonus_percent=row.bonus_percent,
            pf_deduct_percent=row.pf_deduct_percent,
            ssf_deduct_percent=row.ssf_deduct_percent,
            cit_deduct_percent=row.cit_deduct_percent,
            tax_deduct_percent=row.tax_deduct_percent,
            gross_salary=row.gross_salary,
            total_deductions=row.total_deductions,
            net_salary=row.net_salary,
            is_active=row.is_active,
        )
        created += 1
    summary['hr.SalaryStructure'] = created


def _copy_fee_structures(source, target, delta, summary):
    from apps.fees.models import FeeStructure

    created = 0
    for row in FeeStructure.objects.filter(academic_year=source):
        if FeeStructure.objects.filter(
            academic_year=target, class_room_id=row.class_room_id, fee_head_id=row.fee_head_id
        ).exists():
            continue
        FeeStructure.objects.create(
            academic_year=target,
            class_room_id=row.class_room_id,
            fee_head_id=row.fee_head_id,
            amount=row.amount,
        )
        created += 1
    summary['fees.FeeStructure'] = created


def _copy_student_fee_setups(source, target, delta, summary):
    from apps.fees.models import StudentFeeSetup

    created = 0
    for row in StudentFeeSetup.objects.filter(academic_year=source):
        if StudentFeeSetup.objects.filter(
            academic_year=target, student_id=row.student_id, fee_head_id=row.fee_head_id
        ).exists():
            continue
        StudentFeeSetup.objects.create(
            student_id=row.student_id,
            fee_head_id=row.fee_head_id,
            academic_year=target,
            rate=row.rate,
            discount=row.discount,
            discount_pct=row.discount_pct,
            student_rate=row.student_rate,
            benefit_type=row.benefit_type,
            benefit_label=row.benefit_label,
            requires_approval=row.requires_approval,
            scholarship=row.scholarship,
            remarks=row.remarks,
        )
        created += 1
    summary['fees.StudentFeeSetup'] = created


def _copy_transport_setups(source, target, delta, summary):
    from apps.transport.models import FareSlab, TransportFeeSetup

    slabs = 0
    for row in FareSlab.objects.filter(academic_year=source):
        if FareSlab.objects.filter(
            academic_year=target, route_id=row.route_id, from_km=row.from_km
        ).exists():
            continue
        FareSlab.objects.create(
            academic_year=target,
            route_id=row.route_id,
            from_km=row.from_km,
            to_km=row.to_km,
            amount=row.amount,
            frequency=row.frequency,
        )
        slabs += 1
    summary['transport.FareSlab'] = slabs

    setups = 0
    for row in TransportFeeSetup.objects.filter(academic_year=source):
        if TransportFeeSetup.objects.filter(
            academic_year=target, route_id=row.route_id, stop_id=row.stop_id
        ).exists():
            continue
        TransportFeeSetup.objects.create(
            academic_year=target,
            route_id=row.route_id,
            stop_id=row.stop_id,
            amount=row.amount,
            frequency=row.frequency,
            is_active=row.is_active,
            remarks=row.remarks,
        )
        setups += 1
    summary['transport.TransportFeeSetup'] = setups


def _copy_hostel_setups(source, target, delta, summary):
    from apps.hostel.models import HostelFeeSetup

    created = 0
    for row in HostelFeeSetup.objects.filter(academic_year=source):
        if HostelFeeSetup.objects.filter(
            academic_year=target,
            building_id=row.building_id,
            room_type=row.room_type,
            component=row.component,
        ).exists():
            continue
        HostelFeeSetup.objects.create(
            academic_year=target,
            building_id=row.building_id,
            room_type=row.room_type,
            component=row.component,
            amount=row.amount,
            frequency=row.frequency,
            fee_head_id=row.fee_head_id,
            is_active=row.is_active,
        )
        created += 1
    summary['hostel.HostelFeeSetup'] = created


def _copy_exam_types(source, target, delta, summary):
    """Exam types are configuration (First Term, Final...), not the exams."""
    from apps.examination.models import ExamType

    created = 0
    for row in ExamType.objects.filter(academic_year=source):
        if ExamType.objects.filter(academic_year=target, code=row.code).exists():
            continue
        ExamType.objects.create(
            name=row.name,
            code=row.code,
            academic_year=target,
            month=row.month,
            order=row.order,
        )
        created += 1
    summary['examination.ExamType'] = created


COPIES = (
    _copy_cas_terms,
    _copy_cas_rubrics,
    _copy_learning_indicators,
    _copy_cas_frameworks,
    _copy_salary_structures,
    _copy_fee_structures,
    _copy_student_fee_setups,
    _copy_transport_setups,
    _copy_hostel_setups,
    _copy_exam_types,
)


@transaction.atomic
def rollover_session(source, target, dry_run=False):
    """Copy the setup tables from ``source`` into ``target``.

    Returns a ``{model_label: rows_created}`` summary. ``dry_run`` counts what
    would be created without writing anything.
    """
    if source is None or target is None or source.pk == target.pk:
        return {}

    delta = timedelta(days=(target.start_date - source.start_date).days)
    summary = {}

    if dry_run:
        with transaction.atomic():
            for copy in COPIES:
                copy(source, target, delta, summary)
            transaction.set_rollback(True)
        return summary

    for copy in COPIES:
        copy(source, target, delta, summary)
    return summary


def previous_session(year):
    """The session immediately before ``year`` on the calendar."""
    from apps.students.models import AcademicYear

    return (
        AcademicYear.objects.filter(start_date__lt=year.start_date)
        .exclude(pk=year.pk)
        .order_by('-start_date')
        .first()
    )
