import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { students, classrooms } from '../api';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import type { FacilitiesOverview, FacilitiesOverviewRow } from '../types';
import {
  THEMES, type Theme, PageHeader, StatCard, Panel, SectionTitle, Th, Tr,
  LoadingState, EmptyState, Badge, Field, Chips, themeInputCls, NoticeBar,
} from '../components/CuteUI';
import { FACILITIES } from '../components/StudentFacilitiesCards';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

const PAGE_SIZE = 25;

/**
 * The same facilities the profile tab shows, for every student at once.
 *
 * This answers the questions a single profile cannot: who is riding which bus,
 * which dormitory is filling up, how many students hold a concession. Only
 * enrolment is loaded - resolving a fare or a hostel bill costs a few queries per
 * student, which is fine for one and ruinous for a thousand, so the money stays
 * on the profile tab and on the screens that bill it.
 */
export default function FacilitiesPage() {
  const { currentYear } = useActiveAcademicYear();
  const [data, setData] = useState<FacilitiesOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [classes, setClasses] = useState<{ id: number; name: string }[]>([]);
  const [classRoom, setClassRoom] = useState('');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [only, setOnly] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    classrooms.list()
      .then(r => setClasses(r.data.results || []))
      .catch(() => setClasses([]));
  }, []);

  // Debounced so typing does not fire a request per keystroke, and the request
  // goes to the server rather than filtering a page of rows in the browser.
  useEffect(() => {
    const t = setTimeout(() => { setQuery(search.trim()); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    if (!currentYear) return;
    setLoading(true);
    setError('');
    students.facilitiesOverview({
      academic_year: currentYear.id,
      class_room: classRoom || undefined,
      search: query || undefined,
    })
      .then(r => setData(r.data))
      .catch(() => { setData(null); setError('Could not load the facility overview.'); })
      .finally(() => setLoading(false));
  }, [currentYear?.id, classRoom, query]);

  // The "only" chips filter what the server already returned. They narrow by
  // presence, which is all the overview carries - asking the server for
  // "scholarship holders only" would mean a second endpoint for a list that is
  // already in the browser.
  const rows = useMemo(() => {
    const all = data?.students || [];
    if (!only) return all;
    return all.filter(r => (r[only as keyof FacilitiesOverviewRow] as { enrolled?: boolean })?.enrolled);
  }, [data, only]);

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const paged = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const s = data?.summary;

  // A filter or a reload can shrink the list while the user is on a later page.
  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const chipCount = (key: string) =>
    key === 'all' ? s?.total || 0
      : key === 'transport' ? s?.transport || 0
        : key === 'hostel' ? s?.hostel || 0
          : key === 'scholarship' ? s?.scholarship || 0
            : key === 'discount' ? s?.discount || 0
              : key === 'library' ? s?.library || 0
                : key === 'medical' ? s?.medical || 0
                  : key === 'other' ? s?.other || 0
                    : s?.total || 0;

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={theme} emoji="🎒" title="Student Facilities"
        subtitle="Who uses what — bus, hostel, concession, library and health records across the roll"
        badge={{ emoji: '📆', value: currentYear?.name || '—', label: 'Session' }} />

      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2.5">
        <StatCard dense theme={theme} emoji="👥" label="Students" value={s?.total ?? '—'} tint="bg-slate-400" />
        <StatCard dense theme={theme} emoji="🚌" label="On a bus" value={s?.transport ?? '—'} tint="bg-sky-400"
          hint={s?.total ? `${Math.round(((s.transport || 0) / s.total) * 100)}% of roll` : undefined} />
        <StatCard dense theme={theme} emoji="🏠" label="In hostel" value={s?.hostel ?? '—'} tint="bg-violet-400"
          hint={s?.total ? `${Math.round(((s.hostel || 0) / s.total) * 100)}% of roll` : undefined} />
        <StatCard dense theme={theme} emoji="🎓" label="Scholars" value={s?.scholarship ?? '—'} tint="bg-amber-400" />
        <StatCard dense theme={theme} emoji="💰" label="Discounted" value={s?.discount ?? '—'} tint="bg-emerald-400" />
        <StatCard dense theme={theme} emoji="📚" label="Library" value={s?.library ?? '—'} tint="bg-indigo-400" />
        <StatCard dense theme={theme} emoji="🏥" label="Health record" value={s?.medical ?? '—'} tint="bg-rose-400" />
        <StatCard dense theme={theme} emoji="✨" label="Other" value={s?.other ?? '—'} tint="bg-teal-400" />
      </div>

      <Panel>
        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-start">
          <Field label="Search" hint="Name or admission no">
            <input value={search} onChange={e => setSearch(e.target.value)}
              className={inp} placeholder="e.g. Diya or DEMO01…" />
          </Field>
          <Field label="Class">
            <select value={classRoom} onChange={e => { setClassRoom(e.target.value); setPage(1); }} className={inp}>
              <option value="">All Classes</option>
              {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Show only" hint="Narrow to students who use one">
            <select value={only} onChange={e => { setOnly(e.target.value); setPage(1); }} className={inp}>
              <option value="">Everyone</option>
              {FACILITIES.map(f => (
                <option key={f.key} value={f.key}>{f.emoji} {f.title}</option>
              ))}
            </select>
          </Field>
          <div className="flex items-end">
            <Chips theme={theme} value={only || 'all'}
              onChange={k => { setOnly(k === 'all' ? '' : k); setPage(1); }}
              items={[
                { key: 'all', label: '🌈 All', count: s?.total || 0 },
                ...FACILITIES.map(f => ({
                  key: f.key, label: `${f.emoji} ${f.title}`, count: chipCount(f.key),
                })),
              ]} />
          </div>
        </div>
      </Panel>

      {((!s?.transport || !s?.hostel) && (s?.total || 0) > 0) && (
        <NoticeBar tone="sky" emoji="💡">
          {!s?.transport && !s?.hostel
            ? "Nobody is on a bus and nobody is in a hostel — enrol them on the Transport and Hostel screens, or from the student's own profile."
            : !s?.transport
              ? "Nobody is on a bus yet — enrol students on the Transport screen, or from the student's own profile."
              : "Nobody is in a hostel yet — enrol students on the Hostel screen, or from the student's own profile."}
        </NoticeBar>
      )}

      {error && (
        <Panel><EmptyState theme={theme} emoji="🚧" title="Could not load" hint={error} /></Panel>
      )}

      {loading ? (
        <Panel><LoadingState theme={theme} label="Reading the roll…" /></Panel>
      ) : rows.length === 0 ? (
        <Panel>
          <EmptyState theme={theme} emoji="🔍" title="No students match"
            hint="Clear the search, class or facility filter." />
        </Panel>
      ) : (
        <Panel>
          <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60">
            <SectionTitle emoji="📋" title="Facilities by student"
              sub={`${rows.length} student${rows.length === 1 ? '' : 's'}${only ? ` using ${FACILITIES.find(f => f.key === only)?.title}` : ''}`} />
          </div>
          <div className="overflow-x-auto">
            <table className="cute-table w-full text-xs"><caption className="cute-caption">📋 Student Facilities</caption>
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  <Th className="w-10 px-2">#</Th>
                  <Th>Student</Th>
                  <Th className="hidden xl:table-cell">Adm No</Th>
                  <Th>Class</Th>
                  <Th>🚌 Transport</Th>
                  <Th>🏠 Hostel</Th>
                  <Th className="text-center">🎓 Scholarship</Th>
                  <Th className="text-center">💰 Discount</Th>
                  <Th className="text-center">📚 Library</Th>
                  <Th className="text-center">🏥 Medical</Th>
                  <Th className="text-center">✨ Other</Th>
                </tr>
              </thead>
              <tbody>
                {paged.map((r, i) => (
                  <Tr key={r.id} theme={theme}>
                    <td className="px-2 py-2.5 text-slate-300 font-bold text-[10px]">{(page - 1) * PAGE_SIZE + i + 1}</td>
                    <td className="px-3 py-2.5">
                      <Link to={`/students/${r.id}`} className="font-bold text-slate-800 hover:text-sky-600 text-[11px] truncate block">
                        {r.full_name}
                      </Link>
                      {r.roll_no && <span className="text-[9px] text-slate-400">Roll {r.roll_no}</span>}
                    </td>
                    <td className="px-3 py-2.5 hidden xl:table-cell">
                      <span className="bg-sky-50 text-sky-700 font-bold px-2 py-0.5 rounded-lg text-[10px] border border-sky-100">{r.admission_no}</span>
                    </td>
                    <td className="px-3 py-2.5 font-semibold text-slate-600 text-[11px]">{r.class_room_name || '—'}</td>
                    <td className="px-3 py-2.5">
                      {r.transport.enrolled ? (
                        <span className="text-[11px]">
                          <span className="font-bold text-slate-700">{r.transport.label}</span>
                          {r.transport.vehicle_no && <span className="text-slate-400"> · {r.transport.vehicle_no}</span>}
                          {r.transport.stop && <span className="block text-[9px] text-slate-400">{r.transport.stop}</span>}
                        </span>
                      ) : <span className="text-slate-300">—</span>}
                    </td>
                    <td className="px-3 py-2.5">
                      {r.hostel.enrolled ? (
                        <span className="text-[11px]">
                          <span className="font-bold text-slate-700">{r.hostel.label}</span>
                          {r.hostel.bed_no && <span className="block text-[9px] text-slate-400">Bed {r.hostel.bed_no}</span>}
                        </span>
                      ) : <span className="text-slate-300">—</span>}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      {r.scholarship.enrolled
                        ? <Badge tone="amber">{Number(r.scholarship.percent) > 0 ? `${Number(r.scholarship.percent)}%` : r.scholarship.label || 'Yes'}</Badge>
                        : <span className="text-slate-300">—</span>}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      {r.discount.enrolled ? <span title="Has a fee concession">💰</span> : <span className="text-slate-300">—</span>}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      {r.library.enrolled
                        ? <span className="text-[10px] font-bold text-indigo-600">{r.library.issued || 0} out</span>
                        : <span className="text-slate-300">—</span>}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      {r.medical.enrolled
                        ? <span className="text-[10px] font-bold text-rose-600">{r.medical.blood_group || 'On file'}</span>
                        : <span className="text-slate-300">—</span>}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      {r.other?.enrolled
                        ? <span className="text-[10px] font-bold text-teal-600">{r.other.count}</span>
                        : <span className="text-slate-300">—</span>}
                    </td>
                  </Tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-t border-slate-100">
              <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
                className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-40">← Previous</button>
              <span className="text-[11px] font-bold text-slate-400">Page {page} of {totalPages}</span>
              <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}
                className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-40">Next →</button>
            </div>
          )}
        </Panel>
      )}

      <p className="px-1 text-[11px] text-slate-400">
        Read-only. A bus seat belongs to <Link to="/transport/allocations" className="text-sky-600 font-bold hover:underline">Transport</Link>,
        a bed to <Link to="/hostel/allocations" className="text-sky-600 font-bold hover:underline">Hostel</Link>,
        and a concession to the fee engine. Opening a student's profile shows what each one costs.
      </p>
    </div>
  );
}