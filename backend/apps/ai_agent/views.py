import os
from rest_framework import viewsets, status
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from django.utils import timezone
from django.db.models import Sum, Count, Q
from django.conf import settings

from .models import (AISettings, Conversation, Message, AIToolLog, AIUsageLog,
                     AIAgent, AITask, AITaskLog, AIAuditLog, AINotification)
from .serializers import (
    AISettingsSerializer, ConversationListSerializer, ConversationDetailSerializer,
    MessageSerializer, ChatRequestSerializer, AIToolLogSerializer, AIUsageLogSerializer,
    AIAgentSerializer, AITaskSerializer, AITaskLogSerializer, AIAuditLogSerializer,
    AINotificationSerializer,
)
from .services.orchestrator import AgentOrchestrator
from .services.tools import get_tools_for_user, TOOL_MAP

ALLOWED_UPLOAD_EXTENSIONS = {'.pdf', '.doc', '.docx', '.txt', '.csv', '.xlsx', '.xls', '.png', '.jpg', '.jpeg'}
MAX_UPLOAD_SIZE = 10 * 1024 * 1024  # 10MB


class AISettingsViewSet(viewsets.ModelViewSet):
    queryset = AISettings.objects.all()
    serializer_class = AISettingsSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        if self.request.user.role != 'ADMIN':
            return AISettings.objects.none()
        return AISettings.objects.all()

    def _can_manage(self, request):
        return getattr(request.user, 'role', None) in ['ADMIN', 'ACCOUNTANT']

    def list(self, request, *args, **kwargs):
        obj = AISettings.load()
        if not self._can_manage(request):
            return Response({
                'provider': obj.provider,
                'model': obj.model,
                'is_enabled': obj.is_enabled,
            })
        serializer = self.get_serializer(obj)
        return Response(serializer.data)

    def create(self, request, *args, **kwargs):
        if not self._can_manage(request):
            return Response({'error': 'Permission denied'}, status=403)
        obj = AISettings.load()
        serializer = self.get_serializer(obj, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    def patch(self, request, *args, **kwargs):
        return self.create(request, *args, **kwargs)

    def put(self, request, *args, **kwargs):
        return self.create(request, *args, **kwargs)

    @action(detail=False, methods=['get'])
    def status(self, request):
        obj = AISettings.load()
        from .services.provider import AIProvider
        provider = AIProvider(obj)
        api_key = provider._get_api_key()
        return Response({
            'provider': obj.provider,
            'model': obj.model,
            'is_enabled': obj.is_enabled,
            'has_api_key': bool(api_key),
            'free_mode': obj.provider in ['auto', 'pollinations'] or (obj.provider == 'openai' and not api_key) or obj.provider == 'ollama',
            'can_manage': self._can_manage(request),
        })

    @action(detail=False, methods=['post'])
    def test(self, request):
        if not self._can_manage(request):
            return Response({'error': 'Permission denied'}, status=403)
        obj = AISettings.load()
        data = request.data or {}
        # Allow testing unsaved provider config without persisting secrets permanently.
        temp = AISettings(**{f.name: getattr(obj, f.name) for f in obj._meta.fields if f.name != 'id'})
        for key in ['provider', 'api_key', 'model', 'temperature', 'max_tokens', 'custom_endpoint', 'is_enabled']:
            if key in data and data[key] is not None:
                setattr(temp, key, data[key])
        if not temp.is_enabled:
            temp.is_enabled = True

        from .services.provider import AIProvider
        provider = AIProvider(temp)
        result = provider.chat([
            {'role': 'system', 'content': 'You are a helpful assistant. Reply briefly.'},
            {'role': 'user', 'content': 'Reply with exactly: AI connection successful.'},
        ])
        return Response({
            'ok': not result.get('error'),
            'response': result.get('content', ''),
            'model': result.get('model', temp.model),
            'error': result.get('error', False),
        })


class ConversationViewSet(viewsets.ModelViewSet):
    serializer_class = ConversationListSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Conversation.objects.filter(user=self.request.user, is_active=True)

    def get_serializer_class(self):
        if self.action == 'retrieve':
            return ConversationDetailSerializer
        return ConversationListSerializer

    def perform_destroy(self, instance):
        instance.is_active = False
        instance.save()

    @action(detail=False, methods=['post'])
    def chat(self, request):
        serializer = ChatRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        user_message = serializer.validated_data['message']
        conversation_id = serializer.validated_data.get('conversation_id')

        conversation = None
        if conversation_id:
            try:
                conversation = Conversation.objects.get(id=conversation_id, user=request.user, is_active=True)
            except Conversation.DoesNotExist:
                pass

        orchestrator = AgentOrchestrator(request.user)
        result = orchestrator.chat(user_message, conversation)

        return Response({
            'conversation_id': result['conversation_id'],
            'response': result['response'],
            'tool_calls': result.get('tool_calls', []),
            'tokens_used': result.get('tokens_used', 0),
            'error': result.get('error', False),
        })

    @action(detail=False, methods=['get'])
    def tools(self, request):
        tools = get_tools_for_user(request.user)
        tool_list = []
        for tool in tools:
            tool_list.append({
                'name': tool.name,
                'description': tool.description,
                'requires_confirmation': tool.requires_confirmation,
                'parameters': tool.parameters,
            })
        return Response(tool_list)

    @action(detail=False, methods=['get'])
    def suggested_prompts(self, request):
        role = request.user.role
        prompts = {
            'ADMIN': [
                'Give me today\'s school summary',
                'Show me students with outstanding fees',
                'How many students are absent today?',
                'Show me the fee collection status for this month',
                'Which students need attention?',
                'Generate an attendance report for Class 8',
                'Show me the overall school performance',
                'Create a daily summary for the principal',
                'Which students have attendance below 75%?',
                'Show me the top expense categories',
                'Compare this month\'s fee collection with last month',
                'Generate a message for parents about upcoming exams',
            ],
            'TEACHER': [
                'Show me students with low attendance in my class',
                'Create homework for Class 8 Science on Force and Pressure',
                'Which students are frequently absent?',
                'Show my class attendance summary for this month',
                'Generate a class performance report for the last exam',
                'List students who need extra attention',
                'Create a lesson plan for tomorrow\'s class',
                'Generate a 50-mark question paper for my subject',
                'Evaluate this student\'s homework submission',
                'Create an answer key for the last test',
                'Which students have not submitted homework?',
                'Show me students who are falling behind',
            ],
            'ACCOUNTANT': [
                'Show me today\'s total fee collection',
                'Which students have outstanding fees?',
                'Generate monthly collection report',
                'Compare this month vs last month collection',
                'Show the total income and expenses for this month',
                'Show me the pending dues summary',
                'Which classes have the highest outstanding fees?',
                'Generate a financial summary report',
            ],
            'STUDENT': [
                'What homework do I have today?',
                'Show my exam results',
                'What is my attendance this month?',
                'Do I have any pending fees?',
                'Explain this topic to me',
                'Give me practice questions for my exam',
                'When is my next exam?',
                'Help me understand this concept',
            ],
            'PARENT': [
                'How is my child doing overall?',
                'Show my child\'s attendance this month',
                'Show my child\'s latest exam results',
                'Does my child have any pending fees?',
                'Show my child\'s recent homework submissions',
                'Is my child\'s attendance satisfactory?',
                'Show upcoming exam schedule',
            ],
            'STAFF': [
                'Show me the school summary for today',
                'What are the upcoming events?',
            ],
            'LIBRARIAN': [
                'Show me the library summary',
            ],
            'RECEPTIONIST': [
                'Show me today\'s school summary',
            ],
        }
        return Response(prompts.get(role, prompts['ADMIN']))

    @action(detail=False, methods=['post'])
    def upload(self, request):
        file = request.FILES.get('file')
        user_message = request.data.get('message', 'Analyze this document')
        conversation_id = request.data.get('conversation_id')

        if not file:
            return Response({'error': 'No file provided'}, status=400)

        ext = os.path.splitext(file.name)[1].lower()
        if ext not in ALLOWED_UPLOAD_EXTENSIONS:
            return Response({'error': f'File type {ext} not allowed'}, status=400)

        if file.size > MAX_UPLOAD_SIZE:
            return Response({'error': 'File too large (max 10MB)'}, status=400)

        upload_dir = os.path.join(settings.MEDIA_ROOT, 'ai_uploads')
        os.makedirs(upload_dir, exist_ok=True)

        file_path = os.path.join(upload_dir, f'{request.user.id}_{timezone.now().timestamp()}{ext}')
        with open(file_path, 'wb+') as dest:
            for chunk in file.chunks():
                dest.write(chunk)

        conversation = None
        if conversation_id:
            try:
                conversation = Conversation.objects.get(id=conversation_id, user=request.user, is_active=True)
            except Conversation.DoesNotExist:
                pass

        enhanced_message = f"{user_message}\n\n[Uploaded file: {file.name} ({file.size} bytes, type: {ext})]"

        orchestrator = AgentOrchestrator(request.user)
        result = orchestrator.chat(enhanced_message, conversation)

        return Response({
            'conversation_id': result['conversation_id'],
            'response': result['response'],
            'tool_calls': result.get('tool_calls', []),
            'tokens_used': result.get('tokens_used', 0),
            'file_name': file.name,
        })

    @action(detail=False, methods=['post'])
    def confirm_action(self, request):
        tool_name = request.data.get('tool_name')
        arguments = request.data.get('arguments', {})
        approved = request.data.get('approved', False)
        conversation_id = request.data.get('conversation_id')

        if not approved:
            return Response({
                'response': 'Action denied by user. The operation was not performed.',
                'tool_calls': [],
            })

        if tool_name not in TOOL_MAP:
            return Response({'error': f'Unknown tool: {tool_name}'}, status=400)

        tool = TOOL_MAP[tool_name]()
        result = tool.execute(request.user, **arguments)

        conversation = None
        if conversation_id:
            try:
                conversation = Conversation.objects.get(id=conversation_id, user=request.user, is_active=True)
            except Conversation.DoesNotExist:
                pass

        if not conversation:
            conversation = Conversation.objects.create(
                user=request.user,
                title=f'Action: {tool_name}',
            )

        AIToolLog.objects.create(
            user=request.user,
            conversation=conversation,
            tool_name=tool_name,
            arguments=arguments,
            result=result,
            tokens_used=0,
            execution_time_ms=0,
        )

        response_text = result.get('message', 'Action completed.')
        if result.get('success'):
            if isinstance(result.get('data'), dict):
                for k, v in result['data'].items():
                    if k != 'raw_data' and not isinstance(v, (dict, list)):
                        response_text += f"\n- {k}: {v}"
            elif isinstance(result.get('data'), list):
                response_text += f"\nFound {len(result['data'])} results."

        return Response({
            'response': response_text,
            'tool_calls': [{
                'tool_name': tool_name,
                'arguments': arguments,
                'result': result,
            }],
        })


class AIToolLogViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = AIToolLogSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        if self.request.user.role == 'ADMIN':
            return AIToolLog.objects.all()
        return AIToolLog.objects.filter(user=self.request.user)


class AIUsageLogViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = AIUsageLogSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        if self.request.user.role == 'ADMIN':
            return AIUsageLog.objects.all()
        return AIUsageLog.objects.filter(user=self.request.user)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def ai_dashboard_stats(request):
    if request.user.role not in ['ADMIN', 'TEACHER', 'ACCOUNTANT']:
        return Response({'error': 'Permission denied'}, status=403)

    today = timezone.now().date()
    stats = {
        'total_conversations': Conversation.objects.filter(user=request.user).count(),
        'conversations_today': Conversation.objects.filter(user=request.user, created_at__date=today).count(),
        'total_messages': Message.objects.filter(conversation__user=request.user).count(),
        'total_tool_calls': AIToolLog.objects.filter(user=request.user).count(),
        'tool_calls_today': AIToolLog.objects.filter(user=request.user, created_at__date=today).count(),
        'total_tokens_used': AIUsageLog.objects.filter(user=request.user).aggregate(total=Sum('total_tokens'))['total'] or 0,
    }

    if request.user.role == 'ADMIN':
        stats['admin'] = {
            'total_conversations_all': Conversation.objects.count(),
            'total_tool_calls_all': AIToolLog.objects.count(),
            'total_tokens_all': AIUsageLog.objects.aggregate(total=Sum('total_tokens'))['total'] or 0,
            'active_users': AIUsageLog.objects.filter(created_at__date=today).values('user').distinct().count(),
        }

    return Response(stats)


class AIAgentViewSet(viewsets.ModelViewSet):
    queryset = AIAgent.objects.all()
    serializer_class = AIAgentSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        if self.request.user.role != 'ADMIN':
            return AIAgent.objects.filter(is_enabled=True)
        return AIAgent.objects.all()


class AITaskViewSet(viewsets.ModelViewSet):
    queryset = AITask.objects.select_related('agent', 'requested_by', 'approved_by').all()
    serializer_class = AITaskSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = AITask.objects.select_related('agent', 'requested_by', 'approved_by')
        if self.request.user.role != 'ADMIN':
            qs = qs.filter(requested_by=self.request.user)
        status_filter = self.request.query_params.get('status')
        if status_filter:
            qs = qs.filter(status=status_filter)
        agent_type = self.request.query_params.get('agent_type')
        if agent_type:
            qs = qs.filter(agent__agent_type=agent_type)
        return qs

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        if request.user.role not in ['ADMIN', 'PRINCIPAL']:
            return Response({'error': 'Permission denied'}, status=403)
        task = self.get_object()
        if task.status != 'waiting_approval':
            return Response({'error': 'Task is not awaiting approval'}, status=400)
        task.status = 'completed'
        task.approved_by = request.user
        task.approved_at = timezone.now()
        task.save()
        AITaskLog.objects.create(task=task, action='approved', details={'approved_by': request.user.id})
        return Response(AITaskSerializer(task).data)

    @action(detail=True, methods=['post'])
    def reject(self, request, pk=None):
        if request.user.role not in ['ADMIN', 'PRINCIPAL']:
            return Response({'error': 'Permission denied'}, status=403)
        task = self.get_object()
        if task.status != 'waiting_approval':
            return Response({'error': 'Task is not awaiting approval'}, status=400)
        task.status = 'rejected'
        task.approved_by = request.user
        task.approved_at = timezone.now()
        task.save()
        AITaskLog.objects.create(task=task, action='rejected', details={'rejected_by': request.user.id, 'reason': request.data.get('reason', '')})
        return Response(AITaskSerializer(task).data)


class AITaskLogViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = AITaskLogSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = AITaskLog.objects.select_related('task')
        task_id = self.request.query_params.get('task')
        if task_id:
            qs = qs.filter(task_id=task_id)
        return qs


class AIAuditLogViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = AIAuditLogSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        if self.request.user.role != 'ADMIN':
            return AIAuditLog.objects.none()
        return AIAuditLog.objects.select_related('agent', 'approver')


class AINotificationViewSet(viewsets.ModelViewSet):
    serializer_class = AINotificationSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return AINotification.objects.filter(recipient=self.request.user).select_related('agent')

    @action(detail=True, methods=['post'])
    def mark_read(self, request, pk=None):
        notif = self.get_object()
        notif.is_read = True
        notif.save(update_fields=['is_read'])
        return Response({'status': 'ok'})

    @action(detail=False, methods=['post'])
    def mark_all_read(self, request):
        AINotification.objects.filter(recipient=request.user, is_read=False).update(is_read=True)
        return Response({'status': 'ok'})

    @action(detail=False, methods=['get'])
    def unread_count(self, request):
        count = AINotification.objects.filter(recipient=request.user, is_read=False).count()
        return Response({'count': count})
