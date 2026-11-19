import os, sys, django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
django.setup()

from django.db import connection
try:
    with connection.cursor() as cur:
        cur.execute("SELECT 1")
        print("DB connected OK")
except Exception as e:
    print(f"DB error: {e}")
