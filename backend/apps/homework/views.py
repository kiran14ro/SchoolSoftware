from django.db.models import Count
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.notification.models import Notification
from apps.students.models import Student

from .models import Homework, HomeworkSubmission
from .serializers import HomeworkSerializer, HomeworkSubmissionSerializer

STAFF_ROLES = ('ADMIN', 'TEACHER')


def _students_for_user(user):
    """Every pupil linked to this account - a parent may have several."""
    if user.role == 'STUDENT':
        student = Student.objects.filter(user=user).first()
        return [student] if student else []
    if user.role == 'PARENT':
        phone = (user.phone or '').strip()
        if not phone:
            return []
        return list(Student.objects.filter(guardian_phone=phone))
    return []


def _audience(homework):
    """Pupils who should see this task: its class, and its section if set."""
    qs = Student.objects.filter(
        current_class_id=homework.class_room_id, is_active=True,
    ).select_related('user')
    if homework.section_id:
        qs = qs.filter(section_id=homework.section_id)
    return qs


def _notify_students(homework):
    """Fan a new task out to each pupil's own account, so it shows as a
    notification on their side of the app the moment it is created."""
    rows = []
    for student in _audience(homework):
        if not student.user_id:
            continue
        rows.append(Notification(
            title=f'New homework: {homework.title}',
            message=(
                f'{homework.audience_label}'
                + (f' - due {homework.due_date:%b %d}' if homework.due_date else '')
                + (f'\n{homework.description[:200]}' if homework.description else '')
            ),
            recipient_user_id=student.user_id,
            sent_by=homework.created_by,
            notification_type='Info',
            link='/modules/homework',
        ))
    if rows:
        Notification.objects.bulk_create(rows, batch_size=500)
    return len(rows)


class HomeworkViewSet(viewsets.ModelViewSet):
    """Staff set tasks for a class; pupils see only their own class's tasks.

    The class + section chosen at creation IS the audience, so nothing else
    has to be assigned: matching pupils are notified on create, and a pupil's
    list is filtered server-side to their own class no matter what the query
    string says.
    """

    serializer_class = HomeworkSerializer
    permission_classes = [IsAuthenticated]
    parser_classes = [JSONParser, MultiPartParser, FormParser]
    filterset_fields = ['class_room', 'section', 'academic_year', 'is_active']
    search_fields = ['title', 'description', 'subject']
    ordering_fields = ['created_at', 'due_date']
    ordering = ['-created_at']

    # -- who may see what ---------------------------------------------------
    def _my_students(self):
        return _students_for_user(self.request.user)

    def _sees_all(self):
        return getattr(self.request.user, 'role', '') in STAFF_ROLES

    def get_queryset(self):
        if self._sees_all():
            return Homework.objects.select_related(
                'class_room', 'section', 'academic_year', 'created_by',
            ).annotate(submission_count=Count('submissions'))

        students = self._my_students()
        if not students:
            return Homework.objects.none()
        from django.db.models import Q
        visible = Q()
        for student in students:
            if not student.current_class_id:
                continue
            row = Q(class_room_id=student.current_class_id, is_active=True)
            row &= Q(section_id=student.section_id) | Q(section__isnull=True)
            visible |= row
        if not visible:
            return Homework.objects.none()
        return Homework.objects.select_related(
            'class_room', 'section', 'academic_year', 'created_by',
        ).prefetch_related('submissions').filter(
            visible,
        ).distinct().annotate(submission_count=Count('submissions'))

    def get_serializer_context(self):
        context = super().get_serializer_context()
        students = self._my_students()
        context['my_student'] = students[0] if len(students) == 1 else None
        return context

    def _require_staff(self):
        if getattr(self.request.user, 'role', '') not in STAFF_ROLES:
            raise PermissionDenied('Only admins and teachers can do this.')

    # -- staff: set a task ---------------------------------------------------
    def perform_create(self, serializer):
        self._require_staff()
        # DRF reads a multipart form's missing checkbox as False, so an
        # Android create (always multipart) would silently save is_active=False
        # and the task would never reach a pupil. Absent means "active".
        data = self.request.data
        kwargs = {'created_by': self.request.user}
        if 'is_active' not in data:
            kwargs['is_active'] = True
        homework = serializer.save(**kwargs)
        _notify_students(homework)

    def perform_update(self, serializer):
        self._require_staff()
        # Same multipart checkbox quirk as create: an absent is_active in a
        # full PUT must not switch the task off.
        if 'is_active' not in self.request.data:
            serializer.save(is_active=serializer.instance.is_active)
        else:
            serializer.save()
        homework = serializer.instance
        # Widening the audience (or reactivating) notifies anyone missing one.
        notified = {n.recipient_user_id for n in Notification.objects.filter(
            title=f'New homework: {homework.title}',
        )}
        missing = [s for s in _audience(homework)
                   if s.user_id and s.user_id not in notified]
        if missing:
            _notify_students(homework)

    def perform_destroy(self, instance):
        self._require_staff()
        instance.delete()

    # -- staff: who handed it in ---------------------------------------------
    @action(detail=True, methods=['get'])
    def submissions(self, request, pk=None):
        self._require_staff()
        homework = self.get_object()
        subs = homework.submissions.select_related(
            'student', 'student__current_class',
        )
        serializer = HomeworkSubmissionSerializer(subs, many=True, context={'request': request})
        return Response(serializer.data)

    @action(detail=True, methods=['post'])
    def review(self, request, pk=None):
        """Tick a hand-in as seen, with an optional remark for the pupil."""
        self._require_staff()
        homework = self.get_object()
        sub_id = request.data.get('submission')
        if not sub_id:
            raise ValidationError({'submission': 'Required.'})
        try:
            sub = homework.submissions.get(pk=sub_id)
        except HomeworkSubmission.DoesNotExist:
            raise ValidationError({'submission': 'Not found.'})
        sub.is_reviewed = bool(request.data.get('is_reviewed', True))
        sub.teacher_remark = str(request.data.get('remark', '') or '')
        sub.reviewed_at = timezone.now()
        sub.save(update_fields=['is_reviewed', 'teacher_remark', 'reviewed_at'])
        if sub.student.user_id:
            Notification.objects.create(
                title=f'Homework reviewed: {homework.title}',
                message=sub.teacher_remark or 'Your homework was checked by your teacher.',
                recipient_user_id=sub.student.user_id,
                sent_by=request.user,
                notification_type='Success',
                link='/modules/homework',
            )
        serializer = HomeworkSubmissionSerializer(sub, context={'request': request})
        return Response(serializer.data)

    # -- pupil: hand a photo in ----------------------------------------------
    @action(detail=True, methods=['post'], parser_classes=[MultiPartParser, FormParser])
    def submit(self, request, pk=None):
        if request.user.role != 'STUDENT':
            raise PermissionDenied('Only students can hand in homework.')
        homework = self.get_object()  # queryset already scopes to their class
        student = Student.objects.filter(user=request.user, is_active=True).first()
        if student is None:
            raise PermissionDenied('No student is linked to this account.')
        photo = request.FILES.get('photo')
        if photo is None:
            raise ValidationError({'photo': 'Take or choose a photo of your homework.'})

        sub, created = homework.submissions.update_or_create(
            student=student,
            defaults={'photo': photo, 'note': str(request.data.get('note', '') or '')},
        )
        if not created:
            # A re-hand-in goes back to unchecked.
            sub.is_reviewed = False
            sub.reviewed_at = None
            sub.save(update_fields=['is_reviewed', 'reviewed_at'])

        if homework.created_by_id:
            Notification.objects.create(
                title=f'Homework submitted: {homework.title}',
                message=(
                    f'{student.first_name} {student.last_name} handed in '
                    f'{homework.audience_label} homework.'
                ),
                recipient_user_id=homework.created_by_id,
                sent_by=request.user,
                notification_type='Success',
                link='/modules/homework',
            )
        serializer = HomeworkSubmissionSerializer(sub, context={'request': request})
        return Response(serializer.data, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)
