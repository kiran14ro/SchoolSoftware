# Volume 22: Mobile API

## Overview

SchoolSoftware ERP currently exposes a RESTful API designed primarily for web clients (React frontend). However, the same API endpoints can be consumed by mobile applications (Android/iOS) with minimal modifications. There is no separate dedicated mobile API layer at this time.

## Existing API Capabilities

All backend endpoints are REST-based and mobile-friendly:
- Standard HTTP methods (GET, POST, PUT, DELETE)
- JSON request/response format
- JWT authentication
- Pagination support via DRF
- Filtering and search via django-filter

## Authentication on Mobile

Mobile apps should use the same JWT authentication flow:

1. **Login**: `POST /api/auth/login/`
   ```json
   { "username": "student", "password": "password123" }
   ```

2. **Response**:
   ```json
   {
     "access": "<access_token>",
     "refresh": "<refresh_token>",
     "user": { ... }
   }
   ```

3. **Authenticated Requests**: Include header
   ```
   Authorization: Bearer <access_token>
   ```

4. **Refresh Token**: `POST /api/auth/refresh/`
   ```json
   { "refresh": "<refresh_token>" }
   ```

## Portal API (Student/Parent Self-Service)

The Portal module (`apps/portal/`) provides endpoints specifically designed for student and parent access. These are the most relevant for mobile consumption:

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/portal/profile/` | Student profile |
| GET | `/api/portal/invoices/` | My invoices |
| GET | `/api/portal/attendance/` | My attendance records |
| GET | `/api/portal/exam-results/` | My exam results |
| GET | `/api/portal/progress/` | My progress cards |
| GET | `/api/portal/payments/` | My payment history |
| GET | `/api/portal/library/` | My library issues |
| GET | `/api/portal/transport/` | My transport allocation |
| GET | `/api/portal/hostel/` | My hostel allocation |
| POST | `/api/portal/leave-request/` | Submit leave request |
| GET | `/api/portal/teacher/dashboard/` | Teacher dashboard |
| GET | `/api/portal/teacher/students/` | Teacher's students |

## Recommended Mobile API Considerations

### Headers
Mobile apps should send:
```json
{
  "Content-Type": "application/json",
  "Accept": "application/json",
  "Authorization": "Bearer <token>"
}
```

### Token Management
- Store refresh token securely (Keychain/Keystore)
- Implement silent token refresh before expiry
- Clear tokens on logout

### Image Handling
- `profile_pic` and other image fields return relative URLs
- Mobile apps should prepend `MEDIA_URL` from settings or use absolute URLs
- Consider implementing a separate media server (S3, Cloudinary) for production

### Push Notifications
- Notifications module exists (`apps/notification/`) but push notification delivery not implemented
- Future: integrate Firebase Cloud Messaging (FCM) for Android and APNs for iOS

### Offline Support
- Current API does not support offline mode
- Future: implement sync endpoints and conflict resolution

## Implementation Status

| Feature | Status |
|---------|--------|
| REST API for all modules | ✅ Implemented |
| JWT Authentication | ✅ Implemented |
| Portal/Self-Service API | ✅ Implemented |
| Pagination | ✅ Implemented (DRF PageNumberPagination) |
| Filtering/Search | ✅ Implemented (django-filter) |
| Mobile-specific endpoints | ❌ Not yet (reuses same API) |
| Push notifications | ❌ Not yet |
| Offline sync | ❌ Not yet |
| SDK/Client library | ❌ Not yet |
