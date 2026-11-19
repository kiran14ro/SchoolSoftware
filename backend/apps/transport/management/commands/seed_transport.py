"""Seed the Transport module with a realistic working fleet.

Idempotent - safe to run again. Every row is matched on its natural key, so a
second run only fills in what is missing and never duplicates a school that has
already entered its own routes.

Allocations are linked to existing bus-holder students. With no students on file
the command still seeds the fleet and simply reports that it skipped the
student assignments, so this can run before enrolment.
"""
import datetime
from decimal import Decimal

from django.core.management.base import BaseCommand

from apps.transport.models import (
    Vehicle, Driver, Route, Stop, Trip, TransportAllocation, FuelLog,
)

VEHICLES = [
    ('Ba 1 Kha 5567', 'Tata Starbus', 40, 'Bus', 'Blue'),
    ('Ba 2 Pa 8834', 'Tata Magic', 30, 'Bus', 'Green'),
    ('Ga 1 Pa 2190', 'Maruti Suzuki Bolero', 12, 'Van', 'White'),
    ('Ba 5 Ga 4421', 'Force Traveller', 20, 'MiniBus', 'Yellow'),
    ('Ba 9 Kha 7736', 'Hino Rainbow', 45, 'Bus', 'Red'),
]

# (name, licence, phone, alt, address, salary)
DRIVERS = [
    ('Ram Bahadur Thapa', 'DL-KTM-88231', '9801234567', '9812345678', 'Budhanilkantha, Kathmandu', 28000),
    ('Suresh Mahato', 'DL-KTM-90114', '9802345678', '', 'Kirtipur, Kathmandu', 26000),
    ('Kiran Lama', 'DL-KTM-77452', '9803456789', '9813456789', 'Tokha, Lalitpur', 25000),
    ('Bishnu Shrestha', 'DL-KTM-66803', '9804567890', '', 'Panipokhari, Kathmandu', 29000),
    ('Anil Kumar Yadav', 'DL-KTM-55219', '9805678901', '', 'Butwal, Rupandehi', 27000),
]

# (name, start, end, km, fare, minutes, [(stop, order, arrival, fare_from_start)])
ROUTES = [
    ('Kalimati - Baneshwor', 'Kalimati', 'Baneshwor', 8.5, 1500, 45, [
        ('Kalimati Gate', 1, '06:45:00', 1200),
        ('Tinkune', 2, '06:55:00', 1300),
        ('Koteshwor', 3, '07:10:00', 1400),
        ('Baneshwor Chowk', 4, '07:25:00', 1500),
    ]),
    ('Balaju - Bhaktapur', 'Balaju', 'Bhaktapur', 11.0, 1800, 55, [
        ('Balaju', 1, '06:40:00', 1400),
        ('Sundhara', 2, '06:52:00', 1500),
        ('Khumjung', 3, '07:08:00', 1600),
        ('Sallaghari', 4, '07:22:00', 1700),
        ('Bhaktapur Durbar', 5, '07:35:00', 1800),
    ]),
    ('Thapathali - Durbarmarg', 'Thapathali', 'Durbarmarg', 6.2, 1200, 35, [
        ('Thapathali', 1, '06:50:00', 1000),
        ('Kalimati', 2, '07:00:00', 1100),
        ('Ratopul', 3, '07:12:00', 1150),
        ('Durbarmarg', 4, '07:25:00', 1200),
    ]),
    ('Budhanilkantha - Patan', 'Budhanilkantha', 'Patan Durbar', 13.5, 2000, 65, [
        ('Budhanilkantha', 1, '06:30:00', 1600),
        ('Baneshwor', 2, '06:50:00', 1700),
        ('Koteshwor', 3, '07:10:00', 1800),
        ('Jhamsikhel', 4, '07:28:00', 1900),
        ('Patan Durbar', 5, '07:35:00', 2000),
    ]),
    ('Tokha - Ranipokhari', 'Tokha', 'Ranipokhari', 9.0, 1400, 50, [
        ('Tokha Bus Stop', 1, '06:35:00', 1100),
        ('Chandragiri', 2, '06:55:00', 1250),
        ('Kalikot', 3, '07:15:00', 1350),
        ('Ranipokhari', 4, '07:25:00', 1400),
    ]),
]

FUEL = [
    ('Diesel', 9800, 1050, 'Kalash Fuel, Thapathali'),
    ('Diesel', 9750, 1040, 'NOC Fuel, Balaju'),
    ('Petrol', 1520, 1530, 'Sajha Petrol, Koteshwor'),
    ('Diesel', 9820, 1035, 'Bharat Petroleum, Tokha'),
]


class Command(BaseCommand):
    help = 'Seed the transport fleet, drivers, routes, stops, trips, allocations and fuel logs'

    def handle(self, *args, **options):
        created = 0

        vehicles = {}
        for no, model, cap, vtype, color in VEHICLES:
            v, n = Vehicle.objects.get_or_create(
                vehicle_no=no,
                defaults={'model': model, 'capacity': cap, 'vehicle_type': vtype, 'color': color},
            )
            vehicles[model] = v
            created += n
        self.stdout.write(f'Vehicles: {Vehicle.objects.count()} total')

        drivers = {}
        for name, lic, phone, alt, addr, salary in DRIVERS:
            d, n = Driver.objects.get_or_create(
                license_no=lic,
                defaults={'name': name, 'phone': phone, 'alternate_phone': alt,
                          'address': addr, 'salary': Decimal(str(salary))},
            )
            drivers[name] = d
            created += n
        self.stdout.write(f'Drivers: {Driver.objects.count()} total')

        routes = {}
        for route_index, (name, start, end, km, fare, mins, stop_rows) in enumerate(ROUTES, start=1):
            code = f'R{route_index:02d}'
            r, n = Route.objects.get_or_create(
                name=name,
                defaults={'code': code, 'start_point': start, 'end_point': end,
                          'distance_km': Decimal(str(km)),
                          'fare_amount': Decimal(str(fare)),
                          'duration_minutes': mins},
            )
            routes[name] = r
            created += n
            for stop_name, order, arrival, fare_from in stop_rows:
                _, sn = Stop.objects.get_or_create(
                    route=r, name=stop_name,
                    defaults={'order': order,
                              'arrival_time': datetime.time.fromisoformat(arrival),
                              'fare_from_start': Decimal(str(fare_from))},
                )
                created += sn
        self.stdout.write(f'Routes: {Route.objects.count()} total')
        self.stdout.write(f'Stops: {Stop.objects.count()} total')

        # Trips across the last fortnight, one per route per weekday. Fixed dates
        # would age badly, so they are relative to the day the command runs.
        today = datetime.date.today()
        driver_list = list(drivers.values())
        trip_count = 0
        for i, (rname, r) in enumerate(routes.items()):
            for back in range(1, 9):
                day = today - datetime.timedelta(days=back)
                if day.weekday() >= 5:  # no weekend trips
                    continue
                _, n = Trip.objects.get_or_create(
                    route=r, trip_date=day,
                    defaults={'vehicle': list(vehicles.values())[i % len(vehicles)],
                              'driver': driver_list[i % len(driver_list)],
                              'departure_time': datetime.time(6, 30),
                              'arrival_time': datetime.time(7, 45),
                              'status': 'completed' if back > 1 else 'scheduled'},
                )
                created += n
                trip_count += 1
        self.stdout.write(f'Trips: {Trip.objects.count()} total ({trip_count} checked)')

        # Students must exist and be flagged as bus holders before an allocation
        # means anything, so this is skipped rather than guessed at.
        from apps.students.models import Student
        bus_students = list(Student.objects.filter(is_bus_holder=True, is_active=True)[:24])
        if bus_students:
            route_list = list(routes.values())
            for i, student in enumerate(bus_students):
                r = route_list[i % len(route_list)]
                stop = r.stops.filter(fare_from_start__gt=0).first() or r.stops.first()
                _, n = TransportAllocation.objects.get_or_create(
                    student=student, academic_year=student.academic_year,
                    defaults={'route': r, 'stop': stop, 'is_active': True},
                )
                created += n
            self.stdout.write(f'Allocations: {TransportAllocation.objects.count()} total')
        else:
            self.stdout.write(self.style.WARNING(
                'Allocations: skipped - no active bus-holder students found. '
                'Enrol students with the Bus Holder toggle, then run this again.'))

        # Fuel entries are spread over the last month so the spend chart has shape.
        vehicle_list = list(vehicles.values())
        ftype, rate, amount, station = FUEL[0]
        for back in range(0, 30, 5):
            day = today - datetime.timedelta(days=back)
            ftype, rate, amount, station = FUEL[back // 5 % len(FUEL)]
            v = vehicle_list[back % len(vehicle_list)]
            litres = Decimal('55') + Decimal(back % 3) * 5
            _, n = FuelLog.objects.get_or_create(
                vehicle=v, date=day,
                defaults={'quantity_liters': litres,
                          'rate_per_liter': Decimal(str(rate)),
                          'total_amount': (Decimal(str(rate)) * litres).quantize(Decimal('0.01')),
                          'fuel_type': ftype, 'station': station,
                          'odometer_reading': 120000 + back * 420},
            )
            created += n
        self.stdout.write(f'Fuel logs: {FuelLog.objects.count()} total')

        self.stdout.write(self.style.SUCCESS(f'Transport seeded (created {created} new rows).'))
