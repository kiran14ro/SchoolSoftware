# Volume 24: Testing

## Overview

SchoolSoftware ERP currently does not include automated unit or integration tests. This document outlines the testing strategy and provides recommendations for implementing test coverage.

## Current State

| Test Type | Status | Count |
|-----------|--------|-------|
| Unit Tests | ❌ Not Implemented | 0 |
| Integration Tests | ❌ Not Implemented | 0 |
| API Tests | ❌ Not Implemented | 0 |
| Frontend Tests | ❌ Not Implemented | 0 |
| E2E Tests | ❌ Not Implemented | 0 |

## Recommended Testing Stack

### Backend (Django)
- **Framework**: `pytest` + `pytest-django`
- **Coverage**: `pytest-cov`
- **API Testing**: `pytest` + Django test client or `rest_framework.test.APIClient`
- **Fixtures**: `pytest-factoryboy` + `factory_boy`
- **Mocking**: `pytest-mock` or `unittest.mock`

### Frontend (React)
- **Framework**: `Vitest` (already included via Vite ecosystem)
- **Component Testing**: `@testing-library/react`
- **Coverage**: `vitest --coverage`

## Test Directory Structure

```
backend/
├── apps/
│   ├── accounts/
│   │   └── tests/
│   │       ├── __init__.py
│   │       ├── test_models.py
│   │       ├── test_views.py
│   │       └── test_serializers.py
│   └── ...
├── tests/
│   ├── __init__.py
│   ├── test_auth.py
│   ├── test_api.py
│   └── conftest.py
└── pytest.ini

frontend/
├── src/
│   ├── components/
│   │   └── __tests__/
│   │       └── Button.test.tsx
│   └── pages/
│       └── __tests__/
│           └── LoginPage.test.tsx
└── vitest.config.ts
```

## Priority Test Cases

### 1. Authentication & Authorization
- `POST /api/auth/login/` - valid credentials
- `POST /api/auth/login/` - invalid credentials
- `POST /api/auth/refresh/` - valid refresh token
- `POST /api/auth/refresh/` - invalid refresh token
- `GET /api/auth/profile/` - authenticated user
- `GET /api/auth/profile/` - unauthenticated user
- Permission enforcement across protected endpoints

### 2. Student Management
- Create student with guardian
- List students with pagination
- Filter students by class/status
- Update student profile
- Soft delete student

### 3. Fee Management
- Create fee head
- Create fee structure for class
- Generate bulk invoices for academic year
- Record payment against invoice
- Calculate outstanding correctly
- Apply discount and fine

### 4. Reports
- Dashboard returns all required keys
- Outstanding report filters by academic year
- Collection summary aggregates correctly
- Empty state handling

### 5. Portal
- Student profile endpoint for student role
- Parent portal access via guardian phone
- Teacher dashboard endpoint for teacher role only
- Leave request creation with validation

## Example Test Implementation (Backend)

```python
# backend/apps/accounts/tests/test_views.py
import pytest
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model

User = get_user_model()

@pytest.fixture
def api_client():
    return APIClient()

@pytest.fixture
def admin_user(db):
    return User.objects.create_superuser(
        username='admin',
        email='admin@test.com',
        password='testpass123',
        role='ADMIN'
    )

class TestLoginView:
    def test_login_success(self, api_client, admin_user):
        response = api_client.post('/api/auth/login/', {
            'username': 'admin',
            'password': 'testpass123'
        })
        assert response.status_code == 200
        assert 'access' in response.data
        assert 'refresh' in response.data

    def test_login_invalid_password(self, api_client, admin_user):
        response = api_client.post('/api/auth/login/', {
            'username': 'admin',
            'password': 'wrongpass'
        })
        assert response.status_code == 401

def test_profile_requires_auth(self, api_client):
    response = api_client.get('/api/auth/profile/')
    assert response.status_code == 401
```

## Example Test (Frontend)

```typescript
// frontend/src/pages/__tests__/LoginPage.test.tsx
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { BrowserRouter } from 'react-router-dom'
import { AuthProvider } from '../../context/AuthContext'
import LoginPage from '../LoginPage'
import api from '../../api/client'

jest.mock('../../api/client')

const renderWithProviders = (ui: React.ReactElement) => {
  return render(
    <BrowserRouter>
      <AuthProvider>
        {ui}
      </AuthProvider>
    </BrowserRouter>
  )
}

describe('LoginPage', () => {
  test('submits login form', async () => {
    const mockLogin = api.login = jest.fn().mockResolvedValue({
      data: { access: 'token', refresh: 'refresh', user: { id: 1, role: 'ADMIN' } }
    })

    renderWithProviders(<LoginPage />)

    fireEvent.change(screen.getByPlaceholderText('Enter your username'), {
      target: { value: 'admin' }
    })
    fireEvent.change(screen.getByPlaceholderText('Enter your password'), {
      target: { value: 'admin123' }
    })
    fireEvent.click(screen.getByText('Sign In'))

    await waitFor(() => expect(mockLogin).toHaveBeenCalledWith('admin', 'admin123'))
  })
})
```

## CI/CD Integration

Recommended GitHub Actions workflow:
1. Run backend unit tests on PR
2. Run frontend tests on PR
3. Run linting (flake8/ruff, ESLint)
4. Build check (npm run build, python -m py_compile)
5. Integration tests on staging environment

## Test Data Management

- Use factory_boy for generating test data
- Use pytest fixtures for common setups
- Avoid hardcoded IDs in tests
- Use transactional tests with `pytest-django` for database isolation
