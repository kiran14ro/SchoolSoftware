import { apiError } from '../utils/apiError';
import { useEffect, useState } from 'react';
import { expenses } from '../api';
import type { Expense } from '../types';
import toast from 'react-hot-toast';
import NepaliDateField from '../components/NepaliDateField';
import SearchableSelect from '../components/SearchableSelect';
import DeleteConfirmModal from '../components/DeleteConfirmModal';
import {
  THEMES, type Theme, themeInputCls, PageHeader, StatCard, Panel, SectionTitle,
   Th, Tr, LoadingState, EmptyState, Badge, Money, AddButton, RowActions,
  Field, Modal, ModalFooter, GroupLabel,
} from '../components/CuteUI';
import { getLocalDateString } from '../utils/nepaliDate';
import { getLocalMonthString } from '../utils/nepaliDate';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);
const SOFT_CARD = 'p-4 rounded-2xl bg-gradient-to-br from-sky-50/80 to-indigo-50/50 border border-sky-100';

const PAYMENT_MODES = ['Cash', 'Bank', 'Card'];

const PAYMENT_META: Record<string, { tone: 'sky' | 'emerald' | 'amber' | 'rose' | 'violet' | 'indigo' | 'slate'; emoji: string }> = {
  Cash: { tone: 'amber', emoji: '💵' },
  Bank: { tone: 'sky', emoji: '🏦' },
  Card: { tone: 'violet', emoji: '💳' },
};

const CATEGORY_EMOJI = ['👨‍🏫', '💡', '💧', '🌐', '🔧', '✏️', '🚌', '🍱', '📦', '🎉'];

export default function ExpensesPage() {
  const [data, setData] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [toastMsg, setToastMsg] = useState('');

  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState<any>({ payment_mode: 'Cash' });
  const [saving, setSaving] = useState(false);

  const [deleteId, setDeleteId] = useState<number>(0);
  const [showDelete, setShowDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');

  const showToast = (msg: string) => { setToastMsg(msg); setTimeout(() => setToastMsg(''), 2500); };

  const fetchData = (params: Record<string, any> = {}) => {
    setLoading(true);
    const p: Record<string, any> = { ...params };
    if (dateFrom) p.date_from = dateFrom;
    if (dateTo) p.date_to = dateTo;
    if (categoryFilter) p.category = categoryFilter;
    expenses.list(p)
      .then(res => setData(res.data.results || []))
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchData(); }, []);

  const handleFilter = () => fetchData();
  const clearFilters = () => {
    setDateFrom(''); setDateTo(''); setCategoryFilter('');
    fetchData({});
  };

  const categories = [...new Set(data.map(e => e.category))].filter(Boolean);

  const thisMonth = getLocalMonthString();
  const thisMonthExpenses = data.filter(e => e.date?.startsWith(thisMonth));
  const totalThisMonth = thisMonthExpenses.reduce((s, e) => s + Number(e.amount), 0);

  const categoryTotals: Record<string, number> = {};
  data.forEach(e => {
    if (e.category) categoryTotals[e.category] = (categoryTotals[e.category] || 0) + Number(e.amount);
  });

  const openCreate = () => {
    setEditing(null);
    setForm({ payment_mode: 'Cash', date: getLocalDateString() });
    setShowModal(true);
  };

  const openEdit = (e: Expense) => { setEditing(e); setForm({ ...e }); setShowModal(true); };

  const handleSubmit = async () => {
    if (!form.date) { toast.error('Date is required'); return; }
    if (!form.category) { toast.error('Category is required'); return; }
    if (!form.amount || form.amount <= 0) { toast.error('Amount must be greater than 0'); return; }
    if (!form.title && !form.remarks) { toast.error('Description is required'); return; }
    setSaving(true);
    try {
      if (editing) await expenses.update(editing.id, form);
      else await expenses.create(form);
      setShowModal(false); setEditing(null); setForm({ payment_mode: 'Cash' });
      fetchData();
      showToast(editing ? 'Expense updated' : 'Expense created');
    } catch (err: any) {
      const msg = apiError(err, 'Error saving expense');
      showToast(msg);
    }
    finally { setSaving(false); }
  };

  const confirmDelete = (id: number) => { setDeleteId(id); setShowDelete(true); };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await expenses.delete(deleteId);
      setShowDelete(false);
      fetchData();
      showToast('Expense deleted');
    } catch (err: any) { showToast(err?.response?.data?.detail || 'Error deleting expense'); }
    finally { setDeleting(false); }
  };

  const totalExpenses = data.reduce((s, e) => s + Number(e.amount), 0);
  const topCategory = Object.entries(categoryTotals).sort((a, b) => b[1] - a[1])[0];

  return (
    <div className="animate-fadeIn space-y-3.5">
      {toastMsg && (
        <div className="fixed top-4 right-4 z-[100] bg-white/90 backdrop-blur-md shadow-lg border border-sky-100 rounded-2xl px-5 py-3 text-sm font-medium text-sky-700 animate-slideDown">💬 {toastMsg}</div>
      )}

      <PageHeader dense theme={theme} emoji="💸" title="Expenses"
        subtitle="Track and manage school expenses — every rupee accounted for 💙"
        decor={['🧾', '✨', '💫']}
        badge={{ emoji: '💸', value: data.length, label: 'Records' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
        <StatCard dense theme={theme} emoji="📆" label="This Month" value={`Rs. ${totalThisMonth.toLocaleString()}`} tint="bg-sky-400" hint={thisMonth} />
        <StatCard dense theme={theme} emoji="💸" label="Total Expenses" value={`Rs. ${totalExpenses.toLocaleString()}`} tint="bg-rose-400" />
        <StatCard dense theme={theme} emoji="🏷️" label="Categories" value={categories.length} tint="bg-amber-400" />
        <StatCard dense theme={theme} emoji="🧾" label="Records" value={data.length} tint="bg-emerald-400" />
      </div>

      {/* Category Breakdown */}
      {categories.length > 0 && (
        <Panel className="p-3.5">
          <SectionTitle emoji="🥧" title="Category Breakdown"
            sub={topCategory ? `Biggest spender: ${topCategory[0]}` : 'Where the money goes'} />
          <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
            {Object.entries(categoryTotals).sort((a, b) => b[1] - a[1]).map(([cat, total], i) => (
              <div key={cat} className="flex items-center justify-between gap-2 bg-white/80 border border-slate-100 rounded-2xl px-3 py-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-7 h-7 rounded-xl bg-sky-50 flex items-center justify-center text-sm shrink-0">{CATEGORY_EMOJI[i % CATEGORY_EMOJI.length]}</span>
                  <span className="text-[11px] font-semibold text-slate-600 truncate">{cat}</span>
                </div>
                <Money value={total} tone="rose" strong />
              </div>
            ))}
          </div>
        </Panel>
      )}

      {/* Filter Bar */}
      <Panel className="p-3.5">
        <div className="flex gap-3 flex-wrap items-end">
          <div className="relative z-50">
            <NepaliDateField label="📅 From Date" value={dateFrom} onChange={v => setDateFrom(v)} />
          </div>
          <div className="relative z-50">
            <NepaliDateField label="📅 To Date" value={dateTo} onChange={v => setDateTo(v)} />
          </div>
          <div className="min-w-[180px]">
            <Field label="🏷️ Category">
              <SearchableSelect className={inp} value={categoryFilter} onChange={val => setCategoryFilter(val)} options={[{ value: '', label: 'All Categories' }, ...categories.map(c => ({ value: c, label: c }))]} />
            </Field>
          </div>
          <button onClick={handleFilter}
            className={`px-4 py-2.5 bg-gradient-to-r ${theme.btn} text-white rounded-2xl text-sm font-bold shadow-lg ${theme.btnShadow} hover:shadow-xl hover:scale-105 active:scale-95 transition-all`}>
            🔍 Filter
          </button>
          <button onClick={clearFilters}
            className="px-3.5 py-2 rounded-full bg-white text-slate-500 text-xs font-bold border border-slate-100 hover:bg-slate-50 hover:text-slate-700 transition-all">
            🧹 Clear
          </button>
        </div>
      </Panel>

      {/* Expense Table */}
      <div className="space-y-2.5">
        <SectionTitle emoji="🧾" title="Expense List"
          sub={`${data.length} expense${data.length === 1 ? '' : 's'} in view`}
          right={<AddButton theme={theme} onClick={openCreate} label="Add Expense" />} />

        <Panel>
          {loading ? (
            <LoadingState theme={theme} label="Counting expenses…" />
          ) : !data.length ? (
            <EmptyState theme={theme} emoji="💸" title="No expenses found"
              hint="Track your first expense to see it here."
              actionLabel="Add Expense" onAction={openCreate} />
          ) : (
            <div className="overflow-x-auto">
              <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Expenses</caption>
                <thead className="border-b border-slate-100 bg-slate-50/60">
                  <tr>
                    <Th className="w-12">#</Th>
                    <Th>Date</Th>
                    <Th>Category</Th>
                    <Th>Description</Th>
                    <Th align="right">Amount</Th>
                    <Th>Payment Mode</Th>
                    <Th>Reference</Th>
                    <Th align="right">Actions</Th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((e, idx) => {
                    const pm = PAYMENT_META[e.payment_mode || ''] || { tone: 'slate' as const, emoji: '💠' };
                    return (
                      <Tr key={e.id} theme={theme}>
                        <td className="px-3 py-2.5 text-xs text-slate-400">{idx + 1}</td>
                        <td className="px-3 py-2.5 text-xs text-slate-600 whitespace-nowrap font-mono">{e.date || '—'}</td>
                        <td className="px-3 py-2.5"><Badge tone="sky">{e.category || '-'}</Badge></td>
                        <td className="px-3 py-2.5 text-xs text-slate-600 max-w-[180px] truncate">{e.title || e.remarks || '-'}</td>
                        <td className="px-3 py-2.5 text-right"><Money value={e.amount} tone="rose" strong /></td>
                        <td className="px-3 py-2.5"><Badge tone={pm.tone}>{pm.emoji} {e.payment_mode || '-'}</Badge></td>
                        <td className="px-3 py-2.5 text-xs text-slate-500 font-mono">{e.bill_no || '-'}</td>
                        <td className="px-3 py-2.5"><RowActions onEdit={() => openEdit(e)} onDelete={() => confirmDelete(e.id)} /></td>
                      </Tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>

      {/* Add/Edit Modal */}
      {showModal && (
        <Modal wide theme={theme} emoji="💸" title={editing ? 'Edit Expense' : 'Add Expense'}
          subtitle="Fill in the details below"
          onClose={() => setShowModal(false)}
          footer={
            <ModalFooter theme={theme} saving={saving} onCancel={() => setShowModal(false)} onSubmit={handleSubmit}
              submitLabel={`✅ ${saving ? 'Saving' : editing ? 'Update Expense' : 'Create Expense'}`} />
          }>
          <div className="space-y-3.5">
            <div className={SOFT_CARD}>
              <GroupLabel emoji="🏷️">Expense Basics</GroupLabel>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                <Field label="Category" required>
                  <SearchableSelect className={inp} value={form.category || ''} onChange={val => setForm({ ...form, category: val })} options={[{ value: '', label: 'Select Category' }, { value: 'Salary', label: 'Salary' }, { value: 'Electricity', label: 'Electricity' }, { value: 'Water', label: 'Water' }, { value: 'Internet', label: 'Internet' }, { value: 'Maintenance', label: 'Maintenance' }, { value: 'Stationery', label: 'Stationery' }, { value: 'Transport', label: 'Transport' }, { value: 'Food', label: 'Food' }, { value: 'Other', label: 'Other' }]} />
                </Field>
                <Field label="Amount (Rs.)" required>
                  <input type="number" className={inp} value={form.amount || ''} onChange={e => setForm({ ...form, amount: Number(e.target.value) })} />
                </Field>
              </div>
              <div className="mt-3">
                <Field label="Description">
                  <input className={inp} value={form.title || form.remarks || ''} onChange={e => setForm({ ...form, title: e.target.value, remarks: e.target.value })} placeholder="What is this expense for?" />
                </Field>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-50/80 to-teal-50/50 border border-emerald-100">
              <GroupLabel emoji="💳">Payment</GroupLabel>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                <Field label="Payment Method" required>
                  <SearchableSelect className={inp} value={form.payment_mode || 'Cash'} onChange={val => setForm({ ...form, payment_mode: val })} options={PAYMENT_MODES.map(m => ({ value: m, label: m }))} />
                </Field>
                <Field label="Reference No">
                  <input className={inp} value={form.bill_no || ''} onChange={e => setForm({ ...form, bill_no: e.target.value })} placeholder="Bill/Receipt #" />
                </Field>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                <div className="relative z-50">
                  <NepaliDateField label="Date" required value={form.date || ''} onChange={v => setForm({ ...form, date: v })} />
                </div>
                <Field label="Remarks">
                  <input className={inp} value={form.remarks || ''} onChange={e => setForm({ ...form, remarks: e.target.value })} />
                </Field>
              </div>
            </div>
          </div>
        </Modal>
      )}

      <DeleteConfirmModal open={showDelete} name="this expense" label="Expense" deleting={deleting} onConfirm={handleDelete} onCancel={() => setShowDelete(false)} />
    </div>
  );
}
