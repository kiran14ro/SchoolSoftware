"""Print short-lived JWT pair for a user (used by start.bat auto-login).

Usage:  python mint_token.py <username>
Output: <access> <refresh>  (single line, nothing else on stdout)
"""
import os
import sys

import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
django.setup()

from django.contrib.auth import get_user_model  # noqa: E402
from rest_framework_simplejwt.tokens import RefreshToken  # noqa: E402

username = sys.argv[1] if len(sys.argv) > 1 else 'accountant'
User = get_user_model()
try:
    user = User.objects.get(username=username, is_active=True)
except User.DoesNotExist:
    print('ERROR: user not found', file=sys.stderr)
    sys.exit(1)

refresh = RefreshToken.for_user(user)
print(f'{refresh.access_token} {refresh}')
