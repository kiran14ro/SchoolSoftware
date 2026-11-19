import { useState, useEffect } from 'react';
import { examApi } from '../../api';
import toast from 'react-hot-toast';
import {
  THEMES, type Theme, themeInputCls, Panel, SectionTitle, GroupLabel, NoticeBar,
  Chips, Badge, Field, ToggleRow, RowActions,
  EmptyState, LoadingState, AddButton,
} from '../../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

const SOFT_CARD = 'p-4 rounded-2xl bg-gradient-to-br from-sky-50/80 to-indigo-50/50 border border-sky-100';

const SAVE_BTN =
  'px-6 py-2.5 bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-2xl text-sm font-bold shadow-lg shadow-sky-200/50 hover:shadow-xl hover:scale-105 active:scale-95 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2';
const CANCEL_BTN =
  'px-4 py-2.5 text-sm font-semibold text-slate-500 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition-colors';

export function DivisionConfig() {
  const [items, setItems] = useState<{ id: number; name: string; min_percentage: number; max_percentage: number; description: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [editId, setEditId] = useState<number | null>(null);
  const [form, setForm] = useState({ name: '', min_percentage: 0, max_percentage: 100, description: '' });
  const [saving, setSaving] = useState(false);

  const DIVISION_COLORS = [
    { gradient: 'from-amber-400 to-orange-500', tone: 'amber' as const },
    { gradient: 'from-emerald-400 to-teal-500', tone: 'emerald' as const },
    { gradient: 'from-sky-400 to-indigo-500', tone: 'sky' as const },
    { gradient: 'from-violet-400 to-purple-500', tone: 'violet' as const },
    { gradient: 'from-rose-400 to-sky-500', tone: 'rose' as const },
    { gradient: 'from-cyan-400 to-sky-500', tone: 'indigo' as const },
    { gradient: 'from-teal-400 to-sky-500', tone: 'sky' as const },
  ];

  const load = () => {
    setLoading(true);
    examApi.divisions.list({ page_size: 200 })
      .then(r => setItems(r.data.results || []))
      .catch(() => toast.error('Failed to load divisions'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const resetForm = () => { setForm({ name: '', min_percentage: 0, max_percentage: 100, description: '' }); setEditId(null); };

  const save = async () => {
    if (!form.name.trim()) { toast.error('Name required'); return; }
    setSaving(true);
    try {
      if (editId) {
        await examApi.divisions.update(editId, form);
        toast.success('Division updated');
      } else {
        await examApi.divisions.create(form);
        toast.success('Division added');
      }
      resetForm();
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || err?.response?.data?.name?.[0] || 'Failed to save');
    }
    setSaving(false);
  };

  const remove = async (id: number) => {
    try {
      await examApi.divisions.delete(id);
      toast.success('Removed');
      load();
    } catch {
      toast.error('Failed to delete');
    }
  };

  return (
    <div className="animate-fadeIn space-y-3.5">
      {/* ==================== FORM PANEL ==================== */}
      <Panel className="p-4">
        <SectionTitle emoji={editId ? '✏️' : '🏆'} title={editId ? 'Edit Division' : 'Add New Division'}
          sub={editId ? 'Update the percentage range for this division' : 'Add grade divisions like Distinction, First Division, etc.'}
          right={editId ? <Badge tone="amber">✏️ Editing</Badge> : (items.length > 0 ? <Badge tone="emerald">📊 {items.length} Active</Badge> : undefined)} />

        <div className="mt-3.5 space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="Division Name" required hint="e.g. Distinction, First Division">
              <input value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                className={inp} placeholder="e.g. Distinction" />
            </Field>
            <Field label="Min Percentage" hint="Lowest mark in this band">
              <div className="relative">
                <input type="number" value={form.min_percentage}
                  onChange={e => setForm(p => ({ ...p, min_percentage: Number(e.target.value) }))}
                  className={`${inp} pr-8`} />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">%</span>
              </div>
            </Field>
            <Field label="Max Percentage" hint="Highest mark in this band">
              <div className="relative">
                <input type="number" value={form.max_percentage}
                  onChange={e => setForm(p => ({ ...p, max_percentage: Number(e.target.value) }))}
                  className={`${inp} pr-8`} />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">%</span>
              </div>
            </Field>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button onClick={save} disabled={saving} className={SAVE_BTN}>
              {saving ? (
                <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
              ) : (
                <span>{editId ? '✅' : '✨'}</span>
              )}
              {editId ? 'Update Division' : 'Add Division'}
            </button>
            {editId && (
              <button onClick={resetForm} className={CANCEL_BTN}>✕ Cancel</button>
            )}
          </div>
        </div>
      </Panel>

      {/* ==================== DIVISIONS LIST ==================== */}
      <Panel>
        {loading ? (
          <LoadingState theme={theme} label="Loading divisions…" />
        ) : items.length === 0 ? (
          <EmptyState theme={theme} emoji="🏆" title="No divisions configured"
            hint="Add grade divisions like Distinction, First Division, etc. to define your grading system." />
        ) : (
          <div className="p-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((d, idx) => {
              const color = DIVISION_COLORS[idx % DIVISION_COLORS.length];
              const range = Number(d.max_percentage) - Number(d.min_percentage);
              return (
                <div key={d.id}
                  className={`group relative bg-white/80 rounded-2xl border overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
                    editId === d.id ? 'border-sky-300 shadow-md shadow-sky-100/60' : 'border-slate-100'}`}>
                  <div className={`h-1.5 bg-gradient-to-r ${color.gradient}`} />

                  <div className="p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className={`w-11 h-11 rounded-2xl bg-gradient-to-br ${color.gradient} flex items-center justify-center shadow-md`}>
                          <span className="text-white font-bold text-[10px]">{Number(d.min_percentage)}–{Number(d.max_percentage)}%</span>
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-800 truncate">{d.name}</p>
                          <Badge tone={color.tone}>{Number(d.min_percentage)}% – {Number(d.max_percentage)}%</Badge>
                        </div>
                      </div>
                      <RowActions
                        onEdit={() => { setEditId(d.id); setForm({ name: d.name, min_percentage: Number(d.min_percentage), max_percentage: Number(d.max_percentage), description: d.description || '' }); }}
                        onDelete={() => remove(d.id)} />
                    </div>

                    <div className="mt-3">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Range</span>
                        <span className="text-[10px] text-slate-400 font-semibold">{range.toFixed(1)}% wide</span>
                      </div>
                      <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                        <div className={`h-full bg-gradient-to-r ${color.gradient} rounded-full transition-all duration-500`}
                          style={{ width: `${Math.min(Number(d.max_percentage), 100)}%` }} />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Panel>
    </div>
  );
}

export function RemarksConfig() {
  const [items, setItems] = useState([
    { id: 1, name: 'Excellent Performance', category: 'academic' },
    { id: 2, name: 'Very Good', category: 'academic' },
    { id: 3, name: 'Good', category: 'academic' },
    { id: 4, name: 'Needs Improvement', category: 'academic' },
    { id: 5, name: 'Outstanding', category: 'behavior' },
    { id: 6, name: 'Satisfactory', category: 'behavior' },
  ]);
  const [form, setForm] = useState({ name: '', category: 'academic' });
  const [editId, setEditId] = useState<number | null>(null);
  const [filterCategory, setFilterCategory] = useState<string>('all');

  const CATEGORY_CONFIG: Record<string, { icon: string; label: string; tone: 'sky' | 'emerald' | 'violet' }> = {
    academic: { icon: '📚', label: 'Academic', tone: 'sky' },
    behavior: { icon: '🌟', label: 'Behavior', tone: 'emerald' },
    general: { icon: '💬', label: 'General', tone: 'violet' },
  };

  const add = () => {
    if (!form.name.trim()) { toast.error('Name required'); return; }
    if (editId) {
      setItems(p => p.map(i => i.id === editId ? { ...i, name: form.name, category: form.category } : i));
      toast.success('Remark updated');
    } else {
      setItems(p => [...p, { id: Date.now(), ...form }]);
      toast.success('Remark added');
    }
    setForm({ name: '', category: 'academic' });
    setEditId(null);
  };

  const remove = (id: number) => {
    setItems(p => p.filter(i => i.id !== id));
    toast.success('Removed');
  };

  const filtered = filterCategory === 'all' ? items : items.filter(i => i.category === filterCategory);
  const categoryCounts = { all: items.length, academic: items.filter(i => i.category === 'academic').length, behavior: items.filter(i => i.category === 'behavior').length, general: items.filter(i => i.category === 'general').length };

  return (
    <div className="animate-fadeIn space-y-3.5">
      {/* ==================== FORM PANEL ==================== */}
      <Panel className="p-4">
        <SectionTitle emoji={editId ? '✏️' : '💬'} title={editId ? 'Edit Remark' : 'Add New Remark'}
          sub={`${items.length} remark${items.length !== 1 ? 's' : ''} across ${Object.keys(CATEGORY_CONFIG).length} categories`}
          right={editId ? <Badge tone="amber">✏️ Editing</Badge> : undefined} />

        <div className="mt-3.5 flex flex-col sm:flex-row gap-3">
          <div className="flex-1">
            <Field label="Remark Text" required hint="e.g. Excellent Performance">
              <input value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                className={inp} placeholder="e.g. Excellent Performance" />
            </Field>
          </div>
          <div className="w-full sm:w-48">
            <Field label="Category">
              <select value={form.category} onChange={e => setForm(p => ({ ...p, category: e.target.value }))} className={inp}>
                <option value="academic">📚 Academic</option>
                <option value="behavior">🌟 Behavior</option>
                <option value="general">💬 General</option>
              </select>
            </Field>
          </div>
          <div className="flex items-end gap-2">
            <button onClick={add} className={SAVE_BTN}>
              <span>{editId ? '✅' : '✨'}</span> {editId ? 'Update' : 'Add'} Remark
            </button>
            {editId && (
              <button onClick={() => { setEditId(null); setForm({ name: '', category: 'academic' }); }} className={CANCEL_BTN}>✕ Cancel</button>
            )}
          </div>
        </div>
      </Panel>

      {/* ==================== FILTER CHIPS ==================== */}
      <Panel className="p-3.5">
        <Chips theme={theme} value={filterCategory} onChange={setFilterCategory}
          items={[
            { key: 'all', label: '📋 All Remarks', count: categoryCounts.all },
            { key: 'academic', label: '📚 Academic', count: categoryCounts.academic },
            { key: 'behavior', label: '🌟 Behavior', count: categoryCounts.behavior },
            { key: 'general', label: '💬 General', count: categoryCounts.general },
          ]} />
      </Panel>

      {/* ==================== REMARKS GRID ==================== */}
      <Panel>
        {filtered.length === 0 ? (
          <EmptyState theme={theme} emoji="💬" title="No remarks found"
            hint={filterCategory === 'all' ? 'Add remarks to use in student progress cards and reports.' : `No ${filterCategory} remarks yet. Add one above.`} />
        ) : (
          <div className="p-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((r) => {
              const catConfig = CATEGORY_CONFIG[r.category] || CATEGORY_CONFIG.general;
              return (
                <div key={r.id}
                  className={`group relative bg-white/80 rounded-2xl border p-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
                    editId === r.id ? 'border-sky-300 shadow-md shadow-sky-100/60' : 'border-slate-100'}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-lg shrink-0 group-hover:scale-110 transition-transform">
                        {catConfig.icon}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-800 truncate">{r.name}</p>
                        <div className="mt-1">
                          <Badge tone={catConfig.tone}>{catConfig.icon} {catConfig.label}</Badge>
                        </div>
                      </div>
                    </div>
                    <RowActions
                      onEdit={() => { setEditId(r.id); setForm({ name: r.name, category: r.category }); }}
                      onDelete={() => remove(r.id)} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Panel>
    </div>
  );
}

export function MarkDerivationConfig() {
  const [methods, setMethods] = useState([
    { id: 1, name: 'Theory + Practical', formula: 'Theory 75% + Practical 25%', active: true },
    { id: 2, name: 'Terminal Weighted', formula: 'Terminal 40% + Final 60%', active: false },
    { id: 3, name: 'Best of Two', formula: 'Higher of two exam scores', active: false },
    { id: 4, name: 'Weighted Average', formula: 'Custom weighted formula', active: false },
  ]);

  const toggle = (id: number) => setMethods(p => p.map(m => ({ ...m, active: m.id === id })));

  return (
    <div className="animate-fadeIn space-y-3.5">
      <Panel className="p-4">
        <SectionTitle emoji="🔢" title="Mark Derivation"
          sub="How final marks are computed — tap a method to make it active"
          right={<Badge tone="sky">🔢 {methods.filter(m => m.active).length} of {methods.length} active</Badge>} />

        <div className="mt-3.5 grid gap-2.5 sm:grid-cols-2">
          {methods.map(m => (
            <button key={m.id} onClick={() => toggle(m.id)} type="button"
              className={`text-left flex items-center justify-between gap-3 p-3.5 rounded-2xl border transition-all duration-200 ${
                m.active
                  ? 'border-sky-200 bg-gradient-to-br from-sky-50/90 to-indigo-50/60 shadow-lg shadow-sky-100/50'
                  : 'border-slate-200 bg-white hover:border-sky-200 hover:shadow-sm'}`}>
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-800 truncate">{m.name}</p>
                <p className="text-[11px] text-slate-400 mt-0.5 truncate">{m.formula}</p>
              </div>
              {m.active ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-gradient-to-r from-sky-500 to-indigo-500 text-white shadow-md shadow-sky-200/60 shrink-0">
                  ✓ Active
                </span>
              ) : (
                <span className="text-[10px] font-bold text-slate-300 shrink-0">Tap to use</span>
              )}
            </button>
          ))}
        </div>

        <div className="mt-3.5">
          <NoticeBar tone="sky" emoji="💡">Only one derivation method is active at a time — it is applied while compiling marksheets.</NoticeBar>
        </div>
      </Panel>
    </div>
  );
}

export function EvaluationConfig() {
  const [methods, setMethods] = useState([
    { id: 1, name: 'Theory', weight: 60, active: true },
    { id: 2, name: 'Practical', weight: 20, active: true },
    { id: 3, name: 'Project', weight: 10, active: false },
    { id: 4, name: 'Internal', weight: 10, active: false },
    { id: 5, name: 'Assignment', weight: 0, active: false },
    { id: 6, name: 'Presentation', weight: 0, active: false },
    { id: 7, name: 'CAS', weight: 0, active: false },
  ]);

  const toggle = (id: number) => setMethods(p => p.map(m => m.id === id ? { ...m, active: !m.active } : m));
  const updateWeight = (id: number, w: number) => setMethods(p => p.map(m => m.id === id ? { ...m, weight: w } : m));

  const total = methods.filter(m => m.active).reduce((s, m) => s + m.weight, 0);

  return (
    <div className="animate-fadeIn space-y-3.5">
      <Panel className="p-4">
        <SectionTitle emoji="📊" title="Evaluation Setup"
          sub="Components that make up a subject's marks — tap a card to switch it on"
          right={
            <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold ${
              total === 100
                ? 'bg-gradient-to-r from-emerald-50 to-teal-50 text-emerald-700 ring-1 ring-emerald-200'
                : 'bg-gradient-to-r from-amber-50 to-orange-50 text-amber-700 ring-1 ring-amber-200'}`}>
              ⚖️ Total: {total}%
            </span>
          } />

        <div className="mt-3.5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {methods.map(m => (
            <div key={m.id} onClick={() => toggle(m.id)}
              className={`p-3.5 rounded-2xl border cursor-pointer transition-all duration-200 ${
                m.active
                  ? 'border-sky-200 bg-gradient-to-br from-sky-50/90 to-indigo-50/60 shadow-md shadow-sky-100/50'
                  : 'border-slate-200 bg-white hover:border-sky-200 hover:shadow-sm'}`}>
              <div className="flex items-center justify-between gap-2 mb-2">
                <p className="text-sm font-bold text-slate-800 truncate">{m.name}</p>
                <span className={`w-5 h-5 rounded-lg flex items-center justify-center transition-all shrink-0 ${
                  m.active ? 'bg-gradient-to-br from-sky-500 to-indigo-500 text-white shadow-sm' : 'border-2 border-slate-200'}`}>
                  {m.active && '✓'}
                </span>
              </div>
              {m.active && (
                <div onClick={e => e.stopPropagation()}>
                  <Field label="Weight %" hint="Share of the total subject marks">
                    <input type="number" value={m.weight} onChange={e => updateWeight(m.id, Number(e.target.value))}
                      className={`${inp} py-2 text-center font-bold`} />
                  </Field>
                </div>
              )}
            </div>
          ))}
        </div>

        {total !== 100 && (
          <div className="mt-3.5">
            <NoticeBar tone="amber" emoji="⚠️">Weights of the active components add up to {total}% — they should total 100%.</NoticeBar>
          </div>
        )}
      </Panel>
    </div>
  );
}

type PublishSettings = {
  hideMarks: boolean; showGrade: boolean; showRank: boolean; showGPA: boolean;
  showRemarks: boolean; allowParentView: boolean; allowStudentView: boolean;
};

export function ResultPublishConfig() {
  const [s, setS] = useState<PublishSettings>(() => {
    const defaults: PublishSettings = {
      hideMarks: false, showGrade: true, showRank: true, showGPA: true,
      showRemarks: true, allowParentView: true, allowStudentView: true,
    };
    try {
      const raw = localStorage.getItem('resultPublishSettings');
      if (raw) return { ...defaults, ...JSON.parse(raw) };
    } catch { /* ignore corrupted storage */ }
    return defaults;
  });
  const toggle = (k: keyof PublishSettings) => setS(p => ({ ...p, [k]: !p[k] }));
  useEffect(() => {
    try { localStorage.setItem('resultPublishSettings', JSON.stringify(s)); } catch { /* storage unavailable */ }
  }, [s]);

  return (
    <div className="animate-fadeIn space-y-3.5">
      <Panel className="p-4">
        <SectionTitle emoji="📢" title="Result Publish Setup"
          sub="What gets shown on published results"
          right={<Badge tone="emerald">✓ Saved automatically</Badge>} />

        <div className="mt-3.5 grid gap-2.5 sm:grid-cols-2">
          {Object.entries(s).map(([k, v]) => (
            <ToggleRow key={k} checked={!!v} onChange={() => toggle(k as keyof typeof s)}
              title={k.replace(/([A-Z])/g, ' $1').replace(/^./, s => s.toUpperCase())} />
          ))}
        </div>

        <div className="mt-3.5">
          <NoticeBar tone="emerald" emoji="💚">Changes are saved to this browser the moment you flip a switch — nothing to save by hand.</NoticeBar>
        </div>
      </Panel>
    </div>
  );
}

export function CASTitleConfig() {
  const [items, setItems] = useState([
    { id: 1, name: 'Creativity', icon: '🎨' },
    { id: 2, name: 'Activity', icon: '🏃' },
    { id: 3, name: 'Service', icon: '🤝' },
    { id: 4, name: 'Leadership', icon: '👑' },
    { id: 5, name: 'Discipline', icon: '🎯' },
    { id: 6, name: 'Participation', icon: '🙋' },
    { id: 7, name: 'Communication', icon: '🗣️' },
    { id: 8, name: 'Responsibility', icon: '📋' },
  ]);
  const [form, setForm] = useState({ name: '', icon: '📋' });

  const add = () => {
    if (!form.name.trim()) { toast.error('Name required'); return; }
    setItems(p => [...p, { id: Date.now(), ...form }]);
    setForm({ name: '', icon: '📋' });
    toast.success('Added');
  };

  const remove = (id: number) => {
    setItems(p => p.filter(i => i.id !== id));
    toast.success('Removed');
  };

  return (
    <div className="animate-fadeIn space-y-3.5">
      <Panel className="p-4">
        <SectionTitle emoji="🎯" title="CAS Title Setup"
          sub="Titles used for the Continuous Assessment System"
          right={<Badge tone="amber">🎯 {items.length} titles</Badge>} />

        <div className={`${SOFT_CARD} mt-3.5`}>
          <GroupLabel emoji="✨">Add a new title</GroupLabel>
          <div className="mt-3 flex flex-col sm:flex-row gap-3 sm:items-end">
            <div className="flex-1">
              <Field label="Title Name" required>
                <input value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                  className={inp} placeholder="Title name…" />
              </Field>
            </div>
            <div className="w-full sm:w-28">
              <Field label="Icon" hint="Any emoji">
                <input value={form.icon} onChange={e => setForm(p => ({ ...p, icon: e.target.value }))}
                  className={`${inp} text-center`} placeholder="📋" />
              </Field>
            </div>
            <AddButton theme={theme} onClick={add} label="Add" />
          </div>
        </div>
      </Panel>

      <Panel>
        <div className="p-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
          {items.map(t => (
            <div key={t.id}
              className="group relative p-3.5 rounded-2xl border border-slate-100 bg-white/80 text-center hover:border-amber-200 hover:shadow-md transition-all duration-200">
              <div className="w-10 h-10 rounded-2xl mx-auto flex items-center justify-center text-xl bg-gradient-to-br from-amber-50 to-orange-50">
                <span>{t.icon}</span>
              </div>
              <p className="font-bold text-sm text-slate-800 mt-2 truncate">{t.name}</p>
              <button onClick={() => remove(t.id)}
                className="absolute top-2 right-2 p-1.5 rounded-xl text-rose-400 hover:bg-rose-50 hover:text-rose-600 transition-colors text-xs"
                title="Remove">✕</button>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
