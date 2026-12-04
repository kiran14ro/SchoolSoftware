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
  GroupLabel,
} from '../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);
const SOFT_CARD = 'p-4 rounded-2xl bg-gradient-to-br from-sky-50/80 to-indigo-50/50 border border-sky-100';

const ENTRY_TYPES = ['Payment', 'Receipt', 'Journal', 'Contra', 'Debit Note', 'Credit Note'];

const ENTRY_META: Record<string, { tone: 'sky' | 'emerald' | 'amber' | 'rose' | 'violet' | 'indigo' | 'slate'; emoji: string }> = {
  Payment: { tone: 'rose', emoji: '💸' },
  Receipt: { tone: 'emerald', emoji: '💰' },
  Journal: { tone: 'sky', emoji: '📒' },
  Contra: { tone: 'indigo', emoji: '🔄' },
  'Debit Note': { tone: 'amber', emoji: '📉' },
  'Credit Note': { tone: 'violet', emoji: '📈' },
};

export default function JournalEntryPage() {
  const [data, setData] = useState<Voucher[]>([]);
  const [accounts, setAccounts] = useState<ChartOfAccount[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Voucher | null>(null);
  const [form, setForm] = useState<any>({});
  const [lines, setLines] = useState<any[]>([
    { account: 0, debit: '', credit: '', narration: '' },
    { account: 0, debit: '', credit: '', narration: '' },
  ]);
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState<number>(0);
  const [showDelete, setShowDelete] = useState(false);
  const [typeFilter, setTypeFilter] = useState('');

  const filteredData = typeFilter ? data.filter(e => e.voucher_type === typeFilter) : data;

  const totalDebit = lines.reduce((s, l) => s + (parseFloat(l.debit) || 0), 0);
  const totalCredit = lines.reduce((s, l) => s + (parseFloat(l.credit) || 0), 0);
  const isBalanced = Math.abs(totalDebit - totalCredit) < 0.01 && totalDebit > 0;

  useEffect(() => {
    loadData();
    accountingApi.accounts.list().then(r => setAccounts(r.data.results || [])).catch(() => {});
  }, []);

  const loadData = () => accountingApi.vouchers.list().then(r => setData(r.data.results || [])).catch(() => toast.error('Failed to load'));

  const addLine = () => setLines([...lines, { account: 0, debit: '', credit: '', narration: '' }]);

  const updateLine = (idx: number, field: string, value: any) => {
    setLines(lines.map((l, i) => i === idx ? { ...l, [field]: value } : l));
  };

  const removeLine = (idx: number) => {
    if (lines.length <= 2) { toast.error('Minimum 2 lines required'); return; }
    setLines(lines.filter((_, i) => i !== idx));
  };

  const accountOptions = accounts.map(a => ({ value: a.id, label: `${a.code} - ${a.name}` }));

  const openCreate = () => {
    setEditing(null);
    setForm({ date_bs: '', type: 'Journal', ref_no: '', description: '' });
    setLines([
      { account: 0, debit: '', credit: '', narration: '' },
      { account: 0, debit: '', credit: '', narration: '' },
    ]);
    setShowModal(true);
  };

  const openEdit = (v: Voucher) => {
    setEditing(v);
    setForm({ date_bs: v.date || '', type: v.voucher_type, ref_no: v.ref_no, description: v.description });
    setLines((v.items || []).map((item: VoucherItem) => ({
      account: item.account, debit: item.debit ? String(item.debit) : '', credit: item.credit ? String(item.credit) : '', narration: item.narration || ''
    })));
    setShowModal(true);
  };

  const handleSubmit = async () => {
    if (!form.type) { toast.error('Entry type is required'); return; }
    if (!isBalanced) { toast.error('Debit and Credit must be equal'); return; }
    if (lines.some(l => !l.account || l.account === 0)) { toast.error('All lines must have an account'); return; }

    setSaving(true);
    try {
      const payload: any = {
        voucher_type: form.type,
        description: form.description || '',
        ref_no: form.ref_no || '',
        total_amount: totalDebit,
        status: 'Draft',
        items: lines.map(l => ({ account: l.account, debit: parseFloat(l.debit) || 0, credit: parseFloat(l.credit) || 0, narration: l.narration || '', student: null })),
      };
      if (form.date) payload.date = form.date;
      if (form.date_bs) payload.date_bs = form.date_bs;

      if (editing) await accountingApi.vouchers.update(editing.id, payload);
      else await accountingApi.vouchers.create(payload);
      toast.success(editing ? 'Entry updated' : 'Entry created');
      setShowModal(false); loadData();
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed to save'); }
    finally { setSaving(false); }
  };

  const handleDelete = async () => {
    try { await accountingApi.vouchers.delete(deleteId); toast.success('Entry deleted'); setShowDelete(false); loadData(); }
    catch (err: any) { toast.error(err?.response?.data?.detail || 'Delete failed'); }
  };

  const totalAmount = data.reduce((s, e) => s + Number(e.total_amount || 0), 0);
  const postedCount = data.filter(e => e.status === 'Posted').length;

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={theme} emoji="📒" title="Journal Entries"
        subtitle="Manage accounting journal entries and vouchers — balanced and happy 💙"
        decor={['📚', '✨', '💫']}
        badge={{ emoji: '📒', value: data.length, label: 'Entries' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        <StatCard dense theme={theme} emoji="📒" label="Total Entries" value={data.length} tint="bg-sky-400" />
        <StatCard dense theme={theme} emoji="💰" label="Total Debit" value={`Rs. ${totalAmount.toLocaleString()}`} tint="bg-emerald-400" />
        <StatCard dense theme={theme} emoji="✅" label="Posted" value={postedCount} tint="bg-indigo-400" hint="of all entries" />
      </div>

      <Panel className="p-3.5">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[200px]">
            <Field label="🎯 Entry Type">
              <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)} className={inp}>
                <option value="">All Types</option>
                {ENTRY_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </Field>
          </div>
          <div className="flex-1" />
          <Badge tone="sky">👀 Showing {filteredData.length} of {data.length}</Badge>
          <AddButton theme={theme} onClick={openCreate} label="New Entry" />
        </div>
      </Panel>

      <div className="space-y-2.5">
        <SectionTitle emoji="📚" title="Entry History"
          sub={`${filteredData.length} voucher${filteredData.length === 1 ? '' : 's'} in view`} />

        <Panel>
          {filteredData.length === 0 ? (
            <EmptyState theme={theme} emoji="📒" title="No journal entries yet"
              hint="Create your first journal entry to get started."
              actionLabel="New Entry" onAction={openCreate} />
          ) : (
            <div className="overflow-x-auto">
              <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Journal Entries</caption>
                <thead className="border-b border-slate-100 bg-slate-50/60">
                  <tr>
                    <Th>Voucher #</Th>
                    <Th>Date</Th>
                    <Th>Type</Th>
                    <Th>Description</Th>
                    <Th align="right">Amount</Th>
                    <Th>Status</Th>
                    <Th align="right">Actions</Th>
                  </tr>
                </thead>
                <tbody>
                  {filteredData.map(entry => {
                    const meta = ENTRY_META[entry.voucher_type] || { tone: 'slate' as const, emoji: '📄' };
                    return (
                      <Tr key={entry.id} theme={theme}>
                        <td className="px-3 py-2.5 font-mono text-xs text-sky-600 font-bold">{entry.voucher_no}</td>
                        <td className="px-3 py-2.5 text-xs text-slate-600 font-mono whitespace-nowrap">{entry.date || '—'}</td>
                        <td className="px-3 py-2.5"><Badge tone={meta.tone}>{meta.emoji} {entry.voucher_type}</Badge></td>
                        <td className="px-3 py-2.5 text-xs text-slate-600 max-w-[220px] truncate">{entry.description || '-'}</td>
                        <td className="px-3 py-2.5 text-right"><Money value={entry.total_amount} tone="slate" strong /></td>
                        <td className="px-3 py-2.5">
                          <Badge tone={entry.status === 'Posted' ? 'emerald' : entry.status === 'Cancelled' ? 'rose' : 'amber'}>{entry.status}</Badge>
                        </td>
                        <td className="px-3 py-2.5">
                          <RowActions onEdit={() => openEdit(entry)} onDelete={() => { setDeleteId(entry.id); setShowDelete(true); }} />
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

      {showModal && (
        <Modal wide theme={theme} emoji="📒" title={editing ? 'Edit Entry' : 'New Journal Entry'}
          subtitle="Keep every debit matched with its credit"
          onClose={() => setShowModal(false)}
          footer={
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Badge tone={isBalanced ? 'emerald' : 'rose'}>
                  {isBalanced ? '✅ Balanced' : '⚠️ Unbalanced'}
                </Badge>
                <p className="text-[11px] text-slate-400 font-semibold hidden sm:block">
                  Dr Rs. {totalDebit.toLocaleString()} · Cr Rs. {totalCredit.toLocaleString()}
                </p>
              </div>
              <div className="flex gap-2">
                <button onClick={() => setShowModal(false)} className="px-4 py-2 text-sm font-semibold text-slate-500 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition-colors">Cancel</button>
                <button onClick={handleSubmit} disabled={saving || !isBalanced}
                  className={`px-5 py-2 text-sm font-bold bg-gradient-to-r ${theme.btn} text-white rounded-xl shadow-lg ${theme.btnShadow} hover:shadow-xl transition-all disabled:opacity-50`}>
                  {saving ? 'Saving…' : editing ? '✅ Update Entry' : '✅ Post Entry'}
                </button>
              </div>
            </div>
          }>
          <div className="space-y-3.5">
            <div className={SOFT_CARD}>
              <GroupLabel emoji="📋">Entry Details</GroupLabel>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
                <div className="relative z-50">
                  <NepaliDateField label="Date" value={form.date_bs || ''} onChange={v => setForm({ ...form, date_bs: v })} onAdChange={v => setForm({ ...form, date: v })} />
                </div>
                <Field label="Entry Type" required>
                  <select value={form.type || ''} onChange={e => setForm({ ...form, type: e.target.value })} className={inp}>
                    {ENTRY_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                </Field>
                <Field label="Reference">
                  <input type="text" value={form.ref_no || ''} onChange={e => setForm({ ...form, ref_no: e.target.value })}
                    className={inp} placeholder="Optional" />
                </Field>
              </div>
              <div className="mt-3">
                <Field label="Description">
                  <input type="text" value={form.description || ''} onChange={e => setForm({ ...form, description: e.target.value })}
                    className={inp} placeholder="Entry description" />
                </Field>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-50/80 to-teal-50/50 border border-emerald-100">
              <div className="flex items-center justify-between gap-3">
                <GroupLabel emoji="📊">Journal Lines</GroupLabel>
                <button onClick={addLine}
                  className={`px-3 py-1.5 text-[11px] bg-gradient-to-r ${theme.btn} text-white rounded-xl font-bold ${theme.btnShadow} shadow-md hover:shadow-lg hover:scale-105 active:scale-95 transition-all`}>
                    ＋ Add Line
                </button>
              </div>

              <div className="mt-3 border border-slate-200 rounded-2xl overflow-hidden bg-white/70">
                <div className="overflow-x-auto">
                  <table className="cute-table w-full text-[11px]"><caption className="cute-caption">📋 Journal Entries</caption>
                    <thead className="border-b border-slate-100 bg-slate-50/60">
                      <tr>
                        <Th>Account</Th>
                        <Th align="right" className="w-28">Debit (Rs.)</Th>
                        <Th align="right" className="w-28">Credit (Rs.)</Th>
                        <Th>Narration</Th>
                        <Th className="w-8" />
                      </tr>
                    </thead>
                    <tbody>
                      {lines.map((line, idx) => (
                        <tr key={idx} className="border-b border-slate-50 last:border-0">
                          <td className="px-2 py-1.5">
                            <SearchableSelect value={line.account || 0} onChange={(val) => updateLine(idx, 'account', Number(val))}
                              options={[{ value: 0, label: 'Select account' }, ...accountOptions]}
                              className="w-full px-2.5 py-1.5 text-[11px] rounded-xl border border-slate-200 bg-white" placeholder="Select..." />
                          </td>
                          <td className="px-2 py-1.5">
                            <input type="number" value={line.debit} onChange={e => updateLine(idx, 'debit', e.target.value)}
                              className="w-full px-2 py-1.5 border border-slate-200 rounded-xl text-right font-mono focus:ring-1 focus:ring-sky-300"
                              placeholder="0" />
                          </td>
                          <td className="px-2 py-1.5">
                            <input type="number" value={line.credit} onChange={e => updateLine(idx, 'credit', e.target.value)}
                              className="w-full px-2 py-1.5 border border-slate-200 rounded-xl text-right font-mono focus:ring-1 focus:ring-sky-300"
                              placeholder="0" />
                          </td>
                          <td className="px-2 py-1.5">
                            <input type="text" value={line.narration} onChange={e => updateLine(idx, 'narration', e.target.value)}
                              className="w-full px-2 py-1.5 border border-slate-200 rounded-xl focus:ring-1 focus:ring-sky-300"
                              placeholder="Line description" />
                          </td>
                          <td className="px-1 py-1.5">
                            <button onClick={() => removeLine(idx)} className="p-1.5 rounded-xl bg-rose-50 text-rose-500 hover:bg-rose-100 transition-colors">
                              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-50/80 font-semibold border-t border-slate-200">
                        <td className="px-3 py-2 text-right text-[11px] text-slate-500">Total</td>
                        <td className="px-3 py-2 text-right"><Money value={totalDebit} tone="emerald" strong /></td>
                        <td className="px-3 py-2 text-right"><Money value={totalCredit} tone="rose" strong /></td>
                        <td className="px-3 py-2">
                          {isBalanced ? (
                            <span className="text-emerald-600 text-[10px] font-bold">✅ Balanced</span>
                          ) : (
                            <span className="text-rose-600 text-[10px] font-bold">⚠️ Unbalanced (Diff: Rs. {Math.abs(totalDebit - totalCredit).toLocaleString()})</span>
                          )}
                        </td>
                        <td />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </Modal>
      )}

      <DeleteConfirmModal
        open={showDelete}
        onCancel={() => setShowDelete(false)}
        onConfirm={handleDelete}
        deleting={false}
        name="Journal Entry"
      />
    </div>
  );
}
