"""Profile /hr/dashboard/ - query count and the slowest queries."""
import os
import time
from collections import Counter

import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django.setup()

from django.conf import settings
from django.db import connection, reset_queries

settings.DEBUG = True

from apps.hr.models import Employee, HRSetting
from apps.attendance.models import Attendance
from apps.hr.models import EmployeeLeave

today = __import__('django.utils.timezone', fromlist=['timezone']).localdate()
base = Employee.objects.all()
active = base.filter(is_active=True)

reset_queries()
t = time.time()
data = {
    'total': base.count(),
    'active': active.count(),
    'inactive': base.filter(is_active=False).count(),
    'by_department': list(active.values('department__name').annotate(n=__import__('django.db.models', fromlist=['Count']).Count('id')).order_by('-n')),
    'by_gender': list(active.values('gender').annotate(n=__import__('django.db.models', fromlist=['Count']).Count('id'))),
    'by_designation': list(active.values('designation__name').annotate(n=__import__('django.db.models', fromlist=['Count']).Count('id')).order_by('-n')[:20]),
    'by_employment': list(active.values('employment_type').annotate(n=__import__('django.db.models', fromlist=['Count']).Count('id')).order_by('-n')),
    'att': list(Attendance.objects.filter(teacher__isnull=False, date=today).values('status').annotate(n=__import__('django.db.models', fromlist=['Count']).Count('id'))),
    'leave': list(EmployeeLeave.objects.values('status').annotate(n=__import__('django.db.models', fromlist=['Count']).Count('id'))),
    'salary': list(Employee.objects.select_related('department')[:50]),
}
# the birthday loop in the real view runs once per day for 7 days
for offset in range(7):
    d = today + __import__('datetime').timedelta(days=offset)
    for e in active.filter(date_of_birth__month=d.month, date_of_birth__day=d.day).select_related('department')[:50]:
        pass
for e in active.filter(joining_date__month=today.month, joining_date__day=today.day).select_related('department')[:50]:
    pass

el = (time.time() - t) * 1000
qs = connection.queries
print(f'elapsed: {el:.0f} ms')
print(f'QUERIES: {len(qs)}')
print()
total_sql = sum(float(q['time']) for q in qs) * 1000
print(f'sum of SQL time: {total_sql:.0f} ms')
print()
print('slowest queries:')
for q in sorted(qs, key=lambda x: -float(x['time']))[:6]:
    print(f'  {float(q["time"])*1000:>7.1f} ms  {q["sql"][:105]}')
print()
c = Counter(q['sql'][:90] for q in qs)
print('most repeated:')
for s, n in c.most_common(4):
    print(f'  x{n:<4} {s}')
