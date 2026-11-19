#!/usr/bin/env python
import os
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'backend.config.settings')
import django
django.setup()

from django.contrib.auth import authenticate
from django.contrib.auth.hashers import check_password
from django.contrib.auth import get_user_model

User = get_user_model()

print('=== Checking Accountant User ===')
accountant = User.objects.filter(username="accountant").first()
if accountant:
    print(f'✓ Found accountant user: {accountant.username}')
    print(f'  - Role: {accountant.role}')
    print(f'  - Active: {accountant.is_active}')
    print(f'  - Verified: {accountant.is_verified}')
else:
    print('✗ Accountant user not found')
    
print()
print('=== Creating Accountant User ===')
if not accountant:
    accountant = User.objects.create(
        username='accountant',
        email='accountant@schoolsoftware.com',
        first_name='Account',
        last_name='User',
        role='ACCOUNTANT',
        is_active=True,
        is_verified=True
    )
    accountant.set_password('accountant123')
    accountant.save()
    print(f'✓ Created accountant user: {accountant.username}')

print()
print('=== Testing Password Check ===')
if check_password('accountant123', accountant.password):
    print('✓ Password matches: accountant123')
else:
    print('✗ Password does NOT match: accountant123')

print()
print('=== Testing Authentication ===')
user = authenticate(username='accountant', password='accountant123')
if user:
    print(f'✓ Successfully authenticated as: {user.username} ({user.role})')
else:
    print('✗ Authentication failed')
