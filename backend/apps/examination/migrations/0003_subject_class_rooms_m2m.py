from django.db import migrations, models


def merge_duplicates_and_copy_fk(apps, schema_editor):
    Subject = apps.get_model('examination', 'Subject')
    from django.db import connection
    cursor = connection.cursor()

    # Find duplicate names
    cursor.execute("""
        SELECT name, array_agg(id ORDER BY id) as ids, array_agg(class_room_id ORDER BY id) as class_rooms
        FROM subjects
        GROUP BY name
        HAVING count(*) > 1
    """)
    duplicates = cursor.fetchall()

    # Also get subjects with class_room FK values
    cursor.execute("SELECT id, name, class_room_id FROM subjects")
    all_subjects = {r[0]: (r[1], r[2]) for r in cursor.fetchall()}

    # For each duplicate group: keep the first, delete the rest
    # Before deleting, collect all class_room IDs
    for name, ids, cls_rooms in duplicates:
        ids = list(ids)
        cls_rooms = list(cls_rooms)
        keep_id = ids[0]

        # Remove None values from cls_rooms
        cls_rooms = [c for c in cls_rooms if c is not None]

        # Delete duplicate rows (keep first)
        for del_id in ids[1:]:
            Subject.objects.filter(pk=del_id).delete()

        # Add M2M for the kept subject
        subject = Subject.objects.get(pk=keep_id)
        for cls_id in cls_rooms:
            subject.class_rooms.add(cls_id)

    # Handle subjects that were NOT duplicates but still have class_room FK
    cursor.execute("SELECT id, name, class_room_id FROM subjects WHERE class_room_id IS NOT NULL")
    for row in cursor.fetchall():
        subject_id, name, cls_id = row
        subject = Subject.objects.get(pk=subject_id)
        subject.class_rooms.add(cls_id)

    # Now add unique constraint
    # First, handle any remaining name collisions
    cursor.execute("""
        SELECT name, count(*) FROM subjects GROUP BY name HAVING count(*) > 1
    """)
    remaining = cursor.fetchall()
    if remaining:
        # Delete extras that somehow still exist
        for name, cnt in remaining:
            ids = list(Subject.objects.filter(name=name).values_list('id', flat=True))
            for extra_id in ids[1:]:
                # Before deleting, make sure M2M is preserved
                extra = Subject.objects.get(pk=extra_id)
                keep = Subject.objects.get(pk=ids[0])
                for cls in extra.class_rooms.all():
                    keep.class_rooms.add(cls)
                extra.delete()


class Migration(migrations.Migration):

    dependencies = [
        ('examination', '0002_exam_end_date_bs_exam_start_date_bs'),
        ('students', '0004_documentname_faculty_level_program'),
    ]

    operations = [
        migrations.AlterUniqueTogether(
            name='subject',
            unique_together=set(),
        ),
        migrations.AddField(
            model_name='subject',
            name='class_rooms',
            field=models.ManyToManyField(blank=True, related_name='examination_subjects', to='students.classroom'),
        ),
        migrations.RunPython(merge_duplicates_and_copy_fk, migrations.RunPython.noop),
        migrations.AlterField(
            model_name='subject',
            name='name',
            field=models.CharField(max_length=100, unique=True),
        ),
        migrations.RemoveField(
            model_name='subject',
            name='class_room',
        ),
    ]
