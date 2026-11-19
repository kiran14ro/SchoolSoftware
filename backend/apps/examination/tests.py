from django.test import TestCase
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model

from apps.students.models import AcademicYear, ClassRoom, Section
from apps.examination.models import ClassRoutine, Exam, ExamType, ExamRoutine, Subject

URL = "/api/examination/exam-routines/bulk_create/"


class BulkRoutineTests(TestCase):
    """A routine row is unique on (exam, class_room, subject, exam_date)."""

    def setUp(self):
        User = get_user_model()
        self.user = User.objects.create_user(username="t_admin", password="x")
        self.user.is_staff = True
        self.user.save()

        self.ay = AcademicYear.objects.create(
            name="2083/084", start_date="2026-04-14", end_date="2027-04-13"
        )
        self.cr = ClassRoom.objects.create(name="Class 1")
        self.et = ExamType.objects.create(name="First Terminal", code="FT")
        self.exam = Exam.objects.create(
            name="Class 1 First Terminal",
            exam_type=self.et,
            academic_year=self.ay,
            class_room=self.cr,
            start_date="2026-08-12",
            end_date="2026-08-20",
        )
        self.sub = Subject.objects.create(
            name="English", code="ENG", full_marks=75, pass_marks=35
        )
        self.client = APIClient()
        self.client.force_authenticate(self.user)

    def row(self, subject=None, date="2026-08-12", exam=None, class_room=None, section=None):
        return {
            "exam": (exam or self.exam).id,
            "class_room": (class_room or self.cr).id,
            "section": section,
            "subject": (subject or self.sub).id,
            "exam_date": date,
            "start_time": "10:00",
            "end_time": "12:00",
            "hall": "Hall 1",
        }

    def post(self, rows, academic_year=None):
        payload = {
            "rows": rows,
            "academic_year": self.ay.id if academic_year is None else academic_year,
        }
        return self.client.post(URL, payload, format="json")

    def test_creates_every_row(self):
        sub2 = Subject.objects.create(name="Math", code="MTH")
        r = self.post([self.row(), self.row(subject=sub2)])
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data["created"], 2)
        self.assertEqual(ExamRoutine.objects.count(), 2)

    def test_skips_rows_that_already_exist(self):
        ExamRoutine.objects.create(
            exam=self.exam,
            class_room=self.cr,
            subject=self.sub,
            exam_date="2026-08-12",
            start_time="10:00",
            end_time="12:00",
        )
        r = self.post([self.row()])
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data["created"], 0)
        self.assertEqual(len(r.data["skipped"]), 1)
        self.assertEqual(ExamRoutine.objects.count(), 1)

    def test_flags_duplicates_inside_one_payload(self):
        r = self.post([self.row(), self.row()])
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data["created"], 1)
        self.assertEqual(len(r.data["duplicates"]), 1)
        self.assertEqual(ExamRoutine.objects.count(), 1)

    def test_same_date_different_class_is_allowed(self):
        """Two classes can sit the same paper on the same day."""
        cr2 = ClassRoom.objects.create(name="Class 2")
        exam2 = Exam.objects.create(
            name="Class 2 First Terminal",
            exam_type=self.et,
            academic_year=self.ay,
            class_room=cr2,
            start_date="2026-08-12",
            end_date="2026-08-20",
        )
        r = self.post(
            [self.row(), self.row(exam=exam2, class_room=cr2)]
        )
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data["created"], 2)
        self.assertEqual(r.data["duplicates"], [])

    def test_same_date_same_class_different_subject_is_allowed(self):
        sub2 = Subject.objects.create(name="Math", code="MTH")
        r = self.post([self.row(), self.row(subject=sub2)])
        self.assertEqual(r.data["duplicates"], [])
        self.assertEqual(r.data["created"], 2)

    def test_separate_section_papers_are_not_duplicates(self):
        """One paper per section is a real paper, not a duplicate."""
        sec_a = Section.objects.create(name="A")
        sec_a.class_rooms.add(self.cr)
        sec_b = Section.objects.create(name="B")
        sec_b.class_rooms.add(self.cr)
        r = self.post(
            [
                self.row(section=sec_a.id),
                self.row(section=sec_b.id),
                self.row(section=sec_a.id),
            ]
        )
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data["created"], 2)
        self.assertEqual(len(r.data["duplicates"]), 1)
        self.assertEqual(ExamRoutine.objects.count(), 2)

    def test_combined_and_section_paper_coexist(self):
        sec_a = Section.objects.create(name="A")
        sec_a.class_rooms.add(self.cr)
        r = self.post([self.row(), self.row(section=sec_a.id)])
        self.assertEqual(r.data["duplicates"], [])
        self.assertEqual(r.data["created"], 2)

    def test_invalid_row_blocks_the_whole_batch(self):
        """Partial writes would leave a half-built routine, so reject instead."""
        bad = self.row()
        bad.pop("class_room")
        r = self.post([self.row(), bad])
        self.assertEqual(r.status_code, 400)
        self.assertEqual(len(r.data), 2)
        self.assertIn("class_room", r.data[1])
        self.assertEqual(ExamRoutine.objects.count(), 0)

    def test_requires_academic_year(self):
        r = self.client.post(URL, {"rows": [self.row()]}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertEqual(ExamRoutine.objects.count(), 0)

    def test_rejects_empty_and_non_list_rows(self):
        self.assertEqual(self.post([]).status_code, 400)
        self.assertEqual(
            self.client.post(URL, {"academic_year": self.ay.id, "rows": "x"}, format="json").status_code,
            400,
        )

    def test_requires_authentication(self):
        self.client.force_authenticate(None)
        self.assertIn(self.post([self.row()]).status_code, (401, 403))


CLASS_URL = "/api/examination/class-routines/bulk_create/"


class BulkClassRoutineTests(TestCase):
    """A weekly slot is unique on (academic_year, class_room, day, period_number).

    Section is intentionally absent from the database constraint, so two
    sections of one class cannot take the same period.
    """

    def setUp(self):
        User = get_user_model()
        self.user = User.objects.create_user(username="t_cls_admin", password="x")
        self.user.is_staff = True
        self.user.save()

        self.ay = AcademicYear.objects.create(
            name="2083/084", start_date="2026-04-14", end_date="2027-04-13"
        )
        self.cr = ClassRoom.objects.create(name="Class 1")
        self.sub = Subject.objects.create(name="English", code="ENG")
        self.sub2 = Subject.objects.create(name="Math", code="MTH")
        self.sec_a = Section.objects.create(name="A")
        self.sec_a.class_rooms.add(self.cr)
        self.sec_b = Section.objects.create(name="B")
        self.sec_b.class_rooms.add(self.cr)
        self.client = APIClient()
        self.client.force_authenticate(self.user)

    def row(self, day="Sunday", period=1, subject=None, section=None, class_room=None):
        return {
            "class_room": (class_room or self.cr).id,
            "section": section,
            "day": day,
            "period_number": period,
            "start_time": "08:00",
            "end_time": "08:45",
            "subject": (subject or self.sub).id,
            "room_no": "101",
        }

    def post(self, rows, academic_year="__default__"):
        payload = {"rows": rows}
        payload["academic_year"] = self.ay.id if academic_year == "__default__" else academic_year
        return self.client.post(CLASS_URL, payload, format="json")

    def test_creates_every_row(self):
        r = self.post([self.row(), self.row(day="Monday")])
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data["created"], 2)
        self.assertEqual(ClassRoutine.objects.count(), 2)

    def test_requires_academic_year(self):
        r = self.client.post(CLASS_URL, {"rows": [self.row()]}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertEqual(ClassRoutine.objects.count(), 0)

    def test_rejects_empty_and_non_list_rows(self):
        self.assertEqual(self.post([]).status_code, 400)
        self.assertEqual(self.post("x").status_code, 400)

    def test_requires_authentication(self):
        self.client.force_authenticate(None)
        self.assertIn(self.post([self.row()]).status_code, (401, 403))

    def test_invalid_row_blocks_the_whole_batch(self):
        bad = self.row()
        bad.pop("subject")
        r = self.post([self.row(), bad])
        self.assertEqual(r.status_code, 400)
        self.assertEqual(ClassRoutine.objects.count(), 0)

    def test_skips_slot_that_already_exists(self):
        ClassRoutine.objects.create(
            academic_year=self.ay,
            class_room=self.cr,
            day="Sunday",
            period_number=1,
            start_time="08:00",
            end_time="08:45",
            subject=self.sub,
        )
        r = self.post([self.row()])
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data["created"], 0)
        self.assertEqual(len(r.data["skipped"]), 1)
        self.assertEqual(ClassRoutine.objects.count(), 1)

    def test_flags_duplicate_slot_inside_one_payload(self):
        r = self.post([self.row(), self.row()])
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data["created"], 1)
        self.assertEqual(len(r.data["duplicates"]), 1)

    def test_two_sections_cannot_share_a_period(self):
        """The database key ignores section, so section B is reported, not crashed."""
        r = self.post([self.row(section=self.sec_a.id), self.row(section=self.sec_b.id)])
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data["created"], 1)
        self.assertEqual(len(r.data["duplicates"]), 1)
        self.assertEqual(ClassRoutine.objects.count(), 1)

    def test_different_periods_and_days_are_allowed(self):
        r = self.post(
            [
                self.row(day="Sunday", period=1),
                self.row(day="Sunday", period=2),
                self.row(day="Monday", period=1),
            ]
        )
        self.assertEqual(r.data["duplicates"], [])
        self.assertEqual(r.data["created"], 3)

    def test_same_slot_in_another_session_is_allowed(self):
        ay2 = AcademicYear.objects.create(
            name="2084/085", start_date="2027-04-14", end_date="2028-04-12"
        )
        ClassRoutine.objects.create(
            academic_year=ay2,
            class_room=self.cr,
            day="Sunday",
            period_number=1,
            start_time="08:00",
            end_time="08:45",
            subject=self.sub,
        )
        r = self.post([self.row()])
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data["created"], 1)
        self.assertEqual(r.data["skipped"], [])

    def test_rows_are_saved_into_the_requested_session(self):
        r = self.post([self.row()])
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(ClassRoutine.objects.get().academic_year_id, self.ay.id)
