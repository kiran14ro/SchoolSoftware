import logging

logger = logging.getLogger(__name__)

import datetime
import uuid
from decimal import Decimal
from io import BytesIO

from django.db import models, transaction
from django.db.models import Q, Count, F
from django.utils import timezone
from rest_framework import serializers, viewsets, status
from rest_framework.decorators import action
from rest_framework.parsers import MultiPartParser, FormParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from config.pagination import LibraryPagination
from config.scoping import AcademicYearDateRangeMixin, _selected_year

from .models import (
    Publisher, Author, LibraryCategory, LibrarySubject, LibraryLanguage,
    LibraryLocation, LibraryRack, LibraryShelf,
    Book, BookCopy, LibraryMember, MembershipRule,
    LibraryIssue, LibraryFine, LibraryFinePayment,
    LibraryReservation, LibraryLostBook, LibraryDamageRecord,
    LibrarySupplier, LibraryAcquisition, LibraryDonation,
    LibraryStockVerification, LibraryStockItem,
    LibraryVisit, LibrarySetting, LibraryAuditLog,
)
from .serializers import (
    PublisherSerializer, AuthorSerializer,
    LibraryCategorySerializer, LibrarySubjectSerializer,
    LibraryLanguageSerializer, LibraryLocationSerializer,
    LibraryRackSerializer, LibraryShelfSerializer,
    BookListSerializer, BookDetailSerializer, BookCopySerializer,
    LibraryMemberSerializer, LibraryMemberDetailSerializer, MembershipRuleSerializer,
    LibraryIssueSerializer, LibraryFineSerializer, LibraryFinePaymentSerializer,
    LibraryReservationSerializer, LibraryLostBookSerializer,
    LibraryDamageRecordSerializer, LibrarySupplierSerializer,
    LibraryAcquisitionSerializer, LibraryDonationSerializer,
    LibraryStockVerificationSerializer, LibraryStockItemSerializer,
    LibraryVisitSerializer, LibrarySettingSerializer,
    LibraryAuditLogSerializer,
)


# ---------------------------------------------------------------------------
#  Helper
# ---------------------------------------------------------------------------

def _audit(user, action, module, obj_id, obj_repr, changes=None, request=None):
    kwargs = dict(
        user=user,
        action=action,
        module=module,
        object_id=str(obj_id),
        object_repr=str(obj_repr)[:300],
        changes=changes or {},
    )
    if request:
        kwargs['ip_address'] = request.META.get('REMOTE_ADDR')
        kwargs['user_agent'] = request.META.get('HTTP_USER_AGENT', '')[:300]
    LibraryAuditLog.objects.create(**kwargs)


def _next_id(prefix):
    today = timezone.localdate().strftime('%Y%m%d')
    last = (LibraryAuditLog.objects
            .filter(module=prefix, object_id__startswith=f'{prefix}-{today}')
            .order_by('-object_id')
            .values_list('object_id', flat=True)
            .first())
    if last:
        seq = int(last.split('-')[-1]) + 1
    else:
        seq = 1
    return f'{prefix}-{today}-{seq:04d}'


class DateRangeFilterMixin:
    """Narrow a list to an inclusive date range on one column.

    The Reports screen has always sent `date_from` and `date_to`, and not one
    library viewset declared a date filter - so the range was accepted, shown in
    the UI as if it were narrowing something, and then ignored. `date_field` names
    the column each report is about (`created_at` for a catalogue, `issue_date`
    for circulation), because "the date of the thing" is not the same column
    everywhere and guessing one would quietly mis-report a stock count.

    `date_to` is inclusive of the whole day. On a DateTime column a bare
    `<= '2026-10-02'` means midnight, which would drop everything logged during
    that day - the case that matters most for a date-range report.
    """

    date_field = 'created_at'

    def filter_queryset(self, queryset):
        qs = super().filter_queryset(queryset)
        params = self.request.query_params
        frm, to = params.get('date_from'), params.get('date_to')
        if not frm and not to:
            return qs

        # A DateTime column needs a time bound; a Date column does not.
        try:
            field = queryset.model._meta.get_field(self.date_field)
            is_datetime = field.get_internal_type() == 'DateTimeField'
        except Exception:
            is_datetime = False

        if frm:
            qs = qs.filter(**{f'{self.date_field}__gte': frm})
        if to:
            if is_datetime:
                try:
                    end = datetime.datetime.combine(
                        datetime.date.fromisoformat(to), datetime.time.max)
                    qs = qs.filter(**{f'{self.date_field}__lte': end})
                except ValueError:
                    qs = qs.filter(**{f'{self.date_field}__lte': to})
            else:
                qs = qs.filter(**{f'{self.date_field}__lte': to})
        return qs


# ---------------------------------------------------------------------------
#  1. Publisher
# ---------------------------------------------------------------------------

class PublisherViewSet(viewsets.ModelViewSet):
    queryset = Publisher.objects.all()
    serializer_class = PublisherSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = LibraryPagination
    search_fields = ['name']
    filterset_fields = ['is_active']


# ---------------------------------------------------------------------------
#  2. Author
# ---------------------------------------------------------------------------

class AuthorViewSet(DateRangeFilterMixin, viewsets.ModelViewSet):
    # The column a date range applies to on this report.
    date_field = 'created_at'
    queryset = Author.objects.all()
    serializer_class = AuthorSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = LibraryPagination
    search_fields = ['name']
    filterset_fields = ['is_active']


# ---------------------------------------------------------------------------
#  3. LibraryCategory
# ---------------------------------------------------------------------------

class LibraryCategoryViewSet(DateRangeFilterMixin, viewsets.ModelViewSet):
    # The column a date range applies to on this report.
    date_field = 'created_at'
    queryset = LibraryCategory.objects.all()
    serializer_class = LibraryCategorySerializer
    permission_classes = [IsAuthenticated]
    pagination_class = LibraryPagination
    search_fields = ['name']


# ---------------------------------------------------------------------------
#  4. LibrarySubject
# ---------------------------------------------------------------------------

class LibrarySubjectViewSet(viewsets.ModelViewSet):
    queryset = LibrarySubject.objects.all()
    serializer_class = LibrarySubjectSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = LibraryPagination
    search_fields = ['name']


# ---------------------------------------------------------------------------
#  5. LibraryLanguage
# ---------------------------------------------------------------------------

class LibraryLanguageViewSet(DateRangeFilterMixin, viewsets.ModelViewSet):
    # The column a date range applies to on this report.
    date_field = 'created_at'
    queryset = LibraryLanguage.objects.all()
    serializer_class = LibraryLanguageSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = LibraryPagination


# ---------------------------------------------------------------------------
#  6. LibraryLocation (with racks inline)
# ---------------------------------------------------------------------------

class LibraryLocationViewSet(DateRangeFilterMixin, viewsets.ModelViewSet):
    # The column a date range applies to on this report.
    date_field = 'created_at'
    queryset = LibraryLocation.objects.prefetch_related('racks__shelves').all()
    serializer_class = LibraryLocationSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = LibraryPagination


# ---------------------------------------------------------------------------
#  7. LibraryRack
# ---------------------------------------------------------------------------

class LibraryRackViewSet(viewsets.ModelViewSet):
    queryset = LibraryRack.objects.select_related('location').all()
    serializer_class = LibraryRackSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = LibraryPagination
    filterset_fields = ['location']

    def get_queryset(self):
        qs = super().get_queryset()
        location = self.request.query_params.get('location')
        if location:
            qs = qs.filter(location_id=location)
        return qs


# ---------------------------------------------------------------------------
#  8. LibraryShelf
# ---------------------------------------------------------------------------

class LibraryShelfViewSet(viewsets.ModelViewSet):
    queryset = LibraryShelf.objects.select_related('rack__location').all()
    serializer_class = LibraryShelfSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = LibraryPagination
    filterset_fields = ['rack']

    def get_queryset(self):
        qs = super().get_queryset()
        rack = self.request.query_params.get('rack')
        if rack:
            qs = qs.filter(rack_id=rack)
        return qs


# ---------------------------------------------------------------------------
#  9. Book
# ---------------------------------------------------------------------------

class BookViewSet(DateRangeFilterMixin, viewsets.ModelViewSet):
    # The column a date range applies to on this report.
    date_field = 'created_at'
    permission_classes = [IsAuthenticated]
    pagination_class = LibraryPagination
    search_fields = ['title', 'isbn', 'code', 'author__name']
    filterset_fields = ['category', 'subject', 'language', 'is_active']

    def get_queryset(self):
        return Book.objects.select_related(
            'author', 'publisher', 'category', 'subject', 'language', 'location'
        ).all()

    def get_serializer_class(self):
        if self.action == 'list':
            return BookListSerializer
        return BookDetailSerializer

    @action(detail=False, methods=['post'], parser_classes=[MultiPartParser, FormParser])
    def bulk_import(self, request):
        """Accept an Excel (.xlsx) file and create books + copies."""
        file = request.FILES.get('file')
        if not file:
            return Response({'detail': 'No file uploaded.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            import openpyxl
        except ImportError:
            return Response({'detail': 'openpyxl not installed.'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

        try:
            wb = openpyxl.load_workbook(file, read_only=True)
            ws = wb.active
        except Exception as e:
            return Response({'detail': f'Invalid Excel file: {e}'}, status=status.HTTP_400_BAD_REQUEST)

        headers = [str(cell.value or '').strip().lower() for cell in next(ws.iter_rows(min_row=1, max_row=1))]
        created_books = 0
        created_copies = 0
        errors = []

        for row_idx, row in enumerate(ws.iter_rows(min_row=2, values_only=True), start=2):
            data = dict(zip(headers, row))
            title = data.get('title')
            if not title:
                errors.append({'row': row_idx, 'error': 'title is required'})
                continue

            try:
                with transaction.atomic():
                    author_obj = None
                    author_name = (data.get('author') or '').strip()
                    if author_name:
                        author_obj, _ = Author.objects.get_or_create(name=author_name)

                    publisher_obj = None
                    publisher_name = (data.get('publisher') or '').strip()
                    if publisher_name:
                        publisher_obj, _ = Publisher.objects.get_or_create(name=publisher_name)

                    category_obj = None
                    category_name = (data.get('category') or '').strip()
                    if category_name:
                        category_obj, _ = LibraryCategory.objects.get_or_create(name=category_name)

                    subject_obj = None
                    subject_name = (data.get('subject') or '').strip()
                    if subject_name:
                        subject_obj, _ = LibrarySubject.objects.get_or_create(name=subject_name)

                    language_obj = None
                    language_name = (data.get('language') or '').strip()
                    if language_name:
                        language_obj, _ = LibraryLanguage.objects.get_or_create(name=language_name)

                    code = (data.get('code') or '').strip()
                    isbn = (data.get('isbn') or '').strip()
                    existing = None
                    if code:
                        existing = Book.objects.filter(code=code).first()
                    elif isbn:
                        existing = Book.objects.filter(isbn=isbn).first()

                    if existing:
                        book = existing
                    else:
                        if not code:
                            code = f'BK-{uuid.uuid4().hex[:8].upper()}'
                        book = Book.objects.create(
                            title=str(title).strip(),
                            subtitle=(data.get('subtitle') or '').strip(),
                            isbn=isbn,
                            code=code,
                            author=author_obj,
                            publisher=publisher_obj,
                            category=category_obj,
                            subject=subject_obj,
                            language=language_obj,
                            edition=(data.get('edition') or '').strip(),
                            publication_year=str(data.get('publication_year') or ''),
                            pages=data.get('pages') or 0,
                            price=Decimal(str(data.get('price') or 0)),
                            description=(data.get('description') or '').strip(),
                            dewey_decimal=(data.get('dewey_decimal') or '').strip(),
                        )
                        created_books += 1

                    copies = int(data.get('copies') or 1)
                    for i in range(copies):
                        acc = f'{book.accession_prefix or "ACC"}-{book.id}-{i+1:04d}'
                        bc = f'{uuid.uuid4().hex[:12].upper()}'
                        BookCopy.objects.create(
                            book=book,
                            accession_number=acc,
                            barcode=bc,
                            purchase_price=book.price,
                            status='available',
                            condition='new',
                        )
                        created_copies += 1
                    book.recalculate_copies()

            except Exception as e:
                errors.append({'row': row_idx, 'error': str(e)})

        return Response({
            'created_books': created_books,
            'created_copies': created_copies,
            'errors': errors,
        })

    @action(detail=False, methods=['get'])
    def export(self, request):
        """Export books as Excel."""
        try:
            import openpyxl
        except ImportError:
            return Response({'detail': 'openpyxl not installed.'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = 'Books'
        headers = [
            'id', 'title', 'isbn', 'code', 'author', 'publisher',
            'category', 'subject', 'language', 'edition', 'publication_year',
            'pages', 'price', 'dewey_decimal', 'total_copies', 'available_copies',
            'is_active',
        ]
        ws.append(headers)

        for book in self.get_queryset():
            ws.append([
                book.id, book.title, book.isbn, book.code,
                book.author.name if book.author else '',
                book.publisher.name if book.publisher else '',
                book.category.name if book.category else '',
                book.subject.name if book.subject else '',
                book.language.name if book.language else '',
                book.edition, book.publication_year,
                book.pages, str(book.price), book.dewey_decimal,
                book.total_copies, book.available_copies, book.is_active,
            ])

        buffer = BytesIO()
        wb.save(buffer)
        buffer.seek(0)

        from django.http import HttpResponse
        response = HttpResponse(
            buffer.getvalue(),
            content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        )
        response['Content-Disposition'] = 'attachment; filename="library_books_export.xlsx"'
        return response


# ---------------------------------------------------------------------------
#  10. BookCopy
# ---------------------------------------------------------------------------

class BookCopyViewSet(DateRangeFilterMixin, viewsets.ModelViewSet):
    # The column a date range applies to on this report.
    date_field = 'created_at'
    queryset = BookCopy.objects.select_related('book', 'location', 'rack', 'shelf').all()
    serializer_class = BookCopySerializer
    permission_classes = [IsAuthenticated]
    pagination_class = LibraryPagination
    # Book title in here too: a librarian picking a copy types what is on the
    # spine, not only the barcode on the sticker.
    search_fields = ['accession_number', 'barcode', 'book__title', 'book__code', 'book__isbn']
    filterset_fields = ['status', 'condition', 'book']

    @action(detail=True, methods=['get'])
    def generate_barcode(self, request, pk=None):
        copy = self.get_object()
        if not copy.barcode:
            copy.barcode = f'{uuid.uuid4().hex[:12].upper()}'
            copy.save(update_fields=['barcode'])
        return Response({'barcode': copy.barcode, 'qr_code': copy.qr_code})

    @action(detail=False, methods=['get', 'post'])
    def scan(self, request):
        barcode = request.data.get('barcode') or request.query_params.get('barcode')
        accession = request.data.get('accession_number') or request.query_params.get('accession_number')
        if not barcode and not accession:
            return Response({'detail': 'barcode or accession_number required.'},
                            status=status.HTTP_400_BAD_REQUEST)
        try:
            if barcode:
                copy = BookCopy.objects.select_related('book', 'location').get(barcode=barcode)
            else:
                copy = BookCopy.objects.select_related('book', 'location').get(accession_number=accession)
        except BookCopy.DoesNotExist:
            return Response({'detail': 'Copy not found.'}, status=status.HTTP_404_NOT_FOUND)

        return Response(BookCopySerializer(copy).data)


# ---------------------------------------------------------------------------
#  11. LibraryMember
# ---------------------------------------------------------------------------

class LibraryMemberViewSet(DateRangeFilterMixin, viewsets.ModelViewSet):
    # The column a date range applies to on this report.
    date_field = 'created_at'
    queryset = LibraryMember.objects.select_related('student', 'employee').all()
    serializer_class = LibraryMemberSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = LibraryPagination
    # A librarian picking a student at the issue counter types whatever is on
    # the card or in the register - a surname, an admission number, a card
    # number - so all of those have to be searchable, not just member_id.
    search_fields = ['member_id', 'card_number', 'external_name',
                     'student__admission_no', 'student__roll_no',
                     'student__first_name', 'student__middle_name', 'student__last_name',
                     'employee__employee_code', 'employee__first_name', 'employee__last_name']
    filterset_fields = ['member_type', 'status', 'student', 'academic_year']

    def get_serializer_class(self):
        # The detail screen shows the linked student/employee/session names;
        # the list keeps its lighter row shape.
        if self.action == 'retrieve':
            return LibraryMemberDetailSerializer
        return LibraryMemberSerializer

    @action(detail=True, methods=['get'])
    def issue_history(self, request, pk=None):
        member = self.get_object()
        issues = LibraryIssue.objects.filter(member=member).select_related('book', 'copy').order_by('-issue_date')
        return Response(LibraryIssueSerializer(issues, many=True).data)

    @action(detail=True, methods=['get'])
    def current_issues(self, request, pk=None):
        member = self.get_object()
        issues = member.get_current_issues().select_related('book', 'copy')
        return Response(LibraryIssueSerializer(issues, many=True).data)

    @action(detail=True, methods=['get'])
    def fines(self, request, pk=None):
        member = self.get_object()
        fines_qs = LibraryFine.objects.filter(member=member).select_related('issue').order_by('-created_at')
        return Response(LibraryFineSerializer(fines_qs, many=True).data)

    @action(detail=False, methods=['get', 'post'])
    def scan(self, request):
        """Find one member from whatever the librarian has to hand.

        The counter scanner sends a member_id, a librarian may key in a card
        number, and a student is often handed over by admission number. All
        three used to be a single exact member_id lookup, so a 404 was the
        only possible answer and the issue screen could never be driven by
        hand. Lookup is now a fallback chain, most specific first.
        """
        raw = (request.data.get('member_id') or request.data.get('card_number')
               or request.data.get('admission_no') or request.data.get('query')
               or request.query_params.get('member_id')
               or request.query_params.get('card_number')
               or request.query_params.get('admission_no')
               or request.query_params.get('query'))
        raw = (raw or '').strip()
        if not raw:
            return Response({'detail': 'member_id, card_number or admission_no required.'},
                            status=status.HTTP_400_BAD_REQUEST)

        members = LibraryMember.objects.select_related('student', 'employee')
        member = (
            members.filter(member_id__iexact=raw).first()
            or members.filter(card_number__iexact=raw).first()
            or members.filter(student__admission_no__iexact=raw).first()
            or members.filter(student__roll_no__iexact=raw).first()
            or members.filter(employee__employee_code__iexact=raw).first()
            or members.filter(external_name__iexact=raw).first()
        )
        if member is None:
            # Last try: a bare number, which is how the barcode scanners on the
            # student cards are printed.
            if raw.isdigit():
                member = members.filter(Q(student_id=int(raw)) | Q(id=int(raw))).first()
        if member is None:
            return Response(
                {'detail': f'No library member matches "{raw}". This student/staff may not be '
                           f'registered as a library member yet - add them under Members first.'},
                status=status.HTTP_404_NOT_FOUND)
        return Response(LibraryMemberSerializer(member).data)


# ---------------------------------------------------------------------------
#  12. MembershipRule
# ---------------------------------------------------------------------------

class MembershipRuleViewSet(viewsets.ModelViewSet):
    queryset = MembershipRule.objects.all()
    serializer_class = MembershipRuleSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = LibraryPagination


# ---------------------------------------------------------------------------
#  13. LibraryIssue
# ---------------------------------------------------------------------------

class LibraryIssueViewSet(AcademicYearDateRangeMixin, DateRangeFilterMixin, viewsets.ModelViewSet):
    # The report list is scoped to the chosen session, but counter lookups by
    # copy/book/member are not: returning a book borrowed last session has to
    # find the loan on the old session's shelf.
    session_date_field = 'issue_date'
    session_exempt_params = ('copy', 'book', 'member')
    # The column a date range applies to on this report.
    date_field = 'issue_date'
    permission_classes = [IsAuthenticated]
    pagination_class = LibraryPagination
    # The counter asks two questions with one box: "kaun ko book kaha cha?"
    # and "yo book kaha cha?" - so the borrower's name and the book's title have
    # to be searchable. `member__member_id` alone matched nobody a librarian
    # could remember, because a student's member_id is a code like STU-0071.
    search_fields = [
        'issue_id', 'member__member_id', 'member__card_number', 'member__external_name',
        'member__student__admission_no', 'member__student__roll_no',
        'member__student__first_name', 'member__student__middle_name', 'member__student__last_name',
        'member__employee__employee_code', 'member__employee__first_name', 'member__employee__last_name',
        'copy__accession_number', 'copy__barcode',
        'book__title', 'book__isbn', 'book__code',
    ]
    # `copy` was missing, so the Return screen's scan lookup
    # (`?copy=<id>&status=issued&page_size=1`) had its filter silently dropped and
    # answered with the newest issued issue in the whole library - which means
    # scanning a book at the counter could show, and return, a different
    # member's book. Also filter on the book itself so "everything out on title
    # X" is one query.
    filterset_fields = ['status', 'member', 'book', 'copy', 'issued_by', 'returned_to']

    def get_queryset(self):
        # `fines__payments` is prefetched because the serializer reports the fine
        # each issue settled. Without it this list was two extra queries per row.
        #
        # The `member__*` chains matter just as much: `get_member_name()` and
        # `get_member_class()` walk member -> student/employee -> classroom, and
        # each of those was a fresh query for every row. Left lazy, the
        # circulation list ran 38 queries for 15 issues; the reads are one each
        # now.
        return LibraryIssue.objects.select_related(
            'book', 'copy', 'member', 'issued_by', 'returned_to',
            'member__student', 'member__student__current_class', 'member__employee',
        ).prefetch_related('fines__payments').all()

    def get_serializer_class(self):
        return LibraryIssueSerializer

    def perform_create(self, serializer):
        """Check the rules *before* writing, then write.

        These checks used to live in `_issue_book`, called from `perform_create`
        after `serializer.save()`, and they raised bare `ValueError`. That gave
        a 500 to the librarian and left an orphaned LibraryIssue row behind
        with the copy still marked available - the exact opposite of what the
        screen says it is doing. ValidationError returns a 400 with a readable
        reason and writes nothing.
        """
        copy = serializer.validated_data['copy']
        member = serializer.validated_data['member']

        if copy.status != 'available':
            raise serializers.ValidationError({
                'copy': f"Book copy '{copy.accession_number}' is not available (status: {copy.status})."
            })
        if member.status in ('blocked', 'suspended', 'inactive'):
            raise serializers.ValidationError({
                'member': f"{member.get_member_name()} is {member.status} and cannot borrow books."
            })

        rule = MembershipRule.objects.filter(member_type=member.member_type).first()
        loan_days = rule.loan_days if rule else 7

        current_count = member.get_current_issues().count()
        max_books = (rule.max_books if rule and rule.max_books else member.max_books)
        if current_count >= max_books:
            raise serializers.ValidationError({
                'member': f"{member.get_member_name()} already has {current_count} book(s) out "
                          f"and the limit is {max_books}."
            })

        if rule and rule.max_overdue_allowed:
            overdue_count = member.get_overdue_issues().count()
            if overdue_count >= rule.max_overdue_allowed:
                raise serializers.ValidationError({
                    'member': f"{member.get_member_name()} has {overdue_count} overdue book(s) and "
                              f"cannot borrow more."
                })

        # The due date the librarian typed into the dialog wins; only fall back
        # to the membership rule when nothing came through. It used to be
        # overwritten unconditionally, so the date shown was never the one saved.
        due_date = serializer.validated_data.get('due_date')
        issue_date = serializer.validated_data.get('issue_date') or timezone.localdate()
        serializer.validated_data['issue_date'] = issue_date
        serializer.validated_data['due_date'] = due_date or (
            issue_date + timezone.timedelta(days=loan_days))
        serializer.validated_data.setdefault('status', 'issued')
        # Stamp the session so later year-based reports do not depend on the
        # loan date alone (older rows were left NULL and are date-scoped).
        serializer.validated_data.setdefault(
            'academic_year', _selected_year(self.request))

        issue = serializer.save(issued_by=self.request.user)

        copy.status = 'issued'
        copy.save(update_fields=['status'])

        _audit(self.request.user, 'issued', 'library_issue', issue.issue_id,
               str(issue), {'book': str(issue.book), 'member': member.member_id},
               request=self.request)

    @action(detail=True, methods=['post'])
    def return_book(self, request, pk=None):
        """Take a book back, and leave the whole trip on the record.

        The issue row is the history: it keeps who took the book, when it went
        out, when it was due, who handed it back and what the librarian wrote
        while doing so. Nothing here deletes it - a returned issue stays a
        returned issue forever, which is the whole point of the page the
        librarian reads afterwards.

        Three things were missing and are kept now:

        - `remarks` was accepted by the front end and thrown away, so "fine
          waived" or "returned damaged" never reached the database.
        - `updated_at` was not in `update_fields`, so the row's last-change
          stamp still read the moment it was issued.
        - the copy was forced to `available`, so a book that came back torn had
          nowhere to say so. `copy_status` records what it actually is now.
        """
        issue = self.get_object()
        if issue.status not in ('issued', 'overdue'):
            return Response({'detail': f'Issue status is "{issue.status}", cannot return.'},
                            status=status.HTTP_400_BAD_REQUEST)

        remarks = (request.data.get('remarks') or '').strip()
        # Where the copy physically is now. `available` unless the librarian
        # says otherwise, and validated against the model's own choices so the
        # count recalculation below stays consistent with the stored value.
        requested_copy_status = (request.data.get('copy_status') or 'available').strip()
        valid_copy_status = {c[0] for c in BookCopy.STATUS_CHOICES}
        copy_status = requested_copy_status if requested_copy_status in valid_copy_status else 'available'
        condition = (request.data.get('condition') or '').strip()

        with transaction.atomic():
            issue.return_date = timezone.localdate()
            issue.returned_to = request.user
            issue.status = 'returned'
            if remarks:
                issue.remarks = remarks

            overdue_days = issue.calculate_overdue_days()
            fine = None
            if overdue_days > 0:
                rule = MembershipRule.objects.filter(member_type=issue.member.member_type).first()
                fine_per_day = rule.fine_per_day if rule else Decimal('5.00')
                fine_amount = fine_per_day * overdue_days
                fine = LibraryFine.objects.create(
                    member=issue.member,
                    issue=issue,
                    academic_year=issue.academic_year or _selected_year(request),
                    original_amount=fine_amount,
                    reason=f'Overdue by {overdue_days} day(s)',
                )

            issue.save(update_fields=['return_date', 'returned_to', 'status',
                                      'remarks', 'updated_at'])

            issue.copy.status = copy_status
            if condition:
                issue.copy.condition = condition
                issue.copy.save(update_fields=['status', 'condition'])
            else:
                issue.copy.save(update_fields=['status'])
            issue.book.recalculate_copies()

            # The fine's numeric pk, not just its business id. The front end has
            # to settle the fine *after* the return, because the return is what
            # raises it, and it needs the id to do that.
            _audit(request.user, 'returned', 'library_issue', issue.issue_id,
                   str(issue), {
                       'overdue_days': overdue_days,
                       'fine': str(fine.original_amount) if fine else '0.00',
                       'copy_status': copy_status,
                       'remarks': remarks,
                   },
                   request=request)

            self._check_reservation_queue(issue.book)

            payload = {
                'detail': 'Book returned.',
                'overdue_days': overdue_days,
                'fine_amount': str(fine.original_amount) if fine else '0.00',
                'fine_id': fine.fine_id if fine else None,
                'fine_pk': fine.id if fine else None,
                'copy_status': copy_status,
                'return_date': str(issue.return_date),
            }
            return Response(payload)

    def _check_reservation_queue(self, book):
        reservation = (LibraryReservation.objects
                       .filter(book=book, status='pending')
                       .order_by('queue_position', 'created_at')
                       .first())
        if reservation:
            reservation.status = 'ready'
            reservation.expiry_date = timezone.localdate() + timezone.timedelta(days=3)
            reservation.notified = True
            reservation.save(update_fields=['status', 'expiry_date', 'notified'])

    @action(detail=True, methods=['post'])
    def renew(self, request, pk=None):
        issue = self.get_object()
        if issue.status != 'issued':
            return Response({'detail': 'Only issued books can be renewed.'},
                            status=status.HTTP_400_BAD_REQUEST)

        rule = MembershipRule.objects.filter(member_type=issue.member.member_type).first()
        if rule and not rule.allow_renewal:
            return Response({'detail': 'Renewal is not allowed for this member type.'},
                            status=status.HTTP_400_BAD_REQUEST)

        renewal_limit = rule.renewal_limit if rule else 1
        if issue.renewal_count >= renewal_limit:
            return Response({'detail': f'Renewal limit ({renewal_limit}) reached.'},
                            status=status.HTTP_400_BAD_REQUEST)

        has_reservation = LibraryReservation.objects.filter(
            book=issue.book, status__in=['pending', 'ready']
        ).exists()
        if has_reservation:
            return Response({'detail': 'Book has pending reservations and cannot be renewed.'},
                            status=status.HTTP_400_BAD_REQUEST)

        loan_days = rule.loan_days if rule else 7
        issue.due_date = issue.due_date + timezone.timedelta(days=loan_days)
        issue.renewal_count += 1
        issue.save(update_fields=['due_date', 'renewal_count'])

        _audit(request.user, 'renewed', 'library_issue', issue.issue_id,
               str(issue), {'new_due_date': str(issue.due_date)}, request=request)

        return Response({
            'detail': 'Book renewed.',
            'new_due_date': str(issue.due_date),
            'renewal_count': issue.renewal_count,
        })

    @action(detail=False, methods=['get'])
    def current_issues(self, request):
        qs = self.get_queryset().filter(status='issued')
        page = self.paginate_queryset(qs)
        if page is not None:
            return self.get_paginated_response(LibraryIssueSerializer(page, many=True).data)
        return Response(LibraryIssueSerializer(qs, many=True).data)

    @action(detail=False, methods=['get'])
    def overdue(self, request):
        qs = self.get_queryset().filter(status='overdue')
        page = self.paginate_queryset(qs)
        if page is not None:
            return self.get_paginated_response(LibraryIssueSerializer(page, many=True).data)
        return Response(LibraryIssueSerializer(qs, many=True).data)


# ---------------------------------------------------------------------------
#  14. LibraryFine
# ---------------------------------------------------------------------------

class LibraryFineViewSet(AcademicYearDateRangeMixin, DateRangeFilterMixin, viewsets.ModelViewSet):
    # Member/issue lookups are histories and must span sessions; the fine list
    # itself belongs to the session its loan was issued in.
    session_date_field = 'issue__issue_date'
    session_exempt_params = ('member', 'issue')
    # The column a date range applies to on this report.
    date_field = 'created_at'
    queryset = LibraryFine.objects.select_related('member', 'issue', 'collected_by', 'waived_by').all()
    serializer_class = LibraryFineSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = LibraryPagination
    search_fields = ['fine_id', 'member__member_id']

    @action(detail=True, methods=['post'])
    def pay(self, request, pk=None):
        from config.permissions import require_roles
        require_roles(request, 'ADMIN', 'ACCOUNTANT', 'LIBRARIAN')
        fine = self.get_object()
        if fine.status in ('paid', 'waived'):
            return Response({'detail': f'Fine is already {fine.status}.'},
                            status=status.HTTP_400_BAD_REQUEST)

        amount = Decimal(str(request.data.get('amount', 0)))
        payment_mode = request.data.get('payment_mode', 'cash')
        remarks = request.data.get('remarks', '')

        if amount <= 0:
            return Response({'detail': 'Amount must be greater than 0.'},
                            status=status.HTTP_400_BAD_REQUEST)

        if amount > fine.remaining_amount:
            return Response({'detail': f'Amount exceeds remaining balance of {fine.remaining_amount}.'},
                            status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            fine.paid_amount += amount
            fine.collected_by = request.user
            fine.save()

            LibraryFinePayment.objects.create(
                fine=fine,
                amount=amount,
                payment_mode=payment_mode,
                received_by=request.user,
                remarks=remarks,
            )

            _audit(request.user, 'fine_paid', 'library_fine', fine.fine_id,
                   str(fine), {'amount': str(amount), 'mode': payment_mode},
                   request=request)

        return Response({'detail': 'Payment recorded.', 'remaining': str(fine.remaining_amount)})

    @action(detail=True, methods=['post'])
    def waive(self, request, pk=None):
        from config.permissions import require_roles
        require_roles(request, 'ADMIN', 'ACCOUNTANT', 'LIBRARIAN')
        fine = self.get_object()
        if fine.status in ('paid', 'waived'):
            return Response({'detail': f'Fine is already {fine.status}.'},
                            status=status.HTTP_400_BAD_REQUEST)

        amount = Decimal(str(request.data.get('amount', fine.remaining_amount)))
        reason = request.data.get('reason', '')

        if amount <= 0:
            return Response({'detail': 'Amount must be greater than 0.'},
                            status=status.HTTP_400_BAD_REQUEST)

        if amount > fine.remaining_amount:
            return Response({'detail': f'Amount exceeds remaining balance of {fine.remaining_amount}.'},
                            status=status.HTTP_400_BAD_REQUEST)

        fine.waived_amount += amount
        fine.waived_by = request.user
        fine.waived_reason = reason
        fine.save()

        _audit(request.user, 'fine_waived', 'library_fine', fine.fine_id,
               str(fine), {'amount': str(amount), 'reason': reason},
               request=request)

        return Response({'detail': 'Fine waived.', 'remaining': str(fine.remaining_amount)})


# ---------------------------------------------------------------------------
#  15. LibraryReservation
# ---------------------------------------------------------------------------

class LibraryReservationViewSet(viewsets.ModelViewSet):
    queryset = LibraryReservation.objects.select_related('book', 'member').all()
    serializer_class = LibraryReservationSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = LibraryPagination
    filterset_fields = ['status', 'book', 'member']

    def perform_create(self, serializer):
        reservation = serializer.save()
        self._set_queue_position(reservation)

    def _set_queue_position(self, reservation):
        last_pos = (LibraryReservation.objects
                    .filter(book=reservation.book, status='pending')
                    .order_by('-queue_position')
                    .values_list('queue_position', flat=True)
                    .first())
        reservation.queue_position = (last_pos or 0) + 1
        reservation.save(update_fields=['queue_position'])

    @action(detail=True, methods=['post'])
    def cancel(self, request, pk=None):
        reservation = self.get_object()
        if reservation.status in ('fulfilled', 'cancelled', 'expired'):
            return Response({'detail': f'Cannot cancel reservation with status "{reservation.status}".'},
                            status=status.HTTP_400_BAD_REQUEST)

        reservation.status = 'cancelled'
        reservation.save(update_fields=['status'])

        LibraryReservation.objects.filter(
            book=reservation.book, status='pending', queue_position__gt=reservation.queue_position
        ).update(queue_position=F('queue_position') - 1)

        _audit(request.user, 'cancelled', 'library_reservation', reservation.reservation_id,
               str(reservation), {}, request=request)

        return Response({'detail': 'Reservation cancelled.'})


# ---------------------------------------------------------------------------
#  16. LibraryLostBook
# ---------------------------------------------------------------------------

class LibraryLostBookViewSet(DateRangeFilterMixin, viewsets.ModelViewSet):
    # The column a date range applies to on this report.
    date_field = 'report_date'
    queryset = LibraryLostBook.objects.select_related('copy', 'member', 'issue').all()
    serializer_class = LibraryLostBookSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = LibraryPagination

    @action(detail=True, methods=['post'])
    def mark_recovered(self, request, pk=None):
        lost = self.get_object()
        if lost.status == 'recovered':
            return Response({'detail': 'Already marked as recovered.'},
                            status=status.HTTP_400_BAD_REQUEST)

        lost.status = 'recovered'
        lost.resolved_by = request.user
        lost.resolved_date = timezone.localdate()
        lost.save(update_fields=['status', 'resolved_by', 'resolved_date'])

        lost.copy.status = 'available'
        lost.copy.save(update_fields=['status'])
        lost.copy.book.recalculate_copies()

        _audit(request.user, 'recovered', 'library_lost_book', lost.report_id,
               str(lost), {}, request=request)

        return Response({'detail': 'Book marked as recovered.'})

    @action(detail=True, methods=['post'])
    def settle(self, request, pk=None):
        from config.permissions import require_roles
        require_roles(request, 'ADMIN', 'ACCOUNTANT', 'LIBRARIAN')
        lost = self.get_object()
        if lost.status == 'settled':
            return Response({'detail': 'Already settled.'},
                            status=status.HTTP_400_BAD_REQUEST)

        lost.status = 'settled'
        lost.resolved_by = request.user
        lost.resolved_date = timezone.localdate()
        lost.save(update_fields=['status', 'resolved_by', 'resolved_date'])

        lost.copy.status = 'withdrawn'
        lost.copy.save(update_fields=['status'])
        lost.copy.book.recalculate_copies()

        if lost.member and lost.replacement_cost > 0:
            issue = lost.issue
            if issue:
                fine = LibraryFine.objects.create(
                    member=lost.member,
                    issue=issue,
                    academic_year=issue.academic_year or _selected_year(request),
                    original_amount=lost.replacement_cost,
                    reason=f'Lost book: {lost.copy.accession_number}',
                )

        _audit(request.user, 'settled', 'library_lost_book', lost.report_id,
               str(lost), {'cost': str(lost.replacement_cost)}, request=request)

        return Response({'detail': 'Lost book settled.'})


# ---------------------------------------------------------------------------
#  17. LibraryDamageRecord
# ---------------------------------------------------------------------------

class LibraryDamageRecordViewSet(viewsets.ModelViewSet):
    queryset = LibraryDamageRecord.objects.select_related('copy', 'member', 'issue').all()
    serializer_class = LibraryDamageRecordSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = LibraryPagination


# ---------------------------------------------------------------------------
#  18. LibrarySupplier
# ---------------------------------------------------------------------------

class LibrarySupplierViewSet(viewsets.ModelViewSet):
    queryset = LibrarySupplier.objects.all()
    serializer_class = LibrarySupplierSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = LibraryPagination
    search_fields = ['name']


# ---------------------------------------------------------------------------
#  19. LibraryAcquisition
# ---------------------------------------------------------------------------

class LibraryAcquisitionViewSet(DateRangeFilterMixin, viewsets.ModelViewSet):
    # The column a date range applies to on this report.
    date_field = 'request_date'
    queryset = LibraryAcquisition.objects.select_related('supplier', 'category').all()
    serializer_class = LibraryAcquisitionSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = LibraryPagination

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        acq = self.get_object()
        if acq.status != 'requested':
            return Response({'detail': f'Cannot approve acquisition with status "{acq.status}".'},
                            status=status.HTTP_400_BAD_REQUEST)

        acq.status = 'approved'
        acq.approved_by = request.user
        acq.approval_date = timezone.localdate()
        acq.save(update_fields=['status', 'approved_by', 'approval_date'])

        _audit(request.user, 'approved', 'library_acquisition', acq.acquisition_id,
               str(acq), {}, request=request)

        return Response({'detail': 'Acquisition approved.'})

    @action(detail=True, methods=['post'])
    def receive(self, request, pk=None):
        acq = self.get_object()
        if acq.status not in ('approved', 'ordered'):
            return Response({'detail': f'Cannot receive acquisition with status "{acq.status}".'},
                            status=status.HTTP_400_BAD_REQUEST)

        qty = int(request.data.get('quantity', acq.quantity))

        with transaction.atomic():
            author_obj = None
            if acq.author:
                author_obj, _ = Author.objects.get_or_create(name=acq.author)

            publisher_obj = None
            if acq.publisher:
                publisher_obj, _ = Publisher.objects.get_or_create(name=acq.publisher)

            book, _ = Book.objects.get_or_create(
                isbn=acq.isbn,
                defaults={
                    'title': acq.title,
                    'author': author_obj,
                    'publisher': publisher_obj,
                    'category': acq.category,
                    'price': acq.unit_price,
                },
            )

            for i in range(qty):
                acc = f'{book.accession_prefix or "ACC"}-{book.id}-{book.copies.count() + i + 1:04d}'
                bc = f'{uuid.uuid4().hex[:12].upper()}'
                BookCopy.objects.create(
                    book=book,
                    accession_number=acc,
                    barcode=bc,
                    purchase_price=acq.unit_price,
                    purchase_date=timezone.localdate(),
                    supplier=acq.supplier,
                    status='available',
                    condition='new',
                )

            book.recalculate_copies()

            acq.received_quantity += qty
            acq.status = 'received'
            acq.received_date = timezone.localdate()
            acq.save(update_fields=['received_quantity', 'status', 'received_date'])

        _audit(request.user, 'received', 'library_acquisition', acq.acquisition_id,
               str(acq), {'quantity': qty}, request=request)

        return Response({'detail': f'{qty} copies received and added to catalogue.'})


# ---------------------------------------------------------------------------
#  20. LibraryDonation
# ---------------------------------------------------------------------------

class LibraryDonationViewSet(viewsets.ModelViewSet):
    queryset = LibraryDonation.objects.select_related('received_by').all()
    serializer_class = LibraryDonationSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = LibraryPagination


# ---------------------------------------------------------------------------
#  21. LibraryStockVerification
# ---------------------------------------------------------------------------

class LibraryStockVerificationViewSet(DateRangeFilterMixin, viewsets.ModelViewSet):
    # The column a date range applies to on this report.
    date_field = 'created_at'
    queryset = LibraryStockVerification.objects.select_related('location', 'category').prefetch_related('items').all()
    serializer_class = LibraryStockVerificationSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = LibraryPagination

    @action(detail=True, methods=['post'])
    def start(self, request, pk=None):
        verification = self.get_object()
        if verification.status != 'draft':
            return Response({'detail': f'Verification status is "{verification.status}".'},
                            status=status.HTTP_400_BAD_REQUEST)

        verification.status = 'in_progress'
        verification.started_by = request.user
        verification.start_date = timezone.now()
        verification.save(update_fields=['status', 'started_by', 'start_date'])

        return Response({'detail': 'Stock verification started.'})

    @action(detail=True, methods=['post'])
    def scan_item(self, request, pk=None):
        verification = self.get_object()
        if verification.status != 'in_progress':
            return Response({'detail': 'Verification is not in progress.'},
                            status=status.HTTP_400_BAD_REQUEST)

        barcode = request.data.get('barcode')
        accession = request.data.get('accession_number')
        scanned_status = request.data.get('scanned_status', 'found')
        notes = request.data.get('notes', '')

        if not barcode and not accession:
            return Response({'detail': 'barcode or accession_number required.'},
                            status=status.HTTP_400_BAD_REQUEST)

        try:
            if barcode:
                copy = BookCopy.objects.get(barcode=barcode)
            else:
                copy = BookCopy.objects.get(accession_number=accession)
        except BookCopy.DoesNotExist:
            return Response({'detail': 'Copy not found.'}, status=status.HTTP_404_NOT_FOUND)

        item, created = LibraryStockItem.objects.update_or_create(
            verification=verification,
            copy=copy,
            defaults={
                'expected_status': copy.status,
                'scanned_status': scanned_status,
                'scanned_by': request.user,
                'scanned_at': timezone.now(),
                'notes': notes,
            },
        )

        verification.total_found = verification.items.filter(scanned_status='found').count()
        verification.total_missing = verification.items.filter(scanned_status='missing').count()
        verification.total_extra = verification.items.filter(scanned_status='extra').count()
        verification.total_damaged = verification.items.filter(scanned_status='damaged').count()
        verification.save(update_fields=['total_found', 'total_missing', 'total_extra', 'total_damaged'])

        return Response({
            'detail': 'Item scanned.',
            'created': created,
            'copy': copy.accession_number,
            'scanned_status': scanned_status,
        })

    @action(detail=True, methods=['post'])
    def complete(self, request, pk=None):
        verification = self.get_object()
        if verification.status != 'in_progress':
            return Response({'detail': 'Verification is not in progress.'},
                            status=status.HTTP_400_BAD_REQUEST)

        verification.status = 'completed'
        verification.end_date = timezone.now()
        verification.total_expected = BookCopy.objects.count()
        verification.save(update_fields=['status', 'end_date', 'total_expected'])

        return Response({'detail': 'Stock verification completed.',
                         'total_expected': verification.total_expected,
                         'total_found': verification.total_found,
                         'total_missing': verification.total_missing})

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        verification = self.get_object()
        if verification.status != 'completed':
            return Response({'detail': 'Verification is not completed yet.'},
                            status=status.HTTP_400_BAD_REQUEST)

        verification.status = 'approved'
        verification.approved_by = request.user
        verification.save(update_fields=['status', 'approved_by'])

        return Response({'detail': 'Stock verification approved.'})


# ---------------------------------------------------------------------------
#  22. LibraryVisit
# ---------------------------------------------------------------------------

class LibraryVisitViewSet(viewsets.ModelViewSet):
    queryset = LibraryVisit.objects.select_related('member').all()
    serializer_class = LibraryVisitSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = LibraryPagination

    @action(detail=True, methods=['post'])
    def checkout(self, request, pk=None):
        visit = self.get_object()
        if visit.exit_time:
            return Response({'detail': 'Already checked out.'},
                            status=status.HTTP_400_BAD_REQUEST)

        visit.exit_time = timezone.now()
        visit.save(update_fields=['exit_time'])

        return Response({
            'detail': 'Checked out.',
            'duration_minutes': visit.duration_minutes,
        })

    @action(detail=False, methods=['get'])
    def today_stats(self, request):
        today = timezone.localdate()
        visits = LibraryVisit.objects.filter(visit_date=today)
        total = visits.count()
        currently_in = visits.filter(exit_time__isnull=True).count()
        avg_duration = 0
        completed = visits.filter(exit_time__isnull=False)
        if completed.exists():
            total_minutes = sum(v.duration_minutes or 0 for v in completed)
            avg_duration = total_minutes // completed.count() if completed.count() else 0

        purpose_stats = visits.values('purpose').annotate(count=Count('id'))

        return Response({
            'date': str(today),
            'total_visits': total,
            'currently_in_library': currently_in,
            'average_duration_minutes': avg_duration,
            'purpose_breakdown': list(purpose_stats),
        })


# ---------------------------------------------------------------------------
#  23. LibrarySetting (singleton – retrieve / update only)
# ---------------------------------------------------------------------------

class LibrarySettingViewSet(viewsets.ViewSet):
    permission_classes = [IsAuthenticated]

    def list(self, request):
        setting = LibrarySetting.load()
        return Response(LibrarySettingSerializer(setting).data)

    def retrieve(self, request, pk=None):
        setting = LibrarySetting.load()
        return Response(LibrarySettingSerializer(setting).data)

    def update(self, request, pk=None):
        setting = LibrarySetting.load()
        serializer = LibrarySettingSerializer(setting, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    def partial_update(self, request, pk=None):
        return self.update(request, pk)


# ---------------------------------------------------------------------------
#  24. LibraryDashboard
# ---------------------------------------------------------------------------

class LibraryDashboardView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        today = timezone.localdate()

        total_books = Book.objects.count()
        total_copies = BookCopy.objects.count()
        available_copies = BookCopy.objects.filter(status='available').count()
        issued_copies = BookCopy.objects.filter(status='issued').count()
        overdue_copies = BookCopy.objects.filter(status='overdue').count()
        lost_copies = BookCopy.objects.filter(status='lost').count()

        total_members = LibraryMember.objects.filter(status='active').count()
        active_issues = LibraryIssue.objects.filter(status__in=['issued', 'overdue']).count()
        today_issues = LibraryIssue.objects.filter(issue_date=today).count()
        today_returns = LibraryIssue.objects.filter(return_date=today).count()

        overdue_issues = LibraryIssue.objects.filter(status='overdue').count()
        pending_fines = LibraryFine.objects.filter(status__in=['pending', 'partial']).count()
        pending_fine_amount = LibraryFine.objects.filter(
            status__in=['pending', 'partial']
        ).values_list('remaining_amount', flat=True)
        total_pending_fines = str(sum(pending_fine_amount) or Decimal('0.00'))

        pending_reservations = LibraryReservation.objects.filter(status='pending').count()
        today_visits = LibraryVisit.objects.filter(visit_date=today).count()

        recent_issues = LibraryIssue.objects.select_related(
            'book', 'member', 'copy'
        ).order_by('-created_at')[:10]

        overdue_list = LibraryIssue.objects.filter(
            status='overdue'
        ).select_related('book', 'member')[:10]

        books_by_category = (Book.objects
                             .filter(category__isnull=False)
                             .values('category__name')
                             .annotate(count=Count('id'))
                             .order_by('-count')[:10])

        return Response({
            'catalogue': {
                'total_books': total_books,
                'total_copies': total_copies,
                'available_copies': available_copies,
                'issued_copies': issued_copies,
                'overdue_copies': overdue_copies,
                'lost_copies': lost_copies,
            },
            'members': {
                'total_active_members': total_members,
            },
            'circulation': {
                'active_issues': active_issues,
                'today_issues': today_issues,
                'today_returns': today_returns,
                'overdue_issues': overdue_issues,
                'pending_reservations': pending_reservations,
            },
            'fines': {
                'pending_fines_count': pending_fines,
                'total_pending_amount': total_pending_fines,
            },
            'visits': {
                'today_visits': today_visits,
            },
            'recent_issues': LibraryIssueSerializer(recent_issues, many=True).data,
            'overdue_list': LibraryIssueSerializer(overdue_list, many=True).data,
            'books_by_category': list(books_by_category),
        })


# ---------------------------------------------------------------------------
#  25. LibraryAuditLog (read-only)
# ---------------------------------------------------------------------------

class LibraryAuditLogViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = LibraryAuditLog.objects.select_related('user').all()
    serializer_class = LibraryAuditLogSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = LibraryPagination
    filterset_fields = ['module', 'action']
