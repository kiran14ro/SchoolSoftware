from pathlib import Path

from django.contrib import admin
from django.urls import path, re_path, include
from django.conf import settings
from django.conf.urls.static import static
from django.http import FileResponse, JsonResponse
from django.views.generic import TemplateView

def health(request):
    """Unauthenticated liveness probe for Docker/nginx/Render monitoring."""
    return JsonResponse({'status': 'ok'})


def api_root(request):
    return JsonResponse({
        'message': 'SchoolSoftware ERP API',
        'version': '1.0.0',
        'endpoints': {
            'admin': '/admin/',
            'auth': '/api/auth/',
            'students': '/api/students/',
            'fees': '/api/fees/',
            'payments': '/api/payments/',
            'reports': '/api/reports/',
            'school': '/api/school/',
            'attendance': '/api/attendance/',
            'examination': '/api/examination/',
            'cas': '/api/cas/',
            'accounting': '/api/accounting/',
            'income': '/api/income/',
            'hr': '/api/hr/',
            'inventory': '/api/inventory/',
            'library': '/api/library/',
            'transport': '/api/transport/',
            'hostel': '/api/hostel/',
            'notification': '/api/notification/',
            'certificates': '/api/certificates/',
            'audit_log': '/api/audit/',
            'portal': '/api/portal/',
            'backup': '/api/backup/',
            'ai_agent': '/api/ai/',
            'bell': '/api/bell/',
            'homework': '/api/homework/',
        },
        'frontend': settings.FRONTEND_URL,
    })


FRONTEND_INDEX = Path(settings.BASE_DIR) / 'frontend_dist' / 'index.html'


def root(request):
    """Serve the React app when it is bundled, otherwise the API index."""
    if FRONTEND_INDEX.exists():
        return FileResponse(FRONTEND_INDEX.open('rb'), content_type='text/html')
    return api_root(request)


urlpatterns = [
    path('', root, name='api_root'),
    re_path(r'^health/?$', health, name='health'),
    path('admin/', admin.site.urls),
    path('api/auth/', include('apps.accounts.urls')),
    path('api/students/', include('apps.students.urls')),
    path('api/fees/', include('apps.fees.urls')),
    path('api/payments/', include('apps.payments.urls')),
    path('api/reports/', include('apps.reports.urls')),
    path('api/school/', include('apps.school.urls')),
    path('api/attendance/', include('apps.attendance.urls')),
    path('api/examination/', include('apps.examination.urls')),
    path('api/cas/', include('apps.cas.urls')),
    path('api/accounting/', include('apps.accounting.urls')),
    path('api/income/', include('apps.income.urls')),
    path('api/hr/', include('apps.hr.urls')),
    path('api/inventory/', include('apps.inventory.urls')),
    path('api/library/', include('apps.library.urls')),
    path('api/transport/', include('apps.transport.urls')),
    path('api/hostel/', include('apps.hostel.urls')),
    path('api/notification/', include('apps.notification.urls')),
    path('api/certificates/', include('apps.certificates.urls')),
    path('api/audit/', include('apps.audit_log.urls')),
    path('api/portal/', include('apps.portal.urls')),
    path('api/backup/', include('apps.backup_restore.urls')),
    path('api/ai/', include('apps.ai_agent.urls')),
    path('api/bell/', include('apps.bell.urls')),
    path('api/homework/', include('apps.homework.urls')),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)

# Bundled React build (Render image): unknown non-API paths render the SPA.
# Deep links such as /students or /login therefore survive a page refresh.
if FRONTEND_INDEX.exists():
    urlpatterns += [
        re_path(
            r'^(?!api/|admin/|static/|media/|health/).*$',
            TemplateView.as_view(template_name='index.html'),
            name='spa',
        ),
    ]
