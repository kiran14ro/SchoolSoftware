"""Give every class its own subject list and wire up the setup filters.

The old demo seed attached all subjects to all ten classes (and all exam
types), so the Class Subject screen showed the same seven rows for every
class. This command remaps the existing data with a grade-wise curriculum and
classifies each ClassRoom by faculty / level / programme so the Faculty, Level
and Program filters on that screen actually narrow the class picker.

Safe to run more than once; only M2M links and the three classification
fields on ClassRoom are touched. Marks, routines and invoices are untouched.

Usage:
    python manage.py fix_subject_mappings
    python manage.py fix_subject_mappings --dry-run
"""
from django.core.management.base import BaseCommand

from apps.students.models import ClassRoom, Faculty, Level, Program
from apps.examination.models import ExamType, Subject

# 1-based class numbers that study each subject.
SUBJECT_CLASS_NUMBERS = {
    'nepali': range(1, 11),
    'english': range(1, 11),
    'mathematics': range(1, 11),
    'science': range(3, 11),
    'social': range(4, 11),
    'computer': range(5, 11),
    'opt_math': range(9, 11),
}

# Class order -> (level name, minimum order for programme NEB)
LEVELS = (
    (1, 'Primary (1-5)', 5),
    (2, 'Lower Secondary (6-8)', 8),
    (3, 'Secondary (9-10)', 10),
    (4, 'Higher Secondary (11-12)', 12),
)

NAME_TO_NUMBER = {
    'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5,
    'six': 6, 'seven': 7, 'eight': 8, 'nine': 9, 'ten': 10,
    'eleven': 11, 'twelve': 12,
}


def class_number(classroom):
    if classroom.order and 1 <= classroom.order <= 12:
        return classroom.order
    return NAME_TO_NUMBER.get(classroom.name.strip().lower())


def class_numbers_for_subject(name):
    n = name.lower().strip()
    # Check the elective first so "Opt Math" is not read as "Mathematics".
    if 'opt' in n and 'math' in n:
        return SUBJECT_CLASS_NUMBERS['opt_math']
    for key, numbers in SUBJECT_CLASS_NUMBERS.items():
        if key == 'opt_math':
            continue
        if key in n:
            return numbers
    return None  # Unknown subject: leave its mapping alone.


class Command(BaseCommand):
    help = 'Remap subjects per class and classify classes for the setup filters.'

    def add_arguments(self, parser):
        parser.add_argument('--dry-run', action='store_true',
                            help='Print what would change without saving.')

    def handle(self, *args, **options):
        dry = options['dry_run']
        if dry:
            self.stdout.write(self.style.WARNING('DRY RUN - nothing will be saved.'))

        school, _ = Faculty.objects.get_or_create(name='School')
        neb, _ = Program.objects.get_or_create(name='NEB')
        levels = {}
        for _num, name, _max in LEVELS:
            levels[name], _ = Level.objects.get_or_create(name=name)

        # ---------------------------------------------------------------- classes
        class_changes = 0
        for room in ClassRoom.objects.all().order_by('order', 'name'):
            order = class_number(room)
            level = next((levels[name] for _n, name, _m in LEVELS
                          if order is not None and order <= _m), None)
            program = neb if order is not None and order >= 9 else None
            values = {'faculty': school, 'level': level, 'program': program}
            changed = any(getattr(room, key) != value for key, value in values.items())
            if changed:
                class_changes += 1
                self.stdout.write(
                    f'  class {room.name}: faculty={school.name} '
                    f'level={level.name if level else "-"} '
                    f'program={program.name if program else "-"}'
                )
                if not dry:
                    for key, value in values.items():
                        setattr(room, key, value)
                    room.save(update_fields=['faculty', 'level', 'program'])

        # --------------------------------------------------------------- subjects
        rooms = list(ClassRoom.objects.all())
        rooms_by_number = {}
        for room in rooms:
            number = class_number(room)
            if number is not None:
                rooms_by_number.setdefault(number, room)

        subject_changes = 0
        for subject in Subject.objects.select_related('academic_year').all().order_by('name'):
            numbers = class_numbers_for_subject(subject.name)
            if numbers is None:
                self.stdout.write(self.style.WARNING(
                    f'  subject "{subject.name}": unknown name, mapping left as-is'))
                continue

            wanted = [rooms_by_number[n] for n in sorted(numbers) if n in rooms_by_number]
            current = list(subject.class_rooms.all())
            if set(r.id for r in current) != set(r.id for r in wanted):
                subject_changes += 1
                self.stdout.write(
                    f'  subject "{subject.name}": '
                    f'{[r.name for r in current]} -> {[r.name for r in wanted]}'
                )
                if not dry:
                    subject.class_rooms.set(wanted)

            # Only fill exam types when the subject has none, so a deliberate
            # "this subject is only for the Final exam" setup is preserved.
            if not subject.exam_types.exists():
                exam_types = list(ExamType.objects.filter(academic_year=subject.academic_year))
                if exam_types:
                    subject_changes += 1
                    self.stdout.write(
                        f'  subject "{subject.name}": assigned '
                        f'{[e.name for e in exam_types]}'
                    )
                    if not dry:
                        subject.exam_types.set(exam_types)

        self.stdout.write(self.style.SUCCESS(
            f'{"Would update" if dry else "Updated"} {class_changes} class(es) and '
            f'{subject_changes} subject mapping(s).'
        ))
