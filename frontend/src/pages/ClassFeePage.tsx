import React, { useEffect, useState, useMemo } from 'react';
import toast from 'react-hot-toast';
import { classrooms, feeHeads, feeStructures, academicYears } from '../api';
import type { ClassRoom, FeeHead as FeeHeadType, FeeStructure as FeeStructureType, AcademicYear } from '../types';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import DeleteConfirmModal from '../components/DeleteConfirmModal';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, Th,
  LoadingState, EmptyState, Badge, RowActions, themeInputCls,
} from '../components/CuteUI';

/**
 * Transport and hostel are not per-class fees.
 *
 * Transport follows the route and pickup point a student is allotted; hostel
 * follows the building and room type they sleep in. Neither has a per-class
 * figure - two students in one class sit on different routes at different
 * fares - so a flat amount typed into a class column could never be right.
 *
 * A head with condition `transport`/`hostel` is one such service. The hostel
 * module also owns plain monthly heads whose NAME carries the "Hostel "
 * prefix (e.g. "Hostel Maintenance", billed per room type), so we match on the
 * name too - the same rule the fee engine uses in accommodation.has_hostel_prefix.
 */
const SERVICE_CONDITIONS = ['transport', 'hostel'];
const isServiceHead = (h: { condition: string; name: string }) =>
  SERVICE_CONDITIONS.includes(h.condition) || h.name.trim().toLowerCase().startsWith('hostel ');

/** A unique, uppercased code derived from a fee head name (max 20 chars). */
const makeCode = (name: string, taken: Set<string>): string => {
  const base = name.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16) || 'FEE';
  let code = base;
  let i = 1;
  while (taken.has(code)) {
    const suffix = String(i++);
    code = base.slice(0, 20 - suffix.length) + suffix;
  }
  taken.add(code);
  return code;
};

export default function ClassFeePage() {
  const { currentYear } = useActiveAcademicYear();
  const [allClasses, setAllClasses] = useState<ClassRoom[]>([]);
  const [allFeeHeads, setAllFeeHeads] = useState<FeeHeadType[]>([]);
  const [allStructures, setAllStructures] = useState<FeeStructureType[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [selectedYear, setSelectedYear] = useState<number | ''>('');
  const [amountMap, setAmountMap] = useState<Record<string, number>>({});
  const [origMap, setOrigMap] = useState<Record<string, number>>({});
  const [editMode, setEditMode] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ classId: number; headId: number; name: string; structId?: number } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [clearClassTarget, setClearClassTarget] = useState<{ classId: number; name: string; count: number } | null>(null);
  const [clearingClass, setClearingClass] = useState(false);
  const [collapsedClasses, setCollapsedClasses] = useState<Set<number>>(new Set());
  const [quickNames, setQuickNames] = useState('');
  const [quickSaving, setQuickSaving] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [classRes, headRes, structRes, yearRes] = await Promise.allSettled([
        classrooms.list(),
        feeHeads.list(),
        feeStructures.list({ page_size: 1000 }),
        academicYears.list(),
      ]);
      if (classRes.status === 'fulfilled') setAllClasses(classRes.value.data.results || []);
      if (headRes.status === 'fulfilled') setAllFeeHeads(headRes.value.data.results || []);
      if (structRes.status === 'fulfilled') setAllStructures(structRes.value.data.results || []);
      if (yearRes.status === 'fulfilled') {
        setYears(yearRes.value.data.results || []);
      }
    } catch (err: any) {}
    setLoading(false);
  };

  useEffect(() => { loadData(); }, []);

  useEffect(() => {
    if (currentYear && !selectedYear) {
      setSelectedYear(currentYear.id);
    }
  }, [currentYear?.id]);

  const getKey = (classId: number, headId: number) => `${classId}_${headId}`;

  const visibleHeads = useMemo(
    () => allFeeHeads.filter(h => h.is_active && !isServiceHead(h)),
    [allFeeHeads],
  );
  const hiddenServiceHeads = useMemo(
    () => allFeeHeads.filter(isServiceHead),
    [allFeeHeads],
  );

  const existingStruct = (classId: number, headId: number): FeeStructureType | undefined => {
    return allStructures.find(s => s.class_room === classId && s.fee_head === headId && s.academic_year === selectedYear);
  };

  const existingAmount = (classId: number, headId: number): number => {
    const struct = existingStruct(classId, headId);
    return struct ? Number(struct.amount) : 0;
  };

  const enterEditMode = () => {
    const prefill: Record<string, number> = {};
    for (const cls of allClasses) {
      for (const head of visibleHeads) {
        const key = getKey(cls.id, head.id);
        prefill[key] = existingAmount(cls.id, head.id);
      }
    }
    setAmountMap(prefill);
    setOrigMap({ ...prefill });
    setEditMode(true);
  };

  const cancelEditMode = () => {
    setEditMode(false);
    setAmountMap({});
    setOrigMap({});
  };

  const toggleCollapse = (classId: number) => {
    setCollapsedClasses(prev => {
      const next = new Set(prev);
      if (next.has(classId)) next.delete(classId);
      else next.add(classId);
      return next;
    });
  };

  const collapseAll = () => {
    setCollapsedClasses(new Set(allClasses.map(c => c.id)));
  };

  const expandAll = () => {
    setCollapsedClasses(new Set());
  };

  const updateAmount = (classId: number, headId: number, value: string) => {
    const num = value === '' ? 0 : Number(value);
    setAmountMap(prev => ({ ...prev, [getKey(classId, headId)]: num }));
  };

  const isChanged = (classId: number, headId: number): boolean => {
    const key = getKey(classId, headId);
    return amountMap[key] !== origMap[key];
  };

  const hasChanges = useMemo(() => {
    for (const key of Object.keys(amountMap)) {
      if (amountMap[key] !== origMap[key]) return true;
    }
    return false;
  }, [amountMap, origMap]);

  const handleSave = async () => {
    if (!selectedYear) { toast.error('Select academic year'); return; }
    if (allClasses.length === 0) { toast.error('No classes found'); return; }
    if (visibleHeads.length === 0) { toast.error('No fee heads found'); return; }

    setSaving(true);
    try {
      const toCreate: any[] = [];
      const toDelete: any[] = [];
      for (const cls of allClasses) {
        for (const head of visibleHeads) {
          const key = getKey(cls.id, head.id);
          const newVal = amountMap[key];
          const origVal = origMap[key];
          if (newVal === origVal) continue;
          if (newVal > 0) {
            toCreate.push({ class_room: cls.id, fee_head: head.id, academic_year: selectedYear, amount: newVal });
          } else {
            const struct = existingStruct(cls.id, head.id);
            if (struct?.id) {
              toDelete.push(struct.id);
            }
          }
        }
      }

      if (toCreate.length === 0 && toDelete.length === 0) {
        toast.error('No changes to save');
        setSaving(false);
        return;
      }

      // Fee-structure change wipes that class+year's financial data
      // (invoices, payments, refunds...) so old records never mismatch.
      const changedClassIds = Array.from(new Set([
        ...toCreate.map((c: any) => c.class_room),
        ...toDelete.map((id) => allStructures.find((s) => s.id === id)?.class_room).filter(Boolean),
      ])) as number[];
      const doomed: { name: string; id: number; inv: number; pay: number; ref: number }[] = [];
      for (const cid of changedClassIds) {
        try {
          const r: any = await feeStructures.resetFinancials({ class_room: cid, academic_year: selectedYear, dry_run: true });
          const d = r.data;
          const total = (d.invoices || 0) + (d.payments || 0) + (d.refunds || 0) + (d.advances || 0) + (d.ledger_entries || 0);
          if (total > 0) {
            doomed.push({
              name: allClasses.find((c) => c.id === cid)?.name || `Class ${cid}`,
              id: cid, inv: d.invoices || 0, pay: d.payments || 0, ref: d.refunds || 0,
            });
          }
        } catch (err: any) {}
      }
      if (doomed.length > 0) {
        const lines = doomed.map((d) => `• ${d.name}: ${d.inv} invoice(s), ${d.pay} payment(s), ${d.ref} refund(s)`).join('\n');
        if (!confirm(`⚠️ Fee structure change will DELETE all financial data for:\n${lines}\n\nInvoices, payments, refunds, advances and ledger entries will be gone permanently. Structures stay. Continue?`)) {
          setSaving(false);
          return;
        }
        for (const d of doomed) {
          await feeStructures.resetFinancials({ class_room: d.id, academic_year: selectedYear });
        }
        toast.success('Old financial data cleared — saving new structures…');
      }

      if (toCreate.length > 0) {
        await feeStructures.bulkCreate(toCreate);
      }
      for (const id of toDelete) {
        await feeStructures.delete(id);
      }

      const count = toCreate.length + toDelete.length;
      toast.success(`${count} fee structure(s) updated!`);

      const structRes = await feeStructures.list({ page_size: 1000 });
      setAllStructures(structRes.data.results || []);
      setAmountMap({});
      setOrigMap({});
      setEditMode(false);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || err?.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const struct = existingStruct(deleteTarget.classId, deleteTarget.headId);
      if (struct?.id) {
        await feeStructures.delete(struct.id);
        toast.success('Fee structure deleted');
        const structRes = await feeStructures.list({ page_size: 1000 });
        setAllStructures(structRes.data.results || []);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || err?.message || 'Delete failed');
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  };

  const handleClearClass = async () => {
    if (!clearClassTarget) return;
    setClearingClass(true);
    try {
      const structs = allStructures.filter(
        (s) => s.class_room === clearClassTarget.classId && (!selectedYear || s.academic_year === selectedYear),
      );
      for (const s of structs) {
        await feeStructures.delete(s.id);
      }
      toast.success(`${clearClassTarget.name} — ${structs.length} fee structure(s) deleted`);
      const structRes = await feeStructures.list({ page_size: 1000 });
      setAllStructures(structRes.data.results || []);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || err?.message || 'Delete failed');
    } finally {
      setClearingClass(false);
      setClearClassTarget(null);
    }
  };

  const handleQuickAdd = async () => {
    const names = quickNames.split(/[\n,]+/).map(s => s.trim()).filter(Boolean);
    if (names.length === 0) { toast.error('Enter at least one fee head name'); return; }
    const haveName = new Set(allFeeHeads.map(h => h.name.trim().toLowerCase()));
    const taken = new Set(allFeeHeads.map(h => h.code.toUpperCase()));
    let nextOrder = allFeeHeads.reduce((m, h) => Math.max(m, h.order || 0), -1) + 1;
    const seen = new Set<string>();
    const toCreate: { name: string; code: string }[] = [];
    for (const name of names) {
      const key = name.toLowerCase();
      if (haveName.has(key) || seen.has(key)) continue;
      seen.add(key);
      toCreate.push({ name, code: makeCode(name, taken) });
    }
    if (toCreate.length === 0) { toast.error('Those fee head(s) already exist'); return; }
    setQuickSaving(true);
    try {
      for (const item of toCreate) {
        await feeHeads.create({
          name: item.name, code: item.code, condition: 'monthly', frequency: 'monthly',
          collection_months: '', is_active: true, order: nextOrder++,
        });
      }
      toast.success(`${toCreate.length} fee head(s) added`);
      setQuickNames('');
      await loadData();
    } catch (err: any) {
      toast.error(err?.response?.data?.code?.[0] || err?.response?.data?.detail || 'Could not add fee heads');
      await loadData();
    } finally {
      setQuickSaving(false);
    }
  };

  const structuresByClass = useMemo(() => {
    const grouped = new Map<number, FeeStructureType[]>();
    for (const cls of allClasses) {
      const classStructs = allStructures.filter(s => s.class_room === cls.id && s.academic_year === (selectedYear || s.academic_year));
      if (classStructs.length > 0) grouped.set(cls.id, classStructs);
    }
    return grouped;
  }, [allStructures, allClasses, selectedYear]);

  if (loading) {
    return (
      <div className="animate-fadeIn space-y-3.5">
        <PageHeader dense theme={THEMES.sky} emoji="🏫" title="Class Fee"
          subtitle="Manage fee structures across all classes — loading…" />
        <Panel><LoadingState theme={THEMES.sky} label="Loading fee data..." /></Panel>
      </div>
    );
  }

  const yearName = selectedYear ? (years.find(y => y.id === selectedYear)?.name || '–') : 'All Years';
  const grandTotal = allStructures.reduce((sum, s) => sum + Number(s.amount), 0);

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={THEMES.sky} emoji="🏫" title="Class Fee"
        subtitle="Manage fee structures across all classes — tidy tables, happy parents 💙"
        badge={{ emoji: '📆', value: yearName, label: 'Session' }} />

      <div className="flex items-center gap-2 rounded-2xl bg-sky-50/80 border border-sky-100 px-4 py-2.5 text-[11px] font-semibold text-sky-700">
        <span className="w-6 h-6 rounded-xl bg-gradient-to-br from-sky-400 to-indigo-400 text-white text-[12px] flex items-center justify-center shrink-0">⚡</span>
        <span>
          New fee rule: set an amount for <b>one class</b> and it is applied to <b>every class (all students)</b> automatically, for all months of the session. Transport &amp; hostel are exempt — they follow route / room.
        </span>
      </div>

      <Panel className="p-3">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 text-white flex items-center justify-center shrink-0">➕</span>
          <div className="flex-1 min-w-0">
            <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-wider mb-1">Quick Add Fee Heads</label>
            <textarea rows={1} value={quickNames} onChange={e => setQuickNames(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleQuickAdd(); } }}
              placeholder="Fee head names — comma वा नयाँ line ले छुट्याएर धेरै हाल्नुहोस् (e.g. Sports Fee, Music Fee)"
              className="w-full px-3 py-2 border border-slate-200 rounded-2xl text-sm text-slate-700 placeholder:text-slate-300 bg-white focus:ring-2 focus:ring-emerald-400/40 focus:border-emerald-300 outline-none transition-all resize-none" />
          </div>
          <button onClick={handleQuickAdd} disabled={quickSaving || !quickNames.trim()}
            className="h-[38px] px-4 shrink-0 bg-gradient-to-r from-emerald-500 to-teal-500 text-white text-xs font-bold rounded-2xl shadow-md shadow-emerald-200/50 hover:shadow-lg hover:scale-105 active:scale-95 transition-all disabled:opacity-50">
            {quickSaving ? 'Saving…' : '➕ Save'}
          </button>
        </div>
        <p className="text-[10px] text-slate-400 mt-1.5 ml-11">
          हरेक head <b>Monthly</b>, सबै महिना, active हुन्छ — code आफै बन्छ; दोहोरिएका नाम छोडिन्छ।
        </p>
      </Panel>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={THEMES.sky} emoji="🏫" label="Classes" value={allClasses.length} tint="bg-sky-400" />
        <StatCard dense theme={THEMES.sky} emoji="📚" label="Fee Heads" value={visibleHeads.length} tint="bg-emerald-400" />
        <StatCard dense theme={THEMES.sky} emoji="🗂️" label="Structures" value={allStructures.length} tint="bg-indigo-400" />
        <StatCard dense theme={THEMES.sky} emoji="💰" label="Total Amount" value={`Rs. ${grandTotal.toLocaleString()}`} tint="bg-amber-400" />
        <StatCard dense theme={THEMES.sky} emoji="📆" label="Years" value={years.length} tint="bg-violet-400" />
      </div>

      <div className="flex justify-end">
        <button onClick={loadData}
          className="h-[30px] px-3 bg-white border border-sky-200 text-sky-600 text-[11px] font-bold rounded-xl hover:bg-sky-50 transition-all flex items-center gap-1.5 shadow-sm">
          <span>🔄</span> Refresh
        </button>
      </div>

      <Panel>
        <div className="p-4 flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="w-9 h-9 bg-gradient-to-br from-sky-100 to-indigo-100 text-sky-600 rounded-2xl flex items-center justify-center shrink-0">📆</span>
            <label className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">Academic Year</label>
            <select value={selectedYear} onChange={e => setSelectedYear(e.target.value ? Number(e.target.value) : 0)}
              className={themeInputCls(THEMES.sky)}>
              <option value="">All Years</option>
              {years.map(y => <option key={y.id} value={y.id}>{y.name}</option>)}
            </select>
            <Badge tone="sky">{allClasses.length} classes</Badge>
            <Badge tone="emerald">{visibleHeads.length} fee heads</Badge>
            {hiddenServiceHeads.some(h => h.condition === 'transport') && (
              <a href="/transport/allocations"
                className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 border border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100 transition-colors">
                🚌 Bus fare is set per route →
              </a>
            )}
            {hiddenServiceHeads.some(h => h.condition === 'hostel') && (
              <a href="/hostel/fee-setup"
                className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 border border-violet-200 bg-violet-50 text-violet-700 hover:bg-violet-100 transition-colors">
                🏠 Hostel charges are set per room type →
              </a>
            )}
            <Badge tone="violet">{yearName}</Badge>
          </div>
          <div>
            {editMode ? (
              <div className="flex items-center gap-2 flex-wrap">
                {hasChanges && (
                  <span className="bg-amber-50 text-amber-700 px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 border border-amber-100">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                    {Object.keys(amountMap).filter(k => amountMap[k] !== origMap[k]).length} unsaved change(s)
                  </span>
                )}
                <button onClick={handleSave} disabled={saving || !hasChanges}
                  className="px-4 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-500 text-white text-xs font-bold rounded-2xl shadow-lg shadow-emerald-200/50 hover:shadow-xl hover:scale-105 active:scale-95 transition-all disabled:opacity-50 flex items-center gap-2">
                  {saving ? <>💾 Saving...</> : <>💾 Save Changes</>}
                </button>
                <button onClick={cancelEditMode}
                  className="px-3.5 py-2.5 bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-bold rounded-2xl transition-all">
                  ✕ Cancel
                </button>
              </div>
            ) : (
              <button onClick={enterEditMode}
                className="px-4 py-2.5 bg-gradient-to-r from-sky-500 to-indigo-500 text-white text-xs font-bold rounded-2xl shadow-lg shadow-sky-200/50 hover:shadow-xl hover:scale-105 active:scale-95 transition-all flex items-center gap-2">
                <span>✏️</span> Edit Amounts
              </button>
            )}
          </div>
        </div>
      </Panel>

      {editMode && (
        <Panel>
          <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between gap-3 flex-wrap">
            <SectionTitle emoji="✏️" title="Edit Fee Amounts" sub="Changed cells glow amber — nothing is saved until you press Save" />
            <Badge tone="amber">● changes highlighted</Badge>
          </div>
          <div className="overflow-x-auto">
            <table className="cute-table w-full text-xs"><caption className="cute-caption">📋 Class Fee</caption>
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  <Th className="sticky left-0 z-10 bg-slate-50/95 min-w-[100px]">Class</Th>
                  {visibleHeads.map(h => (
                    <Th key={h.id} align="right" className="min-w-[110px]">{h.name}</Th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {allClasses.map(cls => (
                  <tr key={cls.id} className="border-b border-slate-50 last:border-0 hover:bg-sky-50/40 transition-colors">
                    <td className="py-2.5 px-3 sticky left-0 z-10 bg-white">
                      <span className="bg-gradient-to-r from-sky-500 to-indigo-500 text-white font-bold px-2.5 py-1 rounded-xl text-[10px]">{cls.name}</span>
                    </td>
                    {visibleHeads.map(head => {
                      const key = getKey(cls.id, head.id);
                      const changed = isChanged(cls.id, head.id);
                      const val = amountMap[key] ?? 0;
                      return (
                        <td key={head.id} className={`py-2.5 px-3 text-right transition-colors ${changed ? 'bg-amber-50' : ''}`}>
                          <input
                            type="number"
                            value={val || ''}
                            onChange={e => updateAmount(cls.id, head.id, e.target.value)}
                            min={0}
                            placeholder="0"
                            className={`w-24 px-2 py-1.5 border rounded-xl text-[11px] font-bold text-right focus:outline-none focus:ring-2 transition-colors font-mono
                              ${changed ? 'border-amber-400 bg-amber-50 focus:ring-amber-300 text-amber-800' : 'border-slate-200 bg-white focus:ring-sky-400/40 focus:border-sky-300' }`}
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      <Panel>
        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between flex-wrap gap-2">
          <SectionTitle emoji="📋" title="All Classes — Fee Structure"
            sub={`${allStructures.length} saved fee structure record${allStructures.length === 1 ? '' : 's'}`} />
          <div className="flex items-center gap-1.5">
            <button onClick={expandAll}
              className="h-[28px] px-2.5 text-[10px] font-bold text-slate-600 bg-white border border-slate-200 hover:border-sky-300 hover:text-sky-600 rounded-xl transition flex items-center gap-1">
              <span>⤢</span> Expand All
            </button>
            <button onClick={collapseAll}
              className="h-[28px] px-2.5 text-[10px] font-bold text-slate-600 bg-white border border-slate-200 hover:border-sky-300 hover:text-sky-600 rounded-xl transition flex items-center gap-1">
              <span>⤡</span> Collapse All
            </button>
            <button onClick={loadData}
              className="h-[28px] px-2.5 text-[10px] font-bold text-slate-600 bg-white border border-slate-200 hover:border-sky-300 hover:text-sky-600 rounded-xl transition flex items-center gap-1">
              <span>🔄</span> Refresh
            </button>
          </div>
        </div>

        {structuresByClass.size === 0 ? (
          <EmptyState theme={THEMES.sky} emoji="🗄️" title="No fee structures saved yet"
            hint="Select an academic year and add fee amounts for your classes."
            actionLabel="✏️ Add Fees" onAction={enterEditMode} />
        ) : (
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {allClasses.map(cls => {
              const structs = allStructures.filter(s => s.class_room === cls.id
                && (!selectedYear || s.academic_year === selectedYear)
                && visibleHeads.some(h => h.id === s.fee_head));
              if (structs.length === 0) return (
                <div key={cls.id} className="bg-slate-50/70 border border-dashed border-slate-200 rounded-2xl p-3 opacity-60">
                  <div className="flex items-center justify-between mb-2">
                    <span className="bg-slate-300 text-white px-2.5 py-1 rounded-xl text-[11px] font-bold">{cls.name}</span>
                    <span className="text-[9px] text-slate-400">No fees</span>
                  </div>
                  <div className="flex flex-col items-center py-4">
                    <span className="text-2xl mb-1">📄</span>
                    <p className="text-[10px] text-slate-400">No fee structures</p>
                  </div>
                </div>
              );
              const totalAmount = structs.reduce((sum, s) => sum + Number(s.amount), 0);
              const paidHeads = structs.filter(s => Number(s.amount) > 0).length;
              const isCollapsed = collapsedClasses.has(cls.id);
              return (
                <div key={cls.id}
                  className="bg-white/80 border border-slate-100 rounded-2xl p-3 hover:shadow-md hover:border-sky-200 transition-all">
                  <div className="flex items-center justify-between mb-2.5 gap-1.5">
                    <button onClick={() => toggleCollapse(cls.id)} title={isCollapsed ? 'Show fee heads' : 'Hide fee heads'}
                      className="flex items-center gap-1.5 min-w-0 flex-1 text-left group">
                      <span className="bg-gradient-to-r from-sky-500 to-indigo-500 text-white px-2.5 py-1 rounded-xl text-[11px] font-bold truncate">{cls.name}</span>
                      <span className={`text-slate-300 text-[10px] transition-transform shrink-0 ${isCollapsed ? '-rotate-90' : ''}`}>▾</span>
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[9px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded-full font-bold">{paidHeads}/{visibleHeads.length} heads</span>
                      <button onClick={() => setClearClassTarget({ classId: cls.id, name: cls.name, count: structs.length })}
                        title="Delete all fees for this class" aria-label="Delete all fees for this class"
                        className="w-6 h-6 flex items-center justify-center bg-white border border-rose-200 hover:bg-rose-50 hover:border-rose-300 rounded-xl transition text-[10px]">
                        🗑️
                      </button>
                      <button onClick={() => toggleCollapse(cls.id)} title={isCollapsed ? 'Show fee heads' : 'Hide fee heads'}
                        className="w-6 h-6 flex items-center justify-center bg-white border border-slate-200 hover:border-sky-300 rounded-xl transition text-[9px]">
                        {isCollapsed ? '⤢' : '⤡'}
                      </button>
                    </div>
                  </div>
                  {!isCollapsed && (
                    <>
                      <div className="space-y-1.5">
                        {visibleHeads.map(head => {
                          const s = structs.find(st => st.fee_head === head.id);
                          const amt = s ? Number(s.amount) : 0;
                          return (
                            <div key={head.id} className="flex items-center justify-between bg-slate-50/70 rounded-xl px-2.5 py-1.5 border border-slate-100">
                              <span className="text-[10px] font-medium text-slate-600 truncate flex items-center gap-1.5">
                                <span className={`w-1 h-1 rounded-full shrink-0 ${amt > 0 ? 'bg-sky-500' : 'bg-slate-300'}`} />
                                {head.name}
                              </span>
                              {amt > 0 ? (
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[10px] font-bold text-sky-700 font-mono">Rs. {amt.toLocaleString()}</span>
                                  <button onClick={() => setDeleteTarget({ classId: cls.id, headId: head.id, name: `${cls.name} - ${head.name}`, structId: s?.id })}
                                    className="p-0.5 rounded-lg text-rose-300 hover:text-rose-500 hover:bg-rose-50 transition-colors" title="Delete">
                                    🗑️
                                  </button>
                                </div>
                              ) : (
                                <span className="text-[10px] font-semibold text-slate-400 font-mono">Rs. 0</span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                      <div className="mt-2.5 pt-2.5 border-t border-slate-100 flex items-center justify-between">
                        <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">Total</span>
                        <span className="text-[11px] font-extrabold text-sky-700 font-mono">Rs. {totalAmount.toLocaleString()}</span>
                      </div>
                    </>
                  )}
                  {isCollapsed && (
                    <div className="flex items-center justify-between bg-slate-50 border border-slate-100 rounded-xl px-2.5 py-2">
                      <span className="text-[10px] text-slate-400 font-medium">{paidHeads} heads hidden</span>
                      <span className="text-[10px] font-bold text-sky-700 font-mono">Rs. {totalAmount.toLocaleString()}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Panel>

      <DeleteConfirmModal
        open={!!deleteTarget}
        name={deleteTarget?.name || ''}
        label="fee structure"
        deleting={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <DeleteConfirmModal
        open={!!clearClassTarget}
        name={clearClassTarget ? `${clearClassTarget.name} — all fees` : ''}
        label="fee structure"
        deleting={clearingClass}
        warning={clearClassTarget
          ? `This removes ${clearClassTarget.count} saved fee head(s) for this class`
            + (selectedYear ? ` in ${yearName}.` : ' across every session.')
            + ' Existing invoices/payments are not touched.'
          : undefined}
        onConfirm={handleClearClass}
        onCancel={() => setClearClassTarget(null)}
      />
    </div>
  );
}
