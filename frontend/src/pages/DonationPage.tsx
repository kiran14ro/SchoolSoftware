import { apiError } from '../utils/apiError';
import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import * as XLSX from 'xlsx';
import { incomes, incomeCategories } from '../api';
import type { Income, IncomeCategory } from '../types';
import NepaliDateField from '../components/NepaliDateField';
import DeleteConfirmModal from '../components/DeleteConfirmModal';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, Th, Tr,
  SearchInput, EmptyState, Badge, Money, Field, Modal, ModalFooter, themeInputCls,
  ACTION_EDIT, ACTION_DELETE,
} from '../components/CuteUI';
import { getLocalDateString } from '../utils/nepaliDate';

const DONATION_CODES = ['DONATION', 'GRANT', 'SPONSORSHIP'];

const PAYMENT_METHODS = [
  { label: 'Cash', value: 'Cash' },
  { label: 'Bank', value: 'Bank' },
  { label: 'Cheque', value: 'Cheque' },
  { label: 'Online Transfer', value: 'Online Transfer' },
  { label: 'QR', value: 'QR' },
  { label: 'Mobile Banking', value: 'Mobile Banking' },
  { label: 'Card', value: 'Card' },
  { label: 'eSewa', value: 'eSewa' },
  { label: 'Khalti', value: 'Khalti' },
  { label: 'IME Pay', value: 'IME Pay' },
  { label: 'Other', value: 'Other' },
];

// These must match Income.SOURCE_TYPE_CHOICES. The old Individual/Alumni
// options were not valid choices, so selecting them returned no donations.
const DONOR_TYPES = [
  { label: 'Donor', value: 'Donor' },
  { label: 'Parent', value: 'Parent' },
  { label: 'Organization', value: 'Organization' },
  { label: 'Sponsor', value: 'Sponsor' },
  { label: 'Government', value: 'Government' },
  { label: 'Student', value: 'Student' },
  { label: 'Bank', value: 'Bank' },
  { label: 'Tenant', value: 'Tenant' },
  { label: 'Customer', value: 'Customer' },
  { label: 'Other', value: 'Other' },
];

const STATUS_OPTIONS = [
  { label: 'All Statuses', value: '' },
  { label: 'Draft', value: 'Draft' },
  { label: 'Pending Approval', value: 'Pending' },
  { label: 'Approved', value: 'Approved' },
  { label: 'Posted', value: 'Posted' },
  { label: 'Cancelled', value: 'Cancelled' },
  { label: 'Reversed', value: 'Reversed' },
];

const STATUS_TONE: Record<string, 'slate' | 'amber' | 'sky' | 'emerald' | 'rose' | 'violet'> = {
  Draft: 'slate',
  Pending: 'amber',
  Approved: 'sky',
  Posted: 'emerald',
  Cancelled: 'rose',
  Reversed: 'violet',
};

const fmt = (n: any) => 'Rs. ' + Number(n || 0).toLocaleString('en-IN');

// Donations are view-only here: records come from the system, no manual entry.
const READ_ONLY = true;

export default function DonationPage() {
  const [data, setData] = useState<Income[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [donorType, setDonorType] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [methodFilter, setMethodFilter] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Income | null>(null);
  const [form, setForm] = useState<Record<string, any>>({ payment_method: 'Cash', source_type: 'Donor' });
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [donationCategories, setDonationCategories] = useState<IncomeCategory[]>([]);

  useEffect(() => {
    incomeCategories.list({ code: DONATION_CODES })
      .then(res => setDonationCategories(res.data.results || []))
      .catch(() => {});
  }, []);

  const fetchData = () => {
    setLoading(true);
    const params: Record<string, any> = { page_size: 500, category_code: DONATION_CODES };
    if (donorType) params.source_type = donorType;
    if (statusFilter) params.status = statusFilter;
    if (methodFilter) params.payment_method = methodFilter;
    incomes.list(params)
      .then(res => setData(res.data.results || []))
      .catch(() => toast.error('Failed to load donations'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchData();
  }, [donorType, statusFilter, methodFilter]);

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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.filter(d => {
      if (q) {
        const hay = [d.income_no, d.title, d.description, d.payer_name, d.source_name, d.reference_number, d.category_name].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, search]);

  const filteredTotal = filtered.reduce((s, d) => s + Number(d.total_amount || 0), 0);

  const openAdd = () => {
    setEditing(null);
    const defaultCat = donationCategories.find(c => c.code === 'DONATION');
    setForm({ payment_method: 'Cash', source_type: 'Donor', category: defaultCat?.id || '', date_bs: '', date: '' });
    setShowForm(true);
  };
  const openEdit = (row: Income) => { setEditing(row); setForm({ ...row }); setShowForm(true); };

  const handleSubmit = async () => {
    if (!form.date_bs && !form.date) { toast.error('Date is required'); return; }
    if (!form.category) { toast.error('Please select a category'); return; }
    if (!form.title) { toast.error('Title is required'); return; }
    if (!form.amount || form.amount <= 0) { toast.error('Amount must be greater than 0'); return; }
    setSaving(true);
    try {
      if (editing) { await incomes.update(editing.id, form); toast.success('Income updated'); }
      else { await incomes.create(form); toast.success('Donation recorded'); }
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
      'Donor Type': d.source_type,
      Method: d.payment_method,
      Amount: Number(d.total_amount || 0),
      Status: d.status,
      Remarks: d.remarks,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [{ wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 16 }, { wch: 30 }, { wch: 20 }, { wch: 14 }, { wch: 14 }, { wch: 12 }, { wch: 10 }, { wch: 30 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Donations');
    XLSX.writeFile(wb, `donations-${getLocalDateString()}.xlsx`);
    toast.success('Exported to Excel');
  };

  return (
    <div className="donation-page animate-fadeIn space-y-3.5">
      <PageHeader dense theme={THEMES.sky} emoji="🎁" title="Donations"
        subtitle="Track every generous donation your school receives — thank you! 💙"
        badge={{ emoji: '💝', value: fmt(totals.total), label: 'Total Donations' }}
        decor={['🎁', '✨', '💝']} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={THEMES.sky} emoji="📅" label="Today" value={fmt(totals.today)} tint="bg-sky-400" />
        <StatCard dense theme={THEMES.sky} emoji="📆" label="This Month" value={fmt(totals.month)} tint="bg-indigo-400" />
        <StatCard dense theme={THEMES.sky} emoji="✅" label="Posted" value={fmt(totals.posted)} tint="bg-emerald-400" />
        <StatCard dense theme={THEMES.sky} emoji="⏳" label="Pending Approval" value={String(totals.pending)} tint="bg-amber-400" />
        <StatCard dense theme={THEMES.sky} emoji="🧾" label="Transactions" value={totals.count} tint="bg-violet-400" />
      </div>

      <Panel>
        <div className="donation-filters grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-[minmax(220px,1.5fr)_repeat(3,minmax(150px,1fr))_auto] items-end gap-2 p-3">
          <div className="w-full">
            <SearchInput value={search} onChange={setSearch} placeholder="Search receipt, donor, title..." />
          </div>
          <select value={donorType} onChange={e => setDonorType(e.target.value)} className={`${themeInputCls(THEMES.sky)} w-full`}>
            <option value="">All Donor Types</option>
            {DONOR_TYPES.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className={`${themeInputCls(THEMES.sky)} w-full`}>
            {STATUS_OPTIONS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
          <select value={methodFilter} onChange={e => setMethodFilter(e.target.value)} className={`${themeInputCls(THEMES.sky)} w-full`}>
            <option value="">All Payment Methods</option>
            {PAYMENT_METHODS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>
          <div className="donation-filter-actions flex items-center justify-end gap-2 sm:col-span-2 xl:col-span-1">
            <button onClick={exportExcel}
              className="px-3 py-2.5 text-xs font-bold text-slate-600 bg-white border border-slate-200 rounded-2xl hover:bg-slate-50 transition-all flex items-center gap-1.5">
              📥 Export
            </button>
            {!READ_ONLY && (
              <button onClick={openAdd}
                className="px-3.5 py-2.5 bg-gradient-to-r from-sky-500 to-indigo-500 text-white text-xs font-bold rounded-2xl shadow-lg shadow-sky-200/50 hover:shadow-xl hover:scale-105 active:scale-95 transition-all">
                ➕ Add Donation
              </button>
            )}
          </div>
        </div>
      </Panel>

      <Panel>
        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between gap-3 flex-wrap">
          <SectionTitle emoji="📋" title="Donation Records"
            sub={`${filtered.length} record${filtered.length === 1 ? '' : 's'} · total ${fmt(filteredTotal)}`} />
          <Badge tone="emerald">💝 {fmt(filteredTotal)}</Badge>
        </div>

        {loading ? (
          <div className="p-3 space-y-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex items-center gap-2.5">
                {Array.from({ length: 8 }).map((__, j) => (
                  <div key={j} className="h-3 rounded-full bg-slate-100 animate-pulse flex-1" style={{ maxWidth: j === 5 ? 70 : undefined }} />
                ))}
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState theme={THEMES.sky} emoji="🎁" title="No donation records found"
            hint={READ_ONLY ? 'Records appear here automatically from the system' : 'Try adjusting filters or add a new donation'}
            actionLabel={!READ_ONLY ? '＋ Add Donation' : undefined} onAction={!READ_ONLY ? openAdd : undefined} />
        ) : (
          <div className="overflow-x-auto">
            <table className="cute-table w-full text-xs"><caption className="cute-caption">📋 Donations</caption>
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  <Th className="w-10">#</Th>
                  <Th>🧾 Receipt</Th>
                  <Th>📅 Date</Th>
                  <Th>🏷️ Category</Th>
                  <Th>📝 Title</Th>
                  <Th>👤 Donor</Th>
                  <Th>💳 Method</Th>
                  <Th align="right">💰 Amount</Th>
                  <Th>⭐ Status</Th>
                  <Th align="right">🎀 Actions</Th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((row, idx) => (
                  <Tr key={row.id} theme={THEMES.sky}>
                    <td className="px-3 py-2.5">
                      <span className="w-8 h-8 rounded-xl flex items-center justify-center text-[11px] font-extrabold bg-gradient-to-br from-sky-100 to-indigo-100 text-sky-600">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="font-mono text-[10px] font-extrabold bg-sky-50 text-sky-700 border border-sky-100 px-2 py-0.5 rounded-lg whitespace-nowrap">{row.income_no}</span>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <p className="text-[10px] font-bold text-slate-700">{row.date_bs || '-'}</p>
                      <p className="text-[9px] text-slate-400">{row.date || ''}</p>
                    </td>
                    <td className="px-3 py-2.5"><Badge tone="rose">{row.category_name}</Badge></td>
                    <td className="px-3 py-2.5">
                      <p className="text-[10px] font-bold text-slate-700 truncate max-w-[140px]">{row.title}</p>
                      {row.description && <p className="text-[9px] text-slate-400 truncate max-w-[140px]">{row.description}</p>}
                    </td>
                    <td className="px-3 py-2.5 max-w-[110px]">
                      <p className="text-[10px] font-semibold text-slate-600 truncate">{row.payer_name || row.source_name || '-'}</p>
                      {row.source_type && <p className="text-[9px] text-slate-400">{row.source_type}</p>}
                    </td>
                    <td className="px-3 py-2.5 text-[10px] text-slate-600 whitespace-nowrap">{row.payment_method}</td>
                    <td className="px-3 py-2.5 text-right">
                      <Money value={Number(row.total_amount || row.amount)} tone="emerald" strong />
                    </td>
                    <td className="px-3 py-2.5"><Badge tone={STATUS_TONE[row.status] || 'slate'}>{row.status_display || row.status}</Badge></td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center justify-end gap-1">
                        {!READ_ONLY && (
                          <>
                            <button onClick={() => openEdit(row)} title="Edit"
                              className="ACTION_EDIT">✏️ Edit</button>
                            <button onClick={() => setDeleteId(row.id)} title="Delete"
                              className="p-1.5 rounded-xl bg-rose-50 text-rose-500 hover:bg-rose-100 transition-colors">🗑️</button>
                          </>
                        )}
                      </div>
                    </td>
                  </Tr>
                ))}
              </tbody>
              {filtered.length > 0 && (
                <tfoot>
                  <tr className="bg-slate-50/80 border-t border-slate-100">
                    <td colSpan={7} className="px-3 py-2.5 text-right text-[10px] font-extrabold text-slate-400 uppercase tracking-wide">Total ({filtered.length})</td>
                    <td className="px-3 py-2.5 text-right"><Money value={filteredTotal} tone="emerald" strong /></td>
                    <td colSpan={2} />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </Panel>

      {showForm && !READ_ONLY && (
        <Modal theme={THEMES.sky} wide emoji={editing ? '✏️' : '➕'}
          title={editing ? 'Edit Donation' : 'Record New Donation'}
          subtitle={editing?.income_no || 'Create a donation transaction'}
          onClose={() => setShowForm(false)}
          footer={
            <ModalFooter theme={THEMES.sky} onCancel={() => setShowForm(false)} onSubmit={handleSubmit} saving={saving}
              submitLabel={editing ? '✓ Update' : '✓ Record Donation'} />
          }>
          <div className="space-y-4">
            <NepaliDateField label="Date *" value={form.date_bs || ''} onChange={v => setForm(p => ({ ...p, date_bs: v }))} onAdChange={v => setForm(p => ({ ...p, date: v }))} required />
            <Field label="Category" required>
              <select value={form.category || ''} onChange={e => setForm(p => ({ ...p, category: Number(e.target.value) }))} className={themeInputCls(THEMES.sky)}>
                <option value="">Select category...</option>
                {donationCategories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            <Field label="Title" required>
              <input value={form.title || ''} onChange={e => setForm(p => ({ ...p, title: e.target.value }))} placeholder="e.g. Donation from Parents" className={themeInputCls(THEMES.sky)} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Amount (Rs.)" required>
                <input type="number" min={0} value={form.amount || ''} onChange={e => setForm(p => ({ ...p, amount: e.target.value }))} placeholder="0.00" className={themeInputCls(THEMES.sky)} />
              </Field>
              <Field label="Payment Method">
                <select value={form.payment_method || 'Cash'} onChange={e => setForm(p => ({ ...p, payment_method: e.target.value }))} className={themeInputCls(THEMES.sky)}>
                  {PAYMENT_METHODS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
                </select>
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Donor Type">
                <select value={form.source_type || 'Donor'} onChange={e => setForm(p => ({ ...p, source_type: e.target.value }))} className={themeInputCls(THEMES.sky)}>
                  {DONOR_TYPES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </Field>
              <Field label="Donor Name">
                <input value={form.source_name || ''} onChange={e => setForm(p => ({ ...p, source_name: e.target.value }))} placeholder="Optional" className={themeInputCls(THEMES.sky)} />
              </Field>
            </div>
            <Field label="Received From (Payer)">
              <input value={form.payer_name || ''} onChange={e => setForm(p => ({ ...p, payer_name: e.target.value }))} placeholder="e.g. Mr. Sharma" className={themeInputCls(THEMES.sky)} />
            </Field>
            <Field label="Reference Number">
              <input value={form.reference_number || ''} onChange={e => setForm(p => ({ ...p, reference_number: e.target.value }))} placeholder="Optional" className={themeInputCls(THEMES.sky)} />
            </Field>
            <Field label="Remarks">
              <textarea value={form.remarks || ''} onChange={e => setForm(p => ({ ...p, remarks: e.target.value }))} rows={2} placeholder="Additional notes" className={`${themeInputCls(THEMES.sky)} resize-none`} />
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
