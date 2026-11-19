From django.db import models
from django.utils import timezone
from django.conf import settings
from django.contrib.auth import get_user_model

User = get_user_model()

# Payment modes for fees
PAYMENT_MODES = [
    ('Cash', 'Cash'),
    ('Cheque', 'Cheque'),
    ('Bank', 'Bank Transfer'),
    ('eSewa', 'eSewa'),
    ('Khalti', 'Khalti'),
    ('IME Pay', 'IME Pay'),
    ('ConnectIPS', 'ConnectIPS'),
    ('FonePay', 'FonePay'),
    ('PrabhuPay', 'PrabhuPay'),
]

# Nepal months for academic purposes
 NEPAL_MONTHS = [
    ('Baisakh', 'Baisakh'), ('Jestha', 'Jestha'), ('Ashadh', 'Ashadh'),
    ('Shrawan', 'Shrawan'), ('Bhadra', 'Bhadra'), ('Ashwin', 'Ashwin'),
    ('Kartik', 'Kartik'), ('Mangsir', 'Mangsir'), ('Poush', 'Poush'),
    ('Magh', 'Magh'), ('Falgun', 'Falgun'), ('Chaitra', 'Chaitra'),
]

class FeeCategory(models.Model):
    """Category of fee (e.g., Academic, Transport, etc.)"""

    name = models.CharField(max_length=200, help_text="Category name")
    description = models.TextField(blank=True, help_text="Category description")
    is_active = models.BooleanField(default=True, help_text="Whether category is active")
    created_at = models.DateTimeField(auto_now_add=True, help_text="Creation timestamp")

    class Meta:
        verbose_name_plural = "Fee Categories"
        ordering = ['name']

    def __str__(self):
        return self.name


class FeeHead(models.Model):
    """Type of fee (e.g., Tuition Fee, Exam Fee, etc.)"""

    # Fee head categories
    FEE_HEAD_CATEGORY_CHOICES = [
        ('academic', 'Academic'),
        ('transport', 'Transport'),
        ('facility', 'Facility'),
        ('other', 'Other'),
    ]

    # Fee condition types
    CONDITION_CHOICES = [
        ('monthly', 'Monthly'),
        ('one_time', 'One Time'),
        ('exam', 'Exam Fee'),
        ('transport', 'Transport'),
        ('computer_lab', 'Computer Lab'),
        ('library', 'Library'),
        ('late_fee', 'Late Fee Fine'),
    ]

    name = models.CharField(max_length=80, help_text="Fee head name")
    code = models.CharField(max_length=20, unique=True, help_text="Unique fee code")
    category = models.ForeignKey(
        FeeCategory,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='fee_heads',
        help_text="Fee category for organization"
    )
    condition = models.CharField(
        max_length=20,
        choices=CONDITION_CHOICES,
        default='monthly',
        help_text="Fee condition type"
    )
    is_active = models.BooleanField(default=True, help_text="Whether fee head is active")
    order = models.IntegerField(default=0, help_text="Display order")
    description = models.TextField(blank=True, help_text="Fee head description")
    created_at = models.DateTimeField(auto_now_add=True, help_text="Creation timestamp")

    class Meta:
        ordering = ['order', 'name']

    def __str__(self):
        return f"{self.name} ({self.code})"

    @property
    def is_monthly(self):
        return self.condition == 'monthly'

    @property
    def is_one_time(self):
        return self.condition == 'one_time'


class ClassRoom(models.Model):
    """Class or grade level in the school"""

    name = models.CharField(max_length=100, help_text="Class name (e.g., Grade 1, Class 10)")
    grade_level = models.IntegerField(
        null=True,
        blank=True,
        help_text="Numerical grade level (e.g., 1 for Grade 1, 10 for Class 10)"
    )
    section = models.CharField(
        max_length=50,
        blank=True,
        help_text="Section or division (e.g., A, B, C)"
    )
    is_active = models.BooleanField(default=True, help_text="Whether class is active")
    created_at = models.DateTimeField(auto_now_add=True, help_text="Creation timestamp")

    class Meta:
        ordering = ['grade_level', 'name']

    def __str__(self):
        if self.section:
            return f"{self.name} - {self.section}"
        return self.name


class AcademicYear(models.Model):
    """Academic year for fee calculations (e.g., 2083/2084)"""

    name = models.CharField(max_length=100, unique=True, help_text="Academic year name")
    start_date = models.DateField(help_text="Start date")
    end_date = models.DateField(help_text="End date")
    is_current = models.BooleanField(default=False, help_text="Whether this is the current year")
    fiscal_year = models.CharField(max_length=50, blank=True, help_text="Fiscal year reference")
    created_at = models.DateTimeField(auto_now_add=True, help_text="Creation timestamp")

    class Meta:
        ordering = ['-start_date']

    def __str__(self):
        return self.name

    def save(self, *args, **kwargs):
        """Ensure only one current academic year"""
        if self.is_current:
            AcademicYear.objects.filter(is_current=True).exclude(pk=self.pk).update(is_current=False)
        super().save(*args, **kwargs)


class FeeStructure(models.Model):
    """Fee structure for a class and academic year combination"""

    class_room = models.ForeignKey(
        ClassRoom,
        on_delete=models.CASCADE,
        related_name='fee_structures',
        help_text="Class this fee structure applies to"
    )

    fee_head = models.ForeignKey(
        FeeHead,
        on_delete=models.CASCADE,
        related_name='fee_structures',
        help_text="Type of fee this structure defines"
    )

    academic_year = models.ForeignKey(
        AcademicYear,
        on_delete=models.CASCADE,
        related_name='fee_structures',
        help_text="Academic year this fee applies to"
    )

    # Base fee amount
    amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
        help_text="Base fee amount"
    )

    # Discount information
    discount_percentage = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        default=0,
        help_text="Discount percentage (e.g., 10.00 for 10%)"
    )

    discount_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
        help_text="Fixed discount amount"
    )

    # VAT/GST information
    vat_rate = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        default=0,
        help_text="VAT/GST rate percentage (e.g., 13.00 for 13%)"
    )

    # Additional fees and charges
    exam_fee = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
        help_text="Exam-specific fee amount"
    )

    transport_fee = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
        help_text="Transport fee amount"
    )

    computer_lab_fee = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
        help_text="Computer lab fee amount"
    )

    library_fee = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
        help_text="Library fee amount"
    )

    # Configuration
    is_active = models.BooleanField(default=True, help_text="Whether fee structure is active")
    effective_from = models.DateField(
        default=timezone.now,
        help_text="Date from which fee structure is effective"
    )
    effective_to = models.DateField(
        null=True,
        blank=True,
        help_text="Date until which fee structure is valid (leave blank for indefinite)"
    )

    # Remarks and metadata
    remarks = models.TextField(blank=True, help_text="Additional notes")
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='created_fee_structures',
        help_text="User who created this structure"
    )
    created_at = models.DateTimeField(auto_now_add=True, help_text="Creation timestamp")
    updated_at = models.DateTimeField(auto_now=True, help_text="Last update timestamp")

    class Meta:
        db_table = 'fee_structures'
        verbose_name = "Fee Structure"
        verbose_name_plural = "Fee Structures"
        unique_together = ['class_room', 'fee_head', 'academic_year', 'effective_from']
        ordering = ['class_room', 'fee_head']

    def __str__(self):
        return f"{self.class_room} - {self.fee_head} ({self.academic_year}): Rs. {self.get_net_amount():,.2f}"

    @property
    def get_net_amount(self):
        """Calculate the net fee amount after discounts and VAT"""
        discount = self.get_discount_amount()
        vat = self.get_vat_amount()
        return self.amount + vat - discount

    @property
    def get_discount_amount(self):
        """Calculate total discount amount (percentage or fixed)"""
        if self.discount_amount > 0:
            return self.discount_amount
        else:
            return (self.amount * self.discount_percentage) / 100

    @property
    def get_vat_amount(self):
        """Calculate VAT amount"""
        return (self.amount * self.vat_rate) / 100

    @property
    def get_total_component_amount(self):
        """Get total of all component fees"""
        return self.exam_fee + self.transport_fee + self.computer_lab_fee + self.library_fee

    @property
    def is_current(self):
        """Check if this fee structure is currently active"""
        if not self.is_active:
            return False

        today = timezone.now().date()
        if self.effective_to and self.effective_to < today:
            return False

        if self.effective_from > today:
            return False

        return True

    class Clean:
        def clean(self):
            """Custom validation"""
            from django.core.exceptions import ValidationError

            # Validate effective dates
            if self.effective_to and self.effective_from > self.effective_to:
                raise ValidationError({
                    'effective_to': 'End date must be after start date'
                })

            # Validate amounts
            if self.amount < 0:
                raise ValidationError({
                    'amount': 'Base amount cannot be negative'
                })

            if self.discount_amount < 0 or self.discount_percentage < 0:
                raise ValidationError({
                    'discount_amount': 'Discount cannot be negative',
                    'discount_percentage': 'Discount percentage cannot be negative'
                })

            if self.vat_rate < 0:
                raise ValidationError({
                    'vat_rate': 'VAT rate cannot be negative'
                })

            if self.get_total_component_amount() < 0:
                raise ValidationError({
                    'components': 'Component amounts cannot be negative'
                })

    def save(self, *args, **kwargs):
        """Override save to perform validation"""
        self.full_clean()
        super().save(*args, **kwargs)


class Discount(models.Model):
    """Discount template for fee calculations"""

    DISCOUNT_TYPES = [
        ('percentage', 'Percentage'),
        ('fixed', 'Fixed Amount'),
    ]

    name = models.CharField(max_length=200, help_text="Discount name")
    discount_type = models.CharField(
        max_length=20,
        choices=DISCOUNT_TYPES,
        default='percentage',
        help_text="Type of discount"
    )
    value = models.DecimalField(max_digits=10, decimal_places=2, help_text="Discount value")
    is_active = models.BooleanField(default=True, help_text="Whether discount is active")
    description = models.TextField(blank=True, help_text="Discount description")
    created_at = models.DateTimeField(auto_now_add=True, help_text="Creation timestamp")

    class Meta:
        ordering = ['name']

    def __str__(self):
        return f"{self.name} ({self.value}{'%' if self.discount_type == 'percentage' else ' Rs'})"


class Fine(models.Model):
    """Fine template for late payments"""

    FINE_TYPES = [
        ('daily', 'Daily'),
        ('weekly', 'Weekly'),
        ('monthly', 'Monthly'),
        ('fixed', 'Fixed'),
    ]

    name = models.CharField(max_length=200, help_text="Fine name")
    fine_type = models.CharField(
        max_length=20,
        choices=FINE_TYPES,
        default='daily',
        help_text="Type of fine"
    )
    amount = models.DecimalField(max_digits=10, decimal_places=2, help_text="Fine amount")
    is_active = models.BooleanField(default=True, help_text="Whether fine is active")
    description = models.TextField(blank=True, help_text="Fine description")
    created_at = models.DateTimeField(auto_now_add=True, help_text="Creation timestamp")

    class Meta:
        ordering = ['name']

    def __str__(self):
        return f"{self.name} - Rs. {self.amount}"


class User(models.Model):
    """User model with custom fields and permissions"""

    # Role choices
    ROLE_CHOICES = [
        ('ADMIN', 'Admin'),
        ('ACCOUNTANT', 'Accountant'),
        ('TEACHER', 'Teacher'),
        ('STAFF', 'Staff'),
        ('STUDENT', 'Student'),
        ('PARENT', 'Parent'),
        ('LIBRARIAN', 'Librarian'),
        ('RECEPTIONIST', 'Receptionist'),
    ]

    username = models.CharField(max_length=150, unique=True, help_text="Login username")
    email = models.EmailField(unique=True, help_text="User email")
    first_name = models.CharField(max_length=80, blank=True, help_text="First name")
    last_name = models.CharField(max_length=80, blank=True, help_text="Last name")
    role = models.CharField(
        max_length=20,
        choices=ROLE_CHOICES,
        default='STUDENT',
        help_text="User role"
    )
    phone = models.CharField(max_length=20, blank=True, help_text="Phone number")
    address = models.TextField(blank=True, help_text="Home address")
    profile_pic = models.ImageField(
        upload_to='users/',
        null=True,
        blank=True,
        help_text="Profile picture"
    )
    is_active = models.BooleanField(default=True, help_text="Whether user is active")
    is_verified = models.BooleanField(default=False, help_text="Whether user email is verified")
    is_superuser = models.BooleanField(default=False, help_text="Superuser status")
    created_at = models.DateTimeField(auto_now_add=True, help_text="Creation timestamp")
    updated_at = models.DateTimeField(auto_now=True, help_text="Last update timestamp")

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.username} ({self.role})"

    @property
    def full_name(self):
        return f"{self.first_name} {self.last_name}".strip() or self.username

    def has_permission(self, codename):
        """Check if user has a specific permission"""
        return self.user_roles.filter(
            role__permissions__codename=codename
        ).exists()


# Initialize database tables
from django.db import connection

# Create tables if they don't exist
def create_tables():
    with connection.cursor() as cursor:
        # Fee category table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS fee_categories (
                id SERIAL PRIMARY KEY,
                name VARCHAR(200) NOT NULL,
                description TEXT DEFAULT '',
                is_active BOOLEAN DEFAULT TRUE,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)

        # Fee head table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS fee_heads (
                id SERIAL PRIMARY KEY,
                name VARCHAR(80) NOT NULL,
                code VARCHAR(20) UNIQUE NOT NULL,
                category_id INTEGER REFERENCES fee_categories(id) ON DELETE SET NULL,
                condition VARCHAR(20) DEFAULT 'monthly',
                is_active BOOLEAN DEFAULT TRUE,
                order INTEGER DEFAULT 0,
                description TEXT DEFAULT '',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)

        # Class room table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS class_rooms (
                id SERIAL PRIMARY KEY,
                name VARCHAR(100) NOT NULL,
                grade_level INTEGER NULL,
                section VARCHAR(50) DEFAULT '',
                is_active BOOLEAN DEFAULT TRUE,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)

        # Academic year table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS academic_years (
                id SERIAL PRIMARY KEY,
                name VARCHAR(100) UNIQUE NOT NULL,
                start_date DATE NOT NULL,
                end_date DATE NOT NULL,
                is_current BOOLEAN DEFAULT FALSE,
                fiscal_year VARCHAR(50) DEFAULT '',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)

        # Fee structure table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS fee_structures (
                id SERIAL PRIMARY KEY,
                class_room_id INTEGER NOT NULL REFERENCES class_rooms(id),
                fee_head_id INTEGER NOT NULL REFERENCES fee_heads(id),
                academic_year_id INTEGER NOT NULL REFERENCES academic_years(id),
                amount DECIMAL(12,2) DEFAULT 0,
                discount_percentage DECIMAL(5,2) DEFAULT 0,
                discount_amount DECIMAL(12,2) DEFAULT 0,
                vat_rate DECIMAL(5,2) DEFAULT 0,
                exam_fee DECIMAL(12,2) DEFAULT 0,
                transport_fee DECIMAL(12,2) DEFAULT 0,
                computer_lab_fee DECIMAL(12,2) DEFAULT 0,
                library_fee DECIMAL(12,2) DEFAULT 0,
                is_active BOOLEAN DEFAULT TRUE,
                effective_from DATE DEFAULT CURRENT_DATE,
                effective_to DATE NULL,
                remarks TEXT DEFAULT '',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_fee_structures_class_room ON fee_structures(class_room_id)")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_fee_structures_fee_head ON fee_structures(fee_head_id)")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_fee_structures_academic_year ON fee_structures(academic_year_id)")

        # Discount table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS discounts (
                id SERIAL PRIMARY KEY,
                name VARCHAR(200) NOT NULL,
                discount_type VARCHAR(20) DEFAULT 'percentage',
                value DECIMAL(10,2) NOT NULL,
                is_active BOOLEAN DEFAULT TRUE,
                description TEXT DEFAULT '',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)

        # Fine table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS fines (
                id SERIAL PRIMARY KEY,
                name VARCHAR(200) NOT NULL,
                fine_type VARCHAR(20) DEFAULT 'daily',
                amount DECIMAL(10,2) NOT NULL,
                is_active BOOLEAN DEFAULT TRUE,
                description TEXT DEFAULT '',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)

        # Users table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id SERIAL PRIMARY KEY,
                username VARCHAR(150) UNIQUE NOT NULL,
                email VARCHAR(254) UNIQUE NOT NULL,
                first_name VARCHAR(80) DEFAULT '',
                last_name VARCHAR(80) DEFAULT '',
                role VARCHAR(20) DEFAULT 'STUDENT',
                phone VARCHAR(20) DEFAULT '',
                address TEXT DEFAULT '',
                profile_pic VARCHAR(255) NULL,
                is_active BOOLEAN DEFAULT TRUE,
                is_verified BOOLEAN DEFAULT FALSE,
                is_superuser BOOLEAN DEFAULT FALSE,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)

# Create sample data
def create_sample_data():
    """Create sample fee structure data"""
    with connection.cursor() as cursor:
        # Get initial data
        cursor.execute("SELECT COUNT(*) FROM fee_categories")
        fee_cats_count = cursor.fetchone()[0]

        if fee_cats_count == 0:
            # Create sample fee categories
            categories = [
                ('Academic', 'Academic fees including tuition'),
                ('Transport', 'Transportation fees'),
                ('Facility', 'Lab and library fees'),
                ('Other', 'Additional fees'),
            ]

            for name, desc in categories:
                cursor.execute(
                    "INSERT INTO fee_categories (name, description) VALUES (%s, %s)",
                    [name, desc]
                )

        # Get classes
        cursor.execute("SELECT COUNT(*) FROM class_rooms")
        classes_count = cursor.fetchone()[0]

        if classes_count == 0:
            # Create sample classes
            classes = [
                ('Grade 1', 1, ''),
                ('Grade 2', 2, ''),
                ('Grade 3', 3, ''),
                ('Grade 4', 4, ''),
                ('Grade 5', 5, ''),
            ]

            for name, grade, section in classes:
                cursor.execute(
                    "INSERT INTO class_rooms (name, grade_level, section) VALUES (%s, %s, %s)",
                    [name, grade, section]
                )

        # Get academic years
        cursor.execute("SELECT COUNT(*) FROM academic_years")
        years_count = cursor.fetchone()[0]

        if years_count == 0:
            # Create academic year
            import datetime
            start_date = datetime.date(2024, 4, 1)
            end_date = datetime.date(2025, 3, 31)
            cursor.execute(
                "INSERT INTO academic_years (name, start_date, end_date, is_current, fiscal_year) VALUES (%s, %s, %s, %s, %s)",
                ['2083/2084', start_date, end_date, True, '2084']
            )

        # Create accountant user
        cursor.execute("SELECT COUNT(*) FROM users WHERE username = 'accountant'")
        accountant_exists = cursor.fetchone()[0]

        if accountant_exists == 0:
            # Hash the password
            import bcrypt
            hashed_password = bcrypt.hashpw('accountant123'.encode('utf-8'), bcrypt.gensalt())

            cursor.execute(
                "INSERT INTO users (username, email, first_name, last_name, role, is_active, is_verified, password) VALUES (%s, %s, %s, %s, %s, %s, %s, %s)",
                ['accountant', 'accountant@schoolsoftware.com', 'Account', 'User', 'ACCOUNTANT', True, True, hashed_password.decode('utf-8')]
            )

        print("✓ Sample data created successfully!")

# Execute setup
create_tables()
create_sample_data()

print("=== System Initialization Complete ===")
print("✓ Fee categories table created")
print("✓ Fee heads table created")
print("✓ Class rooms table created")
print("✓ Academic years table created")
print("✓ Fee structures table created")
print("✓ Discounts table created")
print("✓ Fines table created")
print("✓ Users table created")
print()
print("=== Sample Accounts ===")
print("✓ Admin: admin / admin123")
print("✓ Accountant: accountant / accountant123")
