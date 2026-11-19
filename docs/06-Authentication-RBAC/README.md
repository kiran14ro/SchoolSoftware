# Volume 6: Authentication & RBAC

## Overview

Authentication in SchoolSoftware ERP is handled exclusively via **JSON Web Tokens (JWT)** using `djangorestframework-simplejwt`. Authorization uses a dual-layer RBAC system: a `role` field on the User model for high-level categorization, plus a dedicated `Permission` → `Role` → `UserRole` relational model for granular, module-scoped permissions. This document covers the token flow, login/logout implementation, user model, RBAC models, API endpoints, permission enforcement, and integration with the audit log.

---

## JWT Authentication Flow

### Token Generation

All JWT configuration is in `config/settings.py`:

```python
SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME': timedelta(hours=12),
    'REFRESH_TOKEN_LIFETIME': timedelta(days=7),
    'ROTATE_REFRESH_TOKENS': True,
    'BLACKLIST_AFTER_ROTATION': False,
    'AUTH_HEADER_TYPES': ('Bearer',),
}
```

| Parameter | Value | Effect |
|-----------|-------|--------|
| `ACCESS_TOKEN_LIFETIME` | 12 hours | Short-lived access token |
| `REFRESH_TOKEN_LIFETIME` | 7 days | Longer-lived refresh token |
| `ROTATE_REFRESH_TOKENS` | `True` | Each refresh invalidates previous refresh token |
| `BLACKLIST_AFTER_ROTATION` | `False` | Old refresh tokens are invalidated but **not** blacklisted (rotation handles invalidation) |

### Complete Login Flow

The login endpoint is `POST /api/auth/login/` handled by `LoginView` in `apps/accounts/views.py`:

```python
class LoginView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        user = authenticate(
            username=serializer.validated_data['username'],
            password=serializer.validated_data['password']
        )

        if not user:
            # LOG: failed login (no user match)
            LoginHistory.objects.create(user=None, ...)
            return Response({'error': 'Invalid credentials'}, ...)

        if not user.is_active:
            # LOG: failed login (disabled account)
            LoginHistory.objects.create(user=user, ...)
            return Response({'error': 'Account disabled'}, ...)

        # Generate tokens
        refresh = RefreshToken.for_user(user)

        # LOG: successful login
        LoginHistory.objects.create(user=user, ...)

        return Response({
            'access': str(refresh.access_token),
            'refresh': str(refresh),
            'user': UserSerializer(user).data,
        })
```

**Step-by-step:**

1. Client POSTs `{ "username": "...", "password": "..." }` to `/api/auth/login/`
2. `LoginSerializer` validates the payload (both fields required)
3. Django's `authenticate()` checks credentials against `accounts.User`
4. Three possible outcomes:
   - **Failure (no user)**: 401 with no entry in `LoginHistory` user field
   - **Failure (inactive account)**: 403 with user reference logged
   - **Success**: 200 with access token, refresh token, and user payload
5. On success, `RefreshToken.for_user(user)` generates both JWTs
6. A `LoginHistory` record is created with:
   - `is_success=True`
   - `ip_address` from `REMOTE_ADDR`
   - `user_agent` from `HTTP_USER_AGENT`
   - `session_key` = the `str(refresh)` token string

### Token Refresh

```python
path('refresh/', TokenRefreshView.as_view(), name='token_refresh'),
```

Uses DRF SimpleJWT's built-in `TokenRefreshView`. Client POSTs `{ "refresh": "<refresh_token>" }` and receives a new access token. Because `ROTATE_REFRESH_TOKENS=True`, each refresh also issues a new refresh token.

### Token Usage

All authenticated requests include the token in the Authorization header:

```
Authorization: Bearer <access_token>
```

The DRF global `DEFAULT_AUTHENTICATION_CLASSES` maps `JWTAuthentication`, which extracts and validates the token on every request.

---

## Logout Implementation

There is **no explicit logout endpoint** in the current codebase. Since `BLACKLIST_AFTER_ROTATION=False`, token invalidation relies on client-side deletion. The refresh token expiration (7 days) serves as the practical logout window. A future improvement would be to add a blacklist-based logout POST endpoint.

---

## User Model (apps/accounts/models.py)

### Inheritance

```python
class User(AbstractUser):
    ...
```

Extends Django's `AbstractUser` (which includes `username`, `password`, `first_name`, `last_name`, `email`, `is_active`, `is_staff`, `is_superuser`, `date_joined`, `last_login`).

### Role Field

```python
ROLE_CHOICES = [
    ('ADMIN', 'Admin'),
    ('ACCOUNTANT', 'Accountant'),
    ('TEACHER', 'Teacher'),
    ('STAFF', 'Staff'),
    ('STUDENT', 'Student'),
    ('PARENT', 'Parent'),
    ('LIBRARIAN', 'Librarian'),
    ('RECEPTIONIST', 'Receptionist'),
]

role = models.CharField(max_length=20, choices=ROLE_CHOICES, default='ADMIN')
```

### Additional Fields

| Field | Type | Notes |
|-------|------|-------|
| `phone` | CharField(20) | Contact number |
| `address` | TextField | Physical address |
| `profile_pic` | ImageField | Uploaded to `users/` |
| `is_verified` | BooleanField | Email/identity verification flag |
| `created_at` | DateTimeField | Auto-set on creation |
| `updated_at` | DateTimeField | Auto-updated |

### Database Table

```python
class Meta:
    db_table = 'users'
    ordering = ['-date_joined']
```

### Properties & Methods

```python
@property
def full_name(self):
    return f"{self.first_name} {self.last_name}".strip() or self.username

def has_permission(self, codename):
    return self.user_roles.filter(role__permissions__codename=codename).exists()
```

- `full_name`: Falls back to `username` if both first/last are blank
- `has_permission(codename)`: **Permission check method** — traverses `UserRole` → `Role` → `Permission` to check if the user has a permission with the given `codename`.

---

## RBAC Models (apps/accounts/models.py)

The permission system uses three linked models:

### Permission

```python
class Permission(models.Model):
    codename = models.CharField(max_length=100, unique=True)
    name = models.CharField(max_length=200)
    module = models.CharField(max_length=50, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'permissions'
        ordering = ['module', 'codename']
```

| Field | Example |
|-------|---------|
| `codename` | `students.view`, `fees.edit` |
| `name` | `View Students` |
| `module` | `students` |

Permissions are module-scoped with `codename` following `<module>.<action>` convention (view, create, edit, delete, export, etc.).

### Role

```python
class Role(models.Model):
    name = models.CharField(max_length=50, unique=True)
    permissions = models.ManyToManyField(Permission, through='RolePermission')
    is_system = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'roles'
        ordering = ['name']
```

- `is_system=True` prevents deletion via `perform_destroy()` override
- Permissions are linked through a through model for flexibility

### RolePermission (through model)

```python
class RolePermission(models.Model):
    role = models.ForeignKey(Role, on_delete=models.CASCADE, related_name='role_permissions')
    permission = models.ForeignKey(Permission, on_delete=models.CASCADE)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'role_permissions'
        unique_together = ['role', 'permission']
```

### UserRole (through model)

```python
class UserRole(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='user_roles')
    role = models.ForeignKey(Role, on_delete=models.CASCADE, related_name='user_roles')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'user_roles'
        unique_together = ['user', 'role']
```

This allows a user to have **multiple roles**, each contributing their own set of permissions.

### Permission Check Logic

```python
def has_permission(self, codename):
    return self.user_roles.filter(role__permissions__codename=codename).exists()
```

This checks ALL roles assigned to the user across all linked permissions.

---

## Serializer Details (apps/accounts/serializers.py)

### PermissionSerializer

```python
class PermissionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Permission
        fields = '__all__'
```

Simple full-field representation.

### RoleSerializer

```python
class RoleSerializer(serializers.ModelSerializer):
    permission_ids = serializers.ListField(child=serializers.IntegerField(), write_only=True, required=False)

    class Meta:
        model = Role
        fields = ['id', 'name', 'is_system', 'permission_ids', 'created_at', 'updated_at']
        read_only_fields = ['id', 'is_system', 'created_at', 'updated_at']
    def create(self, validated_data):
        permission_ids = validated_data.pop('permission_ids', [])
        role = Role.objects.create(**validated_data)
        for pid in permission_ids:
            RolePermission.objects.create(role=role, permission_id=pid)
        return role

    def update(self, instance, validated_data):
        permission_ids = validated_data.pop('permission_ids', None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()
        if permission_ids is not None:
            instance.role_permissions.all().delete()
            for pid in permission_ids:
                RolePermission.objects.create(role=instance, permission_id=pid)
        return instance
```

- `permission_ids` is **write-only** — accepts a list of integer IDs on create/update
- On create: builds Role then assigns permissions via RolePermission
- On update: replaces **all** existing permissions with the provided list (DELETE + re-INSERT)
- `is_system` is read-only — prevents API modification

### UserSerializer

```python
class UserSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(read_only=True)

    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'first_name', 'last_name',
                  'full_name', 'role', 'phone', 'address', 'profile_pic',
                  'is_active', 'is_verified', 'date_joined']
        read_only_fields = ['id', 'date_joined']
```

- Exposes role (used by frontend for role-based UI)
- `full_name` computed at serialization time

### UserCreateSerializer

```python
class UserCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'password', 'first_name', 'last_name',
                  'role', 'phone', 'address']
        extra_kwargs = {'password': {'write_only': True}}

    def create(self, validated_data):
        password = validated_data.pop('password')
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        return user
```

- Password is `write_only` — never returned in JSON
- `create()` calls `set_password()` to hash the password before saving

### LoginSerializer

```python
class LoginSerializer(serializers.Serializer):
    username = serializers.CharField()
    password = serializers.CharField(write_only=True)
```

Plain (non-model) serializer for manual credential validation.

### ChangePasswordSerializer

```python
class ChangePasswordSerializer(serializers.Serializer):
    old_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True, min_length=6)
```

Minimum 6 characters for new password.

---

## Auth API Endpoints (apps/accounts/urls.py)

Declared in `ROOT_URLCONF` under prefix `/api/auth/`:

```python
router = DefaultRouter()
router.register(r'users', views.UserViewSet)
router.register(r'permissions', views.PermissionViewSet)
router.register(r'roles', views.RoleViewSet)

urlpatterns = [
    path('login/', views.LoginView.as_view(), name='login'),
    path('refresh/', TokenRefreshView.as_view(), name='token_refresh'),
    path('register/', views.RegisterView.as_view(), name='register'),
    path('profile/', views.ProfileView.as_view(), name='profile'),
    path('change-password/', views.ChangePasswordView.as_view(), name='change_password'),
    path('', include(router.urls)),
]
```

### Endpoint Reference

| URL | Method | Auth | Purpose |
|-----|--------|------|---------|
| `/api/auth/login/` | POST | **None** | Obtain JWT pair |
| `/api/auth/refresh/` | POST | **None** | Refresh access token |
| `/api/auth/register/` | POST | **None** | Create new user |
| `/api/auth/profile/` | GET/PATCH | JWT | View/edit own profile |
| `/api/auth/change-password/` | POST | JWT | Change own password |
| `/api/auth/users/` | GET | JWT | List users (filterable by role, is_active) |
| `/api/auth/users/{id}/` | GET/PUT/PATCH/DELETE | JWT | User details |
| `/api/auth/permissions/` | GET | JWT | List all permissions |
| `/api/auth/roles/` | GET | JWT | List roles |
| `/api/auth/roles/{id}/` | GET/PUT/PATCH/DELETE | JWT | Role details |

### Route Details

#### `/api/auth/login/` — LoginView
- `permission_classes = [AllowAny]`
- Accepts: `username`, `password`
- Returns: `access`, `refresh`, `user` payload
- Logs: `LoginHistory` with IP, user agent, session key

#### `/api/auth/refresh/` — TokenRefreshView (SimpleJWT built-in)
- Accepts: `refresh`
- Returns: new `access` token (and new `refresh` if rotation is enabled)

#### `/api/auth/register/` — RegisterView
- `permission_classes = [AllowAny]`
- Uses `UserCreateSerializer`
- Set as inactive by default? (Default role is ADMIN, but user is not is_superuser)

#### `/api/auth/profile/` — ProfileView
- Returns the **authenticated user's own profile**
- `get_object()` returns `self.request.user`

#### `/api/auth/change-password/` — ChangePasswordView
- Requires current password for verification
- Calls `user.set_password()` then `user.save()`
- No token invalidation (access token remains valid until expiry)

#### `/api/auth/users/` — UserViewSet
- `filterset_fields = ['role', 'is_active']`
- `search_fields = ['username', 'first_name', 'last_name', 'email']`
- Switches serializer to `UserCreateSerializer` on create, `UserSerializer` otherwise

#### `/api/auth/roles/{id}/` — RoleViewSet
- **System role protection**: `perform_destroy()` rejects deletion if `is_system=True`
- Permissions managed via `permission_ids` write-only list field

---

## Permission Enforcement in Practice

### Global Default

```python
REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': (
        'rest_framework_simplejwt.authentication.JWTAuthentication',
    ),
    'DEFAULT_PERMISSION_CLASSES': (
        'rest_framework.permissions.IsAuthenticated',
    ),
}
```

Every endpoint requires a valid JWT unless the view/class explicitly overrides permissions.

### Role-Based Views

Many viewsets enforce permission by role rather than the permission system. Examples:

#### Portal (apps/portal/views.py)
```python
@api_view(['GET'])
@permission_classes([IsAuthenticated])
def portal_profile(request):
    if request.user.role not in ('STUDENT', 'PARENT'):
        return Response({'detail': 'Not a portal user.'}, status=403)
    student = get_student_for_user(request.user)
    ...
```

#### Audit Log (apps/audit_log/views.py)
```python
class AuditLogViewSet(viewsets.ReadOnlyModelViewSet):
    permission_classes = [IsAuthenticated, IsAdminUser]
    ...
```

### Custom has_permission() Usage

The `User.has_permission(codename)` method allows programmatic checks anywhere in the codebase:

```python
if not request.user.has_permission('students.edit'):
    return Response({'detail': 'Forbidden'}, status=403)
```

While this method exists, the actual codebase shows most enforcement is done via explicit `role` checks or DRF's built-in `IsAuthenticated` / `IsAdminUser` classes. The granular `has_permission()` method is **available but not yet applied as DRF permission classes globally** — it is primarily intended for future decorator-based enforcement.

---

## Seeded Permissions (accounts/management/commands/seed_data.py)

The `seed_data` command creates 28 default permissions:

| Module | codename | name |
|--------|----------|------|
| students | students.view | View Students |
| students | students.create | Create Student |
| students | students.edit | Edit Student |
| students | students.delete | Delete Student |
| fees | fees.view | View Fees |
| fees | fees.create | Create Fee |
| fees | fees.edit | Edit Fee |
| fees | fees.delete | Delete Fee |
| payments | payments.view | View Payments |
| payments | payments.create | Record Payment |
| payments | payments.edit | Edit Payment |
| payments | payments.delete | Delete Payment |
| accounts | accounts.view | View Accounts |
| accounts | accounts.create | Create Account Entry |
| accounts | accounts.edit | Edit Account Entry |
| accounts | accounts.delete | Delete Account Entry |
| hr | hr.view | View HR |
| hr | hr.create | Create HR Record |
| hr | hr.edit | Edit HR Record |
| hr | hr.delete | Delete HR Record |
| reports | reports.view | View Reports |
| reports | reports.export | Export Reports |
| settings | settings.view | View Settings |
| settings | settings.edit | Edit Settings |
| backup | backup.create | Create Backup |
| backup | backup.restore | Restore Backup |
| audit | audit.view | View Audit Log |

### Seeded Roles

| Role | is_system | Assigned Permissions |
|------|-----------|---------------------|
| Admin | True | All 28 permissions |
| Accountant | True | fees, payments, accounts, reports |
| Teacher | True | students.view, reports.view |

---

## Login History & Audit Integration

### LoginHistory (apps/audit_log/models.py)

Every login attempt (success or failure) creates an `LoginHistory` record:

```python
class LoginHistory(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='login_history')
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.TextField(blank=True)
    device = models.CharField(max_length=100, blank=True)
    location = models.CharField(max_length=200, blank=True)
    session_key = models.CharField(max_length=500, blank=True)
    is_success = models.BooleanField(default=True)
    failure_reason = models.CharField(max_length=200, blank=True)
    login_at = models.DateTimeField(auto_now_add=True, db_index=True)
    logout_at = models.DateTimeField(null=True, blank=True)
```

- Failure cases: `user` is `NULL` (invalid creds) or the actual user (disabled account)
- `session_key` stores the JWT refresh token string
- `device` and `location` are available but not currently populated in the login view (platform for future enhancement)

### AuditLog (apps/audit_log/models.py)

While not auth-specific, `AuditLog` provides the general change-tracking complement:

```python
class AuditLog(models.Model):
    user = models.ForeignKey(User, ...)
    action = models.CharField(max_length=20, choices=ACTION_CHOICES)
    model_name = models.CharField(max_length=100, db_index=True)
    object_id = models.CharField(max_length=20)
    object_repr = models.CharField(max_length=200)
    changes = models.JSONField(null=True, blank=True)
    ip_address = models.GenericIPAddressField()
    user_agent = models.TextField()
    remarks = models.CharField(max_length=500)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
```

Actions include: CREATE, UPDATE, DELETE, LOGIN, LOGOUT, POST, APPROVE, REJECT, CANCEL, PRINT, EXPORT, IMPORT, BACKUP, RESTORE, OTHER.

---

## Admin Configuration (apps/accounts/admin.py)

The custom `UserAdmin` extends Django's built-in to show ERP-specific fields:

```python
@admin.register(User)
class UserAdmin(BaseUserAdmin):
    list_display = ['username', 'email', 'role', 'is_active', 'is_verified', 'date_joined']
    list_filter = ['role', 'is_active', 'is_verified']
    search_fields = ['username', 'email', 'first_name', 'last_name']
    fieldsets = BaseUserAdmin.fieldsets + (
        ('Extra', {'fields': ('role', 'phone', 'address', 'profile_pic', 'is_verified')}),
    )
    add_fieldsets = BaseUserAdmin.add_fieldsets + (
        ('Extra', {'fields': ('role', 'phone', 'address')}),
    )
```

`Permission`, `Role`, `RolePermission`, and `UserRole` are also registered with standard `list_display` and `list_filter` configurations.

---

## Security Considerations

### JWT in the Codebase

1. **No token storage in database**: SimpleJWT stores no token state server-side by default (BLACKLIST_AFTER_ROTATION=False)
2. **No HTTPS enforcement in settings.py**: `SECURE_SSL_REDIRECT` is not set (development)
3. **No httpOnly cookie**: Tokens are returned in JSON body, not cookies — vulnerable to XSS in frontend if not handled properly
4. **No JWT in cookies**: The frontend must store tokens in memory or secure storage

### Password Handling

- Password hashing uses Django's default PBKDF2 algorithm
- `ChangePasswordView` validates old password before setting new one
- User creation serializers use `write_only=True` for password fields

### User Rate Limiting

No explicit rate limiting is configured on the login endpoint. Django admin and DRF do not have throttle classes configured globally.

---

## Sample cURL Requests

### Login

```bash
curl -X POST http://localhost:8000/api/auth/login/ \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"admin123"}'
```

### Refresh Token

```bash
curl -X POST http://localhost:8000/api/auth/refresh/ \
  -H "Content-Type: application/json" \
  -d '{"refresh":"<refresh_token>"}'
```

### Get Profile

```bash
curl http://localhost:8000/api/auth/profile/ \
  -H "Authorization: Bearer <access_token>"
```

### Change Password

```bash
curl -X POST http://localhost:8000/api/auth/change-password/ \
  -H "Authorization: Bearer <access_token>" \
  -H "Content-Type: application/json" \
  -d '{"old_password":"admin123","new_password":"newpass456"}'
```

### List Users (with filter)

```bash
curl "http://localhost:8000/api/auth/users/?role=TEACHER&is_active=true" \
  -H "Authorization: Bearer <access_token>"
```

### List Permissions (module filter)

```bash
curl "http://localhost:8000/api/auth/permissions/?module=students" \
  -H "Authorization: Bearer <access_token>"
```

---

## Summary

The authentication and RBAC system in SchoolSoftware ERP provides:

- **JWT-based stateless auth** with 12-hour access tokens and 7-day refresh tokens
- **Three-layer authorization**: Role field (broad category) + Role/Permission models (granular CRUD per module) + DRF permission classes (endpoint-level guard)
- **Dedicated LoginView** with automatic login history logging (IP, user agent, success/failure reason)
- **Granular permission namespacing** following `{module}.{action}` convention
- **Programmatic permission checks** via `user.has_permission(codename)`
- **Management command seed** that bootstraps permissions, roles, users, and working days on first run
- **Audit integration** via `LoginHistory` and `AuditLog` for full compliance tracking

The system is designed to be extensible: new permissions and roles can be added without code changes (they are database records), and the `User.has_permission()` method provides a clean interface for future permission-based view decorators.
