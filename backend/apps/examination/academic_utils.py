"""Single source of truth for academic result calculations.

Both the progress-card generator (ExamViewSet.generate_progress) and the
consolidated academic report (ExamViewSet.academic_report) consume these
helpers so the report can never drift from what gets persisted.
"""
from .models import Grade


def resolve_grade(grades, percentage):
    """Return the Grade object whose range contains `percentage` or None."""
    if percentage is None:
        return None
    for g in sorted(grades, key=lambda x: -float(x.min_percentage)):
        if float(g.min_percentage) <= float(percentage) <= float(g.max_percentage):
            return g
    return None


def subject_full_marks(subject):
    return float(subject.full_marks or 0) + float(subject.practical_marks or 0)


def subject_pass_marks(subject):
    return float(subject.pass_marks or 0) + float(subject.practical_pass_marks or 0)


def entry_is_ng(entry):
    return bool(entry) and entry.grade == 'NG'


def entry_has_marks(entry):
    return bool(entry) and (entry.theory_marks is not None or entry.practical_marks is not None)


def compute_student_report(student_id, marks_by_subject, subjects, grades,
                           cas_by_subject=None, extra_subjects=None):
    """Compute the full academic report for a single student.

    marks_by_subject: {subject_id: MarksEntry}
    subjects:         ordered list of Subject for the class (required + optional)
    grades:           list of Grade
    cas_by_subject:   {subject_id: [obtained marks]} from CAS activities
    extra_subjects:   list of ExtraSubjectMark for this student

    Overall totals/GPA/NG use only required (non-optional) subjects, matching
    the persisted ProgressCard behaviour. Optional subjects are listed with
    their own grade but excluded from the overall calculation.
    """
    cas_by_subject = cas_by_subject or {}
    extra_subjects = extra_subjects or []

    rows = []
    total_obtained = 0.0
    total_full = 0.0
    has_marks = False
    has_ng = False
    failed_subjects = []
    total_grade_points = 0.0
    total_credit_hours = 0.0

    for sub in subjects:
        entry = marks_by_subject.get(sub.id)
        theory_full = float(sub.full_marks or 0)
        practical_full = float(sub.practical_marks or 0)
        sub_full = theory_full + practical_full

        theory_obtained = float(entry.theory_marks) if entry and entry.theory_marks is not None else 0
        practical_obtained = float(entry.practical_marks) if entry and entry.practical_marks is not None else 0
        total_obtained_sub = float(entry.total_marks) if entry and entry.total_marks is not None else (theory_obtained + practical_obtained)

        if entry_has_marks(entry):
            has_marks = True

        internal_obtained = round(sum(float(x) for x in cas_by_subject.get(sub.id, [])), 2)
        pct = round((total_obtained_sub / sub_full) * 100, 2) if sub_full > 0 else 0
        ng = entry_is_ng(entry)

        rows.append({
            'subject_id': sub.id,
            'subject_name': sub.name,
            'code': sub.code,
            'order': sub.order,
            'is_optional': sub.is_optional,
            'credit_hours': float(sub.credit_hours or 0),
            'theory_full': theory_full,
            'theory_obtained': theory_obtained,
            'theory_pass_marks': float(sub.pass_marks or 0),
            'practical_full': practical_full,
            'practical_obtained': practical_obtained,
            'practical_pass_marks': float(sub.practical_pass_marks or 0),
            'internal_obtained': internal_obtained,
            'full_marks': sub_full,
            'pass_marks': subject_pass_marks(sub),
            'total_obtained': total_obtained_sub,
            'percentage': pct,
            'grade': entry.grade if entry and entry.grade else '-',
            'grade_point': float(entry.grade_point) if entry and entry.grade_point is not None else None,
            'status': 'NG' if ng else ('PASS' if entry_has_marks(entry) else 'NO_MARKS'),
        })

        if sub.is_optional:
            continue

        total_obtained += total_obtained_sub
        total_full += sub_full
        if ng:
            has_ng = True
            failed_subjects.append(sub.name)
        if entry and entry.grade_point is not None:
            total_grade_points += float(entry.grade_point) * float(sub.credit_hours or 0)
            total_credit_hours += float(sub.credit_hours or 0)

    pct = round((total_obtained / total_full) * 100, 2) if total_full > 0 else 0
    if has_ng:
        gpa = 0.0
        overall_grade = 'NG'
    else:
        gpa = round(total_grade_points / total_credit_hours, 2) if total_credit_hours > 0 else 0.0
        grade_obj = resolve_grade(grades, pct)
        overall_grade = grade_obj.name if grade_obj else '-'

    if has_ng and has_marks:
        status = 'NG'
    elif has_marks:
        status = 'PASS'
    else:
        status = 'NO_MARKS'

    extras = []
    for extra in extra_subjects:
        extras.append({
            'id': extra.id,
            'subject_name': extra.subject_name,
            'grade': extra.grade,
            'grade_point': float(extra.grade_point) if extra.grade_point is not None else None,
            'include_in_gpa': extra.include_in_gpa,
            'status': extra.status,
        })

    return {
        'student': student_id,
        'subject_rows': rows,
        'obtained': round(total_obtained, 2),
        'full': round(total_full, 2),
        'pct': pct,
        'gpa': gpa,
        'grade': overall_grade,
        'status': status,
        'has_marks': has_marks,
        'has_ng': has_ng,
        'failed_subjects': failed_subjects,
        'extras': extras,
    }
