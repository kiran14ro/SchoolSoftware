import { useEffect, useState } from 'react';
import { bankAccountApi } from '../api';
import toast from 'react-hot-toast';
import type { BankAccount } from '../types';
import SearchableSelect from '../components/SearchableSelect';
import DeleteConfirmModal from '../components/DeleteConfirmModal';
import {
  THEMES, type Theme, themeInputCls, PageHeader, StatCard, Panel, SectionTitle,
  LoadingState, EmptyState, StatusPill, Badge, Money, AddButton, RowActions,
  Field, ToggleRow, Modal, ModalFooter, GroupLabel,
} from '../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);
const SOFT_CARD = 'p-4 rounded-2xl bg-gradient-to-br from-sky-50/80 to-indigo-50/50 border border-sky-100';

const empty = { bank_name: '', account_name: '', account_no: '', account_type: 'savings', branch: '', opening_balance: 0, current_balance: 0, is_active: true, notes: '' };

const TYPE_META: Record<string, { label: string; emoji: string; tone: 'sky' | 'emerald' | 'amber' | 'rose' | 'violet' | 'indigo' | 'slate' }> = {
  savings: { label: 'Savings', emoji: '🐖', tone: 'emerald' },
  current: { label: 'Current', emoji: '💼', tone: 'sky' },
  fixed_deposit: { label: 'Fixed Deposit', emoji: '🔒', tone: 'indigo' },
  loan: { label: 'Loan', emoji: '🏦', tone: 'rose' },
};

export default function BankAccountsPage() {
  const [data, setData] = useState<BankAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [show, setShow] = useState(false);
  const [editing, setEditing] = useState<BankAccount | null>(null);
  const [form, setForm] = useState(empty);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);

  const confirmDelete = (id: number, name: string) => {
    setDeleteTarget({ id, name });
    setShowDeleteConfirm(true);
  };

  const load = async () => {
    setLoading(true);
    try { const r = await bankAccountApi.list(); setData(r.data.results || []); } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed to load'); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const totalBalance = data.reduce((sum, a) => sum + Number(a.current_balance || 0), 0);

  const openAdd = () => { setEditing(null); setForm(empty); setShow(true); };
  const openEdit = (a: BankAccount) => {
    setEditing(a);
    setForm({ bank_name: a.bank_name, account_name: a.account_name, account_no: a.account_no, account_type: a.account_type, branch: a.branch || '', opening_balance: a.opening_balance, current_balance: a.current_balance, is_active: a.is_active, notes: '' });
    setShow(true);
  };

  const save = async () => {
    if (!form.bank_name || !form.account_no) { toast.error('Bank name and account number required'); return; }
    try {
      if (editing) { await bankAccountApi.update(editing.id, form as any); toast.success('Updated'); }
      else { await bankAccountApi.create(form as any); toast.success('Created'); }
      setShow(false); load();
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Save failed'); }
  };

  const remove = async (id: number) => {
    try { await bankAccountApi.delete(id); toast.success('Deleted'); load(); setShowDeleteConfirm(false); } catch (err: any) { toast.error(err?.response?.data?.detail || 'Delete failed'); }
  };

  const activeAccounts = data.filter(a => a.is_active).length;
  const totalOpening = data.reduce((s, a) => s + Number(a.opening_balance || 0), 0);

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={theme} emoji="🏦" title="Bank Accounts"
        subtitle="Manage bank accounts and balances — watch every rupee 💙"
        decor={['💳', '✨', '💫']}
        badge={{ emoji: '🏦', value: loading ? '—' : data.length, label: 'Accounts' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        <StatCard dense theme={theme} emoji="💰" label="Total Balance" value={loading ? '—' : `Rs. ${totalBalance.toLocaleString()}`} tint="bg-emerald-400" />
        <StatCard dense theme={theme} emoji="🏦" label="Accounts" value={loading ? '—' : data.length} tint="bg-sky-400" />
        <StatCard dense theme={theme} emoji="🌱" label="Opening Balance" value={loading ? '—' : `Rs. ${totalOpening.toLocaleString()}`} tint="bg-amber-400" />
      </div>

      <div className="space-y-2.5">
        <SectionTitle emoji="💳" title="Your Accounts"
          sub={`${activeAccounts} active of ${data.length} account${data.length === 1 ? '' : 's'}`}
          right={<AddButton theme={theme} onClick={openAdd} label="Add Account" />} />

        <Panel>
          {loading ? (
            <LoadingState theme={theme} label="Counting balances…" />
          ) : data.length === 0 ? (
            <EmptyState theme={theme} emoji="🏦" title="No bank accounts added yet"
              hint="Add your first bank account to track balances."
              actionLabel="Add Account" onAction={openAdd} />
          ) : (
            <div className="p-3 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {data.map(a => {
                const meta = TYPE_META[a.account_type] || { label: a.account_type, emoji: '🏦', tone: 'slate' as const };
                return (
                  <div key={a.id}
                    className="group relative bg-white/80 backdrop-blur-md rounded-2xl border border-white shadow-[0_6px_20px_-8px_rgba(56,189,248,0.35)] p-3.5 hover:-translate-y-0.5 hover:shadow-lg transition-all duration-200">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-sky-400 to-indigo-500 text-white flex items-center justify-center text-lg shadow-md shrink-0">🏦</span>
                        <div className="min-w-0">
                          <p className="font-bold text-slate-800 text-sm truncate">{a.bank_name}</p>
                          <p className="text-[11px] text-slate-400 truncate">{a.account_name}</p>
                        </div>
                      </div>
                      <RowActions onEdit={() => openEdit(a)} onDelete={() => confirmDelete(a.id, a.bank_name)} />
                    </div>

                    <div className="mt-2.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-slate-400 font-semibold">Account No</span>
                        <span className="font-mono text-slate-700 font-bold truncate">{a.account_no}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-slate-400 font-semibold">Type</span>
                        <Badge tone={meta.tone}>{meta.emoji} {meta.label}</Badge>
                      </div>
                      {a.branch && (
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-slate-400 font-semibold">Branch</span>
                          <span className="text-slate-700 font-medium truncate">{a.branch}</span>
                        </div>
                      )}
                    </div>

                    <div className="mt-2.5 pt-2.5 border-t border-sky-100 flex items-end justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">Current Balance</p>
                        <Money value={a.current_balance} tone="emerald" strong />
                      </div>
                      <StatusPill active={a.is_active} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Panel>
      </div>

      {show && (
        <Modal wide theme={theme} emoji="🏦" title={editing ? 'Edit Account' : 'Add Bank Account'}
          subtitle="Where the school money lives"
          onClose={() => setShow(false)}
          footer={
            <ModalFooter theme={theme} onCancel={() => setShow(false)} onSubmit={save}
              submitLabel={`✅ ${editing ? 'Update Account' : 'Create Account'}`} />
          }>
          <div className="space-y-3.5">
            <div className={SOFT_CARD}>
              <GroupLabel emoji="🏦">Account Details</GroupLabel>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                <Field label="Bank Name" required>
                  <input className={inp} value={form.bank_name} onChange={e => setForm({ ...form, bank_name: e.target.value })} placeholder="e.g. Nabil Bank" />
                </Field>
                <Field label="Account Name" required>
                  <input className={inp} value={form.account_name} onChange={e => setForm({ ...form, account_name: e.target.value })} placeholder="School name" />
                </Field>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                <Field label="Account No" required>
                  <input className={inp} value={form.account_no} onChange={e => setForm({ ...form, account_no: e.target.value })} />
                </Field>
                <Field label="Type">
                  <SearchableSelect className={inp} value={form.account_type} onChange={(val) => setForm({ ...form, account_type: val })}
                    placeholder="Select"
                    options={[
                      { value: 'savings', label: 'Savings' },
                      { value: 'current', label: 'Current' },
                      { value: 'fixed_deposit', label: 'Fixed Deposit' },
                      { value: 'loan', label: 'Loan' }
                    ]} />
                </Field>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-50/80 to-teal-50/50 border border-emerald-100">
              <GroupLabel emoji="💰">Branch &amp; Balance</GroupLabel>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                <Field label="Branch">
                  <input className={inp} value={form.branch} onChange={e => setForm({ ...form, branch: e.target.value })} placeholder="Branch name" />
                </Field>
                <Field label="Opening Balance (Rs.)">
                  <input className={inp} type="number" value={form.opening_balance} onChange={e => setForm({ ...form, opening_balance: Number(e.target.value) })} />
                </Field>
              </div>
            </div>

            <ToggleRow checked={form.is_active} onChange={v => setForm({ ...form, is_active: v })}
              title="💚 Active account" sub="This account is currently in use" />
          </div>
        </Modal>
      )}
      <DeleteConfirmModal open={showDeleteConfirm} name={deleteTarget?.name || ''} label="Bank Account" onConfirm={() => remove(deleteTarget!.id)} onCancel={() => setShowDeleteConfirm(false)} />
    </div>
  );
}
