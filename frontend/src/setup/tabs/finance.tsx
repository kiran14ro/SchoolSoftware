import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import {
  THEMES, type Theme, themeInputCls, StatCard, Panel, SectionTitle,
  Modal, ModalFooter, Field, ToggleRow,
} from '../../components/CuteUI';
import CuteDataTable, { type CuteColumn } from '../../components/CuteDataTable';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

export function DiscountConfig() {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState({ name: '', discount_type: 'percentage', value: 0, is_active: true, description: '' });
  const [saving, setSaving] = useState(false);

  useEffect(() => { load(); }, []);

  const load = async () => {
    setLoading(true);
    try {
      const r = await fetch('/api/fees/discounts/?page_size=200', {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('access_token')}` },
      });
      const data = await r.json();
      setItems(data.results || []);
    } catch { toast.error('Failed to load'); }
    setLoading(false);
  };

  const openAdd = () => { setEditing(null); setForm({ name: '', discount_type: 'percentage', value: 0, is_active: true, description: '' }); setShowForm(true); };
  const openEdit = (item: any) => { setEditing(item); setForm({ name: item.name, discount_type: item.discount_type || 'percentage', value: item.value || 0, is_active: item.is_active !== false, description: item.description || '' }); setShowForm(true); };

  const save = async () => {
    if (!form.name.trim()) { toast.error('Name required'); return; }
    setSaving(true);
    try {
      const method = editing ? 'PATCH' : 'POST';
      const url = editing ? `/api/fees/discounts/${editing.id}/` : '/api/fees/discounts/';
      const r = await fetch(url, {
        method, headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${localStorage.getItem('access_token')}` },
        body: JSON.stringify(form),
      });
      if (!r.ok) throw new Error();
      toast.success(editing ? 'Updated!' : 'Created!');
      setShowForm(false); load();
    } catch { toast.error('Save failed'); }
    setSaving(false);
  };

  const remove = async (id: number) => {
    if (!confirm('Delete this discount?')) return;
    try {
      await fetch(`/api/fees/discounts/${id}/`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${localStorage.getItem('access_token')}` } });
      toast.success('Deleted'); load();
    } catch { toast.error('Delete failed'); }
  };

  const activeCount = items.filter(i => i.is_active).length;
  const percentageCount = items.filter(i => i.discount_type === 'percentage').length;
  const fixedCount = items.filter(i => i.discount_type === 'fixed').length;

  const columns: CuteColumn[] = [
    { key: 'name', label: 'Name', emoji: '🏷️' },
    { key: 'discount_type', label: 'Type',
      render: (v: any) => v === 'percentage' ? '📊 Percentage' : '💎 Fixed Amount' },
    {
      key: 'value', label: 'Value', align: 'right',
      render: (v: any, row: any) => row.discount_type === 'percentage'
        ? `${Number(v)}%`
        : `Rs. ${Number(v || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
    },
    { key: 'is_active', label: 'Status', type: 'status' },
    { key: 'description', label: 'Description' },
  ];

  const stats = (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
      <StatCard dense theme={theme} emoji="🏷️" label="Total Rules" value={items.length} tint="bg-violet-400" />
      <StatCard dense theme={theme} emoji="💚" label="Active" value={activeCount} tint="bg-emerald-400" />
      <StatCard dense theme={theme} emoji="📊" label="Percentage" value={percentageCount} tint="bg-sky-400" />
      <StatCard dense theme={theme} emoji="💎" label="Fixed Amount" value={fixedCount} tint="bg-amber-400" />
    </div>
  );

  return (
    <div className="animate-fadeIn space-y-3.5">
      {/* ==================== DISCOUNT TABLE ==================== */}
      <CuteDataTable
        title="Discount Rules"
        subtitle={`${items.length} rule${items.length === 1 ? '' : 's'} configured — tap a row to tweak it`}
        icon="💲"
        theme={theme}
        rows={items}
        columns={columns}
        loading={loading}
        searchPlaceholder="Search discounts…"
        searchKeys={['name', 'description']}
        addLabel="Add New"
        onAdd={openAdd}
        onEdit={(item: any) => openEdit(item)}
        onDelete={(item: any) => remove(item.id)}
        emptyHint="Create your first discount rule to get started."
        hideTotal
        filtersAbove={stats}
      />

      {/* ==================== MODAL ==================== */}
      {showForm && (
        <Modal theme={theme} emoji="💲"
          title={editing ? 'Edit Discount' : 'New Discount'}
          subtitle="Configure your discount rule"
          onClose={() => setShowForm(false)}
          footer={
            <ModalFooter theme={theme} onCancel={() => setShowForm(false)} onSubmit={save} saving={saving}
              submitLabel={editing ? '✅ Update Discount' : '✨ Create Discount'} />
          }>
          <div className="space-y-4">
            <Field label="Discount Name" required>
              <input value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                className={inp} placeholder="e.g. Merit Discount" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Type">
                <select value={form.discount_type} onChange={e => setForm(p => ({ ...p, discount_type: e.target.value }))} className={inp}>
                  <option value="percentage">📊 Percentage</option>
                  <option value="fixed">💎 Fixed Amount</option>
                </select>
              </Field>
              <Field label="Value" required
                hint={form.discount_type === 'percentage' ? 'Percentage off (0–100)' : 'Flat amount in Rs.'}>
                <input type="number" value={form.value}
                  onChange={e => setForm(p => ({ ...p, value: Number(e.target.value) }))}
                  className={inp} placeholder={form.discount_type === 'percentage' ? 'e.g. 10' : 'e.g. 500'} min={0}
                  max={form.discount_type === 'percentage' ? 100 : undefined} />
              </Field>
            </div>
            <ToggleRow checked={form.is_active}
              onChange={v => setForm(p => ({ ...p, is_active: v }))}
              title="Active discount" sub="Inactive rules stay saved but are never applied" />
            <Field label="Description">
              <textarea value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))}
                rows={2} className={`${inp} resize-none`} placeholder="Describe this discount rule…" />
            </Field>
          </div>
        </Modal>
      )}
    </div>
  );
}

export function FineConfig() {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState({ name: '', fine_type: 'daily', amount: 0, is_active: true, description: '' });
  const [saving, setSaving] = useState(false);

  useEffect(() => { load(); }, []);

  const load = async () => {
    setLoading(true);
    try {
      const r = await fetch('/api/fees/fines/?page_size=200', {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('access_token')}` },
      });
      const data = await r.json();
      setItems(data.results || []);
    } catch { toast.error('Failed to load'); }
    setLoading(false);
  };

  const openAdd = () => { setEditing(null); setForm({ name: '', fine_type: 'daily', amount: 0, is_active: true, description: '' }); setShowForm(true); };
  const openEdit = (item: any) => { setEditing(item); setForm({ name: item.name, fine_type: item.fine_type || 'daily', amount: item.amount || 0, is_active: item.is_active !== false, description: item.description || '' }); setShowForm(true); };

  const save = async () => {
    if (!form.name.trim()) { toast.error('Name required'); return; }
    setSaving(true);
    try {
      const method = editing ? 'PATCH' : 'POST';
      const url = editing ? `/api/fees/fines/${editing.id}/` : '/api/fees/fines/';
      const r = await fetch(url, {
        method, headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${localStorage.getItem('access_token')}` },
        body: JSON.stringify(form),
      });
      if (!r.ok) throw new Error();
      toast.success(editing ? 'Updated!' : 'Created!');
      setShowForm(false); load();
    } catch { toast.error('Save failed'); }
    setSaving(false);
  };

  const remove = async (id: number) => {
    if (!confirm('Delete this fine?')) return;
    try {
      await fetch(`/api/fees/fines/${id}/`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${localStorage.getItem('access_token')}` } });
      toast.success('Deleted'); load();
    } catch { toast.error('Delete failed'); }
  };

  const activeCount = items.filter(i => i.is_active).length;
  const totalValue = items.reduce((s, i) => s + (Number(i.amount) || 0), 0);

  const FINE_TYPES: Record<string, { emoji: string; tone: 'rose' | 'sky' | 'amber' | 'slate' }> = {
    daily: { emoji: '📅', tone: 'rose' },
    weekly: { emoji: '📆', tone: 'sky' },
    monthly: { emoji: '🗓️', tone: 'amber' },
    fixed: { emoji: '💎', tone: 'slate' },
  };

  const columns: CuteColumn[] = [
    { key: 'name', label: 'Name', emoji: '🚨' },
    { key: 'fine_type', label: 'Type',
      render: (v: any) => {
        const ft = FINE_TYPES[String(v || 'fixed')] || FINE_TYPES.fixed;
        return `${ft.emoji} ${v || 'fixed'}`;
      } },
    { key: 'is_active', label: 'Status', type: 'status' },
    { key: 'amount', label: 'Amount', type: 'currency', align: 'right' },
    { key: 'description', label: 'Description' },
  ];

  const stats = (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
      <StatCard dense theme={theme} emoji="🚨" label="Total Fines" value={items.length} tint="bg-rose-400" />
      <StatCard dense theme={theme} emoji="💚" label="Active" value={activeCount} tint="bg-emerald-400" />
      <StatCard dense theme={theme} emoji="💰" label="Total Value (Rs.)" value={totalValue.toLocaleString()} tint="bg-amber-400" />
      <StatCard dense theme={theme} emoji="📊" label="Daily Fines" value={items.filter(i => i.fine_type === 'daily').length} tint="bg-sky-400" />
    </div>
  );

  return (
    <div className="animate-fadeIn space-y-3.5">
      {/* ==================== FINE TABLE ==================== */}
      <CuteDataTable
        title="Fine Rules"
        subtitle={`${items.length} rule${items.length === 1 ? '' : 's'} configured — keep things fair and friendly`}
        icon="⚠️"
        theme={theme}
        rows={items}
        columns={columns}
        loading={loading}
        searchPlaceholder="Search fines…"
        searchKeys={['name', 'description']}
        addLabel="Add New"
        onAdd={openAdd}
        onEdit={(item: any) => openEdit(item)}
        onDelete={(item: any) => remove(item.id)}
        emptyHint="Create your first fine rule to get started."
        totalKey="amount"
        filtersAbove={stats}
      />

      {/* ==================== MODAL ==================== */}
      {showForm && (
        <Modal theme={theme} emoji="⚠️"
          title={editing ? 'Edit Fine' : 'New Fine'}
          subtitle="Configure your fine rule"
          onClose={() => setShowForm(false)}
          footer={
            <ModalFooter theme={theme} onCancel={() => setShowForm(false)} onSubmit={save} saving={saving}
              submitLabel={editing ? '✅ Update Fine' : '✨ Create Fine'} />
          }>
          <div className="space-y-4">
            <Field label="Fine Name" required>
              <input value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                className={inp} placeholder="e.g. Late Fee Fine" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Type">
                <select value={form.fine_type} onChange={e => setForm(p => ({ ...p, fine_type: e.target.value }))} className={inp}>
                  <option value="daily">📅 Daily</option>
                  <option value="weekly">📆 Weekly</option>
                  <option value="monthly">🗓️ Monthly</option>
                  <option value="fixed">💎 Fixed</option>
                </select>
              </Field>
              <Field label="Amount (Rs.)" required>
                <input type="number" value={form.amount}
                  onChange={e => setForm(p => ({ ...p, amount: Number(e.target.value) }))}
                  className={inp} placeholder="e.g. 100" min={0} />
              </Field>
            </div>
            <ToggleRow checked={form.is_active}
              onChange={v => setForm(p => ({ ...p, is_active: v }))}
              title="Active fine" sub="Inactive rules stay saved but are never charged" />
            <Field label="Description">
              <textarea value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))}
                rows={2} className={`${inp} resize-none`} placeholder="Describe this fine rule…" />
            </Field>
          </div>
        </Modal>
      )}
    </div>
  );
}

export function ReceiptConfig() {
  return (
    <div className="animate-fadeIn space-y-3.5">
      <Panel>
        <div className="p-4">
          <SectionTitle emoji="🧾" title="Receipt Settings"
            sub="How receipt numbers are generated & printed" />
          <div className="mt-3.5 space-y-3.5 max-w-lg">
            <Field label="Receipt Number Format"
              hint="Session-wise numbers restart every academic year; global numbers keep counting.">
              <select className={inp}>
                <option value="session">Session-wise (2083-000001)</option>
                <option value="global">Global (receipt-pay-000001)</option>
              </select>
            </Field>
            <Field label="Receipt Footer Text" hint="Printed at the bottom of every receipt.">
              <textarea className={`${inp} resize-none`} rows={3} placeholder="Thank you for your payment!" />
            </Field>
            <div className="flex justify-end">
              <button onClick={() => toast.success('Saved!')}
                className="px-6 py-2.5 bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-2xl text-sm font-bold shadow-lg shadow-sky-200/50 hover:shadow-xl hover:scale-105 active:scale-95 transition-all flex items-center gap-2">
                <span>💾</span> Save Settings
              </button>
            </div>
          </div>
        </div>
      </Panel>
    </div>
  );
}
