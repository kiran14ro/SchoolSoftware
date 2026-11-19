"""Fill every page-backed model with demo rows.

Usage:
    manage.py seed_all_pages                 # fill empty models to 10, bump thin lists to 10
    manage.py seed_all_pages --count 10
    manage.py seed_all_pages --dry-run
    manage.py seed_all_pages --only students.Section,examination.Division
"""
import uuid
from datetime import date, datetime, time, timedelta
from decimal import Decimal

from django.apps import apps
from django.core.management.base import BaseCommand
from django.db import transaction

TARGET = 10

# Config / singleton / infra models that must never be multiplied.
SKIP = {
    'accounts.Role', 'accounts.Permission', 'accounts.User', 'accounts.UserRole',
    'admin.LogEntry', 'auth.Group', 'auth.Permission', 'contenttypes.ContentType',
    'sessions.Session', 'authtoken.Token', 'token_blacklist.OutstandingToken',
    'token_blacklist.BlacklistedToken',
    'accounting.AccountSeed', 'accounting.DocumentSequence',
    'payments.NumberCounter',
    'bell.BellSettings', 'hr.HRSetting', 'school.SchoolProfile',
    'transport.TransportSetting', 'school.WorkingDay', 'school.FiscalYear',
    'students.AcademicYear',           # seeded with real session names below
    'backup_restore.DatabaseBackup',   # fake rows would break restore links
    'fees.DeletedFeeCharge',
    'library.LibraryAuditLog',
    'library.MembershipRule',          # small fixed rule set
    # CAS has its own curated seeder; generic random rows would produce
    # out-of-range rubric/mark scores and break the assessment workflow.
    'cas.CASTerm', 'cas.CASRubricLevel', 'cas.LearningIndicator',
    'cas.AssessmentFramework', 'cas.FrameworkItem', 'cas.CASBatch',
    'cas.CASAssessment', 'cas.RemedialAssessment',
}

# Singleton-ish models: create only a couple of rows (FK targets / get() safety).
COUNT_OVERRIDE = {
    'ai_agent.AISettings': 1,
    'library.LibrarySetting': 1,
    'payments.PaymentGatewayConfig': 2,
}

# Models that already have some rows but pages look empty below 10.
BUMP = {
    'attendance.LeaveRequest': 10,
    'examination.Grade': 10,
    'fees.Expense': 10, 'fees.Facility': 10, 'fees.FeeCategory': 10,
    'hostel.HostelBuilding': 10, 'hostel.HostelRoom': 10, 'hostel.HostelFeeSetup': 10,
    'hr.ContractType': 10, 'hr.Designation': 10, 'hr.EmploymentType': 10,
    'hr.ExitType': 10, 'hr.Shift': 10, 'hr.TrainingType': 10,
    'library.Author': 10, 'library.LibraryCategory': 10, 'library.LibraryFine': 10,
    'library.LibraryLanguage': 10, 'library.LibraryLocation': 10, 'library.LibraryRack': 10,
    'library.LibraryReservation': 10, 'library.LibrarySubject': 10,
    'library.LibrarySupplier': 10, 'library.LibraryVisit': 10, 'library.Publisher': 10,
    'students.Section': 10, 'students.StudentCaste': 10, 'students.StudentType': 10,
    'transport.Driver': 10, 'transport.FareSlab': 10, 'transport.FuelLog': 10,
    'transport.Route': 10, 'transport.Vehicle': 10,
    'bell.BellSound': 10, 'bell.BellDevice': 10,
}

SPECIAL_NAMES = {
    'students.Faculty': ['Science', 'Management', 'Humanities', 'Education', 'Law',
                         'Commerce', 'Medical', 'Agriculture', 'Technical', 'Journalism'],
    'students.Level': ['Early Childhood (ECD)', 'Primary (1-5)', 'Lower Secondary (6-8)',
                       'Secondary (9-10)', 'Higher Secondary (11-12)', 'Bachelor',
                       'Master', 'M.Phil', 'PhD', 'Technical (TVET)'],
    'students.Program': ['NEB', 'CTEVT', 'TU', 'KU', 'PU',
                         'SEE', 'CBSE', 'IB', 'Cambridge', 'A-Level'],
    'students.StudentType': ['Day Scholar', 'Hostel Boarder', 'Scholarship', 'Partial Scholarship',
                             'Day Boarding', 'Full Scholarship', 'Staff Ward', 'Foreign National',
                             'Sports Quota', 'General'],
    'students.StudentGroup': ['General', 'STEM', 'Commerce', 'Arts', 'Sports',
                              'Music', 'Language', 'Technical', 'Vocational', 'Honors'],
    'students.StudentSubtype': ['Regular', 'Management Quota', 'Migration', 'Re-admission',
                                'Transfer', 'Scholarship Quota', 'Foreign', 'Night Shift',
                                'Self-Finance', 'Special Need'],
    'students.StudentCaste': ['Brahmin', 'Chhetri', 'Newar', 'Tharu', 'Gurung',
                              'Tamang', 'Magar', 'Dalit', 'Rai', 'Limbu'],
    'students.StudentHobby': ['Sports', 'Music', 'Dance', 'Painting', 'Photography',
                              'Debate', 'Reading', 'Coding', 'Drama', 'Gardening'],
    'students.GuardianRelation': ['Father', 'Mother', 'Grandfather', 'Grandmother', 'Uncle',
                                  'Aunt', 'Brother', 'Sister', 'Guardian', 'Family Friend'],
    'students.GuardianGroup': ['Local Guardian', 'NRN Guardian', 'Relative Guardian',
                               'Community Guardian', 'Ward Guardian', 'Working Guardian',
                               'Senior Guardian', 'Proxy Guardian', 'Emergency Contact', 'Backup Contact'],
    'students.DocumentName': ['Birth Certificate', 'Citizenship', 'Migration Certificate',
                              'Character Certificate', 'Transcript', 'Photos', 'Medical Report',
                              'Parent Citizenship', 'Passport', 'Scholarship Letter'],
    'students.Section': ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'],
}

# Rich rows for display-sensitive models: first unused dict wins.
SPECIAL_ROWS = {
    'examination.Grade': [
        {'name': 'A+', 'grade_point': Decimal('4.0'), 'description': 'Outstanding'},
        {'name': 'A', 'grade_point': Decimal('3.6'), 'description': 'Excellent'},
        {'name': 'B+', 'grade_point': Decimal('3.2'), 'description': 'Very Good'},
        {'name': 'B', 'grade_point': Decimal('2.8'), 'description': 'Good'},
        {'name': 'C+', 'grade_point': Decimal('2.4'), 'description': 'Above Average'},
        {'name': 'C', 'grade_point': Decimal('2.0'), 'description': 'Average'},
        {'name': 'D+', 'grade_point': Decimal('1.6'), 'description': 'Below average'},
        {'name': 'D', 'grade_point': Decimal('1.2'), 'description': 'Marginal Pass'},
        {'name': 'E', 'grade_point': Decimal('0.8'), 'description': 'Needs Improvement'},
        {'name': 'F', 'grade_point': Decimal('0.0'), 'description': 'Fail'},
    ],
    'examination.Division': [
        {'name': 'Distinction', 'min_percentage': 80, 'max_percentage': 100},
        {'name': 'First Division', 'min_percentage': 70, 'max_percentage': 79},
        {'name': 'Second Division', 'min_percentage': 60, 'max_percentage': 69},
        {'name': 'Third Division', 'min_percentage': 50, 'max_percentage': 59},
        {'name': 'Pass Division', 'min_percentage': 40, 'max_percentage': 49},
        {'name': 'A Division', 'min_percentage': 35, 'max_percentage': 39},
        {'name': 'B Division', 'min_percentage': 30, 'max_percentage': 34},
        {'name': 'C Division', 'min_percentage': 20, 'max_percentage': 29},
        {'name': 'Star Division', 'min_percentage': 10, 'max_percentage': 19},
        {'name': 'Supplementary', 'min_percentage': 0, 'max_percentage': 9},
    ],
}

WORD = ['Regular', 'Standard', 'Special', 'General', 'Morning',
        'Evening', 'Weekly', 'Priority', 'Premium', 'Advanced']
FIRST_NAMES = ['Aarav', 'Priya', 'Sita', 'Ramesh', 'Anita',
               'Bikash', 'Sunita', 'Dipak', 'Kabita', 'Suresh']
LAST_NAMES = ['Sharma', 'Karki', 'Thapa', 'Gurung', 'Tamang',
              'Magar', 'Poudel', 'Basnet', 'Rai', 'Limbu']
PREFERRED_STATUS = [
    'active', 'published', 'approved', 'completed', 'paid', 'issued', 'available',
    'verified', 'posted', 'successful', 'success', 'open', 'current', 'delivered',
    'received', 'accepted', 'present', 'returned', 'resolved', 'granted', 'used',
]

SKIP_VALUE = object()


class NeedData(Exception):
    pass


class SkipModel(Exception):
    pass


class Command(BaseCommand):
    help = 'Seed ~10 demo rows for every page-backed model (empty + thin lists).'

    def add_arguments(self, parser):
        parser.add_argument('--count', type=int, default=TARGET)
        parser.add_argument('--dry-run', action='store_true')
        parser.add_argument('--only', type=str, default='')

    # ---------- value builders ----------
    def scalar(self, field, model, i):
        name = field.name.lower()
        internal = field.get_internal_type()

        if field.auto_now or field.auto_now_add:
            return SKIP_VALUE
        if internal in ('AutoField', 'BigAutoField', 'SmallAutoField', 'PositiveAutoField'):
            return SKIP_VALUE
        if internal in ('FileField', 'ImageField'):
            if field.null or field.has_default():
                return SKIP_VALUE
            return ''
        if internal == 'BinaryField':
            if field.null or field.has_default():
                return SKIP_VALUE
            return b''
        if internal in ('JSONField', 'JSONBAggField'):
            if field.null or field.has_default():
                return SKIP_VALUE
            return {}

        if internal in ('BooleanField', 'NullBooleanField'):
            if any(k in name for k in ('deleted', 'void', 'archived', 'locked',
                                       'cancelled', 'current', 'disabled')):
                return False
            if name.startswith('is_'):
                return True
            return i % 2 == 0

        if field.choices:
            vals = [c[0] for c in field.choices]
            if name in ('status', 'state'):
                for pref in PREFERRED_STATUS:
                    if pref in vals:
                        return pref
            return vals[i % len(vals)]

        if internal == 'DateField':
            today = date.today()
            if 'dob' in name or 'birth' in name:
                return date(today.year - (6 + i % 12), (i % 12) + 1, (i % 27) + 1)
            if name.startswith('end') or 'expiry' in name or 'deadline' in name or 'until' in name:
                return today + timedelta(days=(i % 28) + 1)
            if name.startswith('start') or 'joined' in name:
                return today - timedelta(days=(i % 200) + 1)
            return today - timedelta(days=(i % 28))

        if internal == 'DateTimeField':
            d = date.today() - timedelta(days=(i % 28))
            return datetime.combine(d, time((6 + i) % 24, (i * 7) % 60))

        if internal == 'TimeField':
            return time((6 + i * 2) % 24, 0)

        if internal in ('DecimalField',):
            if 'percent' in name or 'pct' in name or 'rate' in name:
                return Decimal(min(100, (i % 10 + 1) * 10))
            if 'point' in name:
                return Decimal(str([4.0, 3.6, 3.2, 2.8, 2.4, 2.0][i % 6]))
            if any(k in name for k in ('amount', 'total', 'balance', 'salary',
                                       'fee', 'price', 'cost', 'value')):
                return Decimal((i % 10 + 1) * 1000)
            return Decimal(i % 10 + 1)

        if internal == 'FloatField':
            if 'percent' in name or 'rate' in name:
                return float(min(100, (i % 10 + 1) * 10))
            return float((i % 10 + 1) * 100)

        if internal in ('IntegerField', 'BigIntegerField', 'SmallIntegerField',
                        'PositiveIntegerField', 'PositiveSmallIntegerField',
                        'PositiveBigIntegerField'):
            if 'order' in name or 'sort' in name or 'position' in name or 'index' in name:
                return i + 1
            return (i % 10) + 1

        if internal == 'UUIDField':
            return uuid.uuid4()

        # strings: CharField / TextField / SlugField / EmailField / URLField
        max_len = field.max_length or 200
        if internal == 'EmailField' or name.endswith('email'):
            s = f'demo{i + 1}@school.np'
        elif 'phone' in name or 'mobile' in name or name.endswith('contact'):
            s = f'98{(i + 1):08d}'
        elif internal == 'URLField' or 'url' in name or 'website' in name:
            s = f'https://example.com/{i + 1}'
        elif name in ('slug', 'code', 'username', 'prefix'):
            s = f'{model._meta.model_name}-{i + 1}'
        elif name in ('first_name', 'firstname'):
            s = FIRST_NAMES[i % 10]
        elif name in ('last_name', 'lastname', 'surname', 'middle_name'):
            s = LAST_NAMES[i % 10]
        elif name in ('full_name', 'student_name', 'employee_name'):
            s = f'{FIRST_NAMES[i % 10]} {LAST_NAMES[i % 10]}'
        elif name in ('address', 'street', 'city', 'municipality', 'district', 'location'):
            s = f'Ward {(i % 10) + 1}, Demo Municipality'
        elif name in ('name', 'title', 'label'):
            s = WORD[i % 10] + (f' {i + 1}' if i >= 10 else '')
        elif name in ('description', 'remarks', 'notes', 'note', 'comment',
                      'comments', 'details', 'summary', 'remark', 'reason'):
            s = f'Demo entry {i + 1} - sample {field.verbose_name} for {model._meta.verbose_name}.'
        elif '_bs' in name or name.endswith('bs') or name.endswith('_ad'):
            s = f'{2078 + (i % 5)}-{(i % 12) + 1:02d}-{(i % 27) + 1:02d}'
        else:
            s = f'{WORD[i % 10]} {field.verbose_name}'
        return s[:max_len]

    def pick_special(self, model):
        label = model._meta.label
        rows = SPECIAL_ROWS.get(label)
        if rows:
            try:
                existing = set(model._default_manager.values_list('name', flat=True))
            except Exception:
                existing = set()
            for r in rows:
                if r.get('name') not in existing:
                    return dict(r)
        names = SPECIAL_NAMES.get(label)
        if names:
            try:
                existing = set(model._default_manager.values_list('name', flat=True))
            except Exception:
                existing = set()
            for n in names:
                if n not in existing:
                    return {'name': n}
        return None

    def make_row(self, model, i):
        kwargs = {}
        special = self.pick_special(model)
        if special:
            kwargs.update(special)

        for f in model._meta.get_fields():
            if not getattr(f, 'concrete', False) or f.many_to_many:
                continue
            if f.name in kwargs:
                continue
            if f.is_relation:
                rel = f.related_model
                base = rel._base_manager
                rc = base.count()
                if rc == 0:
                    if f.has_default() or f.null:
                        continue
                    raise NeedData(f'{f.name} -> {rel._meta.label} is empty')
                kwargs[f.attname] = base.all()[i % rc].pk
            else:
                v = self.scalar(f, model, i)
                if v is not SKIP_VALUE:
                    kwargs[f.attname] = v

        with transaction.atomic():
            obj = model(**kwargs)
            obj.save()
            for mf in model._meta.many_to_many:
                try:
                    rel = mf.related_model
                    rc = rel._default_manager.count()
                    if rc:
                        qs = rel._default_manager.all()
                        getattr(obj, mf.name).add(*list(qs[:2]))
                except Exception:
                    pass
        return obj

    def seed_academic_years(self, goal):
        model = apps.get_model('students', 'AcademicYear')
        have = set(model._default_manager.values_list('name', flat=True))
        current_ids = set(model._default_manager.filter(
            is_current=True).values_list('id', flat=True))
        y = 2076
        while model._default_manager.count() < goal and y > 1990:
            name = f'{y}-{y + 1}'
            if name not in have:
                model._default_manager.get_or_create(
                    name=name,
                    defaults={
                        'start_date': date(y, 4, 14),
                        'end_date': date(y + 1, 4, 13),
                        'start_date_bs': f'{y}-01-01',
                        'end_date_bs': f'{y + 1}-12-30',
                        'is_current': False,
                    },
                )
                have.add(name)
            y -= 1
        if current_ids:
            model._default_manager.exclude(id__in=current_ids).filter(
                is_current=True).update(is_current=False)
        if not model._default_manager.filter(is_current=True).exists():
            last = model._default_manager.order_by('-id').first()
            if last:
                last.is_current = True
                last.save()

    # ---------- main ----------
    def handle(self, *args, **options):
        target_count = options['count']
        only = {s.strip() for s in options['only'].split(',') if s.strip()}

        plan = []
        for model in apps.get_models():
            label = model._meta.label
            if label in SKIP:
                continue
            if only and label not in only:
                continue
            try:
                cnt = model._default_manager.count()
            except Exception:
                continue
            goal = None
            if cnt == 0:
                goal = COUNT_OVERRIDE.get(label, target_count)
            elif label in BUMP:
                goal = max(BUMP[label], target_count) if label in BUMP else None
                goal = BUMP[label]
            if goal is None and label in COUNT_OVERRIDE and cnt < COUNT_OVERRIDE[label]:
                goal = COUNT_OVERRIDE[label]
            if goal is not None and cnt < goal:
                plan.append([model, goal, cnt])

        if not only and 'students.AcademicYear' not in SKIP and not options['dry_run']:
            pass  # academic years handled explicitly below

        if options['dry_run']:
            for model, goal, cnt in plan:
                self.stdout.write(f'  {model._meta.label}: {cnt} -> {goal}')
            self.stdout.write(f'{len(plan)} model(s) would be filled')
            return

        if not only:
            try:
                self.seed_academic_years(target_count)
                self.stdout.write(f'  students.AcademicYear -> {target_count}')
            except Exception as exc:
                self.stdout.write(f'  students.AcademicYear FAILED: {exc}')

        reasons = {}
        attempts = {m._meta.label: 0 for m, _, _ in plan}

        for _pass in range(6):
            for entry in plan:
                model, goal, _ = entry
                label = model._meta.label
                while True:
                    try:
                        cnt = model._default_manager.count()
                    except Exception as exc:
                        reasons[label] = str(exc)[:150]
                        break
                    if cnt >= goal:
                        break
                    i = attempts[label]
                    attempts[label] = i + 1
                    try:
                        self.make_row(model, i)
                    except NeedData as exc:
                        reasons[label] = str(exc)[:150]
                        break
                    except SkipModel as exc:
                        reasons[label] = str(exc)[:150]
                        break
                    except Exception as exc:
                        reasons[label] = f'{type(exc).__name__}: {exc}'[:150]
                        if attempts[label] % 6 == 0:
                            break  # give this pass a rest, retry next pass
            # next pass picks up NeedData models once deps exist

        self.stdout.write('')
        self.stdout.write('SEEDED:')
        for model, goal, start_cnt in plan:
            label = model._meta.label
            end_cnt = model._default_manager.count()
            mark = 'OK ' if end_cnt >= goal else 'LOW'
            self.stdout.write(f'  [{mark}] {label}: {start_cnt} -> {end_cnt} (goal {goal})')
            if end_cnt < goal and label in reasons:
                self.stdout.write(f'         last error: {reasons[label]}')

        still = [m._meta.label for m, g, _ in plan
                 if m._default_manager.count() < g]
        self.stdout.write('')
        if still:
            self.stdout.write(f'{len(still)} model(s) still below goal: '
                              + ', '.join(still))
        else:
            self.stdout.write('All planned models reached their goal.')
