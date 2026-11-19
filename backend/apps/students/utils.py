import re

from .models import AcademicYear, Student


def get_active_academic_year(request=None):
    """
    Get the active academic year.
    Priority: request.academic_year > query param > DB lookup.
    """
    if request:
        if hasattr(request, 'academic_year') and request.academic_year:
            return request.academic_year
        year_id = request.query_params.get('academic_year')
        if year_id:
            try:
                return AcademicYear.objects.get(id=year_id)
            except AcademicYear.DoesNotExist:
                pass
    return AcademicYear.objects.filter(is_current=True).first()


# The auto-assigned series. Five digits after the ADM prefix: ADM00001.
ADMISSION_PREFIX = 'ADM'
ADMISSION_DIGITS = 5
ADMISSION_RE = re.compile(r'^ADM(\d{%d})$' % ADMISSION_DIGITS)


def generate_next_admission_no():
    """
    Next free admission number in the `ADM00001` series.

    Only values that match the series exactly are counted. Legacy rows use
    different shapes - `ADM-0120` (dashed) and `ADM20700204001` (11 digits) - and
    folding their numbers in here would jump the series past 99,999 on the first
    call. A full-match regex keeps each format in its own lane, so the new
    sequence starts at ADM00001 regardless of what the older rows look like.
    """
    used = set()
    qs = Student.objects.filter(admission_no__startswith=ADMISSION_PREFIX).values_list('admission_no', flat=True)
    for value in qs:
        match = ADMISSION_RE.match(value or '')
        if match:
            used.add(int(match.group(1)))

    candidate = (max(used) + 1) if used else 1
    # Guard against a hole left by a manual edit that reused a taken number.
    while candidate in used:
        candidate += 1
    return '%s%0*d' % (ADMISSION_PREFIX, ADMISSION_DIGITS, candidate)
