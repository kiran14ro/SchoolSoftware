"""Small role guards for hand-written DRF actions.

The project's custom User has a `role` string (not is_staff/is_superuser), so a
tiny helper is clearer than sprinkling `if user.role != ...` everywhere. Call it
at the top of any mutating action that must not be reachable by every account.
"""
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import BasePermission, SAFE_METHODS

ALL_ROLES = {
    'ADMIN', 'ACCOUNTANT', 'TEACHER', 'STAFF',
    'STUDENT', 'PARENT', 'LIBRARIAN', 'RECEPTIONIST',
}


def require_roles(request, *roles):
    role = getattr(getattr(request, 'user', None), 'role', None)
    if role not in roles:
        allowed = ' or '.join(roles)
        raise PermissionDenied(f'Only {allowed} may perform this action.')


class IsAdminOrReadForAccountant(BasePermission):
    """Accountants may read audit/RBAC data, but only admins may change it."""
    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated):
            return False
        if user.role == 'ADMIN':
            return True
        return user.role == 'ACCOUNTANT' and request.method in SAFE_METHODS
