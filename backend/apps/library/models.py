import uuid
from django.conf import settings
from django.db import models
from django.utils import timezone


# ---------------------------------------------------------------------------
#  CATALOGUE – Bibliographic data
# ---------------------------------------------------------------------------

class Publisher(models.Model):
    name = models.CharField(max_length=200, unique=True)
    nepali_name = models.CharField(max_length=200, blank=True)
    address = models.CharField(max_length=300, blank=True)
    phone = models.CharField(max_length=20, blank=True)
    email = models.EmailField(blank=True)
    website = models.URLField(blank=True)
    contact_person = models.CharField(max_length=100, blank=True)
    notes = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'library_publishers'
        ordering = ['name']

    def __str__(self):
        return self.name


class Author(models.Model):
    name = models.CharField(max_length=200)
    nepali_name = models.CharField(max_length=200, blank=True)
    biography = models.TextField(blank=True)
    country = models.CharField(max_length=100, blank=True)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=20, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'library_authors'
        ordering = ['name']

    def __str__(self):
        return self.name


class LibraryCategory(models.Model):
    name = models.CharField(max_length=100, unique=True)
    nepali_name = models.CharField(max_length=100, blank=True)
    description = models.TextField(blank=True)
    parent = models.ForeignKey('self', on_delete=models.SET_NULL, null=True, blank=True, related_name='children')
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'library_categories'
        verbose_name_plural = 'library categories'
        ordering = ['name']

    def __str__(self):
        return self.name


class LibrarySubject(models.Model):
    name = models.CharField(max_length=200, unique=True)
    nepali_name = models.CharField(max_length=200, blank=True)
    code = models.CharField(max_length=20, blank=True)
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'library_subjects'
        ordering = ['name']

    def __str__(self):
        return self.name


class LibraryLanguage(models.Model):
    name = models.CharField(max_length=50, unique=True)
    code = models.CharField(max_length=5, blank=True, help_text='ISO 639 code')

    class Meta:
        db_table = 'library_languages'
        ordering = ['name']

    def __str__(self):
        return self.name


# ---------------------------------------------------------------------------
#  LOCATION MANAGEMENT
# ---------------------------------------------------------------------------

class LibraryLocation(models.Model):
    name = models.CharField(max_length=100)
    code = models.CharField(max_length=20, unique=True)
    building = models.CharField(max_length=100, blank=True)
    floor = models.CharField(max_length=20, blank=True)
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'library_locations'
        ordering = ['name']

    def __str__(self):
        return self.name


class LibraryRack(models.Model):
    location = models.ForeignKey(LibraryLocation, on_delete=models.CASCADE, related_name='racks')
    code = models.CharField(max_length=20)
    label = models.CharField(max_length=100, blank=True)
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = 'library_racks'
        unique_together = ['location', 'code']
        ordering = ['code']

    def __str__(self):
        return f"{self.location.code}/{self.code}"


class LibraryShelf(models.Model):
    rack = models.ForeignKey(LibraryRack, on_delete=models.CASCADE, related_name='shelves')
    code = models.CharField(max_length=20)
    label = models.CharField(max_length=100, blank=True)
    capacity = models.IntegerField(default=50)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = 'library_shelves'
        unique_together = ['rack', 'code']
        ordering = ['code']

    def __str__(self):
        return f"{self.rack}/{self.code}"


# ---------------------------------------------------------------------------
#  BOOK (bibliographic title / catalogue entry)
# ---------------------------------------------------------------------------

class Book(models.Model):
    title = models.CharField(max_length=300)
    subtitle = models.CharField(max_length=300, blank=True)
    isbn = models.CharField(max_length=20, blank=True, db_index=True)
    isbn_10 = models.CharField(max_length=15, blank=True)
    code = models.CharField(max_length=30, unique=True, help_text='Library catalogue code')
    author = models.ForeignKey(Author, on_delete=models.SET_NULL, null=True, blank=True, related_name='books')
    co_authors = models.ManyToManyField(Author, blank=True, related_name='co_authored_books')
    publisher = models.ForeignKey(Publisher, on_delete=models.SET_NULL, null=True, blank=True, related_name='books')
    category = models.ForeignKey(LibraryCategory, on_delete=models.SET_NULL, null=True, blank=True, related_name='books')
    subject = models.ForeignKey(LibrarySubject, on_delete=models.SET_NULL, null=True, blank=True, related_name='books')
    language = models.ForeignKey(LibraryLanguage, on_delete=models.SET_NULL, null=True, blank=True, related_name='books')
    edition = models.CharField(max_length=50, blank=True)
    volume = models.CharField(max_length=20, blank=True)
    publication_year = models.CharField(max_length=10, blank=True)
    pages = models.IntegerField(null=True, blank=True)
    price = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    description = models.TextField(blank=True)
    keywords = models.TextField(blank=True, help_text='Comma-separated keywords')
    cover_image = models.ImageField(upload_to='library/covers/', blank=True, null=True)
    dewey_decimal = models.CharField(max_length=20, blank=True, help_text='Dewey Decimal Classification')
    accession_prefix = models.CharField(max_length=10, blank=True, help_text='Default accession prefix for copies')
    location = models.ForeignKey(LibraryLocation, on_delete=models.SET_NULL, null=True, blank=True, related_name='books')
    rack = models.ForeignKey(LibraryRack, on_delete=models.SET_NULL, null=True, blank=True, related_name='books')
    shelf = models.ForeignKey(LibraryShelf, on_delete=models.SET_NULL, null=True, blank=True, related_name='books')
    total_copies = models.IntegerField(default=0)
    available_copies = models.IntegerField(default=0)
    issued_copies = models.IntegerField(default=0)
    lost_copies = models.IntegerField(default=0)
    damaged_copies = models.IntegerField(default=0)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'library_books'
        ordering = ['title']

    def __str__(self):
        return self.title

    def recalculate_copies(self):
        copies = self.copies.all()
        self.total_copies = copies.count()
        self.available_copies = copies.filter(status='available').count()
        self.issued_copies = copies.filter(status='issued').count()
        self.lost_copies = copies.filter(status='lost').count()
        self.damaged_copies = copies.filter(status='damaged').count()
        self.save(update_fields=['total_copies', 'available_copies', 'issued_copies', 'lost_copies', 'damaged_copies'])


# ---------------------------------------------------------------------------
#  BOOK COPY (physical copy / accession)
# ---------------------------------------------------------------------------

class BookCopy(models.Model):
    STATUS_CHOICES = [
        ('available', 'Available'),
        ('issued', 'Issued'),
        ('reserved', 'Reserved'),
        ('overdue', 'Overdue'),
        ('lost', 'Lost'),
        ('damaged', 'Damaged'),
        ('under_repair', 'Under Repair'),
        ('withdrawn', 'Withdrawn'),
        ('missing', 'Missing'),
        ('disposed', 'Disposed'),
    ]
    CONDITION_CHOICES = [
        ('new', 'New'),
        ('good', 'Good'),
        ('fair', 'Fair'),
        ('poor', 'Poor'),
        ('damaged', 'Damaged'),
    ]

    book = models.ForeignKey(Book, on_delete=models.CASCADE, related_name='copies')
    accession_number = models.CharField(max_length=30, unique=True, db_index=True)
    barcode = models.CharField(max_length=50, unique=True, db_index=True)
    qr_code = models.CharField(max_length=100, blank=True)
    purchase_price = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    purchase_date = models.DateField(null=True, blank=True)
    supplier = models.ForeignKey('LibrarySupplier', on_delete=models.SET_NULL, null=True, blank=True, related_name='copies')
    condition = models.CharField(max_length=10, choices=CONDITION_CHOICES, default='new')
    status = models.CharField(max_length=15, choices=STATUS_CHOICES, default='available')
    location = models.ForeignKey(LibraryLocation, on_delete=models.SET_NULL, null=True, blank=True)
    rack = models.ForeignKey(LibraryRack, on_delete=models.SET_NULL, null=True, blank=True)
    shelf = models.ForeignKey(LibraryShelf, on_delete=models.SET_NULL, null=True, blank=True)
    acquisition_type = models.CharField(max_length=20, choices=[
        ('purchase', 'Purchase'),
        ('donation', 'Donation'),
        ('free', 'Free Copy'),
        ('transfer', 'Transfer'),
    ], default='purchase')
    notes = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'library_book_copies'
        ordering = ['accession_number']

    def __str__(self):
        return f"{self.book.title} [{self.accession_number}]"


# ---------------------------------------------------------------------------
#  LIBRARY MEMBERSHIP
# ---------------------------------------------------------------------------

class LibraryMember(models.Model):
    MEMBER_TYPE_CHOICES = [
        ('student', 'Student'),
        ('teacher', 'Teacher'),
        ('staff', 'Staff'),
        ('external', 'External'),
    ]
    STATUS_CHOICES = [
        ('active', 'Active'),
        ('inactive', 'Inactive'),
        ('suspended', 'Suspended'),
        ('blocked', 'Blocked'),
    ]

    member_id = models.CharField(max_length=20, unique=True, db_index=True)
    member_type = models.CharField(max_length=10, choices=MEMBER_TYPE_CHOICES)
    student = models.OneToOneField('students.Student', on_delete=models.SET_NULL, null=True, blank=True, related_name='library_membership')
    employee = models.OneToOneField('hr.Employee', on_delete=models.SET_NULL, null=True, blank=True, related_name='library_membership')
    external_name = models.CharField(max_length=200, blank=True)
    external_contact = models.CharField(max_length=20, blank=True)
    max_books = models.IntegerField(default=2)
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default='active')
    card_number = models.CharField(max_length=20, unique=True, blank=True)
    valid_until = models.DateField(null=True, blank=True)
    academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.SET_NULL, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'library_members'
        ordering = ['member_id']

    def __str__(self):
        return f"{self.member_id} - {self.get_member_name()}"

    def get_member_name(self):
        if self.student:
            return str(self.student)
        if self.employee:
            return self.employee.full_name
        return self.external_name

    def get_member_class(self):
        if self.student and self.student.current_class:
            return str(self.student.current_class)
        return ''

    def get_current_issues(self):
        return LibraryIssue.objects.filter(member=self, status__in=['issued', 'overdue'])

    def get_overdue_issues(self):
        return LibraryIssue.objects.filter(member=self, status='overdue')

    def get_pending_fines(self):
        return LibraryFine.objects.filter(member=self, status__in=['pending', 'partial'])


class MembershipRule(models.Model):
    member_type = models.CharField(max_length=10, choices=LibraryMember.MEMBER_TYPE_CHOICES, unique=True)
    max_books = models.IntegerField(default=2)
    loan_days = models.IntegerField(default=7)
    renewal_limit = models.IntegerField(default=1)
    fine_per_day = models.DecimalField(max_digits=6, decimal_places=2, default=5.00)
    grace_period_days = models.IntegerField(default=0)
    max_fine = models.DecimalField(max_digits=8, decimal_places=2, default=500.00)
    reservation_limit = models.IntegerField(default=2)
    max_overdue_allowed = models.IntegerField(default=0, help_text='Max overdue books before block')
    allow_renewal = models.BooleanField(default=True)
    allow_reservation = models.BooleanField(default=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'library_membership_rules'
        verbose_name_plural = 'membership rules'

    def __str__(self):
        return f"{self.get_member_type_display()} - {self.max_books} books, {self.loan_days} days"


# ---------------------------------------------------------------------------
#  CIRCULATION – Issue / Return / Renewal
# ---------------------------------------------------------------------------

class LibraryIssue(models.Model):
    STATUS_CHOICES = [
        ('issued', 'Issued'),
        ('returned', 'Returned'),
        ('overdue', 'Overdue'),
        ('lost', 'Lost'),
    ]

    issue_id = models.CharField(max_length=20, unique=True, db_index=True)
    book = models.ForeignKey(Book, on_delete=models.CASCADE, related_name='issues')
    copy = models.ForeignKey(BookCopy, on_delete=models.CASCADE, related_name='issues')
    member = models.ForeignKey(LibraryMember, on_delete=models.CASCADE, related_name='issues')
    issue_date = models.DateField()
    issue_date_bs = models.CharField(max_length=20, blank=True)
    due_date = models.DateField()
    due_date_bs = models.CharField(max_length=20, blank=True)
    return_date = models.DateField(null=True, blank=True)
    return_date_bs = models.CharField(max_length=20, blank=True)
    renewal_count = models.IntegerField(default=0)
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default='issued')
    issued_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='library_issues_created')
    returned_to = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='library_issues_returned')
    remarks = models.TextField(blank=True)
    academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.SET_NULL, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'library_issues'
        ordering = ['-issue_date']

    def __str__(self):
        return f"{self.issue_id}: {self.copy} -> {self.member}"

    def save(self, *args, **kwargs):
        # issue_id was a plain required CharField with no generator, so every
        # POST that forgot to invent one - which is all of them - was a 400 and
        # no book could leave the building. Mint it here, the way LibraryFine
        # does, and only when the caller did not supply one.
        if not self.issue_id:
            self.issue_id = f"LI-{timezone.now().strftime('%Y%m%d')}-{uuid.uuid4().hex[:6].upper()}"
        if not self.issue_date:
            self.issue_date = timezone.now().date()
        if not self.due_date:
            self.due_date = self.issue_date + timezone.timedelta(days=7)
        super().save(*args, **kwargs)

    def calculate_overdue_days(self):
        from datetime import date
        today = date.today()
        grace = MembershipRule.objects.filter(member_type=self.member.member_type).first()
        grace_days = grace.grace_period_days if grace else 0
        effective_due = self.due_date + timezone.timedelta(days=grace_days)
        if today > effective_due:
            return (today - effective_due).days
        return 0


# ---------------------------------------------------------------------------
#  FINE MANAGEMENT
# ---------------------------------------------------------------------------

class LibraryFine(models.Model):
    STATUS_CHOICES = [
        ('pending', 'Pending'),
        ('partial', 'Partial'),
        ('paid', 'Paid'),
        ('waived', 'Waived'),
    ]

    fine_id = models.CharField(max_length=20, unique=True, db_index=True)
    member = models.ForeignKey(LibraryMember, on_delete=models.CASCADE, related_name='fines')
    issue = models.ForeignKey(LibraryIssue, on_delete=models.CASCADE, related_name='fines')
    original_amount = models.DecimalField(max_digits=8, decimal_places=2)
    paid_amount = models.DecimalField(max_digits=8, decimal_places=2, default=0)
    waived_amount = models.DecimalField(max_digits=8, decimal_places=2, default=0)
    remaining_amount = models.DecimalField(max_digits=8, decimal_places=2)
    reason = models.CharField(max_length=100, blank=True)
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default='pending')
    collected_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    waived_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='library_fines_waived')
    waived_reason = models.TextField(blank=True)
    academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.SET_NULL, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'library_fines'
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.fine_id}: NPR {self.original_amount} ({self.status})"

    def save(self, *args, **kwargs):
        if not self.fine_id:
            self.fine_id = f"LF-{timezone.now().strftime('%Y%m%d')}-{uuid.uuid4().hex[:6].upper()}"
        self.remaining_amount = self.original_amount - self.paid_amount - self.waived_amount
        if self.remaining_amount <= 0:
            self.status = 'paid' if self.paid_amount > 0 else 'waived'
        elif self.paid_amount > 0:
            self.status = 'partial'
        super().save(*args, **kwargs)


class LibraryFinePayment(models.Model):
    PAYMENT_MODE_CHOICES = [
        ('cash', 'Cash'),
        ('bank', 'Bank Transfer'),
        ('online', 'Online'),
        ('waiver', 'Fine Waiver'),
    ]

    payment_id = models.CharField(max_length=20, unique=True)
    fine = models.ForeignKey(LibraryFine, on_delete=models.CASCADE, related_name='payments')
    amount = models.DecimalField(max_digits=8, decimal_places=2)
    payment_mode = models.CharField(max_length=10, choices=PAYMENT_MODE_CHOICES, default='cash')
    payment_date = models.DateField(auto_now_add=True)
    received_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    remarks = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'library_fine_payments'
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.payment_id}: NPR {self.amount}"

    def save(self, *args, **kwargs):
        # `payment_id` was unique with no default and no generator, so every
        # `POST /fines/{id}/pay/` raised IntegrityError - the first fine payment
        # in the database could not be recorded at all, which is the one a
        # librarian tries first. Mint it here, the way LibraryFine and
        # LibraryIssue do.
        if not self.payment_id:
            self.payment_id = f"LFP-{timezone.now().strftime('%Y%m%d')}-{uuid.uuid4().hex[:6].upper()}"
        super().save(*args, **kwargs)


# ---------------------------------------------------------------------------
#  RESERVATION / HOLD
# ---------------------------------------------------------------------------

class LibraryReservation(models.Model):
    STATUS_CHOICES = [
        ('pending', 'Pending'),
        ('ready', 'Ready for Pickup'),
        ('fulfilled', 'Fulfilled'),
        ('cancelled', 'Cancelled'),
        ('expired', 'Expired'),
    ]

    reservation_id = models.CharField(max_length=20, unique=True, db_index=True)
    book = models.ForeignKey(Book, on_delete=models.CASCADE, related_name='reservations')
    member = models.ForeignKey(LibraryMember, on_delete=models.CASCADE, related_name='reservations')
    queue_position = models.IntegerField(default=1)
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default='pending')
    reserved_date = models.DateField(auto_now_add=True)
    expiry_date = models.DateField(null=True, blank=True)
    pickup_deadline = models.DateField(null=True, blank=True)
    fulfilled_date = models.DateField(null=True, blank=True)
    notified = models.BooleanField(default=False)
    academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.SET_NULL, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'library_reservations'
        ordering = ['queue_position', 'created_at']
        unique_together = ['book', 'member', 'status']

    def __str__(self):
        return f"{self.reservation_id}: {self.member} -> {self.book}"


# ---------------------------------------------------------------------------
#  LOST & DAMAGED
# ---------------------------------------------------------------------------

class LibraryLostBook(models.Model):
    STATUS_CHOICES = [
        ('reported', 'Reported'),
        ('investigating', 'Under Investigation'),
        ('confirmed', 'Confirmed Lost'),
        ('recovered', 'Recovered'),
        ('replaced', 'Replaced'),
        ('settled', 'Settled'),
    ]

    report_id = models.CharField(max_length=20, unique=True)
    copy = models.ForeignKey(BookCopy, on_delete=models.CASCADE, related_name='lost_records')
    member = models.ForeignKey(LibraryMember, on_delete=models.SET_NULL, null=True, blank=True)
    issue = models.ForeignKey(LibraryIssue, on_delete=models.SET_NULL, null=True, blank=True)
    report_date = models.DateField(auto_now_add=True)
    reason = models.TextField(blank=True)
    replacement_cost = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    fine_amount = models.DecimalField(max_digits=8, decimal_places=2, default=0)
    status = models.CharField(max_length=15, choices=STATUS_CHOICES, default='reported')
    reported_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    resolved_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='lost_books_resolved')
    resolved_date = models.DateField(null=True, blank=True)
    remarks = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'library_lost_books'
        ordering = ['-report_date']

    def __str__(self):
        return f"{self.report_id}: {self.copy}"


class LibraryDamageRecord(models.Model):
    STATUS_CHOICES = [
        ('reported', 'Reported'),
        ('inspecting', 'Under Inspection'),
        ('repairing', 'Under Repair'),
        ('repaired', 'Repaired'),
        ('beyond_repair', 'Beyond Repair'),
        ('written_off', 'Written Off'),
    ]

    report_id = models.CharField(max_length=20, unique=True)
    copy = models.ForeignKey(BookCopy, on_delete=models.CASCADE, related_name='damage_records')
    member = models.ForeignKey(LibraryMember, on_delete=models.SET_NULL, null=True, blank=True)
    issue = models.ForeignKey(LibraryIssue, on_delete=models.SET_NULL, null=True, blank=True)
    damage_type = models.CharField(max_length=50, blank=True)
    damage_description = models.TextField(blank=True)
    report_date = models.DateField(auto_now_add=True)
    estimated_repair_cost = models.DecimalField(max_digits=8, decimal_places=2, default=0)
    fine_amount = models.DecimalField(max_digits=8, decimal_places=2, default=0)
    status = models.CharField(max_length=15, choices=STATUS_CHOICES, default='reported')
    reported_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    resolved_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='damage_resolved')
    resolved_date = models.DateField(null=True, blank=True)
    remarks = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'library_damage_records'
        ordering = ['-report_date']

    def __str__(self):
        return f"{self.report_id}: {self.copy}"


# ---------------------------------------------------------------------------
#  ACQUISITION / PROCUREMENT
# ---------------------------------------------------------------------------

class LibrarySupplier(models.Model):
    name = models.CharField(max_length=200)
    contact_person = models.CharField(max_length=100, blank=True)
    phone = models.CharField(max_length=20, blank=True)
    email = models.EmailField(blank=True)
    address = models.TextField(blank=True)
    pan_vat = models.CharField(max_length=20, blank=True)
    notes = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'library_suppliers'
        ordering = ['name']

    def __str__(self):
        return self.name


class LibraryAcquisition(models.Model):
    STATUS_CHOICES = [
        ('requested', 'Requested'),
        ('approved', 'Approved'),
        ('ordered', 'Ordered'),
        ('received', 'Received'),
        ('cancelled', 'Cancelled'),
    ]

    acquisition_id = models.CharField(max_length=20, unique=True)
    title = models.CharField(max_length=300)
    author = models.CharField(max_length=200, blank=True)
    isbn = models.CharField(max_length=20, blank=True)
    publisher = models.CharField(max_length=200, blank=True)
    category = models.ForeignKey(LibraryCategory, on_delete=models.SET_NULL, null=True, blank=True)
    supplier = models.ForeignKey(LibrarySupplier, on_delete=models.SET_NULL, null=True, blank=True, related_name='acquisitions')
    quantity = models.IntegerField(default=1)
    unit_price = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    total_cost = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    discount = models.DecimalField(max_digits=8, decimal_places=2, default=0)
    tax = models.DecimalField(max_digits=8, decimal_places=2, default=0)
    net_cost = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    received_quantity = models.IntegerField(default=0)
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default='requested')
    requested_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    approved_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='acquisitions_approved')
    request_date = models.DateField(auto_now_add=True)
    approval_date = models.DateField(null=True, blank=True)
    order_date = models.DateField(null=True, blank=True)
    received_date = models.DateField(null=True, blank=True)
    remarks = models.TextField(blank=True)
    academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.SET_NULL, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'library_acquisitions'
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.acquisition_id}: {self.title}"


class LibraryDonation(models.Model):
    donation_id = models.CharField(max_length=20, unique=True)
    donor_name = models.CharField(max_length=200)
    donor_contact = models.CharField(max_length=20, blank=True)
    donation_date = models.DateField(auto_now_add=True)
    book_count = models.IntegerField(default=1)
    estimated_value = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    reference_number = models.CharField(max_length=50, blank=True)
    remarks = models.TextField(blank=True)
    received_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.SET_NULL, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'library_donations'
        ordering = ['-donation_date']

    def __str__(self):
        return f"{self.donation_id}: {self.donor_name}"


# ---------------------------------------------------------------------------
#  STOCK VERIFICATION
# ---------------------------------------------------------------------------

class LibraryStockVerification(models.Model):
    STATUS_CHOICES = [
        ('draft', 'Draft'),
        ('in_progress', 'In Progress'),
        ('completed', 'Completed'),
        ('approved', 'Approved'),
    ]

    verification_id = models.CharField(max_length=20, unique=True)
    title = models.CharField(max_length=200)
    location = models.ForeignKey(LibraryLocation, on_delete=models.SET_NULL, null=True, blank=True)
    category = models.ForeignKey(LibraryCategory, on_delete=models.SET_NULL, null=True, blank=True)
    status = models.CharField(max_length=15, choices=STATUS_CHOICES, default='draft')
    total_expected = models.IntegerField(default=0)
    total_found = models.IntegerField(default=0)
    total_missing = models.IntegerField(default=0)
    total_extra = models.IntegerField(default=0)
    total_damaged = models.IntegerField(default=0)
    started_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    approved_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='stock_verifications_approved')
    start_date = models.DateTimeField(null=True, blank=True)
    end_date = models.DateTimeField(null=True, blank=True)
    remarks = models.TextField(blank=True)
    academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.SET_NULL, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'library_stock_verifications'
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.verification_id}: {self.title}"


class LibraryStockItem(models.Model):
    STATUS_CHOICES = [
        ('found', 'Found'),
        ('missing', 'Missing'),
        ('extra', 'Extra'),
        ('damaged', 'Damaged'),
        ('issued', 'Issued'),
    ]

    verification = models.ForeignKey(LibraryStockVerification, on_delete=models.CASCADE, related_name='items')
    copy = models.ForeignKey(BookCopy, on_delete=models.CASCADE, related_name='stock_items')
    expected_status = models.CharField(max_length=10, default='available')
    scanned_status = models.CharField(max_length=10, choices=STATUS_CHOICES, default='found')
    scanned_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    scanned_at = models.DateTimeField(null=True, blank=True)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'library_stock_items'
        unique_together = ['verification', 'copy']

    def __str__(self):
        return f"{self.verification} - {self.copy}"


# ---------------------------------------------------------------------------
#  LIBRARY VISITS
# ---------------------------------------------------------------------------

class LibraryVisit(models.Model):
    PURPOSE_CHOICES = [
        ('study', 'Study'),
        ('reading', 'Reading'),
        ('research', 'Research'),
        ('borrow', 'Borrow/Return'),
        ('digital', 'Digital Access'),
        ('other', 'Other'),
    ]

    member = models.ForeignKey(LibraryMember, on_delete=models.CASCADE, related_name='visits')
    visit_date = models.DateField(auto_now_add=True)
    entry_time = models.DateTimeField(auto_now_add=True)
    exit_time = models.DateTimeField(null=True, blank=True)
    purpose = models.CharField(max_length=10, choices=PURPOSE_CHOICES, default='study')
    class_section = models.CharField(max_length=50, blank=True)
    notes = models.TextField(blank=True)

    class Meta:
        db_table = 'library_visits'
        ordering = ['-entry_time']

    def __str__(self):
        return f"{self.member} - {self.visit_date}"

    @property
    def duration_minutes(self):
        if self.exit_time:
            return int((self.exit_time - self.entry_time).total_seconds() / 60)
        return None


# ---------------------------------------------------------------------------
#  LIBRARY SETTINGS (singleton)
# ---------------------------------------------------------------------------

class LibrarySetting(models.Model):
    library_name = models.CharField(max_length=200, default='School Library')
    library_code = models.CharField(max_length=10, default='LIB')
    logo = models.ImageField(upload_to='library/logos/', blank=True, null=True)
    address = models.TextField(blank=True)
    contact = models.CharField(max_length=20, blank=True)

    default_loan_days = models.IntegerField(default=7)
    default_max_books = models.IntegerField(default=2)
    default_renewal_limit = models.IntegerField(default=1)
    default_grace_period = models.IntegerField(default=0)
    default_fine_per_day = models.DecimalField(max_digits=6, decimal_places=2, default=5.00)
    default_max_fine = models.DecimalField(max_digits=8, decimal_places=2, default=500.00)

    barcode_prefix = models.CharField(max_length=10, default='LIB')
    barcode_separator = models.CharField(max_length=5, default='-')
    enable_qr_code = models.BooleanField(default=False)
    barcode_label_size = models.CharField(max_length=20, default='38x25mm')

    enable_opac = models.BooleanField(default=True)
    opac_show_availability = models.BooleanField(default=True)
    opac_show_location = models.BooleanField(default=True)
    opac_allow_reservation = models.BooleanField(default=True)

    due_reminder_days = models.IntegerField(default=2, help_text='Days before due date')
    overdue_reminder_days = models.IntegerField(default=1, help_text='Days after overdue')
    reservation_expiry_days = models.IntegerField(default=3)

    post_fine_to_fee_ledger = models.BooleanField(default=False)
    auto_mark_overdue = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'library_settings'
        verbose_name = 'Library Setting'
        verbose_name_plural = 'Library Settings'

    def __str__(self):
        return self.library_name

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)

    @classmethod
    def load(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj


# ---------------------------------------------------------------------------
#  AUDIT LOG
# ---------------------------------------------------------------------------

class LibraryAuditLog(models.Model):
    ACTION_CHOICES = [
        ('created', 'Created'),
        ('edited', 'Edited'),
        ('issued', 'Issued'),
        ('returned', 'Returned'),
        ('renewed', 'Renewed'),
        ('reserved', 'Reserved'),
        ('cancelled', 'Cancelled'),
        ('lost', 'Lost'),
        ('damaged', 'Damaged'),
        ('repaired', 'Repaired'),
        ('written_off', 'Written Off'),
        ('fine_created', 'Fine Created'),
        ('fine_paid', 'Fine Paid'),
        ('fine_waived', 'Fine Waived'),
        ('deleted', 'Deleted'),
    ]

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    action = models.CharField(max_length=20, choices=ACTION_CHOICES)
    module = models.CharField(max_length=50)
    object_id = models.CharField(max_length=20)
    object_repr = models.CharField(max_length=300)
    changes = models.JSONField(default=dict, blank=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.CharField(max_length=300, blank=True)
    timestamp = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'library_audit_logs'
        ordering = ['-timestamp']

    def __str__(self):
        return f"{self.action} on {self.module}:{self.object_id} by {self.user}"
