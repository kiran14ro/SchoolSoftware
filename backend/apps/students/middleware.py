from django.utils.deprecation import MiddlewareMixin
from .models import AcademicYear


class AcademicYearMiddleware(MiddlewareMixin):
    """
    Middleware that attaches the current active AcademicYear to every request.
    Access via request.academic_year in any view.
    """

    def process_request(self, request):
        request.academic_year = None
        try:
            request.academic_year = AcademicYear.objects.filter(is_current=True).first()
        except Exception:
            pass
