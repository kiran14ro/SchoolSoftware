import { useEffect, useState, useMemo, Fragment } from 'react';
import toast from 'react-hot-toast';
import { feeHeads, feeStructures, schoolSetup, classrooms } from '../api';
import { useAuth } from '../context/AuthContext';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import type { SchoolProfile, ClassRoom, FeeStructure } from '../types';
import {
  THEMES, PageHeader, StatCard, SearchInput, Chips, Panel, SectionTitle,
  Th, Tr, EmptyState, LoadingState, RowActions, Modal, ModalFooter, AddButton,
  themeInputCls,
} from '../components/CuteUI';

interface FeeHeadRow {
  id: number; name: string; code: string; condition: string; frequency: string;
  collection_months: string; collection_months_display: string[];
  is_active: boolean; order: number; fee_category: number | null; created_at: string;
}

const TYPE_OPTIONS = [
  { value: 'monthly', label: 'Monthly', emoji: '📅', bg: 'bg-sky-50', text: 'text-[#075985]', border: 'border-sky-200', dot: 'bg-blue-500' },
  { value: 'one_time', label: 'One Time', emoji: '🎯', bg: 'bg-purple-50', text: 'text-purple-700', border: 'border-purple-200', dot: 'bg-purple-500' },
  { value: 'exam', label: 'Exam Fee', emoji: '📝', bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200', dot: 'bg-amber-500' },
  { value: 'transport', label: 'Transport', emoji: '🚌', bg: 'bg-teal-50', text: 'text-teal-700', border: 'border-teal-200', dot: 'bg-teal-500' },
  { value: 'computer_lab', label: 'Computer Lab', emoji: '💻', bg: 'bg-sky-50', text: 'text-[#075985]', border: 'border-sky-200', dot: 'bg-indigo-500' },
  { value: 'library', label: 'Library', emoji: '📚', bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200', dot: 'bg-emerald-500' },
  { value: 'late_fee', label: 'Late Fee', emoji: '⏰', bg: 'bg-red-50', text: 'text-red-700', border: 'border-red-200', dot: 'bg-red-500' },
  { value: 'hostel', label: 'Hostel', emoji: '🏠', bg: 'bg-violet-50', text: 'text-violet-700', border: 'border-violet-200', dot: 'bg-violet-500' },
];

const FREQ_OPTIONS = [
  { value: 'monthly', label: 'Monthly', desc: '12x / year', color: 'bg-sky-100 text-[#075985] border-sky-200' },
  { value: 'quarterly', label: 'Quarterly', desc: '4x / year', color: 'bg-purple-100 text-purple-700 border-purple-200' },
  { value: 'half_yearly', label: 'Half Year', desc: '2x / year', color: 'bg-amber-100 text-amber-700 border-amber-200' },
  { value: 'one_time', label: 'One Time', desc: '1x / year', color: 'bg-gray-100 text-gray-600 border-gray-200' },
];

const BS_MONTHS = ['Baisakh', 'Jestha', 'Ashadh', 'Shrawan', 'Bhadra', 'Ashwin', 'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra'];

const getTypeStyle = (condition: string) =>
  TYPE_OPTIONS.find(t => t.value === condition) || TYPE_OPTIONS[0];

/** Read the reason out of a DRF error response.
 *
 *  Django REST Framework answers with three different shapes: `{"detail": …}`
 *  for permission/not-found errors, `{"non_field_errors": ["…"]}` for
 *  serializer-level validation (the condition/frequency pairing rule on this
 *  screen), and `{"field": ["…"]}` for field validation (duplicate code,
 *  bad month names). This page used to read only `detail` and `code[0]`, so
 *  the two most common mistakes - a One Time head left on a Monthly
 *  frequency, and a code already in use by another head - fell through to
 *  the generic "Save failed" and the user had no idea what to change. */
function apiErrorText(err: any, fallback: string): string {
  const data = err?.response?.data;
  if (!data) return err?.message || fallback;
  if (typeof data === 'string') return data.slice(0, 300);
  const parts: string[] = [];
  if (data.detail) parts.push(String(data.detail));
  for (const key of ['non_field_errors', 'non_field_error']) {
    if (Array.isArray(data[key])) parts.push(...data[key].map(String));
  }
  for (const [field, value] of Object.entries(data)) {
    if (field === 'detail' || field.startsWith('non_field')) continue;
    if (Array.isArray(value)) parts.push(...value.map(String));
    else if (typeof value === 'string') parts.push(value);
  }
  const text = parts.filter(Boolean).join(' · ').trim();
  return text || fallback;
}

/** Transport and hostel heads are owned by their own modules. The amount for
 *  them follows a student's route or room, not a class, so there is nothing to
 *  edit here - and the "sync to class structures" button beside them would push
 *  a flat per-class amount that billing never reads. */
const SERVICE_CONDITIONS = ['transport', 'hostel'];

const filterSelectCls = `px-3 py-2 border border-slate-200 rounded-2xl text-xs font-bold text-slate-600 bg-white/80 focus:ring-2 ${THEMES.sky.ring} focus:border-sky-300 outline-none transition-all cursor-pointer`;

export default function FeeHeadsPage() {
  const { user } = useAuth();
  const { currentYear } = useActiveAcademicYear();
  const [school, setSchool] = useState<SchoolProfile | null>(null);
  const [allHeads, setAllHeads] = useState<FeeHeadRow[]>([]);
  const [allClasses, setAllClasses] = useState<ClassRoom[]>([]);
  const [loading, setLoading] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [sortField, setSortField] = useState<'name' | 'code' | 'condition'>('name');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [showModal, setShowModal] = useState(false);
  const [editingHead, setEditingHead] = useState<FeeHeadRow | null>(null);
  const [formName, setFormName] = useState('');
  const [formCode, setFormCode] = useState('');
  const [formCondition, setFormCondition] = useState('monthly');
  const [formFrequency, setFormFrequency] = useState('monthly');
  const [formMonths, setFormMonths] = useState<string[]>([...BS_MONTHS]);
  const [formActive, setFormActive] = useState(true);
  const [formOrder, setFormOrder] = useState(0);
  const [formAmount, setFormAmount] = useState('');
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<FeeHeadRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    const [schoolRes, headsRes, classRes] = await Promise.allSettled([
      schoolSetup.getProfile(),
      feeHeads.list({ page_size: 500 }),
      classrooms.list(),
    ]);
    if (schoolRes.status === 'fulfilled') setSchool(schoolRes.value.data);
    if (headsRes.status === 'fulfilled') setAllHeads((headsRes.value.data.results || []) as unknown as FeeHeadRow[]);
    if (classRes.status === 'fulfilled') setAllClasses((classRes.value.data.results || []) as unknown as ClassRoom[]);
    setLoading(false);
  };

  const filtered = useMemo(() => {
    let list = [...allHeads];
    if (filterType) list = list.filter(h => h.condition === filterType);
    if (filterStatus === 'active') list = list.filter(h => h.is_active);
    if (filterStatus === 'inactive') list = list.filter(h => !h.is_active);
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      list = list.filter(h => h.name.toLowerCase().includes(q) || h.code.toLowerCase().includes(q));
    }
    list.sort((a, b) => {
      const va = a[sortField] || '';
      const vb = b[sortField] || '';
      const cmp = String(va).localeCompare(String(vb));
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [allHeads, filterType, filterStatus, searchQuery, sortField, sortDir]);

  const stats = useMemo(() => {
    const total = allHeads.length;
    const active = allHeads.filter(h => h.is_active).length;
    const types = TYPE_OPTIONS.map(t => ({
      ...t,
      count: allHeads.filter(h => h.condition === t.value).length,
    })).filter(t => t.count > 0);
    return { total, active, inactive: total - active, types };
  }, [allHeads]);

  const openCreate = () => {
    setEditingHead(null);
    setFormName('');
    setFormCode('');
    setFormCondition('monthly');
    setFormFrequency('monthly');
    setFormMonths([...BS_MONTHS]);
    setFormActive(true);
    setFormOrder(allHeads.length);
    setFormAmount('');
    setShowModal(true);
  };

  const openEdit = (head: FeeHeadRow) => {
    setEditingHead(head);
    setFormName(head.name);
    setFormCode(head.code);
    // A transport or hostel head has no editable type here, so its condition is
    // carried through unchanged rather than snapped back to the default.
    setFormCondition(SERVICE_CONDITIONS.includes(head.condition) ? head.condition : head.condition);
    setFormFrequency(head.frequency || 'monthly');
    setFormMonths(head.collection_months_display && head.collection_months_display.length > 0 ? [...head.collection_months_display] : [...BS_MONTHS]);
    setFormActive(head.is_active);
    setFormOrder(head.order);
    setFormAmount('');
    setShowModal(true);
  };

  const setFrequencyAndMonths = (freq: string) => {
    setFormFrequency(freq);
    // The backend refuses a one-off head on a repeating frequency (and a
    // monthly head on a one-off frequency). The two pickers used to be
    // independent, so choosing "🎯 One Time" type while the frequency still
    // said "Monthly" was the easiest way to hit a 400 - and the old error
    // handling hid the reason behind "Save failed". Keep them consistent at
    // the moment of the click instead of letting the save fail.
    if (freq === 'one_time' && formCondition === 'monthly') setFormCondition('one_time');
    if (freq !== 'one_time' && formCondition === 'one_time') setFormCondition('monthly');
    switch (freq) {
      case 'monthly': setFormMonths([...BS_MONTHS]); break;
      case 'quarterly': setFormMonths([BS_MONTHS[0], BS_MONTHS[3], BS_MONTHS[6], BS_MONTHS[9]]); break;
      case 'half_yearly': setFormMonths([BS_MONTHS[0], BS_MONTHS[6]]); break;
      case 'one_time': setFormMonths([BS_MONTHS[0]]); break;
      default: setFormMonths([...BS_MONTHS]);
    }
  };

  const toggleMonth = (month: string) => {
    setFormMonths(prev => prev.includes(month) ? prev.filter(m => m !== month) : [...prev, month].sort((a, b) => BS_MONTHS.indexOf(a) - BS_MONTHS.indexOf(b)));
  };

  /** Same consistency rule from the Type side, mirroring exactly what the
   *  backend rejects: a `one_time` condition cannot sit on a repeating
   *  frequency. Other pairings (exam + monthly, library + one_time …) are
   *  legal and left alone. */
  const chooseCondition = (condition: string) => {
    setFormCondition(condition);
    if (condition === 'one_time' && formFrequency !== 'one_time') {
      setFormFrequency('one_time');
      setFormMonths([BS_MONTHS[0]]);
    }
  };

  const handleSave = async () => {
    if (!formName.trim() || !formCode.trim()) {
      toast.error('Name and code are required');
      return;
    }
    if (formMonths.length === 0) {
      toast.error('Select at least one collection month');
      return;
    }
    // Belt and braces: the actions column already hides the edit button for
    // these, but a stale dialog must not be able to write a per-class type over
    // a head that the accommodation engine owns.
    if (editingHead && SERVICE_CONDITIONS.includes(editingHead.condition)) {
      toast.error('This head is managed by its own screen and cannot be edited here');
      setShowModal(false);
      return;
    }
    // Same rule the serializer enforces - caught here so the fix is a click,
    // not a 400 round trip. (The pickers keep this pair consistent already;
    // this guards stale dialogs restored from an older head.)
    if (formCondition === 'one_time' && formFrequency !== 'one_time') {
      toast.error('One Time fee cannot repeat monthly/quarterly/half-yearly — frequency ma "One Time" rakhnus.', { duration: 6000 });
      return;
    }
    if (formFrequency === 'one_time' && formCondition === 'monthly') {
      toast.error('Monthly fee cannot be One Time — Type ma "Monthly" ya frequency ma "Monthly" rakhnus.', { duration: 6000 });
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: formName.trim(), code: formCode.trim(),
        condition: formCondition, frequency: formFrequency,
        collection_months: formMonths.join(','),
        is_active: formActive, order: formOrder,
      };
      let headId: number | undefined;
      if (editingHead) {
        await feeHeads.update(editingHead.id, payload);
        headId = editingHead.id;
        toast.success('Fee head updated');
      } else {
        const created = await feeHeads.create(payload);
        headId = (created.data as any)?.id;
        toast.success('Fee head created');
      }
      setShowModal(false);
      await loadData();
      // Push the amount to every class for the current session, so the Class
      // Fee screen lights up on its own. Left blank, the head keeps whatever
      // per-class amounts were entered there.
      const amount = Number(formAmount);
      if (headId && amount > 0 && currentYear && !SERVICE_CONDITIONS.includes(formCondition)) {
        try {
          const list = allClasses.length > 0
            ? allClasses
            : ((await classrooms.list()).data.results || []) as ClassRoom[];
          if (list.length > 0) {
            const items = list.map(c => ({
              class_room: c.id, fee_head: headId as number,
              academic_year: currentYear.id, amount,
            })) as Partial<FeeStructure>[];
            await feeStructures.bulkCreate(items);
            toast.success(`Rs. ${amount.toLocaleString()} applied to ${list.length} class(es)`);
          }
        } catch (e: any) {
          toast.error(`Fee head saved, but applying the amount to classes failed — ${apiErrorText(e, 'class amounts could not be set')}`, { duration: 7000 });
        }
      }
    } catch (err: any) {
      toast.error(apiErrorText(err, 'Save failed'), { duration: 6000 });
    }
    setSaving(false);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await feeHeads.delete(deleteTarget.id);
      toast.success('Fee head deleted');
      setDeleteTarget(null);
      loadData();
    } catch (err: any) {
      toast.error(apiErrorText(err, 'Cannot delete — may be in use'), { duration: 6000 });
    }
    setDeleting(false);
  };

  const handleSyncAll = async (head: FeeHeadRow) => {
    if (!confirm(`Reset all Fee Structure records for "${head.name}" to Rs. 0?`)) return;
    setSyncing(true);
    try {
      const res = await feeHeads.syncStructures(head.id, {});
      toast.success(`Reset ${res.data.updated} class(es) to Rs. 0`);
    } catch (err: any) {
      toast.error(apiErrorText(err, 'Sync failed'), { duration: 6000 });
    }
    setSyncing(false);
  };

  const getSortIcon = (field: typeof sortField) => sortField === field ? (sortDir === 'asc' ? '↑' : '↓') : '↕';

  if (loading) {
    return (
      <div className="animate-fadeIn">
        <LoadingState theme={THEMES.sky} label="Loading fee heads…" />
      </div>
    );
  }

  return (
    <div className="animate-fadeIn space-y-3.5">
      {/* Header */}
      <PageHeader dense theme={THEMES.sky} emoji="🏷️"
        title={school?.name || 'School Name'}
        subtitle="Fee Heads — Define and manage fee categories"
        badge={{ emoji: '🏷️', value: stats.total, label: 'Heads' }} />

      {/* Stats Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <StatCard dense theme={THEMES.sky} emoji="🏷️" label="Total Heads" value={stats.total} tint="bg-sky-400" />
        <StatCard dense theme={THEMES.sky} emoji="✅" label="Active" value={stats.active} tint="bg-emerald-400" />
        <StatCard dense theme={THEMES.sky} emoji="⏸️" label="Inactive" value={stats.inactive} tint="bg-slate-400" />
        <StatCard dense theme={THEMES.sky} emoji="📊" label="Types" value={stats.types.length} tint="bg-violet-400" />
      </div>

      {/* Type Chips */}
      {stats.types.length > 0 && (
        <Chips theme={THEMES.sky} value={filterType} onChange={v => setFilterType(v)} items={
          stats.types.map(t => ({ key: t.value, label: `${t.emoji} ${t.label}`, count: t.count }))
        } />
      )}

      {/* Filters */}
      <Panel className="p-3">
        <div className="flex items-center gap-2 overflow-x-auto">
          <SearchInput value={searchQuery} onChange={setSearchQuery} placeholder="Search name or code…" />
          <select value={filterType} onChange={e => setFilterType(e.target.value)} className={`${filterSelectCls} w-40 shrink-0`}>
            <option value="">All Types</option>
            {TYPE_OPTIONS.map(t => <option key={t.value} value={t.value}>{t.emoji} {t.label}</option>)}
          </select>
          <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)} className={`${filterSelectCls} w-36 shrink-0`}>
            <option value="">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
          <span className="ml-auto shrink-0 inline-flex items-center gap-1.5 rounded-full bg-slate-100/80 border border-slate-200 px-3 py-2 text-[11px] font-bold text-slate-500 whitespace-nowrap">
            <span className="w-1.5 h-1.5 rounded-full bg-sky-500"></span>
            Showing <span className="text-slate-700">{filtered.length}</span> of {allHeads.length} fee heads
          </span>
        </div>
      </Panel>

      {/* Datatable */}
      <div className="animate-fadeIn space-y-3">
        <SectionTitle emoji="🏷️" title="Fee Heads" sub={`${filtered.length} record${filtered.length === 1 ? '' : 's'} · ${stats.active} active`}
          right={<AddButton theme={THEMES.sky} onClick={openCreate} label="New Fee Head" />} />
        <Panel>
          {filtered.length === 0 ? (
            <EmptyState theme={THEMES.sky} emoji="🏷️" title="No fee heads found"
              hint="Try adjusting your search or filters." />
          ) : (
            <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
              <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Fee Heads — Define and manage fee categories</caption>
                <thead className="sticky top-0 z-10">
                  <tr className="bg-slate-50/95 backdrop-blur border-b border-slate-100">
                    <Th className="w-10">#</Th>
                    <Th>Code</Th>
                    <Th>Fee Head</Th>
                    <Th>Type</Th>
                    <Th>Frequency</Th>
                    <Th>Status</Th>
                    <Th className="w-32">Actions</Th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((head, idx) => {
                    const ts = getTypeStyle(head.condition);
                    const isService = SERVICE_CONDITIONS.includes(head.condition);
                    return (
                      <Tr key={head.id} theme={THEMES.sky}>
                        <td className="px-3 py-2.5 text-[10px] text-slate-300 font-medium">{idx + 1}</td>
                        <td className="px-3 py-2.5">
                          <span className="font-mono text-[10px] font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md">
                            {head.code}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-sm ${ts.bg} border ${ts.border}`}>
                              {ts.emoji}
                            </div>
                            <div>
                              <p className="font-bold text-slate-700 text-[11px]">{head.name}</p>
                              <p className="text-[9px] text-slate-400">
                                {isService
                                  ? <a href={head.condition === 'transport' ? '/transport/allocations' : '/hostel/fee-setup'}
                                    className="text-sky-600 hover:underline font-semibold">
                                    managed on the {head.condition === 'transport' ? 'Transport' : 'Hostel'} screen →
                                  </a>
                                  : `Order: ${head.order}`}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold ${ts.bg} ${ts.text} border ${ts.border}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${ts.dot}`}></span>
                            {ts.label}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          {(() => {
                            const fq = FREQ_OPTIONS.find(f => f.value === head.frequency) || FREQ_OPTIONS[0];
                            return <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold border ${fq.color}`}>{fq.label}</span>;
                          })()}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold ${head.is_active ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-500 border border-slate-200'}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${head.is_active ? 'bg-emerald-500' : 'bg-slate-400'}`}></span>
                            {head.is_active ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          {isService ? (
                            <span className="text-[10px] text-slate-400 font-semibold">—</span>
                          ) : (
                            <RowActions
                              onEdit={() => openEdit(head)}
                              onDelete={() => setDeleteTarget(head)}
                              extra={
                                <button onClick={() => handleSyncAll(head)} disabled={syncing}
                                  className="px-2 py-1 rounded-md hover:bg-sky-50 text-sky-600 transition" title="Sync to Fee Structures">
                                  ⚡
                                </button>
                              } />
                          )}
                        </td>
                      </Tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>

      {/* Create/Edit Modal */}
      {showModal && (
        <Modal theme={THEMES.sky} emoji="🏷️" title={editingHead ? 'Update Fee Head' : 'New Fee Head'}
          subtitle={editingHead ? 'Update fee head details' : 'Create a new fee category'}
          onClose={() => !saving && setShowModal(false)}
          footer={
            <ModalFooter onCancel={() => setShowModal(false)} onSubmit={handleSave} saving={saving} submitLabel="💾 Save" />
          }>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">Fee Head Name * <span className="text-slate-400 font-normal">(max 80)</span></label>
                <input type="text" value={formName} onChange={e => setFormName(e.target.value)} placeholder="e.g. Tuition Fee" maxLength={80}
                  className={themeInputCls(THEMES.sky)} />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">Code * <span className="text-slate-400 font-normal">(max 20)</span></label>
                <input type="text" value={formCode} onChange={e => setFormCode(e.target.value)} placeholder="e.g. TUITION" maxLength={20}
                  className={themeInputCls(THEMES.sky)} />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">Fee Type *</label>
              <div className="grid grid-cols-4 gap-1.5">
                {TYPE_OPTIONS.filter(t => !SERVICE_CONDITIONS.includes(t.value)).map(t => (
                  <button key={t.value} type="button" onClick={() => chooseCondition(t.value)}
                    className={`flex flex-col items-center gap-0.5 px-2 py-2 rounded-xl text-[10px] font-bold border-2 transition ${formCondition === t.value ? `ring-2 ring-sky-500 ${t.bg} ${t.text} ${t.border}` : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100 hover:border-slate-300'}`}>
                    <span className="text-lg">{t.emoji}</span>
                    <span>{t.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">Collection Frequency *</label>
              <div className="grid grid-cols-4 gap-1.5">
                {FREQ_OPTIONS.map(f => (
                  <button key={f.value} type="button" onClick={() => setFrequencyAndMonths(f.value)}
                    className={`flex flex-col items-center px-2 py-1.5 rounded-xl text-[10px] font-bold border-2 transition ${formFrequency === f.value ? `ring-2 ring-sky-500 ${f.color}` : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100 hover:border-slate-300'}`}>
                    <span className="font-bold">{f.label}</span>
                    <span className="text-[8px] font-normal mt-0.5 opacity-70">{f.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-[11px] font-bold text-slate-600">Collection Months ({formMonths.length} selected)</label>
                <div className="flex gap-1.5">
                  <button type="button" onClick={() => setFormMonths([...BS_MONTHS])}
                    className="text-[10px] text-[#0284C7] font-bold hover:underline">All</button>
                  <button type="button" onClick={() => setFormMonths([])}
                    className="text-[10px] text-rose-500 font-bold hover:underline">None</button>
                </div>
              </div>
              <div className="grid grid-cols-6 gap-1">
                {BS_MONTHS.map(m => {
                  const sel = formMonths.includes(m);
                  return (
                    <button key={m} type="button" onClick={() => toggleMonth(m)}
                      className={`px-1.5 py-1 rounded-md text-[9px] font-bold border transition ${sel ? 'bg-sky-50 border-blue-400 text-[#075985] ring-1 ring-blue-200' : 'bg-slate-50 border-slate-200 text-slate-400 hover:bg-slate-100'}`}>
                      {sel ? '✓ ' : ''}{m}
                    </button>
                  );
                })}
              </div>
            </div>

            {!SERVICE_CONDITIONS.includes(formCondition) && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                  Amount for every class {editingHead ? <span className="text-slate-400 font-normal">(blank = keep existing class amounts)</span> : <span className="text-slate-400 font-normal">(optional)</span>}
                </label>
                <input type="number" min={0} value={formAmount} onChange={e => setFormAmount(e.target.value)}
                  placeholder="e.g. 1500" className={themeInputCls(THEMES.sky)} />
                <p className="text-[10px] text-slate-400 mt-1">
                  {currentYear ? `${currentYear.name} session ko sabai class ma yo head yo amount sanga automatic set huncha — Class Fee ma turant dekhincha.` : 'Academic year load bhayepachhi class haru ma automatic apply huncha.'}
                </p>
              </div>
            )}

            <div className="grid grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">Display Order</label>
                <input type="number" value={formOrder} onChange={e => setFormOrder(Number(e.target.value))} min={0}
                  className={themeInputCls(THEMES.sky)} />
              </div>
              <div className="flex items-end pb-0.5">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={formActive} onChange={e => setFormActive(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500/30" />
                  <span className="text-sm font-semibold text-slate-700">Active Status</span>
                </label>
              </div>
              <div className="flex justify-end">
                <label className="text-[11px] font-bold text-slate-600 mb-1.5">Status *</label>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <Modal theme={THEMES.sky} emoji="🗑️" title="Delete Fee Head?"
          subtitle={`This will permanently delete ${deleteTarget.name}`}
          onClose={() => setDeleteTarget(null)}
          footer={
            <div className="flex gap-2">
              <button onClick={() => setDeleteTarget(null)}
                className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-[11px] font-bold transition">
                Cancel
              </button>
              <button onClick={handleDelete} disabled={deleting}
                className="flex-1 py-2 bg-rose-500 hover:bg-rose-600 text-white rounded-xl text-[11px] font-bold transition disabled:opacity-50">
                {deleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          }>
          <div className="flex items-start gap-3 p-4 rounded-2xl bg-gradient-to-r from-rose-50 to-orange-50 border border-rose-100">
            <span className="text-xl">⚠️</span>
            <p className="text-sm text-rose-800">
              This action cannot be undone. Any fee structures linked to this head will be affected.
            </p>
          </div>
        </Modal>
      )}
    </div>
  );
}
