import React, { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { hostelApi, feeHeads, academicYears } from '../api';
import type {
  AcademicYear, HostelBuilding, HostelFeeSetup, FeeHead as FeeHeadType,
  PaginatedResponse, TransportFrequency,
} from '../types';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import DeleteConfirmModal from '../components/DeleteConfirmModal';
import {
  THEMES, type Theme, PageHeader, StatCard, Panel, SectionTitle, Th, Tr,
  Badge, LoadingState, EmptyState, RowActions, Modal, ModalFooter,
  AddButton, themeInputCls, NoticeBar,
} from '../components/CuteUI';
import { pickSessionWithData } from '../utils/sessionFallback';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

const ROOM_TYPES = ['Single', 'Shared', 'Dormitory'];

const FREQ_OPTIONS = [
  { value: 'monthly' as const, label: 'Monthly (12x)' },
  { value: 'quarterly' as const, label: 'Quarterly (4x)' },
  { value: 'half_yearly' as const, label: 'Half Yearly (2x)' },
  { value: 'annual' as const, label: 'Annual (1x)' },
];

/**
 * The components a school usually charges, and the finance fee head each one
 * posts to.
 *
 * Kept separate on purpose. One lump "Hostel Fee" makes a receipt unreadable and
 * leaves the school unable to say which part covers its own running costs - a
 * bed is capital, meals and laundry are operating. The fee head is matched by
 * code so a charge lands in the right ledger and the right income account.
 */
const COMPONENT_TEMPLATES = [
  { component: 'Accommodation', code: 'HACC', emoji: '🛏️', hint: 'The bed itself' },
  { component: 'Mess', code: 'HMES', emoji: '🍽️', hint: 'Meals' },
  { component: 'Laundry', code: 'HLAU', emoji: '🧺', hint: 'Laundry service' },
  { component: 'Electricity', code: 'HELE', emoji: '💡', hint: 'Electricity share' },
  { component: 'Maintenance', code: 'HMAI', emoji: '🔧', hint: 'Upkeep share' },
];

interface Form {
  building: number;
  room_type: string;
  component: string;
  amount: string;
  frequency: TransportFrequency;
  fee_head: number;
}

const EMPTY_FORM: Form = {
  building: 0, room_type: '', component: 'Accommodation', amount: '',
  frequency: 'monthly', fee_head: 0,
};

export default function HostelFeeSetupPage() {
  const { currentYear } = useActiveAcademicYear();
  const [rows, setRows] = useState<HostelFeeSetup[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [selectedYear, setSelectedYear] = useState<number | ''>('');
  const [autoPicked, setAutoPicked] = useState(false);
  const [yearNotice, setYearNotice] = useState('');
  const [buildings, setBuildings] = useState<HostelBuilding[]>([]);
  const [heads, setHeads] = useState<FeeHeadType[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState(0);
  const [form, setForm] = useState<Form>(EMPTY_FORM);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [creatingHeads, setCreatingHeads] = useState(false);

  useEffect(() => {
    academicYears.list().then(r => setYears(r.data.results || [])).catch(() => setYears([]));
    hostelApi.buildings.list({ is_active: true }).then(r => setBuildings(r.data.results || [])).catch(() => setBuildings([]));
    feeHeads.list({ page_size: 500 }).then((r: any) => setHeads(r.data.results || [])).catch(() => setHeads([]));
  }, []);

  // Rates are kept per session. Show the session that holds them when the
  // globally current one has none, rather than an empty "no rates" page.
  useEffect(() => {
    if (autoPicked || !years.length || !currentYear) return;
    setAutoPicked(true);
    pickSessionWithData(years, currentYear, async y =>
      (await hostelApi.feeSetups.list({ academic_year: y, page_size: 1 })).data.count || 0,
    'hostel rates').then(pick => {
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
      const res = await hostelApi.feeSetups.list({ academic_year: year, page_size: 200 });
      setRows(res.data.results || []);
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedYear) load(selectedYear);
  }, [selectedYear, load]);

  const setField = (key: keyof Form, value: any) => {
    setForm(f => ({ ...f, [key]: value }));
    setErrors(e => ({ ...e, [key]: '' }));
  };

  /**
   * Creates the finance fee heads a hostel component posts to.
   *
   * A component with no head behind it is skipped by billing - there would be
   * nowhere to post it - so setting up the rates and creating the heads together
   * saves the accountant a trip to another screen. Idempotent: an existing code
   * is left alone, so re-running never duplicates or renames anything.
   */
  const ensureFeeHeads = async (): Promise<Record<string, number>> => {
    const existing = new Map(heads.map(h => [h.code, h.id]));
    const created: Record<string, number> = {};

    for (const tpl of COMPONENT_TEMPLATES) {
      if (existing.has(tpl.code)) {
        created[tpl.component] = existing.get(tpl.code)!;
        continue;
      }
      const res = await feeHeads.create({
        name: `Hostel ${tpl.component}`,
        code: tpl.code,
        condition: 'monthly',
        frequency: 'monthly',
      } as any);
      created[tpl.component] = res.data.id;
      existing.set(tpl.code, res.data.id);
    }

    setHeads(h => [...h, ...COMPONENT_TEMPLATES
      .filter(t => !h.some(x => x.code === t.code))
      .map(t => ({
        id: created[t.component], name: `Hostel ${t.component}`, code: t.code,
        condition: 'monthly', frequency: 'monthly', is_active: true,
        collection_months: '', order: 90, fee_category: null, income_account: null,
        created_at: new Date().toISOString(),
      } as unknown as FeeHeadType))]);

    return created;
  };

  const openCreate = async () => {
    setForm({ ...EMPTY_FORM });
    setEditId(0); setErrors({}); setShowForm(true);
    // Creating the heads on first use removes the most common reason a component
    // silently fails to bill.
    const missing = COMPONENT_TEMPLATES.filter(t => !heads.some(h => h.code === t.code));
    if (missing.length) {
      setCreatingHeads(true);
      try {
        await ensureFeeHeads();
      } catch {
        toast.error('Could not create the finance fee heads — set the codes yourself');
      } finally {
        setCreatingHeads(false);
      }
    }
  };

  const openEdit = (row: HostelFeeSetup) => {
    setForm({
      building: row.building || 0,
      room_type: row.room_type || '',
      component: row.component,
      amount: String(row.amount),
      frequency: row.frequency,
      fee_head: row.fee_head || 0,
    });
    setEditId(row.id); setErrors({}); setShowForm(true);
  };

  const validate = (): boolean => {
    const e: Record<string, string> = {};
    if (!form.component.trim()) e.component = 'Name the component';
    if (form.amount === '' || Number(form.amount) < 0) e.amount = 'Enter an amount';
    // A room type without a hostel is ambiguous - whose dormitory? - so it is
    // refused here rather than quietly applying to all of them.
    if (form.room_type && !form.building) e.room_type = 'Choose the hostel this room type belongs to';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSave = async () => {
    if (!validate() || !selectedYear) return;
    setSaving(true);
    try {
      const payload = {
        academic_year: selectedYear,
        // Null building means the rate applies school-wide; a room type with no
        // building is ambiguous, so it is rejected below.
        building: form.building || null,
        room_type: form.room_type || '',
        component: form.component.trim(),
        amount: Number(form.amount),
        frequency: form.frequency,
        fee_head: form.fee_head || null,
      };

      if (editId) await hostelApi.feeSetups.update(editId, payload);
      else await hostelApi.feeSetups.create(payload);

      toast.success(editId ? 'Rate updated' : 'Rate added 🎉');
      setShowForm(false);
      load(selectedYear);
    } catch (err: any) {
      const data = err?.response?.data;
      if (data) {
        const apiErrors: Record<string, string> = {};
        Object.entries(data).forEach(([k, v]: any) => {
          apiErrors[k] = Array.isArray(v) ? v[0] : String(v);
        });
        setErrors(apiErrors);
      } else {
        toast.error('Could not save the rate');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || !selectedYear) return;
    setDeleting(true);
    try {
      await hostelApi.feeSetups.delete(deleteTarget.id);
      toast.success('Rate removed 🗑️');
      setDeleteTarget(null);
      load(selectedYear);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Could not remove the rate');
    } finally {
      setDeleting(false);
    }
  };

  const scopeLabel = (row: HostelFeeSetup) => {
    const parts: string[] = [];
    parts.push(row.building_name || 'Whole school');
    if (row.room_type) parts.push(row.room_type);
    return parts.join(' · ');
  };

  /**
   * The most specific rate that applies to each component, for one scope.
   *
   * A school-wide Accommodation rate is overridden by the Girls Hostel's own, and
   * a dormitory rate overrides the building's. The student pays the most specific
   * one that names their room, so this is what a bed in that room would cost.
   *
   * Keyed on the component too: the bed, the meals and the laundry are separate
   * charges for the same room, so dropping them into one row per scope would hide
   * all but one of them.
   */
  const effectiveRates = useMemo(() => {
    const out = new Map<string, HostelFeeSetup>();
    for (const r of rows) {
      const key = `${r.building || 0}|${r.room_type}|${r.component}`;
      const existing = out.get(key);
      // Most specific first: building+room type beats building-only.
      if (!existing || (existing.room_type === '' && r.room_type !== '')) {
        out.set(key, r);
      }
    }
    return [...out.values()].sort((a, b) =>
      scopeLabel(a).localeCompare(scopeLabel(b)) || a.component.localeCompare(b.component));
  }, [rows]);

  const yearlyTotal = useMemo(
    () => rows.reduce((sum, r) => sum + Number(r.amount) *
      (r.frequency === 'monthly' ? 12 : r.frequency === 'quarterly' ? 4 : r.frequency === 'half_yearly' ? 2 : 1), 0),
    [rows]);

  const yearName = selectedYear ? (years.find(y => y.id === selectedYear)?.name || '—') : '—';
  const missingHeads = rows.filter(r => !r.fee_head);

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={theme} emoji="💰" title="Hostel Fee Setup"
        subtitle="Charges for a resident, kept apart so the receipt shows a real breakdown 🏠"
        badge={{ emoji: '📆', value: yearName, label: 'Session' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
        <StatCard dense theme={theme} emoji="🏠" label="Hostels" value={buildings.length} tint="bg-sky-400" />
        <StatCard dense theme={theme} emoji="📋" label="Rates Set" value={rows.length} tint="bg-emerald-400" />
        <StatCard dense theme={theme} emoji="📦" label="Components" value={new Set(rows.map(r => r.component)).size} tint="bg-violet-400" />
        <StatCard dense theme={theme} emoji="📈" label="Rate Sum / Year"
          value={`Rs. ${yearlyTotal.toLocaleString()}`} tint="bg-amber-400"
          hint="all configured components, not collections" />
      </div>

      <Panel>
        <div className="p-4 flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="w-9 h-9 bg-gradient-to-br from-violet-100 to-indigo-100 text-violet-600 rounded-2xl flex items-center justify-center shrink-0">📆</span>
            <label className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">Academic Year</label>
            <select value={selectedYear} onChange={e => setSelectedYear(e.target.value ? Number(e.target.value) : 0)}
              className={inp}>
              <option value="">Select session</option>
              {years.map(y => <option key={y.id} value={y.id}>{y.name}{y.is_current ? ' (Current)' : ''}</option>)}
            </select>
          </div>
          <AddButton theme={theme} onClick={openCreate} label="Add Rate" />
        </div>
      </Panel>

      {yearNotice && <NoticeBar tone="sky" emoji="📆">{yearNotice}</NoticeBar>}

      {missingHeads.length > 0 && (
        <NoticeBar tone="amber" emoji="⚠️">
          {missingHeads.length} rate{missingHeads.length === 1 ? '' : 's'} have no finance fee head
          attached, so they will not appear on an invoice. Edit the rate and choose the head it
          posts to.
        </NoticeBar>
      )}

      {loading ? (
        <Panel><LoadingState theme={theme} label="Loading rates…" /></Panel>
      ) : rows.length === 0 ? (
        <Panel>
          <EmptyState theme={theme} emoji="💰" title="No hostel rates set yet"
            hint="Add what a resident is charged — the bed, the meals, laundry — and every resident in a matching room is billed for it."
            actionLabel="💰 Add Rate" onAction={openCreate} />
        </Panel>
      ) : (
        <Panel>
          <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60">
            <SectionTitle emoji="📋" title="Rates by scope"
              sub={`${rows.length} rate${rows.length === 1 ? '' : 's'} · a specific rate overrides a general one`} />
          </div>
          <div className="overflow-x-auto">
            <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Hostel Fee Setup</caption>
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  <Th>Applies to</Th><Th>Component</Th>
                  <Th>Posts to</Th>
                  <Th>Collected</Th>
                  <Th align="right">Amount</Th>
                  <Th align="right">Per Year</Th>
                  <Th align="right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {effectiveRates.map(r => (
                  <Tr key={r.id} theme={theme}>
                    <td className="px-3 py-2.5">
                      <span className="flex items-center gap-1.5">
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${r.building ? 'bg-violet-500' : 'bg-slate-300'}`} />
                        <span className="text-xs font-semibold text-slate-600">{scopeLabel(r)}</span>
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="text-xs font-bold text-slate-700">
                        {COMPONENT_TEMPLATES.find(t => t.component === r.component)?.emoji || '💵'} {r.component}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-500">
                      {r.fee_head_name
                        ? <Badge tone="emerald">{r.fee_head_name}</Badge>
                        : <span className="text-[10px] text-rose-600 font-bold">⚠️ not linked</span>}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-500">
                      {FREQ_OPTIONS.find(f => f.value === r.frequency)?.label || r.frequency}
                    </td>
                    <td className="px-3 py-2.5 text-right text-xs font-extrabold font-mono text-emerald-700">
                      Rs. {Number(r.amount).toLocaleString()}
                    </td>
                    <td className="px-3 py-2.5 text-right text-xs font-bold font-mono text-slate-600">
                      Rs. {(Number(r.amount) * (r.frequency === 'monthly' ? 12 : r.frequency === 'quarterly' ? 4 : r.frequency === 'half_yearly' ? 2 : 1)).toLocaleString()}
                    </td>
                    <td className="px-3 py-2.5">
                      <RowActions onEdit={() => openEdit(r)}
                        onDelete={() => setDeleteTarget({ id: r.id, name: `${scopeLabel(r)} — ${r.component}` })} />
                    </td>
                  </Tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {showForm && (
        <Modal emoji="💰" title={editId ? 'Edit Rate' : 'Add Hostel Rate'}
          subtitle="One component at a time — the bed, the meals, laundry, electricity"
          size="md" theme={theme} onClose={() => setShowForm(false)}
          footer={<ModalFooter onCancel={() => setShowForm(false)} onSubmit={handleSave}
            saving={saving} submitLabel={editId ? 'Save Rate' : 'Add Rate'} theme={theme} />}>
          <div className="space-y-3">
            <div>
              <label className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">Component</label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {COMPONENT_TEMPLATES.map(t => (
                  <button key={t.component} onClick={() => setField('component', t.component)}
                    title={t.hint}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-colors
                      ${form.component === t.component
                        ? 'bg-violet-500 text-white border-violet-500'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-violet-300 hover:bg-violet-50'}`}>
                    {t.emoji} {t.component}
                  </button>
                ))}
              </div>
              <input type="text" className={`${inp} ${errors.component ? 'border-rose-300' : ''}`}
                value={form.component} onChange={e => setField('component', e.target.value)}
                placeholder="e.g. Accommodation" />
              {errors.component && <p className="text-[10px] text-rose-500 mt-1 font-semibold">⚠️ {errors.component}</p>}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">Applies to</label>
                <select className={inp} value={form.building || 0}
                  onChange={e => setField('building', Number(e.target.value))}>
                  <option value={0}>Whole school</option>
                  {buildings.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </div>
              <div>
                <label className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">Room type</label>
              <select className={`${inp} ${errors.room_type ? 'border-rose-300' : ''}`} value={form.room_type}
                onChange={e => setField('room_type', e.target.value)}>
                <option value="">Any room type</option>
                {ROOM_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
              {errors.room_type
                ? <p className="text-[10px] text-rose-500 mt-1 font-semibold">⚠️ {errors.room_type}</p>
                : <p className="text-[10px] text-slate-400 mt-1">A dormitory can cost less than a single</p>}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">Amount (Rs.)</label>
                <input type="number" min={0} className={`${inp} ${errors.amount ? 'border-rose-300' : ''}`}
                  value={form.amount} onChange={e => setField('amount', e.target.value)} placeholder="5000" />
                {errors.amount && <p className="text-[10px] text-rose-500 mt-1 font-semibold">⚠️ {errors.amount}</p>}
              </div>
              <div>
                <label className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">Collected</label>
                <select className={inp} value={form.frequency}
                  onChange={e => setField('frequency', e.target.value as TransportFrequency)}>
                  {FREQ_OPTIONS.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
                </select>
              </div>
            </div>

            <div>
              <label className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">
                Posts to fee head
              </label>
              <select className={inp} value={form.fee_head || 0}
                onChange={e => setField('fee_head', Number(e.target.value))}>
                <option value={0}>Not linked — will not be billed</option>
                {heads.map(h => <option key={h.id} value={h.id}>{h.name} ({h.code})</option>)}
              </select>
              <p className="text-[10px] text-slate-400 mt-1">
                This decides where the money is recorded. A rate with no head is skipped by billing.
                {creatingHeads && ' Creating the standard heads…'}
              </p>
            </div>

            <NoticeBar tone="sky" emoji="ℹ️">
              A more specific rate wins: a dormitory rate overrides the hostel's rate, which
              overrides the school-wide rate. So you can set one default and adjust only where
              it differs.
            </NoticeBar>
          </div>
        </Modal>
      )}

      <DeleteConfirmModal open={!!deleteTarget} name={deleteTarget?.name || ''} label="rate"
        deleting={deleting} onConfirm={handleDelete} onCancel={() => setDeleteTarget(null)} />
    </div>
  );
}
