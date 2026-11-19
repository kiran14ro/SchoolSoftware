import random
from django.core.management.base import BaseCommand
from django.utils import timezone
from datetime import timedelta
from decimal import Decimal

from apps.library.models import (
    LibraryCategory, LibrarySubject, LibraryLanguage,
    LibraryLocation, LibraryRack, LibraryShelf,
    Author, Publisher, Book, BookCopy,
    LibraryMember, MembershipRule,
    LibraryIssue, LibraryFine, LibraryReservation,
    LibrarySupplier, LibraryVisit,
)
from apps.students.models import Student
from apps.hr.models import Employee


class Command(BaseCommand):
    help = 'Seed library module with sample data'

    def handle(self, *args, **options):
        self.stdout.write('Seeding library data...')

        # --- Categories ---
        categories = []
        for name in ['Fiction', 'Non-Fiction', 'Science', 'History', 'Mathematics', 'Computer Science', 'Literature', 'Philosophy']:
            cat, _ = LibraryCategory.objects.get_or_create(name=name)
            categories.append(cat)

        # --- Subjects ---
        subjects = []
        for name in ['Physics', 'Chemistry', 'Biology', 'Economics', 'Accountancy', 'Computer', 'Management']:
            sub, _ = LibrarySubject.objects.get_or_create(name=name)
            subjects.append(sub)

        # --- Languages ---
        languages = []
        for name in ['English', 'Nepali', 'Hindi']:
            lang, _ = LibraryLanguage.objects.get_or_create(name=name)
            languages.append(lang)

        # --- Locations ---
        locations = []
        for idx, name in enumerate(['Main Library', 'Reading Hall', 'Reference Section'], 1):
            loc, _ = LibraryLocation.objects.get_or_create(name=name, defaults={'code': f'LOC{idx:02d}'})
            locations.append(loc)
        main_lib = locations[0]

        # --- Racks ---
        racks = []
        for i in range(1, 6):
            rack, _ = LibraryRack.objects.get_or_create(location=main_lib, code=f'R{i:02d}', defaults={'label': f'Rack {i}'})
            racks.append(rack)

        # --- Shelves ---
        shelves = []
        for rack in racks:
            for i in range(1, 4):
                shelf, _ = LibraryShelf.objects.get_or_create(rack=rack, code=f'{rack.code}-S{i:02d}', defaults={'label': f'Shelf {i}'})
                shelves.append(shelf)

        # --- Authors ---
        authors = []
        for name in ['Ram Prasad', 'Sita Devi', 'Hari Bahadur', 'Gita Rai', 'Krishna Sharma', 'Maya Thapa', 'Bikash Gurung', 'Anita Koirala']:
            auth, _ = Author.objects.get_or_create(name=name)
            authors.append(auth)

        # --- Publishers ---
        publishers = []
        for name in ['Kathmandu Publishers', 'Himalayan Books', 'Nepal Education Press', 'Creative Minds', 'Academic House']:
            pub, _ = Publisher.objects.get_or_create(name=name)
            publishers.append(pub)

        # --- Suppliers ---
        suppliers = []
        for name in ['BookHub Nepal', 'Education Mart', 'Pustakalaya Suppliers', 'Global Books']:
            sup, _ = LibrarySupplier.objects.get_or_create(name=name, defaults={'is_active': True})
            suppliers.append(sup)

        # --- Membership Rules ---
        MembershipRule.objects.get_or_create(
            member_type='student',
            defaults={'loan_days': 14, 'grace_period_days': 3, 'fine_per_day': Decimal('5.00'), 'max_books': 3, 'max_overdue_allowed': 2}
        )
        MembershipRule.objects.get_or_create(
            member_type='staff',
            defaults={'loan_days': 21, 'grace_period_days': 5, 'fine_per_day': Decimal('5.00'), 'max_books': 5, 'max_overdue_allowed': 3}
        )

        # --- Books & Copies ---
        books = []
        for i in range(1, 26):
            title = f'Sample Book {i}'
            book, _ = Book.objects.get_or_create(
                title=title,
                defaults={
                    'subtitle': f'Subtitle {i}',
                    'isbn': f'978-3-{i:05d}-{random.randint(0,9)}-{random.randint(0,9)}-{random.randint(0,9)}',
                    'isbn_10': f'3-{i:05d}-{random.randint(0,9)}-{random.randint(0,9)}',
                    'code': f'BK{i:04d}',
                    'author': random.choice(authors),
                    'publisher': random.choice(publishers),
                    'category': random.choice(categories),
                    'subject': random.choice(subjects),
                    'language': random.choice(languages),
                    'edition': random.choice(['1st', '2nd', '3rd']),
                    'volume': f'Vol {random.randint(1,3)}',
                    'publication_year': str(random.randint(2010, 2023)),
                    'pages': random.randint(100, 500),
                    'price': Decimal(str(random.randint(200, 1200)) + '.00'),
                    'description': f'This is a sample book {i} for testing purposes.',
                    'keywords': 'sample, test, library',
                    'dewey_decimal': f'{random.randint(100, 999)}.{random.randint(10, 99)}',
                    'accession_prefix': 'ACC',
                    'total_copies': 3,
                    'available_copies': 3,
                    'issued_copies': 0,
                    'lost_copies': 0,
                    'damaged_copies': 0,
                    'is_active': True,
                }
            )
            books.append(book)

            # Create copies for each book
            for c in range(1, 4):
                accession = f'ACC-{book.id}-{c:04d}'
                barcode = f'{book.code}-{c:03d}'
                copy, _ = BookCopy.objects.get_or_create(
                    book=book,
                    accession_number=accession,
                    defaults={
                        'barcode': barcode,
                        'status': 'available',
                        'condition': random.choice(['new', 'good', 'fair']),
                        'purchase_price': Decimal(str(random.randint(200, 1200)) + '.00'),
                        'purchase_date': timezone.now().date(),
                        'supplier': random.choice(suppliers) if suppliers else None,
                        'location': main_lib,
                        'rack': random.choice(racks),
                        'shelf': random.choice(shelves),
                        'acquisition_type': 'purchase',
                        'notes': '',
                        'is_active': True,
                    }
                )

        # --- Students & Employees for Members ---
        students = list(Student.objects.filter(is_active=True)[:20])
        employees = list(Employee.objects.filter(is_active=True)[:10])

        # --- Members ---
        members = []
        for s in students:
            member, _ = LibraryMember.objects.get_or_create(
                member_type='student',
                student=s,
                defaults={
                    'member_id': f'STU-{s.id:04d}',
                    'card_number': f'CARD-{s.id:05d}',
                    'status': 'active',
                    'max_books': 3,
                }
            )
            members.append(member)

        for e in employees:
            member, _ = LibraryMember.objects.get_or_create(
                member_type='staff',
                employee=e,
                defaults={
                    'member_id': f'EMP-{e.id:04d}',
                    'card_number': f'CARD-EMP-{e.id:05d}',
                    'status': 'active',
                    'max_books': 5,
                }
            )
            members.append(member)

        if not members:
            self.stdout.write(self.style.WARNING('No students/employees found. Skipping issues, fines, reservations, visits.'))
            self.stdout.write(self.style.SUCCESS('Library seed data created successfully!'))
            return

        # --- Issues ---
        for _ in range(15):
            member = random.choice(members)
            book = random.choice(books)
            copies = BookCopy.objects.filter(book=book, status='available')
            if not copies.exists():
                continue
            copy = random.choice(list(copies))
            issue_date = timezone.now().date()
            due_date = issue_date + timedelta(days=14)
            issue, created = LibraryIssue.objects.get_or_create(
                member=member,
                copy=copy,
                defaults={
                    'book': book,
                    'issue_id': f'ISS-{random.randint(1000, 9999)}',
                    'issue_date': issue_date,
                    'due_date': due_date,
                    'status': random.choice(['issued', 'overdue', 'returned']),
                    'issued_by': None,
                }
            )
            if created:
                copy.status = 'issued' if issue.status in ('issued', 'overdue') else 'available'
                copy.save(update_fields=['status'])
                book.recalculate_copies()

        # --- Fines ---
        for _ in range(8):
            member = random.choice(members)
            issue = LibraryIssue.objects.filter(member=member, status='overdue').first()
            if not issue:
                issue = LibraryIssue.objects.filter(member=member).first()
            if not issue:
                continue
            fine, _ = LibraryFine.objects.get_or_create(
                member=member,
                issue=issue,
                defaults={
                    'fine_id': f'FIN-{random.randint(1000, 9999)}',
                    'original_amount': Decimal(str(random.randint(10, 200)) + '.00'),
                }
            )

        # --- Reservations ---
        for _ in range(5):
            member = random.choice(members)
            book = random.choice(books)
            LibraryReservation.objects.get_or_create(
                member=member,
                book=book,
                defaults={
                    'reservation_id': f'RES-{random.randint(1000, 9999)}',
                    'status': 'pending',
                    'queue_position': LibraryReservation.objects.filter(book=book, status='pending').count() + 1,
                }
            )

        # --- Visits ---
        for _ in range(10):
            member = random.choice(members)
            LibraryVisit.objects.get_or_create(
                member=member,
                visit_date=timezone.now().date(),
                defaults={
                    'purpose': random.choice(['study', 'research', 'reading', 'borrowing']),
                }
            )

        self.stdout.write(self.style.SUCCESS('Library seed data created successfully!'))
