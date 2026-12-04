from django.apps import AppConfig


class SchoolConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'apps.school'
    verbose_name = 'School Setup'

    def ready(self):
        # Registers the pre_save hook that keeps *_bs date mirrors in sync.
        from . import date_mirrors  # noqa: F401
        # Makes every serializer's DateField accept BS and free-form dates.
        from . import date_fields
        date_fields.install()
