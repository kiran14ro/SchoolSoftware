import { useEffect, useState } from 'react';
import { expenses } from '../api';
import toast from 'react-hot-toast';
import {
  THEMES, type Theme, PageHeader, StatCard, Panel, SectionTitle,
  LoadingState, EmptyState, Money,
} from '../components/CuteUI';

const theme: Theme = THEMES.sky;

interface ExpenseCategory {
  id: number;
  name: string;
  description: string;
  is_active: boolean;
  created_at: string;
}

// Keep icons and colours tied to the category itself, not to its alphabetical
// position. The backend stores short enum values, so map them to the full
// labels from Expense.CATEGORY_CHOICES for display.
const CATEGORY_META: Record<string, { label: string; emoji: string; grad: string }> = {
  Salary: { label: 'Teacher/Staff Salary', emoji: '💼', grad: 'from-blue-500 to-indigo-500' },
  Stationery: { label: 'Stationery', emoji: '✏️', grad: 'from-violet-500 to-purple-500' },
  Maintenance: { label: 'Maintenance / Repair', emoji: '🔧', grad: 'from-amber-500 to-orange-500' },
  Electricity: { label: 'Electricity / Water', emoji: '💡', grad: 'from-yellow-400 to-amber-500' },
  Transport: { label: 'Vehicle Fuel / Maintenance', emoji: '🚌', grad: 'from-emerald-500 to-teal-500' },
  Event: { label: 'Event / Function', emoji: '🎉', grad: 'from-pink-500 to-rose-500' },
  Furniture: { label: 'Furniture / Equipment', emoji: '🪑', grad: 'from-cyan-500 to-sky-500' },
  Other: { label: 'Other', emoji: '📦', grad: 'from-slate-500 to-slate-700' },
};

const FALLBACK_GRADS = [
  'from-rose-400 to-sky-500', 'from-sky-400 to-indigo-500', 'from-amber-400 to-orange-500',
  'from-emerald-400 to-teal-500', 'from-violet-500 to-purple-500', 'from-cyan-400 to-sky-500',
];

const categoryMeta = (name: string, i: number) => CATEGORY_META[name] || {
  label: name || 'Other',
  emoji: '🧾',
  grad: FALLBACK_GRADS[i % FALLBACK_GRADS.length],
};

export default function ExpenseCategoriesPage() {
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchData = () => {
    setLoading(true);
    // Backend aggregates the WHOLE ledger in SQL — the old client-side version
    // only saw the first 50 expenses and its Add/Edit/Delete never persisted.
    expenses.categories({ all_years: true })
      .then(res => setData(res.data || []))
      .catch(() => toast.error('Failed to load expense categories'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchData(); }, []);

  const totalSpend = data.reduce((s, c) => s + Number(c.total || 0), 0);
  const topCategory = data.reduce((best, c) => (Number(c.total || 0) > Number(best?.total || 0) ? c : best), data[0] as any);
  const topCategoryLabel = topCategory ? categoryMeta(topCategory.name, 0).label : '—';

  return (
    <div className="animate-fadeIn space-y-3.5 expense-cute-page">
      <PageHeader dense theme={theme} emoji="🏷️" title="Expense Categories"
        subtitle="Spending by category — backend-aggregated summary from every expense 💙"
        decor={['🗂️', '✨', '💫']}
        badge={{ emoji: '🏷️', value: loading ? '—' : data.length, label: 'Categories' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        <StatCard dense theme={theme} emoji="🏷️" label="Categories" value={loading ? '—' : data.length} tint="bg-sky-400" />
        <StatCard dense theme={theme} emoji="💸" label="Total Spend" value={loading ? '—' : `Rs. ${totalSpend.toLocaleString()}`} tint="bg-rose-400" />
        <StatCard dense theme={theme} emoji="🏆" label="Top Category" value={loading ? '—' : topCategoryLabel} tint="bg-amber-400" hint="by amount" />
      </div>

      <div className="space-y-2.5">
        <SectionTitle emoji="🗂️" title="Category Breakdown"
          sub={`${data.length} categor${data.length === 1 ? 'y' : 'ies'} with expenses · read-only summary`} />

        <Panel className="cute-panel">
          {loading ? (
            <LoadingState theme={theme} label="Gathering categories…" />
          ) : data.length === 0 ? (
            <EmptyState theme={theme} emoji="🏷️" title="No categories found"
              hint="Record an expense from Add Expense to see category totals here." />
          ) : (
            <div className="p-3 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {data.map((cat, i) => {
                const meta = categoryMeta(cat.name, i);
                return (
                  <div key={cat.name || cat.id}
                    className="group relative overflow-hidden bg-white/80 backdrop-blur-md rounded-2xl border border-white shadow-[0_6px_20px_-8px_rgba(56,189,248,0.35)] hover:-translate-y-0.5 hover:shadow-lg transition-all duration-200">
                    <div className={`bg-gradient-to-r ${meta.grad} p-3 text-white flex items-center gap-2.5`}>
                      <span className="w-8 h-8 rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center text-base shrink-0">
                        {meta.emoji}
                      </span>
                      <div className="min-w-0">
                        <h3 className="font-bold text-[13px] truncate">{meta.label}</h3>
                        <p className="text-white/80 text-[11px]">{cat.count || 0} transaction{cat.count === 1 ? '' : 's'}</p>
                      </div>
                    </div>
                    <div className="p-3.5">
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <span className="text-[11px] text-slate-400 font-semibold uppercase tracking-wider">Total Spent</span>
                        <Money value={cat.total || 0} tone="rose" strong />
                      </div>
                      <p className="text-[10px] text-slate-400">Defined by the finance ledger — add expenses from the Add Expense page.</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Panel>
      </div>

    </div>
  );
}
