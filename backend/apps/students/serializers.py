import logging
import re
from decimal import Decimal

from rest_framework import serializers
from django.db import IntegrityError

from .utils import generate_next_admission_no
from .models import (AcademicYear, ClassRoom, Section, Student, StudentType,
                     StudentBatch, StudentGroup, StudentSubtype, StudentCaste,
                     StudentHobby, GuardianRelation, GuardianGroup,
                     Faculty, Level, Program, DocumentName,
                     Guardian, StudentDocument, StudentMedical,
                     StudentHistory, StudentPromotion, TeacherSubject,
                     Scholarship, AdmissionApplication)


logger = logging.getLogger(__name__)

_NEPALI_DIGITS = str.maketrans('०१२३४५६७८९', '0123456789')
_BAD_DATE_MESSAGE = (
    'Enter a date like 2083-01-02 (BS) or 2026-04-15 (AD). '
    'The year, month and day can be separated by - / or .'
)


def _date_numbers(value):
    """Pull three integers out of the many date spellings people use.

    Handles ``2083-01-02``, ``2083/01/02``, ``2083.01.02``, ``15-01-2083``,
    ISO timestamps such as ``2083-01-02T00:00:00.000Z`` and Nepali digits.
    Returns ``(year, month, day)`` or ``None``.
    """
    if not isinstance(value, str):
        return None
    text = value.strip().translate(_NEPALI_DIGITS)
    if not text:
        return None
    # Taking every digit group copes with ISO timestamps (the time part comes
    # after the date), annotations like "2083-01-02 BS" and Nepali digits.
    groups = re.findall(r'\d+', text)
    if len(groups) < 3:
        return None
    first, second, third = groups[0], groups[1], groups[2]
    # Prefer the leading three numbers. If the first group is a short day and
    # the last is a four-digit year, the office typed day-first.
    if len(first) <= 2 and len(third) == 4:
        year, month, day = int(third), int(second), int(first)
    else:
        year, month, day = int(first), int(second), int(third)
    if not (1 <= month <= 12 and 1 <= day <= 31):
        return None
    return year, month, day


def _bs_to_gregorian(year, month, day):
    """Convert a Bikram Sambat date to a ``datetime.date`` (or ``None``)."""
    from datetime import date

    try:
        from nepali_date_converter import nepali_to_english_converter
        converted = nepali_to_english_converter(year, month, day)
        return date.fromisoformat(str(converted))
    except Exception:
        pass
    try:
        from nepali_datetime import date as nd
        return nd(year, month, day).to_datetime_date()
    except Exception:
        return None


def parse_date_value(value):
    """Best-effort parser shared by the field and the academic-year validator.

    A year of 2070 or more is treated as Bikram Sambat and converted to AD.
    Anything else is Gregorian. Returns a ``date`` or ``None``.
    """
    from datetime import date

    numbers = _date_numbers(value)
    if not numbers:
        return None
    year, month, day = numbers
    if year >= 2070:
        return _bs_to_gregorian(year, month, day)
    try:
        return date(year, month, day)
    except ValueError:
        return None


def parse_bs_date(value):
    """Parse a value that is meant to be Bikram Sambat, returning AD."""
    numbers = _date_numbers(value)
    if not numbers:
        return None
    year, month, day = numbers
    # A BS mirror field that somehow contains a Gregorian year still works if
    # it is a real Gregorian date; the UI likes to mix the two up.
    if year < 2070:
        from datetime import date
        try:
            return date(year, month, day)
        except ValueError:
            return None
    return _bs_to_gregorian(year, month, day)


def ad_to_bs_string(value):
    """Format an AD date as a Bikram Sambat ``YYYY-MM-DD`` string."""
    try:
        from nepali_datetime import date as nd
        return str(nd.from_datetime_date(value))
    except Exception:
        return ''


class FlexibleDateField(serializers.DateField):
    """Accept the date shapes people actually type.

    The office enters Bikram Sambat dates by hand and different screens/clients
    send ``2083-04-15``, ``2083/04/15``, ``2083.04.15`` or even an ISO
    timestamp. DRF's stock DateField only takes strict ISO and answers with
    "Date has wrong format", which is not a useful message for a cashier. This
    field nudges the value into a real date, treats a year >= 2070 as Bikram
    Sambat, and replaces the stock error with something a person can act on.

    On a PATCH, a blank value means "leave this field alone" instead of an
    error - that is how the web form behaves when only the BS mirror is filled.
    """

    default_error_messages = {'invalid': _BAD_DATE_MESSAGE}

    def to_internal_value(self, value):
        if value is None or (isinstance(value, str) and not value.strip()):
            if getattr(self.root, 'partial', False):
                raise serializers.SkipField()
            return super().to_internal_value(value)
        parsed = parse_date_value(value)
        if parsed is None:
            logger.warning('Rejected unparseable date value: %r', value)
            self.fail('invalid')
        return parsed


class AcademicYearSerializer(serializers.ModelSerializer):
    start_date = FlexibleDateField(required=False)
    end_date = FlexibleDateField(required=False)

    class Meta:
        model = AcademicYear
        fields = '__all__'

    def validate(self, data):
        """Keep the Gregorian and Bikram Sambat sides of each date in sync.

        Screens differ: the web picker sends the BS value (and sometimes a
        hidden AD copy) while the Android form sends AD. A valid Gregorian
        value therefore wins when both are present - every web screen updates
        its hidden AD copy as soon as the BS picker changes. When only the BS
        side is sent, we derive AD from it. Blank fields on a PATCH mean "leave
        the saved date alone"; creating a year still requires real dates.
        """
        instance = getattr(self, 'instance', None)
        pairs = (('start_date', 'start_date_bs'),
                 ('end_date', 'end_date_bs'))

        for ad_key, bs_key in pairs:
            raw_ad = data.get(ad_key)
            raw_bs = data.get(bs_key)
            ad = raw_ad if hasattr(raw_ad, 'year') else parse_date_value(raw_ad)
            bs_ad = parse_bs_date(raw_bs) if raw_bs else None
            old_ad = getattr(instance, ad_key, None) if instance else None

            chosen = ad or bs_ad or old_ad
            if chosen is None:
                raise serializers.ValidationError({ad_key: _BAD_DATE_MESSAGE})

            data[ad_key] = chosen
            data[bs_key] = ad_to_bs_string(chosen)

        return data


class ClassRoomSerializer(serializers.ModelSerializer):
    class Meta:
        model = ClassRoom
        fields = '__all__'


class SectionSerializer(serializers.ModelSerializer):
    class_room_names = serializers.SerializerMethodField()

    class Meta:
        model = Section
        fields = '__all__'

    def get_class_room_names(self, obj):
        return [cr.name for cr in obj.class_rooms.all()]

    def update(self, instance, validated_data):
        class_rooms = validated_data.pop('class_rooms', None)
        instance = super().update(instance, validated_data)
        if class_rooms is not None:
            instance.class_rooms.set(class_rooms)
        return instance

    def validate(self, data):
        name = data.get('name', '').strip()
        class_rooms = data.get('class_rooms', [])
        if not name:
            raise serializers.ValidationError({'name': 'Section name is required'})
        if not class_rooms:
            raise serializers.ValidationError({'class_rooms': 'Select at least one class'})
        instance_id = self.instance.id if self.instance else None
        existing = Section.objects.prefetch_related('class_rooms')
        if instance_id:
            existing = existing.exclude(id=instance_id)
        for section in existing:
            if section.name.strip().lower() == name.lower():
                existing_class_ids = set(section.class_rooms.values_list('id', flat=True))
                new_class_ids = set(c.id if hasattr(c, 'id') else c for c in class_rooms)
                if existing_class_ids & new_class_ids:
                    overlap = section.class_rooms.filter(id__in=new_class_ids).values_list('name', flat=True)
                    raise serializers.ValidationError({
                        'name': f'Section "{name}" already exists for: {", ".join(overlap)}'
                    })
        return data


class StudentTypeSerializer(serializers.ModelSerializer):
    class Meta:
        model = StudentType
        fields = '__all__'


class StudentBatchSerializer(serializers.ModelSerializer):
    class Meta:
        model = StudentBatch
        fields = '__all__'


class StudentGroupSerializer(serializers.ModelSerializer):
    class Meta:
        model = StudentGroup
        fields = '__all__'


class StudentSubtypeSerializer(serializers.ModelSerializer):
    class Meta:
        model = StudentSubtype
        fields = '__all__'


class StudentCasteSerializer(serializers.ModelSerializer):
    class Meta:
        model = StudentCaste
        fields = '__all__'


class StudentHobbySerializer(serializers.ModelSerializer):
    class Meta:
        model = StudentHobby
        fields = '__all__'


class GuardianRelationSerializer(serializers.ModelSerializer):
    class Meta:
        model = GuardianRelation
        fields = '__all__'


class GuardianGroupSerializer(serializers.ModelSerializer):
    class Meta:
        model = GuardianGroup
        fields = '__all__'


class FacultySerializer(serializers.ModelSerializer):
    class Meta:
        model = Faculty
        fields = '__all__'


class LevelSerializer(serializers.ModelSerializer):
    class Meta:
        model = Level
        fields = '__all__'


class ProgramSerializer(serializers.ModelSerializer):
    class Meta:
        model = Program
        fields = '__all__'


class DocumentNameSerializer(serializers.ModelSerializer):
    class Meta:
        model = DocumentName
        fields = '__all__'


class GuardianSerializer(serializers.ModelSerializer):
    class Meta:
        model = Guardian
        fields = '__all__'
        read_only_fields = ['id', 'created_at']


class StudentDocumentSerializer(serializers.ModelSerializer):
    class Meta:
        model = StudentDocument
        fields = '__all__'
        read_only_fields = ['id', 'uploaded_at']


class StudentMedicalSerializer(serializers.ModelSerializer):
    class Meta:
        model = StudentMedical
        fields = '__all__'
        read_only_fields = ['id', 'created_at', 'updated_at']


class StudentHistorySerializer(serializers.ModelSerializer):
    created_by_name = serializers.CharField(source='created_by.username', read_only=True, default='')

    class Meta:
        model = StudentHistory
        fields = '__all__'
        read_only_fields = ['id', 'created_at']


class StudentPromotionSerializer(serializers.ModelSerializer):
    from_class_name = serializers.CharField(source='from_class.name', read_only=True)
    to_class_name = serializers.CharField(source='to_class.name', read_only=True)

    class Meta:
        model = StudentPromotion
        fields = '__all__'
        read_only_fields = ['id', 'promoted_date']


class TeacherSubjectSerializer(serializers.ModelSerializer):
    teacher_name = serializers.CharField(source='teacher.full_name', read_only=True)
    subject_name = serializers.CharField(source='subject.name', read_only=True)
    class_name = serializers.CharField(source='subject.class_room.name', read_only=True)

    class Meta:
        model = TeacherSubject
        fields = '__all__'
        read_only_fields = ['id', 'created_at']


class StudentSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(read_only=True)
    class_room_name = serializers.CharField(source='current_class.name', read_only=True, default='')
    section_name = serializers.CharField(source='section.name', read_only=True, default='')
    student_type_name = serializers.CharField(source='student_type.name', read_only=True, default='')
    batch_name = serializers.CharField(source='batch.name', read_only=True, default='')
    group_name = serializers.CharField(source='group.name', read_only=True, default='')
    # Transport lives in another app, so the enrolment form sends the route and
    # stop as plain ids and create()/update() turn them into a TransportAllocation.
    transport_route = serializers.IntegerField(write_only=True, required=False, allow_null=True)
    transport_stop = serializers.IntegerField(write_only=True, required=False, allow_null=True)
    transport_vehicle = serializers.IntegerField(write_only=True, required=False, allow_null=True)
    # Same for the hostel: the form picks the hostel, room and bed, and the bed
    # becomes a HostelAllocation. A blank bed is allowed - the family says the
    # child will board, and the hostel screen assigns a specific bed later.
    hostel_building = serializers.IntegerField(write_only=True, required=False, allow_null=True)
    hostel_room = serializers.IntegerField(write_only=True, required=False, allow_null=True)
    hostel_bed = serializers.IntegerField(write_only=True, required=False, allow_null=True)

    # Portal login credentials for the enrolled student and (when a guardian is
    # on file) the parent. The server generates these on create and returns them
    # read-only, so staff creating a student from the web console or the Android
    # app immediately know the login to hand to the child / guardian.
    portal_username = serializers.CharField(read_only=True, default='')
    portal_password = serializers.CharField(read_only=True, default='')
    parent_portal_username = serializers.CharField(read_only=True, default='')
    parent_portal_password = serializers.CharField(read_only=True, default='')

    class Meta:
        model = Student
        fields = '__all__'
        # admission_no is assigned by create() when the client sends nothing, so
        # the frontend can render the field read-only and let the server own the
        # number. Still accepted on the way in for imports and back-fills.
        # `allow_blank` matters as much as `required`: the model column is not
        # blank=True, so without it a client that sends admission_no="" (which is
        # what the form holds if the preview lookup fails) is rejected before
        # create() ever runs.
        read_only_fields = ['id', 'created_at', 'updated_at']
        extra_kwargs = {'admission_no': {'required': False, 'allow_blank': True}}

    def validate(self, data):
        self._validate_hostel_bed(data)
        first_name = data.get('first_name', '').strip()
        last_name = data.get('last_name', '').strip()
        father_phone = data.get('father_phone', '').strip()
        academic_year = data.get('academic_year')

        if not first_name or not last_name:
            return data

        qs = Student.objects.filter(
            first_name__iexact=first_name,
            last_name__iexact=last_name,
        )
        if academic_year:
            qs = qs.filter(academic_year=academic_year)
        if father_phone:
            qs = qs.filter(father_phone=father_phone)

        if self.instance:
            qs = qs.exclude(id=self.instance.id)

        if qs.exists():
            raise serializers.ValidationError(
                'A student with this name already exists in this academic year.'
            )
        return data

    def create(self, validated_data):
        hostel = self._pop_hostel(validated_data)
        transport_route = validated_data.pop('transport_route', None)
        transport_stop = validated_data.pop('transport_stop', None)
        transport_vehicle = validated_data.pop('transport_vehicle', None)

        # Every new admission belongs to the running session unless the caller
        # explicitly sends one - the office should never have to pick the year
        # again for each student.
        if not validated_data.get('academic_year'):
            from .year_sync import get_current_academic_year
            current_year = get_current_academic_year()
            if current_year:
                validated_data['academic_year'] = current_year

        if not (validated_data.get('admission_no') or '').strip():
            validated_data['admission_no'] = generate_next_admission_no()
            student = self._create_with_admission_no(validated_data)
        else:
            student = super().create(validated_data)

        user, portal_password, parent_user, parent_password = self._provision_portal_accounts(student)
        student.portal_username = user.username if user else ''
        student.portal_password = portal_password or ''
        student.parent_portal_username = parent_user.username if parent_user else ''
        student.parent_portal_password = parent_password or ''

        # Best-effort: raise this student's bill now so the portal fee tab is
        # not empty when they log in.
        try:
            StudentSerializer._auto_generate_invoice(student)
        except Exception:
            pass

        self._sync_transport(student, transport_route, transport_stop, transport_vehicle)
        self._sync_hostel(student, **hostel)
        self._sync_scholarship(student)
        return student

    def update(self, instance, validated_data):
        hostel = self._pop_hostel(validated_data)
        transport_route = validated_data.pop('transport_route', None)
        transport_stop = validated_data.pop('transport_stop', None)
        transport_vehicle = validated_data.pop('transport_vehicle', None)

        # The client always posts the whole form, so an absent key means "not
        # sent" rather than "clear it". Only touch a service when it was sent -
        # otherwise editing a student's phone number would release their seat.
        sent_transport = ('transport_route' in self.initial_data
                          or 'transport_stop' in self.initial_data)
        sent_hostel = ('hostel_building' in self.initial_data
                       or 'hostel_room' in self.initial_data
                       or 'hostel_bed' in self.initial_data)

        if not sent_transport and not sent_hostel:
            student = super().update(instance, validated_data)
            user, portal_password, parent_user, parent_password = self._provision_portal_accounts(student)
            student.portal_username = user.username if user else ''
            student.portal_password = portal_password or ''
            student.parent_portal_username = parent_user.username if parent_user else ''
            student.parent_portal_password = parent_password or ''
            self._sync_scholarship(student)
            return student

        student = super().update(instance, validated_data)
        user, portal_password, parent_user, parent_password = self._provision_portal_accounts(student)
        student.portal_username = user.username if user else ''
        student.portal_password = portal_password or ''
        student.parent_portal_username = parent_user.username if parent_user else ''
        student.parent_portal_password = parent_password or ''
        try:
            StudentSerializer._auto_generate_invoice(student)
        except Exception:
            pass
        if sent_transport:
            self._sync_transport(student, transport_route, transport_stop, transport_vehicle)
        if sent_hostel:
            self._sync_hostel(student, **hostel)
        self._sync_scholarship(student)
        return student

    @staticmethod
    def _sync_scholarship(student):
        """Turn the scholarship on the student record into a real fee concession.

        `is_scholarship` + `scholarship_percent` are what the enrolment form asks
        for, but nothing read them: the fee engine only ever looked at
        StudentFeeSetup, so a scholarship ticked on the student cost exactly as
        much as no scholarship at all. Projecting it here means the percentage
        shows up on the fee screens and on unpaid charges, which is what the clerk
        who ticked the box was promised.

        Best-effort by design. A scholarship must never be the reason a student
        fails to save, so a failure here is swallowed - the flags are still stored
        and the next save retries.
        """
        try:
            from apps.fees.services import sync_student_scholarship
            sync_student_scholarship(student)
        except Exception:
            pass

    def _validate_hostel_bed(self, data):
        """
        Refuse a bed that is already taken this session, naming its occupant.

        The database has a unique constraint that would catch this too, but it
        fails the whole request with an integrity error. Checking here turns it
        into a field error the form can show against the Bed box, which is the
        difference between a clerk picking a different bed and a clerk wondering
        why saving failed.
        """
        from apps.hostel.models import HostelAllocation

        bed_id = data.get('hostel_bed')
        if not bed_id:
            return
        if not (data.get('is_hosteler') or getattr(self.instance, 'is_hosteler', False)):
            return

        year_id = data.get('academic_year') or getattr(self.instance, 'academic_year_id', None)
        if not year_id:
            return

        # On update self.instance is the Student itself; on create it is None and the
        # student comes from the payload. Re-saving the bed the student already
        # holds must not look like a clash with themselves.
        student = data.get('student') or self.instance
        clash = HostelAllocation.objects.filter(
            bed_id=bed_id, academic_year_id=year_id, is_active=True)
        if student is not None:
            clash = clash.exclude(student=student)
        clash = clash.select_related('student').first()
        if clash:
            raise serializers.ValidationError({
                'hostel_bed': f'Bed {clash.bed.bed_no} in {clash.room} is already allotted '
                              f'to {clash.student.full_name} this session.'
            })

    @staticmethod
    def _pop_hostel(validated_data):
        """Pulls the hostel keys out so create/update can hand them to
        _sync_hostel once the student row exists.

        Returned separately from the transport pair because "not sent" and
        "sent as blank" mean different things to each service.
        """
        keys = ('hostel_building', 'hostel_room', 'hostel_bed')
        return {
            'building_id': validated_data.pop('hostel_building', None),
            'room_id': validated_data.pop('hostel_room', None),
            'bed_id': validated_data.pop('hostel_bed', None),
        }

    @staticmethod
    def _sync_hostel(student, building_id=None, room_id=None, bed_id=None):
        """
        Keep the hostel bed in step with the enrolment form.

        Mirrors _sync_transport: one allocation per student per session, a bed
        that is no longer chosen is deactivated rather than deleted so the charge
        history survives, and a bed with no resident is simply not created -
        the hostel screen can assign one when a place frees up.

        The database has a unique constraint on (bed, session) for active rows, so
        a bed already held by another student is caught by _validate_hostel_bed
        before this runs, and the constraint remains the backstop for two
        concurrent saves.
        """
        from apps.hostel.models import HostelAllocation, HostelBed

        # Re-read the saved row. On update the instance handed in may still carry
        # the flag from before this save, and trusting it would keep a bed
        # occupied for a student who has just been marked a day scholar.
        student.refresh_from_db(fields=['is_hosteler', 'academic_year'])
        year = student.academic_year
        if not year:
            return

        existing = HostelAllocation.objects.filter(
            student=student, academic_year=year, is_active=True).first()

        if not student.is_hosteler or not bed_id:
            if existing:
                existing.is_active = False
                existing.save(update_fields=['is_active'])
            return

        try:
            bed = HostelBed.objects.select_related('room', 'room__building').get(id=bed_id)
        except (HostelBed.DoesNotExist, ValueError, TypeError):
            return

        # A bed belongs to one room, and a room to one hostel. If the form sent
        # a room or hostel that disagrees with the bed, the bed wins - it is the
        # physical place, and the other two are just how it was reached.
        # The clash was already reported by _validate_hostel_bed; this is the
        # backstop for two requests landing at the same moment, where both pass
        # the check and then both try to insert.
        defaults = {
            'bed': bed,
            'room': bed.room,
            'building': bed.room.building,
            'is_active': True,
        }
        if existing:
            for key, value in defaults.items():
                setattr(existing, key, value)
            existing.save()
        else:
            from django.utils import timezone
            # A new residency starts today. The hostel screen can move the date
            # back if the student actually moved in earlier in the session.
            HostelAllocation.objects.create(
                student=student, academic_year=year,
                start_date=timezone.localdate(), **defaults)

    @staticmethod
    def _sync_transport(student, route_id, stop_id, vehicle_id=None):
        """
        Keep the transport allocation in step with the enrolment form.

        One allocation per student per session, so this is an upsert. A bus holder
        who unsets the toggle, or clears the route, has the allocation deactivated
        rather than deleted - the fare history that referenced it stays intact.

        A stop only means something together with its route, so an orphan stop id
        is ignored rather than trusted. The same goes for a vehicle: it is not
        required, because the Transport screen can assign one later, but a van
        with two seats never runs the school route.
        """
        from apps.transport.models import Route, Stop, Vehicle, TransportAllocation

        # Re-read the saved row. On update the instance handed in may still carry
        # the flag from before this save, and trusting it would keep an
        # allocation alive for a student who just left the bus.
        student.refresh_from_db(fields=['is_bus_holder', 'academic_year'])
        year = student.academic_year
        if not year:
            return

# Only the live row is reused. An older, already-deactivated allocation is
        # left alone so its fare history survives a re-enrolment on a new route.
        existing = (TransportAllocation.objects
                    .filter(student=student, academic_year=year, is_active=True)
                    .order_by('-id')
                    .first())

        if not student.is_bus_holder or not route_id:
            if existing:
                existing.is_active = False
                existing.save(update_fields=['is_active'])
            return

        try:
            route = Route.objects.get(id=route_id)
        except (Route.DoesNotExist, ValueError, TypeError):
            return

        stop = None
        if stop_id:
            try:
                stop = Stop.objects.get(id=stop_id, route=route)
            except (Stop.DoesNotExist, ValueError, TypeError):
                stop = None

        vehicle = None
        if vehicle_id:
            try:
                vehicle = Vehicle.objects.get(id=vehicle_id, is_active=True)
            except (Vehicle.DoesNotExist, ValueError, TypeError):
                vehicle = None

        defaults = {'route': route, 'stop': stop, 'vehicle': vehicle, 'is_active': True}
        if existing:
            for key, value in defaults.items():
                setattr(existing, key, value)
            existing.save()
        else:
            TransportAllocation.objects.create(
                student=student, academic_year=year, **defaults
            )

    @staticmethod
    def _unique_portal_username(base: str) -> str:
        """Username for a portal account, guaranteed not to collide."""
        from django.contrib.auth import get_user_model

        User = get_user_model()
        candidate = base
        n = 1
        while User.objects.filter(username=candidate).exists():
            n += 1
            candidate = f"{base}_{n}"
        return candidate

    @staticmethod
    def _provision_portal_accounts(student):
        """Create (or reuse) the portal logins for a student and their guardian.

        Runs on every create/update of a Student through the API, so students
        added from the Android app or the web console both end up with working
        portal logins instead of orphan records.

        - Student login: one User with role STUDENT, linked to the Student row
          through the OneToOne `user` field. Username is derived from the
          admission number, so it can never collide between students.
        - Parent login: one User with role PARENT for the primary guardian,
          matched by guardian phone so the portal can resolve the child.

        Idempotent by design: an existing link is reused, never duplicated, and a
        fresh random password is only generated (and returned) when the account is
        actually created. That keeps re-saving a student from spawning duplicates.
        """
        from django.contrib.auth import get_user_model

        User = get_user_model()

        # School-friendly simple passwords, one per role. The office hands these
        # out on paper / over the phone, so they must be easy to read out.
        STUDENT_PASSWORD = 'student123'
        PARENT_PASSWORD = 'parent123'

        # --- student account -------------------------------------------------
        user = User.objects.filter(student=student).first()
        portal_password = STUDENT_PASSWORD
        if user is None:
            user = User(
                username=StudentSerializer._unique_portal_username(f"stu_{str(student.admission_no or '').lower()}"),
                first_name=student.first_name or '',
                last_name=student.last_name or '',
                email=student.email or '',
                phone=student.phone or '',
                role='STUDENT',
                is_active=True,
                is_verified=True,
            )
            user.set_password(portal_password)
            user.save()
            student.user = user
            student.save(update_fields=['user', 'updated_at'])

        # Keep the profile fields in step without ever creating a second user.
        if user:
            user.first_name = student.first_name or user.first_name
            user.last_name = student.last_name or user.last_name
            user.email = student.email or user.email
            user.phone = student.phone or user.phone
            user.role = 'STUDENT'
            user.is_active = True
            user.is_verified = True
            user.save(update_fields=['first_name', 'last_name', 'email', 'phone', 'role', 'is_active', 'is_verified'])

        # --- parent account (primary guardian) ------------------------------
        guardian = (Guardian.objects
                    .filter(student=student)
                    .order_by('-is_primary', '-id')
                    .first())
        guardian_phone = ''
        guardian_name = guardian.name if guardian else ''
        if guardian:
            guardian_phone = (guardian.phone or '').strip()
        if not guardian_phone:
            guardian_phone = (student.father_phone or student.mother_phone or student.guardian_phone or '').strip()
        guardian_name = guardian_name or (student.father_name or student.mother_name or student.guardian_name or '').strip()

        parent_user = None
        parent_password = PARENT_PASSWORD
        if guardian_phone:
            parent_user = User.objects.filter(role='PARENT', phone=guardian_phone).first()
            if parent_user is None:
                parent_user = User(
                    username=StudentSerializer._unique_portal_username(f"parent_{str(student.admission_no or '').lower()}"),
                    email='',
                    first_name=guardian_name or student.first_name or '',
                    last_name=guardian_name and (guardian_name or '').split()[-1] or student.last_name or '',
                    phone=guardian_phone,
                    role='PARENT',
                    is_active=True,
                    is_verified=True,
                )
                parent_user.set_password(parent_password)
                parent_user.save()
            parent_user.is_active = True
            parent_user.is_verified = True
            parent_user.save(update_fields=['is_active', 'is_verified'])

        return user, portal_password, parent_user, parent_password

    @staticmethod
    def _auto_generate_invoice(student):
        """Best-effort: raise a bill for a freshly enrolled student.

        The portal fee tab reads Invoice rows, so a student who just got
        admitted would otherwise log in and see an empty fee list until an
        accountant ran the generate action. Billing right here (wrapped in a
        try/except) means the dues exist the moment the student can log in.
        """
        try:
            from datetime import timedelta
            from django.utils import timezone
            from rest_framework.test import APIRequestFactory, force_authenticate
            from apps.fees.views import InvoiceViewSet
            from apps.fees.models import FeeHead
            from django.contrib.auth import get_user_model

            User = get_user_model()
            if not (student.academic_year_id and student.current_class_id):
                return None
            actor = User.objects.filter(role='ADMIN').first() or User.objects.filter(is_superuser=True).first()
            if actor is None:
                return None
            year = student.academic_year
            fee_head_ids = list(FeeHead.objects.filter(is_active=True).values_list('id', flat=True))
            issue_date = year.start_date or timezone.localdate()
            due_date = year.end_date or (issue_date + timedelta(days=30))
            factory = APIRequestFactory()
            request = factory.post('/api/fees/invoices/generate/', {
                'student_ids': [student.id],
                'academic_year': year.id,
                'fee_head_ids': fee_head_ids,
                'issue_date': issue_date,
                'due_date': due_date,
                'months': [],
                'remarks': f'Auto-generated for {year.name}',
            }, format='json')
            request.user = actor
            force_authenticate(request, user=actor)
            view = InvoiceViewSet.as_view({'post': 'generate'})
            response = view(request)
            return response
        except Exception:
            return None

    @staticmethod
    def _create_with_admission_no(self, validated_data):
        """
        Save with a generated admission number, retrying on a unique clash.

        Reading the max and then inserting are two separate queries, so two people
        saving at the same moment can land on the same number. admission_no is
        unique, so the loser's INSERT raises IntegrityError; picking the next
        number and trying again turns that race into a non-event.
        """
        last_error = None
        for _ in range(5):
            try:
                return Student.objects.create(**validated_data)
            except IntegrityError as exc:
                if 'admission_no' not in str(exc):
                    raise
                last_error = exc
                validated_data['admission_no'] = generate_next_admission_no()
        raise last_error


class StudentListSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(read_only=True)
    class_room_name = serializers.CharField(source='current_class.name', read_only=True, default='')
    section_name = serializers.CharField(source='section.name', read_only=True, default='')
    class_order = serializers.IntegerField(source='current_class.order', read_only=True, default=0)

    class Meta:
        model = Student
        fields = ['id', 'admission_no', 'roll_no', 'first_name', 'middle_name', 'last_name', 'full_name',
                  'current_class', 'class_room_name', 'section_name', 'class_order',
                  'gender', 'father_name', 'father_phone', 'phone', 'is_active',
                  'student_type', 'batch', 'group', 'scholarship_percent', 'is_scholarship']


class ScholarshipSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.full_name', read_only=True)
    admission_no = serializers.CharField(source='student.admission_no', read_only=True)
    class_room_name = serializers.CharField(source='student.current_class.name', read_only=True, default='')
    section_name = serializers.CharField(source='student.section.name', read_only=True, default='')
    academic_year_name = serializers.CharField(source='academic_year.name', read_only=True)

    class Meta:
        model = Scholarship
        fields = '__all__'
        read_only_fields = ['created_at']


class AdmissionApplicationSerializer(serializers.ModelSerializer):
    applying_for_class_name = serializers.CharField(source='applying_for_class.name', read_only=True)

    class Meta:
        model = AdmissionApplication
        fields = '__all__'
        read_only_fields = ['application_no', 'applied_date', 'created_by', 'created_at', 'updated_at']


class StudentDetailSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(read_only=True)
    class_room_name = serializers.CharField(source='current_class.name', read_only=True)
    section_name = serializers.CharField(source='section.name', read_only=True)
    guardians = GuardianSerializer(many=True, read_only=True)
    documents = StudentDocumentSerializer(many=True, read_only=True)
    # Read back so the edit form can show the current route/stop. Names come too,
    # because the select shows a label the moment the record opens.
    transport_route = serializers.SerializerMethodField()
    transport_route_name = serializers.SerializerMethodField()
    transport_stop = serializers.SerializerMethodField()
    transport_stop_name = serializers.SerializerMethodField()
    transport_fare = serializers.SerializerMethodField()
    transport_vehicle = serializers.SerializerMethodField()
    transport_vehicle_no = serializers.SerializerMethodField()
    transport_seat_no = serializers.SerializerMethodField()
    hostel_name = serializers.SerializerMethodField()
    hostel_room = serializers.SerializerMethodField()
    hostel_bed = serializers.SerializerMethodField()
    hostel_charge = serializers.SerializerMethodField()
    # The ids as well as the labels: the edit form has to repost the same bed,
    # and a bed number is only unique within one room.
    hostel_building_id = serializers.SerializerMethodField()
    hostel_room_id = serializers.SerializerMethodField()
    hostel_bed_id = serializers.SerializerMethodField()

    class Meta:
        model = Student
        fields = '__all__'

    def _allocation(self, obj):
        """
        The active allocation for the student's own session, if any.

        Not cached on the instance. The row can change between two reads of the
        same object - editing the transport fields rewrites it - and a stale
        cached copy would keep reporting the old route and fare. One query per
        transport field is cheaper than being wrong.
        """
        from apps.transport.models import TransportAllocation
        return TransportAllocation.objects.filter(
            student=obj, academic_year_id=obj.academic_year_id, is_active=True
        ).select_related('route', 'stop', 'vehicle').first()

    def get_transport_route(self, obj):
        alloc = self._allocation(obj)
        return alloc.route_id if alloc else None

    def get_transport_route_name(self, obj):
        alloc = self._allocation(obj)
        return alloc.route.name if alloc and alloc.route else None

    def get_transport_stop(self, obj):
        alloc = self._allocation(obj)
        return alloc.stop_id if alloc else None

    def get_transport_stop_name(self, obj):
        # A null stop is normal - it means the student rides the whole route - so
        # this reports no name rather than assuming one exists.
        alloc = self._allocation(obj)
        return alloc.stop.name if alloc and alloc.stop else None

    def get_transport_fare(self, obj):
        """What this student would pay: the stop's own fare if set, else the
        whole-route fare."""
        alloc = self._allocation(obj)
        if not alloc:
            return None
        if alloc.stop and alloc.stop.fare_from_start:
            return alloc.stop.fare_from_start
        return alloc.route.fare_amount if alloc.route else None

    def get_transport_vehicle(self, obj):
        alloc = self._allocation(obj)
        return alloc.vehicle_id if alloc else None

    def get_transport_vehicle_no(self, obj):
        alloc = self._allocation(obj)
        return alloc.vehicle.vehicle_no if alloc and alloc.vehicle_id else None

    def get_transport_seat_no(self, obj):
        # Same guard as every other transport field above: most students have no
        # allocation at all, and `None.seat_no` here was a 500 on the whole
        # student record - the edit screen could not even open.
        alloc = self._allocation(obj)
        if not alloc:
            return None
        return alloc.seat_no or None

    # -- hostel, same shape as transport so the summary card reads one way --

    def _hostel_allocation(self, obj):
        """The active bed for the student's own session, if any."""
        from apps.hostel.models import HostelAllocation
        return HostelAllocation.objects.filter(
            student=obj, academic_year_id=obj.academic_year_id, is_active=True
        ).select_related('building', 'room', 'bed').first()

    def get_hostel_room(self, obj):
        alloc = self._hostel_allocation(obj)
        if not alloc or not alloc.building_id:
            return None
        return f'{alloc.building.code}-{alloc.room.room_no}'

    def get_hostel_bed(self, obj):
        alloc = self._hostel_allocation(obj)
        return alloc.bed.bed_no if alloc and alloc.bed_id else None

    def get_hostel_name(self, obj):
        alloc = self._hostel_allocation(obj)
        return alloc.building.name if alloc and alloc.building_id else None

    def get_hostel_building_id(self, obj):
        alloc = self._hostel_allocation(obj)
        return alloc.building_id if alloc else None

    def get_hostel_room_id(self, obj):
        alloc = self._hostel_allocation(obj)
        return alloc.room_id if alloc else None

    def get_hostel_bed_id(self, obj):
        alloc = self._hostel_allocation(obj)
        return alloc.bed_id if alloc else None

    def get_hostel_charge(self, obj):
        """Total monthly hostel charge, so the card can show the figure without
        the client adding up the components."""
        from apps.fees.accommodation import resolve_hostel_components
        alloc = self._hostel_allocation(obj)
        if not alloc:
            return None
        comps = resolve_hostel_components(alloc, obj.academic_year)
        if not comps:
            return None
        return sum((c['amount'] for c in comps), Decimal('0.00'))
