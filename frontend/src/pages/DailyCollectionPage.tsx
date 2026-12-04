import { useEffect, useMemo, useState } from 'react';
import { getCurrentBsFormatted } from '../utils/nepaliDate';
import { useAuth } from '../context/AuthContext';
import { useActiveYearId } from '../context/AcademicYearContext';
import type { SchoolProfile } from '../types';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, Th, Tr,
  LoadingState, EmptyState, Badge, Money, Field, themeInputCls,
} from '../components/CuteUI';

const API = '/api';
const h = () => ({ Authorization: `Bearer ${localStorage.getItem('access_token') || ''}` });

const MODES: Record<string, { emoji: string; tone: 'emerald' | 'sky' | 'amber' | 'violet' | 'slate' }> = {
  cash: { emoji: '💵', tone: 'emerald' },
  bank: { emoji: '🏦', tone: 'sky' },
  cheque: { emoji: '📄', tone: 'amber' },
  esewa: { emoji: '📱', tone: 'emerald' },
  khalti: { emoji: '📱', tone: 'violet' },
  default: { emoji: '💳', tone: 'slate' },
};

const isCountable = (p: any) => p.status !== 'Reversed' && !p.is_reversed;

export default function DailyCollectionPage() {
  const { user } = useAuth();
  const activeYearId = useActiveYearId();
  const [school, setSchool] = useState<SchoolProfile | null>(null);
  const [recentPayments, setRecentPayments] = useState<any[]>([]);
  const [datePayments, setDatePayments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [dateLoading, setDateLoading] = useState(false);
  const [selectedDate, setSelectedDate] = useState('');

  // Recent-date chips only need a lightweight recent list, not all history.
  useEffect(() => {
    setSelectedDate(getCurrentBsFormatted());
    (async () => {
      try {
        const [s, p] = await Promise.allSettled([
          fetch(`${API}/school/school-profile/1/`, { headers: h() }).then(r => r.json()),
          fetch(`${API}/payments/?page_size=1000`, { headers: h() }).then(r => r.json()),
        ]);
        if (s.status === 'fulfilled') setSchool(s.value);
        if (p.status === 'fulfilled') setRecentPayments(p.value.results || []);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // The selected day is filtered on the server so large sessions are not truncated.
  useEffect(() => {
    if (!selectedDate) { setDatePayments([]); return; }
    let alive = true;
    const params = new URLSearchParams({
      page_size: '1000',
      date_bs_from: selectedDate,
      date_bs_to: selectedDate,
    });
    if (activeYearId) params.set('academic_year', String(activeYearId));
    (async () => {
      setDateLoading(true);
      try {
        const res = await fetch(`${API}/payments/?${params}`, { headers: h() });
        const data = await res.json();
        if (alive) setDatePayments((data.results || []).filter(isCountable));
      } catch {
        if (alive) setDatePayments([]);
      } finally {
        if (alive) setDateLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [selectedDate, activeYearId]);

  const stats = useMemo(() => ({
    count: datePayments.length,
    total: datePayments.reduce((s, p) => s + (Number(p.amount) || 0), 0),
    cash: datePayments.filter(p => p.payment_mode === 'cash').reduce((s, p) => s + (Number(p.amount) || 0), 0),
    // Backend reports all non-cash modes as digital.
    digital: datePayments.filter(p => p.payment_mode !== 'cash').reduce((s, p) => s + (Number(p.amount) || 0), 0),
    modes: Object.entries(datePayments.reduce((acc: Record<string, number>, p) => { acc[p.payment_mode] = (acc[p.payment_mode] || 0) + 1; return acc; }, {})),
  }), [datePayments]);

  const allDates = useMemo(() => {
    const dates = [...new Set(recentPayments.map(p => p.date_bs).filter(Boolean))].sort().reverse();
    return dates;
  }, [recentPayments]);

  if (loading) {
    return (
      <div className="animate-fadeIn space-y-3.5">
        <PageHeader dense theme={THEMES.sky} emoji="📅" title="Daily Collection"
          subtitle="Fee collection summary by date — loading your day ⏳" />
        <Panel><div className="p-4"><LoadingState theme={THEMES.sky} label="Loading daily collection…" /></div></Panel>
      </div>
    );
  }

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={THEMES.sky} emoji="📅" title={school?.name || 'Daily Collection'}
        subtitle="Daily Collection — fee collection summary by date 💙"
        badge={{ emoji: '👤', value: user?.full_name || '—', label: 'Accountant' }} />

      <Panel>
        <div className="p-4">
          <SectionTitle emoji="🗓️" title="Pick a Date" sub="B.S. date — type it or tap a recent day" />
          <div className="mt-3 flex items-center gap-4 flex-wrap">
            <div className="min-w-[170px]">
              <Field label="Select Date (BS)">
                <input type="text" value={selectedDate} onChange={e => setSelectedDate(e.target.value)} placeholder="YYYY-MM-DD"
                  className={`${themeInputCls(THEMES.sky)} font-mono`} />
              </Field>
            </div>
            <div className="flex-1 flex items-end gap-1.5 flex-wrap">
              {allDates.slice(0, 8).map(d => (
                <button key={d} onClick={() => setSelectedDate(d)}
                  className={`px-2.5 py-1.5 rounded-full text-[10px] font-extrabold font-mono transition ${
                    selectedDate === d
                      ? `${THEMES.sky.chip} text-white shadow-md ${THEMES.sky.chipShadow}`
                      : 'bg-white text-slate-500 border border-slate-100 hover:bg-slate-50'}`}>
                  {d}
                </button>
              ))}
            </div>
          </div>
        </div>
      </Panel>

      {selectedDate && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            <StatCard dense theme={THEMES.sky} emoji="🧾" label="Payments" value={stats.count} tint="bg-sky-400" />
            <StatCard dense theme={THEMES.sky} emoji="💰" label="Total Collected" value={`Rs. ${stats.total.toLocaleString()}`} tint="bg-emerald-400" />
            <StatCard dense theme={THEMES.sky} emoji="💵" label="Cash" value={`Rs. ${stats.cash.toLocaleString()}`} tint="bg-teal-400" />
            <StatCard dense theme={THEMES.sky} emoji="📱" label="Digital" value={`Rs. ${stats.digital.toLocaleString()}`} tint="bg-indigo-400" />
            <StatCard dense theme={THEMES.sky} emoji="🏦" label="Modes Used" value={stats.modes.length} tint="bg-amber-400" />
          </div>

          {stats.modes.length > 0 && (
            <Panel>
              <div className="p-4">
                <SectionTitle emoji="💳" title="Mode Breakdown" sub="How the money arrived on this date" />
                <div className="mt-3 flex flex-wrap gap-2">
                  {stats.modes.map(([mode, count]) => {
                    const m = MODES[mode] || MODES.default;
                    const amt = datePayments.filter(p => p.payment_mode === mode).reduce((s, p) => s + (Number(p.amount) || 0), 0);
                    return (
                      <div key={mode} className="flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-white/80 border border-slate-100 shadow-sm">
                        <span className="text-sm">{m.emoji}</span>
                        <span className="text-xs font-bold text-slate-600 capitalize">{mode}</span>
                        <span className="text-[10px] font-extrabold text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded-full">{count}</span>
                        <Money value={amt} tone="emerald" strong />
                      </div>
                    );
                  })}
                </div>
              </div>
            </Panel>
          )}

          <Panel>
            <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between gap-3 flex-wrap">
              <SectionTitle emoji="📅" title="Collections for" sub={selectedDate} />
              <Badge tone="sky">{dateLoading ? 'Loading…' : `${datePayments.length} payments`}</Badge>
            </div>
            {dateLoading ? (
              <div className="p-4"><LoadingState theme={THEMES.sky} label="Loading collections…" /></div>
            ) : datePayments.length === 0 ? (
              <EmptyState theme={THEMES.sky} emoji="📅" title="No payments on this date"
                hint="Try a different date from the quick picks." />
            ) : (
              <div className="overflow-x-auto">
                <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Daily Collection</caption>
                  <thead className="border-b border-slate-100 bg-slate-50/60">
                    <tr>
                      <Th className="w-12">#</Th>
                      <Th>Receipt</Th>
                      <Th>Student</Th>
                      <Th>Class</Th>
                      <Th align="right">Amount</Th>
                      <Th>Mode</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {datePayments.map((p, i) => {
                      const m = MODES[p.payment_mode] || MODES.default;
                      return (
                        <Tr key={p.id} theme={THEMES.sky}>
                          <td className="px-3 py-2.5">
                            <span className="w-8 h-8 rounded-xl flex items-center justify-center text-[11px] font-extrabold bg-gradient-to-br from-sky-100 to-indigo-100 text-sky-600">
                              {String(i + 1).padStart(2, '0')}
                            </span>
                          </td>
                          <td className="px-3 py-2.5">
                            <span className="font-mono text-[11px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-100 px-2 py-0.5 rounded-lg">{p.payment_no}</span>
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-100 to-indigo-100 text-violet-600 flex items-center justify-center text-xs font-bold shrink-0">
                                {p.student_name?.charAt(0)}
                              </span>
                              <span className="font-bold text-slate-700 text-xs truncate">{p.student_name}</span>
                            </div>
                          </td>
                          <td className="px-3 py-2.5"><Badge tone="sky">{p.class_name || '—'}</Badge></td>
                          <td className="px-3 py-2.5 text-right"><Money value={p.amount} tone="emerald" strong /></td>
                          <td className="px-3 py-2.5"><Badge tone={m.tone}>{m.emoji} {p.payment_mode}</Badge></td>
                        </Tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-50/80 border-t border-slate-100">
                      <td colSpan={4} className="px-3 py-2.5 text-right font-extrabold text-slate-600 text-xs">Total:</td>
                      <td className="px-3 py-2.5 text-right"><Money value={stats.total} tone="emerald" strong /></td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </Panel>
        </>
      )}
    </div>
  );
}
