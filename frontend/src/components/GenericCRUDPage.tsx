import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import SearchableSelect from './SearchableSelect';
import NepaliDateField from './NepaliDateField';
import DeleteConfirmModal from './DeleteConfirmModal';
import api from '../api/client';
import { adToBs } from '../utils/nepaliDate';
import {
  THEMES, type Theme, PageHeader, StatCard, Panel, SectionTitle, Th, Tr,
  SearchInput, EmptyState, LoadingState, Badge, AddButton, RowActions, Field,
  ToggleRow, Modal, ModalFooter, themeInputCls,
} from './CuteUI';

export interface FieldConfig {
  name: string;
  label: string;
  type: 'text' | 'number' | 'email' | 'textarea' | 'dropdown' | 'date' | 'nepali-date' | 'checkbox' | 'search-dropdown';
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
  type?: 'text' | 'currency' | 'badge' | 'date' | 'status' | 'number';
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
  defaultParams?: Record<string, any>;
  readOnly?: boolean;
}

const TINTS = ['bg-sky-400', 'bg-emerald-400', 'bg-amber-400', 'bg-violet-400', 'bg-rose-400', 'bg-indigo-400'];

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
  const [filterValues, setFilterValues] = useState<Record<string, any>>({});
  const [apiOptions, setApiOptions] = useState<Record<string, any[]>>({});
  const readOnly = config.readOnly === true;
  const icon = config.icon || '📋';

  useEffect(() => {
    let cancelled = false;
    const params: Record<string, any> = { page_size: 1000, ...(config.defaultParams || {}) };
    Object.entries(filterValues).forEach(([k, v]) => { if (v) params[k] = v; });
    setLoading(true);
    api.get(config.endpoint, { params })
      .then(res => { if (!cancelled) setData(res.data.results || res.data || []); })
      .catch(err => { if (!cancelled) toast.error(err?.response?.data?.detail || 'Failed to load data'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [filterValues, config.defaultParams, config.endpoint]);

  const fetchData = async () => {
    const params: Record<string, any> = { page_size: 1000, ...(config.defaultParams || {}) };
    Object.entries(filterValues).forEach(([k, v]) => { if (v) params[k] = v; });
    setLoading(true);
    try {
      const res = await api.get(config.endpoint, { params });
      setData(res.data.results || res.data || []);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    config.fields.forEach(f => {
      if (f.apiOptions && !apiOptions[f.name]) {
        api.get(f.apiOptions.endpoint).then(res => {
          const items = res.data.results || res.data || [];
          setApiOptions(prev => ({
            ...prev,
            [f.name]: items.map((i: any) => ({ label: i[f.apiOptions!.labelField], value: i[f.apiOptions!.valueField] }))
          }));
        }).catch(() => {});
      }
    });
  }, [config.fields]);

  const initForm = () => {
    const f: Record<string, any> = {};
    config.fields.forEach(field => { f[field.name] = field.defaultValue ?? ''; });
    setForm(f);
  };

  const openAdd = () => { initForm(); setEditing(null); setShowForm(true); };
  const openEdit = (row: any) => {
    const next: Record<string, any> = { ...row };
    // NepaliDateField expects a BS string. Rows carry AD in `date`; hydrate
    // the BS field from `date_bs` (or convert) so editing doesn't submit a BS
    // year into the AD column.
    config.fields.filter(f => f.type === 'nepali-date' && f.adField).forEach(f => {
      const stored = row[f.name];
      next[f.name] = stored && String(stored).match(/^1[0-9]{3}-/)
        ? adToBs(String(stored))
        : (stored || '');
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
    setSaving(true);
    try {
      const payload: Record<string, any> = { ...form };
      if (editing) {
        await api.patch(`${config.endpoint}${editing.id}/`, payload);
        toast.success('Updated successfully');
      } else {
        await api.post(config.endpoint, payload);
        toast.success('Created successfully');
      }
      setShowForm(false);
      fetchData();
    } catch (err: any) {
      const msg = err?.response?.data?.detail || (err?.response?.data ? Object.values(err.response.data).flat().join(', ') : 'Operation failed');
      toast.error(msg);
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteId || deleting) return;
    setDeleting(true);
    try { await api.delete(`${config.endpoint}${deleteId}/`); toast.success('Deleted'); setDeleteId(null); fetchData(); }
    catch (err: any) { toast.error(err?.response?.data?.detail || 'Delete failed'); }
    finally { setDeleting(false); }
  };

  const filtered = data.filter(row => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (config.searchFields || config.columns.slice(0, 3).map(c => c.key)).some(k => String(row[k] || '').toLowerCase().includes(q));
  });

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
    <div className="animate-fadeIn space-y-3.5">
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
            {Object.values(filterValues).some(Boolean) && (
              <button onClick={() => setFilterValues({})}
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
            <SearchInput value={search} onChange={setSearch} placeholder={`Search ${config.title.toLowerCase()}…`} />
            {!readOnly && <AddButton theme={theme} onClick={openAdd} label="Add New" />}
          </div>
        } />

      {/* ==================== TABLE ==================== */}
      <Panel>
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
            onAction={!readOnly && !search ? openAdd : undefined} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  <Th className="w-12">#</Th>
                  {config.columns.map(col => (
                    <Th key={col.key} align={col.align === 'right' ? 'right' : col.align === 'center' ? 'left' : 'left'}>
                      {col.label}
                    </Th>
                  ))}
                  {!readOnly && <Th align="right">Actions</Th>}
                </tr>
              </thead>
              <tbody>
                {filtered.map((row, idx) => (
                  <Tr key={row.id || idx} theme={theme}>
                    <td className="px-3 py-2.5 text-xs text-slate-400">{idx + 1}</td>
                    {config.columns.map((col, ci) => {
                      const val = row[col.key];
                      if (col.render) return <td key={col.key} className="px-3 py-2.5">{col.render(val, row)}</td>;

                      if (ci === 0 && !col.type) {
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
                        return <td key={col.key} className="px-3 py-2.5 text-right font-mono font-bold text-emerald-600">Rs. {Number(val || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>;
                      }
                      if (col.type === 'badge') {
                        const custom = col.badgeColors?.[String(val)];
                        return (
                          <td key={col.key} className="px-3 py-2.5">
                            {custom
                              ? <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${custom}`}>{val || '—'}</span>
                              : <Badge tone={badgeTone(String(val))}>{val || '—'}</Badge>}
                          </td>
                        );
                      }
                      if (col.type === 'date' || col.key === 'date_bs') {
                        const bs = col.key === 'date_bs' ? val : (row.date_bs || (val ? adToBs(String(val).slice(0, 10)) : ''));
                        return <td key={col.key} className="px-3 py-2.5 text-xs text-slate-500 whitespace-nowrap">{bs || (val ? new Date(val).toLocaleDateString() : '—')}</td>;
                      }
                      if (col.type === 'status') {
                        const isActive = val === 'active' || val === true;
                        return (
                          <td key={col.key} className="px-3 py-2.5">
                            <Badge tone={isActive ? 'emerald' : 'slate'}>{isActive ? '● Active' : '○ Inactive'}</Badge>
                          </td>
                        );
                      }
                      if (col.type === 'number') {
                        return <td key={col.key} className="px-3 py-2.5 text-right font-mono text-slate-700">{val ?? '—'}</td>;
                      }
                      return (
                        <td key={col.key}
                          className={`px-3 py-2.5 text-xs text-slate-600 ${col.align === 'right' ? 'text-right font-mono font-bold text-slate-700' : ''}`}>
                          {val ?? '—'}
                        </td>
                      );
                    })}
                    {!readOnly && (
                      <td className="px-3 py-2.5">
                        <RowActions onEdit={() => openEdit(row)} onDelete={() => setDeleteId(row.id)} />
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
          title={editing ? `Edit ${config.title}` : `Add ${config.title}`}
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
                        <input type="number" value={form[field.name] || ''} readOnly={field.readOnly}
                          min={field.min} max={field.max} step={field.step}
                          onChange={e => setForm(p => ({ ...p, [field.name]: e.target.value === '' ? '' : (parseFloat(e.target.value) || 0) }))}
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
                      <NepaliDateField value={form[field.name] || ''}
                        onChange={(v: any) => setForm(p => ({ ...p, [field.name]: v }))}
                        onAdChange={(ad: any) => { const t = field.adField; if (t) setForm(p => ({ ...p, [t]: ad })); }} />
                    ) : field.type === 'date' ? (
                      <NepaliDateField value={form[field.name] || ''} disabled={field.readOnly}
                        onChange={(v: any) => setForm(p => ({ ...p, [field.name]: v }))} />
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
          label={config.title}
          onConfirm={handleDelete} onCancel={() => setDeleteId(null)} />
      )}
    </div>
  );
}
