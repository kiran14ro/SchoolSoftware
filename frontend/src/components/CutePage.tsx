import { useEffect, useState, useMemo } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import api from '../api/client';
import { LARGE_PAGE_SIZE } from '../utils/constants';
import type { SchoolProfile } from '../types';
import DeleteConfirmModal from './DeleteConfirmModal';
import {
  THEMES, type Theme, PageHeader, StatCard, Panel, SectionTitle, Th, Tr,
  SearchInput, EmptyState, LoadingState, Badge, AddButton, RowActions,
  Field, ToggleRow, Modal, ModalFooter, themeInputCls,
} from './CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

const STAT_TINTS = ['bg-sky-400', 'bg-emerald-400', 'bg-amber-400', 'bg-violet-400', 'bg-rose-400', 'bg-indigo-400'];

export interface CuteColumn {
  key: string;
  label: string;
  emoji?: string;
  align?: 'left' | 'right' | 'center';
  type?: 'text' | 'badge' | 'currency' | 'status' | 'date' | 'icon-badge';
  badgeMap?: Record<string, { emoji: string; bg: string; text: string; border: string; dot?: string }>;
  render?: (val: any, row: any) => React.ReactNode;
}

export interface CuteField {
  name: string;
  label: string;
  type: 'text' | 'number' | 'dropdown' | 'textarea' | 'checkbox' | 'nepali-date';
  required?: boolean;
  placeholder?: string;
  options?: { label: string; value: string }[];
  prefix?: string;
  min?: number;
  max?: number;
  defaultValue?: any;
  grid?: number;
}

export interface CuteConfig {
  title: string;
  subtitle: string;
  emoji: string;
  gradient: string;
  endpoint: string;
  columns: CuteColumn[];
  fields: CuteField[];
  searchPlaceholder?: string;
  searchKeys?: string[];
  filters?: { name: string; label: string; options: { label: string; value: string }[] }[];
  rowEmoji?: string;
  nameKey?: string;
  statsBuilder?: (rows: any[]) => { label: string; value: number | string; color: string; emoji: string }[];
  filterChipBuilder?: (rows: any[]) => { label: string; value: string; emoji: string; bg: string; text: string; border: string; count: number }[];
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  showStats?: boolean;
  showChips?: boolean;
  actions?: (row: any, handlers: { edit: (r: any) => void; del: (r: any) => void }) => React.ReactNode;
  createButtonLabel?: string;
  onRowClick?: (row: any) => void;
}

export default function CutePage({ config }: { config: CuteConfig }) {
  const { user } = useAuth();
  const { currentYear } = useActiveAcademicYear();
  const [school, setSchool] = useState<SchoolProfile | null>(null);
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  // Session filters default to the running academic year (is_current).
  const hasYearFilter = config.filters?.some(f => f.name === 'academic_year') || false;
  const [yearOptions, setYearOptions] = useState<{ label: string; value: string }[]>([]);
  const [activeChip, setActiveChip] = useState('');
  const [sortField, setSortField] = useState(config.columns[0]?.key || '');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [showModal, setShowModal] = useState(false);
  const [editingRow, setEditingRow] = useState<any | null>(null);
  const [formData, setFormData] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
  const [deleting, setDeleting] = useState(false);

  const { canCreate = true, canEdit = true, canDelete = true, showStats = true, showChips = false } = config;

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (!hasYearFilter) return;
    api.get('/students/academic-years/', { params: { page_size: 1000 } })
      .then(res => {
        const items = (res.data.results || []) as any[];
        setYearOptions([
          { label: 'All Sessions', value: '' },
          ...items.map(y => ({ label: y.name, value: String(y.id) })),
        ]);
      })
      .catch(() => {});
  }, [hasYearFilter]);

  useEffect(() => {
    if (hasYearFilter && currentYear?.id) {
      setFilterValues(prev => (prev.academic_year ? prev : { ...prev, academic_year: String(currentYear.id) }));
    }
  }, [hasYearFilter, currentYear?.id]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [schoolRes, dataRes] = await Promise.allSettled([
        api.get<SchoolProfile>('/school/school-profile/1/'),
        api.get(config.endpoint, { params: { page_size: LARGE_PAGE_SIZE } }),
      ]);
      if (schoolRes.status === 'fulfilled') setSchool(schoolRes.value.data);
      if (dataRes.status === 'fulfilled') setRows(dataRes.value.data.results || []);
    } catch (err: any) {}
    setLoading(false);
  };

  const filtered = useMemo(() => {
    let list = [...rows];
    Object.entries(filterValues).forEach(([k, v]) => {
      if (v) list = list.filter(r => String(r[k]) === v);
    });
    if (activeChip) list = list.filter(r => String(r.condition || r.scholarship_type || r.discount_type || r.fine_type) === activeChip);
    if (searchQuery && config.searchKeys) {
      const q = searchQuery.toLowerCase();
      list = list.filter(r => config.searchKeys!.some(k => String(r[k] || '').toLowerCase().includes(q)));
    }
    list.sort((a, b) => {
      const va = a[sortField] ?? '';
      const vb = b[sortField] ?? '';
      const cmp = typeof va === 'number' ? va - vb : String(va).localeCompare(String(vb));
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [rows, filterValues, activeChip, searchQuery, sortField, sortDir, config.searchKeys]);

  const stats = useMemo(() => config.statsBuilder ? config.statsBuilder(rows) : [], [rows, config.statsBuilder]);
  const chips = useMemo(() => config.filterChipBuilder ? config.filterChipBuilder(rows) : [], [rows, config.filterChipBuilder]);

  const initForm = (row?: any) => {
    const data: Record<string, any> = {};
    config.fields.forEach(f => { data[f.name] = row ? (row[f.name] ?? '') : (f.defaultValue ?? ''); });
    if (row) Object.keys(row).forEach(k => { if (k in data) data[k] = row[k]; });
    setFormData(data);
  };

  const openCreate = () => { setEditingRow(null); initForm(); setShowModal(true); };
  const openEdit = (row: any) => { setEditingRow(row); initForm(row); setShowModal(true); };

  const handleSave = async () => {
    const required = config.fields.filter(f => f.required);
    for (const f of required) {
      if (!formData[f.name] && formData[f.name] !== 0) { toast.error(`${f.label} is required`); return; }
    }
    setSaving(true);
    try {
      if (editingRow) {
        await api.patch(`${config.endpoint}${editingRow.id}/`, formData);
        toast.success('Updated successfully');
      } else {
        await api.post(config.endpoint, formData);
        toast.success('Created successfully');
      }
      setShowModal(false);
      loadData();
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err?.response?.data?.message || err.message || 'Save failed';
      toast.error(msg);
    }
    setSaving(false);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`${config.endpoint}${deleteTarget.id}/`);
      toast.success('Deleted successfully');
      setDeleteTarget(null);
      loadData();
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err?.response?.data?.message || err.message || 'Cannot delete';
      toast.error(msg);
    }
    setDeleting(false);
  };

  const toggleSort = (key: string) => {
    if (sortField === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortField(key); setSortDir('asc'); }
  };

  const getSortIcon = (key: string) => sortField === key ? (sortDir === 'asc' ? '↑' : '↓') : '↕';

  const formatValue = (col: CuteColumn, val: any, row: any) => {
    if (col.render) return col.render(val, row);
    if (col.type === 'currency') return `NPR ${(Number(val) || 0).toLocaleString()}`;
    if (col.type === 'date') return val || '-';
    return val ?? '-';
  };

  if (loading) {
    return (
      <div className="animate-fadeIn">
        <Panel><LoadingState theme={theme} label="Loading…" /></Panel>
      </div>
    );
  }

  return (
    <div className="animate-fadeIn space-y-3.5">
      {/* ==================== HEADER ==================== */}
      <PageHeader dense theme={theme} emoji={config.emoji} title={school?.name || config.title}
        subtitle={`${config.title} — ${config.subtitle}`}
        badge={{ emoji: '👤', value: user?.full_name || '—', label: 'Accountant' }} />

      {/* ==================== STATS ==================== */}
      {showStats && stats.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {stats.map((s, i) => (
            <StatCard key={i} dense theme={theme} emoji={s.emoji} label={s.label} value={s.value}
              tint={STAT_TINTS[i % STAT_TINTS.length]} />
          ))}
        </div>
      )}

      {/* ==================== CHIPS ==================== */}
      {showChips && chips.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {chips.map((c, i) => (
            <button key={i} onClick={() => setActiveChip(activeChip === c.value ? '' : c.value)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold border transition-all ${activeChip === c.value ? `ring-2 ring-sky-300 shadow-md ${c.bg} ${c.text} ${c.border}` : `bg-white text-slate-500 border border-slate-100 hover:bg-slate-50 ${c.bg}`}`}>
              <span>{c.emoji}</span><span>{c.label}</span>
              <span className="bg-white/70 px-1.5 py-0.5 rounded-full text-[9px]">{c.count}</span>
            </button>
          ))}
        </div>
      )}

      {/* ==================== FILTERS ==================== */}
      {(config.searchKeys || config.filters?.length) && (
        <Panel className="p-3.5">
          <div className="flex flex-wrap items-end gap-3">
            {config.searchKeys && (
              <div className="flex-1 min-w-[200px]">
                <SearchInput value={searchQuery} onChange={setSearchQuery}
                  placeholder={config.searchPlaceholder || 'Search…'} />
              </div>
            )}
            {config.filters?.map(f => (
              <div key={f.name} className="w-full sm:w-auto sm:min-w-[160px]">
                <Field label={f.label}>
                  <select value={filterValues[f.name] || ''}
                    onChange={e => setFilterValues(prev => ({ ...prev, [f.name]: e.target.value }))}
                    className={inp}>
                    {!(f.name === 'academic_year' && yearOptions.length) && !f.options.some(o => o.value === '')
                      && <option value="">All {f.label}</option>}
                    {(f.name === 'academic_year' && yearOptions.length ? yearOptions : f.options).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </Field>
              </div>
            ))}
            <p className="text-[11px] text-slate-400 pb-2.5 font-medium">
              📖 Showing <span className="font-bold text-slate-700">{filtered.length}</span> of {rows.length}
            </p>
          </div>
        </Panel>
      )}

      {/* ==================== TOOLBAR ==================== */}
      <SectionTitle emoji={config.emoji} title={config.title}
        sub={`${filtered.length} record${filtered.length === 1 ? '' : 's'}`}
        right={canCreate
          ? <AddButton theme={theme} onClick={openCreate} label={config.createButtonLabel || 'New'} />
          : undefined} />

      {/* ==================== TABLE ==================== */}
      <Panel>
        {filtered.length === 0 ? (
          <EmptyState theme={theme} emoji={config.rowEmoji || '📋'} title="No data found"
            hint="Try adjusting your search or filters."
            actionLabel={canCreate ? (config.createButtonLabel || 'Add New') : undefined}
            onAction={canCreate ? openCreate : undefined} />
        ) : (
          <div className="overflow-x-auto">
            <table className="cute-table w-full text-xs"><caption className="cute-caption">📋 Cute</caption>
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  <Th className="w-10">#</Th>
                  {config.columns.map(col => (
                    <Th key={col.key} align={col.align === 'right' ? 'right' : 'left'}>
                      <button onClick={() => toggleSort(col.key)}
                        className="inline-flex items-center gap-1 hover:text-sky-600 transition-colors">
                        {col.emoji && <span className="text-[10px]">{col.emoji}</span>}
                        {col.label}
                        <span className="text-[8px]">{getSortIcon(col.key)}</span>
                      </button>
                    </Th>
                  ))}
                  {(canEdit || canDelete || config.actions) && <Th align="right">Actions</Th>}
                </tr>
              </thead>
              <tbody>
                {filtered.map((row, idx) => (
                  <Tr key={row.id || idx} theme={theme} onClick={() => config.onRowClick?.(row)}>
                    <td className="px-3 py-2.5 text-[10px] text-slate-400 font-medium">{idx + 1}</td>
                    {config.columns.map((col, ci) => {
                      const val = row[col.key];
                      if (col.type === 'badge' && col.badgeMap) {
                        const b = col.badgeMap[String(val)] || col.badgeMap['default'] || { emoji: '●', bg: 'bg-slate-50', text: 'text-slate-600', border: 'border-slate-200', dot: 'bg-slate-400' };
                        return (
                          <td key={col.key} className="px-3 py-2.5">
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold ${b.bg} ${b.text} border ${b.border}`}>
                              {b.dot && <span className={`w-1.5 h-1.5 rounded-full ${b.dot}`} />}
                              {b.emoji && <span className="text-[10px]">{b.emoji}</span>}
                              {String(val || 'N/A')}
                            </span>
                          </td>
                        );
                      }
                      if (ci === 0) {
                        return (
                          <td key={col.key} className="px-3 py-2.5">
                            <div className="flex items-center gap-2.5">
                              <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-xs shrink-0">
                                {String(val ?? '?').charAt(0).toUpperCase()}
                              </span>
                              <span className="font-bold text-slate-700 truncate max-w-[220px]">{formatValue(col, val, row)}</span>
                            </div>
                          </td>
                        );
                      }
                      return (
                        <td key={col.key}
                          className={`px-3 py-2.5 ${col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : ''} ${col.type === 'currency' ? 'font-mono font-bold text-emerald-600' : 'text-slate-600'}`}>
                          {formatValue(col, val, row)}
                        </td>
                      );
                    })}
                    {(canEdit || canDelete || config.actions) && (
                      <td className="px-3 py-2.5">
                        {config.actions ? config.actions(row, { edit: openEdit, del: setDeleteTarget }) : (
                          <RowActions
                            onEdit={canEdit ? () => openEdit(row) : undefined}
                            onDelete={canDelete ? () => setDeleteTarget(row) : undefined} />
                        )}
                      </td>
                    )}
                  </Tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {/* ==================== CREATE/EDIT MODAL ==================== */}
      {showModal && (
        <Modal wide theme={theme} emoji={editingRow ? '✏️' : config.emoji}
          title={editingRow ? `Edit ${config.title.replace(/s$/, '')}` : `New ${config.title.replace(/s$/, '')}`}
          subtitle={editingRow ? 'Update details' : 'Create a new entry'}
          onClose={() => setShowModal(false)}
          footer={<ModalFooter theme={theme} onCancel={() => setShowModal(false)} onSubmit={handleSave}
            saving={saving} submitLabel={editingRow ? '💾 Update' : '✅ Create'} />}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {config.fields.map(field => {
              const grid = field.grid || 1;
              if (field.type === 'checkbox') {
                return (
                  <div key={field.name} className={grid > 1 ? 'sm:col-span-2' : ''}>
                    <ToggleRow checked={!!formData[field.name]}
                      onChange={v => setFormData(p => ({ ...p, [field.name]: v }))}
                      title={field.label} sub={field.placeholder} />
                  </div>
                );
              }
              return (
                <div key={field.name} className={grid > 1 || field.type === 'textarea' ? 'sm:col-span-2' : ''}>
                  <Field label={field.label} required={field.required} hint={field.placeholder}>
                    {field.type === 'dropdown' ? (
                      <select value={formData[field.name] || ''}
                        onChange={e => setFormData(p => ({ ...p, [field.name]: e.target.value }))}
                        className={inp}>
                        <option value="">Select…</option>
                        {field.options?.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                    ) : field.type === 'textarea' ? (
                      <textarea value={formData[field.name] || ''} rows={3} placeholder={field.placeholder}
                        onChange={e => setFormData(p => ({ ...p, [field.name]: e.target.value }))}
                        className={`${inp} resize-none`} />
                    ) : (
                      <div className="relative">
                        {field.prefix && (
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 z-10">{field.prefix}</span>
                        )}
                        <input type={field.type === 'nepali-date' ? 'date' : field.type} value={formData[field.name] || ''}
                          onChange={e => setFormData(p => ({ ...p, [field.name]: field.type === 'number' ? Number(e.target.value) : e.target.value }))}
                          placeholder={field.placeholder} min={field.min} max={field.max}
                          className={`${inp} ${field.prefix ? 'pl-9' : ''}`} />
                      </div>
                    )}
                  </Field>
                </div>
              );
            })}
          </div>
        </Modal>
      )}

      {/* ==================== DELETE CONFIRM ==================== */}
      <DeleteConfirmModal open={!!deleteTarget} name={deleteTarget?.[config.nameKey || 'name'] || 'this record'}
        label={config.title.replace(/s$/, '')} deleting={deleting}
        onConfirm={handleDelete} onCancel={() => setDeleteTarget(null)} />
    </div>
  );
}
