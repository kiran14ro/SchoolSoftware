from django.db import migrations

# The threshold used to mean "minutes after the start time before a mark counts
# as late" and now means "the time the school day starts, in minutes after
# midnight" (480 = 08:00). Migration 0013 changed the field default but, as
# AlterField does, left the value already sitting in the table alone - so a
# settings row written before the change kept a stale 10, and every check-in
# after 00:10 was counted as hours late.
#
# The two meanings cannot be told apart perfectly, but they do not overlap where
# it matters: a grace period small enough to be useful is under an hour, while
# any real start time on a 24-hour clock is at least 60. Anything at or below
# 60 is therefore a leftover grace period and gets restored to the 08:00
# default. A school that genuinely opens before 01:00 can set it back in the UI.
LEGACY_GRACE_CEILING = 60
DEFAULT_START_MINUTES = 8 * 60


def restore_clock_threshold(apps, schema_editor):
    HRSetting = apps.get_model('hr', 'HRSetting')
    HRSetting.objects.filter(
        late_threshold_minutes__lte=LEGACY_GRACE_CEILING
    ).update(late_threshold_minutes=DEFAULT_START_MINUTES)


def note_clock_threshold(apps, schema_editor):
    # Reversing would put the old meaning back on today's data, which is worse
    # than leaving the corrected value in place. This is a one-way repair.
    pass


class Migration(migrations.Migration):

    dependencies = [
        ('hr', '0014_hrsetting_require_deduction_approval_and_more'),
    ]

    operations = [
        migrations.RunPython(restore_clock_threshold, note_clock_threshold),
    ]
