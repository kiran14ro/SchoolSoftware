"""Reusable queryset scopes for academic-session (academic year) filtering.

Every screen that shows transactional data (attendance, library circulation,
progress cards, ...) has to answer the same question: which session am I
looking at?  Hard-coding that inside one viewset at a time produced an app
where half the endpoints honoured `?academic_year=` and the other half quietly
returned every session's rows.

Convention used by these mixins:

* `?academic_year=<id>`  -> that session (explicit client choice)
* no parameter           -> the session marked `is_current` on the server
                            (attached as `request.academic_year` by
                            `apps.students.middleware.AcademicYearMiddleware`)
* `?all_years=true`      -> no session filter at all (reports/ledgers that
                            deliberately span sessions)

Rows that have no `academic_year` column of their own (attendance, leaves) are
scoped by the session's date window instead, so promoting a student into a new
session does not drag last session's attendance along with them.
"""


def _selected_year(request):
    """The academic year requested by the client, else the running session."""
    from apps.students.models import AcademicYear

    year_id = request.query_params.get('academic_year')
    if not year_id:
        # The app's session switcher sends this header, so screens without an
        # explicit ?academic_year= filter still follow the chosen session.
        year_id = (request.headers.get('X-Academic-Year') or '').strip()
    if year_id and str(year_id).lower() != 'all':
        return AcademicYear.objects.filter(pk=year_id).first()
    return getattr(request, 'academic_year', None)


class AcademicYearScopedMixin:
    """Filter a viewset to one session using the model's `academic_year` FK.

    Set `academic_year_lookup` when the FK is reached through a relation, e.g.
    `exam__academic_year` for progress cards.  `academic_year_exempt_params`
    lists query parameters that turn year-scoping off for counter/lookup flows
    (scanning a book copy at the return desk must find last session's loan too).
    """

    academic_year_lookup = 'academic_year'
    academic_year_exempt_params = ()

    def filter_queryset(self, queryset):
        qs = super().filter_queryset(queryset)
        params = self.request.query_params
        if params.get('all_years') == 'true':
            return qs
        if any(params.get(name) for name in self.academic_year_exempt_params):
            return qs
        year = _selected_year(self.request)
        if year is None:
            return qs
        return qs.filter(**{f'{self.academic_year_lookup}_id': year.pk})


class AcademicYearDateRangeMixin:
    """Scope date-based rows to the selected session's start/end dates.

    For models without a populated `academic_year` FK. `session_date_field` is
    the column that says when the row belongs (attendance `date`, leave
    `start_date`, library `issue_date`, ...). `session_exempt_params` turns the
    scope off for counter/lookup flows that must see other sessions.
    """

    session_date_field = 'date'
    session_exempt_params = ()

    def filter_queryset(self, queryset):
        qs = super().filter_queryset(queryset)
        params = self.request.query_params
        if params.get('all_years') == 'true':
            return qs
        if any(params.get(name) for name in self.session_exempt_params):
            return qs
        year = _selected_year(self.request)
        if year is None:
            return qs
        return qs.filter(**{
            f'{self.session_date_field}__gte': year.start_date,
            f'{self.session_date_field}__lte': year.end_date,
        })
