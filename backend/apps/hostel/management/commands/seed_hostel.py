"""Seed the hostel and accommodation sides of transport and hostel management.

Idempotent. Everything is matched on a natural key, so re-running fills gaps
without duplicating a school that has already entered its own rooms and rates.

Run `seed_transport` first - this command links students onto those routes.
"""
import datetime
from decimal import Decimal

from django.core.management.base import BaseCommand

from apps.hostel.models import (
    HostelBuilding, HostelRoom, HostelBed, HostelAllocation, HostelFeeSetup,
)
from apps.students.models import Student, AcademicYear
from apps.transport.models import (
    Route, Stop, TransportAllocation, TransportFeeSetup, TransportSetting, FareSlab,
)
from apps.fees.models import FeeHead

BUILDINGS = [
    ('Boys Hostel', 'BH', 'Boys', 'Koteshwor, Kathmandu', 2, 'Hari Bahadur Shrestha'),
    ('Girls Hostel', 'GH', 'Girls', 'Thapathali, Kathmandu', 2, 'Kamala Gurung'),
]

# (building code, room_no, floor, type, beds, has_bathroom)
ROOMS = [
    ('BH', '101', 1, 'Shared', 4, True),
    ('BH', '102', 1, 'Shared', 4, True),
    ('BH', '201', 2, 'Single', 2, True),
    ('BH', '202', 2, 'Dormitory', 6, False),
    ('GH', '101', 1, 'Shared', 4, True),
    ('GH', '102', 1, 'Shared', 4, True),
    ('GH', '201', 2, 'Dormitory', 6, False),
]

# (component, code, amount, building code or '' for whole school, room type or '')
HOSTEL_FEES = [
    ('Accommodation', 'HACC', 5000, '', ''),
    ('Mess', 'HMES', 2200, '', ''),
    ('Laundry', 'HLAU', 500, '', ''),
    ('Electricity', 'HELE', 300, '', ''),
    # A dormitory bed is priced lower than a shared one - this is the case that
    # proves per-component fallback works, since only Accommodation is overridden
    # here and the other three must still come from the school-wide rates.
    ('Accommodation', 'HACC', 4200, 'BH', 'Dormitory'),
    ('Accommodation', 'HACC', 6500, 'BH', 'Single'),
]

# Distance bands for the route used by the slab example.
SLABS = [
    ('Kalimati - Baneshwor', 0, 3, 1000),
    ('Kalimati - Baneshwor', 3, 5, 1500),
    ('Kalimati - Baneshwor', 5, 8, 2000),
    ('Kalimati - Baneshwor', 8, None, 2500),
]


class Command(BaseCommand):
    help = 'Seed hostels, rooms, beds, residents, hostel fees and transport fares'

    def handle(self, *args, **options):
        created = 0
        year = AcademicYear.objects.filter(is_current=True).first() or AcademicYear.objects.first()
        if not year:
            self.stdout.write(self.style.ERROR('No academic year exists. Create one first.'))
            return

        # ---------------- buildings, rooms, beds ----------------
        buildings = {}
        for name, code, btype, address, floors, warden in BUILDINGS:
            b, n = HostelBuilding.objects.get_or_create(
                code=code,
                defaults={'name': name, 'type': btype, 'address': address,
                          'floored': floors, 'warden_name': warden,
                          'warden_phone': '9800000000'},
            )
            buildings[code] = b
            created += n
        self.stdout.write(f'Hostel buildings: {HostelBuilding.objects.count()} total')

        for code, room_no, floor, rtype, bed_count, bath in ROOMS:
            room, n = HostelRoom.objects.get_or_create(
                building=buildings[code], room_no=room_no,
                defaults={'floor': floor, 'room_type': rtype,
                          'capacity': bed_count, 'has_attached_bathroom': bath},
            )
            created += n
            for i in range(1, bed_count + 1):
                _, bn = HostelBed.objects.get_or_create(room=room, bed_no=f'{i:02d}')
                created += bn
        self.stdout.write(f'Rooms: {HostelRoom.objects.count()} total')
        self.stdout.write(f'Beds: {HostelBed.objects.count()} total')

        # ---------------- hostel fees ----------------
        heads = {}
        for component, code, amount, _b, _r in HOSTEL_FEES:
            head, n = FeeHead.objects.get_or_create(
                code=code,
                defaults={'name': f'Hostel {component}', 'condition': 'monthly',
                          'frequency': 'monthly', 'order': 90},
            )
            heads[code] = head
            created += n

        for component, code, amount, bcode, rtype in HOSTEL_FEES:
            _, n = HostelFeeSetup.objects.get_or_create(
                academic_year=year, component=component,
                building=buildings.get(bcode), room_type=rtype,
                defaults={'amount': Decimal(str(amount)), 'frequency': 'monthly',
                          'fee_head': heads[code]},
            )
            created += n
        self.stdout.write(f'Hostel fee setups: {HostelFeeSetup.objects.filter(academic_year=year).count()} total')

        # ---------------- transport fares ----------------
        s = TransportSetting.load()
        if s.fare_mode == 'fixed':
            self.stdout.write(self.style.WARNING(
                'Fare mode is "fixed rate", so distance bands will not be used. '
                'Switch the mode on Transport Settings to see them in effect.'))

        for route_name, lo, hi, amount in SLABS:
            route = Route.objects.filter(name=route_name).first()
            if not route:
                continue
            _, n = FareSlab.objects.get_or_create(
                route=route, academic_year=year, from_km=Decimal(str(lo)),
                defaults={'to_km': Decimal(str(hi)) if hi is not None else None,
                          'amount': Decimal(str(amount)), 'frequency': 'monthly'},
            )
            created += n

        # Give every route a whole-route fare and every stop its own, priced from
        # the stop's distance where it has one.
        for route in Route.objects.all():
            _, n = TransportFeeSetup.objects.get_or_create(
                academic_year=year, route=route, stop__isnull=True,
                defaults={'amount': Decimal(route.fare_amount or 0), 'frequency': 'monthly'},
            )
            created += n
            for stop in route.stops.all():
                _, sn = TransportFeeSetup.objects.get_or_create(
                    academic_year=year, stop=stop,
                    defaults={'amount': Decimal(stop.fare_from_start or 0),
                              'frequency': 'monthly'},
                )
                created += sn
        self.stdout.write(f'Transport fare setups: {TransportFeeSetup.objects.filter(academic_year=year).count()} total')
        self.stdout.write(f'Fare slabs: {FareSlab.objects.filter(academic_year=year).count()} total')

        # Distance on the stops of the route that has bands, so the slab example
        # actually resolves to different fares.
        banded = Route.objects.filter(name__in=[r[0] for r in SLABS]).first()
        if banded:
            for i, stop in enumerate(banded.stops.order_by('order')):
                step = Decimal(str(i * 2.5))
                if stop.distance_km != step:
                    stop.distance_km = step
                    stop.save(update_fields=['distance_km'])
                    created += 1

        # ---------------- residents ----------------
        students = list(Student.objects.filter(
            academic_year=year, is_active=True).order_by('id')[:16])
        if not students:
            self.stdout.write(self.style.WARNING(
                'No students in this session, so nobody was allotted a bed. '
                'Enrol students first, then run this again.'))
            self.stdout.write(self.style.SUCCESS(f'Seeded accommodation (created {created} new rows).'))
            return

        free_beds = list(HostelBed.objects.filter(
            allocations__isnull=True).order_by('room__building__code', 'room__room_no', 'bed_no'))
        # Only take one bed per student, and keep the database's uniqueness rule
        # happy by never touching an occupied one.
        allotted = 0
        for i, student in enumerate(students):
            if allotted >= len(free_beds):
                break
            # Leave a few day scholars in the mix so the summary card has both
            # states to show rather than every student looking the same.
            if i % 3 == 0:
                continue
            # Re-check per student: `free_beds` was read once, so an earlier
            # iteration in this same run may have taken the bed this one is about
            # to look at, and the unique constraint would then reject it.
            existing = HostelAllocation.objects.filter(
                student=student, academic_year=year, is_active=True).select_related('bed').first()
            if existing:
                continue
            bed = next((b for b in free_beds
                        if not HostelAllocation.objects.filter(
                            bed=b, academic_year=year, is_active=True).exists()), None)
            if bed is None:
                break
            _, n = HostelAllocation.objects.get_or_create(
                student=student, academic_year=year, bed=bed,
                defaults={'room': bed.room, 'building': bed.room.building,
                          'start_date': year.start_date, 'is_active': True,
                          'deposit_amount': Decimal('5000')},
            )
            created += n
            allotted += n
            student.is_hosteler = True
            student.save(update_fields=['is_hosteler'])
        self.stdout.write(f'Hostel residents: {HostelAllocation.objects.filter(academic_year=year, is_active=True).count()} total')

        # ---------------- bus seats ----------------
        routes = list(Route.objects.all())
        seated = 0
        for i, student in enumerate(students):
            if seated >= 12:
                break
            # A student may change route inside a session, so "has a seat" is the
            # question - not "has a seat on this particular route". Matching on
            # the route as well would add a second seat for a student who already
            # had one, and every re-run would add another.
            if TransportAllocation.objects.filter(
                    student=student, academic_year=year, is_active=True).exists():
                continue
            route = routes[i % len(routes)] if routes else None
            if not route:
                break
            stops = list(route.stops.order_by('order'))
            stop = stops[i % len(stops)] if stops else None
            # create(), not get_or_create: the check above already established
            # this student has no seat, and there is no natural key to match on
            # because a student may legitimately hold seats on several routes.
            TransportAllocation.objects.create(
                student=student, academic_year=year, route=route, stop=stop,
                effective_from=year.start_date, seat_no=str(i + 1), is_active=True,
            )
            created += 1
            seated += 1
            student.is_bus_holder = True
            student.save(update_fields=['is_bus_holder'])

        self.stdout.write(f'Bus seats: {TransportAllocation.objects.filter(academic_year=year, is_active=True).count()} total')
        self.stdout.write(self.style.SUCCESS(f'Seeded accommodation (created {created} new rows).'))
