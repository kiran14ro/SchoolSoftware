from django.contrib import admin
from .models import (
    Publisher, Author, Book, BookCopy, LibraryMember, MembershipRule,
    LibraryIssue, LibraryFine, LibraryReservation, LibraryLostBook,
    LibraryDamageRecord, LibraryAcquisition, LibraryDonation,
    LibraryStockVerification, LibraryVisit, LibrarySetting, LibraryAuditLog,
)


@admin.register(Publisher)
class PublisherAdmin(admin.ModelAdmin):
    list_display = ['name', 'phone', 'is_active']
    search_fields = ['name']


@admin.register(Author)
class AuthorAdmin(admin.ModelAdmin):
    list_display = ['name', 'email', 'phone', 'is_active']
    search_fields = ['name']


@admin.register(Book)
class BookAdmin(admin.ModelAdmin):
    list_display = ['title', 'isbn', 'code', 'author', 'publisher', 'total_copies', 'available_copies', 'is_active']
    list_filter = ['category', 'is_active']
    search_fields = ['title', 'isbn', 'code']


@admin.register(BookCopy)
class BookCopyAdmin(admin.ModelAdmin):
    list_display = ['accession_number', 'barcode', 'book', 'status', 'condition']
    list_filter = ['status', 'condition']
    search_fields = ['accession_number', 'barcode']


@admin.register(LibraryMember)
class LibraryMemberAdmin(admin.ModelAdmin):
    list_display = ['member_id', 'member_type', 'status', 'max_books']
    list_filter = ['member_type', 'status']
    search_fields = ['member_id']


@admin.register(LibraryIssue)
class LibraryIssueAdmin(admin.ModelAdmin):
    list_display = ['issue_id', 'book', 'member', 'issue_date', 'due_date', 'return_date', 'status']
    list_filter = ['status']
    search_fields = ['issue_id']


@admin.register(LibraryFine)
class LibraryFineAdmin(admin.ModelAdmin):
    list_display = ['fine_id', 'member', 'original_amount', 'status']
    list_filter = ['status']
    search_fields = ['fine_id']


@admin.register(LibraryReservation)
class LibraryReservationAdmin(admin.ModelAdmin):
    list_display = ['reservation_id', 'book', 'member', 'queue_position', 'status']
    list_filter = ['status']
    search_fields = ['reservation_id']


@admin.register(LibraryLostBook)
class LibraryLostBookAdmin(admin.ModelAdmin):
    list_display = ['report_id', 'copy', 'status', 'replacement_cost']
    list_filter = ['status']
    search_fields = ['report_id']


@admin.register(LibraryDamageRecord)
class LibraryDamageRecordAdmin(admin.ModelAdmin):
    list_display = ['report_id', 'copy', 'damage_type', 'status']
    list_filter = ['status']
    search_fields = ['report_id']


@admin.register(LibraryAcquisition)
class LibraryAcquisitionAdmin(admin.ModelAdmin):
    list_display = ['acquisition_id', 'title', 'supplier', 'quantity', 'status']
    list_filter = ['status']
    search_fields = ['acquisition_id', 'title']


@admin.register(LibraryDonation)
class LibraryDonationAdmin(admin.ModelAdmin):
    list_display = ['donation_id', 'donor_name', 'book_count', 'donation_date']
    search_fields = ['donation_id', 'donor_name']


@admin.register(LibraryStockVerification)
class LibraryStockVerificationAdmin(admin.ModelAdmin):
    list_display = ['verification_id', 'title', 'status', 'start_date', 'end_date']
    list_filter = ['status']
    search_fields = ['verification_id']


@admin.register(LibraryVisit)
class LibraryVisitAdmin(admin.ModelAdmin):
    list_display = ['member', 'visit_date', 'entry_time', 'exit_time', 'purpose']
    list_filter = ['purpose', 'visit_date']


@admin.register(LibrarySetting)
class LibrarySettingAdmin(admin.ModelAdmin):
    list_display = ['library_name', 'library_code']


@admin.register(LibraryAuditLog)
class LibraryAuditLogAdmin(admin.ModelAdmin):
    list_display = ['action', 'module', 'object_id', 'user', 'timestamp']
    list_filter = ['action', 'module']
    search_fields = ['object_id', 'object_repr']
