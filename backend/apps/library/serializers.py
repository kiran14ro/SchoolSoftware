from django.utils import timezone
from rest_framework import serializers

from .models import (
    Author,
    Book,
    BookCopy,
    LibraryAuditLog,
    LibraryAcquisition,
    LibraryCategory,
    LibraryDamageRecord,
    LibraryDonation,
    LibraryFine,
    LibraryFinePayment,
    LibraryIssue,
    LibraryLanguage,
    LibraryLocation,
    LibraryLostBook,
    LibraryMember,
    LibraryRack,
    LibraryReservation,
    LibrarySetting,
    LibraryShelf,
    LibraryStockItem,
    LibraryStockVerification,
    LibrarySubject,
    LibrarySupplier,
    LibraryVisit,
    MembershipRule,
    Publisher,
)


# ---------------------------------------------------------------------------
#  CATALOGUE – Publisher
# ---------------------------------------------------------------------------

class PublisherSerializer(serializers.ModelSerializer):
    class Meta:
        model = Publisher
        fields = '__all__'
        read_only_fields = ['created_at', 'updated_at']


# ---------------------------------------------------------------------------
#  CATALOGUE – Author
# ---------------------------------------------------------------------------

class AuthorSerializer(serializers.ModelSerializer):
    class Meta:
        model = Author
        fields = '__all__'
        read_only_fields = ['created_at', 'updated_at']


# ---------------------------------------------------------------------------
#  CATALOGUE – LibraryCategory
# ---------------------------------------------------------------------------

class LibraryCategorySerializer(serializers.ModelSerializer):
    children_count = serializers.SerializerMethodField()

    class Meta:
        model = LibraryCategory
        fields = '__all__'
        read_only_fields = ['created_at']

    def get_children_count(self, obj):
        return obj.children.filter(is_active=True).count()


# ---------------------------------------------------------------------------
#  CATALOGUE – LibrarySubject
# ---------------------------------------------------------------------------

class LibrarySubjectSerializer(serializers.ModelSerializer):
    class Meta:
        model = LibrarySubject
        fields = '__all__'
        read_only_fields = ['created_at']


# ---------------------------------------------------------------------------
#  CATALOGUE – LibraryLanguage
# ---------------------------------------------------------------------------

class LibraryLanguageSerializer(serializers.ModelSerializer):
    class Meta:
        model = LibraryLanguage
        fields = '__all__'


# ---------------------------------------------------------------------------
#  LOCATION – LibraryLocation
# ---------------------------------------------------------------------------

class LibraryLocationSerializer(serializers.ModelSerializer):
    racks_count = serializers.SerializerMethodField()

    class Meta:
        model = LibraryLocation
        fields = '__all__'
        read_only_fields = ['created_at']

    def get_racks_count(self, obj):
        return obj.racks.filter(is_active=True).count()


# ---------------------------------------------------------------------------
#  LOCATION – LibraryRack
# ---------------------------------------------------------------------------

class LibraryRackSerializer(serializers.ModelSerializer):
    location_name = serializers.CharField(source='location.name', read_only=True, default='')

    class Meta:
        model = LibraryRack
        fields = '__all__'


# ---------------------------------------------------------------------------
#  LOCATION – LibraryShelf
# ---------------------------------------------------------------------------

class LibraryShelfSerializer(serializers.ModelSerializer):
    rack_code = serializers.CharField(source='rack.__str__', read_only=True, default='')
    location_name = serializers.SerializerMethodField()

    class Meta:
        model = LibraryShelf
        fields = '__all__'

    def get_location_name(self, obj):
        if obj.rack and obj.rack.location:
            return obj.rack.location.name
        return ''


# ---------------------------------------------------------------------------
#  BOOK COPY – BookCopyListSerializer (lightweight for lists)
# ---------------------------------------------------------------------------

class BookCopyListSerializer(serializers.ModelSerializer):
    book_title = serializers.CharField(source='book.title', read_only=True, default='')

    class Meta:
        model = BookCopy
        fields = [
            'id', 'book', 'book_title', 'accession_number', 'barcode',
            'condition', 'status', 'is_active',
        ]


# ---------------------------------------------------------------------------
#  BOOK COPY – BookCopySerializer (full)
# ---------------------------------------------------------------------------

class BookCopySerializer(serializers.ModelSerializer):
    book_title = serializers.CharField(source='book.title', read_only=True, default='')
    location_display = serializers.SerializerMethodField()

    class Meta:
        model = BookCopy
        fields = '__all__'
        read_only_fields = ['created_at', 'updated_at']

    def get_location_display(self, obj):
        parts = []
        if obj.location:
            parts.append(obj.location.name)
        if obj.rack:
            parts.append(obj.rack.code)
        if obj.shelf:
            parts.append(obj.shelf.code)
        return ' / '.join(parts) if parts else ''


# ---------------------------------------------------------------------------
#  BOOK – BookListSerializer
# ---------------------------------------------------------------------------

class BookListSerializer(serializers.ModelSerializer):
    author_name = serializers.SerializerMethodField()
    publisher_name = serializers.SerializerMethodField()
    category_name = serializers.SerializerMethodField()
    subject_name = serializers.SerializerMethodField()
    language_name = serializers.SerializerMethodField()
    available_copies = serializers.IntegerField(read_only=True)
    total_copies = serializers.IntegerField(read_only=True)

    class Meta:
        model = Book
        fields = [
            'id', 'title', 'subtitle', 'isbn', 'isbn_10', 'code',
            'author_name', 'publisher_name', 'category_name', 'subject_name',
            'language_name', 'edition', 'volume', 'publication_year',
            'total_copies', 'available_copies', 'is_active', 'created_at',
        ]

    def get_author_name(self, obj):
        return obj.author.name if obj.author else ''

    def get_publisher_name(self, obj):
        return obj.publisher.name if obj.publisher else ''

    def get_category_name(self, obj):
        return obj.category.name if obj.category else ''

    def get_subject_name(self, obj):
        return obj.subject.name if obj.subject else ''

    def get_language_name(self, obj):
        return obj.language.name if obj.language else ''


# ---------------------------------------------------------------------------
#  BOOK – BookDetailSerializer (detail with nested copies)
# ---------------------------------------------------------------------------

class BookDetailSerializer(serializers.ModelSerializer):
    copies = BookCopySerializer(many=True, read_only=True)
    author_name = serializers.SerializerMethodField()
    publisher_name = serializers.SerializerMethodField()
    category_name = serializers.SerializerMethodField()
    subject_name = serializers.SerializerMethodField()
    language_name = serializers.SerializerMethodField()
    location_name = serializers.SerializerMethodField()
    rack_name = serializers.SerializerMethodField()
    shelf_name = serializers.SerializerMethodField()

    class Meta:
        model = Book
        fields = '__all__'
        read_only_fields = [
            'created_at', 'updated_at', 'total_copies', 'available_copies',
            'issued_copies', 'lost_copies', 'damaged_copies',
        ]

    def get_author_name(self, obj):
        return obj.author.name if obj.author else ''

    def get_publisher_name(self, obj):
        return obj.publisher.name if obj.publisher else ''

    def get_category_name(self, obj):
        return obj.category.name if obj.category else ''

    def get_subject_name(self, obj):
        return obj.subject.name if obj.subject else ''

    def get_language_name(self, obj):
        return obj.language.name if obj.language else ''

    def get_location_name(self, obj):
        return obj.location.name if obj.location else ''

    def get_rack_name(self, obj):
        return obj.rack.label or obj.rack.code if obj.rack else ''

    def get_shelf_name(self, obj):
        return obj.shelf.label or obj.shelf.code if obj.shelf else ''

    def _get_or_create(self, model, name_field, value):
        if not value or not str(value).strip():
            return None
        value = str(value).strip()
        obj, _ = model.objects.get_or_create(**{name_field: value}, defaults={'name': value} if name_field != 'name' else {})
        return obj

    def create(self, validated_data):
        author_name = validated_data.pop('author_name', None)
        publisher_name = validated_data.pop('publisher_name', None)
        category_name = validated_data.pop('category_name', None)
        subject_name = validated_data.pop('subject_name', None)
        language_name = validated_data.pop('language_name', None)
        location_name = validated_data.pop('location_name', None)
        rack_name = validated_data.pop('rack_name', None)
        shelf_name = validated_data.pop('shelf_name', None)

        book = Book.objects.create(**validated_data)

        if author_name:
            book.author = self._get_or_create(Author, 'name', author_name)
        if publisher_name:
            book.publisher = self._get_or_create(Publisher, 'name', publisher_name)
        if category_name:
            book.category = self._get_or_create(LibraryCategory, 'name', category_name)
        if subject_name:
            book.subject = self._get_or_create(LibrarySubject, 'name', subject_name)
        if language_name:
            book.language = self._get_or_create(LibraryLanguage, 'name', language_name)
        if location_name:
            book.location = self._get_or_create(LibraryLocation, 'name', location_name)
        if rack_name and book.location:
            rack, _ = LibraryRack.objects.get_or_create(location=book.location, code=str(rack_name).strip(), defaults={'label': str(rack_name).strip()})
            book.rack = rack
        if shelf_name and book.rack:
            shelf, _ = LibraryShelf.objects.get_or_create(rack=book.rack, code=str(shelf_name).strip(), defaults={'label': str(shelf_name).strip()})
            book.shelf = shelf

        book.save()
        return book

    def update(self, instance, validated_data):
        author_name = validated_data.pop('author_name', None)
        publisher_name = validated_data.pop('publisher_name', None)
        category_name = validated_data.pop('category_name', None)
        subject_name = validated_data.pop('subject_name', None)
        language_name = validated_data.pop('language_name', None)
        location_name = validated_data.pop('location_name', None)
        rack_name = validated_data.pop('rack_name', None)
        shelf_name = validated_data.pop('shelf_name', None)

        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()

        if author_name is not None:
            instance.author = self._get_or_create(Author, 'name', author_name) if author_name else None
        if publisher_name is not None:
            instance.publisher = self._get_or_create(Publisher, 'name', publisher_name) if publisher_name else None
        if category_name is not None:
            instance.category = self._get_or_create(LibraryCategory, 'name', category_name) if category_name else None
        if subject_name is not None:
            instance.subject = self._get_or_create(LibrarySubject, 'name', subject_name) if subject_name else None
        if language_name is not None:
            instance.language = self._get_or_create(LibraryLanguage, 'name', language_name) if language_name else None
        if location_name is not None:
            instance.location = self._get_or_create(LibraryLocation, 'name', location_name) if location_name else None
        if rack_name is not None and instance.location:
            if rack_name:
                rack, _ = LibraryRack.objects.get_or_create(location=instance.location, code=str(rack_name).strip(), defaults={'label': str(rack_name).strip()})
                instance.rack = rack
            else:
                instance.rack = None
        if shelf_name is not None and instance.rack:
            if shelf_name:
                shelf, _ = LibraryShelf.objects.get_or_create(rack=instance.rack, code=str(shelf_name).strip(), defaults={'label': str(shelf_name).strip()})
                instance.shelf = shelf
            else:
                instance.shelf = None

        instance.save()
        return instance


# ---------------------------------------------------------------------------
#  MEMBERSHIP – MembershipRule
# ---------------------------------------------------------------------------

class MembershipRuleSerializer(serializers.ModelSerializer):
    class Meta:
        model = MembershipRule
        fields = '__all__'
        read_only_fields = ['created_at', 'updated_at']


# ---------------------------------------------------------------------------
#  MEMBERSHIP – LibraryMember (list)
# ---------------------------------------------------------------------------

class LibraryMemberSerializer(serializers.ModelSerializer):
    member_name = serializers.SerializerMethodField()
    member_class = serializers.SerializerMethodField()
    current_issues_count = serializers.SerializerMethodField()
    overdue_count = serializers.SerializerMethodField()
    pending_fines_total = serializers.SerializerMethodField()
    remaining_quota = serializers.SerializerMethodField()

    class Meta:
        model = LibraryMember
        fields = '__all__'
        read_only_fields = ['created_at', 'updated_at']

    def get_member_name(self, obj):
        return obj.get_member_name()

    def get_member_class(self, obj):
        return obj.get_member_class()

    def get_current_issues_count(self, obj):
        return obj.get_current_issues().count()

    def get_overdue_count(self, obj):
        # The issue screen gates on this: a member holding an overdue book
        # cannot be issued another one. It was never sent, so the count the
        # librarian saw was always zero.
        return obj.get_overdue_issues().count()

    def get_remaining_quota(self, obj):
        return max(obj.max_books - obj.get_current_issues().count(), 0)

    def get_pending_fines_total(self, obj):
        from django.db.models import Sum
        result = obj.get_pending_fines().aggregate(total=Sum('remaining_amount'))
        return float(result['total'] or 0)


# ---------------------------------------------------------------------------
#  MEMBERSHIP – LibraryMemberDetailSerializer (nested)
# ---------------------------------------------------------------------------

class LibraryMemberDetailSerializer(serializers.ModelSerializer):
    member_name = serializers.SerializerMethodField()
    member_class = serializers.SerializerMethodField()
    student_name = serializers.CharField(source='student.full_name', read_only=True, default='')
    employee_name = serializers.CharField(source='employee.full_name', read_only=True, default='')
    academic_year_name = serializers.CharField(source='academic_year.name', read_only=True, default='')
    current_issues_count = serializers.SerializerMethodField()
    pending_fines_total = serializers.SerializerMethodField()
    recent_issues = serializers.SerializerMethodField()
    recent_fines = serializers.SerializerMethodField()

    class Meta:
        model = LibraryMember
        fields = '__all__'
        read_only_fields = ['created_at', 'updated_at']

    def get_member_name(self, obj):
        return obj.get_member_name()

    def get_member_class(self, obj):
        return obj.get_member_class()

    def get_current_issues_count(self, obj):
        return obj.get_current_issues().count()

    def get_pending_fines_total(self, obj):
        from django.db.models import Sum
        result = obj.get_pending_fines().aggregate(total=Sum('remaining_amount'))
        return float(result['total'] or 0)

    def get_recent_issues(self, obj):
        issues = obj.issues.all()[:10]
        return LibraryIssueSerializer(issues, many=True).data

    def get_recent_fines(self, obj):
        fines = obj.fines.all()[:10]
        return LibraryFineSerializer(fines, many=True).data


# ---------------------------------------------------------------------------
#  CIRCULATION – LibraryIssueSerializer
# ---------------------------------------------------------------------------

class LibraryIssueSerializer(serializers.ModelSerializer):
    book_title = serializers.CharField(source='book.title', read_only=True, default='')
    copy_accession = serializers.CharField(source='copy.accession_number', read_only=True, default='')
    member_name = serializers.SerializerMethodField()
    member_type = serializers.SerializerMethodField()
    is_overdue = serializers.SerializerMethodField()
    # Who took it out and who handed it back.
    #
    # `issued_by` and `returned_to` are raw user ids. A librarian reading the
    # circulation list needs names to answer "did Sita hand this back, or
    # Ram?" - and an id in a report is not an answer.
    issued_by_name = serializers.SerializerMethodField()
    returned_to_name = serializers.SerializerMethodField()
    # The member's own code (STU-0001), not the row id, plus their class.
    member_code = serializers.SerializerMethodField()
    member_class = serializers.SerializerMethodField()
    overdue_days = serializers.SerializerMethodField()
    fine = serializers.SerializerMethodField()

    class Meta:
        model = LibraryIssue
        fields = '__all__'
        # issue_id is minted in LibraryIssue.save(); issue_date / due_date are
        # filled in by the viewset from the membership rule. Requiring them
        # here is what stopped a book from ever being issued - the POST could
        # not get past validation.
        read_only_fields = ['created_at', 'updated_at', 'renewal_count', 'issue_id']
        extra_kwargs = {
            'issue_date': {'required': False},
            'due_date': {'required': False},
        }

    def get_member_name(self, obj):
        return obj.member.get_member_name() if obj.member else ''

    def get_member_type(self, obj):
        return obj.member.get_member_type_display() if obj.member else ''

    def get_member_code(self, obj):
        return obj.member.member_id if obj.member else ''

    def get_member_class(self, obj):
        # `get_member_class` is a method on the model, not a property, so it
        # cannot be reached with `source=` and has to be spelled out here.
        return (obj.member.get_member_class()
                if obj.member and hasattr(obj.member, 'get_member_class') else '')

    @staticmethod
    def _user_name(user):
        if not user:
            return ''
        full = (getattr(user, 'full_name', '') or '').strip()
        return full or getattr(user, 'username', '') or str(user)

    def get_issued_by_name(self, obj):
        return self._user_name(obj.issued_by)

    def get_returned_to_name(self, obj):
        return self._user_name(obj.returned_to)

    def get_is_overdue(self, obj):
        if obj.status in ('issued', 'overdue') and obj.due_date:
            # `timezone` is django.utils.timezone, which has no `date` attr -
            # `timezone.date.today()` raised AttributeError while serialising
            # every single row, so GET /library/issues/ 500'd outright.
            return timezone.localdate() > obj.due_date
        return False

    def get_overdue_days(self, obj):
        """How late this issue is - or was.

        A returned issue has nothing left to be late about, so it reports 0 and
        the caller reads `fine` instead. That is deliberate: the number on a
        closed record would keep growing every day the page stays open.
        """
        if obj.status not in ('issued', 'overdue'):
            return 0
        return obj.calculate_overdue_days()

    def get_fine(self, obj):
        """The fine this issue settled, if any.

        Fines live in their own table, one row per issue at most in practice.
        The list is walked off the prefetch cache, so reading it costs no extra
        queries per row.
        """
        fines = list(getattr(obj, '_prefetched_objects_cache', {}).get('fines', [])
                     or obj.fines.all())
        if not fines:
            return None
        fine = fines[0]
        payments = list(getattr(fine, '_prefetched_objects_cache', {}).get('payments', [])
                        or fine.payments.all())
        return {
            'id': fine.id,
            'fine_id': fine.fine_id,
            'original_amount': fine.original_amount,
            'paid_amount': fine.paid_amount,
            'waived_amount': fine.waived_amount,
            'remaining_amount': fine.remaining_amount,
            'status': fine.status,
            'reason': fine.reason,
            'collected_by': self._user_name(fine.collected_by),
            'waived_reason': fine.waived_reason,
            'payments': [
                {
                    'payment_id': p.payment_id,
                    'amount': p.amount,
                    'payment_mode': p.payment_mode,
                    'payment_date': str(p.payment_date),
                    'received_by': self._user_name(p.received_by),
                    'remarks': p.remarks,
                }
                for p in payments
            ],
        }


# ---------------------------------------------------------------------------
#  CIRCULATION – LibraryIssueCreateSerializer
# ---------------------------------------------------------------------------

class LibraryIssueCreateSerializer(serializers.Serializer):
    book_id = serializers.IntegerField()
    copy_id = serializers.IntegerField()
    member_id = serializers.IntegerField()
    due_date = serializers.DateField(required=False)
    remarks = serializers.CharField(required=False, allow_blank=True, default='')

    def validate(self, data):
        try:
            book = Book.objects.get(pk=data['book_id'], is_active=True)
        except Book.DoesNotExist:
            raise serializers.ValidationError({'book_id': 'Book not found or inactive.'})

        try:
            copy = BookCopy.objects.get(pk=data['copy_id'], book=book, is_active=True)
        except BookCopy.DoesNotExist:
            raise serializers.ValidationError({'copy_id': 'Copy not found or does not belong to this book.'})

        try:
            member = LibraryMember.objects.get(pk=data['member_id'], status='active')
        except LibraryMember.DoesNotExist:
            raise serializers.ValidationError({'member_id': 'Member not found or not active.'})

        if copy.status != 'available':
            raise serializers.ValidationError({
                'copy_id': f"Copy '{copy.accession_number}' is not available (current status: {copy.get_status_display()})."
            })

        current_issues = LibraryIssue.objects.filter(
            member=member, status__in=['issued', 'overdue']
        ).count()

        rule = MembershipRule.objects.filter(member_type=member.member_type).first()
        max_books = rule.max_books if rule else member.max_books

        if current_issues >= max_books:
            raise serializers.ValidationError({
                'member_id': f"Member has reached the maximum allowed books ({max_books})."
            })

        if rule and rule.max_fine > 0:
            from django.db.models import Sum
            pending = LibraryFine.objects.filter(
                member=member, status__in=['pending', 'partial']
            ).aggregate(total=Sum('remaining_amount'))['total'] or 0

            if pending >= rule.max_fine:
                raise serializers.ValidationError({
                    'member_id': f"Member has pending fines of NPR {pending}, which meets or exceeds the limit of NPR {rule.max_fine}."
                })

        if rule and not rule.allow_renewal:
            overdue_count = LibraryIssue.objects.filter(
                member=member, status='overdue'
            ).count()
            max_overdue = rule.max_overdue_allowed
            if max_overdue > 0 and overdue_count >= max_overdue:
                raise serializers.ValidationError({
                    'member_id': f"Member has {overdue_count} overdue book(s), exceeding the allowed limit of {max_overdue}."
                })

        data['_book'] = book
        data['_copy'] = copy
        data['_member'] = member
        return data

    def create(self, validated_data):
        member = validated_data['_member']
        copy = validated_data['_copy']
        book = validated_data['_book']

        issue_date = timezone.localdate()

        rule = MembershipRule.objects.filter(member_type=member.member_type).first()
        loan_days = rule.loan_days if rule else 7
        due_date = validated_data.get('due_date') or issue_date + timezone.timedelta(days=loan_days)

        issue_id = f"LI-{timezone.localdate().strftime('%Y%m%d')}-{timezone.now().microsecond}"

        issue = LibraryIssue.objects.create(
            issue_id=issue_id,
            book=book,
            copy=copy,
            member=member,
            issue_date=issue_date,
            due_date=due_date,
            remarks=validated_data.get('remarks', ''),
            status='issued',
        )

        copy.status = 'issued'
        copy.save(update_fields=['status'])

        book.recalculate_copies()
        return issue


# ---------------------------------------------------------------------------
#  CIRCULATION – LibraryReturnSerializer
# ---------------------------------------------------------------------------

class LibraryReturnSerializer(serializers.Serializer):
    issue_id = serializers.IntegerField()
    remarks = serializers.CharField(required=False, allow_blank=True, default='')

    def validate(self, data):
        try:
            issue = LibraryIssue.objects.get(pk=data['issue_id'])
        except LibraryIssue.DoesNotExist:
            raise serializers.ValidationError({'issue_id': 'Issue not found.'})

        if issue.status not in ('issued', 'overdue'):
            raise serializers.ValidationError({
                'issue_id': f"Issue '{issue.issue_id}' is not in an issuable state (current: {issue.get_status_display()})."
            })

        data['_issue'] = issue
        return data

    def save(self):
        issue = self.validated_data['_issue']
        return_date = timezone.localdate()

        issue.return_date = return_date
        issue.status = 'returned'
        issue.remarks = self.validated_data.get('remarks', '')
        issue.save(update_fields=['return_date', 'status', 'remarks', 'updated_at'])

        issue.copy.status = 'available'
        issue.copy.save(update_fields=['status'])

        issue.book.recalculate_copies()

        overdue_days = issue.calculate_overdue_days()
        if overdue_days > 0:
            rule = MembershipRule.objects.filter(member_type=issue.member.member_type).first()
            fine_per_day = rule.fine_per_day if rule else 5.00
            total_fine = overdue_days * fine_per_day

            if total_fine > 0:
                fine = LibraryFine(
                    member=issue.member,
                    issue=issue,
                    academic_year=issue.academic_year,
                    original_amount=total_fine,
                    remaining_amount=total_fine,
                    reason=f"Overdue by {overdue_days} day(s)",
                )
                fine.save()

        return issue


# ---------------------------------------------------------------------------
#  FINE – LibraryFineSerializer
# ---------------------------------------------------------------------------

class LibraryFineSerializer(serializers.ModelSerializer):
    member_name = serializers.SerializerMethodField()
    issue_id_display = serializers.CharField(source='issue.issue_id', read_only=True, default='')

    class Meta:
        model = LibraryFine
        fields = '__all__'
        read_only_fields = ['created_at', 'updated_at', 'remaining_amount', 'fine_id']

    def get_member_name(self, obj):
        return obj.member.get_member_name() if obj.member else ''


# ---------------------------------------------------------------------------
#  FINE – LibraryFinePaymentSerializer
# ---------------------------------------------------------------------------

class LibraryFinePaymentSerializer(serializers.ModelSerializer):
    class Meta:
        model = LibraryFinePayment
        fields = '__all__'
        read_only_fields = ['created_at', 'payment_id', 'payment_date']


# ---------------------------------------------------------------------------
#  RESERVATION – LibraryReservationSerializer
# ---------------------------------------------------------------------------

class LibraryReservationSerializer(serializers.ModelSerializer):
    book_title = serializers.CharField(source='book.title', read_only=True, default='')
    member_name = serializers.SerializerMethodField()

    class Meta:
        model = LibraryReservation
        fields = '__all__'
        read_only_fields = ['created_at', 'updated_at', 'reservation_id']

    def get_member_name(self, obj):
        return obj.member.get_member_name() if obj.member else ''


# ---------------------------------------------------------------------------
#  LOST & DAMAGED – LibraryLostBookSerializer
# ---------------------------------------------------------------------------

class LibraryLostBookSerializer(serializers.ModelSerializer):
    copy_accession = serializers.CharField(source='copy.accession_number', read_only=True, default='')
    member_name = serializers.SerializerMethodField()

    class Meta:
        model = LibraryLostBook
        fields = '__all__'
        read_only_fields = ['created_at', 'updated_at', 'report_id']

    def get_member_name(self, obj):
        return obj.member.get_member_name() if obj.member else ''


# ---------------------------------------------------------------------------
#  LOST & DAMAGED – LibraryDamageRecordSerializer
# ---------------------------------------------------------------------------

class LibraryDamageRecordSerializer(serializers.ModelSerializer):
    copy_accession = serializers.CharField(source='copy.accession_number', read_only=True, default='')
    member_name = serializers.SerializerMethodField()

    class Meta:
        model = LibraryDamageRecord
        fields = '__all__'
        read_only_fields = ['created_at', 'updated_at', 'report_id']

    def get_member_name(self, obj):
        return obj.member.get_member_name() if obj.member else ''


# ---------------------------------------------------------------------------
#  ACQUISITION – LibrarySupplierSerializer
# ---------------------------------------------------------------------------

class LibrarySupplierSerializer(serializers.ModelSerializer):
    class Meta:
        model = LibrarySupplier
        fields = '__all__'
        read_only_fields = ['created_at', 'updated_at']


# ---------------------------------------------------------------------------
#  ACQUISITION – LibraryAcquisitionSerializer
# ---------------------------------------------------------------------------

class LibraryAcquisitionSerializer(serializers.ModelSerializer):
    supplier_name = serializers.SerializerMethodField()
    category_name = serializers.SerializerMethodField()

    class Meta:
        model = LibraryAcquisition
        fields = '__all__'
        read_only_fields = ['created_at', 'updated_at', 'acquisition_id', 'total_cost', 'net_cost']

    def get_supplier_name(self, obj):
        return obj.supplier.name if obj.supplier else ''

    def get_category_name(self, obj):
        return obj.category.name if obj.category else ''


# ---------------------------------------------------------------------------
#  ACQUISITION – LibraryDonationSerializer
# ---------------------------------------------------------------------------

class LibraryDonationSerializer(serializers.ModelSerializer):
    class Meta:
        model = LibraryDonation
        fields = '__all__'
        read_only_fields = ['created_at', 'donation_id', 'donation_date']


# ---------------------------------------------------------------------------
#  STOCK VERIFICATION – LibraryStockVerificationSerializer
# ---------------------------------------------------------------------------

class LibraryStockVerificationSerializer(serializers.ModelSerializer):
    items = serializers.SerializerMethodField()
    total_items = serializers.SerializerMethodField()
    found_count = serializers.SerializerMethodField()
    missing_count = serializers.SerializerMethodField()
    extra_count = serializers.SerializerMethodField()
    damaged_count = serializers.SerializerMethodField()

    class Meta:
        model = LibraryStockVerification
        fields = '__all__'
        read_only_fields = [
            'created_at', 'updated_at', 'verification_id',
            'total_expected', 'total_found', 'total_missing', 'total_extra', 'total_damaged',
        ]

    def get_items(self, obj):
        return LibraryStockItemSerializer(obj.items.all(), many=True).data

    def get_total_items(self, obj):
        return obj.items.count()

    def get_found_count(self, obj):
        return obj.items.filter(scanned_status='found').count()

    def get_missing_count(self, obj):
        return obj.items.filter(scanned_status='missing').count()

    def get_extra_count(self, obj):
        return obj.items.filter(scanned_status='extra').count()

    def get_damaged_count(self, obj):
        return obj.items.filter(scanned_status='damaged').count()


# ---------------------------------------------------------------------------
#  STOCK VERIFICATION – LibraryStockItemSerializer
# ---------------------------------------------------------------------------

class LibraryStockItemSerializer(serializers.ModelSerializer):
    copy_accession = serializers.CharField(source='copy.accession_number', read_only=True, default='')
    book_title = serializers.SerializerMethodField()
    copy_barcode = serializers.CharField(source='copy.barcode', read_only=True, default='')
    copy_status = serializers.CharField(source='copy.status', read_only=True, default='')

    class Meta:
        model = LibraryStockItem
        fields = '__all__'
        read_only_fields = ['created_at']

    def get_book_title(self, obj):
        if obj.copy and obj.copy.book:
            return obj.copy.book.title
        return ''


# ---------------------------------------------------------------------------
#  VISITS – LibraryVisitSerializer
# ---------------------------------------------------------------------------

class LibraryVisitSerializer(serializers.ModelSerializer):
    member_name = serializers.SerializerMethodField()
    duration = serializers.SerializerMethodField()

    class Meta:
        model = LibraryVisit
        fields = '__all__'
        read_only_fields = ['visit_date', 'entry_time']

    def get_member_name(self, obj):
        return obj.member.get_member_name() if obj.member else ''

    def get_duration(self, obj):
        return obj.duration_minutes


# ---------------------------------------------------------------------------
#  SETTINGS – LibrarySettingSerializer (singleton)
# ---------------------------------------------------------------------------

class LibrarySettingSerializer(serializers.ModelSerializer):
    class Meta:
        model = LibrarySetting
        fields = '__all__'
        read_only_fields = ['created_at', 'updated_at']

    def create(self, validated_data):
        obj, _ = LibrarySetting.objects.update_or_create(pk=1, defaults=validated_data)
        return obj

    def update(self, instance, validated_data):
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()
        return instance


# ---------------------------------------------------------------------------
#  AUDIT LOG – LibraryAuditLogSerializer
# ---------------------------------------------------------------------------

class LibraryAuditLogSerializer(serializers.ModelSerializer):
    user_name = serializers.SerializerMethodField()

    class Meta:
        model = LibraryAuditLog
        fields = '__all__'
        read_only_fields = ['timestamp']

    def get_user_name(self, obj):
        if obj.user:
            return getattr(obj.user, 'full_name', None) or getattr(obj.user, 'username', '') or str(obj.user)
        return ''
