import django, os
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django.setup()

from apps.examination.models import Exam, MarksEntry
from apps.students.models import Student, ClassRoom, Section

print('=== Classes ===')
for c in ClassRoom.objects.all()[:15]:
    print(f'  {c.id}: {c.name}')

print()
print('=== Sections ===')
for s in Section.objects.all()[:15]:
    print(f'  {s.id}: {s.name}')

print()
print('=== Exams ===')
for e in Exam.objects.all():
    cr = e.class_room.name if e.class_room else 'None'
    et = e.exam_type.name if e.exam_type else 'None'
    ay = e.academic_year.name if e.academic_year else 'None'
    print(f'  {e.id}: {e.name} | type={et} | class_room={cr} | year={ay}')

print()
print('=== MarksEntry count per exam ===')
for e in Exam.objects.all():
    cnt = MarksEntry.objects.filter(exam=e).count()
    if cnt > 0:
        print(f'  {e.name}: {cnt} marks')

print()
print('=== Students per class ===')
for c in ClassRoom.objects.all()[:15]:
    cnt = Student.objects.filter(current_class=c, is_active=True).count()
    if cnt > 0:
        print(f'  {c.name}: {cnt} students')
