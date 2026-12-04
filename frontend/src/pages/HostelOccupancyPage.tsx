import React, { useCallback, useEffect, useState } from 'react';
import { hostelApi, academicYears } from '../api';
import type { AcademicYear, HostelOccupancy } from '../types';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import {
  THEMES, type Theme, PageHeader, StatCard, Panel, SectionTitle,
  Badge, LoadingState, EmptyState, themeInputCls, NoticeBar,
} from '../components/CuteUI';
import { pickSessionWithData } from '../utils/sessionFallback';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

/** One bar per room, coloured by how full it is. */
function occupancyTone(occupied: number, capacity: number): { bar: string; text: string; label: string } {
  if (capacity === 0) return { bar: 'bg-slate-300', text: 'text-slate-400', label: 'No beds' };
  const pct = (occupied / capacity) * 100;
  if (pct >= 100) return { bar: 'bg-rose-500', text: 'text-rose-600', label: 'Full' };
  if (pct >= 75) return { bar: 'bg-amber-500', text: 'text-amber-600', label: 'Nearly full' };
  if (pct > 0) return { bar: 'bg-emerald-500', text: 'text-emerald-600', label: 'Partly filled' };
  return { bar: 'bg-sky-400', text: 'text-sky-600', label: 'Empty' };
}

export default function HostelOccupancyPage() {
  const { currentYear } = useActiveAcademicYear();
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [selectedYear, setSelectedYear] = useState<number | ''>('');
  const [autoPicked, setAutoPicked] = useState(false);
  const [yearNotice, setYearNotice] = useState('');
  const [data, setData] = useState<HostelOccupancy | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    academicYears.list().then(r => setYears(r.data.results || [])).catch(() => setYears([]));
  }, []);

  // Residents belong to a session. If the current one has nobody living here,
  // open the session that does so the occupancy bars reflect reality.
  useEffect(() => {
    if (autoPicked || !years.length || !currentYear) return;
    setAutoPicked(true);
    pickSessionWithData(years, currentYear, async y =>
      (await hostelApi.occupancy(y)).data.occupied || 0,
    'occupied beds').then(pick => {
      if (pick) {
        setSelectedYear(pick.yearId);
        setYearNotice(pick.notice);
      } else {
        setSelectedYear(currentYear.id);
      }
    }).catch(() => setSelectedYear(currentYear.id));
  }, [autoPicked, years, currentYear]);

  const load = useCallback(async (year: number) => {
    setLoading(true);
    try {
      const res = await hostelApi.occupancy(year);
      setData(res.data);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedYear) load(selectedYear);
  }, [selectedYear, load]);

  const pct = data && data.capacity ? Math.round((data.occupied / data.capacity) * 100) : 0;
  const yearName = selectedYear ? (years.find(y => y.id === selectedYear)?.name || '—') : '—';

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={theme} emoji="🛏️" title="Hostel Occupancy"
        subtitle="Which beds are free, counted live rather than from a stored counter"
        badge={{ emoji: '📆', value: yearName, label: 'Session' }} />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <StatCard dense theme={theme} emoji="🛏️" label="Total Beds" value={data?.capacity ?? 0} tint="bg-sky-400" hint="school-wide" />
        <StatCard dense theme={theme} emoji="🏠" label="Occupied" value={data?.occupied ?? 0} tint="bg-emerald-400" hint={`in ${yearName}`} />
        <StatCard dense theme={theme} emoji="✅" label="Available" value={data?.available ?? 0} tint="bg-amber-400" hint={`in ${yearName}`} />
        <StatCard dense theme={theme} emoji="📊" label="Fullness" value={`${pct}%`} tint="bg-violet-400" hint={yearName} />
      </div>

      {yearNotice && <NoticeBar tone="sky" emoji="📆">{yearNotice}</NoticeBar>}

      <Panel>
        <div className="p-4 flex items-center gap-3 flex-wrap">
          <span className="w-9 h-9 bg-gradient-to-br from-violet-100 to-indigo-100 text-violet-600 rounded-2xl flex items-center justify-center shrink-0">📆</span>
          <label className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">Academic Year</label>
          <select value={selectedYear} onChange={e => setSelectedYear(e.target.value ? Number(e.target.value) : 0)}
            className={inp}>
            <option value="">Select session</option>
            {years.map(y => <option key={y.id} value={y.id}>{y.name}{y.is_current ? ' (Current)' : ''}</option>)}
          </select>
          {data && data.capacity > 0 && (
            <Badge tone={data.available === 0 ? 'rose' : 'emerald'}>
              {data.available === 0 ? '⚠️ No free beds' : `${data.available} bed${data.available === 1 ? '' : 's'} free`}
            </Badge>
          )}
        </div>
      </Panel>

      {loading ? (
        <Panel><LoadingState theme={theme} label="Counting beds…" /></Panel>
      ) : !data || data.buildings.length === 0 ? (
        <Panel>
          <EmptyState theme={theme} emoji="🏠" title="No hostels set up yet"
            hint="Create a hostel, then add rooms and beds, and this screen will show what is free." />
        </Panel>
      ) : (
        <>
          {data.capacity === 0 && (
            <NoticeBar tone="amber" emoji="⚠️">
              This school has hostels but no beds. Add beds to the rooms so students can be
              allotted somewhere to sleep.
            </NoticeBar>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5">
            {data.buildings.map(b => {
              const tone = occupancyTone(b.occupied, b.capacity);
              const pctB = b.capacity ? Math.round((b.occupied / b.capacity) * 100) : 0;
              return (
                <Panel key={b.id}>
                  <div className="px-4 py-3 border-b border-slate-100 bg-gradient-to-r from-violet-50/70 to-indigo-50/40">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <div>
                        <h3 className="text-sm font-bold text-slate-800 font-heading">
                          🏠 {b.name}
                          <span className="ml-2 text-[10px] font-mono text-slate-400">{b.code}</span>
                        </h3>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {b.type} hostel · {b.rooms.length} room{b.rooms.length === 1 ? '' : 's'}
                        </p>
                      </div>
                      <Badge tone={pctB >= 100 ? 'rose' : pctB >= 75 ? 'amber' : 'emerald'}>
                        {b.occupied}/{b.capacity} · {tone.label}
                      </Badge>
                    </div>
                    <div className="mt-2 h-2 bg-slate-200 rounded-full overflow-hidden">
                      <div className={`h-2 rounded-full ${tone.bar} transition-all`}
                        style={{ width: `${Math.min(pctB, 100)}%` }} />
                    </div>
                  </div>

                  {b.rooms.length === 0 ? (
                    <p className="px-4 py-4 text-[11px] text-slate-400">No rooms in this hostel yet.</p>
                  ) : (
                    <div className="p-4 space-y-2.5">
                      {b.rooms.map(room => {
                        const rt = occupancyTone(room.occupied, room.capacity);
                        const pctR = room.capacity ? Math.round((room.occupied / room.capacity) * 100) : 0;
                        return (
                          <div key={room.id} className="border border-slate-100 rounded-2xl overflow-hidden">
                            <div className="px-3 py-2 bg-slate-50/70 flex items-center justify-between gap-2">
                              <span className="text-[11px] font-extrabold text-slate-700">
                                🚪 {b.code}-{room.room_no}
                                <span className="ml-1.5 font-medium text-slate-400">{room.room_type}</span>
                                {room.floor > 1 && <span className="ml-1.5 text-slate-400">· floor {room.floor}</span>}
                              </span>
                              <span className={`text-[10px] font-extrabold ${rt.text}`}>
                                {room.occupied}/{room.capacity} · {room.available} free
                              </span>
                            </div>
                            <div className="h-1.5 bg-slate-100">
                              <div className={`h-1.5 ${rt.bar} transition-all`}
                                style={{ width: `${Math.min(pctR, 100)}%` }} />
                            </div>
                            {room.beds.length === 0 ? (
                              <p className="px-3 py-2 text-[10px] text-slate-400">No beds in this room.</p>
                            ) : (
                              <div className="flex flex-wrap gap-1.5 p-2.5">
                                {room.beds.map(bed => (
                                  <div key={bed.id}
                                    title={bed.student_name
                                      ? `${bed.bed_no} — ${bed.student_name}`
                                      : `${bed.bed_no} — free`}
                                    className={`px-2 py-1 rounded-lg text-[10px] font-bold border
                                      ${bed.student_id
                                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'}`}>
                                    🛏️ {bed.bed_no}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </Panel>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
