import { apiError } from '../utils/apiError';
import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import * as XLSX from 'xlsx';
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, Cell,
} from 'recharts';
import { incomes, incomeCategories } from '../api';
import type { Income } from '../types';
import NepaliDateField from '../components/NepaliDateField';
import DeleteConfirmModal from '../components/DeleteConfirmModal';
import {
  inputCls, THEMES, PageHeader, StatCard, NoticeBar, SearchInput, Chips,
  Panel, SectionTitle, Th, Tr, EmptyState, LoadingState, Badge, Money,
  AddButton, RowActions, Field, Modal, ModalFooter,
} from '../components/CuteUI';
import { getLocalDateString } from '../utils/nepaliDate';

const PAYMENT_MODES = ['Cash', 'Bank', 'Cheque', 'Online Transfer', 'QR', 'Mobile Banking', 'Card', 'eSewa', 'Khalti', 'IME Pay', 'Other'];
const SOURCE_TYPES = ['Student', 'Parent', 'Government', 'Organization', 'Donor', 'Sponsor', 'Bank', 'Tenant', 'Customer', 'Other'];
const STATUS_FILTERS = ['', 'Draft', 'Pending', 'Approved', 'Posted', 'Cancelled', 'Reversed'];

type BadgeTone = 'slate' | 'sky' | 'emerald' | 'amber' | 'rose' | 'violet' | 'indigo';

const STATUS_TONES: Record<string, BadgeTone> = {
  Draft: 'slate',
  Pending: 'amber',
  Approved: 'sky',
  Posted: 'emerald',
  Cancelled: 'rose',
  Reversed: 'violet',
};

const STATUS_EMOJI: Record<string, string> = {
  Draft: '📝', Pending: '⏳', Approved: '✅', Posted: '📮', Cancelled: '🚫', Reversed: '↩️',
};

const CATEGORY_TONES: BadgeTone[] = [
  'emerald', 'sky', 'violet', 'amber', 'rose',
  'indigo', 'sky', 'emerald', 'violet', 'slate',
];

const CHART_COLORS = ['#38bdf8', '#6366f1', '#8b5cf6', '#0ea5e9', '#f59e0b', '#10b981', '#ec4899', '#14b8a6', '#f43f5e', '#a78bfa'];

function categoryTone(name: string): BadgeTone {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return CATEGORY_TONES[h % CATEGORY_TONES.length];
}

const methodIcons: Record<string, string> = {
  Cash: '💵', Bank: '🏦', Cheque: '📒', 'Online Transfer': '🌐', QR: '🔳',
  'Mobile Banking': '📱', Card: '💳', eSewa: '🧡', Khalti: '💜', 'IME Pay': '📲', Other: '💠',
};

// Other income is view-only here: records come from the system, no manual entry.
const READ_ONLY = true;

const fmt = (n: any) => 'Rs. ' + Number(n || 0).toLocaleString('en-IN');

export default function OtherIncomePage() {
  const [data, setData] = useState<Income[]>([]);
  const [categories, setCategories] = useState<{ id: number; name: string; code: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [methodFilter, setMethodFilter] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Income | null>(null);
  const [form, setForm] = useState<Record<string, any>>({ payment_method: 'Cash', source_type: 'Other' });
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchData = () => {
    setLoading(true);
    incomes.list({ page_size: 500 })
      .then(res => setData(res.data.results || []))
      .catch(() => toast.error('Failed to load income records'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchData();
    incomeCategories.list({ is_active: true, page_size: 100 })
      .then(res => setCategories(res.data.results || []))
      .catch(() => {});
  }, []);

  const totals = useMemo(() => {
    const valid = data.filter(d => d.status !== 'Cancelled' && d.status !== 'Reversed');
    const today = getLocalDateString();
    const now = new Date();
    const monthKey = `${now.getFullYear()}-${now.getMonth()}`;
    const todayTotal = valid.filter(d => d.date === today).reduce((s, d) => s + Number(d.total_amount || 0), 0);
    const monthTotal = valid.filter(d => `${new Date(d.date).getFullYear()}-${new Date(d.date).getMonth()}` === monthKey).reduce((s, d) => s + Number(d.total_amount || 0), 0);
    return {
      total: valid.reduce((s, d) => s + Number(d.total_amount || 0), 0),
      today: todayTotal,
      month: monthTotal,
      posted: valid.filter(d => d.status === 'Posted').reduce((s, d) => s + Number(d.total_amount || 0), 0),
      pending: valid.filter(d => d.status === 'Pending').length,
      count: valid.length,
    };
  }, [data]);

  const chartData = useMemo(() => {
    const map: Record<string, number> = {};
    data.filter(d => d.status !== 'Cancelled' && d.status !== 'Reversed').forEach(d => {
      const key = d.category_name || 'Uncategorized';
      map[key] = (map[key] || 0) + Number(d.total_amount || 0);
    });
    return Object.entries(map).map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount);
  }, [data]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.filter(d => {
      if (catFilter && d.category_name !== catFilter) return false;
      if (statusFilter && d.status !== statusFilter) return false;
      if (methodFilter && d.payment_method !== methodFilter) return false;
      if (q) {
        const hay = [d.income_no, d.title, d.description, d.payer_name, d.source_name, d.reference_number, d.category_name].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, search, catFilter, statusFilter, methodFilter]);

  // Cancelled/reversed receipts are not real income - keep the table footer
  // consistent with the summary cards above it.
  const validFiltered = filtered.filter(
    d => d.status !== 'Cancelled' && d.status !== 'Reversed',
  );
  const filteredTotal = validFiltered.reduce(
    (s, d) => s + Number(d.total_amount || 0), 0,
  );

  const openAdd = () => { setEditing(null); setForm({ payment_method: 'Cash', source_type: 'Other' }); setShowForm(true); };
  const openEdit = (row: Income) => { setEditing(row); setForm({ ...row }); setShowForm(true); };

  const handleSubmit = async () => {
    if (!form.date_bs && !form.date) { toast.error('Date is required'); return; }
    if (!form.category) { toast.error('Please select a category'); return; }
    if (!form.title) { toast.error('Title is required'); return; }
    if (!form.amount || form.amount <= 0) { toast.error('Amount must be greater than 0'); return; }
    setSaving(true);
    try {
      if (editing) { await incomes.update(editing.id, form); toast.success('Income updated'); }
      else { await incomes.create(form); toast.success('Income recorded'); }
      setShowForm(false);
      fetchData();
    } catch (err: any) {
      const msg = apiError(err, 'Failed to save');
      toast.error(msg);
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    setDeleting(true);
    try { await incomes.delete(deleteId); toast.success('Income deleted'); setDeleteId(null); fetchData(); }
    catch (err: any) { toast.error(err?.response?.data?.detail || 'Only draft income can be deleted'); setDeleteId(null); }
    finally { setDeleting(false); }
  };

  const exportExcel = () => {
    const rows = filtered.map(d => ({
      'Receipt No': d.income_no,
      'Date (BS)': d.date_bs,
      Date: d.date,
      Category: d.category_name,
      Title: d.title,
      'Received From': d.payer_name,
      Method: d.payment_method,
      Amount: Number(d.total_amount || 0),
      Status: d.status,
      Remarks: d.remarks,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [{ wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 16 }, { wch: 30 }, { wch: 20 }, { wch: 14 }, { wch: 12 }, { wch: 10 }, { wch: 30 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Income');
    XLSX.writeFile(wb, `other-income-${getLocalDateString()}.xlsx`);
    toast.success('Exported to Excel');
  };

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={THEMES.sky} emoji="🧾" title="Other Income" decor={['💰', '✨', '🌈']}
        subtitle="Track every income source — donations, fees, grants and more."
        badge={{ emoji: '💰', value: fmt(totals.total), label: `${totals.count} transaction${totals.count !== 1 ? 's' : ''}` }} />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <StatCard dense theme={THEMES.sky} emoji="📅" label="Today" value={fmt(totals.today)} tint="bg-sky-400" />
        <StatCard dense theme={THEMES.sky} emoji="📆" label="This Month" value={fmt(totals.month)} tint="bg-indigo-400" />
        <StatCard dense theme={THEMES.sky} emoji="✅" label="Posted" value={fmt(totals.posted)} tint="bg-emerald-400" />
        <StatCard dense theme={THEMES.sky} emoji="⏳" label="Pending Approval" value={String(totals.pending)} tint="bg-amber-400" />
      </div>

      {READ_ONLY && (
        <NoticeBar tone="sky" emoji="ℹ️">
          Records appear here automatically from the system — this view is read-only 🧾
        </NoticeBar>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <Panel className="lg:col-span-2 p-3.5">
          <SectionTitle emoji="📊" title="Income by Category" sub="Distribution of income sources"
            right={<Badge tone="sky">{chartData.length} categories</Badge>} />
          {chartData.length === 0 ? (
            <EmptyState theme={THEMES.sky} emoji="📊" title="No data yet"
              hint="Category distribution appears once income records are posted." />
          ) : (
            <div className="mt-2">
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={chartData} margin={{ top: 5, right: 5, left: -15, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e0f2fe" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#94a3b8' }} tickLine={false} axisLine={{ stroke: '#e0f2fe' }} interval={0} angle={-18} textAnchor="end" height={50} />
                  <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
                  <Tooltip
                    cursor={{ fill: 'rgba(56,189,248,0.08)' }}
                    formatter={(v: any) => [fmt(v), 'Amount']}
                    contentStyle={{ borderRadius: 12, border: '1px solid #e0f2fe', fontSize: 12 }}
                  />
                  <Bar dataKey="amount" radius={[6, 6, 0, 0]}>
                    {chartData.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>

        <Panel className="p-3.5">
          <SectionTitle emoji="🏷️" title="Category Breakdown" sub="Share of total income" />
          <div className="space-y-2.5 mt-2 max-h-[220px] overflow-y-auto pr-1">
            {chartData.length === 0 && <p className="text-xs text-slate-400 text-center py-6">No data yet 🌱</p>}
            {chartData.map(c => {
              const pct = totals.total ? Math.round((c.amount / totals.total) * 100) : 0;
              return (
                <div key={c.name}>
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <span className="font-semibold text-slate-600 truncate">{c.name}</span>
                    <span className="font-bold text-slate-800 ml-2 tabular-nums">{fmt(c.amount)}</span>
                  </div>
                  <div className="h-1.5 bg-sky-50 rounded-full overflow-hidden">
                    <div className="h-full rounded-full bg-gradient-to-r from-sky-400 to-indigo-400 transition-all duration-700" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </Panel>
      </div>

      <Panel className="p-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput value={search} onChange={setSearch} placeholder="Search income, payer, receipt…" />

          <select value={catFilter} onChange={e => setCatFilter(e.target.value)}
            className="px-3 py-2 border border-slate-200 rounded-2xl text-xs bg-white text-slate-600 outline-none focus:ring-2 focus:ring-sky-400/40 focus:border-sky-300 transition-all">
            <option value="">All Categories</option>
            {categories.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
          </select>
          <select value={methodFilter} onChange={e => setMethodFilter(e.target.value)}
            className="px-3 py-2 border border-slate-200 rounded-2xl text-xs bg-white text-slate-600 outline-none focus:ring-2 focus:ring-sky-400/40 focus:border-sky-300 transition-all">
            <option value="">All Methods</option>
            {PAYMENT_MODES.map(m => <option key={m} value={m}>{m}</option>)}
          </select>

          <div className="flex-1" />

          <button onClick={exportExcel}
            className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold text-slate-500 bg-white border border-slate-100 rounded-full hover:bg-slate-50 transition-all">
            📥 Export
          </button>
          {!READ_ONLY && <AddButton theme={THEMES.sky} onClick={openAdd} label="Add Income" />}
        </div>

        <div className="mt-2">
          <Chips theme={THEMES.sky} value={statusFilter || 'all'}
            onChange={k => setStatusFilter(k === 'all' ? '' : k)}
            items={STATUS_FILTERS.map(s => ({
              key: s || 'all',
              label: s ? `${STATUS_EMOJI[s] || '•'} ${s}` : '🌈 All Statuses',
            }))} />
        </div>
      </Panel>

      <SectionTitle emoji="🧾" title="Income Records"
        sub={`${filtered.length} record${filtered.length !== 1 ? 's' : ''} shown · total ${fmt(filteredTotal)}`}
        right={!READ_ONLY ? <AddButton theme={THEMES.sky} onClick={openAdd} label="Add Income" /> : undefined} />

      <Panel>
        {loading ? (
          <LoadingState theme={THEMES.sky} label="Loading other income records…" />
        ) : filtered.length === 0 ? (
          <EmptyState theme={THEMES.sky} emoji="🧾" title="No income records found"
            hint={READ_ONLY ? 'Records appear here automatically from the system' : 'Try adjusting filters or add a new income entry'}
            actionLabel={READ_ONLY ? undefined : 'Add Income'} onAction={READ_ONLY ? undefined : openAdd} />
        ) : (
          <div className="max-h-[560px] overflow-auto">
            <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Other Income</caption>
              <thead className="sticky top-0 z-10">
                <tr className="border-b border-slate-100 bg-slate-50/80 backdrop-blur">
                  <Th className="w-10">#</Th>
                  <Th>🧾 Receipt</Th>
                  <Th>📅 Date</Th>
                  <Th>🏷️ Category</Th>
                  <Th>📝 Title</Th>
                  <Th>👤 From</Th>
                  <Th className="hidden xl:table-cell">💳 Method</Th>
                  <Th align="right">💰 Amount</Th>
                  <Th>⭐ Status</Th>
                  <Th align="right" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((row, idx) => (
                  <Tr key={row.id} theme={THEMES.sky}>
                    <td className="px-3 py-2.5 text-xs text-slate-300 font-bold">{idx + 1}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <span className="font-mono text-[11px] px-2 py-0.5 bg-slate-100 rounded-md text-slate-600">{row.income_no}</span>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <p className="text-xs font-semibold text-slate-600">{row.date_bs || '-'}</p>
                      <p className="text-[10px] text-slate-400">{row.date || ''}</p>
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge tone={categoryTone(row.category_name || '')}>{row.category_name}</Badge>
                    </td>
                    <td className="px-3 py-2.5">
                      <p className="text-xs font-bold text-slate-700 truncate max-w-[160px]">{row.title}</p>
                      {row.description && <p className="text-[10px] text-slate-400 truncate max-w-[160px]">{row.description}</p>}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap max-w-[130px]">
                      <p className="text-xs font-semibold text-slate-600 truncate">{row.payer_name || '-'}</p>
                      {row.source_type && <p className="text-[10px] text-slate-400">{row.source_type}</p>}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-600 whitespace-nowrap hidden xl:table-cell">
                      <span className="inline-flex items-center gap-1">
                        <span>{methodIcons[row.payment_method] || '💠'}</span>
                        <span>{row.payment_method}</span>
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right"><Money value={row.total_amount || row.amount} tone="emerald" strong /></td>
                    <td className="px-3 py-2.5">
                      <Badge tone={STATUS_TONES[row.status] || 'slate'}>
                        {STATUS_EMOJI[row.status] || '•'} {row.status_display || row.status}
                      </Badge>
                    </td>
                    <td className="px-3 py-2.5">
                      {!READ_ONLY && (
                        <RowActions onEdit={() => openEdit(row)} onDelete={() => setDeleteId(row.id)} />
                      )}
                    </td>
                  </Tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50/80">
                  <td colSpan={10} className="px-3 py-2.5">
                    <div className="flex items-center justify-end gap-3">
                      <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                        Net total ({validFiltered.length} of {filtered.length})
                      </span>
                      <Money value={filteredTotal} tone="emerald" strong />
                    </div>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Panel>

      {/* Add / Edit Modal (disabled in read-only mode) */}
      {showForm && !READ_ONLY && (
        <Modal theme={THEMES.sky} emoji={editing ? '✏️' : '🧾'}
          title={editing ? 'Edit Income' : 'Record New Income'}
          subtitle={editing?.income_no || 'Create an income transaction'}
          onClose={() => setShowForm(false)}
          footer={<ModalFooter theme={THEMES.sky} onCancel={() => setShowForm(false)} onSubmit={handleSubmit} saving={saving} submitLabel={editing ? '✓ Update' : '✓ Record Income'} />}>
          <div className="space-y-3.5">
            <NepaliDateField label="Date" required value={form.date_bs || ''}
              onChange={v => setForm(p => ({ ...p, date_bs: v }))} onAdChange={v => setForm(p => ({ ...p, date: v }))} />

            <Field label="Category" required>
              <select value={form.category || ''} onChange={e => setForm(p => ({ ...p, category: Number(e.target.value) }))} className={inputCls}>
                <option value="">Select category…</option>
                {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            <Field label="Title" required>
              <input value={form.title || ''} onChange={e => setForm(p => ({ ...p, title: e.target.value }))} placeholder="e.g. Donation from Parents" className={inputCls} />
            </Field>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Amount (Rs.)" required>
                <input type="number" min={0} value={form.amount || ''} onChange={e => setForm(p => ({ ...p, amount: e.target.value }))} placeholder="0.00" className={inputCls} />
              </Field>
              <Field label="Payment Method">
                <select value={form.payment_method || 'Cash'} onChange={e => setForm(p => ({ ...p, payment_method: e.target.value }))} className={inputCls}>
                  {PAYMENT_MODES.map(m => <option key={m} value={m}>{m}</option>)}
                </select>
              </Field>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Source Type">
                <select value={form.source_type || 'Other'} onChange={e => setForm(p => ({ ...p, source_type: e.target.value }))} className={inputCls}>
                  {SOURCE_TYPES.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </Field>
              <Field label="Source Name">
                <input value={form.source_name || ''} onChange={e => setForm(p => ({ ...p, source_name: e.target.value }))} placeholder="Optional" className={inputCls} />
              </Field>
            </div>
            <Field label="Received From (Payer)">
              <input value={form.payer_name || ''} onChange={e => setForm(p => ({ ...p, payer_name: e.target.value }))} placeholder="e.g. Mr. Sharma" className={inputCls} />
            </Field>
            <Field label="Reference Number">
              <input value={form.reference_number || ''} onChange={e => setForm(p => ({ ...p, reference_number: e.target.value }))} placeholder="Optional" className={inputCls} />
            </Field>
            <Field label="Remarks">
              <textarea value={form.remarks || ''} onChange={e => setForm(p => ({ ...p, remarks: e.target.value }))} rows={2} placeholder="Additional notes" className={inputCls} />
            </Field>
          </div>
        </Modal>
      )}

      <DeleteConfirmModal
        open={!!deleteId}
        onCancel={() => setDeleteId(null)}
        onConfirm={handleDelete}
        deleting={deleting}
        name="Income"
      />
    </div>
  );
}
