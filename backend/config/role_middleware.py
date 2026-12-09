"""Role-based access enforcement for the SchoolSoftware API.

The project stores a `role` string on the custom User model. Many viewsets used
to rely only on `IsAuthenticated`, which let any logged-in account write to any
module. This middleware enforces a single role map for every /api/ request,
regardless of the DRF permission class declared on the view.

Reads are restricted for sensitive modules (accounting, payroll, reports,
audit, backups); writes are restricted per module. Admin always passes.
"""
from django.contrib.auth import get_user_model

from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import AccessToken

from config.permissions import ALL_ROLES

User = get_user_model()

# Which roles may CHANGE data in each API module.
WRITE_ROLES = {
    'students': {'ADMIN', 'RECEPTIONIST'},
    'attendance': {'ADMIN', 'TEACHER'},
    'examination': {'ADMIN', 'TEACHER'},
    'cas': {'ADMIN', 'TEACHER'},
    'fees': {'ADMIN', 'ACCOUNTANT'},
    'payments': {'ADMIN', 'ACCOUNTANT', 'RECEPTIONIST'},
    'accounting': {'ADMIN', 'ACCOUNTANT'},
    'income': {'ADMIN', 'ACCOUNTANT'},
    'hr': {'ADMIN', 'ACCOUNTANT'},
    'library': {'ADMIN', 'LIBRARIAN'},
    'transport': {'ADMIN'},
    'hostel': {'ADMIN'},
    'inventory': {'ADMIN'},
    'school': {'ADMIN'},
    'notification': {'ADMIN', 'TEACHER', 'RECEPTIONIST', 'STUDENT', 'PARENT'},
    'certificates': {'ADMIN'},
    'reports': {'ADMIN', 'ACCOUNTANT'},
    'bell': {'ADMIN'},
    # Students POST only their own hand-in / mark-read; the viewsets reject
    # anything else with 403, so the coarse module map can let them through.
    'homework': {'ADMIN', 'TEACHER', 'STUDENT'},
    'ai': ALL_ROLES,
    'audit': {'ADMIN'},
    'backup': {'ADMIN'},
    'portal': {'ADMIN', 'TEACHER', 'STUDENT', 'PARENT', 'STAFF', 'RECEPTIONIST'},
    'auth': {'ADMIN'},
}

# Which roles may READ each API module. Omitted modules are readable by all.
READ_ROLES = {
    'students': {'ADMIN', 'ACCOUNTANT', 'TEACHER', 'RECEPTIONIST', 'LIBRARIAN', 'STUDENT', 'PARENT'},
    'attendance': {'ADMIN', 'ACCOUNTANT', 'TEACHER', 'RECEPTIONIST'},
    'examination': {'ADMIN', 'ACCOUNTANT', 'TEACHER', 'STUDENT', 'PARENT'},
    'cas': {'ADMIN', 'ACCOUNTANT', 'TEACHER'},
    'fees': {'ADMIN', 'ACCOUNTANT', 'RECEPTIONIST'},
    'payments': {'ADMIN', 'ACCOUNTANT', 'RECEPTIONIST'},
    'accounting': {'ADMIN', 'ACCOUNTANT'},
    'income': {'ADMIN', 'ACCOUNTANT'},
    'hr': {'ADMIN', 'ACCOUNTANT'},
    'library': {'ADMIN', 'ACCOUNTANT', 'LIBRARIAN', 'TEACHER', 'STUDENT'},
    'transport': ALL_ROLES,
    'hostel': {'ADMIN', 'ACCOUNTANT', 'STAFF', 'STUDENT'},
    'inventory': {'ADMIN', 'ACCOUNTANT', 'STAFF'},
    'school': ALL_ROLES,
    'notification': ALL_ROLES,
    'homework': {'ADMIN', 'TEACHER', 'STUDENT', 'PARENT'},
    'certificates': {'ADMIN', 'ACCOUNTANT', 'TEACHER', 'STUDENT', 'PARENT',
                     'LIBRARIAN', 'RECEPTIONIST', 'STAFF'},
    'reports': {'ADMIN', 'ACCOUNTANT'},
    'audit': {'ADMIN', 'ACCOUNTANT'},
    'backup': {'ADMIN'},
    'ai': ALL_ROLES,
    'portal': ALL_ROLES,
    'auth': ALL_ROLES,
}

PUBLIC_PATHS = ('/api/auth/login/', '/api/auth/register/', '/api/auth/refresh/', '/api/auth/token/refresh/')


def _module_for(path):
    rest = path[len('/api/'):]
    return rest.split('/', 1)[0]


def _request_user(request):
    user = getattr(request, 'user', None)
    if user is not None and getattr(user, 'is_authenticated', False):
        return user
    header = request.headers.get('Authorization', '')
    if not header.lower().startswith('bearer '):
        return None
    try:
        access = AccessToken(header.split(None, 1)[1])
        return User.objects.filter(id=access['user_id']).first()
    except (TokenError, KeyError, ValueError, TypeError):
        return None


class RoleAccessMiddleware:
    """Deny role-inappropriate API requests before DRF handles them."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        path = request.path
        if path.startswith('/api/') and not path.startswith(PUBLIC_PATHS) and request.method != 'OPTIONS':
            user = _request_user(request)
            if user is None:
                # Let DRF produce the normal 401 for unauthenticated requests.
                return self.get_response(request)
            # A signed-in user may change their OWN password - self service is
            # not an admin operation even though the auth module map says ADMIN
            # only (that map is aimed at user management CRUD, not at the
            # change-password action itself).
            if path == '/api/auth/change-password/' and request.method == 'POST':
                return self.get_response(request)
            role = getattr(user, 'role', '') or ''
            if getattr(user, 'is_superuser', False) or role == 'ADMIN':
                return self.get_response(request)
            module = _module_for(path)
            allowed = WRITE_ROLES.get(module) if request.method not in ('GET', 'HEAD') else READ_ROLES.get(module)
            if allowed is not None and role not in allowed:
                from django.http import JsonResponse
                return JsonResponse(
                    {'detail': 'You do not have permission to perform this action.'},
                    status=403,
                )
        return self.get_response(request)
