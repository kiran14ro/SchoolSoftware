# Transport pages — real-data accuracy fixes (2026-11-27)

Every finding below was checked against the running API at
`http://localhost:8000` and the live UI at `http://localhost:3001`.

## 1. `/transport/allocations` showed 0 seats

Two independent causes:

1. The frontend called `/api/transport/allocations/`, which is not registered.
   The real route is `/api/transport/transport-allocations/`
   (`backend/apps/transport/urls.py:22`).
2. `TransportAllocationViewSet.get_queryset()` (`backend/apps/transport/views.py:58-67`)
   scopes to the supplied `academic_year`, else to the middleware's current year,
   else returns nothing. All 16 seeded seats are in `2083/2084` (id 4) while the
   globally current year is `2082/2083` (id 3), so a correct-but-unscoped call
   still returned an empty page.

Fix in `frontend/src/pages/TransportAllocationPage.tsx`:

- read every session explicitly (`academicYears.list()` then one
  `allocations.list({ academic_year: y.id, page_size: 1000 })` per year), then
  filter in memory;
- if the current session has no seats but another one does, auto-select that
  session and show a visible notice;
- show per-session counts for seats/active and label routes, stops and buses as
  fleet-wide so the cards do not pretend to be session-scoped.

Verified: 16 seats / 16 active, year `2083/2084` auto-selected, 16 table rows,
notice text shown, no console errors.

## 2. `/transport` showed IDs instead of names

`StopSerializer`, `TripSerializer` and `FuelLogSerializer` used `fields='__all__'`
with no computed display fields, while the UI read `route_name`, `vehicle_no`
and `driver_name`. Search on those columns was dead as well.

Fix in `backend/apps/transport/serializers.py`:

- `StopSerializer.route_name` (from `route.name`);
- `TripSerializer.route_name`, `vehicle_no`, `driver_name`;
- `FuelLogSerializer.vehicle_no`;
- `TripSerializer.to_internal_value()` maps legacy snake_case statuses
  (`scheduled`, `in_progress`, …) onto the model's canonical values
  (`Scheduled`, `InProgress`, …), so editing an old row no longer fails choice
  validation.

Fix in `frontend/src/pages/TransportPage.tsx`:

- case/separator-insensitive `tripKey()` for chips, filters and badges;
- labels read `Scheduled / In Progress / Completed / Cancelled`;
- client-side fallbacks from the already-loaded route/vehicle/driver lists, so
  names show even before the backend restarts;
- `page_size=1000` on every list request (the API default of 50 silently hid
  rows from the client-side search and pagination);
- create payloads now satisfy the model: vehicle type is a choice dropdown,
  vehicle capacity and driver licence are required, trip date/departure time
  are required, and fuel `total_amount` is computed as litres × rate (the field
  is required by the model but was never sent);
- stop form exposes `distance_km`, which distance-based fare slabs actually
  match against;
- failed list requests raise a toast instead of silently showing an empty page.

Verified: stops show `Balaju - Bhaktapur`, trips show route + `Ba 5 Ga 4421` +
`Bishnu Shrestha` and `Completed` for legacy lowercase data, fuel rows show
registration numbers and `Rs. 539,000`, 25 trips / 6 fuel logs loaded, no
console errors.

## 3. `/transport/settings` and `/finance/transport-fee` looked empty

All 4 distance bands and all 27 fares belong to `2083/2084`, but both pages
opened on the current `2082/2083` and showed "no bands / no fares set".

Both pages now probe every session on first load, auto-select a session that
actually has data when the current one is empty, and say why in a notice. Manual
session switching still works.

Also fixed in `TransportFeePage.tsx`:

- `Projected / Year` added route **and** stop fares, though a student pays one
  or the other. It is now `Top Rate / Year` — the highest single annualised
  fare — with a hint that it is not a collection total.
- The validation comment described the opposite of the rule the code enforces;
  it now matches the backend's "stop fare ≤ route fare".

Verified: settings opened on `2083/2084` with 4 bands on the Kalimati route;
fee setup opened on `2083/2084` with 27 fares over 5 routes; notices shown; no
console errors.

## 4. Backend consistency

- `FARE_MODE_CHOICES` (`backend/apps/transport/models.py`) gained `fixed`, which
  the fee resolver and the UI already supported. Migration
  `0006_alter_transportsetting_fare_mode.py` records the choice-only change.
- `bulk_save.check_violation()` in `backend/apps/transport/views.py` appended an
  error but returned `None`, so callers' `if check_violation(...): continue`
  never skipped the invalid row. It now returns `True` on a violation.

## 5. Documentation

Stale `/api/transport/allocations/` references corrected in
`docs/18-Transport-Module/README.md` and `docs/20-API-Documentation/README.md`.

## Verification

- `tsc --noEmit` passes.
- `python3 -m py_compile` passes on every edited backend file.
- Live UI checks recorded above; no browser console errors.
