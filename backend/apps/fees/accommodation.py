"""
Turns a student's transport seat and hostel bed into the fees owed.

This is the bridge between the operational modules and finance. Neither module
stores an amount on the student: a bus fare changes when the stop changes or a
new session sets a new price, and a hostel charge changes when the building
changes. So the charge is worked out here, at billing time, from

    student -> allocation -> route/building -> fare setup -> amount

Keeping that chain in one place is what lets the fee engine, the allocation
screens and the receipt all quote the same figure. A fare typed onto the student
record would be a snapshot that quietly goes stale, and next session every
family would be billed last year's price.

Every function here is read-only. It never writes an amount anywhere, because the
invoice is the record of what was charged and the ledger line is the record of
what was paid - the calculation just says what the two should agree on.
"""
import datetime
from decimal import Decimal

from nepali_date_converter import english_to_nepali_converter, nepali_to_english_converter

D = Decimal('0.01')


def _dec(value):
    """Decimal, tolerating None and the odd string from a form."""
    try:
        return Decimal(str(value if value is not None else 0))
    except Exception:
        return Decimal('0')


# ---------------------------------------------------------------------------
# Nepali calendar helpers
# ---------------------------------------------------------------------------

BS_MONTHS = [
    'Baisakh', 'Jestha', 'Ashadh', 'Shrawan', 'Bhadra', 'Ashwin',
    'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra',
]


def _as_date(value):
    """
    The converter hands back a string on some builds and a date on others.

    Read it once here so every call site gets a real date: `bs_parts` below and
    the month-boundary walk both index `.year`, which a string does not have.
    """
    if isinstance(value, datetime.datetime):
        return value.date()
    if isinstance(value, datetime.date):
        return value
    parts = str(value).split('-')[:3]
    return datetime.date(int(parts[0]), int(parts[1]), int(parts[2]))


def bs_parts(ad_date):
    """AD date -> (bs_year, bs_month 1..12, bs_day)."""
    if not isinstance(ad_date, datetime.date):
        ad_date = _as_date(ad_date)
    bs = english_to_nepali_converter(ad_date.year, ad_date.month, ad_date.day)
    if hasattr(bs, 'year'):
        return int(bs.year), int(bs.month), int(bs.day)
    y, m, d = str(bs).split('-')[:3]
    return int(y), int(m), int(d)


_MONTH_BOUNDS_CACHE = {}


def month_bounds(year, bs_month):
    """
    The AD window a whole BS month covers, as (first_day, last_day).

    The first day is converted directly. The last day cannot be - no BS month
    ends on a fixed AD date - so it is found by stepping forward from the 1st
    until the month number changes. At most a few dozen iterations, and it is
    correct for every year instead of assuming 32 days.

    The result depends only on (year, bs_month) - the Nepali calendar does not
    lean on the school - so it is memoised. The fee engine calls this for every
    month of every student's roll; sharing one computed window per month turns
    ~28 x 12 conversions into ~12, and the Nepali AD<->BS round trip is the
    slowest thing in the accommodation path.
    """
    key = (year, bs_month)
    if key in _MONTH_BOUNDS_CACHE:
        return _MONTH_BOUNDS_CACHE[key]

    start = _as_date(nepali_to_english_converter(year, bs_month, 1))
    _, end_month, _ = bs_parts(start)

    cursor = start
    for _ in range(40):
        nxt = cursor + datetime.timedelta(days=1)
        _, cursor_month, _ = bs_parts(nxt)
        if cursor_month != end_month:
            _MONTH_BOUNDS_CACHE[key] = (start, cursor)
            return start, cursor
        cursor = nxt
    _MONTH_BOUNDS_CACHE[key] = (start, cursor)
    return start, cursor


def prorate(amount, days_used, days_in_month, policy):
    """
    What to charge for a month the service only partly covered.

    `policy` comes from the school's transport setting, because schools differ:
    some charge the whole month for any day of service, some charge half, some
    prorate by the day, some charge nothing until the student has used the bus
    for most of the month. Guessing here would silently over- or under-bill a
    family, so the choice is a deliberate setting rather than a default.
    """
    amount = _dec(amount)
    if amount <= 0:
        return Decimal('0.00')

    if policy == 'none':
        return Decimal('0.00')
    if policy == 'half':
        return (amount / 2).quantize(D)
    if policy == 'daily':
        if days_in_month <= 0:
            return amount.quantize(D)
        return (amount * Decimal(days_used) / Decimal(days_in_month)).quantize(D)
    # 'full' - the default, and what most schools do.
    return amount.quantize(D)


# ---------------------------------------------------------------------------
# Transport
# ---------------------------------------------------------------------------

def active_transport_allocation(student, academic_year, on_date=None):
    """
    The bus seat in force for a session, optionally at a given date.

    A student may have more than one row in a session - they changed route
    mid-term - so the row whose effective window contains the date wins, and
    among several, the one that started most recently. Falling back to the
    current active row keeps a student with no dates set still billable.
    """
    from apps.transport.models import TransportAllocation

    qs = TransportAllocation.objects.filter(
        student=student, academic_year=academic_year, is_active=True
    ).select_related('route', 'stop', 'vehicle')

    if on_date is not None:
        covering = [a for a in qs if a.covers(on_date)]
        if covering:
            # Latest start wins: a student moved from one route to another
            # mid-session has two rows, and the one that began last is the one
            # in force on the date being charged.
            covering.sort(key=lambda a: (a.effective_from or datetime.date.min))
            return covering[-1]
        return None

    return qs.order_by('-effective_from', '-id').first() if qs.exists() else None


def resolve_transport_fare(allocation, academic_year, settings=None):
    """
    What this student's bus costs, and how often.

    Returns {'amount', 'frequency', 'source'} or None when there is nothing to
    charge. `source` records which rule produced the figure, which matters when a
    receipt or an audit asks why a student was charged that number.

    The school's fare_mode decides the rule:

      pickup_point  the stop's own fare, else the whole-route fare. The default,
                    and what most schools run - a child boarding at Baneshwor
                    pays more than one boarding at Kalimati.
      distance      a band that contains the stop's distance from school.
      route         the route fare, whatever stop the student uses.
      fixed         one flat figure for every bus student.

    A stop fare set up for the session wins over the route fare in every mode
    except 'fixed' and 'distance', because naming a specific price for a
    specific boarding point is a more deliberate act than a band.

    `settings` is an optimisation hook: the caller already loaded the single-row
    TransportSetting, so a month-by-month billing loop need not re-query it.
    """
    if allocation is None:
        return None

    from apps.transport.models import (
        TransportFeeSetup, TransportSetting, FareSlab,
    )

    settings = settings if settings is not None else TransportSetting.load()

    if settings.fare_mode == 'fixed':
        amount = _dec(settings.fixed_student_rate)
        if amount <= 0:
            return None
        return {'amount': amount.quantize(D), 'frequency': 'monthly', 'source': 'fixed rate'}

    stop = allocation.stop
    route = allocation.route

    stop_setup = None
    route_setup = None
    if stop is not None:
        stop_setup = TransportFeeSetup.objects.filter(
            academic_year=academic_year, stop=stop, is_active=True).first()
    route_setup = TransportFeeSetup.objects.filter(
        academic_year=academic_year, route=route, stop__isnull=True, is_active=True).first()

    if settings.fare_mode == 'distance':
        km = _dec(stop.distance_km if stop is not None else 0)
        for band in FareSlab.objects.filter(
                academic_year=academic_year, route=route).order_by('from_km'):
            if band.covers(km):
                top = f'{band.to_km:g} km' if band.to_km is not None else 'and above'
                return {'amount': _dec(band.amount).quantize(D),
                        'frequency': band.frequency,
                        'source': f'{band.from_km:g} to {top} band'}

    # A stop fare set up for the session is used only in pickup-point mode. In
    # the other modes the school has said the stop does not affect the price, so
    # honouring it anyway would contradict the setting the accountant chose.
    if settings.fare_mode == 'pickup_point' and stop_setup is not None:
        amount = _dec(stop_setup.amount)
        if amount > 0:
            return {'amount': amount.quantize(D), 'frequency': stop_setup.frequency,
                    'source': f'{stop.name} pickup point'}

    if route_setup is not None:
        amount = _dec(route_setup.amount)
        if amount > 0:
            return {'amount': amount.quantize(D), 'frequency': route_setup.frequency,
                    'source': f'{route.name} whole route'}

    return None


def _allocation_overlapping(student, academic_year, first, last, rows=None):
    """
    The seat that was in force for any part of a month.

    A month is billable if the seat touched it at all, not only if it was
    running on the first day. A student allotted a seat on 1 August must be
    charged for Shrawan (17 Jul - 16 Aug) because they rode for half of it - and
    asking "was there a seat on 17 July?" would say no and drop the month.

    Where several rows overlap the month, the one that starts last wins: that is
    the seat the student was actually on for the back half of it.

    `rows` is an optimisation hook: the fee engine already fetched the student's
    whole allocation list for the session, and re-issuing this query for every
    one of the twelve month calls used to dominate the stats endpoint's cost.
    """
    if rows is None:
        from apps.transport.models import TransportAllocation
        rows = TransportAllocation.objects.filter(
            student=student, academic_year=academic_year, is_active=True
        ).select_related('route', 'stop', 'vehicle')

    touching = []
    for a in rows:
        start = a.effective_from or datetime.date.min
        end = a.effective_to or datetime.date.max
        if start > last or end < first:
            continue
        touching.append(a)

    if not touching:
        return None
    touching.sort(key=lambda a: (a.effective_from or datetime.date.min, a.id))
    return touching[-1]


def transport_charge_for_month(allocation, academic_year, bs_year, bs_month,
                               *, settings=None, allocation_rows=None,
                               fare_cache=None, from_session_start=False):
    """
    The transport charge for one BS month, prorated where the seat started or
    ended mid-month.

    Returns None when the student had no seat that month, so the fee engine adds
    no line at all rather than adding a zero the family would ask about.

    `settings`, `allocation_rows` and `fare_cache` are optimisation hooks for
    the fee engine's month loop: the transport settings, the student's session
    allocations and the resolved fare are all identical across the twelve
    months, so they are fetched once and threaded down instead of re-issued as
    twelve copies of the same queries.
    """
    if settings is None:
        from apps.transport.models import TransportSetting
        settings = TransportSetting.load()

    first, last = month_bounds(bs_year, bs_month)

    if from_session_start:
        # Session-start rule: the student is on the bus for the whole session, so
        # every BS month charges. The seat's effective window (and its mid-month
        # proration) is only relevant to the story of when the seat began.
        alloc = allocation
    else:
        alloc = _allocation_overlapping(
            allocation.student, academic_year, first, last, rows=allocation_rows)
        if alloc is None:
            return None

    if fare_cache is not None and alloc.id in fare_cache:
        fare = fare_cache[alloc.id]
    else:
        fare = resolve_transport_fare(alloc, academic_year, settings=settings)
        if fare_cache is not None:
            fare_cache[alloc.id] = fare
    if fare is None:
        return None

    amount = fare['amount']
    frequency = fare['frequency']

    full_month = {'days_in_month': (last - first).days + 1,
                  'days_used': (last - first).days + 1}

    # A non-monthly fare is billed once a year, in the first month the seat was
    # running - not prorated, because the buyer already paid for the period.
    if frequency != 'monthly':
        if from_session_start:
            only_billed_in_start_month = bs_month == 1
        else:
            only_billed_in_start_month = (
                alloc.effective_from
                and bs_parts(alloc.effective_from)[:2] == (bs_year, bs_month)
            ) or (
                alloc.effective_from is None and bs_month == 1
            )
        if not only_billed_in_start_month:
            return None
        return {'amount': _dec(amount).quantize(D), 'frequency': frequency,
                'fare': fare, 'allocation': alloc, **full_month,
                'prorated': False, 'session_start_rule': from_session_start}

    if from_session_start:
        return {'amount': _dec(amount).quantize(D), 'frequency': frequency,
                'fare': fare, 'allocation': alloc, **full_month,
                'prorated': False, 'session_start_rule': True}

    days_in_month = (last - first).days + 1
    start = max(first, alloc.effective_from) if alloc.effective_from else first
    end = min(last, alloc.effective_to) if alloc.effective_to else last
    days_used = (end - start).days + 1
    if days_used <= 0:
        return None

    charged = prorate(amount, days_used, days_in_month, settings.mid_month_policy)
    if charged <= 0:
        return None

    return {'amount': charged.quantize(D), 'frequency': frequency, 'fare': fare,
            'allocation': alloc, 'days_used': days_used, 'days_in_month': days_in_month,
            'prorated': days_used < days_in_month}


def transport_charge_schedule(student, academic_year, upto_bs_month=None):
    """
    Every transport charge for the session, month by month.

    Useful for showing a family what they will be billed before any invoice
    exists, and for checking the setup does what the school expects.
    """
    alloc = active_transport_allocation(student, academic_year)
    if alloc is None:
        return []
    last = upto_bs_month or 12
    year_start = academic_year.start_date
    bs_year = bs_parts(year_start)[0]
    out = []
    for m in range(1, last + 1):
        charge = transport_charge_for_month(alloc, academic_year, bs_year, m)
        if charge:
            out.append({'month': BS_MONTHS[m - 1], **charge})
    return out


# ---------------------------------------------------------------------------
# Hostel
# ---------------------------------------------------------------------------

def active_hostel_allocation(student, academic_year, on_date=None):
    """The bed in force for a session, optionally at a given date."""
    from apps.hostel.models import HostelAllocation

    qs = HostelAllocation.objects.filter(
        student=student, academic_year=academic_year, is_active=True
    ).select_related('building', 'room', 'bed')

    if on_date is not None:
        covering = [a for a in qs if a.covers(on_date)]
        if covering:
            covering.sort(key=lambda a: a.start_date or on_date)
            return covering[-1]
        return None

    return qs.order_by('-start_date', '-id').first() if qs.exists() else None


def _hostel_overlapping(student, academic_year, first, last, rows=None):
    """
    The bed occupied for any part of a month.

    Same reasoning as _allocation_overlapping: a student who moved into a room on
    5 August occupies that room for August and is charged for it. Only the
    transfer month is billed twice, once per bed, which is correct - they used
    both.

    `rows` is the same optimisation hook as `_allocation_overlapping`: the fee
    engine already holds the student's session allocations, so the month loop
    does not re-query them twelve times.
    """
    if rows is None:
        from apps.hostel.models import HostelAllocation
        rows = HostelAllocation.objects.filter(
            student=student, academic_year=academic_year, is_active=True
        ).select_related('building', 'room', 'bed')

    touching = []
    for a in rows:
        start = a.start_date or datetime.date.min
        end = a.end_date or datetime.date.max
        if start > last or end < first:
            continue
        touching.append(a)

    if not touching:
        return None
    touching.sort(key=lambda a: (a.start_date or datetime.date.min, a.id))
    return touching[-1]


def has_hostel_prefix(name):
    """Whether a component name carries the redundant 'Hostel ' prefix."""
    return (name or '').strip().lower().startswith('hostel ')


def normalize_component(name):
    """A component name reduced to the thing it actually charges for.

    The finance fee heads are created with the prefix already on them - the head
    is "Hostel Mess" - but the component itself is stored without it, as "Mess".
    So a row that bakes the prefix into the component is the same charge under a
    second name, and billing both would charge a family twice for the same dinner.

    Lower-cased because this is an identity, not something to show a parent: on a
    receipt the row still shows the name it was saved under.
    """
    n = (name or '').strip()
    if n.lower().startswith('hostel '):
        n = n[7:].strip()
    return n.lower()


def resolve_hostel_components(allocation, academic_year):
    """
    What a resident owes, broken into its components.

    Each component is {'name', 'amount', 'frequency', 'fee_head_id'} so a receipt
    can list accommodation, mess, laundry and electricity on their own lines
    rather than as one unexplained lump. A family paying Rs. 7,800 should be
    able to see which part is the bed and which part is dinner.

    Each component is resolved on its own: the most specific rate that names it
    wins, falling back through room type, then building, then school-wide.

    Resolving them together would be wrong. A dormitory priced differently from a
    single room sets only Accommodation; if the whole set came from the
    room-type scope, Mess and Laundry would vanish because no room-type rate
    mentions them. Looking up per component means a room-type override changes
    the bed and leaves dinner alone.
    """
    if allocation is None:
        return []

    from apps.hostel.models import HostelFeeSetup

    room_type = allocation.room.room_type if allocation.room_id else ''
    building_id = allocation.building_id

    scopes = [
        {'building_id': building_id, 'room_type': room_type},
        {'building_id': building_id, 'room_type': ''},
        {'building__isnull': True, 'room_type': ''},
    ]

    setups = list(HostelFeeSetup.objects.filter(
        academic_year=academic_year, is_active=True).select_related('fee_head'))

    # Keyed on the normalized component, so two rows describing the same charge
    # under two different names cannot both come back. Within one scope the tie is
    # broken deliberately rather than by whatever the database happened to return
    # first: the canonical name (no stray prefix) wins, and failing that the most
    # recently created row, which is the one somebody edited on purpose.
    def _better(candidate, current):
        if current is None:
            return True
        candidate_prefixed = has_hostel_prefix(candidate.component)
        current_prefixed = has_hostel_prefix(current.component)
        if candidate_prefixed != current_prefixed:
            return not candidate_prefixed
        return candidate.id > current.id

    by_scope = []
    for scope in scopes:
        scope_map = {}
        for s in setups:
            if not _in_scope(s, scope):
                continue
            key = normalize_component(s.component)
            if not key:
                continue
            if _better(s, scope_map.get(key)):
                scope_map[key] = s
        by_scope.append(scope_map)

    resolved = []
    seen = set()
    # Most specific scope first, so the first time a component is seen is its
    # winning rate and later, looser scopes are skipped for it.
    for scope_map in by_scope:
        for component, setup in sorted(scope_map.items()):
            if component in seen:
                continue
            seen.add(component)
            resolved.append(_component(setup))

    return resolved


def _in_scope(setup, scope):
    """Whether a setup row belongs to one of the three fallback scopes."""
    if 'building__isnull' in scope:
        return setup.building_id is None and setup.room_type == ''
    if setup.building_id != scope['building_id']:
        return False
    return setup.room_type == scope['room_type']


def _component(setup):
    return {
        'name': setup.component,
        'amount': _dec(setup.amount).quantize(D),
        'frequency': setup.frequency,
        'fee_head_id': setup.fee_head_id,
    }


def hostel_charge_for_month(allocation, academic_year, bs_year, bs_month,
                            *, settings=None, allocation_rows=None,
                            components_cache=None, from_session_start=False):
    """
    The hostel charge for one BS month, prorated on the same rule as transport.

    Returns {'components': [...], 'total': Decimal} or None when the student was
    not a resident that month.

    `settings`, `allocation_rows` and `components_cache` are optimisation hooks
    for the fee engine's month loop, mirroring `transport_charge_for_month`: the
    prorating policy, the student's allocations and the resolved component list
    do not change from month to month.
    """
    first, last = month_bounds(bs_year, bs_month)

    if from_session_start:
        # Session-start rule: a boarder is resident for the whole session, so
        # every BS month charges the full component rate. The bed's start date
        # (and mid-month proration) only tells the story of when they moved in.
        alloc = allocation
    else:
        alloc = _hostel_overlapping(
            allocation.student, academic_year, first, last, rows=allocation_rows)
        if alloc is None:
            return None

    if components_cache is not None and alloc.id in components_cache:
        components = components_cache[alloc.id]
    else:
        components = resolve_hostel_components(alloc, academic_year)
        if components_cache is not None:
            components_cache[alloc.id] = components
    if not components:
        return None

    days_in_month = (last - first).days + 1
    if from_session_start:
        start, end = first, last
    else:
        start = max(first, alloc.start_date) if alloc.start_date else first
        end = min(last, alloc.end_date) if alloc.end_date else last
    days_used = (end - start).days + 1
    if days_used <= 0:
        return None

    if settings is None:
        from apps.transport.models import TransportSetting
        settings = TransportSetting.load()

    total = Decimal('0.00')
    monthly_parts = []
    for comp in components:
        if comp['frequency'] != 'monthly':
            # Charged once for the session; bill it in the first resident month.
            if from_session_start:
                first_resident_month = bs_month == 1
            else:
                first_resident_month = (
                    alloc.start_date and bs_parts(alloc.start_date)[:2] == (bs_year, bs_month)
                ) or (alloc.start_date is None and bs_month == 1)
            if not first_resident_month:
                continue
            total += comp['amount']
        else:
            if from_session_start:
                amount = _dec(comp['amount'])
            else:
                amount = prorate(comp['amount'], days_used, days_in_month,
                                 settings.mid_month_policy)
            if amount > 0:
                total += amount
        monthly_parts.append({**comp,
                              'charged': comp['amount'] if comp['frequency'] != 'monthly'
                              else (_dec(comp['amount']) if from_session_start
                                    else prorate(comp['amount'], days_used, days_in_month,
                                                 settings.mid_month_policy))})

    if total <= 0:
        return None

    return {'components': monthly_parts, 'total': total.quantize(D),
            'allocation': alloc, 'days_used': days_used,
            'days_in_month': days_in_month,
            'prorated': False if from_session_start else days_used < days_in_month,
            'session_start_rule': from_session_start}


def billable_accommodation_lines(student, academic_year, wanted_heads=None, wanted_months=None):
    """The accommodation charges for a student, one entry per fee head per month.

    Billing needs this flat list; the projection in services.py needs the same
    figures grouped by head, and reworking that grouping would put the money path
    at risk for no gain - so this walks the two primitives
    (`transport_charge_for_month`, `hostel_charge_for_month`) rather than reading
    anything the projection stores. Both therefore resolve from the same
    allocations and the same fee setups, which is what makes a figure projected on
    the fee screen identical to the one that lands on an invoice.

    `wanted_heads` / `wanted_months` narrow the result to what was asked for;
    omit either and everything the student is liable for comes back.

    Returns [(fee_head_id, bs_month_name, amount, description)].
    """
    from apps.fees.models import FeeHead

    bs_year = None
    if academic_year is not None and academic_year.start_date:
        bs_year = bs_parts(academic_year.start_date)[0]
    if bs_year is None:
        return []

    months = list(range(1, 13))
    if wanted_months:
        by_name = {name: i for i, name in enumerate(BS_MONTHS, start=1)}
        months = [by_name[m] for m in wanted_months if m in by_name]

    heads = set(wanted_heads or [])
    out = []

    alloc = active_transport_allocation(student, academic_year)
    if alloc is not None:
        transport_head = FeeHead.objects.filter(
            condition='transport', is_active=True).first()
        if transport_head is not None and (not heads or transport_head.id in heads):
            for m in months:
                charge = transport_charge_for_month(
                    alloc, academic_year, bs_year, m, from_session_start=True)
                if not charge:
                    continue
                note = f"{charge['fare']['source']}"
                if charge.get('prorated'):
                    note += (f" · prorated {charge['days_used']}"
                             f"/{charge['days_in_month']} days")
                out.append((transport_head.id, BS_MONTHS[m - 1],
                            charge['amount'], f"Transport · {note}"))

    alloc = active_hostel_allocation(student, academic_year)
    if alloc is not None:
        for m in months:
            charge = hostel_charge_for_month(
                alloc, academic_year, bs_year, m, from_session_start=True)
            if not charge:
                continue
            for comp in charge['components']:
                if comp['charged'] <= 0 or not comp.get('fee_head_id'):
                    # No finance head behind the component means nowhere to post
                    # it. The fee setup screen names which ones still need one.
                    continue
                if heads and comp['fee_head_id'] not in heads:
                    continue
                # A component already named "Hostel Mess" must not become
                # "Hostel: Hostel Mess" - the heads carry the prefix already.
                label = (comp['name'] if has_hostel_prefix(comp['name'])
                         else f"Hostel: {comp['name']}")
                note = comp['name']
                if charge.get('prorated'):
                    note += (f" · prorated {charge['days_used']}"
                             f"/{charge['days_in_month']} days")
                out.append((comp['fee_head_id'], BS_MONTHS[m - 1],
                            comp['charged'], f"{label} ({note})"))

    return out
