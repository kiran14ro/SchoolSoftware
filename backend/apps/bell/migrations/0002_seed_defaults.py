from django.db import migrations


def seed_defaults(apps, schema_editor):
    BellSound = apps.get_model('bell', 'BellSound')
    BellSettings = apps.get_model('bell', 'BellSettings')
    defaults = [
        ('Normal Bell', 'NORMAL', 5),
        ('Period Bell', 'PERIOD', 5),
        ('Break Bell', 'BREAK', 8),
        ('School Start', 'START', 8),
        ('School End', 'END', 10),
        ('Emergency Bell', 'EMERGENCY', 15),
    ]
    for name, stype, dur in defaults:
        BellSound.objects.get_or_create(
            name=name,
            defaults={'sound_type': stype, 'is_default': True, 'is_active': True, 'default_duration': dur},
        )
    BellSettings.objects.get_or_create(pk=1, defaults={
        'is_enabled': True, 'master_volume': 80, 'default_duration': 5,
        'auto_start': True, 'timezone': 'Asia/Kathmandu',
    })


def unseed(apps, schema_editor):
    pass


class Migration(migrations.Migration):
    dependencies = [('bell', '0001_initial')]
    operations = [migrations.RunPython(seed_defaults, unseed)]
