from django.db.models import Q
from .base import BaseTool


class GetExamResultsTool(BaseTool):
    name = 'get_exam_results'
    description = 'Get examination results for a student or class. Shows marks, grades, GPA. Can filter by exam, subject, student. Useful for academic performance questions.'
    parameters = {
        'type': 'object',
        'properties': {
            'student_id': {'type': 'integer', 'description': 'Filter by student ID'},
            'exam_id': {'type': 'integer', 'description': 'Filter by exam ID'},
            'class_room_id': {'type': 'integer', 'description': 'Filter by classroom'},
            'subject_id': {'type': 'integer', 'description': 'Filter by subject'},
        },
        'required': [],
    }
    required_roles = ['ADMIN', 'ACCOUNTANT', 'TEACHER', 'STUDENT', 'PARENT']

    def execute(self, student_id=None, exam_id=None, class_room_id=None, subject_id=None, **kwargs):
        from apps.examination.models import MarksEntry, Exam, Subject
        from apps.students.models import Student

        if self.user and self.user.role == 'STUDENT':
            try:
                student = Student.objects.get(user=self.user)
                student_id = student.id
            except Student.DoesNotExist:
                return self.format_error('Student profile not found')

        if self.user and self.user.role == 'PARENT':
            children = Student.objects.filter(
                Q(father_phone=self.user.phone) | Q(mother_phone=self.user.phone)
            )
            if not children.exists():
                return self.format_error('No children linked')
            if not student_id:
                student_id = children.first().id

        qs = MarksEntry.objects.select_related('exam', 'student', 'subject').all()
        if student_id:
            qs = qs.filter(student_id=student_id)
        if exam_id:
            qs = qs.filter(exam_id=exam_id)
        if class_room_id:
            qs = qs.filter(exam__class_room_id=class_room_id)
        if subject_id:
            qs = qs.filter(subject_id=subject_id)

        entries = qs.order_by('-exam__start_date_bs', 'subject__name')[:50]
        results = []
        for e in entries:
            results.append({
                'student_name': e.student.full_name if e.student else '',
                'exam_name': e.exam.name if e.exam else '',
                'subject_name': e.subject.name if e.subject else '',
                'theory_marks': float(e.theory_marks or 0),
                'practical_marks': float(e.practical_marks or 0),
                'total_marks': float(e.total_marks or 0),
                'grade': e.grade or '',
                'grade_point': float(e.grade_point or 0),
                'full_marks': float(e.subject.full_marks if e.subject else 100),
            })

        return self.format_result(results, f'Found {len(results)} marks entries')


class GetClassPerformanceTool(BaseTool):
    name = 'get_class_performance'
    description = 'Get class performance analysis for an exam. Shows average, highest, lowest, pass/fail rates. Useful for principal and teacher performance analysis questions.'
    parameters = {
        'type': 'object',
        'properties': {
            'exam_id': {'type': 'integer', 'description': 'Exam ID to analyze'},
            'class_room_id': {'type': 'integer', 'description': 'Classroom ID'},
            'subject_id': {'type': 'integer', 'description': 'Subject ID for subject-wise analysis'},
        },
        'required': ['exam_id'],
    }
    required_roles = ['ADMIN', 'TEACHER', 'ACCOUNTANT']

    def execute(self, exam_id, class_room_id=None, subject_id=None, **kwargs):
        from apps.examination.models import MarksEntry, Exam, Subject
        from django.db.models import Avg, Max, Min, Count, Q

        try:
            exam = Exam.objects.get(id=exam_id)
        except Exam.DoesNotExist:
            return self.format_error('Exam not found')

        qs = MarksEntry.objects.filter(exam=exam)
        if class_room_id:
            qs = qs.filter(exam__class_room_id=class_room_id)
        if subject_id:
            qs = qs.filter(subject_id=subject_id)

        # Subject has no `exams` relation; marks link subjects to an exam.
        subjects = Subject.objects.filter(marks__exam=exam).distinct()
        if class_room_id:
            subjects = subjects.filter(class_rooms=class_room_id)

        subject_analysis = []
        for subj in subjects:
            subj_entries = qs.filter(subject=subj)
            stats = subj_entries.aggregate(
                avg=Avg('total_marks'),
                max_marks=Max('total_marks'),
                min_marks=Min('total_marks'),
                total=Count('id'),
                passed=Count('id', filter=Q(total_marks__gte=subj.pass_marks)),
            )
            total = stats['total'] or 0
            passed = stats['passed'] or 0
            subject_analysis.append({
                'subject': subj.name,
                'full_marks': float(subj.full_marks),
                'pass_marks': float(subj.pass_marks),
                'average': round(float(stats['avg'] or 0), 1),
                'highest': float(stats['max_marks'] or 0),
                'lowest': float(stats['min_marks'] or 0),
                'total_students': total,
                'passed': passed,
                'failed': total - passed,
                'pass_rate': round((passed / total * 100), 1) if total > 0 else 0,
            })

        overall = qs.aggregate(
            avg=Avg('total_marks'),
            max_marks=Max('total_marks'),
            min_marks=Min('total_marks'),
        )

        return self.format_result({
            'exam': exam.name,
            'class': exam.class_room.name if exam.class_room else 'All',
            'overall_average': round(float(overall['avg'] or 0), 1),
            'overall_highest': float(overall['max_marks'] or 0),
            'overall_lowest': float(overall['min_marks'] or 0),
            'subject_analysis': subject_analysis,
        }, f'Performance analysis for {exam.name}')
