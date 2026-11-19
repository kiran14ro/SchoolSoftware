from django.db import migrations, models


def forward(apps, schema_editor):
    Section = apps.get_model('students', 'Section')
    db_alias = schema_editor.connection.alias
    cursor = schema_editor.connection.cursor()
    cursor.execute('SELECT id, class_room_id FROM sections WHERE class_room_id IS NOT NULL')
    rows = cursor.fetchall()
    M2M = apps.get_model('students', 'Section_class_rooms')
    for section_id, class_room_id in rows:
        M2M.objects.create(section_id=section_id, classroom_id=class_room_id)


def backward(apps, schema_editor):
    Section = apps.get_model('students', 'Section')
    db_alias = schema_editor.connection.alias
    for section in Section.objects.using(db_alias).all():
        first = section.class_rooms.first()
        if first:
            cursor = schema_editor.connection.cursor()
            cursor.execute('UPDATE sections SET class_room_id = %s WHERE id = %s', [first.id, section.id])


class Migration(migrations.Migration):

    dependencies = [
        ('students', '0004_documentname_faculty_level_program'),
    ]

    operations = [
        migrations.AlterUniqueTogether(
            name='section',
            unique_together=set(),
        ),
        migrations.AddField(
            model_name='section',
            name='class_rooms',
            field=models.ManyToManyField(blank=True, related_name='sections', to='students.classroom'),
        ),
        migrations.RunPython(forward, backward),
        migrations.RemoveField(
            model_name='section',
            name='class_room',
        ),
    ]
