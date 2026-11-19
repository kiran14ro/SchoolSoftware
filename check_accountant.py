#!/usr/bin/env python
import os
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'backend.config.settings')
import django
django.setup()

from django.contrib.auth import authenticate, get_user_model
from django.contrib.auth.hashers import check_password

User = get_user_model()

print('=== Accountant Access Check ===')
accountant = User.objects.filter(username='accountant').first()
if accountant:
    print(f'✓ Accountant user exists: {accountant.username}')
    print(f'  - Role: {accountant.role}')
    print(f'  - Active: {accountant.is_active}')
    print(f'  - Verified: {accountant.is_verified}')
else:
    print('✗ Accountant user does not exist!')

print()
print('=== Creating Accountant Account ===')
if not accountant:
    try:
        accountant = User.objects.create(
            username='accountant',
            email='accountant@schoolsoftware.com',
            first_name='Account',
            last_name='User',
            role='ACCOUNTANT',
            is_active=True,
            is_verified=True,
        )
        accountant.set_password('accountant123')
        accountant.save()
        print(f'✓ Created accountant user: {accountant.username}')
        print(f'  - Role: {accountant.role}')
        print(f'  - Password: accountant123')
        print(f'  - Email: {accountant.email}')
    except Exception as e:
        print(f'✗ Error creating accountant: {e}')

print()
print('=== Testing Login ===')
user = authenticate(username='accountant', password='accountant123')
if user:
    print(f'✓ Successful login: {user.username} ({user.role})')
else:
    print('✗ Login failed')
    all_users = User.objects.all()
    print(f'\nAll users in system ({all_users.count()}):')
    for u in all_users:
        print(f'  - {u.username} (role: {u.role})')
