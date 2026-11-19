import os, sys, django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
django.setup()
from django.contrib.auth import get_user_model
from apps.students.models import Student, Guardian, StudentAcademicRecord
User = get_user_model()
print(f'Students: {Student.objects.count()}')
print(f'Student Users: {User.objects.filter(role="STUDENT").count()}')
print(f'Parent Users: {User.objects.filter(role="PARENT").count()}')
print(f'Guardians: {Guardian.objects.count()}')
print(f'Academic Records: {StudentAcademicRecord.objects.count()}')
