from django.contrib import admin

from .forms import EmployeeAdminForm
from .models import (Department, Designation, Employee, SalaryStructure, Payslip,
                     Allowance, Deduction, LeaveType, EmployeeLeave,
                     TeacherSubjectAssignment)


@admin.register(Department)
class DepartmentAdmin(admin.ModelAdmin):
    list_display = ['name', 'code', 'is_active']
    search_fields = ['name', 'code']


@admin.register(Designation)
class DesignationAdmin(admin.ModelAdmin):
    list_display = ['name', 'department', 'grade', 'is_active']
    list_filter = ['department', 'is_active']
    search_fields = ['name']


class TeacherSubjectAssignmentInline(admin.TabularInline):
    model = TeacherSubjectAssignment
    extra = 1
    autocomplete_fields = ['subject', 'class_room', 'academic_year']
    fields = ['subject', 'class_room', 'academic_year', 'is_active']
    verbose_name = 'Subject Assignment'
    verbose_name_plural = 'Subject Assignments (Subject / Class)'


@admin.register(Employee)
class EmployeeAdmin(admin.ModelAdmin):
    form = EmployeeAdminForm
    list_display = ['employee_code', 'full_name', 'department', 'designation', 'phone',
                    'gender', 'employment_type', 'shift', 'subject_count', 'has_login', 'is_active']
    list_filter = ['department', 'designation', 'employment_type', 'shift', 'gender', 'is_active']
    search_fields = ['employee_code', 'first_name', 'middle_name', 'last_name', 'phone', 'email']
    readonly_fields = ['created_at', 'updated_at']
    list_editable = ['is_active']
    autocomplete_fields = ['department', 'designation']
    inlines = [TeacherSubjectAssignmentInline]
    save_on_top = True
    actions = ['activate_employees', 'deactivate_employees']

    fieldsets = (
        ('Personal Information', {
            'fields': ('first_name', 'middle_name', 'last_name', 'date_of_birth', 'gender',
                       'photo', 'phone', 'email')
        }),
        ('Address', {
            'classes': ('collapse',),
            'fields': ('address', 'perm_province', 'perm_district', 'perm_municipality', 'perm_ward_no')
        }),
        ('Employment Details', {
            'fields': ('employee_code', 'department', 'designation', 'employment_type', 'shift',
                       'joining_date', 'contract_end_date')
        }),
        ('Qualification & Experience', {
            'classes': ('collapse',),
            'fields': ('qualification', 'experience_years')
        }),
        ('Finance (Salary / Bank)', {
            'classes': ('collapse',),
            'fields': ('bank_name', 'bank_account_no', 'pan_no', 'ssf_no', 'cit_no')
        }),
        ('Login Account', {
            'classes': ('collapse',),
            'description': 'Teacher ko system ma login dincha. Role "Teacher" set huncha.',
            'fields': ('create_login', 'login_username', 'login_password')
        }),
        ('Status', {
            'fields': (('is_active', 'created_at', 'updated_at'),)
        }),
    )

    @admin.display(description='Subjects')
    def subject_count(self, obj):
        return obj.subject_assignments.count()

    @admin.display(boolean=True, description='Login')
    def has_login(self, obj):
        return bool(obj.user_id)

    def save_model(self, request, obj, form, change):
        obj.save()
        form.sync_login_account(obj)

    @admin.action(description='Activate selected employees')
    def activate_employees(self, request, queryset):
        updated = queryset.update(is_active=True)
        self.message_user(request, f'{updated} employee activate bayo.')

    @admin.action(description='Deactivate selected employees')
    def deactivate_employees(self, request, queryset):
        updated = queryset.update(is_active=False)
        self.message_user(request, f'{updated} employee deactivate bayo.')


@admin.register(SalaryStructure)
class SalaryStructureAdmin(admin.ModelAdmin):
    list_display = ['employee', 'effective_from', 'gross_salary', 'net_salary', 'is_active']
    list_filter = ['is_active']
    search_fields = ['employee__first_name', 'employee__employee_code']
    readonly_fields = ['created_at', 'updated_at']


@admin.register(Payslip)
class PayslipAdmin(admin.ModelAdmin):
    list_display = ['payslip_no', 'employee', 'month', 'year', 'status', 'net_pay', 'payment_date']
    list_filter = ['status', 'year', 'month']
    search_fields = ['payslip_no', 'employee__first_name', 'employee__employee_code']
    readonly_fields = ['created_at', 'updated_at']


@admin.register(Allowance)
class AllowanceAdmin(admin.ModelAdmin):
    list_display = ['name', 'code', 'is_percentage', 'default_amount', 'is_active']
    search_fields = ['name', 'code']


@admin.register(Deduction)
class DeductionAdmin(admin.ModelAdmin):
    list_display = ['name', 'code', 'is_percentage', 'default_amount', 'is_mandatory', 'is_active']
    search_fields = ['name', 'code']


@admin.register(LeaveType)
class LeaveTypeAdmin(admin.ModelAdmin):
    list_display = ['name', 'code', 'days_per_year', 'is_paid', 'is_carry_forward', 'is_active']
    list_filter = ['is_paid', 'is_carry_forward', 'is_active']
    search_fields = ['name', 'code']


@admin.register(EmployeeLeave)
class EmployeeLeaveAdmin(admin.ModelAdmin):
    list_display = ['employee', 'leave_type', 'start_date', 'end_date', 'total_days', 'status']
    list_filter = ['status', 'leave_type']
    search_fields = ['employee__first_name', 'employee__employee_code', 'reason']


@admin.register(TeacherSubjectAssignment)
class TeacherSubjectAssignmentAdmin(admin.ModelAdmin):
    list_display = ['employee', 'subject', 'class_room', 'academic_year', 'is_active']
    list_filter = ['academic_year', 'class_room', 'subject', 'is_active']
    search_fields = ['employee__first_name', 'employee__last_name', 'employee__employee_code', 'subject__name']
    autocomplete_fields = ['employee', 'subject', 'class_room', 'academic_year']
    list_editable = ['is_active']
