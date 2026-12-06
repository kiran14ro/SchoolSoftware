from datetime import date

from django.test import RequestFactory, TestCase

from apps.cas.models import CASTerm
from apps.fees.models import FeeHead, FeeStructure
from apps.school.session_rollover import previous_session, rollover_session
from apps.students.middleware import AcademicYearMiddleware
from apps.students.models import AcademicYear, ClassRoom


class SessionRolloverTests(TestCase):
    """A new session inherits setup data, never transactions, and only once."""

    def setUp(self):
        self.old = AcademicYear.objects.create(
            name='2082/2083', start_date=date(2025, 4, 15), end_date=date(2026, 4, 14))
        self.new = AcademicYear.objects.create(
            name='2083/2084', start_date=date(2026, 4, 15), end_date=date(2027, 4, 14))
        self.class_room = ClassRoom.objects.create(name='Class 1')
        self.head = FeeHead.objects.create(name='Tuition Fee')
        FeeStructure.objects.create(
            class_room=self.class_room, fee_head=self.head,
            academic_year=self.old, amount=1200)
        CASTerm.objects.create(
            name='First Term', academic_year=self.old, order=1,
            start_date=date(2025, 4, 20), end_date=date(2025, 8, 20), is_current=True)

    def test_previous_session_is_the_year_before(self):
        self.assertEqual(previous_session(self.new), self.old)

    def test_setup_rows_are_copied(self):
        summary = rollover_session(self.old, self.new)
        self.assertEqual(summary['fees.FeeStructure'], 1)
        self.assertEqual(summary['cas.CASTerm'], 1)

        structure = FeeStructure.objects.get(academic_year=self.new)
        self.assertEqual(structure.amount, 1200)
        self.assertEqual(structure.class_room, self.class_room)

        term = CASTerm.objects.get(academic_year=self.new)
        # Term dates move with the session instead of pointing at last year.
        self.assertEqual(term.start_date, date(2026, 4, 20))

    def test_running_again_creates_nothing(self):
        rollover_session(self.old, self.new)
        summary = rollover_session(self.old, self.new)
        self.assertEqual(sum(summary.values()), 0)
        self.assertEqual(FeeStructure.objects.filter(academic_year=self.new).count(), 1)
        self.assertEqual(CASTerm.objects.filter(academic_year=self.new).count(), 1)


class SelectedSessionMiddlewareTests(TestCase):
    """The app's session switcher must win over the server's stored flag."""

    def setUp(self):
        self.old = AcademicYear.objects.create(
            name='2082/2083', start_date=date(2025, 4, 15), end_date=date(2026, 4, 14),
            is_current=True)
        self.new = AcademicYear.objects.create(
            name='2083/2084', start_date=date(2026, 4, 15), end_date=date(2027, 4, 14))

    def test_header_chooses_the_session(self):
        request = RequestFactory().get('/', HTTP_X_ACADEMIC_YEAR=str(self.new.id))
        AcademicYearMiddleware(lambda r: None).process_request(request)
        self.assertEqual(request.academic_year, self.new)

    def test_query_parameter_wins_over_header(self):
        request = RequestFactory().get(
            f'/?academic_year={self.old.id}', HTTP_X_ACADEMIC_YEAR=str(self.new.id))
        AcademicYearMiddleware(lambda r: None).process_request(request)
        self.assertEqual(request.academic_year, self.old)

    def test_header_all_clears_the_scope(self):
        request = RequestFactory().get('/', HTTP_X_ACADEMIC_YEAR='all')
        AcademicYearMiddleware(lambda r: None).process_request(request)
        self.assertIsNone(request.academic_year)
