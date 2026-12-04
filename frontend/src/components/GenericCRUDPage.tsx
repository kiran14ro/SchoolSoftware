import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import SearchableSelect from './SearchableSelect';
import NepaliDateField from './NepaliDateField';
import DeleteConfirmModal from './DeleteConfirmModal';
import api from '../api/client';
import { apiError } from '../utils/apiError';
import { adToBs, bsToAd } from '../utils/nepaliDate';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import {
  THEMES, type Theme, PageHeader, StatCard, Panel, SectionTitle, Th, Tr,
  SearchInput, EmptyState, LoadingState, Badge, AddButton, RowActions, Field,
  ToggleRow, Modal, ModalFooter, themeInputCls,
} from './CuteUI';

export interface FieldConfig {
  name: string;
  label: string;
  type: 'text' | 'password' | 'number' | 'email' | 'textarea' | 'dropdown' | 'date' | 'nepali-date' | 'checkbox' | 'search-dropdown';
  required?: boolean;
  placeholder?: string;
  options?: { label: string; value: string | number }[];
  apiOptions?: { endpoint: string; labelField: string; valueField: string };
  min?: number;
  max?: number;
  step?: number;
  prefix?: string;
  suffix?: string;
  cols?: number;
  readOnly?: boolean;
  defaultValue?: any;
  adField?: string;
}

export interface ColumnConfig {
  key: string;
  label: string;
  type?: 'text' | 'currency' | 'badge' | 'date' | 'nepali-date' | 'status' | 'number';
  badgeColors?: Record<string, string>;
  render?: (value: any, row: any) => React.ReactNode;
  align?: 'left' | 'center' | 'right';
}

export interface PageConfig {
  title: string;
  subtitle: string;
  endpoint: string;
  fields: FieldConfig[];
  columns: ColumnConfig[];
  summaryCards?: { label: string; value: string | number; color?: string; icon?: string }[];
  searchFields?: string[];
  filters?: FieldConfig[];
  gradient?: string;
  icon?: string;
  accentColor?: string;
  cute?: boolean;
  /** Overrides the toolbar/empty-state Add button (e.g. a page's batch form). */
  addLabel?: string;
  onAdd?: () => void;
  /** Catalogues mixing percentages and fixed amounts have no meaningful sum. */
  cuteHideTotal?: boolean;
  /** Opt-in scoped skin class (e.g. salary-setup-page) — never applied globally. */
  className?: string;
  /** Currency totals shown above the table, computed from the visible rows. */
  tableTotals?: { label: string; key: string; icon?: string }[];
  /** Extra buttons supplied by a dedicated wrapper page (e.g. Salary Setup). */
  toolbarExtra?: React.ReactNode;
  /** Show row checkboxes and a bulk-delete bar. */
  selectable?: boolean;
  bulkDelete?: (ids: number[]) => Promise<unknown>;
  bulkLabel?: string;
  /** Bump this to ask the list to refetch after an out-of-band action. */
  refreshToken?: number;
  /** Observe the rows/filters from a wrapper without a second API request. */
  onData?: (rows: any[]) => void;
  onFilterChange?: (values: Record<string, any>) => void;
  defaultParams?: Record<string, any>;
  readOnly?: boolean;
  /** Some report endpoints wrap rows in a named key (e.g. { accounts: [...] }). */
  responseKey?: string;
  /** One object (settings/profile), not a list: GET once, PATCH on save. */
  singleRecord?: boolean;
  /** Final form -> API payload mapping, for endpoints with a different contract. */
  buildPayload?: (form: Record<string, any>) => Record<string, any>;
  /** Override the write URL/method (e.g. a dedicated change-password action). */
  saveEndpoint?: string;
  saveEndpointBuilder?: (form: Record<string, any>) => string;
  saveMethod?: 'post' | 'patch' | 'put';
  /** Action pages (e.g. change password) have nothing to list on mount. */
  skipFetch?: boolean;
  /** Hide row edit/delete when the backend contract needs a dedicated flow. */
  noEdit?: boolean;
  noDelete?: boolean;
  /** Optional per-row print action (used by read-only print report pages). */
  onPrint?: (row: any) => void;
  /** Optional toolbar action that prints the whole (filtered) report. */
  onPrintAll?: (rows: any[]) => void;
  /** Small ribbon caption when `cute` is enabled. */
  cuteLabel?: string;
  /** Field name whose numeric value should be summed in the cute ribbon. */
  cuteTotalKey?: string;
}

const TINTS = ['bg-sky-400', 'bg-emerald-400', 'bg-amber-400', 'bg-violet-400', 'bg-rose-400', 'bg-indigo-400'];

// Playful category chips for the shared datatable design (add-expense look).
// Tailwind sees each complete class string here, so the gradients are compiled.
const CUTE_CATEGORY: Record<string, { emoji: string; cls: string }> = {
  Salary: { emoji: '💼', cls: 'from-sky-100 to-blue-100 text-sky-700' },
  Stationery: { emoji: '✏️', cls: 'from-violet-100 to-fuchsia-100 text-violet-700' },
  Maintenance: { emoji: '🛠️', cls: 'from-rose-100 to-orange-100 text-rose-700' },
  Electricity: { emoji: '💡', cls: 'from-amber-100 to-yellow-100 text-amber-700' },
  Transport: { emoji: '🚌', cls: 'from-emerald-100 to-teal-100 text-emerald-700' },
  Event: { emoji: '🎉', cls: 'from-pink-100 to-rose-100 text-pink-700' },
  Furniture: { emoji: '🪑', cls: 'from-cyan-100 to-sky-100 text-cyan-700' },
  Other: { emoji: '🧺', cls: 'from-slate-100 to-slate-200 text-slate-600' },
};
const cuteCategory = (val: any) => CUTE_CATEGORY[String(val)] || { emoji: '✨', cls: 'from-slate-100 to-slate-200 text-slate-600' };

// Deduction categories are lowercase HR enum values, distinct from expense
// categories. Keep their chips readable in the same playful table style.
const CUTE_DEDUCTION_CATEGORY: Record<string, { emoji: string; cls: string }> = {
  absent: { emoji: '🕳️', cls: 'from-rose-100 to-orange-100 text-rose-700' },
  fine: { emoji: '⚠️', cls: 'from-amber-100 to-orange-100 text-amber-700' },
  insurance: { emoji: '🛡️', cls: 'from-sky-100 to-indigo-100 text-sky-700' },
  late: { emoji: '⏰', cls: 'from-amber-100 to-yellow-100 text-amber-700' },
  loan_installment: { emoji: '💳', cls: 'from-violet-100 to-fuchsia-100 text-violet-700' },
  manual: { emoji: '✍️', cls: 'from-slate-100 to-slate-200 text-slate-600' },
  other: { emoji: '🧺', cls: 'from-slate-100 to-slate-200 text-slate-600' },
  salary_advance: { emoji: '⏩', cls: 'from-emerald-100 to-teal-100 text-emerald-700' },
  statutory: { emoji: '⚖️', cls: 'from-indigo-100 to-violet-100 text-indigo-700' },
  unpaid_leave: { emoji: '🏖️', cls: 'from-cyan-100 to-sky-100 text-cyan-700' },
  welfare: { emoji: '🎁', cls: 'from-pink-100 to-rose-100 text-pink-700' },
};
const cuteDeductionCategory = (val: any) => CUTE_DEDUCTION_CATEGORY[String(val)] || { emoji: '🧾', cls: 'from-slate-100 to-slate-200 text-slate-600' };
const cuteModeEmoji = (val: any) => {
  const v = String(val || '').toLowerCase();
  if (v.includes('bank') || v.includes('cheque') || v.includes('esewa') || v.includes('khalti') || v.includes('ime') || v.includes('connect')) return '🏦';
  return '💵';
};

// Pagination metadata is not a report metric. Showing `next` / `previous` as
// summary cards produced meaningless "—" tiles on every list page.
const NON_SUMMARY_KEYS = new Set(['count', 'next', 'previous', 'results']);

// API responses are not uniformly arrays: list endpoints return { results: [] },
// reports return { accounts: [...] }, and some summary endpoints return a flat
// object of scalars. Always hand the table an array so `data.filter` cannot
// throw and blank the whole app.
function normalizeRows(payload: any, key?: string): any[] {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== 'object') return [];
  if (key && Array.isArray(payload[key])) return payload[key];
  if (Array.isArray(payload.results)) return payload.results;
  return [];
}

function summaryFrom(payload: any): { label: string; value: any }[] {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return [];
  return Object.entries(payload)
    .filter(([k, v]) => !NON_SUMMARY_KEYS.has(k) && (v === null || v === undefined || typeof v !== 'object'))
    .map(([k, v]) => ({
      label: k.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
      value: v === null || v === undefined ? '—' : v,
    }));
}

export default function GenericCRUDPage({ config }: { config: PageConfig }) {
  const theme: Theme = THEMES.sky;
  const inp = themeInputCls(theme);

  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState<Record<string, any>>({});
  const [selected, setSelected] = useState<number[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [filterValues, setFilterValues] = useState<Record<string, any>>(() => (config.defaultParams ? { ...config.defaultParams } : {}));
  const [apiOptions, setApiOptions] = useState<Record<string, any[]>>({});
  const [summary, setSummary] = useState<{ label: string; value: any }[]>([]);
  const readOnly = config.readOnly === true;
  const hasRowActions = !readOnly || typeof config.onPrint === 'function';
  const icon = config.icon || '📋';
  const { currentYear } = useActiveAcademicYear();
  // Refs keep observer callbacks fresh without making the fetch callback (and
  // therefore every page load) depend on a wrapper's inline function identity.
  const onDataRef = React.useRef(config.onData);
  onDataRef.current = config.onData;
  const onFilterRef = React.useRef(config.onFilterChange);
  onFilterRef.current = config.onFilterChange;

  // Any page with an Academic Year field/filter starts on the session that is
  // actually running (AcademicYear.is_current), not "All". Configs may still
  // override it explicitly via defaultParams / field.defaultValue.
  const yearControls = [...(config.fields || []), ...(config.filters || [])];
  const autoYearId = yearControls.some(f => f.name === 'academic_year')
    && config.defaultParams?.academic_year === undefined
    ? currentYear?.id
    : undefined;
  useEffect(() => {
    if (!autoYearId) return;
    setFilterValues(prev => (prev.academic_year ? prev : { ...prev, academic_year: autoYearId }));
  }, [autoYearId]);

  useEffect(() => { onFilterRef.current?.(filterValues); }, [filterValues]);

  // ONE fetch path: previously an effect and fetchData() both hit the same
  // endpoint on every page load, doubling network work and flashing toasts
  // twice on failure.
  const fetchData = React.useCallback(async () => {
    const params: Record<string, any> = { page_size: 1000, ...(config.defaultParams || {}) };
    // An explicit empty filter must be able to clear a page's default scope;
    // otherwise "All" is a no-op wherever a scoped page exposes filters.
    Object.entries(filterValues).forEach(([k, v]) => {
      if (v === '' || v === null || v === undefined) delete params[k];
      else params[k] = v;
    });
    setLoading(true);
    try {
      const res = await api.get(config.endpoint, { params });
      // Single-record endpoints return the object directly, not { results: [] }.
      const rows = config.singleRecord ? [res.data] : normalizeRows(res.data, config.responseKey);
      setData(rows);
      onDataRef.current?.(rows);
      // A selection from another session/filter must not survive into this one.
      setSelected(prev => prev.filter(id => rows.some((r: any) => r.id === id)));
      setSummary(summaryFrom(res.data));
    } catch (err: any) {
      if (err?.response?.status !== 401) toast.error(apiError(err, 'Failed to load data'));
    } finally {
      setLoading(false);
    }
  }, [config.endpoint, config.responseKey, config.singleRecord, config.defaultParams, config.refreshToken, filterValues]);

  useEffect(() => { if (!config.skipFetch) fetchData(); }, [fetchData, config.skipFetch]);

  useEffect(() => {
    // Reports keep their dropdown sources in `filters`, forms in `fields`.
    // Load from both so Academic Year / Class filters are never empty.
    const sources = [...(config.fields || []), ...(config.filters || [])];
    // A field and a filter can point at the same dropdown (Salary Setup has
    // both for Academic Year). Load each source once per effect run.
    const seen = new Set<string>();
    sources.forEach(f => {
      if (f.apiOptions && !seen.has(f.name) && !apiOptions[f.name]) {
        seen.add(f.name);
        api.get(f.apiOptions.endpoint).then(res => {
          const items = normalizeRows(res.data);
          setApiOptions(prev => ({
            ...prev,
            [f.name]: items.map((i: any) => ({ label: i[f.apiOptions!.labelField], value: i[f.apiOptions!.valueField] }))
          }));
        }).catch(() => {});
      }
    });
  }, [config.fields, config.filters]);

  const initForm = () => {
    const f: Record<string, any> = {};
    config.fields.forEach(field => {
      // A new row should belong to the session the user is currently viewing,
      // not silently fall back to the globally active one.
      f[field.name] = field.defaultValue ?? (
        field.type === 'checkbox' ? false
          : field.name === 'academic_year' ? (filterValues.academic_year || autoYearId || '') : ''
      );
    });
    setForm(f);
  };

  const openAdd = () => { initForm(); setEditing(null); setShowForm(true); };
  const openEdit = (row: any) => {
    const next: Record<string, any> = { ...row };
    // NepaliDateField expects a BS string. Rows carry AD in `date`; hydrate
    // the BS field from `date_bs` (or convert) so editing doesn't submit a BS
    // year into the AD column.
    config.fields.filter(f => f.type === 'nepali-date' && f.adField).forEach(f => {
      // Two shapes exist in configs:
      //   { name: 'date',    adField: 'date' } -> BS lives in `date_bs`, AD in `date`
      //   { name: 'date_bs', adField: 'date' } -> BS lives in `date_bs`, AD in `date`
      // In both cases the BS key is `date_bs`; the old /^1[0-9]{3}-/ regex never
      // matched real AD (20xx) or BS (20xx) strings, so edits kept raw AD dates.
      const bsKey = f.name.endsWith('_bs') ? f.name : `${f.name}_bs`;
      const adKey = (f.adField || f.name) as string;
      const storedBs = row[bsKey] || row[f.name] || '';
      const adValue = row[adKey] || '';
      const bs = storedBs || (adValue ? adToBs(String(adValue).slice(0, 10)) : '');
      next[bsKey] = bs;
      if (bsKey === f.name) next[f.name] = bs;
      // Keep the AD field as AD — NepaliDateField reads the BS key first, and
      // submitting a BS string into the AD column is what broke saves earlier.
      if (adKey === f.name && bsKey !== f.name) next[adKey] = adValue;
    });
    setForm(next); setEditing(row); setShowForm(true);
  };

  const handleSubmit = async () => {
    if (saving) return;
    const required = config.fields.filter(f => f.required);
    for (const f of required) {
      if (form[f.name] === '' || form[f.name] === undefined || form[f.name] === null) {
        toast.error(`${f.label} is required`); return;
      }
    }
    // Catch range errors locally instead of letting the backend return a 400
    // (e.g. expense amount 0, which DRF rejects but the generic form allowed).
    for (const f of config.fields) {
      const v = form[f.name];
      if (v === '' || v === undefined || v === null) continue;
      if (f.type === 'number' && !Number.isFinite(Number(v))) { toast.error(`${f.label} must be a number`); return; }
      if (f.min !== undefined && Number(v) < f.min) { toast.error(`${f.label} must be at least ${f.min}`); return; }
      if (f.max !== undefined && Number(v) > f.max) { toast.error(`${f.label} must be at most ${f.max}`); return; }
    }
    setSaving(true);
    try {
      const payload: Record<string, any> = { ...form };
      // Untouched checkboxes start as '' — DRF BooleanField rejects that.
      config.fields.filter(f => f.type === 'checkbox').forEach(f => {
        payload[f.name] = !!payload[f.name];
      });
      // Number inputs keep the raw string while typing so a decimal point is
      // not swallowed on every keystroke (777.25 used to become 77725).
      // Coerce to a real number only when the form is submitted to the API.
      config.fields.filter(f => f.type === 'number').forEach(f => {
        const v = payload[f.name];
        if (v !== '' && v !== null && v !== undefined) payload[f.name] = Number(v);
      });
      const finalPayload = config.buildPayload ? config.buildPayload(payload) : payload;
      const method = config.saveMethod || (config.singleRecord || editing ? 'patch' : 'post');
      let url = config.saveEndpointBuilder
        ? config.saveEndpointBuilder(payload)
        : config.saveEndpoint || config.endpoint;
      if (!config.saveEndpointBuilder && !config.saveEndpoint && !config.singleRecord && editing) url = `${url}${editing.id}/`;
      await api.request({ method, url: url.endsWith('/') ? url : `${url}/`, data: finalPayload });
      toast.success(config.singleRecord ? 'Saved successfully'
        : editing ? 'Updated successfully' : 'Created successfully');
      setShowForm(false);
      if (!config.skipFetch) fetchData();
    } catch (err: any) {
      toast.error(apiError(err));
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteId || deleting) return;
    setDeleting(true);
    try { await api.delete(`${config.endpoint}${deleteId}/`); toast.success('Deleted'); setDeleteId(null); fetchData(); }
    catch (err: any) { toast.error(apiError(err, 'Delete failed')); }
    finally { setDeleting(false); }
  };

  const handleBulkDelete = async () => {
    if (!config.bulkDelete || !selected.length || bulkBusy) return;
    setBulkBusy(true);
    try {
      await config.bulkDelete(selected);
      toast.success(`Deleted ${selected.length} ${config.bulkLabel || 'record'}${selected.length === 1 ? '' : 's'}`);
      setSelected([]);
      fetchData();
    } catch (err: any) {
      toast.error(apiError(err, 'Bulk delete failed'));
    } finally { setBulkBusy(false); }
  };

  const filtered = data.filter(row => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (config.searchFields || config.columns.slice(0, 3).map(c => c.key)).some(k => String(row[k] || '').toLowerCase().includes(q));
  });
  // Count only visible rows, otherwise a selection made before searching can
  // make "select all" look ticked for a completely different set of rows.
  const selectedVisible = filtered.filter(row => selected.includes(row.id)).length;

  // Every generic datatable shares the playful design from /finance/add-expense.
  // A config can still opt out with `cute: false` (e.g. a dense print layout).
  const cute = config.cute !== false;
  // Sum whichever column the page actually renders as money. Deduction rules
  // use `default_amount`, expenses use `amount` — hardcoding either would show
  // a misleading Rs. 0.00 on the other page. Pages without a money column hide
  // the ribbon total entirely rather than showing a fake Rs. 0.00.
  const currencyColumn = config.columns.find(c => c.type === 'currency');
  const showCuteTotal = !config.cuteHideTotal && !!currencyColumn;
  const cuteTotalKey = config.cuteTotalKey || currencyColumn?.key || 'amount';
  const cuteTotal = filtered.reduce((sum, row) => sum + Number(row[cuteTotalKey] || 0), 0);
  const tableTotals = (config.tableTotals || []).map(t => ({
    ...t,
    value: filtered.reduce((sum, row) => sum + Number(row[t.key] || 0), 0),
  }));

  // A page's defaultParams (e.g. category=Maintenance on Recurring Expenses)
  // are a fixed scope, not user filters. Don't offer a Clear button that can't
  // actually clear them; Clear restores the page's default scope instead.
  const defaultParams = config.defaultParams || {};
  const hasFilterOverrides = Object.entries(filterValues).some(([k, v]) => v && defaultParams[k] !== v)
    || Object.keys(defaultParams).some(k => !filterValues[k]);

  const badgeTone = (val: string) => {
    const v = String(val || '').toLowerCase();
    if (['active', 'paid', 'completed', 'approved', 'yes', 'true', 'success', 'published', 'posted'].includes(v)) return 'emerald';
    if (['inactive', 'pending', 'partial', 'draft', 'open', 'processing'].includes(v)) return 'amber';
    if (['cancelled', 'failed', 'rejected', 'overdue', 'unpaid', 'void', 'deleted'].includes(v)) return 'rose';
    if (['global', 'bank', 'transfer'].includes(v)) return 'indigo';
    if (['cash', 'local'].includes(v)) return 'sky';
    return 'slate';
  };

  const firstCol = config.columns[0];

  return (
    <div className={`animate-fadeIn space-y-3.5 ${cute ? 'expense-cute-page' : ''} ${config.className || ''}`}>
      {/* ==================== HEADER ==================== */}
      <PageHeader dense theme={theme} emoji={icon} title={config.title} subtitle={config.subtitle}
        badge={config.summaryCards?.[0]
          ? { emoji: config.summaryCards[0].icon || '📊', value: config.summaryCards[0].value, label: config.summaryCards[0].label }
          : { emoji: '📄', value: loading ? '—' : data.length, label: 'Records' }} />

      {/* ==================== SUMMARY CARDS ==================== */}
      {config.summaryCards && config.summaryCards.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {config.summaryCards.map((card, i) => (
            <StatCard key={i} dense theme={theme} emoji={card.icon || '📊'} label={card.label}
              value={card.value} tint={TINTS[i % TINTS.length]} />
          ))}
        </div>
      )}

      {config.title === 'Daily Collection Report' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
          <StatCard dense theme={theme} emoji="🧾" label="Receipts" value={filtered.length} tint="bg-sky-400" />
          <StatCard dense theme={theme} emoji="💰" label="Total Collected" value={`Rs. ${filtered.reduce((s, r) => s + Number(r.amount || 0), 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`} tint="bg-emerald-400" />
          <StatCard dense theme={theme} emoji="💵" label="Cash" value={`Rs. ${filtered.filter(r => r.payment_mode === 'cash').reduce((s, r) => s + Number(r.amount || 0), 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`} tint="bg-amber-400" />
          <StatCard dense theme={theme} emoji="🏦" label="Non-Cash" value={`Rs. ${filtered.filter(r => r.payment_mode !== 'cash').reduce((s, r) => s + Number(r.amount || 0), 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`} tint="bg-violet-400" />
        </div>
      )}

      {/* Summary-only report endpoints (profit & loss, balance sheet) have no
          rows at all. Show their totals instead of an empty, broken table. */}
      {summary.length > 0 && !config.summaryCards?.length && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
          {summary.map((s, i) => (
            <StatCard key={s.label} dense theme={theme} emoji="📊" label={s.label}
              value={s.value} tint={TINTS[i % TINTS.length]} />
          ))}
        </div>
      )}

      {/* ==================== FILTERS ==================== */}
      {config.filters && config.filters.length > 0 && (
        <Panel className="p-3.5">
          <div className="flex flex-wrap items-end gap-3">
            {config.filters.map(f => (
              <div key={f.name} className="w-full sm:w-auto sm:min-w-[170px]">
                <Field label={f.label}>
                  {f.type === 'search-dropdown' ? (
                    <SearchableSelect
                      value={filterValues[f.name] || ''}
                      onChange={(v: any) => setFilterValues(p => ({ ...p, [f.name]: v }))}
                      options={apiOptions[f.name] || f.options || []}
                      placeholder={`Select ${f.label}`}
                    />
                  ) : f.type === 'dropdown' ? (
                    <select value={filterValues[f.name] || ''} onChange={e => setFilterValues(p => ({ ...p, [f.name]: e.target.value }))}
                      className={inp}>
                      <option value="">All</option>
                      {(f.options || []).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  ) : f.type === 'nepali-date' || f.type === 'date' ? (
                    <NepaliDateField value={filterValues[f.name] || ''} onChange={(v: any) => setFilterValues(p => ({ ...p, [f.name]: v }))} />
                  ) : (
                    <input type="text" value={filterValues[f.name] || ''}
                      onChange={e => setFilterValues(p => ({ ...p, [f.name]: e.target.value }))}
                      className={inp} placeholder={f.placeholder} />
                  )}
                </Field>
              </div>
            ))}
            {hasFilterOverrides && (
              <button onClick={() => setFilterValues({ ...defaultParams })}
                className="px-3.5 py-2 rounded-full bg-white text-slate-500 text-xs font-bold border border-slate-100 hover:bg-slate-50 hover:text-slate-700 transition-all">
                🧹 Clear
              </button>
            )}
          </div>
        </Panel>
      )}

      {/* ==================== TOOLBAR ==================== */}
      <SectionTitle emoji="📄" title={config.title}
        sub={`Showing ${filtered.length} of ${data.length} record${data.length === 1 ? '' : 's'}`}
        right={
          <div className="flex items-center gap-2 flex-wrap">
            {config.toolbarExtra}
            {config.selectable && typeof config.bulkDelete === 'function' && (
              <button type="button" onClick={handleBulkDelete} disabled={!selected.length || bulkBusy}
                title={selected.length ? `Delete ${selected.length} selected ${config.bulkLabel || 'records'}`
                  : 'Tick the row checkboxes first'}
                className={`px-3.5 py-2 rounded-full text-xs font-bold shadow-sm whitespace-nowrap transition-all ${
                  selected.length
                    ? 'bg-gradient-to-r from-rose-500 to-orange-500 text-white hover:-translate-y-0.5'
                    : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                }`}>
                🗑️ Bulk delete{selected.length ? ` (${selected.length})` : ''}
              </button>
            )}
            {typeof config.onPrintAll === 'function' && (
              <button type="button" onClick={() => config.onPrintAll!(filtered)}
                className="px-3.5 py-2 rounded-full bg-sky-500 text-white text-xs font-bold shadow-sm hover:bg-sky-600 transition-colors whitespace-nowrap">
                🖨️ Print All
              </button>
            )}
            <SearchInput value={search} onChange={setSearch} placeholder={`Search ${config.title.toLowerCase()}…`} />
            {!readOnly && <AddButton theme={theme} onClick={config.onAdd || openAdd} label={config.addLabel || 'Add New'} />}
          </div>
        } />

      {/* Opt-in bulk bar. It only appears after a real selection, so ordinary
          CRUD pages keep their original toolbar untouched. */}
      {config.selectable && selected.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-100 bg-gradient-to-r from-rose-50 to-orange-50 px-4 py-2.5">
          <p className="text-xs font-extrabold text-rose-700">
            {selected.length} {config.bulkLabel || 'record'}{selected.length === 1 ? '' : 's'} selected
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setSelected([])}
              className="rounded-full border border-rose-200 bg-white px-3 py-1.5 text-[11px] font-bold text-rose-600 transition-colors hover:bg-rose-50">
              Clear selection
            </button>
            {typeof config.bulkDelete === 'function' && (
              <button type="button" onClick={handleBulkDelete} disabled={bulkBusy}
                className="rounded-full bg-gradient-to-r from-rose-500 to-orange-500 px-3.5 py-1.5 text-[11px] font-extrabold text-white shadow-sm transition-all hover:-translate-y-0.5 disabled:opacity-50">
                {bulkBusy ? 'Deleting…' : `🗑️ Delete ${selected.length}`}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Opt-in money strip for payroll-style tables. Uses the same filtered
          rows as the table, so search results and totals never disagree. */}
      {tableTotals.length > 0 && !loading && filtered.length > 0 && (
        <div className="table-totals grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {tableTotals.map((t, i) => (
            <div key={t.key} className={`table-total-item table-total-${i + 1} rounded-2xl px-3.5 py-2.5`}>
              <p className="table-total-label text-[10px] font-extrabold uppercase tracking-wider">
                <span className="mr-1.5">{t.icon || '📊'}</span>{t.label}
              </p>
              <p className="table-total-value font-mono text-sm font-extrabold">
                Rs. {t.value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* ==================== TABLE ==================== */}
      <Panel className={cute ? 'cute-panel' : undefined}>
        {cute && !loading && filtered.length > 0 && (
          <div className="cute-ribbon flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <div className="flex items-center gap-3">
              <span className="text-3xl drop-shadow-sm">{config.icon || '🍰'}</span>
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-rose-400">{config.cuteLabel || config.title}</p>
                <p className="text-sm font-bold text-slate-700">
                  {filtered.length} cute little {filtered.length === 1 ? 'entry' : 'entries'}
                  {search && <span className="ml-1 text-xs font-medium text-slate-400">· searching “{search}”</span>}
                </p>
              </div>
            </div>
            {showCuteTotal && (
              <div className="cute-total rounded-2xl px-4 py-2">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-rose-400">Total shown</span>
                <span className="ml-2 font-mono text-sm font-extrabold text-rose-600">
                  Rs. {cuteTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            )}
          </div>
        )}
        {loading ? (
          <LoadingState theme={theme} label="Loading data…" />
        ) : filtered.length === 0 ? (
          <EmptyState theme={theme} emoji={search ? '🔍' : '🫧'}
            title={search ? 'No matching records' : 'No records found'}
            hint={search
              ? 'Try a different search term or clear the filters.'
              : readOnly
                ? 'Records appear here automatically when entries are created elsewhere.'
                : 'Click "Add New" to create your first entry.'}
            actionLabel={!readOnly && !search ? 'Add New' : undefined}
            onAction={!readOnly && !search ? (config.onAdd || openAdd) : undefined} />
        ) : (
          <div className={cute ? 'cute-table-wrap overflow-x-auto px-3 pb-4' : 'overflow-x-auto'}>
            <table className={cute ? 'cute-table w-full text-sm' : 'w-full text-sm'}>
              <thead className={cute ? 'cute-thead' : 'border-b border-slate-100 bg-slate-50/60'}>
                <tr>
                  {config.selectable && (
                    <Th className={cute ? 'w-10 text-center text-rose-400' : 'w-10 text-center'}>
                      <input type="checkbox" aria-label="Select all rows" className="accent-rose-500"
                        checked={filtered.length > 0 && selectedVisible === filtered.length}
                        onChange={e => {
                          const visibleIds = filtered.map((r: any) => r.id).filter((id: any) => id !== undefined);
                          setSelected(prev => e.target.checked
                            ? Array.from(new Set([...prev, ...visibleIds]))
                            : prev.filter(id => !visibleIds.includes(id)));
                        }} />
                    </Th>
                  )}
                  <Th className={cute ? 'w-14 text-center text-rose-400' : 'w-12'}>#</Th>
                  {config.columns.map(col => (
                    <Th key={col.key} align={col.align === 'right' ? 'right' : col.align === 'center' ? 'left' : 'left'}>
                      {col.label}
                    </Th>
                  ))}
                  {hasRowActions && <Th align="right" className={cute ? 'pr-5 text-rose-400' : ''}>Actions</Th>}
                </tr>
              </thead>
              <tbody>
                {filtered.map((row, idx) => (
                  <Tr key={row.id || idx} theme={theme}>
                    {config.selectable && (
                      <td className={cute ? 'pl-4 pr-1 py-3 text-center' : 'px-3 py-2.5 text-center'}>
                        <input type="checkbox" className="accent-rose-500"
                          aria-label={`Select ${row.employee_name || row.name || row.id}`}
                          checked={selected.includes(row.id)}
                          onChange={e => setSelected(prev => e.target.checked
                            ? [...prev, row.id]
                            : prev.filter(id => id !== row.id))} />
                      </td>
                    )}
                    <td className={cute ? 'pl-4 pr-1 py-3 text-center' : 'px-3 py-2.5 text-xs text-slate-400'}>
                      {cute
                        ? <span className="cute-index inline-flex h-8 w-8 items-center justify-center rounded-full text-[11px] font-extrabold text-rose-600 shadow-sm">{idx + 1}</span>
                        : idx + 1}
                    </td>
                    {config.columns.map((col, ci) => {
                      const val = row[col.key];
                      if (col.render) {
                        const rendered = col.render(val, row);
                        return cute
                          ? <td key={col.key} className="px-3 py-3"><span className="cute-soft inline-flex items-center rounded-xl px-2.5 py-1 text-[11px] font-bold text-slate-600 shadow-sm">{rendered}</span></td>
                          : <td key={col.key} className="px-3 py-2.5">{rendered}</td>;
                      }
                      const isDateCol = col.type === 'date' || col.type === 'nepali-date' || col.key === 'date_bs' || col.key.endsWith('_bs');

                      if (ci === 0 && !col.type && !isDateCol) {
                        if (cute) {
                          const meta = row.category !== undefined
                            ? cuteDeductionCategory(row.category)
                            : cuteCategory(val);
                          return (
                            <td key={col.key} className="pl-4 pr-2 py-3">
                              <div className="flex items-center gap-2.5">
                                <span className={`cute-avatar inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-base shadow-sm ${meta.cls}`}>
                                  {meta.emoji}
                                </span>
                                <span className="font-bold text-slate-700 truncate max-w-[220px]">{val ?? '—'}</span>
                              </div>
                            </td>
                          );
                        }
                        return (
                          <td key={col.key} className="px-3 py-2.5">
                            <div className="flex items-center gap-2.5">
                              <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-xs shrink-0">
                                {String(val ?? '?').charAt(0).toUpperCase()}
                              </span>
                              <span className="font-bold text-slate-700 truncate max-w-[220px]">
                                {val ?? <span className="text-slate-300">—</span>}
                              </span>
                            </div>
                          </td>
                        );
                      }
                      if (col.type === 'currency') {
                        const formatted = Number(val || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
                        return cute
                          ? <td key={col.key} className="pr-5 py-3 text-right">
                              <span className="cute-money inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-mono text-xs font-extrabold text-emerald-700 shadow-sm">
                                <span className="text-sm">💸</span> Rs. {formatted}
                              </span>
                            </td>
                          : <td key={col.key} className="px-3 py-2.5 text-right font-mono font-bold text-emerald-600">Rs. {formatted}</td>;
                      }
                      if (col.type === 'badge') {
                        const custom = col.badgeColors?.[String(val)];
                        if (cute) {
                          const chip = cuteCategory(val);
                          return (
                            <td key={col.key} className="px-3 py-3">
                              <span className={`cute-chip inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r px-3 py-1 text-[11px] font-extrabold shadow-sm ${chip.cls}`}>
                                <span className="text-sm leading-none">{chip.emoji}</span>{val || '—'}
                              </span>
                            </td>
                          );
                        }
                        return (
                          <td key={col.key} className="px-3 py-2.5">
                            {custom
                              ? <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${custom}`}>{val || '—'}</span>
                              : <Badge tone={badgeTone(String(val))}>{val || '—'}</Badge>}
                          </td>
                        );
                      }
                      if (isDateCol) {
                        // A blank stored date_bs must still render a date: fall
                        // back to the authoritative AD column (date,
                        // payment_date, statement_date, …).
                        const adKey = col.key.endsWith('_bs') ? col.key.slice(0, -3) : col.key;
                        const ad = val || row[adKey] || '';
                        const bs = col.key.endsWith('_bs')
                          ? (val || (row[adKey] ? adToBs(String(row[adKey]).slice(0, 10)) : ''))
                          : (row[`${col.key}_bs`] || (val ? adToBs(String(val).slice(0, 10)) : ''));
                        const shown = bs || ad || '—';
                        return cute
                          ? <td key={col.key} className="px-3 py-3 whitespace-nowrap" title={ad ? String(ad) : ''}>
                              <span className="cute-date inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-[11px] font-bold text-slate-600 shadow-sm">
                                <span className="text-[13px] leading-none">📅</span>{shown}
                              </span>
                            </td>
                          : <td key={col.key} className="px-3 py-2.5 text-xs text-slate-500 whitespace-nowrap" title={ad ? String(ad) : ''}>{shown}</td>;
                      }
                      if (col.type === 'status') {
                        const isActive = val === 'active' || val === true;
                        return (
                          <td key={col.key} className="px-3 py-3">
                            {cute
                              ? <span className={`cute-chip inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r px-3 py-1 text-[11px] font-extrabold shadow-sm ${isActive ? 'from-emerald-100 to-teal-100 text-emerald-700' : 'from-slate-100 to-slate-200 text-slate-600'}`}>
                                  <span className="text-[13px] leading-none">{isActive ? '✨' : '💤'}</span>{isActive ? 'Active' : 'Inactive'}
                                </span>
                              : <Badge tone={isActive ? 'emerald' : 'slate'}>{isActive ? '● Active' : '○ Inactive'}</Badge>}
                          </td>
                        );
                      }
                      if (col.type === 'number') {
                        if (cute) {
                          // HR rates are percentages; a bare "0.00" reads like
                          // rupees. Show the unit explicitly on the Rate column.
                          const isRate = col.key === 'default_rate';
                          return (
                            <td key={col.key} className="px-3 py-3 text-right">
                              <span className="cute-soft inline-flex items-center rounded-xl px-2.5 py-1 font-mono text-[11px] font-bold text-slate-600 shadow-sm">
                                {val ?? '—'}{isRate ? '%' : ''}
                              </span>
                            </td>
                          );
                        }
                        return <td key={col.key} className="px-3 py-2.5 text-right font-mono text-slate-700">{val ?? '—'}</td>;
                      }
                      if (cute) {
                        if (col.key === 'category') {
                          const meta = row.category !== undefined ? cuteDeductionCategory(val) : cuteCategory(val);
                          return (
                            <td key={col.key} className="px-3 py-3">
                              <span className={`cute-chip inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r px-3 py-1 text-[11px] font-extrabold shadow-sm ${meta.cls}`}>
                                <span className="text-sm leading-none">{meta.emoji}</span>{val || '—'}
                              </span>
                            </td>
                          );
                        }
                        if (col.key === 'code') {
                          return (
                            <td key={col.key} className="px-3 py-3">
                              <span className="cute-soft inline-flex rounded-lg px-2 py-1 font-mono text-[11px] font-bold text-slate-600 shadow-sm">{val || '—'}</span>
                            </td>
                          );
                        }
                        if (col.key === 'calculation_base') {
                          const label = { fixed: 'Fixed', basic: 'Basic salary', gross: 'Gross salary' }[String(val)] || val || '—';
                          return (
                            <td key={col.key} className="px-3 py-3">
                              <span className="cute-soft inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-[11px] font-bold text-slate-600 shadow-sm">
                                <span className="text-[13px] leading-none">🎯</span>{label}
                              </span>
                            </td>
                          );
                        }
                        if (col.key === 'account_code') {
                          return (
                            <td key={col.key} className="px-3 py-3">
                              {val
                                ? <span className="cute-soft inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 font-mono text-[11px] font-bold text-slate-600 shadow-sm">🏦 {val}</span>
                                : <span className="text-slate-300">—</span>}
                            </td>
                          );
                        }
                        if (col.key === 'payment_mode') {
                          return (
                            <td key={col.key} className="px-3 py-3">
                              <span className="cute-soft inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-[11px] font-bold text-slate-600 shadow-sm">
                                <span className="text-[13px] leading-none">{cuteModeEmoji(val)}</span>{val || '—'}
                              </span>
                            </td>
                          );
                        }
                        return (
                          <td key={col.key} className={`px-3 py-3 text-xs text-slate-600 ${col.align === 'right' ? 'text-right font-mono font-bold text-slate-700' : ''}`}>
                            {val
                              ? <span className="inline-flex items-center gap-1.5 font-bold text-slate-700"><span className="text-sm leading-none">✍️</span>{String(val)}</span>
                              : <span className="text-slate-300">—</span>}
                          </td>
                        );
                      }
                      return (
                        <td key={col.key}
                          className={`px-3 py-2.5 text-xs text-slate-600 ${col.align === 'right' ? 'text-right font-mono font-bold text-slate-700' : ''}`}>
                          {val ?? '—'}
                        </td>
                      );
                    })}
                    {hasRowActions && (
                      <td className={cute ? 'pl-2 pr-5 py-3' : 'px-3 py-2.5'}>
                        <div className={cute ? 'cute-actions flex items-center justify-end gap-1.5 rounded-2xl px-2 py-1 shadow-sm' : 'flex items-center justify-end gap-1.5'}>
                          {typeof config.onPrint === 'function' && (
                            <button type="button" onClick={() => config.onPrint!(row)}
                              title="Print this record"
                              className="px-2.5 py-1.5 rounded-xl bg-sky-50 text-sky-700 text-[11px] font-bold hover:bg-sky-100 transition-colors whitespace-nowrap">
                              🖨️ Print
                            </button>
                          )}
                          {!readOnly && (
                            <RowActions
                              onEdit={config.noEdit ? undefined : () => openEdit(row)}
                              onDelete={config.noDelete ? undefined : () => setDeleteId(row.id)} />
                          )}
                        </div>
                      </td>
                    )}
                  </Tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {/* ==================== FORM MODAL ==================== */}
      {showForm && !readOnly && (
        <Modal wide theme={theme} emoji={editing ? '✏️' : '✨'}
          title={config.title.startsWith('Add ')
            ? (editing ? `Edit ${config.title.slice(4)}` : config.title)
            : (editing ? `Edit ${config.title}` : `Add ${config.title}`)}
          subtitle={config.subtitle}
          onClose={() => setShowForm(false)}
          footer={<ModalFooter theme={theme} onCancel={() => setShowForm(false)} onSubmit={handleSubmit}
            saving={saving} submitLabel={editing ? '💾 Update' : '✅ Create'} />}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {config.fields.map(field => (
              <div key={field.name} className={field.cols === 2 || field.type === 'textarea' || field.type === 'checkbox' ? 'sm:col-span-2' : ''}>
                {field.type === 'checkbox' ? (
                  <ToggleRow checked={!!form[field.name]}
                    onChange={v => setForm(p => ({ ...p, [field.name]: v }))}
                    title={field.label} sub={field.placeholder} />
                ) : (
                  <Field label={field.label} required={field.required} hint={field.placeholder}>
                    {field.type === 'text' || field.type === 'email' ? (
                      <input type={field.type} value={form[field.name] || ''} readOnly={field.readOnly}
                        onChange={e => setForm(p => ({ ...p, [field.name]: e.target.value }))}
                        className={inp} placeholder={field.placeholder} />
                    ) : field.type === 'number' ? (
                      <div className="flex">
                        {field.prefix && (
                          <span className="px-3 py-2.5 rounded-l-xl text-xs font-bold bg-sky-50 border border-r-0 border-slate-200 text-sky-600 flex items-center">
                            {field.prefix}
                          </span>
                        )}
                        {/* A controlled type="number" drops a trailing "." on
                            every keystroke, so decimals like 555.55 cannot be
                            typed. Keep raw text while editing and coerce on
                            submit (handleSubmit) after the min/max checks. */}
                        <input type="text" inputMode="decimal" value={form[field.name] ?? ''} readOnly={field.readOnly}
                          onChange={e => setForm(p => ({ ...p, [field.name]: e.target.value }))}
                          className={`${inp} ${field.prefix ? 'rounded-l-none' : ''}`} placeholder={field.placeholder} />
                        {field.suffix && (
                          <span className="px-3 py-2.5 rounded-r-xl text-xs font-bold bg-sky-50 border border-l-0 border-slate-200 text-sky-600 flex items-center">
                            {field.suffix}
                          </span>
                        )}
                      </div>
                    ) : field.type === 'textarea' ? (
                      <textarea value={form[field.name] || ''} rows={3}
                        onChange={e => setForm(p => ({ ...p, [field.name]: e.target.value }))}
                        className={`${inp} resize-none`} placeholder={field.placeholder} />
                    ) : field.type === 'dropdown' ? (
                      <select value={form[field.name] || ''} disabled={field.readOnly}
                        onChange={e => setForm(p => ({ ...p, [field.name]: e.target.value }))}
                        className={inp}>
                        <option value="">Select…</option>
                        {(field.options || []).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                    ) : field.type === 'search-dropdown' ? (
                      <SearchableSelect value={form[field.name] || ''} disabled={field.readOnly}
                        onChange={(v: any) => setForm(p => ({ ...p, [field.name]: v }))}
                        options={apiOptions[field.name] || field.options || []}
                        placeholder={field.placeholder || `Select ${field.label}`} />
                    ) : field.type === 'nepali-date' ? (
                      <NepaliDateField
                        value={form[field.name.endsWith('_bs') ? field.name : `${field.name}_bs`] || form[field.name] || (form[(field.adField || field.name) as string] ? adToBs(String(form[(field.adField || field.name) as string]).slice(0,10)) : '')}
                        onChange={(bs: any) => setForm(prev => {
                          // When the field itself is named `date_bs`, write the
                          // selected BS date there (NOT to `date_bs_bs`) so the
                          // required check and API payload see a real value.
                          const bsKey = field.name.endsWith('_bs') ? field.name : `${field.name}_bs`;
                          return { ...prev, [bsKey]: bs, ...(field.adField || bsKey === field.name ? {} : { [field.name]: bs }) };
                        })}
                        onAdChange={(ad: any) => {
                          const adKey = (field.adField || field.name) as string;
                          setForm(prev => ({ ...prev, [adKey]: ad }));
                        }} />
                    ) : field.type === 'date' ? (
                      <NepaliDateField
                        value={form[`${field.name}_bs`] || (form[field.name] ? adToBs(String(form[field.name]).slice(0, 10)) : '')}
                        disabled={field.readOnly}
                        onChange={(bs: any) => setForm(p => ({
                          ...p,
                          [`${field.name}_bs`]: bs,
                          [field.name]: bs ? bsToAd(bs) : '',
                        }))} />
                    ) : null}
                  </Field>
                )}
              </div>
            ))}
          </div>
        </Modal>
      )}

      {/* ==================== DELETE CONFIRM ==================== */}
      {deleteId && (
        <DeleteConfirmModal open={true} deleting={deleting}
          name={(() => { const r: any = data.find((d: any) => d.id === deleteId); return r?.title || r?.[firstCol?.key] || 'this item'; })()}
          label={config.title.replace(/^Add /, '')}
          onConfirm={handleDelete} onCancel={() => setDeleteId(null)} />
      )}
    </div>
  );
}
