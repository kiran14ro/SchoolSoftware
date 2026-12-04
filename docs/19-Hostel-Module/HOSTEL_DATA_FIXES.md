# Hostel pages — real-data fixes (2026-11-27)

Checked against the live API (`http://localhost:8000`) and UI
(`http://localhost:3001`). All 10 bed allocations and all 6 room rates are in
session `2083/2084` (id 4); the middleware's current session is `2082/2083`
(id 3). Every hostel page opened on the current session and therefore showed
zero residents, zero rates and 30 free beds.

## What changed

- New `frontend/src/utils/sessionFallback.ts` — probes every academic year and,
  when the current one is empty, selects the newest year that actually has
  data and returns a visible explanation.
- `/hostel/allocations`: auto-opens the session with residents (10 beds
  allotted / 10 active), shows a session notice, and labels per-session cards
  (`Beds Allotted`, `Active`, `Free Beds`) separately from school-wide cards
  (`Hostels`, `Total Beds`). Occupancy is cleared when switching sessions.
- `/hostel/fee-setup`: auto-opens the session with rates (6 rates, 4
  components), shows a session notice, and relabels `Projected / Year` to
  `Rate Sum / Year` with the hint *all configured components, not collections*
  — the old label claimed a collection figure the page cannot know.
- `/hostel/occupancy`: auto-opens the occupied session (10 occupied / 20
  available / 33% full), shows a session notice, and labels occupancy cards by
  session.
- `/hostel` (management dashboard): live counts now come from the occupancy
  report for the session that holds residents — 10 occupied / 20 free instead
  of the stale `is_occupied` flags' 0 / 30. The bed list's Occupied/Vacant
  chips, filter and row badges now use the API's computed `is_free` field,
  which reads active allocations rather than a flag that drifts when a student
  moves out.

## Verification

- `/hostel`: `2 Buildings · 7 Rooms · 30 Beds, 10 occupied · 20 Free Beds in
  2083/2084`; bed tab shows 10 occupied rows and 20 vacant rows.
- `/hostel/allocations`: 10 rows, session `2083/2084`, notice shown.
- `/hostel/fee-setup`: 6 rows, session `2083/2084`, notice shown.
- `/hostel/occupancy`: 10 occupied / 20 available, session `2083/2084`,
  notice shown.
- `tsc --noEmit` passes; no browser console errors on any of the four pages.
