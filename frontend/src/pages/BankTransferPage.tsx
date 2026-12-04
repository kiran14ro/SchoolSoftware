import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { accountingApi } from '../api';
import type { Voucher, VoucherItem, ChartOfAccount } from '../types';
import NepaliDateField from '../components/NepaliDateField';
import SearchableSelect from '../components/SearchableSelect';
import DeleteConfirmModal from '../components/DeleteConfirmModal';
import {
  THEMES, type Theme, themeInputCls, PageHeader, StatCard, Panel, SectionTitle,
  Th, Tr, EmptyState, Badge, Money, AddButton, RowActions, Field, Modal,
  ModalFooter, GroupLabel,
} from '../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);
const SOFT_CARD = 'p-4 rounded-2xl bg-gradient-to-br from-sky-50/80 to-indigo-50/50 border border-sky-100';

const TRANSFER_TYPES = [
  { value: 'cash_to_bank', label: 'Cash to Bank (Deposit)', color: 'from-sky-500 to-indigo-500', emoji: '💵' },
  { value: 'bank_to_cash', label: 'Bank to Cash (Withdraw)', color: 'from-amber-500 to-orange-500', emoji: '🏧' },
  { value: 'bank_to_bank', label: 'Bank to Bank Transfer', color: 'from-cyan-500 to-sky-500', emoji: '🏦' },
  { value: 'cash_to_cash', label: 'Cash to Cash Transfer', color: 'from-emerald-500 to-teal-500', emoji: '💴' },
];

export default function BankTransferPage() {
  const [data, setData] = useState<Voucher[]>([]);
  const [accounts, setAccounts] = useState<ChartOfAccount[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Voucher | null>(null);
  const [form, setForm] = useState<any>({ type: 'cash_to_bank', date_bs: '' });
  const [amount, setAmount] = useState('');
  const [fromAccount, setFromAccount] = useState(0);
  const [toAccount, setToAccount] = useState(0);
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState<number>(0);
  const [showDelete, setShowDelete] = useState(false);

  const selectedType = TRANSFER_TYPES.find(t => t.value === form.type);

  useEffect(() => {
    loadData();
    accountingApi.accounts.list().then(r => setAccounts(r.data.results || [])).catch(() => {});
  }, []);

  const loadData = () => accountingApi.vouchers.list().then(r => setData((r.data.results || []).filter((v: Voucher) => v.voucher_type === 'Contra'))).catch(() => toast.error('Failed to load'));

  const accountOptions = accounts.map(a => ({ value: a.id, label: `${a.code} - ${a.name}` }));

  const openCreate = () => {
    setEditing(null);
    setForm({ type: 'cash_to_bank', date_bs: '', description: '' });
    setAmount(''); setFromAccount(0); setToAccount(0);
    setShowModal(true);
  };

  const openEdit = (v: Voucher) => {
    setEditing(v);
    const items = v.items || [];
    const debitItem = items.find((i: VoucherItem) => Number(i.debit) > 0);
    const creditItem = items.find((i: VoucherItem) => Number(i.credit) > 0);
    setForm({ type: 'cash_to_bank', date_bs: v.date || '', description: v.description });
    setAmount(String(debitItem?.debit || creditItem?.credit || ''));
    setFromAccount(creditItem?.account || 0);
    setToAccount(debitItem?.account || 0);
    setShowModal(true);
  };

  const handleSubmit = async () => {
    if (!amount || parseFloat(amount) <= 0) { toast.error('Amount must be greater than 0'); return; }
    if (!fromAccount) { toast.error('Source account is required'); return; }
    if (!toAccount) { toast.error('Destination account is required'); return; }
    if (fromAccount === toAccount) { toast.error('Source and destination must be different'); return; }

    setSaving(true);
    try {
      const payload: any = {
        voucher_type: 'Contra',
        description: form.description || `Transfer: ${selectedType?.label || form.type}`,
        total_amount: parseFloat(amount),
        status: 'Draft',
        items: [
          { account: toAccount, debit: parseFloat(amount), credit: 0, narration: selectedType?.label || '', student: null },
          { account: fromAccount, debit: 0, credit: parseFloat(amount), narration: selectedType?.label || '', student: null },
        ],
      };
      if (form.date_bs) payload.date_bs = form.date_bs;
      if (form.date) payload.date = form.date;

      if (editing) await accountingApi.vouchers.update(editing.id, payload);
      else await accountingApi.vouchers.create(payload);
      toast.success(editing ? 'Transfer updated' : 'Transfer recorded');
      setShowModal(false); loadData();
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed to save'); }
    finally { setSaving(false); }
  };

  const handleDelete = async () => {
    try { await accountingApi.vouchers.delete(deleteId); toast.success('Transfer deleted'); setShowDelete(false); loadData(); }
    catch (err: any) { toast.error(err?.response?.data?.detail || 'Delete failed'); }
  };

  const totalTransfers = data.reduce((s, v) => s + Number(v.total_amount || 0), 0);

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={theme} emoji="🔄" title="Bank Transfers"
        subtitle="Manage cash deposits, withdrawals, and transfers — money moving happily 💙"
        decor={['💸', '✨', '💫']}
        badge={{ emoji: '🔄', value: data.length, label: 'Transfers' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={theme} emoji="💰" label="Total Moved" value={`Rs. ${totalTransfers.toLocaleString()}`} tint="bg-sky-400" />
        {TRANSFER_TYPES.map((tt, i) => {
          const count = data.filter(v => v.description?.includes(tt.label)).length;
          const total = data.filter(v => v.description?.includes(tt.label)).reduce((s, v) => s + Number(v.total_amount || 0), 0);
          return (
            <StatCard key={tt.value} dense theme={theme} emoji={tt.emoji} label={tt.label} value={`Rs. ${total.toLocaleString()}`}
              hint={`${count} transfer${count === 1 ? '' : 's'}`}
              tint={['bg-sky-400', 'bg-amber-400', 'bg-indigo-400', 'bg-emerald-400'][i] || 'bg-sky-400'} />
          );
        })}
      </div>

      <div className="space-y-2.5">
        <SectionTitle emoji="🏦" title="Transfer History"
          sub={`${data.length} contra voucher${data.length === 1 ? '' : 's'} recorded`}
          right={<AddButton theme={theme} onClick={openCreate} label="New Transfer" />} />

        <Panel>
          {data.length === 0 ? (
            <EmptyState theme={theme} emoji="🔄" title="No transfers yet"
              hint="Move cash between accounts to see transfers here."
              actionLabel="New Transfer" onAction={openCreate} />
          ) : (
            <div className="overflow-x-auto">
              <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Bank Transfers</caption>
                <thead className="border-b border-slate-100 bg-slate-50/60">
                  <tr>
                    <Th>Voucher #</Th>
                    <Th>Date</Th>
                    <Th>Description</Th>
                    <Th align="right">Amount</Th>
                    <Th>Status</Th>
                    <Th align="right">Actions</Th>
                  </tr>
                </thead>
                <tbody>
                  {data.map(t => (
                    <Tr key={t.id} theme={theme}>
                      <td className="px-3 py-2.5 font-mono text-xs text-indigo-600 font-bold">{t.voucher_no}</td>
                      <td className="px-3 py-2.5 text-xs text-slate-600 font-mono whitespace-nowrap">{t.date || '—'}</td>
                      <td className="px-3 py-2.5 text-xs text-slate-600 max-w-[260px] truncate">{t.description || '-'}</td>
                      <td className="px-3 py-2.5 text-right"><Money value={t.total_amount} tone="slate" strong /></td>
                      <td className="px-3 py-2.5">
                        <Badge tone={t.status === 'Posted' ? 'emerald' : 'amber'}>{t.status}</Badge>
                      </td>
                      <td className="px-3 py-2.5">
                        <RowActions onEdit={() => openEdit(t)} onDelete={() => { setDeleteId(t.id); setShowDelete(true); }} />
                      </td>
                    </Tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>

      {showModal && (
        <Modal wide theme={theme} emoji="🔄" title={editing ? 'Edit Transfer' : 'New Transfer'}
          subtitle="Move money between accounts"
          onClose={() => setShowModal(false)}
          footer={
            <ModalFooter theme={theme} saving={saving} onCancel={() => setShowModal(false)} onSubmit={handleSubmit}
              submitLabel={`✅ ${editing ? 'Update Transfer' : 'Record Transfer'}`} />
          }>
          <div className="space-y-3.5">
            <div className={SOFT_CARD}>
              <GroupLabel emoji="🔁">Transfer Type</GroupLabel>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3">
                {TRANSFER_TYPES.map(tt => (
                  <button key={tt.value} onClick={() => setForm({ ...form, type: tt.value })}
                    className={`p-2.5 rounded-2xl border-2 text-[11px] font-bold transition-all ${
                      form.type === tt.value
                        ? 'border-sky-300 bg-sky-50 text-sky-700 shadow-sm'
                        : 'border-slate-200 text-slate-500 hover:border-slate-300 hover:bg-slate-50'
                    }`}>
                    <span className="mr-1">{tt.emoji}</span> {tt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-50/80 to-teal-50/50 border border-emerald-100">
              <GroupLabel emoji="💰">Money Movement</GroupLabel>
              <div className="mt-3">
                <NepaliDateField label="Date" value={form.date_bs || ''} onChange={v => setForm({ ...form, date_bs: v })} onAdChange={v => setForm({ ...form, date: v })} required />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                <Field label="From Account" required>
                  <SearchableSelect className={inp} value={fromAccount} onChange={(val) => setFromAccount(Number(val))}
                    options={[{ value: 0, label: 'Select source' }, ...accountOptions]}
                    placeholder="Select..." />
                </Field>
                <Field label="To Account" required>
                  <SearchableSelect className={inp} value={toAccount} onChange={(val) => setToAccount(Number(val))}
                    options={[{ value: 0, label: 'Select destination' }, ...accountOptions]}
                    placeholder="Select..." />
                </Field>
              </div>
              <div className="mt-3 sm:w-1/2">
                <Field label="Amount (Rs.)" required>
                  <input type="number" value={amount} onChange={e => setAmount(e.target.value)}
                    className={inp} placeholder="0.00" />
                </Field>
              </div>
            </div>

            <div className={SOFT_CARD}>
              <Field label="Description">
                <textarea value={form.description || ''} onChange={e => setForm({ ...form, description: e.target.value })}
                  className={`${inp} resize-none`} rows={2} placeholder="Transfer description" />
              </Field>
            </div>
          </div>
        </Modal>
      )}

      <DeleteConfirmModal
        open={showDelete}
        onCancel={() => setShowDelete(false)}
        onConfirm={handleDelete}
        deleting={false}
        name="Transfer"
      />
    </div>
  );
}
