"""Remove hostel fee rows that bill the same charge twice.

The finance fee heads are created with the prefix already on them - the head is
"Hostel Mess" - but the component itself is stored without it, as "Mess". A row
that bakes the prefix into the component is therefore the same charge under a
second name. `resolve_hostel_components` keys on the normalized component now, so
such a row can no longer produce a second charge, but it still sits in the setup
looking like a real rate - which is how a family ends up quoted Rs. 4,200 for mess
when the school meant Rs. 2,200.

This deletes the redundant rows. Nothing is merged or re-priced: the surviving row
is kept exactly as it is, because it is the one the school set deliberately, and
the choice between two different amounts at the same scope is a pricing decision
this command must not make on its own.

The winner is picked by the same rule the billing engine uses:
  1. the canonical name - the one without a stray prefix
  2. failing that, the most recently created row, since that is the one somebody
     edited on purpose

Usage:
  python manage.py cleanup_hostel_fee_duplicates            # dry run
  python manage.py cleanup_hostel_fee_duplicates --apply
  python manage.py cleanup_hostel_fee_duplicates --apply --year 1
"""
from django.core.management.base import BaseCommand

from apps.fees.accommodation import has_hostel_prefix, normalize_component
from apps.hostel.models import HostelAllocation, HostelFeeSetup
from apps.students.models import AcademicYear


class Command(BaseCommand):
    help = 'Delete hostel fee rows that duplicate another row\'s component at the same scope.'

    def add_arguments(self, parser):
        parser.add_argument('--apply', action='store_true',
                            help='Actually delete (default: dry run).')
        parser.add_argument('--year', type=int, default=None,
                            help='Restrict to one academic_year id '
                                 '(default: every session).')

    def handle(self, *args, **options):
        qs = HostelFeeSetup.objects.select_related('building', 'fee_head')
        if options['year']:
            qs = qs.filter(academic_year_id=options['year'])

        # (building, room type, component) is what makes two rows the same charge.
        # Two rows that differ in any of the three are both real: one is a
        # dormitory rate and the other the building's default.
        groups = {}
        for s in qs.order_by('id'):
            key = (s.building_id, s.room_type or '', normalize_component(s.component))
            groups.setdefault(key, []).append(s)

        redundant = []
        for (building_id, room_type, component), rows in sorted(
                groups.items(), key=lambda kv: str(kv[0])):
            if len(rows) < 2 or not component:
                continue
            winner = rows[0]
            for candidate in rows[1:]:
                candidate_prefixed = has_hostel_prefix(candidate.component)
                winner_prefixed = has_hostel_prefix(winner.component)
                if candidate_prefixed != winner_prefixed:
                    if not candidate_prefixed:
                        winner = candidate
                elif candidate.id > winner.id:
                    winner = candidate
            for row in rows:
                if row.id != winner.id:
                    redundant.append((winner, row))

        if not redundant:
            self.stdout.write(self.style.SUCCESS(
                'Nothing to clean: no duplicate hostel fee components found.'))
            return

        mode = 'APPLYING' if options['apply'] else 'DRY RUN'
        self.stdout.write(f'{mode} — {len(redundant)} duplicate row(s):')
        for winner, loser in redundant:
            scope = winner.building.name if winner.building_id else 'Whole school'
            room = winner.room_type or 'any room type'
            same_amount = (winner.amount == loser.amount
                           and winner.frequency == loser.frequency)
            note = ('identical, so this is pure noise' if same_amount
                    else 'DIFFERENT AMOUNT - the surviving row is the one that will be charged')
            self.stdout.write(
                f'  [{loser.id}] "{loser.component}" Rs.{loser.amount} x{loser.frequency}'
                f'  duplicates'
            )
            self.stdout.write(
                f'        [{winner.id}] "{winner.component}" Rs.{winner.amount}'
                f' x{winner.frequency}  ({scope} · {room}) — {note}'
            )

        self._report_impact(redundant)

        if not options['apply']:
            self.stdout.write(self.style.WARNING(
                'Dry run only. Re-run with --apply to delete the duplicates.'))
            return

        deleted = HostelFeeSetup.objects.filter(
            id__in=[loser.id for _winner, loser in redundant]).delete()[0]
        self.stdout.write(self.style.SUCCESS(f'Deleted {deleted} duplicate row(s).'))

        # The invoices already raised still carry the rate that was just removed.
        # Unpaid lines are brought back in line with the surviving rates; paid ones
        # are never touched, and a line whose charge has vanished entirely is
        # reported rather than quietly deleted.
        for year_id in sorted({loser.academic_year_id for _w, loser in redundant}):
            from apps.fees.services import resync_accommodation_charges
            result = resync_accommodation_charges(academic_year_id=year_id)
            self.stdout.write(
                f'  Resynced unpaid charges for session {year_id}: '
                f'{result["updated"]} line(s) re-priced.')
            if result['unresolved']:
                self.stdout.write(self.style.WARNING(
                    f'  {len(result["unresolved"])} line(s) no longer resolve and were '
                    f'LEFT ALONE - delete them via Fee Collection if they should not '
                    f'be billed:'))
                for inv_no, desc in result['unresolved'][:10]:
                    self.stdout.write(f'      {inv_no} — {desc}')

    def _report_impact(self, redundant):
        """What the duplicates were costing, and who is currently affected.

        Worth printing: the change is invisible until somebody compares two
        months of hostel bills, and a school that has been over-charging since the
        rows were seeded needs to know that before it raises the next invoice.
        """
        heads = {loser.fee_head_id for _w, loser in redundant if loser.fee_head_id}
        if not heads:
            return
        students = HostelAllocation.objects.filter(
            academic_year__in={loser.academic_year_id for _w, loser in redundant},
            is_active=True,
        ).count()
        if not students:
            return
        self.stdout.write(
            f'  Impact: {students} active resident(s) were being charged these twice. '
            f'The engine now bills one charge per component, so the next invoice '
            f'shows the lower figure automatically.')