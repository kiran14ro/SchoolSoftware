from rest_framework import status, generics, permissions, viewsets
from rest_framework.permissions import BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.decorators import action
from rest_framework_simplejwt.tokens import RefreshToken
from django.contrib.auth import authenticate, get_user_model
from django.db import transaction

from .models import Permission, Role, RolePermission, UserRole
from .serializers import (
    UserSerializer, UserCreateSerializer, PublicRegisterSerializer, LoginSerializer,
    ChangePasswordSerializer, PermissionSerializer, RoleSerializer,
)
from apps.audit_log.models import LoginHistory
from config.permissions import IsAdminOrReadForAccountant as SharedAdminOrRead

User = get_user_model()


class IsAdmin(BasePermission):
    """Role-based admin check (the custom User is not is_staff=True)."""
    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated
                    and request.user.role == 'ADMIN')


class IsAdminOrReadForAccountant(SharedAdminOrRead):
    """Accountants may view roles/users/permissions, but only admins may change them."""
    pass


class LoginView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        user = authenticate(
            username=serializer.validated_data['username'],
            password=serializer.validated_data['password']
        )

        if not user:
            LoginHistory.objects.create(
                user=None, is_success=False,
                failure_reason='Invalid credentials',
                ip_address=request.META.get('REMOTE_ADDR', ''),
                user_agent=request.META.get('HTTP_USER_AGENT', ''),
            )
            return Response({'error': 'Invalid credentials'}, status=status.HTTP_401_UNAUTHORIZED)

        if not user.is_active:
            LoginHistory.objects.create(
                user=user, is_success=False,
                failure_reason='Account disabled',
                ip_address=request.META.get('REMOTE_ADDR', ''),
                user_agent=request.META.get('HTTP_USER_AGENT', ''),
            )
            return Response({'error': 'Account disabled'}, status=status.HTTP_403_FORBIDDEN)

        refresh = RefreshToken.for_user(user)

        LoginHistory.objects.create(
            user=user, is_success=True,
            ip_address=request.META.get('REMOTE_ADDR', ''),
            user_agent=request.META.get('HTTP_USER_AGENT', ''),
            session_key=str(refresh),
        )

        return Response({
            'access': str(refresh.access_token),
            'refresh': str(refresh),
            'user': UserSerializer(user).data,
        })


class RegisterView(generics.CreateAPIView):
    queryset = User.objects.all()
    serializer_class = PublicRegisterSerializer
    permission_classes = [permissions.AllowAny]


class ProfileView(generics.RetrieveUpdateAPIView):
    serializer_class = UserSerializer

    def get_object(self):
        return self.request.user


class ChangePasswordView(APIView):
    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        user = request.user
        if not user.check_password(serializer.validated_data['old_password']):
            return Response({'error': 'Wrong password'}, status=status.HTTP_400_BAD_REQUEST)

        user.set_password(serializer.validated_data['new_password'])
        user.save()
        return Response({'message': 'Password changed'})


class UserViewSet(viewsets.ModelViewSet):
    queryset = User.objects.all()
    # Only an admin may create/edit users (UserCreateSerializer has a writable
    # `role`, so an ordinary JWT must not reach it).
    permission_classes = [IsAdminOrReadForAccountant]
    filterset_fields = ['role', 'is_active']
    search_fields = ['username', 'first_name', 'last_name', 'email']

    def get_serializer_class(self):
        if self.action == 'create':
            return UserCreateSerializer
        return UserSerializer


class PermissionViewSet(viewsets.ModelViewSet):
    queryset = Permission.objects.all()
    permission_classes = [IsAdminOrReadForAccountant]
    serializer_class = PermissionSerializer
    search_fields = ['codename', 'name', 'module']
    filterset_fields = ['module']


class RoleViewSet(viewsets.ModelViewSet):
    queryset = Role.objects.all()
    permission_classes = [IsAdminOrReadForAccountant]
    serializer_class = RoleSerializer
    search_fields = ['name']
    filterset_fields = ['is_system']

    @transaction.atomic
    def perform_destroy(self, instance):
        if instance.is_system:
            return Response({'error': 'Cannot delete system role.'}, status=status.HTTP_400_BAD_REQUEST)
        instance.delete()
