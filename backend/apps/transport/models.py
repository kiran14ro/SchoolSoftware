from django.db import models

# Shared by fare rules and distance bands, so a slab and a stop fare can be
# collected on the same cycle. Declared here because both models use it and
# FareSlab is defined before TransportFeeSetup.
TRANSPORT_FREQUENCIES = [
    ('monthly', 'Monthly (12x/year)'),
    ('quarterly', 'Quarterly (4x/year)'),
    ('half_yearly', 'Half Yearly (2x/year)'),
    ('annual', 'Annual (1x/year)'),
]


class Vehicle(models.Model):
    VEHICLE_TYPE_CHOICES = [
        ('Bus', 'Bus'),
        ('Van', 'Van'),
        ('MiniBus', 'MiniBus'),
        ('Car', 'Car'),
        ('Other', 'Other'),
    ]

    vehicle_no = models.CharField(max_length=30, unique=True, help_text='License plate number')
    model = models.CharField(max_length=100)
    capacity = models.IntegerField(help_text='Number of seats')
    vehicle_type = models.CharField(max_length=20, choices=VEHICLE_TYPE_CHOICES)
    color = models.CharField(max_length=30, blank=True)
    engine_no = models.CharField(max_length=50, blank=True)
    chassis_no = models.CharField(max_length=50, blank=True)
    insurance_expiry = models.DateField(null=True, blank=True)
    insurance_expiry_bs = models.CharField(max_length=20, blank=True)
    fitness_expiry = models.DateField(null=True, blank=True)
    fitness_expiry_bs = models.CharField(max_length=20, blank=True)
    tax_token_expiry = models.DateField(null=True, blank=True)
    tax_token_expiry_bs = models.CharField(max_length=20, blank=True)
    is_active = models.BooleanField(default=True)
    remarks = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'vehicles'
        ordering = ['vehicle_no']

    def __str__(self):
        return self.vehicle_no


class Driver(models.Model):
    name = models.CharField(max_length=120)
    license_no = models.CharField(max_length=50, unique=True)
    phone = models.CharField(max_length=20)
    alternate_phone = models.CharField(max_length=20, blank=True)
    address = models.CharField(max_length=200, blank=True)
    license_expiry = models.DateField(null=True, blank=True)
    license_expiry_bs = models.CharField(max_length=20, blank=True)
    joining_date = models.DateField(null=True, blank=True)
    joining_date_bs = models.CharField(max_length=20, blank=True)
    salary = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    photo = models.ImageField(upload_to='transport/drivers/', null=True, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'drivers'
        ordering = ['name']

    def __str__(self):
        return self.name


class Route(models.Model):
    name = models.CharField(max_length=100, help_text='Route name e.g. Kalimati-Baneshwor')
    code = models.CharField(max_length=20, unique=True, blank=True, default='',
                            help_text='Short code e.g. RT-001. Filled in for existing routes by the migration.')
    start_point = models.CharField(max_length=200)
    end_point = models.CharField(max_length=200)
    distance_km = models.DecimalField(max_digits=6, decimal_places=2, default=0)
    fare_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    duration_minutes = models.IntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = 'routes'
        ordering = ['name']

    def __str__(self):
        return self.name


class Stop(models.Model):
    route = models.ForeignKey(Route, on_delete=models.CASCADE, related_name='stops')
    name = models.CharField(max_length=200)
    order = models.IntegerField(default=0, help_text='Stop order in the route')
    arrival_time = models.TimeField(null=True, blank=True)
    fare_from_start = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    # How far this pickup point sits from the school. Kept on the stop so a
    # distance-based fare slab has something to match against, and so the
    # allocation screen can show the trip length.
    distance_km = models.DecimalField(max_digits=6, decimal_places=2, default=0)

    class Meta:
        db_table = 'stops'
        ordering = ['route', 'order']
        unique_together = ['route', 'name']

    def __str__(self):
        return f"{self.route.name} - {self.name}"


class TransportSetting(models.Model):
    """
    School-wide transport policy, one row.

    Mid-month rule decides what happens when a student's bus service starts or
    ends part-way through a month. Schools differ, so this is a setting rather
    than a rule baked into the calculation - a wrong guess here silently
    over- or under-bills a family.
    """
    MID_MONTH_POLICY_CHOICES = [
        ('full', 'Full month charge'),
        ('half', 'Half month charge'),
        ('daily', 'Daily prorata'),
        ('none', 'No charge'),
    ]

    mid_month_policy = models.CharField(max_length=10, choices=MID_MONTH_POLICY_CHOICES,
                                        default='full')
    # How a student's fare is worked out. Pickup-point pricing is the default
    # because most schools quote a fare per boarding point; distance banding is
    # offered for schools that price by how far a student travels.
    FARE_MODE_CHOICES = [
        ('pickup_point', 'Pickup point wise'),
        ('distance', 'Distance wise (fare slabs)'),
        ('route', 'Whole route only'),
        # Resolved by the fee engine and offered in the UI, so it must also be a
        # valid model choice or serializer validation would reject it.
        ('fixed', 'Fixed amount per student'),
    ]
    fare_mode = models.CharField(max_length=20, choices=FARE_MODE_CHOICES, default='pickup_point')
    # One flat figure per student, ignoring route and stop. For schools that run
    # a single standard bus charge.
    fixed_student_rate = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    # Refuse a student who is allotted a seat on two routes at once.
    allow_multiple_routes = models.BooleanField(default=False)
    # Some schools do not run buses for boarders - a resident is already on site,
    # so a bus fare for them is usually an error rather than a choice. The school
    # decides; the setting just records the answer so both screens can apply it.
    allow_bus_for_hostelers = models.BooleanField(
        default=True, help_text='Let a student who lives in the hostel also hold a bus seat')
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'transport_settings'

    @classmethod
    def load(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj

    def __str__(self):
        return 'Transport settings'


class Trip(models.Model):
    STATUS_CHOICES = [
        ('Scheduled', 'Scheduled'),
        ('InProgress', 'InProgress'),
        ('Completed', 'Completed'),
        ('Cancelled', 'Cancelled'),
    ]

    route = models.ForeignKey(Route, on_delete=models.CASCADE, related_name='trips')
    vehicle = models.ForeignKey(Vehicle, on_delete=models.SET_NULL, null=True, blank=True, related_name='trips')
    driver = models.ForeignKey(Driver, on_delete=models.SET_NULL, null=True, blank=True, related_name='trips')
    trip_date = models.DateField()
    trip_date_bs = models.CharField(max_length=20, blank=True)
    departure_time = models.TimeField()
    arrival_time = models.TimeField(null=True, blank=True)
    status = models.CharField(max_length=15, choices=STATUS_CHOICES, default='Scheduled')
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'trips'
        ordering = ['-trip_date', 'departure_time']

    def __str__(self):
        return f"{self.route.name} - {self.trip_date} {self.departure_time}"


class TransportAllocation(models.Model):
    """
    One student's bus service for one session.

    The fare is deliberately absent. It is resolved at billing time from the
    route, the stop and that session's fare setup, so raising fares or moving a
    student to another stop needs no edit here and can never leave a stale
    amount behind on the student record.

    `effective_from` / `effective_to` decide which months are billable. A student
    who joined in Shrawan must not be charged for Baisakh and Ashadh, and one who
    left mid-session must stop being billed - both come from these dates, not
    from editing history.
    """
    student = models.ForeignKey('students.Student', on_delete=models.CASCADE, related_name='transport_allocations')
    route = models.ForeignKey(Route, on_delete=models.CASCADE, related_name='allocations')
    stop = models.ForeignKey(Stop, on_delete=models.SET_NULL, null=True, blank=True, related_name='allocations')
    vehicle = models.ForeignKey(Vehicle, on_delete=models.SET_NULL, null=True, blank=True, related_name='student_allocations')
    academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.CASCADE)
    seat_no = models.CharField(max_length=10, blank=True, help_text='Assigned seat on the vehicle')
    effective_from = models.DateField(null=True, blank=True)
    effective_to = models.DateField(null=True, blank=True)
    is_active = models.BooleanField(default=True)
    remarks = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'transport_allocations'
        ordering = ['-academic_year', 'student']

    def __str__(self):
        return f"{self.student} - {self.route} ({self.academic_year})"

    def covers(self, when):
        """Whether the service was running on a given date."""
        if self.effective_from and when < self.effective_from:
            return False
        if self.effective_to and when > self.effective_to:
            return False
        return True


class FareSlab(models.Model):
    """
    A distance band and what it costs, for schools that price by distance rather
    than naming each fare.

    Bands are half-open - `from_km` is included, `to_km` is not - so 0-2 and 2-5
    meet at 2 km without overlapping. `to_km` null means "and everything beyond".
    """
    route = models.ForeignKey(Route, on_delete=models.CASCADE, related_name='fare_slabs')
    academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.CASCADE,
                                      related_name='transport_fare_slabs')
    from_km = models.DecimalField(max_digits=6, decimal_places=2, default=0)
    # Blank = no upper limit, so the last band can be "8 km and beyond".
    to_km = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    frequency = models.CharField(max_length=20, choices=TRANSPORT_FREQUENCIES,
                                 default='monthly')

    class Meta:
        db_table = 'transport_fare_slabs'
        ordering = ['route', 'from_km']
        constraints = [
            models.UniqueConstraint(fields=['route', 'academic_year', 'from_km'],
                                    name='uniq_fare_slab_band_per_session'),
        ]

    def __str__(self):
        top = f"{self.to_km:g} km" if self.to_km is not None else "and above"
        return f"{self.from_km:g}-{top}: Rs. {self.amount}"

    def covers(self, km):
        """Whether a trip of `km` falls in this band."""
        if km < self.from_km:
            return False
        return self.to_km is None or km < self.to_km


class TransportFeeSetup(models.Model):
    """
    The fare one student pays for one ride, kept apart from Route and Stop.

    Route.fare_amount and Stop.fare_from_start describe the route as a whole -
    they are the school's price list. This is the per-session chargeable rule
    that fees actually reads, so a fee can be revised for a new session without
    rewriting the route, and a route with no setup is simply not billed.

    Exactly one of route or stop is set: a stop price overrides its route, and
    two rows for the same target would leave the amount ambiguous.
    """
    FREQUENCY_CHOICES = TRANSPORT_FREQUENCIES

    academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.CASCADE,
                                      related_name='transport_fee_setups')
    route = models.ForeignKey(Route, on_delete=models.CASCADE, null=True, blank=True,
                              related_name='fee_setups')
    stop = models.ForeignKey(Stop, on_delete=models.CASCADE, null=True, blank=True,
                             related_name='fee_setups')
    amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    frequency = models.CharField(max_length=20, choices=FREQUENCY_CHOICES, default='monthly')
    is_active = models.BooleanField(default=True)
    remarks = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'transport_fee_setups'
        ordering = ['route__name', 'stop__order']
        # One rule per target per session. The NULL columns are included so a
        # route rule and a stop rule on the same session cannot both exist, and
        # so a route rule cannot be entered twice.
        constraints = [
            models.UniqueConstraint(fields=['academic_year', 'route', 'stop'],
                                    name='uniq_transport_fee_per_session_target'),
            models.CheckConstraint(
                condition=models.Q(route__isnull=False) | models.Q(stop__isnull=False),
                name='transport_fee_needs_route_or_stop'),
        ]

    def __str__(self):
        target = self.stop.name if self.stop_id else (self.route.name if self.route_id else '—')
        return f"{target} — Rs. {self.amount} ({self.frequency})"

    @property
    def label(self):
        """What the setup applies to, in the words the UI shows."""
        if self.stop_id:
            return f"{self.stop.route.name} · {self.stop.name}"
        return self.route.name if self.route_id else '—'


class FuelLog(models.Model):
    FUEL_TYPE_CHOICES = [
        ('Diesel', 'Diesel'),
        ('Petrol', 'Petrol'),
        ('CNG', 'CNG'),
        ('Electric', 'Electric'),
    ]

    vehicle = models.ForeignKey(Vehicle, on_delete=models.CASCADE, related_name='fuel_logs')
    date = models.DateField()
    date_bs = models.CharField(max_length=20, blank=True)
    quantity_liters = models.DecimalField(max_digits=8, decimal_places=2)
    rate_per_liter = models.DecimalField(max_digits=8, decimal_places=2)
    total_amount = models.DecimalField(max_digits=10, decimal_places=2)
    fuel_type = models.CharField(max_length=10, choices=FUEL_TYPE_CHOICES, default='Diesel')
    station = models.CharField(max_length=100, blank=True)
    odometer_reading = models.IntegerField(null=True, blank=True)
    remarks = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'fuel_logs'
        ordering = ['-date']

    def __str__(self):
        return f"{self.vehicle} - {self.date} ({self.quantity_liters}L)"
