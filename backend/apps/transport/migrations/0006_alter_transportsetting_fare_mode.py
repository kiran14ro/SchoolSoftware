from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('transport', '0005_transportsetting_allow_bus_for_hostelers'),
    ]

    operations = [
        # Choices only: no database change, but recorded so makemigrations
        # --check stays clean and the model metadata matches the deployed code.
        migrations.AlterField(
            model_name='transportsetting',
            name='fare_mode',
            field=models.CharField(
                choices=[
                    ('pickup_point', 'Pickup point wise'),
                    ('distance', 'Distance wise (fare slabs)'),
                    ('route', 'Whole route only'),
                    ('fixed', 'Fixed amount per student'),
                ],
                default='pickup_point',
                max_length=20,
            ),
        ),
    ]
