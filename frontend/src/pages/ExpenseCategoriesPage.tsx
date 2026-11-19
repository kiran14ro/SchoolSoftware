import { useEffect, useState } from 'react';
import { expenses } from '../api';
import toast from 'react-hot-toast';
import {
  THEMES, type Theme, themeInputCls, PageHeader, StatCard, Panel, SectionTitle,
  LoadingState, EmptyState, Money, AddButton, Field, Modal, ModalFooter,
} from '../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

interface ExpenseCategory {
  id: number;
  name: string;
  description: string;
  is_active: boolean;
  created_at: string;
}

const CATEGORY_GRADS = [
  'from-rose-400 to-sky-500', 'from-sky-400 to-indigo-500', 'from-amber-400 to-orange-500',
  'from-emerald-400 to-teal-500', 'from-violet-500 to-purple-500', 'from-cyan-400 to-sky-500',
  'from-pink-400 to-rose-500', 'from-indigo-400 to-violet-500',
];

const CATEGORY_EMOJI = ['🧾', '⚡', '💧', '🌐', '🔧', '✏️', '🚌', '🍱', '🎁', '💡'];

export default function ExpenseCategoriesPage() {
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState<any>({});
  const [saving, setSaving] = useState(false);

  const fetchData = () => {
    setLoading(true);
    expenses.list()
      .then(res => {
        const cats = [...new Set((res.data.results || []).map((e: any) => e.category))].filter(Boolean);
        setData(cats.map((name, i) => ({
          id: i + 1,
          name,
          description: '',
          is_active: true,
          count: (res.data.results || []).filter((e: any) => e.category === name).length,
          total: (res.data.results || []).filter((e: any) => e.category === name).reduce((s: number, e: any) => s + Number(e.amount), 0),
        })));
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchData(); }, []);

  const openCreate = () => { setEditing(null); setForm({ name: '', description: '' }); setShowModal(true); };
  const openEdit = (c: any) => { setEditing(c); setForm({ ...c }); setShowModal(true); };

  const handleSubmit = async () => {
    if (!form.name) { toast.error('Category name is required'); return; }
    setSaving(true);
    try {
      if (editing) {
        const idx = data.findIndex(c => c.id === editing.id);
        if (idx >= 0) {
          const updated = [...data];
          updated[idx] = { ...updated[idx], name: form.name, description: form.description };
          setData(updated);
        }
        toast.success('Category updated');
      } else {
        setData([...data, { id: data.length + 1, name: form.name, description: form.description, is_active: true, count: 0, total: 0 }]);
        toast.success('Category added');
      }
      setShowModal(false);
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed'); }
    finally { setSaving(false); }
  };

  const totalSpend = data.reduce((s, c) => s + Number(c.total || 0), 0);
  const topCategory = data.reduce((best, c) => (Number(c.total || 0) > Number(best?.total || 0) ? c : best), data[0] as any);

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={theme} emoji="🏷️" title="Expense Categories"
        subtitle="Manage expense categories and budgets — tidy spending, happy school 💙"
        decor={['🗂️', '✨', '💫']}
        badge={{ emoji: '🏷️', value: loading ? '—' : data.length, label: 'Categories' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        <StatCard dense theme={theme} emoji="🏷️" label="Categories" value={loading ? '—' : data.length} tint="bg-sky-400" />
        <StatCard dense theme={theme} emoji="💸" label="Total Spend" value={loading ? '—' : `Rs. ${totalSpend.toLocaleString()}`} tint="bg-rose-400" />
        <StatCard dense theme={theme} emoji="🏆" label="Top Category" value={loading ? '—' : (topCategory?.name || '—')} tint="bg-amber-400" hint="by amount" />
      </div>

      <div className="space-y-2.5">
        <SectionTitle emoji="🗂️" title="Category Breakdown"
          sub={`${data.length} categor${data.length === 1 ? 'y' : 'ies'} organizing every expense`}
          right={<AddButton theme={theme} onClick={openCreate} label="Add Category" />} />

        <Panel>
          {loading ? (
            <LoadingState theme={theme} label="Gathering categories…" />
          ) : data.length === 0 ? (
            <EmptyState theme={theme} emoji="🏷️" title="No categories found"
              hint="Add your first expense category to organize spending."
              actionLabel="Add Category" onAction={openCreate} />
          ) : (
            <div className="p-3 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {data.map((cat, i) => (
                <div key={cat.id}
                  className="group relative overflow-hidden bg-white/80 backdrop-blur-md rounded-2xl border border-white shadow-[0_6px_20px_-8px_rgba(56,189,248,0.35)] hover:-translate-y-0.5 hover:shadow-lg transition-all duration-200">
                  <div className={`bg-gradient-to-r ${CATEGORY_GRADS[i % CATEGORY_GRADS.length]} p-3 text-white flex items-center gap-2.5`}>
                    <span className="w-8 h-8 rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center text-base shrink-0">
                      {CATEGORY_EMOJI[i % CATEGORY_EMOJI.length]}
                    </span>
                    <div className="min-w-0">
                      <h3 className="font-bold text-[13px] truncate">{cat.name}</h3>
                      <p className="text-white/80 text-[11px]">{cat.count || 0} transaction{cat.count === 1 ? '' : 's'}</p>
                    </div>
                  </div>
                  <div className="p-3.5">
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className="text-[11px] text-slate-400 font-semibold uppercase tracking-wider">Total Spent</span>
                      <Money value={cat.total || 0} tone="rose" strong />
                    </div>
                    <div className="flex items-center gap-2">
                      <button onClick={() => openEdit(cat)}
                        className="flex-1 text-[11px] px-3 py-1.5 bg-sky-50 text-sky-600 rounded-xl hover:bg-sky-100 font-bold transition-colors">✏️ Edit</button>
                      <button onClick={() => { setData(data.filter(c => c.id !== cat.id)); toast.success('Category deleted'); }}
                        className="flex-1 text-[11px] px-3 py-1.5 bg-rose-50 text-rose-600 rounded-xl hover:bg-rose-100 font-bold transition-colors">🗑️ Delete</button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      {showModal && (
        <Modal theme={theme} emoji="🏷️" title={editing ? 'Edit Category' : 'Add Category'}
          subtitle="A tidy home for every rupee"
          onClose={() => setShowModal(false)}
          footer={
            <ModalFooter theme={theme} saving={saving} onCancel={() => setShowModal(false)} onSubmit={handleSubmit}
              submitLabel={`✅ ${editing ? 'Update Category' : 'Add Category'}`} />
          }>
          <div className="space-y-4">
            <Field label="Category Name" required>
              <input type="text" value={form.name || ''} onChange={e => setForm({ ...form, name: e.target.value })}
                className={inp} placeholder="e.g. Utility Bills" />
            </Field>
            <Field label="Description">
              <textarea value={form.description || ''} onChange={e => setForm({ ...form, description: e.target.value })}
                className={`${inp} resize-none`} rows={2} placeholder="Optional description" />
            </Field>
          </div>
        </Modal>
      )}
    </div>
  );
}
