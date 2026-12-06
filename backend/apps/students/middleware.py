from django.utils.deprecation import MiddlewareMixin

from .models import AcademicYear


class AcademicYearMiddleware(MiddlewareMixin):
    """Attach the academic session this request is working in.

    Priority:

    1. ``?academic_year=<id>`` - an explicit filter/route parameter;
    2. ``X-Academic-Year`` header - the session selected in the app's session
       switcher, sent with every request so all screens agree;
    3. the running session (calendar-aware, so a stale ``is_current`` flag on
       last year does not keep the whole app on the old session).

    ``X-Academic-Year: all`` deliberately clears the session, which is how
    cross-session reports ask for "everything".
    """

    def process_request(self, request):
        request.academic_year = None
        try:
            year_id = request.query_params.get('academic_year') if hasattr(request, 'query_params') else None
            year_id = year_id or request.GET.get('academic_year')
            header = request.headers.get('X-Academic-Year', '').strip()
            if header.lower() == 'all':
                return
            year_id = year_id or header or None

            if year_id and str(year_id).lower() != 'all':
                year = AcademicYear.objects.filter(pk=year_id).first()
                if year is not None:
                    request.academic_year = year
                    return

            from .year_sync import get_current_academic_year

            request.academic_year = get_current_academic_year()
        except Exception:
            pass
