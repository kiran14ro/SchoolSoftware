from .base import BaseTool


class GenerateHomeworkTool(BaseTool):
    name = 'generate_homework'
    description = 'AI-generated homework for a given class, subject, and topic. Returns questions of specified types and difficulty. Use when a teacher asks to create homework.'
    parameters = {
        'type': 'object',
        'properties': {
            'class_name': {'type': 'string', 'description': 'Class name (e.g., "8", "10")'},
            'subject': {'type': 'string', 'description': 'Subject name (e.g., "Science", "Math")'},
            'topic': {'type': 'string', 'description': 'Topic or chapter name'},
            'num_questions': {'type': 'integer', 'description': 'Number of questions (default 10)'},
            'difficulty': {'type': 'string', 'enum': ['easy', 'medium', 'hard', 'mixed'], 'description': 'Difficulty level'},
            'question_types': {'type': 'string', 'description': 'Comma-separated types: MCQ, short, long, practical'},
            'language': {'type': 'string', 'enum': ['english', 'nepali'], 'description': 'Language for homework'},
        },
        'required': ['class_name', 'subject', 'topic'],
    }
    requires_confirmation = True
    required_roles = ['ADMIN', 'TEACHER']

    def execute(self, class_name, subject, topic, num_questions=10, difficulty='mixed', question_types='MCQ,short,long', language='english', **kwargs):
        from ..services.provider import AIProvider
        provider = AIProvider()

        prompt = f"""Generate homework for Class {class_name} {subject} on the topic: {topic}

Requirements:
- Number of questions: {num_questions}
- Difficulty level: {difficulty}
- Question types: {question_types}
- Language: {language}

Please generate the homework in the following format:

**HOMEWORK - Class {class_name} {subject}**
**Topic: {topic}**
**Total Marks: {num_questions * 5}**
**Duration: 45 minutes**

**Section A: Multiple Choice Questions (MCQs)**
[Generate MCQs with 4 options each, mark the correct answer]

**Section B: Short Questions**
[Generate short answer questions]

**Section C: Long Questions**
[Generate detailed/essay type questions]

**Section D: Practical/Application Questions**
[Generate practical or application-based questions]

Make sure questions are:
1. Age-appropriate for Class {class_name}
2. Aligned with the topic: {topic}
3. Progressive in difficulty
4. Cover different cognitive levels (remember, understand, apply, analyze)
"""

        result = provider.chat([
            {'role': 'system', 'content': 'You are an expert school teacher and question paper setter. Generate high-quality educational content.'},
            {'role': 'user', 'content': prompt},
        ])

        if result.get('error'):
            return self.format_error(f'AI generation failed: {result.get("content", "Unknown error")}')

        return self.format_result({
            'class_name': class_name,
            'subject': subject,
            'topic': topic,
            'homework_content': result['content'],
            'num_questions': num_questions,
            'difficulty': difficulty,
            'question_types': question_types,
            'language': language,
        }, f'Homework generated for Class {class_name} {subject} on {topic}. Please review before publishing.')


class EvaluateHomeworkTool(BaseTool):
    name = 'evaluate_homework'
    description = 'AI-evaluate a student homework submission. Provide the question, expected answer, and student answer. Returns marks, feedback, and improvement suggestions.'
    parameters = {
        'type': 'object',
        'properties': {
            'question': {'type': 'string', 'description': 'The homework question'},
            'expected_answer': {'type': 'string', 'description': 'Expected/model answer (if available)'},
            'student_answer': {'type': 'string', 'description': 'The student submitted answer'},
            'max_marks': {'type': 'integer', 'description': 'Maximum marks for this question (default 5)'},
            'rubric': {'type': 'string', 'description': 'Evaluation rubric (e.g., "Concept: 40%, Explanation: 30%, Examples: 20%, Presentation: 10%")'},
        },
        'required': ['question', 'student_answer'],
    }
    required_roles = ['ADMIN', 'TEACHER']

    def execute(self, question, student_answer, expected_answer='', max_marks=5, rubric='', **kwargs):
        from ..services.provider import AIProvider
        provider = AIProvider()

        prompt = f"""Evaluate this student homework submission:

QUESTION:
{question}

EXPECTED ANSWER (if provided):
{expected_answer if expected_answer else 'Not provided'}

STUDENT ANSWER:
{student_answer}

MAXIMUM MARKS: {max_marks}
EVALUATION RUBRIC: {rubric if rubric else 'Standard evaluation: Content accuracy, completeness, clarity, and presentation'}

Please evaluate and provide:
1. AI Suggested Marks (out of {max_marks})
2. Detailed Feedback (what's correct, what's missing)
3. Improvement Suggestions
4. Key Concepts Missed (if any)
5. Overall Assessment (Excellent/Good/Average/Needs Improvement)

Format your response as:
MARKS: X/{max_marks}
FEEDBACK: [detailed feedback]
IMPROVEMENT: [suggestions]
CONCEPTS_MISSED: [list or "None"]
ASSESSMENT: [one of: Excellent, Good, Average, Needs Improvement]
"""

        result = provider.chat([
            {'role': 'system', 'content': 'You are an expert teacher and evaluator. Provide fair, constructive, and educational feedback. Be encouraging while being honest about areas for improvement.'},
            {'role': 'user', 'content': prompt},
        ])

        if result.get('error'):
            return self.format_error(f'AI evaluation failed: {result.get("content", "Unknown error")}')

        return self.format_result({
            'question': question,
            'student_answer': student_answer[:200] + ('...' if len(student_answer) > 200 else ''),
            'evaluation': result['content'],
            'max_marks': max_marks,
        }, f'Homework evaluated. AI suggests reviewing the evaluation before finalizing marks.')


class GenerateQuestionPaperTool(BaseTool):
    name = 'generate_question_paper'
    description = 'Generate a complete question paper for an examination. Specify class, subject, marks, and difficulty distribution.'
    parameters = {
        'type': 'object',
        'properties': {
            'class_name': {'type': 'string', 'description': 'Class name (e.g., "9", "12")'},
            'subject': {'type': 'string', 'description': 'Subject name'},
            'total_marks': {'type': 'integer', 'description': 'Total marks for the paper (default 50)'},
            'duration_minutes': {'type': 'integer', 'description': 'Exam duration in minutes (default 120)'},
            'chapters': {'type': 'string', 'description': 'Comma-separated chapter/topic names to cover'},
            'difficulty': {'type': 'string', 'enum': ['easy', 'medium', 'hard', 'mixed'], 'description': 'Overall difficulty'},
            'include_practical': {'type': 'boolean', 'description': 'Include practical questions'},
            'language': {'type': 'string', 'enum': ['english', 'nepali'], 'description': 'Language for the paper'},
        },
        'required': ['class_name', 'subject'],
    }
    requires_confirmation = True
    required_roles = ['ADMIN', 'TEACHER']

    def execute(self, class_name, subject, total_marks=50, duration_minutes=120, chapters='', difficulty='mixed', include_practical=False, language='english', **kwargs):
        from ..services.provider import AIProvider
        provider = AIProvider()

        chapter_text = f"Chapters/Topics to cover: {chapters}" if chapters else "Cover the full syllabus for this class level."

        prompt = f"""Generate a complete examination question paper for:

Class: {class_name}
Subject: {subject}
Total Marks: {total_marks}
Duration: {duration_minutes} minutes
{chapter_text}
Difficulty: {difficulty}
Include Practical: {'Yes' if include_practical else 'No'}
Language: {language}

Please generate a COMPLETE question paper with:
1. School name placeholder and exam instructions
2. Section A: MCQs (20% of marks)
3. Section B: Very Short Questions (20% of marks)
4. Section C: Short Questions (30% of marks)
5. Section D: Long/Essay Questions (30% of marks)
{'6. Section E: Practical/Application Questions (if applicable)' if include_practical else ''}

Include:
- Clear question numbering
- Marks allocated for each question
- Time instructions
- General instructions at the top
- Make sure questions are age-appropriate for Class {class_name}
- Questions should progress from easy to hard
"""

        result = provider.chat([
            {'role': 'system', 'content': 'You are an expert examination paper setter with years of experience creating balanced, fair, and comprehensive question papers for schools. Follow CBSE/NEB patterns.'},
            {'role': 'user', 'content': prompt},
        ])

        if result.get('error'):
            return self.format_error(f'AI generation failed: {result.get("content", "Unknown error")}')

        return self.format_result({
            'class_name': class_name,
            'subject': subject,
            'total_marks': total_marks,
            'duration': duration_minutes,
            'paper_content': result['content'],
            'chapters': chapters,
            'difficulty': difficulty,
        }, f'Question paper generated for Class {class_name} {subject} ({total_marks} marks). Please review before printing.')


class GenerateAnswerKeyTool(BaseTool):
    name = 'generate_answer_key'
    description = 'Generate an answer key and marking scheme for a question paper. Provide the questions and get detailed answers with marking distribution.'
    parameters = {
        'type': 'object',
        'properties': {
            'questions': {'type': 'string', 'description': 'The question paper text or list of questions'},
            'subject': {'type': 'string', 'description': 'Subject name'},
            'class_name': {'type': 'string', 'description': 'Class name'},
        },
        'required': ['questions', 'subject'],
    }
    requires_confirmation = True
    required_roles = ['ADMIN', 'TEACHER']

    def execute(self, questions, subject, class_name='', **kwargs):
        from ..services.provider import AIProvider
        provider = AIProvider()

        prompt = f"""Generate a detailed answer key and marking scheme for this {subject} question paper:

CLASS: {class_name if class_name else 'Not specified'}

QUESTION PAPER:
{questions}

Please provide:
1. For each question: Model answer with key points
2. Marking scheme: How marks are distributed
3. Alternative acceptable answers where applicable
4. Common mistakes students might make
5. Tips for perfect answers

Format as:
QUESTION X: [question text]
MODEL ANSWER: [detailed answer]
MARKS DISTRIBUTION: [how marks are allocated]
KEY POINTS: [must-mention points]
ALTERNATIVE ANSWERS: [other acceptable responses]
COMMON MISTAKES: [what to avoid]
"""

        result = provider.chat([
            {'role': 'system', 'content': 'You are an expert teacher and examiner. Provide comprehensive, accurate answer keys with clear marking schemes. Include all acceptable variations of correct answers.'},
            {'role': 'user', 'content': prompt},
        ])

        if result.get('error'):
            return self.format_error(f'AI generation failed: {result.get("content", "Unknown error")}')

        return self.format_result({
            'subject': subject,
            'class_name': class_name,
            'answer_key': result['content'],
        }, f'Answer key generated for {subject}. Please review for accuracy before use.')


class GenerateLessonPlanTool(BaseTool):
    name = 'generate_lesson_plan'
    description = 'Generate a comprehensive lesson plan for a class. Specify topic, duration, and teaching approach.'
    parameters = {
        'type': 'object',
        'properties': {
            'class_name': {'type': 'string', 'description': 'Class name (e.g., "7", "10")'},
            'subject': {'type': 'string', 'description': 'Subject name'},
            'topic': {'type': 'string', 'description': 'Topic to teach'},
            'duration_minutes': {'type': 'integer', 'description': 'Class duration in minutes (default 40)'},
            'teaching_methods': {'type': 'string', 'description': 'Preferred methods: lecture, activity, discussion, demonstration, etc.'},
            'language': {'type': 'string', 'enum': ['english', 'nepali'], 'description': 'Language for the plan'},
        },
        'required': ['class_name', 'subject', 'topic'],
    }
    requires_confirmation = True
    required_roles = ['ADMIN', 'TEACHER']

    def execute(self, class_name, subject, topic, duration_minutes=40, teaching_methods='', language='english', **kwargs):
        from ..services.provider import AIProvider
        provider = AIProvider()

        methods_text = f"Preferred teaching methods: {teaching_methods}" if teaching_methods else "Use a mix of appropriate teaching methods."

        prompt = f"""Create a comprehensive lesson plan for:

Class: {class_name}
Subject: {subject}
Topic: {topic}
Duration: {duration_minutes} minutes
{methods_text}
Language: {language}

Generate a detailed lesson plan including:

1. LEARNING OBJECTIVES (What students will learn)
2. PREREQUISITE KNOWLEDGE (What students should already know)
3. TEACHING MATERIALS REQUIRED
4. LESSON STRUCTURE:
   - Introduction/Warm-up (5 min)
   - Main Content Delivery (25 min)
   - Activities/Practice (8 min)
   - Summary/Review (2 min)
5. KEY CONCEPTS AND VOCABULARY
6. TEACHING STRATEGIES
7. ASSESSMENT METHODS
8. HOMEWORK/EXTENSION ACTIVITIES
9. DIFFERENTIATION (for different learner levels)
10. REFLECTION NOTES (for teacher to fill after class)

Make it practical and age-appropriate for Class {class_name} students.
"""

        result = provider.chat([
            {'role': 'system', 'content': 'You are an expert education curriculum designer and teacher trainer. Create detailed, practical, and engaging lesson plans that follow modern pedagogical principles.'},
            {'role': 'user', 'content': prompt},
        ])

        if result.get('error'):
            return self.format_error(f'AI generation failed: {result.get("content", "Unknown error")}')

        return self.format_result({
            'class_name': class_name,
            'subject': subject,
            'topic': topic,
            'duration': duration_minutes,
            'lesson_plan': result['content'],
        }, f'Lesson plan generated for Class {class_name} {subject} - {topic}. Please review and customize as needed.')


class AnalyzeExamResultsTool(BaseTool):
    name = 'analyze_exam_results'
    description = 'Analyze examination results for a class or subject. Provides insights on performance, trends, and recommendations.'
    parameters = {
        'type': 'object',
        'properties': {
            'exam_id': {'type': 'integer', 'description': 'Exam ID to analyze'},
            'class_room_id': {'type': 'integer', 'description': 'Classroom ID'},
            'subject_id': {'type': 'integer', 'description': 'Subject ID for subject-specific analysis'},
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

        analysis_data = {
            'exam': exam.name,
            'class': exam.class_room.name if exam.class_room else 'All',
            'overall_average': round(float(overall['avg'] or 0), 1),
            'overall_highest': float(overall['max_marks'] or 0),
            'overall_lowest': float(overall['min_marks'] or 0),
            'subject_analysis': subject_analysis,
        }

        from ..services.provider import AIProvider
        provider = AIProvider()

        prompt = f"""Analyze these examination results and provide insights:

Exam: {exam.name}
Class: {exam.class_room.name if exam.class_room else 'All'}
Overall Average: {analysis_data['overall_average']}
Overall Highest: {analysis_data['overall_highest']}
Overall Lowest: {analysis_data['overall_lowest']}

Subject-wise Analysis:
{chr(10).join([f"- {s['subject']}: Avg={s['average']}, Pass Rate={s['pass_rate']}%, Highest={s['highest']}, Lowest={s['lowest']}" for s in subject_analysis])}

Please provide:
1. Overall Performance Summary
2. Subject-wise Analysis (strengths and weaknesses)
3. Students at Risk (those failing multiple subjects)
4. Improvement Trends (if data suggests)
5. Actionable Recommendations for teachers
6. Areas Needing Attention
"""

        ai_result = provider.chat([
            {'role': 'system', 'content': 'You are an expert academic analyst and education consultant. Provide data-driven insights and practical recommendations to improve student performance.'},
            {'role': 'user', 'content': prompt},
        ])

        analysis_data['ai_insights'] = ai_result.get('content', 'AI analysis unavailable') if not ai_result.get('error') else 'AI analysis unavailable'

        return self.format_result(analysis_data, f'Exam analysis completed for {exam.name}')


class GenerateMessageTool(BaseTool):
    name = 'generate_message'
    description = 'Generate messages, notices, announcements for parents, students, or staff. Supports multiple languages including Nepali.'
    parameters = {
        'type': 'object',
        'properties': {
            'message_type': {'type': 'string', 'enum': ['parent_message', 'student_notice', 'staff_announcement', 'fee_reminder', 'attendance_warning', 'exam_notification', 'event_announcement', 'homework_reminder', 'custom'], 'description': 'Type of message to generate'},
            'recipient': {'type': 'string', 'description': 'Who the message is for (e.g., "parents of Class 8", "all teachers")'},
            'context': {'type': 'string', 'description': 'Key details to include in the message'},
            'tone': {'type': 'string', 'enum': ['formal', 'friendly', 'urgent', 'polite'], 'description': 'Message tone'},
            'language': {'type': 'string', 'enum': ['english', 'nepali', 'both'], 'description': 'Language for the message'},
            'include_details': {'type': 'boolean', 'description': 'Include specific details like dates, amounts, etc.'},
        },
        'required': ['message_type', 'recipient', 'context'],
    }
    requires_confirmation = True
    required_roles = ['ADMIN', 'TEACHER', 'ACCOUNTANT', 'STAFF']

    def execute(self, message_type, recipient, context, tone='formal', language='english', include_details=True, **kwargs):
        from ..services.provider import AIProvider
        provider = AIProvider()

        prompt = f"""Generate a {message_type.replace('_', ' ')} message:

TO: {recipient}
CONTEXT: {context}
TONE: {tone}
LANGUAGE: {language}
INCLUDE SPECIFIC DETAILS: {'Yes' if include_details else 'No, keep it general'}

Please generate a well-crafted message that:
1. Is appropriate for the recipient
2. Clearly communicates the purpose
3. Is professional and {tone}
4. Includes all relevant details
5. Has a clear call to action if needed
6. Is properly formatted for {'Nepali' if language == 'nepali' else 'English'}

If language is 'both', provide both English and Nepali versions.
"""

        result = provider.chat([
            {'role': 'system', 'content': 'You are a professional school communication specialist. Write clear, appropriate, and effective school communications in both English and Nepali when requested.'},
            {'role': 'user', 'content': prompt},
        ])

        if result.get('error'):
            return self.format_error(f'AI generation failed: {result.get("content", "Unknown error")}')

        return self.format_result({
            'message_type': message_type,
            'recipient': recipient,
            'language': language,
            'tone': tone,
            'message': result['content'],
        }, f'Message generated. Please review before sending.')


class EarlyWarningTool(BaseTool):
    name = 'early_warning_analysis'
    description = 'Analyze student data for early warning signs. Identifies at-risk students based on attendance, exam performance, and homework patterns.'
    parameters = {
        'type': 'object',
        'properties': {
            'class_room_id': {'type': 'integer', 'description': 'Classroom ID to analyze'},
            'student_id': {'type': 'integer', 'description': 'Specific student to analyze'},
            'attendance_threshold': {'type': 'number', 'description': 'Attendance percentage threshold (default 75)'},
            'exam_threshold': {'type': 'number', 'description': 'Exam pass percentage threshold (default 40)'},
        },
        'required': [],
    }
    required_roles = ['ADMIN', 'TEACHER']

    def execute(self, class_room_id=None, student_id=None, attendance_threshold=75, exam_threshold=40, **kwargs):
        from apps.students.models import Student
        from apps.attendance.models import Attendance
        from apps.examination.models import MarksEntry
        from django.db.models import Count, Q, Avg

        qs = Student.objects.filter(is_active=True).select_related('current_class', 'section')
        if class_room_id:
            qs = qs.filter(current_class_id=class_room_id)
        if student_id:
            qs = qs.filter(id=student_id)

        warnings = []
        for student in qs[:100]:
            att_stats = Attendance.objects.filter(student=student).aggregate(
                total=Count('id'),
                present=Count('id', filter=Q(status='Present')),
            )
            total_att = att_stats['total'] or 0
            present_att = att_stats['present'] or 0
            att_pct = round((present_att / total_att * 100), 1) if total_att > 0 else 0

            marks_entries = MarksEntry.objects.filter(student=student)
            if class_room_id:
                marks_entries = marks_entries.filter(exam__class_room_id=class_room_id)
            avg_marks = marks_entries.aggregate(avg=Avg('total_marks'))['avg']
            avg_marks = round(float(avg_marks or 0), 1)

            failed_subjects = marks_entries.filter(total_marks__lt=40).count()

            risk_factors = []
            risk_score = 0

            if att_pct < attendance_threshold:
                risk_factors.append(f'Low attendance ({att_pct}%)')
                risk_score += (attendance_threshold - att_pct) / 10

            if avg_marks < exam_threshold and avg_marks > 0:
                risk_factors.append(f'Low exam average ({avg_marks}%)')
                risk_score += (exam_threshold - avg_marks) / 10

            if failed_subjects > 0:
                risk_factors.append(f'Failing in {failed_subjects} subject(s)')
                risk_score += failed_subjects

            if risk_factors:
                if risk_score >= 5:
                    risk_level = 'Critical'
                elif risk_score >= 3:
                    risk_level = 'At Risk'
                elif risk_score >= 1:
                    risk_level = 'Needs Attention'
                else:
                    risk_level = 'Monitor'

                warnings.append({
                    'student_id': student.id,
                    'full_name': student.full_name,
                    'admission_no': student.admission_no,
                    'class_name': student.current_class.name if student.current_class else '',
                    'attendance_pct': att_pct,
                    'avg_marks': avg_marks,
                    'failed_subjects': failed_subjects,
                    'risk_level': risk_level,
                    'risk_factors': risk_factors,
                    'risk_score': round(risk_score, 1),
                })

        warnings.sort(key=lambda x: x['risk_score'], reverse=True)

        return self.format_result({
            'total_analyzed': len(qs),
            'students_with_warnings': len(warnings),
            'critical': len([w for w in warnings if w['risk_level'] == 'Critical']),
            'at_risk': len([w for w in warnings if w['risk_level'] == 'At Risk']),
            'needs_attention': len([w for w in warnings if w['risk_level'] == 'Needs Attention']),
            'warnings': warnings[:50],
        }, f'Early warning analysis complete: {len(warnings)} students flagged out of {len(qs)} analyzed')


class SchoolDailySummaryTool(BaseTool):
    name = 'school_daily_summary'
    description = 'Generate a comprehensive daily school summary. Shows attendance, fee collection, academic activities, alerts, and trends.'
    parameters = {
        'type': 'object',
        'properties': {
            'language': {'type': 'string', 'enum': ['english', 'nepali'], 'description': 'Language for the summary'},
        },
        'required': [],
    }
    required_roles = ['ADMIN', 'ACCOUNTANT', 'TEACHER', 'STAFF']

    def execute(self, language='english', **kwargs):
        from apps.students.models import Student
        from apps.attendance.models import Attendance
        from apps.payments.models import Payment
        from apps.fees.models import Invoice, Expense
        from apps.examination.models import Exam
        from apps.accounts.models import User
        from django.db.models import Sum, Count, Q
        from django.utils import timezone

        today = timezone.now().date()

        total_students = Student.objects.filter(is_active=True).count()
        total_teachers = User.objects.filter(role='TEACHER', is_active=True).count()

        today_att = Attendance.objects.filter(created_at__date=today)
        present_today = today_att.filter(status='Present').count()
        absent_today = today_att.filter(status='Absent').count()
        late_today = today_att.filter(status='Late').count()

        today_payments = Payment.objects.filter(created_at__date=today, is_reversed=False)
        today_collection = today_payments.aggregate(total=Sum('amount'))['total'] or 0
        today_payment_count = today_payments.count()

        total_outstanding = Invoice.objects.filter(status__in=['unpaid', 'partial']).aggregate(
            total=Sum('items__amount') - Sum('items__amount_paid')
        )['total'] or 0

        today_expenses = Expense.objects.filter(date=today).aggregate(total=Sum('amount'))['total'] or 0

        upcoming_exams = Exam.objects.filter(is_published=True, start_date_bs__gte=str(today)).count()

        low_attendance_students = []
        for student in Student.objects.filter(is_active=True)[:50]:
            att = Attendance.objects.filter(student=student, created_at__month=today.month)
            total = att.count()
            present = att.filter(status='Present').count()
            if total > 0 and (present / total * 100) < 75:
                low_attendance_students.append(student.full_name)

        summary = {
            'date': str(today),
            'students': {'total': total_students, 'present': present_today, 'absent': absent_today, 'late': late_today},
            'teachers': {'total': total_teachers},
            'finance': {'today_collection': float(today_collection), 'today_payments': today_payment_count, 'total_outstanding': float(total_outstanding), 'today_expenses': float(today_expenses)},
            'academics': {'upcoming_exams': upcoming_exams},
            'alerts': {'low_attendance_count': len(low_attendance_students), 'low_attendance_students': low_attendance_students[:10]},
        }

        summary['attendance_rate'] = round((present_today / (present_today + absent_today) * 100), 1) if (present_today + absent_today) > 0 else 0

        return self.format_result(summary, f'Daily summary generated for {today}')
