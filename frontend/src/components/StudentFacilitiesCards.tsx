import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { StudentFacilities } from '../types';
import { Panel, SectionTitle, Badge } from './CuteUI';

/**
 * The six facilities a school provides, in the order a clerk looks for them.
 *
 * Declared once so the profile tab and the overview screen agree on what exists
 * and on where each one is edited. `link` is the module that owns the record -
 * this screen only reports, so every card points at the place the change is made
 * rather than pretending to be an editor itself.
 */
export const FACILITIES = [
  {
    key: 'transport', emoji: '🚌', title: 'Transport', link: '/transport/allocations',
    tint: 'bg-sky-50 text-sky-600 border-sky-100',
  },
  {
    key: 'hostel', emoji: '🏠', title: 'Hostel', link: '/hostel/allocations',
    tint: 'bg-violet-50 text-violet-600 border-violet-100',
  },
  {
    key: 'scholarship', emoji: '🎓', title: 'Scholarship', link: '/finance/scholarship',
    tint: 'bg-amber-50 text-amber-600 border-amber-100',
  },
  {
    key: 'discount', emoji: '💰', title: 'Discount', link: '/finance/discount',
    tint: 'bg-emerald-50 text-emerald-600 border-emerald-100',
  },
  {
    key: 'library', emoji: '📚', title: 'Library', link: '/library/members',
    tint: 'bg-indigo-50 text-indigo-600 border-indigo-100',
  },
  {
    key: 'medical', emoji: '🏥', title: 'Medical', link: '',
    tint: 'bg-rose-50 text-rose-600 border-rose-100',
  },
  {
    // Meal plans, sports, ECA and the rest. Transport/hostel/library keep their
    // own cards above because they have their own allocation screens.
    key: 'other', emoji: '✨', title: 'Other Facilities', link: '/facilities/setup',
    tint: 'bg-teal-50 text-teal-600 border-teal-100',
  },
] as const;

export type FacilityKey = typeof FACILITIES[number]['key'];

const rupees = (n: number | string | undefined | null) =>
  `Rs. ${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** One row of detail. Empty values are skipped rather than shown as dashes. */
function Detail({ label, value }: { label: string; value: ReactNode }) {
  if (value === null || value === undefined || value === '' ) return null;
  return (
    <div className="flex items-baseline justify-between gap-3 py-1">
      <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide shrink-0">{label}</span>
      <span className="text-[11px] font-bold text-slate-700 text-right">{value}</span>
    </div>
  );
}

function Card({ children, enrolled, tint }: { children: ReactNode; enrolled: boolean; tint: string }) {
  return (
    <div className={`rounded-2xl border p-3.5 transition-colors ${enrolled ? tint + ' bg-opacity-40' : 'border-slate-100 bg-slate-50/50'}`}>
      {children}
    </div>
  );
}

/**
 * One student's facilities, with what each one costs.
 *
 * The money comes from the fee engine's own resolvers, so this and the student's
 * bill cannot disagree. Nothing here is editable: every card links to the module
 * that owns the record.
 */
export function FacilitiesCards({ data }: { data: StudentFacilities | null }) {
  if (!data) return null;

  const t = data.transport;
  const h = data.hostel;
  const s = data.scholarship;
  const d = data.discount;
  const lib = data.library;
  const m = data.medical;
  const o = data.other ?? { enrolled: false, count: 0, items: [] };

  const perYear = (amount: number, frequency: string) =>
    amount * ({ monthly: 12, quarterly: 4, half_yearly: 2, annual: 1 }[frequency] ?? 1);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
      {/* ---------------- Transport ---------------- */}
      <Card enrolled={t.enrolled} tint={FACILITIES[0].tint}>
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <span className="text-sm font-extrabold text-slate-700">🚌 Transport</span>
          {t.enrolled
            ? <Badge tone="sky">{t.route || 'Bus'}</Badge>
            : <span className="text-[10px] font-bold text-slate-400">Not enrolled</span>}
        </div>
        {t.enrolled ? (
          <>
            <Detail label="Bus" value={[t.vehicle_no, t.vehicle_model].filter(Boolean).join(' · ') || '—'} />
            <Detail label="Pickup point" value={t.stop || 'Whole route'} />
            <Detail label="Seat" value={t.seat_no || '—'} />
            <Detail label="Fare" value={Number(t.fare_amount) > 0 ? `${rupees(t.fare_amount)} / ${String(t.fare_frequency || '').replace('_', ' ')}` : 'No fare set'} />
            <Link to="/transport/allocations" className="inline-block mt-2 text-[10px] font-bold text-sky-600 hover:underline">Manage →</Link>
          </>
        ) : (
          <p className="text-[11px] text-slate-400">Day scholar — no bus seat allocated.</p>
        )}
      </Card>

      {/* ---------------- Hostel ---------------- */}
      <Card enrolled={h.enrolled} tint={FACILITIES[1].tint}>
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <span className="text-sm font-extrabold text-slate-700">🏠 Hostel</span>
          {h.enrolled
            ? <Badge tone="violet">{h.building}</Badge>
            : <span className="text-[10px] font-bold text-slate-400">Not enrolled</span>}
        </div>
        {h.enrolled ? (
          <>
            <Detail label="Bed" value={[h.room_no && `Room ${h.room_no}`, h.bed_no && `Bed ${h.bed_no}`].filter(Boolean).join(' · ')} />
            <Detail label="Room type" value={h.room_type} />
            <Detail label="Warden" value={h.warden} />
            <Detail label="Since" value={h.start_date} />
            {/* Each charge on its own line: a family paying Rs. 15,000 needs to
                see which part is the bed and which part is dinner. */}
            {(h.charges || []).map(c => (
              <Detail key={c.name} label={c.name} value={`${rupees(c.amount)} / ${String(c.frequency).replace('_', ' ')}`} />
            ))}
            {Number(h.monthly_total) > 0 && (
              <div className="mt-2 pt-2 border-t border-white/60 flex items-center justify-between">
                <span className="text-[10px] font-extrabold text-slate-500 uppercase">Total / month</span>
                <span className="text-xs font-extrabold font-mono text-violet-700">{rupees(h.monthly_total)}</span>
              </div>
            )}
            <Link to="/hostel/allocations" className="inline-block mt-2 text-[10px] font-bold text-violet-600 hover:underline">Manage →</Link>
          </>
        ) : (
          <p className="text-[11px] text-slate-400">Day scholar — no bed allocated.</p>
        )}
      </Card>

      {/* ---------------- Scholarship ---------------- */}
      <Card enrolled={s.enrolled} tint={FACILITIES[2].tint}>
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <span className="text-sm font-extrabold text-slate-700">🎓 Scholarship</span>
          {s.enrolled
            ? <Badge tone="amber">{Number(s.percent) > 0 ? `${Number(s.percent)}%` : s.label}</Badge>
            : <span className="text-[10px] font-bold text-slate-400">None</span>}
        </div>
        {s.enrolled ? (
          <>
            <Detail label="Type" value={s.label} />
            <Detail label="Granted via" value={s.source} />
            {(s.records || []).map((r, i) => (
              <Detail key={i} label={r.type}
                value={[
                  r.percentage ? `${r.percentage}%` : '',
                  Number(r.amount) > 0 ? rupees(r.amount) : '',
                  r.end_date ? `until ${r.end_date}` : '',
                ].filter(Boolean).join(' · ') || '—'} />
            ))}
            <p className="mt-2 text-[10px] text-slate-500">
              Already applied to every charge — typing it again into a payment would waive it twice.
            </p>
            <Link to="/finance/scholarship" className="inline-block mt-1.5 text-[10px] font-bold text-amber-600 hover:underline">Manage →</Link>
          </>
        ) : (
          <p className="text-[11px] text-slate-400">Pays the full fee.</p>
        )}
      </Card>

      {/* ---------------- Discount ---------------- */}
      <Card enrolled={d.enrolled} tint={FACILITIES[3].tint}>
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <span className="text-sm font-extrabold text-slate-700">💰 Discount</span>
          {d.enrolled
            ? <Badge tone="emerald">Concession</Badge>
            : <span className="text-[10px] font-bold text-slate-400">None</span>}
        </div>
        {d.enrolled ? (
          <>
            {Number(d.percent) > 0 && <Detail label="Percentage" value={`${Number(d.percent)}% off`} />}
            {Number(d.fixed) > 0 && <Detail label="Fixed" value={rupees(d.fixed)} />}
            <Detail label="Fee heads covered" value={d.fee_head_count} />
            {d.scholarship_applied && (
              <p className="mt-2 text-[10px] text-slate-500">
                Held as a scholarship. Withdrawing it from the Students screen removes the fee setup too.
              </p>
            )}
            <Link to="/finance/discount" className="inline-block mt-1.5 text-[10px] font-bold text-emerald-600 hover:underline">Manage →</Link>
          </>
        ) : (
          <p className="text-[11px] text-slate-400">No fee concession.</p>
        )}
      </Card>

      {/* ---------------- Library ---------------- */}
      <Card enrolled={lib.enrolled} tint={FACILITIES[4].tint}>
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <span className="text-sm font-extrabold text-slate-700">📚 Library</span>
          {lib.enrolled
            ? <Badge tone="indigo">{lib.status}</Badge>
            : <span className="text-[10px] font-bold text-slate-400">Not a member</span>}
        </div>
        {lib.enrolled ? (
          <>
            <Detail label="Member ID" value={lib.member_id} />
            <Detail label="Books allowed" value={lib.max_books} />
            {/* Counted live, so a returned book stops counting at once. */}
            <Detail label="On loan" value={`${lib.issued || 0} of ${lib.max_books || 0}`} />
            {Number(lib.unpaid_fines) > 0 && <Detail label="Unpaid fines" value={rupees(lib.unpaid_fines)} />}
            <Link to="/library/members" className="inline-block mt-2 text-[10px] font-bold text-indigo-600 hover:underline">Manage →</Link>
          </>
        ) : (
          <p className="text-[11px] text-slate-400">No library card issued.</p>
        )}
      </Card>

      {/* ---------------- Medical ---------------- */}
      <Card enrolled={m.enrolled} tint={FACILITIES[5].tint}>
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <span className="text-sm font-extrabold text-slate-700">🏥 Medical</span>
          {m.enrolled
            ? <Badge tone="rose">{m.blood_group || 'On file'}</Badge>
            : <span className="text-[10px] font-bold text-slate-400">No record</span>}
        </div>
        {m.enrolled ? (
          <>
            {m.height && m.weight && <Detail label="Height / weight" value={`${m.height} cm · ${m.weight} kg`} />}
            {m.allergies && <Detail label="Allergies" value={m.allergies} />}
            {m.medical_conditions && <Detail label="Conditions" value={m.medical_conditions} />}
            {m.medications && <Detail label="Medications" value={m.medications} />}
            {m.emergency_phone && <Detail label="Emergency" value={`${m.emergency_contact || ''} ${m.emergency_phone}`.trim()} />}
            {!m.allergies && !m.medical_conditions && !m.emergency_phone && (
              <p className="text-[11px] text-slate-400">Blood group recorded, nothing else on file.</p>
            )}
          </>
        ) : (
          <p className="text-[11px] text-slate-400">No health record. Add one so the school nurse can act on it.</p>
        )}
      </Card>

      {/* ---------------- Other facilities ---------------- */}
      <Card enrolled={o.enrolled} tint={FACILITIES[6].tint}>
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <span className="text-sm font-extrabold text-slate-700">✨ Other Facilities</span>
          {o.enrolled
            ? <Badge tone="teal">{o.count} active</Badge>
            : <span className="text-[10px] font-bold text-slate-400">None</span>}
        </div>
        {o.enrolled ? (
          <div className="space-y-1.5 mt-1">
            {o.items.map(it => (
              <div key={it.id} className="flex items-center justify-between gap-2 py-0.5">
                <span className="text-[11px] font-semibold text-slate-700 truncate">
                  {it.emoji} {it.name}
                  {it.detail && <span className="font-normal text-slate-400"> · {it.detail}</span>}
                </span>
                <span className="text-[9px] font-bold text-slate-400 shrink-0">
                  {it.is_fee_applicable ? '💰 billed' : '🎯 non-billed'}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[11px] text-slate-400">
            No meal plan, sports or club activity on file.
          </p>
        )}
      </Card>
    </div>
  );
}

/** Header block for the profile tab, with the running monthly total alongside. */
export function FacilitiesSummary({ data }: { data: StudentFacilities | null }) {
  if (!data) return null;
  const monthly =
    Number(data.transport.fare_amount || 0) * ({ monthly: 12, quarterly: 4, half_yearly: 2, annual: 1 }[String(data.transport.fare_frequency || 'monthly')] ?? 1) / 12
    + Number(data.hostel.monthly_total || 0);
  const using = FACILITIES.filter(f => (data[f.key] as { enrolled?: boolean })?.enrolled);

  return (
    <Panel>
      <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60 flex flex-wrap items-center justify-between gap-3">
        <SectionTitle emoji="🎒" title="Student Facilities"
          sub={using.length
            ? `${using.length} of ${FACILITIES.length} in use — ${using.map(f => `${f.emoji} ${f.title}`).join(' · ')}`
            : `None of the ${FACILITIES.length} facilities — this student pays the full fee and uses no services`} />
        {monthly > 0 && (
          <div className="text-right">
            <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">Services / month</p>
            <p className="text-sm font-extrabold font-mono text-sky-700">{rupees(monthly)}</p>
          </div>
        )}
      </div>
      <div className="p-4">
        <FacilitiesCards data={data} />
      </div>
    </Panel>
  );
}