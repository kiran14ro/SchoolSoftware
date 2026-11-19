from django import forms
from django.contrib.auth import get_user_model

from .models import Department, Designation, Employee

User = get_user_model()


def next_employee_code(prefix='EMP'):
    last = Employee.objects.filter(employee_code__startswith=prefix).order_by('-id').first()
    if last:
        digits = ''.join(c for c in last.employee_code if c.isdigit())
        number = (int(digits) if digits else 0) + 1
    else:
        number = 1
    return f'{prefix}{number:04d}'


class EmployeeAdminForm(forms.ModelForm):
    create_login = forms.BooleanField(
        required=False,
        label='Create login account',
        help_text='Teacher ko teacher@school.com jaisa login banau (role: Teacher).',
        initial=True,
    )
    login_username = forms.CharField(required=False, max_length=150, label='Login username')
    login_password = forms.CharField(
        required=False,
        widget=forms.PasswordInput(render_value=False),
        label='Login password',
        help_text='Khali rakhyo bhane default password "teacher123" use hunchha.',
    )

    class Meta:
        model = Employee
        exclude = ['user', 'created_at', 'updated_at']
        widgets = {
            'address': forms.Textarea(attrs={'rows': 2}),
            'qualification': forms.Textarea(attrs={'rows': 2}),
            'date_of_birth': forms.DateInput(attrs={'type': 'date'}, format='%Y-%m-%d'),
            'joining_date': forms.DateInput(attrs={'type': 'date'}, format='%Y-%m-%d'),
            'contract_end_date': forms.DateInput(attrs={'type': 'date'}, format='%Y-%m-%d'),
        }
        help_texts = {
            'employee_code': 'Khali rakhyo bhane auto generate hunchha (EMP0001).',
            'phone': 'Phone number (mobile).',
            'qualification': 'Yogi bartaman batawane parichaya (Education).',
        }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        for name in ('date_of_birth', 'joining_date', 'contract_end_date'):
            self.fields[name].input_formats = ['%Y-%m-%d', '%d/%m/%Y']
            self.fields[name].widget.format = '%Y-%m-%d'
        self.fields['employee_code'].required = False
        self.fields['designation'].queryset = Designation.objects.select_related('department').all()
        self.fields['department'].queryset = Department.objects.all()

        instance = getattr(self, 'instance', None)
        if instance and instance.pk:
            self.fields['create_login'].initial = False
            self.fields['create_login'].help_text = 'Yo employee ko login already cha.'
            self.fields['login_username'].initial = instance.user.username if instance.user else ''
            self.fields['login_username'].disabled = True
            self.fields['login_password'].disabled = True
        elif not self.is_bound:
            self.fields['employee_code'].initial = next_employee_code()
            self.fields['login_password'].initial = 'teacher123'

    def clean_employee_code(self):
        code = (self.cleaned_data.get('employee_code') or '').strip()
        if not code:
            return next_employee_code()
        qs = Employee.objects.filter(employee_code__iexact=code)
        if self.instance.pk:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise forms.ValidationError(f'"{code}" code already kasa ko employee sanga cha.')
        return code

    def clean_login_username(self):
        username = (self.cleaned_data.get('login_username') or '').strip()
        if username and User.objects.filter(username__iexact=username).exists():
            raise forms.ValidationError(f'"{username}" username already exist garchha.')
        return username

    def clean(self):
        cleaned = super().clean()
        if not self.instance.pk and self.cleaned_data.get('create_login'):
            if not self.cleaned_data.get('login_username'):
                cleaned['login_username'] = self._suggest_username()
        return cleaned

    def _suggest_username(self):
        base = f"{self.cleaned_data.get('first_name', '')}{self.cleaned_data.get('last_name', '')}".lower().strip()
        base = ''.join(c for c in base if c.isalnum()) or 'teacher'
        candidate = base
        counter = 1
        while User.objects.filter(username__iexact=candidate).exists():
            counter += 1
            candidate = f'{base}{counter}'
        return candidate

    def save(self, commit=True):
        employee = super().save(commit=False)

        if self.instance.pk and self.instance.user_id:
            if employee.email and employee.user.email != employee.email:
                employee.user.email = employee.email
                employee.user.save(update_fields=['email'])
            if employee.photo and not employee.user.profile_pic.name:
                employee.user.profile_pic = employee.photo
                employee.user.save(update_fields=['profile_pic'])

        if commit:
            employee.save()
            self.sync_login_account(employee)

        return employee

    def sync_login_account(self, employee):
        if not employee.pk:
            return
        if employee.user_id:
            self._sync_existing_user(employee)
        elif self.cleaned_data.get('create_login'):
            self._create_user(employee)

    def _sync_existing_user(self, employee):
        user = employee.user
        if not user:
            return
        changed = []
        if employee.email and user.email != employee.email:
            user.email = employee.email
            changed.append('email')
        if employee.phone and user.phone != employee.phone:
            user.phone = employee.phone
            changed.append('phone')
        if employee.photo and not user.profile_pic.name:
            user.profile_pic = employee.photo
            changed.append('profile_pic')
        if changed:
            user.save(update_fields=changed)

    def _create_user(self, employee):
        username = self.cleaned_data.get('login_username')
        if not username:
            return
        user = User.objects.create_user(
            username=username,
            password=self.cleaned_data.get('login_password') or 'teacher123',
            email=employee.email,
            first_name=employee.first_name,
            last_name=employee.last_name,
        )
        user.role = 'TEACHER'
        user.phone = employee.phone
        user.is_verified = True
        if employee.photo:
            user.profile_pic = employee.photo
        user.save()
        employee.user = user
        employee.save(update_fields=['user'])
