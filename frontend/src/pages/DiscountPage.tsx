import React, { useEffect, useMemo, useState } from 'react';
import CutePage from '../components/CutePage';
import type { CuteConfig } from '../components/CutePage';
import toast from 'react-hot-toast';
import { discountApi, feeHeads, academicYears, classrooms, sections } from '../api';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, Th, Tr,
  LoadingState, EmptyState, Badge, SearchInput, themeInputCls,
} from '../components/CuteUI';

const DISCOUNT_TYPES: Record<string, { emoji: string; tone: 'sky' | 'violet' }> = {
  percentage: { emoji: '📊', tone: 'sky' },
  fixed: { emoji: '💎', tone: 'violet' },
};

const rulesConfig: CuteConfig = {
  title: 'Discounts',
  subtitle: 'Manage fee discount rules and policies',
  emoji: '🏷️',
  gradient: 'from-violet-500 to-purple-600',
  endpoint: '/fees/discounts/',
  columns: [
    { key: 'name', label: 'Name', emoji: '📝' },
    { key: 'discount_type', label: 'Type', type: 'badge', badgeMap: DISCOUNT_TYPES as any },
    { key: 'value', label: 'Value', align: 'right', emoji: '💰',
      render: (v: number, row: any) => row.discount_type === 'percentage' ? `${v}%` : `NPR ${Number(v).toLocaleString()}`
    },
    { key: 'is_active', label: 'Status', type: 'badge', badgeMap: {
      true: { emoji: '✅', bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200', dot: 'bg-emerald-500' },
      false: { emoji: '⏸️', bg: 'bg-gray-50', text: 'text-gray-500', border: 'border-gray-200', dot: 'bg-gray-400' },
    }},
    { key: 'description', label: 'Description', emoji: '📋' },
  ],
  fields: [
    { name: 'name', label: 'Discount Name', type: 'text', required: true, placeholder: 'e.g. Merit Discount' },
    { name: 'discount_type', label: 'Discount Type', type: 'dropdown', required: true, options: [
      { label: '📊 Percentage', value: 'percentage' },
      { label: '💎 Fixed Amount', value: 'fixed' },
    ]},
    { name: 'value', label: 'Value', type: 'number', required: true, min: 0, placeholder: 'e.g. 10 or 500' },
    { name: 'is_active', label: 'Active', type: 'checkbox', defaultValue: true },
    { name: 'description', label: 'Description', type: 'textarea', placeholder: 'Describe this discount...' },
  ],
  searchPlaceholder: 'Search discount name...',
  searchKeys: ['name', 'description'],
  filters: [
    { name: 'discount_type', label: 'Type', options: [{ label: 'All Types', value: '' }, { label: '📊 Percentage', value: 'percentage' }, { label: '💎 Fixed', value: 'fixed' }] },
    { name: 'is_active', label: 'Status', options: [{ label: 'All Status', value: '' }, { label: '✅ Active', value: 'true' }, { label: '⏸️ Inactive', value: 'false' }] },
  ],
  showChips: true,
  filterChipBuilder: (rows) => {
    const types = ['percentage', 'fixed'];
    const labels: Record<string, { label: string; emoji: string; bg: string; text: string; border: string }> = {
      percentage: { label: 'Percentage', emoji: '📊', bg: 'bg-sky-50', text: 'text-sky-700', border: 'border-sky-200' },
      fixed: { label: 'Fixed', emoji: '💎', bg: 'bg-violet-50', text: 'text-violet-700', border: 'border-violet-200' },
    };
    return types.map(t => ({ value: t, count: rows.filter(r => r.discount_type === t).length, ...labels[t] }));
  },
  statsBuilder: (rows) => [
    { label: 'Total Discounts', value: rows.length, color: 'text-primary', emoji: '🏷️' },
    { label: 'Active', value: rows.filter(r => r.is_active).length, color: 'text-success', emoji: '✅' },
    { label: 'Percentage', value: rows.filter(r => r.discount_type === 'percentage').length, color: 'text-sky-600', emoji: '📊' },
    { label: 'Fixed', value: rows.filter(r => r.discount_type === 'fixed').length, color: 'text-violet-600', emoji: '💎' },
  ],
  rowEmoji: '🏷️',
};

const STATUS_OPTIONS = [
  { label: 'All Statuses', value: '' },
  { label: 'Paid', value: 'paid' },
  { label: 'Partial', value: 'partial' },
  { label: 'Unpaid', value: 'unpaid' },
];

const PAGE_SIZE = 20;

const fmt = (v: any) => Number(v || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function DiscountPage() {
  const { currentYear } = useActiveAcademicYear();

  const [allYears, setAllYears] = useState<any[]>([]);
  const [allClasses, setAllClasses] = useState<any[]>([]);
  const [allSections, setAllSections] = useState<any[]>([]);
  const [allHeads, setAllHeads] = useState<any[]>([]);
  const [rules, setRules] = useState<any[]>([]);
  const [showRuleManager, setShowRuleManager] = useState(false);

  const [filterSession, setFilterSession] = useState<number | ''>('');
  const [filterClass, setFilterClass] = useState('');
  const [filterSection, setFilterSection] = useState('');
  const [filterHead, setFilterHead] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [tablePage, setTablePage] = useState(1);

  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!currentYear) return;
    setFilterSession(currentYear.id);
  }, [currentYear?.id]);

  useEffect(() => {
    const loadBase = async () => {
      try {
        const [yearRes, classRes, secRes, headRes, ruleRes] = await Promise.allSettled([
          academicYears.list(),
          classrooms.list(),
          sections.list({ page_size: 500 }),
          feeHeads.list({ page_size: 500 }),
          discountApi.list({ page_size: 500 }),
        ]);
        if (yearRes.status === 'fulfilled') setAllYears(yearRes.value.data.results || []);
        if (classRes.status === 'fulfilled') setAllClasses(classRes.value.data.results || []);
        if (secRes.status === 'fulfilled') setAllSections(secRes.value.data.results || []);
        if (headRes.status === 'fulfilled') setAllHeads(headRes.value.data.results || []);
        if (ruleRes.status === 'fulfilled') setRules((ruleRes.value.data as any).results || []);
      } catch (err: any) {}
    };
    loadBase();
  }, []);

  const loadDiscounts = async () => {
    setLoading(true);
    try {
      const res = await discountApi.studentDiscounts({
        academic_year: filterSession ? String(filterSession) : 'all',
        page_size: 500,
      });
      setRows(res.data?.results || []);
    } catch (err: any) {
      setRows([]);
      toast.error('Failed to load student discounts');
    } finally {
      setLoading(false);
    }
    setTablePage(1);
  };

  useEffect(() => {
    loadDiscounts();
  }, [filterSession]);

  const yearNameMap = useMemo(() => {
    const m: Record<string, string> = {};
    for (const y of allYears) m[String(y.id)] = y.name;
    return m;
  }, [allYears]);

  const filteredRows = useMemo(() => {
    return rows.filter((r: any) => {
      if (filterClass && String(r.class_id) !== filterClass) return false;
      if (filterSection && r.section_name !== filterSection) return false;
      if (filterHead && String(r.fee_head_id) !== filterHead) return false;
      if (filterStatus && r.status !== filterStatus) return false;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const match = (r.student_name || '').toLowerCase().includes(q)
          || (r.admission_no || '').toLowerCase().includes(q)
          || (r.roll_no || '').toLowerCase().includes(q)
          || (r.invoice_no || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [rows, filterClass, filterSection, filterHead, filterStatus, searchQuery]);

  // Group by student+session so one student doesn't appear as dozens of rows.
  const groupedRows = useMemo(() => {
    const map = new Map<string, any>();
    for (const r of filteredRows) {
      const key = `${r.student_id}__${r.academic_year_id || ''}`;
      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          ...r,
          _count: 1,
          _heads: new Set([r.fee_head_name].filter(Boolean)),
          _invoices: new Set([r.invoice_no].filter(Boolean)),
          _totalDiscount: Number(r.discount_amount || 0),
          _totalOriginal: Number(r.original_amount || 0),
          _totalDiscounted: Number(r.discounted_amount || 0),
          _items: [r],
        });
      } else {
        existing._count += 1;
        if (r.fee_head_name) existing._heads.add(r.fee_head_name);
        if (r.invoice_no) existing._invoices.add(r.invoice_no);
        existing._totalDiscount += Number(r.discount_amount || 0);
        existing._totalOriginal += Number(r.original_amount || 0);
        existing._totalDiscounted += Number(r.discounted_amount || 0);
        existing._items.push(r);
      }
    }
    return Array.from(map.values()).sort((a, b) => b._totalDiscount - a._totalDiscount);
  }, [filteredRows]);

  const summary = useMemo(() => {
    let totalDiscount = 0;
    let totalOriginal = 0;
    const students = new Set<string>();
    for (const r of filteredRows) {
      totalDiscount += Number(r.discount_amount || 0);
      totalOriginal += Number(r.original_amount || 0);
      students.add(String(r.student_id));
    }
    return { totalDiscount, totalOriginal, students: students.size, lines: filteredRows.length };
  }, [filteredRows]);

  const totalPages = Math.max(1, Math.ceil(groupedRows.length / PAGE_SIZE));
  const pagedRows = useMemo(
    () => groupedRows.slice((tablePage - 1) * PAGE_SIZE, tablePage * PAGE_SIZE),
    [groupedRows, tablePage]
  );

  const getStatusTone = (s: string) => {
    const map: Record<string, 'emerald' | 'amber' | 'rose'> = { paid: 'emerald', partial: 'amber', unpaid: 'rose' };
    return map[s] || 'slate';
  };

  const getTypeBadge = (t: string) => DISCOUNT_TYPES[t] || DISCOUNT_TYPES.fixed;

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={THEMES.sky} emoji="🏷️" title="Discounts"
        subtitle={`Real per-student discounts + rules — all on one page${filterSession ? ` · Session: ${yearNameMap[String(filterSession)] || ''}` : ''} 💙`}
        badge={{ emoji: '💰', value: `Rs. ${fmt(summary.totalDiscount)}`, label: 'Total Discount' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={THEMES.sky} emoji="🏷️" label="Discount Lines" value={filteredRows.length} tint="bg-violet-400" />
        <StatCard dense theme={THEMES.sky} emoji="👨‍🎓" label="Students" value={summary.students} tint="bg-emerald-400" />
        <StatCard dense theme={THEMES.sky} emoji="📊" label="Original Fee" value={`Rs. ${fmt(summary.totalOriginal)}`} tint="bg-sky-400" />
        <StatCard dense theme={THEMES.sky} emoji="💰" label="After Discount" value={`Rs. ${fmt(summary.totalOriginal - summary.totalDiscount)}`} tint="bg-indigo-400" />
        <StatCard dense theme={THEMES.sky} emoji="📜" label="Rules" value={rules.length} tint="bg-amber-400" />
      </div>

      <Panel>
        <div className="p-4">
          <SectionTitle emoji="📜" title="Discount Rules"
            sub="Policies only — they never apply to a student on their own"
            right={
              <div className="flex items-center gap-2 flex-wrap">
                <Badge tone="violet">{rules.length} rules</Badge>
                <Badge tone="sky">📊 {rules.filter((r: any) => r.discount_type === 'percentage').length} %</Badge>
                <Badge tone="violet">💎 {rules.filter((r: any) => r.discount_type === 'fixed').length} fixed</Badge>
                <button onClick={() => setShowRuleManager((v) => !v)}
                  className="px-3 py-1.5 rounded-2xl text-[11px] font-bold text-sky-700 bg-sky-50 border border-sky-200 hover:bg-sky-100 transition">
                  {showRuleManager ? '🙈 Hide Manager' : '⚙️ Manage Rules'}
                </button>
              </div>
            } />

          <div className="mt-3">
            {rules.length === 0 ? (
              <p className="text-[11px] text-slate-400 bg-slate-50 border border-dashed border-slate-200 rounded-2xl px-3 py-3 text-center">
                <span className="mr-1">📜</span>No discount rules defined yet — manage below to add one.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                {rules.map((r: any) => {
                  const tb = getTypeBadge(r.discount_type);
                  return (
                    <div key={r.id}
                      className={`relative overflow-hidden rounded-2xl border p-3 transition-all duration-200 hover:shadow-md ${
                        r.is_active ? 'bg-white border-slate-100' : 'bg-white/60 border-transparent'}`}>
                      <div className={`absolute -top-5 -right-5 w-14 h-14 rounded-full blur-xl opacity-20 ${
                        tb.tone === 'sky' ? 'bg-sky-400' : 'bg-violet-400'}`} />
                      <div className="relative flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${r.is_active ? 'bg-emerald-500' : 'bg-slate-300'}`} title={r.is_active ? 'Active' : 'Inactive'} />
                        <p className="text-[11px] font-bold truncate text-slate-700">{tb.emoji} {r.name}</p>
                      </div>
                      <p className="relative text-sm font-bold font-mono mt-1 text-slate-800">
                        {r.discount_type === 'percentage' ? `${r.value}%` : `Rs. ${Number(r.value).toLocaleString()}`}
                      </p>
                      {r.description && <p className="relative text-[9px] text-slate-400 truncate mt-0.5" title={r.description}>{r.description}</p>}
                    </div>
                  );
                })}
              </div>
            )}
            {showRuleManager && (
              <div className="mt-3 border-t border-slate-100 pt-3">
                <CutePage config={rulesConfig} />
              </div>
            )}
          </div>
        </div>
      </Panel>

      <Panel>
        <div className="p-4">
          <SectionTitle emoji="🎓" title="Student Discounts"
            sub={!loading && filteredRows.length > 0 ? 'Source: invoice lines actually discounted in fee collection' : 'Discounts actually applied to students'}
            right={<Badge tone="sky">{loading ? 'Loading...' : `${summary.students} students · ${filteredRows.length} lines`}</Badge>} />

          <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            <div>
              <p className="text-[10px] font-bold text-slate-500 mb-0.5">Session</p>
              <select value={filterSession} onChange={(e) => setFilterSession(e.target.value ? Number(e.target.value) : '')}
                className={themeInputCls(THEMES.sky)}>
                <option value="">All Sessions</option>
                {allYears.sort((a: any, b: any) => String(b.name).localeCompare(String(a.name))).map((y: any) => <option key={y.id} value={y.id}>{y.name}{y.is_current ? ' (Running)' : ''}</option>)}
              </select>
            </div>
            <div>
              <p className="text-[10px] font-bold text-slate-500 mb-1">Class</p>
              <select value={filterClass} onChange={(e) => { setFilterClass(e.target.value); setTablePage(1); }}
                className={themeInputCls(THEMES.sky)}>
                <option value="">All Classes</option>
                {allClasses.sort((a: any, b: any) => (a.order || 0) - (b.order || 0)).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <p className="text-[10px] font-bold text-slate-500 mb-1">Section</p>
              <select value={filterSection} onChange={(e) => { setFilterSection(e.target.value); setTablePage(1); }}
                className={themeInputCls(THEMES.sky)}>
                <option value="">All Sections</option>
                {allSections.filter((s: any) => s.name).map((s: any) => <option key={s.id} value={s.name}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <p className="text-[10px] font-bold text-slate-500 mb-1">Fee Head</p>
              <select value={filterHead} onChange={(e) => { setFilterHead(e.target.value); setTablePage(1); }}
                className={themeInputCls(THEMES.sky)}>
                <option value="">All Heads</option>
                {allHeads.map((h: any) => <option key={h.id} value={h.id}>{h.name}</option>)}
              </select>
            </div>
            <div>
              <p className="text-[10px] font-bold text-slate-500 mb-1">Status</p>
              <select value={filterStatus} onChange={(e) => { setFilterStatus(e.target.value); setTablePage(1); }}
                className={themeInputCls(THEMES.sky)}>
                {STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
            <div>
              <p className="text-[10px] font-bold text-slate-500 mb-1">Search</p>
              <SearchInput value={searchQuery} onChange={(v) => { setSearchQuery(v); setTablePage(1); }}
                placeholder="Name, adm no, invoice..." />
            </div>
          </div>

          <div className="mt-3">
            {loading ? (
              <LoadingState theme={THEMES.sky} label="Loading student discounts…" />
            ) : filteredRows.length === 0 ? (
              <EmptyState theme={THEMES.sky} emoji="🏷️" title={`No student discounts found${filterSession ? ` for session ${yearNameMap[String(filterSession)] || filterSession}` : ''}`}
                hint="Discounts appear here when applied during fee collection or as a per-student concession. Rows are grouped by student so one student is not repeated for every invoice line." />
            ) : (
              <>
                <div className="overflow-x-auto -mx-4 -mb-4">
                  <table className="cute-table w-full min-w-[880px] text-left text-sm"><caption className="cute-caption">📋 Discounts</caption>
                    <thead className="border-b border-slate-100 bg-slate-50/60">
                      <tr>
                        <Th className="w-12">SN</Th>
                        <Th>👨‍🎓 Student</Th>
                        <Th>Fee Heads</Th>
                        <Th>Invoices</Th>
                        <Th align="right">Total Discount</Th>
                        <Th align="right">Payable</Th>
                        <Th>Details</Th>
                        <Th>Session</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagedRows.map((r: any, idx: number) => {
                        const heads = Array.from(r._heads || []);
                        const invCount = (r._invoices || new Set()).size;
                        return (
                          <Tr key={`${r.student_id}-${r.academic_year_id}`} theme={THEMES.sky}>
                            <td className="px-3 py-2.5 text-[10px] text-slate-400 font-mono font-bold">
                              {(tablePage - 1) * PAGE_SIZE + idx + 1}
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-100 to-indigo-100 text-violet-600 flex items-center justify-center text-[10px] font-bold shrink-0">
                                  {(r.student_name || '#')?.charAt(0)}
                                </span>
                                <div className="min-w-0">
                                  <p className="text-[11px] font-bold text-slate-700 truncate">{r.student_name || `#${r.student_id}`}</p>
                                  <p className="text-[9px] text-slate-400 truncate">
                                    {r.admission_no ? `Adm: ${r.admission_no}` : ''}{r.roll_no ? ` · Roll: ${r.roll_no}` : ''}
                                    {(r.class_name || r.section_name) && ` · ${r.class_name || ''}${r.section_name ? `-${r.section_name}` : ''}`}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-[11px] font-semibold text-slate-700">
                              <span className="truncate block max-w-[160px]" title={heads.join(', ')}>{heads.length ? <>{heads.slice(0,2).join(', ')}{heads.length>2?` +${heads.length-2}`:''}</> : '-'}</span>
                              <p className="text-[9px] text-slate-400">{r._count} discount lines</p>
                            </td>
                            <td className="px-3 py-2.5"><Badge tone="sky">{invCount} invoice{invCount!==1?'s':''}</Badge></td>
                            <td className="px-3 py-2.5 text-right">
                              <span className="font-mono text-[11px] font-bold text-rose-600">Rs. {fmt(r._totalDiscount)}</span>
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              <p className="text-[9px] text-slate-400 line-through font-mono">Rs. {fmt(r._totalOriginal)}</p>
                              <p className="font-mono text-[11px] font-bold text-emerald-600">Rs. {fmt(r._totalDiscounted)}</p>
                            </td>
                            <td className="px-3 py-2.5 max-w-[160px]">
                              <p className="text-[10px] text-slate-500 truncate" title={r.reason || ''}>{r.reason || 'Applied in fee collection'}</p>
                            </td>
                            <td className="px-3 py-2.5 text-[10px] text-slate-600 whitespace-nowrap">{r.academic_year_name || '-'}</td>
                          </Tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {totalPages > 1 && (
                  <div className="mt-3 flex items-center justify-between">
                    <p className="text-[10px] text-slate-400">Page {tablePage} of {totalPages} · {groupedRows.length} students · {filteredRows.length} discount lines</p>
                    <div className="flex gap-1.5">
                      <button onClick={() => setTablePage((p) => Math.max(1, p - 1))} disabled={tablePage <= 1}
                        className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-[11px] font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition">
                        ← Prev
                      </button>
                      <button onClick={() => setTablePage((p) => Math.min(totalPages, p + 1))} disabled={tablePage >= totalPages}
                        className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-[11px] font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition">
                        Next →
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </Panel>
    </div>
  );
}
