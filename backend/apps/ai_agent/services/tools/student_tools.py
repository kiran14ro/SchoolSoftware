from django.db.models import Q
from .base import BaseTool


class GetStudentsTool(BaseTool):
    name = 'get_students'
    description = 'Get a list of students with optional filters. Can filter by class, section, status, search query. Returns student details including name, admission number, class, section, roll number.'
    parameters = {
        'type': 'object',
        'properties': {
            'class_room_id': {'type': 'integer', 'description': 'Filter by classroom ID'},
            'section_id': {'type': 'integer', 'description': 'Filter by section ID'},
            'search': {'type': 'string', 'description': 'Search by name, admission number, or roll number'},
            'status': {'type': 'string', 'enum': ['active', 'inactive', 'all'], 'description': 'Filter by status'},
            'limit': {'type': 'integer', 'description': 'Max results to return (default 20)'},
        },
        'required': [],
    }
    required_roles = ['ADMIN', 'ACCOUNTANT', 'TEACHER', 'STAFF', 'RECEPTIONIST']

    def execute(self, class_room_id=None, section_id=None, search=None, status='active', limit=20, **kwargs):
        from apps.students.models import Student
        qs = Student.objects.select_related('current_class', 'section', 'user').all()
        if status != 'all':
            qs = qs.filter(is_active=(status == 'active'))
        if class_room_id:
            qs = qs.filter(current_class_id=class_room_id)
        if section_id:
            qs = qs.filter(section_id=section_id)
        if search:
            from django.db.models import Q
            # `full_name` is a Python @property on Student, not a DB column —
            # filtering on it raises FieldError. Search the real name columns.
            qs = qs.filter(
                Q(first_name__icontains=search) |
                Q(middle_name__icontains=search) |
                Q(last_name__icontains=search) |
                Q(admission_no__icontains=search) |
                Q(roll_no__icontains=search)
            )
        students = qs.order_by('current_class__order', 'roll_no')[:limit]
        results = []
        for s in students:
            results.append({
                'id': s.id,
                'full_name': s.full_name,
                'admission_no': s.admission_no,
                'roll_no': s.roll_no or '',
                'class_name': s.current_class.name if s.current_class else '',
                'section_name': s.section.name if s.section else '',
                'gender': s.gender or '',
                'phone': s.phone or '',
                'father_name': s.father_name or '',
                'is_active': s.is_active,
            })
        return self.format_result(results, f'Found {len(results)} students')


class GetStudentDetailTool(BaseTool):
    name = 'get_student_detail'
    description = 'Get detailed information about a specific student by ID or admission number. Returns full profile including personal info, class, parent details, and academic info.'
    parameters = {
        'type': 'object',
        'properties': {
            'student_id': {'type': 'integer', 'description': 'Student ID'},
            'admission_no': {'type': 'string', 'description': 'Student admission number'},
        },
        'required': [],
    }
    required_roles = ['ADMIN', 'ACCOUNTANT', 'TEACHER', 'STAFF', 'RECEPTIONIST', 'PARENT', 'STUDENT']

    def execute(self, student_id=None, admission_no=None, **kwargs):
        from apps.students.models import Student
        try:
            if student_id:
                s = Student.objects.select_related('current_class', 'section', 'user').get(id=student_id)
            elif admission_no:
                s = Student.objects.select_related('current_class', 'section', 'user').get(admission_no=admission_no)
            else:
                return self.format_error('Please provide student_id or admission_no')

            if self.user and self.user.role == 'PARENT':
                if not s.father_phone and not s.mother_phone:
                    return self.format_error('Access denied')
            if self.user and self.user.role == 'STUDENT':
                if self.user != s.user:
                    return self.format_error('Access denied')

            return self.format_result({
                'id': s.id,
                'full_name': s.full_name,
                'admission_no': s.admission_no,
                'roll_no': s.roll_no or '',
                'class_name': s.current_class.name if s.current_class else '',
                'section_name': s.section.name if s.section else '',
                'gender': s.gender or '',
                'date_of_birth_bs': s.date_of_birth_bs or '',
                'phone': s.phone or '',
                'father_name': s.father_name or '',
                'father_phone': s.father_phone or '',
                'mother_name': s.mother_name or '',
                'mother_phone': s.mother_phone or '',
                'address': s.address or '',
                'blood_group': s.blood_group or '',
                'is_active': s.is_active,
            }, f'Student details for {s.full_name}')
        except Student.DoesNotExist:
            return self.format_error('Student not found')


class GetChildInfoTool(BaseTool):
    name = 'get_child_info'
    description = 'Get information about a parent own child. Use this when a parent asks about their child.'
    parameters = {
        'type': 'object',
        'properties': {
            'child_name': {'type': 'string', 'description': 'Name of the child to search for'},
        },
        'required': [],
    }
    required_roles = ['PARENT', 'STUDENT']

    def execute(self, child_name=None, **kwargs):
        from apps.students.models import Student
        if not self.user:
            return self.format_error('Not authenticated')

        if self.user.role == 'STUDENT':
            try:
                s = Student.objects.select_related('current_class', 'section').get(user=self.user)
                return self.format_result({
                    'id': s.id,
                    'full_name': s.full_name,
                    'admission_no': s.admission_no,
                    'class_name': s.current_class.name if s.current_class else '',
                    'section_name': s.section.name if s.section else '',
                    'roll_no': s.roll_no or '',
                })
            except Student.DoesNotExist:
                return self.format_error('Student profile not found')

        qs = Student.objects.filter(
            Q(father_phone=self.user.phone) | Q(mother_phone=self.user.phone)
        )
        if child_name:
            # `full_name` is a Python property, not a queryable field.
            qs = qs.filter(
                Q(first_name__icontains=child_name) |
                Q(middle_name__icontains=child_name) |
                Q(last_name__icontains=child_name)
            )
        children = qs[:5]
        if not children:
            return self.format_error('No children found linked to your account')
        results = [{
            'id': c.id,
            'full_name': c.full_name,
            'admission_no': c.admission_no,
            'class_name': c.current_class.name if c.current_class else '',
            'section_name': c.section.name if c.section else '',
        } for c in children]
        return self.format_result(results, f'Found {len(results)} child(ren)')
