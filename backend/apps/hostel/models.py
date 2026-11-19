from django.db import models


class HostelBuilding(models.Model):
    BUILDING_TYPE_CHOICES = [
        ('Boys', 'Boys'),
        ('Girls', 'Girls'),
        ('Co-ed', 'Co-ed'),
    ]

    name = models.CharField(max_length=100)
    code = models.CharField(max_length=20, unique=True)
    address = models.CharField(max_length=200, blank=True)
    type = models.CharField(max_length=10, choices=BUILDING_TYPE_CHOICES)
    floored = models.IntegerField(default=1)
    warden_name = models.CharField(max_length=100, blank=True)
    warden_phone = models.CharField(max_length=20, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'hostel_buildings'
        ordering = ['name']

    def __str__(self):
        return self.name


class HostelRoom(models.Model):
    ROOM_TYPE_CHOICES = [
        ('Single', 'Single'),
        ('Shared', 'Shared'),
        ('Dormitory', 'Dormitory'),
    ]

    building = models.ForeignKey(HostelBuilding, on_delete=models.CASCADE, related_name='rooms')
    room_no = models.CharField(max_length=20)
    floor = models.IntegerField(default=1)
    capacity = models.IntegerField(default=2)
    current_occupants = models.IntegerField(default=0)
    rent_per_bed = models.DecimalField(max_digits=8, decimal_places=2, default=0)
    room_type = models.CharField(max_length=20, choices=ROOM_TYPE_CHOICES, default='Shared')
    has_attached_bathroom = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'hostel_rooms'
        ordering = ['building', 'room_no']
        unique_together = ['building', 'room_no']

    def __str__(self):
        return f"{self.building.code}-{self.room_no}"


class HostelBed(models.Model):
    room = models.ForeignKey(HostelRoom, on_delete=models.CASCADE, related_name='beds')
    bed_no = models.CharField(max_length=20)
    is_occupied = models.BooleanField(default=False)

    class Meta:
        db_table = 'hostel_beds'
        ordering = ['room', 'bed_no']
        unique_together = ['room', 'bed_no']

    def __str__(self):
        return f"{self.room}-{self.bed_no}"
class HostelAllocation(models.Model):
    student = models.ForeignKey('students.Student', on_delete=models.CASCADE, related_name='hostel_allocations')
    bed = models.ForeignKey(HostelBed, on_delete=models.CASCADE, related_name='allocations')
    room = models.ForeignKey(HostelRoom, on_delete=models.CASCADE, related_name='allocations')
    building = models.ForeignKey(HostelBuilding, on_delete=models.CASCADE, related_name='allocations')
    academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.CASCADE)
    start_date = models.DateField()
    start_date_bs = models.CharField(max_length=20, blank=True)
    end_date = models.DateField(null=True, blank=True)
    end_date_bs = models.CharField(max_length=20, blank=True)
    rent_amount = models.DecimalField(max_digits=8, decimal_places=2, default=0)
    deposit_amount = models.DecimalField(max_digits=8, decimal_places=2, default=0)
    is_active = models.BooleanField(default=True)
    remarks = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'hostel_allocations'
        ordering = ['-start_date']
        # One student per bed per session, enforced by the database rather than
        # by a form check: two concurrent allocations would both pass a
        # "is the bed free" query and then both commit. A partial unique index
        # would be the full answer, but an inactive row (a bed vacated
        # mid-session) must stay as history, so uniqueness applies to active
        # allocations only - which is what the constraint below scopes to.
        constraints = [
            models.UniqueConstraint(
                fields=['bed', 'academic_year'],
                condition=models.Q(is_active=True),
                name='uniq_active_bed_per_session',
            ),
            # A student has one bed per session for the same reason.
            models.UniqueConstraint(
                fields=['student', 'academic_year'],
                condition=models.Q(is_active=True),
                name='uniq_active_hostel_bed_per_student_session',
            ),
        ]

    def __str__(self):
        return f"{self.student} - {self.building} ({self.room})"

    def covers(self, when):
        """Whether the student was resident on a given date."""
        if self.start_date and when < self.start_date:
            return False
        if self.end_date and when > self.end_date:
            return False
        return True


class HostelFeeSetup(models.Model):
    """
    What a resident is charged per session, one row per component.

    Kept as separate rows rather than one lump sum so a receipt can show
    accommodation, mess, laundry and electricity individually - a family paying
    one figure cannot tell what they are paying for, and the school cannot
    report which part covers its own running costs.

    `fee_head` links to the finance fee head the charge is posted against, so a
    hostel charge lands in the same student ledger as tuition rather than in a
    separate book.
    """
    academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.CASCADE,
                                      related_name='hostel_fee_setups')
    # Restricting to one building means a Girls Hostel can be priced differently
    # from a Boys Hostel in the same session. Null covers a whole-school rate.
    building = models.ForeignKey(HostelBuilding, on_delete=models.CASCADE, null=True,
                                 blank=True, related_name='fee_setups')
    # Restricting to one room type covers a dormitory costing less than a single.
    room_type = models.CharField(max_length=20, choices=HostelRoom.ROOM_TYPE_CHOICES,
                                 blank=True)
    component = models.CharField(max_length=30, help_text='e.g. Accommodation, Mess, Laundry')
    amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    frequency = models.CharField(max_length=20, choices=[
        ('monthly', 'Monthly (12x/year)'),
        ('quarterly', 'Quarterly (4x/year)'),
        ('half_yearly', 'Half Yearly (2x/year)'),
        ('annual', 'Annual (1x/year)'),
    ], default='monthly')
    fee_head = models.ForeignKey('fees.FeeHead', on_delete=models.SET_NULL, null=True,
                                 blank=True, related_name='hostel_fee_setups',
                                 help_text='Finance fee head this component posts to')
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'hostel_fee_setups'
        ordering = ['building__name', 'component']
        constraints = [
            # One rate per component per scope per session. The scope columns are
            # nullable, and nulls do not compare equal in a unique index, so two
            # "whole school, all room types" rows would both be allowed - hence
            # the sentinel check below.
            models.UniqueConstraint(
                fields=['academic_year', 'building', 'room_type', 'component'],
                condition=~models.Q(building__isnull=True, room_type=''),
                name='uniq_hostel_fee_component_per_scope',
            ),
            models.UniqueConstraint(
                fields=['academic_year', 'component'],
                condition=models.Q(building__isnull=True, room_type=''),
                name='uniq_hostel_fee_component_schoolwide',
            ),
        ]

    def __str__(self):
        where = self.building.name if self.building_id else 'Whole school'
        if self.room_type:
            where += f' · {self.room_type}'
        return f"{self.component} — Rs. {self.amount} ({where})"


class HostelFoodMenu(models.Model):
    DAY_CHOICES = [
        ('Sunday', 'Sunday'),
        ('Monday', 'Monday'),
        ('Tuesday', 'Tuesday'),
        ('Wednesday', 'Wednesday'),
        ('Thursday', 'Thursday'),
        ('Friday', 'Friday'),
        ('Saturday', 'Saturday'),
    ]
    MEAL_TYPE_CHOICES = [
        ('Breakfast', 'Breakfast'),
        ('Lunch', 'Lunch'),
        ('Dinner', 'Dinner'),
        ('Snacks', 'Snacks'),
    ]

    day_of_week = models.CharField(max_length=15, choices=DAY_CHOICES)
    meal_type = models.CharField(max_length=15, choices=MEAL_TYPE_CHOICES)
    menu_item = models.CharField(max_length=200)

    class Meta:
        db_table = 'hostel_food_menus'
        unique_together = ['day_of_week', 'meal_type']

    def __str__(self):
        return f"{self.day_of_week} {self.meal_type} - {self.menu_item}"


class HostelAttendance(models.Model):
    ATTENDANCE_CHOICES = [
        ('Present', 'Present'),
        ('Absent', 'Absent'),
        ('Leave', 'Leave'),
        ('Outing', 'Outing'),
    ]

    student = models.ForeignKey('students.Student', on_delete=models.CASCADE, related_name='hostel_attendances')
    date = models.DateField()
    date_bs = models.CharField(max_length=20, blank=True)
    status = models.CharField(max_length=10, choices=ATTENDANCE_CHOICES, default='Present')
    in_time = models.TimeField(null=True, blank=True)
    out_time = models.TimeField(null=True, blank=True)
    remarks = models.CharField(max_length=200, blank=True)

    class Meta:
        db_table = 'hostel_attendances'
        unique_together = ['student', 'date']

    def __str__(self):
        return f"{self.student} - {self.date} ({self.status})"
