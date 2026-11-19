"""Add the facility types a school almost always offers, and only those.

Idempotent, and safe to re-run after adding more: rows are matched on code and
left alone once they exist, so a school that has renamed "Canteen Lunch Plan" or
retired "Robotics Club" does not have its wording reset by a deploy.

Deliberately NOT seeded: transport, hostel and library. Those have modules that
own their records, and a facility row pointing at them would be a second place
for the same fact to live - which is how the two eventually disagree.
"""
from decimal import Decimal

from django.core.management.base import BaseCommand
from django.db import transaction

from apps.fees.models import Facility

# (code, name, category, fee?, description, sort)
DEFAULTS = [
    ('MEAL-PLAN', 'Canteen Meal Plan', 'meal', True,
     'Breakfast, lunch and dinner taken in the school canteen. The student\'s own '
     'meals are recorded on the enrolment, not here.', 20),
    ('SPORTS', 'Sports', 'sports', True,
     'Football, volleyball, cricket, taekwondo, athletics. Which sport is the '
     'enrolment\'s detail field.', 30),
    ('ECA', 'Extra-Curricular Activity', 'eca', True,
     'Music, dance, art, debate, quiz and similar. Club membership is an '
     'enrolment; this is the category.', 40),
    ('REMEDIAL', 'Remedial / Extra Class', 'academic_support', True,
     'Extra tuition for a student who needs it. Fee waived for most schools - '
     'clear the fee flag if that is the case.', 50),
    ('COUNSELLING', 'Counselling & Career Guidance', 'academic_support', False,
     'Student counselling, career guidance, psychological support.', 60),
    ('UNIFORM', 'Uniform / Dress', 'welfare', True,
     'School uniform, sports dress, sweater and anything else issued.', 70),
    ('MATERIALS', 'Books & Stationery', 'welfare', True,
     'Books, copies, stationery, ID card, diary.', 80),
    ('TOUR', 'Educational Tour', 'welfare', True,
     'Participation and trip fee for a school trip.', 90),
    ('INSURANCE', 'Student Insurance', 'welfare', True,
     'Insurance policy information and validity.', 100),
]


class Command(BaseCommand):
    help = 'Create the default student facility types (idempotent).'

    @transaction.atomic
    def handle(self, *args, **options):
        created, kept = [], []
        for code, name, category, fee_applicable, description, sort_order in DEFAULTS:
            obj, was_created = Facility.objects.get_or_create(
                code=code,
                defaults={
                    'name': name,
                    'category': category,
                    'is_fee_applicable': fee_applicable,
                    'description': description,
                    'sort_order': sort_order,
                },
            )
            if was_created:
                created.append(code)
            else:
                kept.append(code)

        self.stdout.write(self.style.SUCCESS(
            f'{len(created)} created, {len(kept)} already present.'))
        if created:
            self.stdout.write('  new: ' + ', '.join(created))
        if kept:
            self.stdout.write('  kept: ' + ', '.join(kept))
        self.stdout.write(
            'Transport, Hostel and Library were not seeded - those are owned by '
            'their own modules, not by a facility row.')