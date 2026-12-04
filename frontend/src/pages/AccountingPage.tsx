import { useEffect, useState } from 'react';
import { accountingApi, schoolSetup } from '../api';
import type { ChartOfAccount, Voucher, LedgerReport, BankReconciliation, FiscalYear, PaginatedResponse } from '../types';
import NepaliDateField from '../components/NepaliDateField';
import SearchableSelect from '../components/SearchableSelect';
import toast from 'react-hot-toast';
import DeleteConfirmModal from '../components/DeleteConfirmModal';
import {
  inputCls, THEMES, PageHeader, StatCard, TabCards, Panel, SectionTitle, Th, Tr,
  EmptyState, LoadingState, Badge, Money, AddButton, RowActions, Field, ToggleRow,
  GroupLabel, StatusPill, Modal, ModalFooter,
  ACTION_EDIT, ACTION_DELETE,
} from '../components/CuteUI';

const ACCOUNT_TYPE_EMOJI: Record<string, string> = {
  Asset: '🏦', Liability: '📉', Income: '💵', Expense: '💸', Equity: '🏛️',
};

const VOUCHER_TYPE_EMOJI: Record<string, string> = {
  Receipt: '📥', Payment: '📤', Journal: '📒', Contra: '🔁', DebitNote: '📝', CreditNote: '📄',
};

export default function AccountingPage() {
  const [tab, setTab] = useState('accounts');
  const [toastMsg, setToastMsg] = useState('');

  const showToast = (msg: string) => { setToastMsg(msg); setTimeout(() => setToastMsg(''), 2500); };

  const tabs = [
    { key: 'accounts', label: 'Chart of Accounts', desc: 'Manage account hierarchy', emoji: '🏦' },
    { key: 'vouchers', label: 'Vouchers', desc: 'Journal entry records', emoji: '📒' },
    { key: 'ledger', label: 'Ledger', desc: 'Account ledgers & reports', emoji: '📊' },
    { key: 'bankrec', label: 'Bank Reconciliation', desc: 'Bank statement matching', emoji: '🏛️' },
  ];

  return (
    <div className="fin-dash animate-fadeIn">
      <PageHeader dense theme={THEMES.sky} emoji="🧮" title="Accounting" decor={['🧾', '✨', '💫']}
        subtitle="Manage journal entries, ledger accounts, and financial reports"
        badge={{ emoji: '📚', value: tabs.length, label: 'Modules' }} />

      <TabCards dense theme={THEMES.sky} cols="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4" tabs={tabs} active={tab} onChange={setTab} />

      {tab === 'accounts' && <ChartOfAccountsTab showToast={showToast} />}
      {tab === 'vouchers' && <VouchersTab showToast={showToast} />}
      {tab === 'ledger' && <LedgerTab showToast={showToast} />}
      {tab === 'bankrec' && <BankReconciliationTab showToast={showToast} />}

      {toastMsg && (
        <div className="fixed bottom-6 right-6 bg-gradient-to-r from-sky-500 to-indigo-500 text-white px-5 py-3 rounded-2xl shadow-lg shadow-sky-200/50 text-sm font-semibold animate-slideUp z-50">
          {toastMsg}
        </div>
      )}
    </div>
  );
}

/* ======================== CHART OF ACCOUNTS ======================== */
function ChartOfAccountsTab({ showToast }: { showToast: (m: string) => void }) {
  const [data, setData] = useState<ChartOfAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<ChartOfAccount | null>(null);
  const [form, setForm] = useState<any>({ name: '', code: '', account_type: 'Asset', parent: 0, is_group: false, description: '', opening_balance: 0, is_active: true });
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    try { const res = await accountingApi.accounts.list({ page_size: 500 }); setData(res.data.results || []); } finally { setLoading(false); }
  };
  useEffect(() => { fetchData(); }, []);

  const openCreate = () => { setEditing(null); setForm({ name: '', code: '', account_type: 'Asset', parent: 0, is_group: false, description: '', opening_balance: 0, is_active: true }); setShowModal(true); };
  const openEdit = (item: ChartOfAccount) => { setEditing(item); setForm({ ...item, parent: item.parent || 0 }); setShowModal(true); };

  const handleSubmit = async () => {
    if (!form.code) { toast.error('Code is required'); return; }
    if (!form.name) { toast.error('Name is required'); return; }
    try {
      const payload = { ...form };
      if (!payload.parent) delete payload.parent;
      if (editing) await accountingApi.accounts.update(editing.id, payload);
      else await accountingApi.accounts.create(payload);
      setShowModal(false); fetchData(); showToast(editing ? 'Account updated' : 'Account created');
    } catch (err: any) { showToast(err?.response?.data?.detail || 'Error saving account'); }
  };

  const confirmDelete = (id: number, name: string) => {
    setDeleteTarget({ id, name });
    setShowDeleteConfirm(true);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try { await accountingApi.accounts.delete(deleteTarget.id); fetchData(); showToast('Account deleted'); } catch (err: any) { showToast(err?.response?.data?.detail || 'Error deleting account'); }
    finally { setDeleting(false); setShowDeleteConfirm(false); setDeleteTarget(null); }
  };

  const accountTypes = ['Asset', 'Liability', 'Income', 'Expense', 'Equity'];
  const activeCount = data.filter(a => a.is_active).length;
  const groupCount = data.filter(a => a.is_group).length;

  return (
    <div className="fin-dash animate-fadeIn">
      <SectionTitle emoji="🏦" title="Chart of Accounts"
        sub={`${data.length} accounts · ${activeCount} active · ${groupCount} groups`}
        right={<AddButton theme={THEMES.sky} onClick={openCreate} label="Add Account" />} />

      <Panel>
        {loading ? (
          <LoadingState theme={THEMES.sky} label="Loading accounts…" />
        ) : !data.length ? (
          <EmptyState theme={THEMES.sky} emoji="🏦" title="No accounts found"
            hint="Create your first account to get started"
            actionLabel="Add Account" onAction={openCreate} />
        ) : (
          <div className="overflow-x-auto">
            <table className="cute-table fin-table"><caption className="cute-caption">📋 Accounting</caption>
              <thead className="border-b border-slate-100">
                <tr>
                  <Th>Code</Th>
                  <Th>Name</Th>
                  <Th>Type</Th>
                  <Th className="hidden xl:table-cell">Parent</Th>
                  <Th className="hidden lg:table-cell">Group</Th>
                  <Th>Status</Th>
                  <Th align="right" className="num" />
                </tr>
              </thead>
              <tbody>
                {data.map(a => (
                  <Tr key={a.id} theme={THEMES.sky}>
                    <td><span className="font-mono text-[11px] px-2 py-0.5 bg-slate-100 rounded-md text-slate-600">{a.code}</span></td>
                    <td className="name-cell">{a.name}</td>
                    <td className="px-3 py-2.5">
                      <Badge tone="sky">{ACCOUNT_TYPE_EMOJI[a.account_type] || '💠'} {a.account_type}</Badge>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-500 hidden xl:table-cell">{a.parent_name || '-'}</td>
                    <td className="px-3 py-2.5">
                      {a.is_group ? <Badge tone="indigo">🗂️ Group</Badge> : <Badge tone="slate">📄 Ledger</Badge>}
                    </td>
                    <td className="px-3 py-2.5"><StatusPill active={a.is_active} /></td>
                    <td className="px-3 py-2.5">
                      <RowActions onEdit={() => openEdit(a)} onDelete={() => confirmDelete(a.id, a.name)} />
                    </td>
                  </Tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {showModal && (
        <Modal theme={THEMES.sky} emoji={editing ? '✏️' : '🏦'}
          title={editing ? 'Edit Account' : 'New Account'}
          subtitle={editing ? `Code ${editing.code}` : 'Add a ledger or group account to the chart'}
          onClose={() => setShowModal(false)}
          footer={<ModalFooter theme={THEMES.sky} onCancel={() => setShowModal(false)} onSubmit={handleSubmit} submitLabel="Save Account" />}>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Name" required><input className={inputCls} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Cash in Hand" /></Field>
              <Field label="Code" required><input className={inputCls} value={form.code} onChange={e => setForm({ ...form, code: e.target.value })} placeholder="e.g. 1100" /></Field>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Type">
                <SearchableSelect className={inputCls} value={form.account_type} onChange={(val) => setForm({ ...form, account_type: val })}
                  options={accountTypes.map(t => ({ value: t, label: `${ACCOUNT_TYPE_EMOJI[t]} ${t}` }))} placeholder="Select type…" />
              </Field>
              <Field label="Parent">
                <SearchableSelect className={inputCls} value={form.parent} onChange={(val) => setForm({ ...form, parent: Number(val) })}
                  options={[{ value: 0, label: 'None' }, ...data.filter(a => a.is_group).map(a => ({ value: a.id, label: a.name }))]} placeholder="Select parent…" />
              </Field>
            </div>
            <Field label="Opening Balance">
              <input type="number" className={inputCls} value={form.opening_balance} onChange={e => setForm({ ...form, opening_balance: Number(e.target.value) })} />
            </Field>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <ToggleRow checked={!!form.is_group} onChange={v => setForm({ ...form, is_group: v })}
                title="Is Group" sub="Group accounts hold child accounts" />
              <ToggleRow checked={!!form.is_active} onChange={v => setForm({ ...form, is_active: v })}
                title="Active" sub="Available for new entries" />
            </div>
            <Field label="Description">
              <textarea className={inputCls} rows={2} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
            </Field>
          </div>
        </Modal>
      )}

      <DeleteConfirmModal open={showDeleteConfirm} name={deleteTarget?.name || ''} label="Account" deleting={deleting} onConfirm={handleDelete} onCancel={() => setShowDeleteConfirm(false)} />
    </div>
  );
}

/* ======================== VOUCHERS ======================== */
function VouchersTab({ showToast }: { showToast: (m: string) => void }) {
  const [data, setData] = useState<Voucher[]>([]);
  const [accounts, setAccounts] = useState<ChartOfAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Voucher | null>(null);
  const [form, setForm] = useState<any>({ voucher_type: 'Receipt', date: new Date().toISOString().split('T')[0], description: '', ref_no: '', items: [{ account: 0, debit: 0, credit: 0, narration: '' }] });
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [res, accRes] = await Promise.all([
        accountingApi.vouchers.list({ page_size: 500 }),
        accountingApi.accounts.list({ page_size: 500 }),
      ]);
      setData(res.data.results || []);
      setAccounts(accRes.data.results || []);
    } finally { setLoading(false); }
  };
  useEffect(() => { fetchData(); }, []);

  const openCreate = () => { setEditing(null); setForm({ voucher_type: 'Receipt', date: new Date().toISOString().split('T')[0], description: '', ref_no: '', items: [{ account: 0, debit: 0, credit: 0, narration: '' }] }); setShowModal(true); };

  const addItem = () => setForm({ ...form, items: [...form.items, { account: 0, debit: 0, credit: 0, narration: '' }] });
  const removeItem = (idx: number) => setForm({ ...form, items: form.items.filter((_: any, i: number) => i !== idx) });
  const setItem = (idx: number, key: string, val: any) => {
    const items = [...form.items];
    items[idx][key] = val;
    setForm({ ...form, items });
  };

  const handleSubmit = async () => {
    if (!form.voucher_type) { toast.error('Voucher type is required'); return; }
    if (!form.date) { toast.error('Date is required'); return; }
    try {
      if (editing) await accountingApi.vouchers.update(editing.id, form);
      else await accountingApi.vouchers.create(form);
      setShowModal(false); fetchData(); showToast(editing ? 'Voucher updated' : 'Voucher created');
    } catch (err: any) { showToast(err?.response?.data?.detail || 'Error saving voucher'); }
  };

  const confirmDelete = (id: number, name: string) => {
    setDeleteTarget({ id, name });
    setShowDeleteConfirm(true);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try { await accountingApi.vouchers.delete(deleteTarget.id); fetchData(); showToast('Voucher deleted'); } catch (err: any) { showToast(err?.response?.data?.detail || 'Error deleting voucher'); }
    finally { setDeleting(false); setShowDeleteConfirm(false); setDeleteTarget(null); }
  };

  const handlePost = async (id: number) => {
    try { await accountingApi.postVoucher(id); fetchData(); showToast('Voucher posted'); } catch (err: any) { showToast(err?.response?.data?.detail || 'Error posting voucher'); }
  };

  const voucherTypes = ['Receipt', 'Payment', 'Journal', 'Contra', 'DebitNote', 'CreditNote'];

  const statusBadge = (s: string) => {
    const tone = s === 'draft' ? 'amber' : s === 'cancelled' ? 'rose' : 'emerald';
    return <Badge tone={tone}>{s}</Badge>;
  };

  const totalDebit = form.items.reduce((s: number, i: any) => s + Number(i.debit || 0), 0);
  const totalCredit = form.items.reduce((s: number, i: any) => s + Number(i.credit || 0), 0);

  return (
    <div className="fin-dash animate-fadeIn">
      <SectionTitle emoji="📒" title="Vouchers"
        sub={`${data.length} journal entries recorded`}
        right={<AddButton theme={THEMES.sky} onClick={openCreate} label="Add Voucher" />} />

      <Panel>
        {loading ? (
          <LoadingState theme={THEMES.sky} label="Loading vouchers…" />
        ) : !data.length ? (
          <EmptyState theme={THEMES.sky} emoji="📒" title="No vouchers found"
            hint="Create your first voucher to get started"
            actionLabel="Add Voucher" onAction={openCreate} />
        ) : (
          <div className="overflow-x-auto">
            <table className="cute-table fin-table"><caption className="cute-caption">📋 Accounting</caption>
              <thead className="border-b border-slate-100">
                <tr>
                  <Th>Voucher No</Th>
                  <Th>Type</Th>
                  <Th className="hidden lg:table-cell">Date</Th>
                  <Th align="right" className="num">Amount</Th>
                  <Th>Status</Th>
                  <Th align="right" className="num" />
                </tr>
              </thead>
              <tbody>
                {data.map(v => (
                  <Tr key={v.id} theme={THEMES.sky}>
                    <td><span className="font-mono text-[11px] px-2 py-0.5 bg-slate-100 rounded-md text-slate-600 whitespace-nowrap">{v.voucher_no}</span></td>
                    <td>
                      <Badge tone="indigo">{VOUCHER_TYPE_EMOJI[v.voucher_type] || '📄'} {v.voucher_type}</Badge>
                    </td>
                    <td className="text-slate-500 whitespace-nowrap hidden lg:table-cell">{v.date}</td>
                    <td className="num"><Money value={v.total_amount} tone="emerald" strong /></td>
                    <td className="px-3 py-2.5">{statusBadge(v.status)}</td>
                    <td className="px-3 py-2.5">
                      <RowActions
                        onEdit={() => { setEditing(v); setForm({ ...v, items: v.items?.length ? v.items : [{ account: 0, debit: 0, credit: 0, narration: '' }] }); setShowModal(true); }}
                        onDelete={() => confirmDelete(v.id, v.voucher_no)}
                        extra={v.status === 'draft' ? (
                          <button onClick={() => handlePost(v.id)} className="px-3 py-1.5 text-xs font-bold text-emerald-600 hover:bg-emerald-50 rounded-xl transition-colors">📮 Post</button>
                        ) : undefined} />
                    </td>
                  </Tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {showModal && (
        <Modal wide theme={THEMES.sky} emoji={editing ? '✏️' : '📒'}
          title={editing ? 'Edit Voucher' : 'New Voucher'}
          subtitle={editing?.voucher_no || 'Double-entry journal entry'}
          onClose={() => setShowModal(false)}
          footer={<ModalFooter theme={THEMES.sky} onCancel={() => setShowModal(false)} onSubmit={handleSubmit} submitLabel="Save Voucher" />}>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <Field label="Voucher Type">
                <SearchableSelect className={inputCls} value={form.voucher_type} onChange={(val) => setForm({ ...form, voucher_type: val })}
                  options={voucherTypes.map(t => ({ value: t, label: `${VOUCHER_TYPE_EMOJI[t]} ${t}` }))} placeholder="Select type…" />
              </Field>
              <NepaliDateField label="Date" value={form.date || ''} onChange={v => setForm({ ...form, date: v })} />
              <Field label="Ref No"><input className={inputCls} value={form.ref_no || ''} onChange={e => setForm({ ...form, ref_no: e.target.value })} /></Field>
            </div>
            <Field label="Description">
              <textarea className={inputCls} rows={2} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
            </Field>

            <div className="border-t border-slate-100 pt-3">
              <div className="flex items-center justify-between mb-2 gap-3">
                <GroupLabel emoji="🧾">Voucher Items</GroupLabel>
                <button onClick={addItem}
                  className="px-3 py-1.5 text-xs font-bold text-sky-600 bg-sky-50 hover:bg-sky-100 rounded-xl transition-colors">＋ Add Line</button>
              </div>
              {form.items.map((item: any, idx: number) => (
                <div key={idx} className="grid grid-cols-2 sm:grid-cols-12 gap-2 mb-2 items-end">
                  <div className="col-span-2 sm:col-span-4">
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">Account</label>
                    <SearchableSelect className={inputCls} value={item.account} onChange={(val) => setItem(idx, 'account', Number(val))}
                      options={[{ value: 0, label: 'Select' }, ...accounts.filter(a => !a.is_group).map(a => ({ value: a.id, label: a.name }))]} placeholder="Select account…" />
                  </div>
                  <div className="col-span-1 sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">Debit</label>
                    <input type="number" className={inputCls} value={item.debit} onChange={e => setItem(idx, 'debit', Number(e.target.value))} />
                  </div>
                  <div className="col-span-1 sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">Credit</label>
                    <input type="number" className={inputCls} value={item.credit} onChange={e => setItem(idx, 'credit', Number(e.target.value))} />
                  </div>
                  <div className="col-span-2 sm:col-span-3">
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">Narration</label>
                    <input className={inputCls} value={item.narration} onChange={e => setItem(idx, 'narration', e.target.value)} />
                  </div>
                  <div className="col-span-1 sm:col-span-1 pb-1 flex justify-end">
                    <button onClick={() => removeItem(idx)} title="Remove line"
                      className="ACTION_DELETE">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
                    </button>
                  </div>
                </div>
              ))}
              <div className="flex flex-wrap justify-end gap-4 text-xs font-bold text-slate-600 pt-2 border-t border-slate-50">
                <span>Total Debit: <Money value={totalDebit} tone="emerald" strong /></span>
                <span>Total Credit: <Money value={totalCredit} tone="rose" strong /></span>
                <span className={totalDebit !== totalCredit ? 'text-rose-600' : 'text-emerald-600'}>
                  {totalDebit === totalCredit ? '✅ Balanced' : `Diff: Rs. ${Math.abs(totalDebit - totalCredit).toLocaleString()}`}
                </span>
              </div>
            </div>
          </div>
        </Modal>
      )}

      <DeleteConfirmModal open={showDeleteConfirm} name={deleteTarget?.name || ''} label="Voucher" deleting={deleting} onConfirm={handleDelete} onCancel={() => setShowDeleteConfirm(false)} />
    </div>
  );
}

/* ======================== LEDGER ======================== */
function LedgerTab({ showToast }: { showToast: (m: string) => void }) {
  const [data, setData] = useState<LedgerReport[]>([]);
  // /accounting/ledger/ filters by fiscal year, not academic year. Default to
  // the running fiscal year so the ledger opens on the current session.
  const [fiscalYearList, setFiscalYearList] = useState<FiscalYear[]>([]);
  const [selectedYear, setSelectedYear] = useState(0);
  const [loading, setLoading] = useState(true);

  const fetchData = async (yearId: number) => {
    setLoading(true);
    try {
      const params: any = {};
      if (yearId) params.fiscal_year = yearId;
      const [res, yearRes] = await Promise.all([
        accountingApi.ledger(params),
        schoolSetup.fiscalYears.list({ page_size: 200 }),
      ]);
      setData(res.data.results || []);
      setFiscalYearList(yearRes.data.results || []);
      if (!selectedYear && yearRes.data.results?.length) {
        const curr = yearRes.data.results.find((y: FiscalYear) => y.is_current);
        if (curr) { setSelectedYear(curr.id); fetchData(curr.id); }
      }
    } finally { setLoading(false); }
  };
  useEffect(() => { fetchData(0); }, []);

  const totalOpen = data.reduce((s, r) => s + Number(r.opening_balance), 0);
  const totalDr = data.reduce((s, r) => s + Number(r.total_debit), 0);
  const totalCr = data.reduce((s, r) => s + Number(r.total_credit), 0);
  const totalClose = data.reduce((s, r) => s + Number(r.closing_balance), 0);

  return (
    <div className="fin-dash animate-fadeIn">
      <SectionTitle emoji="📊" title="Account Ledger"
        sub={`${data.length} ledgers · fiscal year ${fiscalYearList.find(y => y.id === selectedYear)?.name || 'All'}`}
        right={
          <div className="w-56">
            <SearchableSelect className={inputCls} value={selectedYear} onChange={(val) => { setSelectedYear(Number(val)); fetchData(Number(val)); }}
              options={[{ value: 0, label: 'All Fiscal Years' }, ...fiscalYearList.map(y => ({ value: y.id, label: y.name }))]} placeholder="Select fiscal year…" />
          </div>
        } />

      {data.length > 0 && (
        <div className="fin-stat-grid">
          <StatCard dense theme={THEMES.sky} emoji="🌱" label="Opening Balance" value={`Rs. ${totalOpen.toLocaleString()}`} tint="bg-sky-400" />
          <StatCard dense theme={THEMES.sky} emoji="⬆️" label="Total Debit" value={`Rs. ${totalDr.toLocaleString()}`} tint="bg-emerald-400" />
          <StatCard dense theme={THEMES.sky} emoji="⬇️" label="Total Credit" value={`Rs. ${totalCr.toLocaleString()}`} tint="bg-rose-400" />
          <StatCard dense theme={THEMES.sky} emoji="🏁" label="Closing Balance" value={`Rs. ${totalClose.toLocaleString()}`} tint="bg-indigo-400" />
        </div>
      )}

      <Panel>
        {loading ? (
          <LoadingState theme={THEMES.sky} label="Loading ledger…" />
        ) : !data.length ? (
          <EmptyState theme={THEMES.sky} emoji="📊" title="No ledger data found"
            hint="Select an academic year to view ledger data" />
        ) : (
          <div className="overflow-x-auto">
            <table className="cute-table fin-table"><caption className="cute-caption">📋 Accounting</caption>
              <thead className="border-b border-slate-100">
                <tr>
                  <Th>Code</Th>
                  <Th>Account</Th>
                  <Th align="right" className="num">Opening Balance</Th>
                  <Th align="right" className="num">Total Debit</Th>
                  <Th align="right" className="num">Total Credit</Th>
                  <Th align="right" className="num">Closing Balance</Th>
                </tr>
              </thead>
              <tbody>
                {data.map(r => (
                  <Tr key={r.id} theme={THEMES.sky}>
                    <td><span className="font-mono text-[11px] px-2 py-0.5 bg-slate-100 rounded-md text-slate-600">{r.account_code || '-'}</span></td>
                    <td className="name-cell">{r.account_name}</td>
                    <td className="num"><Money value={r.opening_balance} /></td>
                    <td className="num"><Money value={r.total_debit} tone="emerald" /></td>
                    <td className="num"><Money value={r.total_credit} tone="rose" /></td>
                    <td className="num"><Money value={r.closing_balance} tone="emerald" strong /></td>
                  </Tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td />
                  <td className="text-right text-xs font-bold text-slate-500 uppercase tracking-wider">Total</td>
                  <td className="num"><Money value={totalOpen} strong /></td>
                  <td className="num"><Money value={totalDr} tone="emerald" strong /></td>
                  <td className="num"><Money value={totalCr} tone="rose" strong /></td>
                  <td className="num"><Money value={totalClose} tone="emerald" strong /></td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}

/* ======================== BANK RECONCILIATION ======================== */
function BankReconciliationTab({ showToast }: { showToast: (m: string) => void }) {
  const [data, setData] = useState<BankReconciliation[]>([]);
  const [accounts, setAccounts] = useState<ChartOfAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<BankReconciliation | null>(null);
  const [form, setForm] = useState<any>({ account: 0, statement_date: '', bank_balance: 0, book_balance: 0, notes: '' });
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [res, accRes] = await Promise.all([
        accountingApi.bankReconciliation.list({ page_size: 500 }),
        accountingApi.accounts.list({ page_size: 500, account_type: 'Asset' }),
      ]);
      setData(res.data.results || []);
      setAccounts(accRes.data.results || []);
    } finally { setLoading(false); }
  };
  useEffect(() => { fetchData(); }, []);

  const openCreate = () => { setEditing(null); setForm({ account: 0, statement_date: new Date().toISOString().split('T')[0], bank_balance: 0, book_balance: 0, notes: '' }); setShowModal(true); };
  const openEdit = (item: BankReconciliation) => { setEditing(item); setForm({ ...item, account: item.account || 0 }); setShowModal(true); };

  const handleSubmit = async () => {
    if (!form.account) { toast.error('Bank account is required'); return; }
    try {
      if (editing) await accountingApi.bankReconciliation.update(editing.id, form);
      else await accountingApi.bankReconciliation.create(form);
      setShowModal(false); fetchData(); showToast(editing ? 'Reconciliation updated' : 'Reconciliation created');
    } catch (err: any) { showToast(err?.response?.data?.detail || 'Error saving reconciliation'); }
  };

  const confirmDelete = (id: number, name: string) => {
    setDeleteTarget({ id, name });
    setShowDeleteConfirm(true);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try { await accountingApi.bankReconciliation.delete(deleteTarget.id); fetchData(); showToast('Reconciliation deleted'); } catch (err: any) { showToast(err?.response?.data?.detail || 'Error deleting'); }
    finally { setDeleting(false); setShowDeleteConfirm(false); setDeleteTarget(null); }
  };

  const reconciledCount = data.filter(r => r.is_reconciled).length;

  return (
    <div className="fin-dash animate-fadeIn">
      <SectionTitle emoji="🏛️" title="Bank Reconciliation"
        sub={`${data.length} statements · ${reconciledCount} reconciled`}
        right={<AddButton theme={THEMES.sky} onClick={openCreate} label="Add Reconciliation" />} />

      <Panel>
        {loading ? (
          <LoadingState theme={THEMES.sky} label="Loading reconciliations…" />
        ) : !data.length ? (
          <EmptyState theme={THEMES.sky} emoji="🏛️" title="No bank reconciliations found"
            hint="Create a reconciliation to match bank statements"
            actionLabel="Add Reconciliation" onAction={openCreate} />
        ) : (
          <div className="overflow-x-auto">
            <table className="cute-table fin-table"><caption className="cute-caption">📋 Accounting</caption>
              <thead className="border-b border-slate-100">
                <tr>
                  <Th>Account</Th>
                  <Th className="hidden lg:table-cell">Statement Date</Th>
                  <Th align="right" className="num">Bank Balance</Th>
                  <Th align="right" className="num">Book Balance</Th>
                  <Th align="right" className="num">Difference</Th>
                  <Th>Reconciled</Th>
                  <Th align="right" className="num" />
                </tr>
              </thead>
              <tbody>
                {data.map(r => {
                  const diff = Number(r.bank_balance) - Number(r.book_balance);
                  return (
                    <Tr key={r.id} theme={THEMES.sky}>
                      <td className="name-cell">{r.account_name || '-'}</td>
                      <td className="text-slate-500 whitespace-nowrap hidden lg:table-cell">{r.statement_date}</td>
                      <td className="num"><Money value={r.bank_balance} /></td>
                      <td className="num"><Money value={r.book_balance} /></td>
                      <td className="num"><Money value={Math.abs(diff)} tone={diff !== 0 ? 'rose' : 'emerald'} strong /></td>
                      <td className="px-3 py-2.5">
                        <Badge tone={r.is_reconciled ? 'emerald' : 'amber'}>{r.is_reconciled ? '✅ Yes' : '⏳ No'}</Badge>
                      </td>
                      <td className="px-3 py-2.5">
                        <RowActions onEdit={() => openEdit(r)} onDelete={() => confirmDelete(r.id, r.account_name || 'Reconciliation')} />
                      </td>
                    </Tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {showModal && (
        <Modal theme={THEMES.sky} emoji="🏛️"
          title={editing ? 'Edit Reconciliation' : 'New Reconciliation'}
          subtitle="Match a bank statement against the books"
          onClose={() => setShowModal(false)}
          footer={<ModalFooter theme={THEMES.sky} onCancel={() => setShowModal(false)} onSubmit={handleSubmit} submitLabel="Save Reconciliation" />}>
          <div className="space-y-4">
            <Field label="Account" required>
              <SearchableSelect className={inputCls} value={form.account} onChange={(val) => setForm({ ...form, account: Number(val) })}
                options={[{ value: 0, label: 'Select Account' }, ...accounts.filter(a => !a.is_group).map(a => ({ value: a.id, label: a.name }))]} placeholder="Select account…" />
            </Field>
            <NepaliDateField label="Statement Date" value={form.statement_date || ''} onChange={v => setForm({ ...form, statement_date: v })} />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Bank Balance"><input type="number" className={inputCls} value={form.bank_balance} onChange={e => setForm({ ...form, bank_balance: Number(e.target.value) })} /></Field>
              <Field label="Book Balance"><input type="number" className={inputCls} value={form.book_balance} onChange={e => setForm({ ...form, book_balance: Number(e.target.value) })} /></Field>
            </div>
            {form.bank_balance > 0 && (
              <div className="text-sm font-semibold text-slate-500">
                Difference:{' '}
                <span className={Number(form.bank_balance) !== Number(form.book_balance) ? 'text-rose-600' : 'text-emerald-600'}>
                  Rs. {Math.abs(Number(form.bank_balance) - Number(form.book_balance)).toLocaleString()}
                </span>
              </div>
            )}
            <Field label="Notes">
              <textarea className={inputCls} rows={2} value={form.notes || ''} onChange={e => setForm({ ...form, notes: e.target.value })} />
            </Field>
          </div>
        </Modal>
      )}

      <DeleteConfirmModal open={showDeleteConfirm} name={deleteTarget?.name || ''} label="Reconciliation" deleting={deleting} onConfirm={handleDelete} onCancel={() => setShowDeleteConfirm(false)} />
    </div>
  );
}
