from django.urls import path
from . import views

urlpatterns = [
    # Student/Parent Portal APIs
    path('children/', views.portal_children, name='portal-children'),
    path('dashboard/', views.portal_dashboard, name='portal-dashboard'),
    path('profile/', views.portal_profile, name='portal-profile'),
    path('invoices/', views.portal_invoices, name='portal-invoices'),
    path('attendance/', views.portal_attendance, name='portal-attendance'),
    path('exam-results/', views.portal_exam_results, name='portal-exam-results'),
    path('progress/', views.portal_progress, name='portal-progress'),
    path('payments/', views.portal_payments, name='portal-payments'),
    path('library/', views.portal_library, name='portal-library'),
    path('transport/', views.portal_transport, name='portal-transport'),
    path('hostel/', views.portal_hostel, name='portal-hostel'),
    path('leave-request/', views.portal_leave_request, name='portal-leave-request'),
    # Teacher Portal APIs
    path('teacher/dashboard/', views.teacher_dashboard, name='teacher-dashboard'),
    path('teacher/students/', views.teacher_students, name='teacher-students'),
    path('teacher/payslips/', views.teacher_payslips, name='teacher-payslips'),
    # Staff Portal API
    path('staff/dashboard/', views.staff_dashboard, name='staff-dashboard'),
    # Receptionist Portal API
    path('receptionist/dashboard/', views.receptionist_dashboard, name='receptionist-dashboard'),
]
