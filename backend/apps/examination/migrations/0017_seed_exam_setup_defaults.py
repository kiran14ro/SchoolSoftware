from django.db import migrations


MARK_METHODS = [
    ('Theory + Practical', 'Theory 75% + Practical 25%', True, 0),
    ('Terminal Weighted', 'Terminal 40% + Final 60%', False, 1),
    ('Best of Two', 'Higher of two exam scores', False, 2),
    ('Weighted Average', 'Custom weighted formula', False, 3),
]

EVALUATION_COMPONENTS = [
    ('Theory', 60, True, 0),
    ('Practical', 20, True, 1),
    ('Project', 10, False, 2),
    ('Internal', 10, False, 3),
    ('Assignment', 0, False, 4),
    ('Presentation', 0, False, 5),
    ('CAS', 0, False, 6),
]

CAS_TITLES = [
    ('Creativity', '🎨'),
    ('Activity', '🏃'),
    ('Service', '🤝'),
    ('Leadership', '👑'),
    ('Discipline', '🎯'),
    ('Participation', '🙋'),
    ('Communication', '🗣️'),
    ('Responsibility', '📋'),
]


def seed(apps, schema_editor):
    MarkDerivationMethod = apps.get_model('examination', 'MarkDerivationMethod')
    EvaluationComponent = apps.get_model('examination', 'EvaluationComponent')
    CASTitle = apps.get_model('examination', 'CASTitle')

    if not MarkDerivationMethod.objects.exists():
        for name, formula, active, order in MARK_METHODS:
            MarkDerivationMethod.objects.create(
                name=name, formula=formula, is_active=active, order=order)

    if not EvaluationComponent.objects.exists():
        for name, weight, active, order in EVALUATION_COMPONENTS:
            EvaluationComponent.objects.create(
                name=name, weight=weight, is_active=active, order=order)

    if not CASTitle.objects.exists():
        for order, (name, icon) in enumerate(CAS_TITLES):
            CASTitle.objects.create(name=name, icon=icon, order=order)


def unseed(apps, schema_editor):
    apps.get_model('examination', 'MarkDerivationMethod').objects.all().delete()
    apps.get_model('examination', 'EvaluationComponent').objects.all().delete()
    apps.get_model('examination', 'CASTitle').objects.all().delete()


class Migration(migrations.Migration):

    dependencies = [
        ('examination', '0016_castitle_evaluationcomponent_markderivationmethod_and_more'),
    ]

    operations = [
        migrations.RunPython(seed, unseed),
    ]
