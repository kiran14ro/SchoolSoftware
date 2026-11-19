"""Permissions for the Staff Management module.

The sidebar hides these pages from teachers and staff, but that is only a UI
convenience - the API has to refuse them too, otherwise anyone can call
`/api/hr/...` directly from the console and read staff data.
"""
from rest_framework.permissions import BasePermission

ALLOWED_ROLES = {'ADMIN', 'ACCOUNTANT'}

# A user may also be let in through an explicit RBAC grant, so a school can
# give a head teacher the staff section without making them an accountant.
STAFF_ACCESS_PERMISSION = 'view_staff'


def _has_permission(user, codename):
    try:
        return user.user_roles.filter(role__permissions__codename=codename).exists()
    except Exception:
        return False


class IsAdminOrAccountant(BasePermission):
    """Staff management data is for admin and accountant by default.

    Superusers always pass. Anyone else needs an ADMIN/ACCOUNTANT role or an
    explicit `view_staff` grant through the project's Role/Permission tables.
    """

    message = 'You do not have permission to access staff management.'

    def has_permission(self, request, view):
        user = getattr(request, 'user', None)
        if not user or not user.is_authenticated:
            return False
        if user.is_superuser:
            return True
        if getattr(user, 'role', '') in ALLOWED_ROLES:
            return True
        return _has_permission(user, STAFF_ACCESS_PERMISSION)
