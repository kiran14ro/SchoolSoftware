# SchoolSoftware ERP – Android

Native Android client for the SchoolSoftware ERP backend. Built with Kotlin and
Jetpack Compose (no WebView/PWA wrapper).

## Requirements

- Android Studio (or a local JDK 21 + Android SDK)
- Android SDK platform 37 and build-tools 36.0.0
- A running SchoolSoftware Django backend

## Build

```bash
cd android
./gradlew assembleDebug
```

The debug APK is written to `app/build/outputs/apk/debug/app-debug.apk`:

```bash
adb install -r app/build/outputs/apk/debug/app-debug.apk
adb shell am start -n np.schoolsoftware.erp.debug/np.schoolsoftware.erp.MainActivity
```

## Backend address

The API address is editable on the sign-in screen and later under
**Settings → Server**.

- Android emulator: `http://10.0.2.2:8000/api`
- Physical device on the same Wi-Fi: `http://<computer-LAN-IP>:8000/api`
- USB device with port forwarding: `adb reverse tcp:8000 tcp:8000`, then use
  `http://127.0.0.1:8000/api`

The backend must allow the device address in Django `ALLOWED_HOSTS` and, for
the emulator, listen on `0.0.0.0:8000`.

```bash
cd backend
ALLOWED_HOSTS='*' venv_mac/bin/python manage.py runserver 0.0.0.0:8000
```

## Included features

- JWT sign-in with automatic access-token refresh and refresh-token rotation
- Role-aware dashboard for admin, accountant, teacher, student/parent, staff,
  librarian, and receptionist accounts
- Editable server URL with connection test
- Searchable module explorer and paginated generic CRUD screens
- DRF OPTIONS-driven forms with typed fields, lookups, validation, and delete
  confirmation
- Daily attendance register with bulk save
- Exam marks entry with theory/practical marks and bulk save
- Fee collection with invoice selection, discounts, fines, payment modes, and
  receipt summary
- Reports overview, collections, outstanding fees, and applied fines
- Student/parent portal: children, fees, attendance, results, progress,
  payments, library, transport, and hostel
- AI assistant chat with suggested prompts
- Profile editing, password change, session refresh, and sign-out

Backend permissions remain the security boundary. The app hides modules by role
but never relies on the UI alone for authorization.

## Demo accounts

See `../LOGIN_CREDENTIALS.txt` in the project root (for example
`admin / admin123`, `teacher1 / teacher123`, `student1 / student123`).
