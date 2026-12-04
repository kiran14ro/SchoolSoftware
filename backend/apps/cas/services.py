"""Shared CAS calculation helpers (rubric 1-4, weighted average, levels)."""
from decimal import Decimal


DEFAULT_RUBRIC = [
    {'score': 1, 'label': 'Below Basic', 'label_ne': 'आधारभूतभन्दा कम', 'min_avg': 1.0, 'max_avg': 1.49, 'color': '#EF4444', 'description': 'Needs significant support'},
    {'score': 2, 'label': 'Basic', 'label_ne': 'आधारभूत', 'min_avg': 1.5, 'max_avg': 2.49, 'color': '#F59E0B', 'description': 'Developing, needs guidance'},
    {'score': 3, 'label': 'Proficient', 'label_ne': 'दक्ष', 'min_avg': 2.5, 'max_avg': 3.49, 'color': '#3B82F6', 'description': 'Meets expectations'},
    {'score': 4, 'label': 'Advanced', 'label_ne': 'उत्कृष्ट', 'min_avg': 3.5, 'max_avg': 4.0, 'color': '#10B981', 'description': 'Exceeds expectations'},
]

MAX_SCORE = 4


def to_bs(ad_date):
    if not ad_date:
        return ''
    try:
        from nepali_datetime import date as nd
        return str(nd.from_datetime_date(ad_date))
    except Exception:
        return ''


def level_for_avg(avg, rubric_levels=None):
    """Map a numeric average to a rubric level dict."""
    try:
        avg = float(avg)
    except (TypeError, ValueError):
        return None
    levels = rubric_levels if rubric_levels else DEFAULT_RUBRIC
    norm = []
    for lv in levels:
        if isinstance(lv, dict):
            norm.append(lv)
        else:
            norm.append({
                'score': getattr(lv, 'score', 0),
                'label': getattr(lv, 'label', ''),
                'label_ne': getattr(lv, 'label_ne', ''),
                'min_avg': float(getattr(lv, 'min_avg', 0)),
                'max_avg': float(getattr(lv, 'max_avg', 0)),
                'color': getattr(lv, 'color', ''),
                'description': getattr(lv, 'description', ''),
            })
    norm.sort(key=lambda x: x['min_avg'])
    for lv in norm:
        if lv['min_avg'] <= avg <= lv['max_avg']:
            return lv
    if avg < norm[0]['min_avg']:
        return norm[0]
    return norm[-1]


def summarize_scores(items):
    """items: list of (score, weight). Returns dict avg/percent/level/total."""
    total_w = 0.0
    weighted = 0.0
    count = 0
    min_score = None
    for score, weight in items:
        if score is None:
            continue
        w = float(weight or 1)
        s = float(score)
        weighted += s * w
        total_w += w
        count += 1
        min_score = s if min_score is None else min(min_score, s)
    if not count or total_w <= 0:
        return {'average': None, 'percent': None, 'level': None, 'count': 0,
                'needs_support': False, 'min_score': min_score}
    avg = round(weighted / total_w, 2)
    percent = round((avg / MAX_SCORE) * 100, 2)
    lv = level_for_avg(avg)
    return {
        'average': avg,
        'percent': percent,
        'level': lv['label'] if lv else '',
        'level_ne': lv.get('label_ne', '') if lv else '',
        'count': count,
        'needs_support': (min_score is not None and min_score <= 1) or avg < 2.0,
        'min_score': min_score,
    }


def band_for_avg(avg):
    """Dashboard band used for 'who needs attention'."""
    if avg is None:
        return 'pending'
    avg = float(avg)
    if avg >= 3.5:
        return 'excellent'
    if avg >= 3.0:
        return 'good'
    if avg >= 2.0:
        return 'attention'
    return 'remedial'


# ---------------------------------------------------------------------------
# Demo seeding
# ---------------------------------------------------------------------------
INDICATOR_TEMPLATES = [
    ('R-01', 'Reading & comprehension', 'academic', 1.0),
    ('R-02', 'Class participation', 'behaviour', 1.0),
    ('R-03', 'Concept application', 'skill', 1.5),
]


def seed_cas_data(academic_year, with_results=True):
    """Idempotently build a complete, usable CAS dataset for one session.

    Creates the 1-4 rubric, First/Second/Third terms, per class+subject
    indicators, a First-Term framework and (optionally) realistic batches,
    scores and remedials. Safe to re-run: existing rows are reused.
    Returns a summary dict of created/used counts.
    """
    import random
    from datetime import date, timedelta
    from django.db.models import Q
    from apps.students.models import ClassRoom, Student
    from apps.examination.models import Subject
    from .models import (CASTerm, CASRubricLevel, LearningIndicator, AssessmentFramework,
                         FrameworkItem, CASBatch, CASAssessment, RemedialAssessment)

    # --- 1. rubric -----------------------------------------------------------
    rubric = []
    for row in DEFAULT_RUBRIC:
        obj, _ = CASRubricLevel.objects.get_or_create(
            score=row['score'], academic_year=academic_year,
            defaults={k: row[k] for k in ('label', 'label_ne', 'min_avg', 'max_avg',
                                          'color', 'description')})
        rubric.append(obj)

    # --- 2. terms ------------------------------------------------------------
    term_defs = [('First Term', 'T1', 0, True),
                 ('Second Term', 'T2', 1, False),
                 ('Third Term', 'T3', 2, False)]
    terms = []
    for name, code, order, current in term_defs:
        t, _ = CASTerm.objects.get_or_create(
            name=name, academic_year=academic_year,
            defaults={'code': code, 'order': order, 'status': 'active',
                      'is_current': current})
        terms.append(t)
    current_term = terms[0]

    # --- 3. indicators + frameworks -----------------------------------------
    students = Student.objects.filter(academic_year=academic_year, is_active=True)
    class_ids = set(students.values_list('current_class_id', flat=True))
    classes = ClassRoom.objects.filter(id__in=class_ids).order_by('order', 'name')
    subjects = Subject.objects.filter(academic_year=academic_year).order_by('order', 'name')

    indicators_count = 0
    frameworks_count = 0
    pairs = []  # (class_room, subject, [indicators])
    for room in classes:
        for subject in subjects:
            if not subject.class_rooms.filter(id=room.id).exists():
                continue
            inds = []
            for idx, (suffix, name, category, weight) in enumerate(INDICATOR_TEMPLATES):
                code = f'{(subject.code or subject.name[:3]).upper().strip()[:8]}-{suffix}'
                ind, _ = LearningIndicator.objects.get_or_create(
                    class_room=room, subject=subject, indicator_code=code,
                    academic_year=academic_year,
                    defaults={'indicator_name': name, 'category': category,
                              'weight': weight, 'order': idx, 'is_active': True})
                inds.append(ind)
                indicators_count += 1
            pairs.append((room, subject, inds))

            fw, _ = AssessmentFramework.objects.get_or_create(
                academic_year=academic_year, class_room=room, subject=subject,
                term=current_term,
                defaults={'name': f'{room.name} · {subject.name} · {current_term.name}',
                          'status': 'active',
                          'calculation_note': 'Weighted average of 3 indicators (rubric 1-4).'})
            for idx, ind in enumerate(inds):
                FrameworkItem.objects.get_or_create(framework=fw, indicator=ind,
                                                    defaults={'order': idx})
            frameworks_count += 1

    summary = {'terms': len(terms), 'rubric': len(rubric),
               'indicators': indicators_count, 'frameworks': frameworks_count,
               'batches': 0, 'assessments': 0, 'remedials': 0}

    if not with_results:
        return summary

    # --- 4. batches + scores -------------------------------------------------
    from django.utils import timezone
    today = timezone.localdate()
    start = academic_year.start_date
    if isinstance(start, str):
        from apps.school.dates import parse_date_value as parse_date
        start = parse_date(start)
    # Entry defaults to today's BS date, so current-year demo batches must use
    # today as well — otherwise the matrix opens empty even though data exists.
    assessment_date = today if getattr(academic_year, 'is_current', False) else (
        (start + timedelta(days=150)) if start else today)

    rng = random.Random(2083)
    SCORE_CHOICES = [1, 2, 3, 4]
    SCORE_WEIGHTS = [12, 25, 45, 18]

    for room, subject, inds in pairs:
        room_students = list(students.filter(current_class=room))
        if not room_students or not inds:
            continue
        batch, _ = CASBatch.objects.get_or_create(
            academic_year=academic_year, class_room=room, section=None,
            subject=subject, term=current_term, assessment_type='term',
            assessment_date=assessment_date,
            defaults={'status': 'draft', 'remarks': 'Seeded demo assessment'})
        summary['batches'] += 1
        for student in room_students:
            for ind in inds:
                score = rng.choices(SCORE_CHOICES, weights=SCORE_WEIGHTS, k=1)[0]
                obj, created = CASAssessment.objects.get_or_create(
                    batch=batch, student=student, indicator=ind,
                    defaults={'score': score, 'remarks': ''})
                if not created and obj.score == 1 and score != 1:
                    obj.score = score
                    obj.save(update_fields=['score'])
                summary['assessments'] += 1

                if obj.score == 1:
                    rem, rem_created = RemedialAssessment.objects.get_or_create(
                        student=student, indicator=ind, term=current_term,
                        academic_year=academic_year, original_assessment=obj,
                        defaults={'subject': subject, 'original_score': 1,
                                  'status': 'planned', 'activity': ''})
                    if rem_created:
                        summary['remedials'] += 1
                        # Complete roughly half so both planned and completed show.
                        if rng.random() < 0.5:
                            rem.remedial_score = 3
                            rem.remedial_date = assessment_date + timedelta(days=7)
                            rem.remedial_date_bs = to_bs(rem.remedial_date)
                            rem.activity = 'Targeted practice & re-assessment'
                            rem.status = 'completed'
                            rem.save()
    return summary
