import { useState } from 'react';
import { academicYears, schoolSetup, examApi, sections as sectionsApi } from '../../api';
import type { AcademicYear, ClassRoom, ExamType, Faculty, Level, Program, Section, Subject } from '../../types';
import toast from 'react-hot-toast';
import DeleteConfirmModal from '../../components/DeleteConfirmModal';
import {
  THEMES, type Theme, themeInputCls, Panel, PageHeader, SectionTitle, GroupLabel, NoticeBar,
  SearchInput, Chips, StatCard, Badge, Field, ToggleRow, RowActions, AddButton,
  Modal, ModalFooter, EmptyState, StatusPill, Th, Tr,
} from '../../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

const SOFT_CARD = 'p-4 rounded-2xl bg-gradient-to-br from-sky-50/80 to-indigo-50/50 border border-sky-100';

const SAVE_BTN =
  'px-6 py-2.5 bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-2xl text-sm font-bold shadow-lg shadow-sky-200/50 hover:shadow-xl hover:scale-105 active:scale-95 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2';

/* ======================== ACADEMIC YEAR TAB ======================== */
export function AcademicYearTab({ years, onRefresh }: { years: AcademicYear[]; onRefresh: () => void }) {
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [form, setForm] = useState({ name: '', start_date_bs: '', end_date_bs: '' });
  const [deleteTarget, setDeleteTarget] = useState<number | null>(null);
  const [activating, setActivating] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'active' | 'archived'>('all');

  const activeYear = years.find(y => y.is_current);

  const apiError = (err: any) => {
    const data = err?.response?.data;
    if (!data) return 'Failed';
    if (typeof data === 'object' && !data.detail) {
      const first = Object.values(data)[0];
      return Array.isArray(first) ? first[0] : String(first);
    }
    return data.detail || 'Failed';
  };

  const openCreate = () => { setEditing(null); setForm({ name: '', start_date_bs: '', end_date_bs: '' }); setShowModal(true); };
  const openEdit = (y: AcademicYear) => { setEditing(y.id); setForm({ name: y.name, start_date_bs: y.start_date_bs || '', end_date_bs: y.end_date_bs || '' }); setShowModal(true); };

  const handleSubmit = async () => {
    if (!form.name.trim()) { toast.error('Name required'); return; }
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        start_date_bs: form.start_date_bs.replace(/\//g, '-'),
        end_date_bs: form.end_date_bs.replace(/\//g, '-'),
      };
      if (editing) await academicYears.update(editing, payload);
      else await academicYears.create(payload);
      toast.success(editing ? 'Updated' : 'Created');
      setShowModal(false); onRefresh();
    } catch (err: any) { toast.error(apiError(err)); }
    setSaving(false);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try { await academicYears.delete(deleteTarget); toast.success('Deleted'); setDeleteTarget(null); onRefresh(); }
    catch (err: any) { toast.error(apiError(err)); }
  };

  const setActive = async (id: number) => {
    setActivating(id);
    try {
      await academicYears.update(id, { is_current: true });
      toast.success('Active year updated');
      onRefresh();
    } catch (err: any) { toast.error('Failed to set active year'); }
    setActivating(null);
  };

  const filtered = years
    .filter(y => {
      if (filter === 'active' && !y.is_current) return false;
      if (filter === 'archived' && y.is_current) return false;
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return y.name.toLowerCase().includes(q) || (y.fiscal_year || '').toLowerCase().includes(q);
    })
    .sort((a, b) => (b.is_current ? 1 : 0) - (a.is_current ? 1 : 0) || b.name.localeCompare(a.name));

  return (
    <div className="animate-fadeIn space-y-3.5">
      {/* ═══ Stats Row ═══ */}
      <div className="grid grid-cols-3 gap-2.5">
        <StatCard dense theme={theme} emoji="📅" label="Total Sessions" value={years.length} tint="bg-sky-400" />
        <StatCard dense theme={theme} emoji="💚" label="Active" value={years.filter(y => y.is_current).length} tint="bg-emerald-400" />
        <StatCard dense theme={theme} emoji="🗄️" label="Archived" value={years.filter(y => !y.is_current).length} tint="bg-amber-400" />
      </div>

      {/* ═══ Session Timeline ═══ */}
      <Panel>
        <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-100 to-sky-100 flex items-center justify-center text-lg shrink-0">🕰️</span>
            <div>
              <h3 className="text-sm font-bold text-slate-800 font-heading">Academic Session Timeline</h3>
              <p className="text-[11px] text-slate-400 font-medium">Every session in chronological order</p>
            </div>
          </div>
          <AddButton theme={theme} onClick={openCreate} label="Add Session" />
        </div>

        <div className="px-4 py-3 border-b border-slate-100/80 flex flex-wrap items-center gap-2.5">
          <SearchInput value={search} onChange={setSearch} placeholder="Search session or fiscal year…" />
          <Chips theme={theme} value={filter} onChange={k => setFilter(k as 'all' | 'active' | 'archived')}
            items={[
              { key: 'all', label: 'All', count: years.length },
              { key: 'active', label: 'Active', count: years.filter(y => y.is_current).length },
              { key: 'archived', label: 'Archived', count: years.filter(y => !y.is_current).length },
            ]} />
        </div>

        {years.length > 0 && !activeYear && (
          <div className="px-4 pt-3">
            <NoticeBar tone="amber" emoji="⚠️">No active session yet — press "Set as Active Session" on a timeline entry below.</NoticeBar>
          </div>
        )}

        <div className="p-4 sm:p-5">
          {filtered.length === 0 ? (
            <EmptyState theme={theme} emoji="📅"
              title={search || filter !== 'all' ? 'No sessions match' : 'No sessions yet'}
              hint={search || filter !== 'all' ? 'Try a different search or filter.' : 'Academic sessions organize your school year into manageable periods.'}
              actionLabel={search || filter !== 'all' ? undefined : 'Create First Session'}
              onAction={search || filter !== 'all' ? undefined : openCreate} />
          ) : (
            <div className="relative">
              {/* Vertical rail */}
              <div className="absolute left-[17px] top-4 bottom-4 w-[3px] rounded-full bg-gradient-to-b from-emerald-300 via-sky-300 to-slate-200" />

              <ul className="space-y-4">
                {filtered.map(y => {
                  const isActive = y.is_current;
                  return (
                    <li key={y.id} className="relative pl-12">
                      {/* Timeline node */}
                      <span className={`absolute left-0 top-1 w-9 h-9 rounded-full flex items-center justify-center shadow-md ring-4 ring-white z-10 text-sm shrink-0 ${
                        isActive
                          ? 'bg-gradient-to-br from-emerald-400 to-teal-500 shadow-lg shadow-emerald-200/70'
                          : 'bg-gradient-to-br from-sky-400 to-indigo-500'}`}>
                        {isActive ? '👑' : '📅'}
                      </span>

                      {/* Entry card */}
                      <div className={`rounded-2xl border p-4 transition-all duration-200 ${
                        isActive
                          ? 'border-emerald-300 bg-gradient-to-br from-emerald-50/80 to-teal-50/40 shadow-lg shadow-emerald-100/60'
                          : 'border-slate-100 bg-white/80 hover:border-sky-200 hover:shadow-md hover:-translate-y-0.5'}`}>
                        <div className="flex items-start justify-between gap-3 flex-wrap">
                          <div className="flex items-center gap-2 flex-wrap min-w-0">
                            <h3 className="text-sm font-extrabold text-slate-800 font-heading">{y.name}</h3>
                            {isActive ? <StatusPill active /> : <Badge tone="slate">○ Archived</Badge>}
                            {y.fiscal_year && <Badge tone="violet">💼 FY {y.fiscal_year}</Badge>}
                          </div>
                          <RowActions onEdit={() => openEdit(y)} onDelete={() => setDeleteTarget(y.id)} />
                        </div>

                        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-sky-50/70 border border-sky-100">
                            <span className="text-base shrink-0">🗓️</span>
                            <div className="min-w-0">
                              <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">BS Calendar</p>
                              <p className="text-xs font-bold text-slate-700 truncate">{y.start_date_bs || 'Not set'} — {y.end_date_bs || 'Not set'}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-indigo-50/70 border border-indigo-100">
                            <span className="text-base shrink-0">📆</span>
                            <div className="min-w-0">
                              <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">AD Calendar</p>
                              <p className="text-xs font-bold text-slate-700 truncate">{y.start_date || 'Not set'} — {y.end_date || 'Not set'}</p>
                            </div>
                          </div>
                        </div>

                        <div className="mt-3">
                          {isActive ? (
                            <p className="text-[11px] font-bold text-emerald-600 flex items-center gap-1.5">
                              ✓ Currently running session — every page uses this
                            </p>
                          ) : (
                            <button onClick={() => setActive(y.id)} disabled={activating === y.id}
                              className="w-full py-2.5 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-xl transition-all flex items-center justify-center gap-1.5 border border-emerald-200 hover:border-emerald-300 active:scale-[0.98] disabled:opacity-50">
                              {activating === y.id ? '⏳ Activating…' : '✓ Set as Active Session'}
                            </button>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>

        <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/60 flex items-center justify-between gap-3 flex-wrap">
          <p className="text-[11px] text-slate-400 font-medium">Showing {filtered.length} of {years.length} session(s)</p>
          {activeYear && <Badge tone="emerald">👑 {activeYear.name} is active</Badge>}
        </div>
      </Panel>

      {/* ═══ Create / Edit Modal ═══ */}
      {showModal && (
        <Modal theme={theme} emoji={editing ? '✏️' : '✨'}
          title={editing ? 'Edit Session' : 'New Academic Session'}
          subtitle={editing ? 'Update session details' : 'Define a new academic year period'}
          onClose={() => setShowModal(false)}
          footer={
            <ModalFooter theme={theme} onCancel={() => setShowModal(false)} onSubmit={handleSubmit} saving={saving}
              submitLabel={editing ? '✅ Update Session' : '✨ Create Session'} />
          }>
          <div className="space-y-4">
            <Field label="Session Name" required hint="e.g. 2083/2084">
              <input value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                className={inp} placeholder="e.g. 2083/2084" autoFocus />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Start Date (BS)" hint="Nepali calendar">
                <input value={form.start_date_bs} onChange={e => setForm(p => ({ ...p, start_date_bs: e.target.value }))}
                  className={inp} placeholder="2083/01/01" />
              </Field>
              <Field label="End Date (BS)" hint="Nepali calendar">
                <input value={form.end_date_bs} onChange={e => setForm(p => ({ ...p, end_date_bs: e.target.value }))}
                  className={inp} placeholder="2084/12/30" />
              </Field>
            </div>
          </div>
        </Modal>
      )}

      {/* ═══ Delete Confirm ═══ */}
      <DeleteConfirmModal
        open={deleteTarget !== null}
        name={years.find(y => y.id === deleteTarget)?.name || ''}
        label="Academic Session"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

/* ======================== CLASS SETUP TAB ======================== */
export function ClassSetupTab({ classrooms, faculties = [], levels = [], programs = [], onRefresh }: {
  classrooms: ClassRoom[]; faculties?: Faculty[]; levels?: Level[]; programs?: Program[]; onRefresh: () => void;
}) {
  const [search, setSearch] = useState('');
  const [showBulkAdd, setShowBulkAdd] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [bulkSaving, setBulkSaving] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '', order: 0, faculty: '' as string | number, level: '' as string | number, program: '' as string | number,
  });
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [showBulkDelete, setShowBulkDelete] = useState(false);

  const filtered = classrooms.filter(c => c.name.toLowerCase().includes(search.toLowerCase()));

  const emptyForm = () => ({
    name: '', order: 0, faculty: '' as string | number, level: '' as string | number, program: '' as string | number,
  });
  const openAdd = () => {
    const nextOrder = classrooms.length > 0 ? Math.max(...classrooms.map(c => c.order || 0)) + 1 : 1;
    setEditing(null); setForm({ ...emptyForm(), order: nextOrder }); setShowModal(true);
  };
  const openEdit = (cl: ClassRoom) => {
    setEditing(cl.id);
    setForm({
      name: cl.name, order: cl.order || 0,
      faculty: cl.faculty ?? '', level: cl.level ?? '', program: cl.program ?? '',
    });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.name.trim()) { toast.error('Name required'); return; }
    const idOrNull = (v: string | number) => v === '' ? null : Number(v);
    const payload = {
      name: form.name.trim(), order: form.order,
      faculty: idOrNull(form.faculty), level: idOrNull(form.level), program: idOrNull(form.program),
    };
    setSaving(true);
    try {
      if (editing) await schoolSetup.classrooms.update(editing, payload);
      else await schoolSetup.classrooms.create(payload);
      toast.success(editing ? 'Class updated' : 'Class created');
      const nextOrder = classrooms.length > 0 ? Math.max(...classrooms.map(c => c.order || 0)) + 1 : 1;
      setShowModal(false); setEditing(null); setForm({ ...emptyForm(), order: nextOrder }); onRefresh();
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed to save'); }
    finally { setSaving(false); }
  };

  const handleDelete = async (id: number) => {
    try { await schoolSetup.classrooms.delete(id); toast.success('Deleted'); setConfirmDelete(null); onRefresh(); } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed'); }
  };

  const handleBulkAdd = async () => {
    const lines = bulkText.split('\n').map(l => l.trim()).filter(l => l.length > 0);
    if (lines.length === 0) { toast.error('Type at least one class name'); return; }
    setBulkSaving(true);
    let success = 0, failed = 0;
    for (let i = 0; i < lines.length; i++) {
      const parts = lines[i].split(',').map(p => p.trim());
      const name = parts[0];
      const order = parts[1] ? Number(parts[1]) : i + 1;
      try { await schoolSetup.classrooms.create({ name, order }); success++; } catch { failed++; }
    }
    toast.success(`${success} class(es) created${failed ? `, ${failed} failed` : ''}`);
    setBulkSaving(false); setShowBulkAdd(false); setBulkText(''); onRefresh();
  };

  const loadDefaultGrades = async () => {
    const grades = Array.from({ length: 10 }, (_, i) => ({ name: `Grade ${i + 1}`, order: i + 1 }));
    setBulkSaving(true);
    let success = 0, failed = 0;
    for (const g of grades) {
      try { await schoolSetup.classrooms.create(g); success++; } catch { failed++; }
    }
    toast.success(`${success} grade(s) created${failed ? `, ${failed} failed` : ''}`);
    setBulkSaving(false); onRefresh();
  };

  const toggleSelect = (id: number) => setSelectedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  const toggleAll = () => setSelectedIds(selectedIds.length === filtered.length ? [] : filtered.map(c => c.id));

  const handleBulkDelete = async () => {
    try {
      await Promise.all(selectedIds.map(id => schoolSetup.classrooms.delete(id)));
      toast.success(`${selectedIds.length} class(es) deleted`);
      setSelectedIds([]); setShowBulkDelete(false); onRefresh();
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed'); }
  };

  return (
    <div className="animate-fadeIn space-y-3.5">
      <Panel>
        <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-lg shrink-0">🏫</span>
            <div>
              <h3 className="text-sm font-bold text-slate-800 font-heading">Classrooms</h3>
              <p className="text-[11px] text-slate-400 font-medium">{classrooms.length} class(es)</p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {selectedIds.length > 0 && (
              <button onClick={() => setShowBulkDelete(true)}
                className="px-3.5 py-2.5 bg-white/80 backdrop-blur-md border border-rose-100 text-rose-500 hover:bg-rose-50 hover:border-rose-200 text-xs font-bold rounded-2xl transition-all flex items-center gap-1.5">
                🗑️ Delete ({selectedIds.length})
              </button>
            )}
            <AddButton theme={theme} onClick={openAdd} label="Add Class" />
            <button onClick={() => setShowBulkAdd(true)}
              className="px-4 py-2.5 bg-white/80 backdrop-blur-md border border-slate-200 text-slate-600 hover:bg-white hover:border-sky-200 text-sm font-bold rounded-2xl transition-all flex items-center gap-2">
              📚 Add Multiple
            </button>
            {classrooms.length === 0 && (
              <button onClick={loadDefaultGrades} disabled={bulkSaving}
                className="px-4 py-2.5 bg-white/80 backdrop-blur-md border border-slate-200 text-slate-600 hover:bg-white hover:border-indigo-200 text-sm font-bold rounded-2xl transition-all flex items-center gap-2 disabled:opacity-50">
                {bulkSaving ? '⏳ Loading…' : '🌱 Load Grade 1-10'}
              </button>
            )}
          </div>
        </div>

        {/* Search + Select All */}
        <div className="px-4 py-3 border-b border-slate-100/80 flex flex-wrap items-center gap-3">
          <SearchInput value={search} onChange={setSearch} placeholder="Search classes…" />
          {filtered.length > 0 && (
            <button onClick={toggleAll}
              className={`px-3 py-2 rounded-full text-[11px] font-bold transition-all border ${
                selectedIds.length === filtered.length
                  ? 'bg-sky-500 text-white border-sky-500 shadow-md shadow-sky-200/50'
                  : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'}`}>
              {selectedIds.length === filtered.length ? '✓ All' : '☐ All'}
            </button>
          )}
          {selectedIds.length > 0 && <Badge tone="sky">🎯 {selectedIds.length} selected</Badge>}
        </div>

        {/* Grid */}
        <div className="p-4">
          {filtered.length === 0 ? (
            <EmptyState theme={theme} emoji="🏫"
              title={search ? 'No matches found' : 'No classes yet'}
              hint={search ? 'Try a different search term.' : 'Add your first class to get the roll started.'}
              actionLabel={search ? undefined : 'Add Class'}
              onAction={search ? undefined : openAdd} />
          ) : (
            <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8 gap-2">
              {filtered.sort((a, b) => {
                const oa = a.order || 0;
                const ob = b.order || 0;
                if (oa !== ob) return oa - ob;
                const na = parseInt(a.name.replace(/\D/g, '')) || 0;
                const nb = parseInt(b.name.replace(/\D/g, '')) || 0;
                if (na !== nb) return na - nb;
                return a.name.localeCompare(b.name);
              }).map((cl, idx) => {
                const isSelected = selectedIds.includes(cl.id);
                const grad = ['from-sky-500 to-indigo-500', 'from-cyan-500 to-sky-500', 'from-indigo-500 to-violet-500', 'from-sky-400 to-indigo-400', 'from-teal-500 to-sky-600'][idx % 5];
                const emoji = ['🎨', '🧸', '🚀', '⭐', '🌈', '📚', '✏️', '🎈', '🧩', '🦋', '🌻', '🍀', '🎯', '🔭', '🎵', '🖼️'][idx % 16];
                return (
                  <div key={cl.id} onClick={() => toggleSelect(cl.id)}
                    className={`group relative overflow-hidden rounded-2xl border-2 cursor-pointer transition-all duration-200 text-center ${
                      isSelected
                        ? 'border-sky-400 bg-gradient-to-br from-sky-50 to-indigo-50 shadow-lg shadow-sky-100'
                        : 'border-slate-100 bg-white hover:border-sky-200 hover:shadow-md hover:-translate-y-0.5'}`}>
                    <div className="absolute -top-2 -right-2 text-4xl opacity-[0.12] group-hover:opacity-25 group-hover:scale-110 transition-all duration-300 select-none">{emoji}</div>
                    {isSelected && (
                      <div className="absolute top-1.5 right-1.5 z-10 w-5 h-5 bg-sky-500 rounded-full flex items-center justify-center shadow-md ring-2 ring-white text-[10px] text-white">✓</div>
                    )}
                    <div className="p-3 relative">
                      <div className={`w-12 h-12 mx-auto rounded-full bg-gradient-to-br ${grad} flex items-center justify-center shadow-md shadow-sky-200/50 ring-4 ring-white mb-2 transition-transform duration-300 group-hover:scale-110`}>
                        <span className="text-xl">{emoji}</span>
                      </div>
                      <p className={`font-bold text-[11px] truncate ${isSelected ? 'text-sky-700' : 'text-slate-700'}`}>{cl.name}</p>
                      <div className="flex gap-1.5 justify-center mt-2">
                        <button onClick={(e) => { e.stopPropagation(); openEdit(cl); }} title="Edit"
                          className="w-7 h-7 rounded-full bg-sky-50 text-sky-600 flex items-center justify-center hover:bg-sky-100 hover:scale-110 transition-all shadow-sm text-[11px]">✏️</button>
                        <button onClick={(e) => { e.stopPropagation(); setConfirmDelete(cl.id); }} title="Delete"
                          className="w-7 h-7 rounded-full bg-rose-50 text-rose-500 flex items-center justify-center hover:bg-rose-100 hover:scale-110 transition-all shadow-sm text-[11px]">🗑️</button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Panel>

      {/* Single Add/Edit Modal */}
      {showModal && (
        <Modal theme={theme} emoji={editing ? '✏️' : '🏫'}
          title={editing ? 'Edit Class' : 'Add Class'}
          subtitle="Name and sort order for a classroom"
          onClose={() => setShowModal(false)}
          footer={
            <ModalFooter theme={theme} onCancel={() => setShowModal(false)} onSubmit={handleSave} saving={saving}
              submitLabel={editing ? '✅ Update Class' : '✨ Create Class'} />
          }>
          <div className="space-y-4">
            <Field label="Class Name" required hint="e.g. Class 1, Nursery">
              <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                className={inp} placeholder="e.g. Class 1, Nursery" autoFocus />
            </Field>
            <Field label="Sort Order" hint="Lower numbers come first">
              <input type="number" value={form.order} onChange={e => setForm(f => ({ ...f, order: Number(e.target.value) }))}
                className={inp} placeholder="1, 2, 3…" />
            </Field>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Field label="Faculty" hint="Filters the Class Subject screen">
                <select className={inp} value={form.faculty}
                  onChange={e => setForm(f => ({ ...f, faculty: e.target.value }))}>
                  <option value="">— None —</option>
                  {faculties.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>
              </Field>
              <Field label="Level" hint="e.g. Primary (1-5)">
                <select className={inp} value={form.level}
                  onChange={e => setForm(f => ({ ...f, level: e.target.value }))}>
                  <option value="">— None —</option>
                  {levels.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>
              </Field>
              <Field label="Program" hint="e.g. NEB, CTEVT">
                <select className={inp} value={form.program}
                  onChange={e => setForm(f => ({ ...f, program: e.target.value }))}>
                  <option value="">— None —</option>
                  {programs.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>
              </Field>
            </div>
          </div>
        </Modal>
      )}

      {/* Bulk Add Modal */}
      {showBulkAdd && (
        <Modal wide theme={theme} emoji="📚" title="Add Multiple Classes"
          subtitle="Type class names, one per line"
          onClose={() => setShowBulkAdd(false)}
          footer={
            <ModalFooter theme={theme} onCancel={() => setShowBulkAdd(false)} onSubmit={handleBulkAdd}
              saving={bulkSaving}
              submitLabel={`✨ Create ${bulkText.split('\n').filter(l => l.trim().length > 0).length || 0} Class(es)`} />
          }>
          <div className="space-y-4">
            <Field label="Class Names" required
              hint="One class per line. Add a comma after the name for sort order (e.g. Class 1, 1)">
              <textarea value={bulkText} onChange={e => setBulkText(e.target.value)} rows={8}
                className={`${inp} font-mono resize-none`}
                placeholder={'Nursery, 1\nLKG, 2\nUKG, 3\nClass 1, 4\nClass 2, 5\nClass 3, 6\nClass 4, 7\nClass 5, 8'} />
            </Field>
            <div className="flex items-center justify-between flex-wrap gap-2">
              <Badge tone="sky">📝 {bulkText.split('\n').filter(l => l.trim().length > 0).length} class(es) detected</Badge>
              <span className="text-[11px] text-slate-400">Max 50 per batch</span>
            </div>
            <NoticeBar tone="sky" emoji="💡">Each line creates one class — blank lines are skipped automatically.</NoticeBar>
          </div>
        </Modal>
      )}

      {/* Delete Confirmations */}
      <DeleteConfirmModal
        open={confirmDelete !== null}
        name={classrooms.find(c => c.id === confirmDelete)?.name || ''}
        label="Class"
        onConfirm={() => confirmDelete !== null && handleDelete(confirmDelete)}
        onCancel={() => setConfirmDelete(null)}
      />

      <DeleteConfirmModal
        open={showBulkDelete}
        name={`${selectedIds.length} selected class(es)`}
        label="Classes"
        onConfirm={handleBulkDelete}
        onCancel={() => setShowBulkDelete(false)}
      />
    </div>
  );
}

export function SubjectSelector({ subjects }: { subjects: Subject[] }) {
  const mandatory = subjects.filter(s => !s.is_optional);
  const optional = subjects.filter(s => s.is_optional);

  return (
    <div className="animate-fadeIn space-y-3.5">
      <Panel className="p-4">
        <SectionTitle emoji="✅" title="Mandatory Subjects"
          sub="Every class must study these"
          right={<Badge tone="emerald">📗 {mandatory.length}</Badge>} />
        <div className="mt-3.5">
          {mandatory.length === 0 ? (
            <EmptyState theme={theme} emoji="📚" title="No mandatory subjects"
              hint="Add subjects with is_optional=false" />
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
              {mandatory.map(s => (
                <div key={s.id}
                  className="p-3 rounded-2xl border-2 border-emerald-200 bg-gradient-to-br from-emerald-50 to-teal-50 text-emerald-700 text-sm font-medium text-center hover:border-emerald-300 hover:shadow-sm transition-all">
                  {s.name}
                </div>
              ))}
            </div>
          )}
        </div>
      </Panel>

      <Panel className="p-4">
        <SectionTitle emoji="📖" title="Optional / Elective"
          sub="Students pick these as their choice"
          right={<Badge tone="amber">📘 {optional.length}</Badge>} />
        <div className="mt-3.5">
          {optional.length === 0 ? (
            <EmptyState theme={theme} emoji="📖" title="No optional subjects"
              hint="Add subjects with is_optional=true" />
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
              {optional.map(s => (
                <div key={s.id}
                  className="p-3 rounded-2xl border-2 border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50 text-amber-700 text-sm font-medium text-center hover:border-amber-300 hover:shadow-sm transition-all">
                  {s.name}
                </div>
              ))}
            </div>
          )}
        </div>
      </Panel>
    </div>
  );
}

/* ======================== SECTIONS TAB ======================== */
export function SectionsTab({ sections: sectionData, allClassRooms, onRefresh }: { sections: Section[]; allClassRooms: ClassRoom[]; onRefresh: () => void }) {
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<{ name: string; class_rooms: number[] }>({ name: '', class_rooms: [] });
  const [addMode, setAddMode] = useState<'single' | 'multiple'>('single');
  const [bulkNames, setBulkNames] = useState('');
  const [editing, setEditing] = useState<number | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);
  const [search, setSearch] = useState('');
  const [filterClass, setFilterClass] = useState<number>(0);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const SECTION_COLORS = [
    { bg: 'from-sky-500 to-indigo-500', light: 'bg-sky-50', border: 'border-sky-200', text: 'text-sky-700', tag: 'bg-sky-100 text-sky-700', tone: 'sky' as const },
    { bg: 'from-indigo-500 to-violet-500', light: 'bg-indigo-50', border: 'border-indigo-200', text: 'text-indigo-700', tag: 'bg-indigo-100 text-indigo-700', tone: 'indigo' as const },
    { bg: 'from-emerald-500 to-teal-500', light: 'bg-emerald-50', border: 'border-emerald-200', text: 'text-emerald-700', tag: 'bg-emerald-100 text-emerald-700', tone: 'emerald' as const },
    { bg: 'from-amber-500 to-orange-500', light: 'bg-amber-50', border: 'border-amber-200', text: 'text-amber-700', tag: 'bg-amber-100 text-amber-700', tone: 'amber' as const },
    { bg: 'from-rose-500 to-pink-500', light: 'bg-rose-50', border: 'border-rose-200', text: 'text-rose-700', tag: 'bg-rose-100 text-rose-700', tone: 'rose' as const },
    { bg: 'from-cyan-500 to-sky-500', light: 'bg-cyan-50', border: 'border-cyan-200', text: 'text-cyan-700', tag: 'bg-cyan-100 text-cyan-700', tone: 'sky' as const },
  ];

  const openCreate = () => { setEditing(null); setAddMode('single'); setForm({ name: '', class_rooms: [] }); setBulkNames(''); setShowModal(true); };
  const openEdit = (sec: Section) => { setEditing(sec.id); setAddMode('single'); setForm({ name: sec.name, class_rooms: sec.class_rooms || [] }); setBulkNames(''); setShowModal(true); };
  const toggleClass = (id: number) => setForm(f => ({
    ...f,
    class_rooms: f.class_rooms.includes(id) ? f.class_rooms.filter(x => x !== id) : [...f.class_rooms, id],
  }));
  const confirmDelete = (id: number, name: string) => { setDeleteTarget({ id, name }); setShowDeleteConfirm(true); };
  const handleDelete = async (id: number) => { await sectionsApi.delete(id); toast.success('Deleted'); onRefresh(); setShowDeleteConfirm(false); };

  const handleSubmit = async () => {
    if (form.class_rooms.length === 0) { toast.error('Select at least one class'); return; }
    const names = editing
      ? [form.name.trim()]
      : addMode === 'multiple'
        ? bulkNames.split(/[\n,]+/).map(n => n.trim()).filter(Boolean)
        : [form.name.trim()];
    if (editing && !names[0]) { toast.error('Name is required'); return; }
    if (!editing && names.length === 0) { toast.error('Enter at least one section name'); return; }
    setSaving(true);
    try {
      if (editing) { await sectionsApi.update(editing, form); toast.success('Section updated'); }
      else {
        await Promise.all(names.map(name => sectionsApi.create({ name, class_rooms: form.class_rooms })));
        toast.success(names.length === 1 ? 'Section created' : `${names.length} sections created`);
      }
      setShowModal(false); setEditing(null); setForm({ name: '', class_rooms: [] }); setBulkNames(''); onRefresh();
    } catch (err: any) {
      const msg = err?.response?.data?.name?.[0] || err?.response?.data?.class_rooms?.[0] || err?.response?.data?.detail || 'Failed to save';
      toast.error(msg);
    } finally { setSaving(false); }
  };

  const filtered = sectionData.filter(s => {
    if (search && !s.name.toLowerCase().includes(search.toLowerCase())) return false;
    if (filterClass && !(s.class_rooms || []).includes(filterClass)) return false;
    return true;
  });

  return (
    <div className="animate-fadeIn space-y-3.5">
      {/* Toolbar */}
      <Panel className="p-4">
        <SectionTitle emoji="✂️" title="Sections"
          sub={`${sectionData.length} section${sectionData.length !== 1 ? 's' : ''} across ${allClassRooms.length} class${allClassRooms.length !== 1 ? 'es' : ''}`}
          right={
            <div className="flex items-center gap-2">
              <div className="flex items-center bg-slate-100 rounded-2xl p-1">
                <button onClick={() => setViewMode('grid')} title="Grid view"
                  className={`p-2 rounded-xl text-xs font-bold transition-all ${
                    viewMode === 'grid' ? 'bg-white text-sky-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}>
                  ▦
                </button>
                <button onClick={() => setViewMode('list')} title="List view"
                  className={`p-2 rounded-xl text-xs font-bold transition-all ${
                    viewMode === 'list' ? 'bg-white text-sky-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}>
                  ☰
                </button>
              </div>
              <AddButton theme={theme} onClick={openCreate} label="Add Section" />
            </div>
          } />

        <div className="mt-3 flex flex-wrap items-center gap-2.5">
          <SearchInput value={search} onChange={setSearch} placeholder="Search sections…" />
          <Badge tone="emerald">● {filtered.length} of {sectionData.length} sections</Badge>
        </div>
      </Panel>

      {/* Filter Pills */}
      <Panel className="p-3.5">
        <Chips theme={theme} value={String(filterClass)} onChange={k => setFilterClass(Number(k) || 0)}
          items={[
            { key: '0', label: '✂️ All Sections', count: sectionData.length },
            ...allClassRooms
              .map(cl => ({ key: String(cl.id), label: cl.name, count: sectionData.filter(s => (s.class_rooms || []).includes(cl.id)).length }))
              .filter(c => (c.count ?? 0) > 0),
          ]} />
      </Panel>

      {/* Content */}
      {sectionData.length === 0 ? (
        <Panel>
          <EmptyState theme={theme} emoji="✂️" title="No sections created yet"
            hint="Sections help organize students within classes. Create sections like A, B, C for your classes."
            actionLabel="Create First Section" onAction={openCreate} />
        </Panel>
      ) : filtered.length === 0 ? (
        <Panel>
          <EmptyState theme={theme} emoji="🔍" title={`No sections match "${search}"`}
            hint="Try a different search term or class filter." />
        </Panel>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filtered.map((sec, idx) => {
            const color = SECTION_COLORS[idx % SECTION_COLORS.length];
            return (
              <div key={sec.id}
                className="group relative bg-white/80 rounded-2xl border overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
                <div className={`bg-gradient-to-r ${color.bg} px-4 py-3.5 relative overflow-hidden`}>
                  <div className="absolute -top-6 -right-6 w-20 h-20 bg-white/10 rounded-full blur-xl" />
                  <div className="absolute -bottom-4 -left-4 w-16 h-16 bg-white/10 rounded-full blur-lg" />
                  <div className="relative z-10 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-10 h-10 bg-white/25 rounded-2xl flex items-center justify-center backdrop-blur-sm shrink-0">
                        <span className="text-white font-bold text-lg">{sec.name}</span>
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-bold text-white text-sm truncate">Section {sec.name}</h3>
                        <p className="text-white/70 text-[11px]">{(sec.class_rooms || []).length} class{(sec.class_rooms || []).length !== 1 ? 'es' : ''} assigned</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button onClick={() => openEdit(sec)} title="Edit"
                        className="p-1.5 bg-white/20 hover:bg-white/30 rounded-xl backdrop-blur-sm transition-colors text-[11px]">✏️</button>
                      <button onClick={() => confirmDelete(sec.id, sec.name)} title="Delete"
                        className="p-1.5 bg-white/20 hover:bg-rose-400/40 rounded-xl backdrop-blur-sm transition-colors text-[11px]">🗑️</button>
                    </div>
                  </div>
                </div>
                <div className="p-3">
                  <div className="flex flex-wrap gap-1.5 min-h-[30px]">
                    {(sec.class_room_names || []).length > 0 ? (
                      (sec.class_room_names || []).map((cn, ci) => (
                        <span key={ci} className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold ${color.tag}`}>
                          🏫 {cn}
                        </span>
                      ))
                    ) : (
                      <span className="text-slate-300 text-xs italic">No classes assigned</span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <Panel>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  <Th className="w-12">#</Th>
                  <Th>Section</Th>
                  <Th>Assigned Classes</Th>
                  <Th>Stats</Th>
                  <Th align="right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((sec, idx) => {
                  const color = SECTION_COLORS[idx % SECTION_COLORS.length];
                  return (
                    <Tr key={sec.id} theme={theme}>
                      <td className="px-3 py-2.5 text-xs text-slate-400">{idx + 1}</td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <span className={`w-10 h-10 rounded-2xl bg-gradient-to-br ${color.bg} flex items-center justify-center shadow-md shrink-0`}>
                            <span className="text-white font-bold text-base">{sec.name}</span>
                          </span>
                          <div className="min-w-0">
                            <p className="font-bold text-slate-700 truncate">Section {sec.name}</p>
                            <p className="text-[11px] text-slate-400">{(sec.class_room_names || []).length} class{(sec.class_room_names || []).length !== 1 ? 'es' : ''}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap gap-1.5">
                          {(sec.class_room_names || []).length > 0 ? (
                            (sec.class_room_names || []).map((cn, ci) => (
                              <span key={ci} className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold ${color.tag}`}>
                                🏫 {cn}
                              </span>
                            ))
                          ) : (
                            <span className="text-slate-300 text-xs italic">No classes</span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge tone={color.tone}>▦ {(sec.class_rooms || []).length}</Badge>
                      </td>
                      <td className="px-3 py-2.5">
                        <RowActions onEdit={() => openEdit(sec)} onDelete={() => confirmDelete(sec.id, sec.name)} />
                      </td>
                    </Tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/60 flex items-center justify-between gap-3 flex-wrap">
            <p className="text-[11px] text-slate-400 font-medium">Showing {filtered.length} of {sectionData.length} sections</p>
            <Badge tone="emerald">● Active</Badge>
          </div>
        </Panel>
      )}

      {/* Modal */}
      {showModal && (
        <Modal theme={theme} emoji={editing ? '✏️' : '✂️'}
          title={editing ? 'Edit Section' : 'Create New Section'}
          subtitle="Name the section and assign it to classes"
          onClose={() => { setShowModal(false); setEditing(null); }}
          footer={
            <ModalFooter theme={theme}
              onCancel={() => { setShowModal(false); setEditing(null); }}
              onSubmit={handleSubmit} saving={saving}
              submitLabel={editing ? '✅ Update Section' : '✨ ' + (addMode === 'multiple' ? 'Create All' : 'Create Section')} />
          }>
          <div className="space-y-4">
            {!editing && (
              <div className="flex items-center gap-1 bg-slate-100 rounded-2xl p-1">
                <button type="button" onClick={() => setAddMode('single')}
                  className={`flex-1 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    addMode === 'single' ? 'bg-white text-sky-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                  ✂️ Single
                </button>
                <button type="button" onClick={() => setAddMode('multiple')}
                  className={`flex-1 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    addMode === 'multiple' ? 'bg-white text-sky-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                  ✨ Multiple at once
                </button>
              </div>
            )}

            {addMode === 'multiple' && !editing ? (
              <Field label="Section Names" required
                hint={`All created sections will be assigned to the classes you select below · ${bulkNames.split(/[\n,]+/).map(n => n.trim()).filter(Boolean).length} section(s)`}>
                <textarea value={bulkNames} onChange={e => setBulkNames(e.target.value)} rows={3}
                  className={`${inp} resize-none`} placeholder={'One per line (or comma separated)\ne.g.\nA\nB\nC'} />
              </Field>
            ) : (
              <Field label="Section Name" required hint="e.g. A, B, C">
                <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  className={inp} placeholder="e.g. A, B, C" autoFocus />
              </Field>
            )}

            <div>
              <div className="flex items-center justify-between mb-1.5 flex-wrap gap-2">
                <GroupLabel emoji="🏫">Assign to Classes</GroupLabel>
                <Badge tone="sky">({form.class_rooms.length} selected)</Badge>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-52 overflow-y-auto p-3 rounded-2xl border-2 border-slate-200 bg-slate-50/60">
                {allClassRooms.map(cl => {
                  const checked = form.class_rooms.includes(cl.id);
                  return (
                    <label key={cl.id} onClick={() => toggleClass(cl.id)}
                      className={`flex items-center gap-2.5 px-3 py-2.5 rounded-2xl border-2 cursor-pointer transition-all text-sm ${
                        checked
                          ? 'border-sky-400 bg-sky-50 text-sky-800 font-semibold shadow-sm shadow-sky-100/50'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'}`}>
                      <span className={`w-5 h-5 rounded-lg flex items-center justify-center border-2 transition-all text-[10px] ${
                        checked ? 'border-sky-500 bg-sky-500 text-white' : 'border-slate-300 bg-white'}`}>
                        {checked ? '✓' : ''}
                      </span>
                      {cl.name}
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        </Modal>
      )}

      <DeleteConfirmModal open={showDeleteConfirm} name={deleteTarget?.name || ''} label="Section"
        onConfirm={() => handleDelete(deleteTarget!.id)} onCancel={() => setShowDeleteConfirm(false)} />
    </div>
  );
}

/* ======================== SUBJECT DATA TABLE ======================== */
export function SubjectDataTable({ items, onRefresh }: { items: Subject[]; onRefresh: () => void }) {
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);
  const [form, setForm] = useState({ code: '', name: '', full_marks: 0, pass_marks: 0, practical_marks: 0, practical_pass_marks: 0, category: 'A', publish: false });
  const [showBulkAdd, setShowBulkAdd] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [bulkSaving, setBulkSaving] = useState(false);
  const [bulkDefaults, setBulkDefaults] = useState({ full_marks: 100, pass_marks: 35, practical_marks: 0, practical_pass_marks: 0, category: 'A', publish: false });
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [showBulkDelete, setShowBulkDelete] = useState(false);

  const filtered = items.filter(s => s.name.toLowerCase().includes(search.toLowerCase()) || s.code.toLowerCase().includes(search.toLowerCase()));

  const toggleSelect = (id: number) => setSelectedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  const toggleSelectAll = () => {
    if (selectedIds.length === filtered.length) setSelectedIds([]);
    else setSelectedIds(filtered.map(s => s.id));
  };
  const handleBulkDelete = async () => {
    let success = 0, failed = 0;
    for (const id of selectedIds) {
      try { await examApi.subjects.delete(id); success++; } catch { failed++; }
    }
    toast.success(`${success} deleted${failed ? `, ${failed} failed` : ''}`);
    setSelectedIds([]);
    setShowBulkDelete(false);
    onRefresh();
  };

  const openAdd = () => { setEditing(null); setForm({ code: '', name: '', full_marks: 0, pass_marks: 0, practical_marks: 0, practical_pass_marks: 0, category: 'A', publish: false }); setShowModal(true); };
  const openEdit = (s: Subject) => { setEditing(s.id); setForm({ code: s.code, name: s.name, full_marks: s.full_marks, pass_marks: s.pass_marks, practical_marks: s.practical_marks, practical_pass_marks: s.practical_pass_marks, category: s.category || 'A', publish: s.publish }); setShowModal(true); };

  const handleSave = async () => {
    if (!form.name.trim()) { toast.error('Name required'); return; }
    setSaving(true);
    try {
      let res;
      if (editing) res = await examApi.subjects.update(editing, form);
      else res = await examApi.subjects.create(form);
      toast.success(editing ? 'Subject updated' : 'Subject created');
      setShowModal(false);
      onRefresh();
    } catch (err: any) {
      const msg = err?.response?.data ? JSON.stringify(err.response.data) : err.message || 'Failed';
      toast.error(msg);
    }
    setSaving(false);
  };

  const handleDelete = async (id: number) => {
    try { await examApi.subjects.delete(id); toast.success('Subject deleted'); setConfirmDelete(null); onRefresh(); } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed to delete'); }
  };

  const handleBulkAdd = async () => {
    const lines = bulkText.split('\n').map(l => l.trim()).filter(l => l.length > 0);
    if (lines.length === 0) { toast.error('Type at least one subject name'); return; }
    setBulkSaving(true);
    let success = 0, failed = 0;
    for (const line of lines) {
      const parts = line.split(',').map(p => p.trim());
      const name = parts[0];
      const code = parts[1] || '';
      try {
        await examApi.subjects.create({ name, code, ...bulkDefaults });
        success++;
      } catch { failed++; }
    }
    toast.success(`${success} subject(s) created${failed ? `, ${failed} failed` : ''}`);
    setBulkSaving(false);
    setShowBulkAdd(false);
    setBulkText('');
    onRefresh();
  };

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={theme} emoji="📚" title="Subject Setup"
        subtitle="Academic subjects, marks configuration & publishing — all in one happy place ✨"
        badge={{ emoji: '📚', value: items.length, label: 'Subjects' }} />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <StatCard dense theme={theme} emoji="📚" label="Total Subjects" value={items.length} tint="bg-sky-400" />
        <StatCard dense theme={theme} emoji="📣" label="Published" value={items.filter(s => s.publish).length} tint="bg-emerald-400" />
        <StatCard dense theme={theme} emoji="🧪" label="With Practical" value={items.filter(s => Number(s.practical_marks) > 0).length} tint="bg-violet-400" />
        <StatCard dense theme={theme} emoji="⭐" label="Optional" value={items.filter(s => s.is_optional).length} tint="bg-amber-400" />
      </div>

      <Panel>
        <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-lg shrink-0">📚</span>
            <div>
              <h3 className="text-sm font-bold text-slate-800 font-heading">Subject</h3>
              <p className="text-[11px] text-slate-400 font-medium">{items.length} records</p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {selectedIds.length > 0 && (
              <button onClick={() => setShowBulkDelete(true)}
                className="px-3.5 py-2.5 bg-white/80 backdrop-blur-md border border-rose-100 text-rose-500 hover:bg-rose-50 hover:border-rose-200 text-xs font-bold rounded-2xl transition-all flex items-center gap-1.5">
                🗑️ Delete ({selectedIds.length})
              </button>
            )}
            <AddButton theme={theme} onClick={openAdd} label="Add" />
            <button onClick={() => setShowBulkAdd(true)}
              className="px-4 py-2.5 bg-white/80 backdrop-blur-md border border-slate-200 text-slate-600 hover:bg-white hover:border-sky-200 text-sm font-bold rounded-2xl transition-all flex items-center gap-2">
              📚 Add Multiple
            </button>
          </div>
        </div>

        <div className="px-4 py-3 border-b border-slate-100/80 flex flex-wrap items-center gap-2.5">
          <SearchInput value={search} onChange={setSearch} placeholder="Search name or code…" />
          {selectedIds.length > 0 && <Badge tone="sky">🎯 {selectedIds.length} selected</Badge>}
        </div>

        <div className="overflow-x-auto">
          <table className="cute-table w-full text-sm">
            <thead className="border-0 bg-transparent">
              <tr>
                <Th className="w-10">
                  <input type="checkbox" checked={filtered.length > 0 && selectedIds.length === filtered.length}
                    onChange={toggleSelectAll} className="w-3.5 h-3.5 rounded border-slate-300 accent-sky-500 cursor-pointer" />
                </Th>
                <Th className="w-10">SN</Th>
                <Th className="w-16">Code</Th>
                <Th>Name</Th>
                <Th className="w-14">T-FM</Th>
                <Th className="w-14">T-PM</Th>
                <Th className="w-14">P-FM</Th>
                <Th className="w-14">P-PM</Th>
                <Th className="w-16">Cat</Th>
                <Th className="w-20">Status</Th>
                <Th align="right" className="w-16">Action</Th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-12">
                    <EmptyState theme={theme} emoji="📚"
                      title={search ? 'No matches found' : 'No subjects yet'}
                      hint={search ? 'Try a different search term.' : 'Add your first subject to get the timetable going.'}
                      actionLabel={search ? undefined : 'Add Subject'}
                      onAction={search ? undefined : openAdd} />
                  </td>
                </tr>
              ) : filtered.map((s, idx) => (
                <Tr key={s.id} theme={theme} className="!border-0 hover:!bg-sky-50/70 transition-colors">
                  <td className="px-3 py-2.5">
                    <input type="checkbox" checked={selectedIds.includes(s.id)} onChange={() => toggleSelect(s.id)}
                      className="w-3.5 h-3.5 rounded border-slate-300 accent-sky-500 cursor-pointer" />
                  </td>
                  <td className="px-3 py-2.5 text-[11px] text-slate-400 font-medium">{idx + 1}</td>
                  <td className="px-3 py-2.5">
                    <span className="inline-block px-1.5 py-0.5 rounded bg-slate-100 font-mono text-[11px] font-bold text-slate-500">{s.code || '—'}</span>
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="text-[13px] font-semibold text-slate-700 truncate">{s.name}</span>
                  </td>
                  <td className="px-3 py-2.5"><span className="text-xs font-bold text-slate-600">{s.full_marks}</span></td>
                  <td className="px-3 py-2.5"><span className="text-xs font-bold text-amber-600">{s.pass_marks}</span></td>
                  <td className="px-3 py-2.5"><span className="text-xs font-bold text-slate-600">{s.practical_marks || '—'}</span></td>
                  <td className="px-3 py-2.5"><span className="text-xs font-bold text-amber-600">{s.practical_pass_marks || '—'}</span></td>
                  <td className="px-3 py-2.5"><Badge tone="violet">{s.category || 'A'}</Badge></td>
                  <td className="px-3 py-2.5">
                    {s.publish ? <StatusPill active /> : <Badge tone="slate">○ Draft</Badge>}
                  </td>
                  <td className="px-3 py-2.5">
                    <RowActions onEdit={() => openEdit(s)} onDelete={() => setConfirmDelete(s.id)} />
                  </td>
                </Tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Delete Confirmation */}
      <DeleteConfirmModal
        open={confirmDelete !== null}
        name={items.find(s => s.id === confirmDelete)?.name || ''}
        label="Subject"
        onConfirm={() => confirmDelete !== null && handleDelete(confirmDelete)}
        onCancel={() => setConfirmDelete(null)}
      />

      {/* Bulk Delete Confirmation */}
      <DeleteConfirmModal
        open={showBulkDelete}
        name={`${selectedIds.length} subject(s)`}
        label="Subjects"
        onConfirm={handleBulkDelete}
        onCancel={() => setShowBulkDelete(false)}
      />

      {/* Add/Edit Modal */}
      {showModal && (
        <Modal wide theme={theme} emoji={editing ? '✏️' : '📚'}
          title={editing ? 'Edit Subject' : 'Add New Subject'}
          subtitle={editing ? 'Update subject details below' : 'Fill in the subject information'}
          onClose={() => setShowModal(false)}
          footer={
            <ModalFooter theme={theme} onCancel={() => setShowModal(false)} onSubmit={handleSave} saving={saving}
              submitLabel={editing ? '✅ Update Subject' : '✨ Create Subject'} />
          }>
          <div className="space-y-4">
            <div className={SOFT_CARD}>
              <GroupLabel emoji="🆔">Basic Information</GroupLabel>
              <div className="mt-3 space-y-3">
                <Field label="Subject Name" required hint="e.g. English, Mathematics, Science">
                  <input type="text" value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                    className={inp} placeholder="e.g. English, Mathematics, Science" />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Subject Code" hint="Short code used on report cards">
                    <input type="text" value={form.code} onChange={e => setForm(p => ({ ...p, code: e.target.value }))}
                      className={`${inp} font-mono uppercase`} placeholder="ENG, NEP, SCI" />
                  </Field>
                  <Field label="Category">
                    <select value={form.category} onChange={e => setForm(p => ({ ...p, category: e.target.value }))} className={inp}>
                      <option value="A">Category A - Core</option>
                      <option value="B">Category B - Language</option>
                      <option value="C">Category C - Science</option>
                      <option value="D">Category D - Elective</option>
                      <option value="E">Category E - Other</option>
                    </select>
                  </Field>
                </div>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-gradient-to-br from-violet-50/80 to-sky-50/50 border border-violet-100">
              <GroupLabel emoji="🎯">Marks Configuration</GroupLabel>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                <div className="rounded-2xl border-2 border-sky-100 bg-white/70 p-3.5 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded-xl bg-sky-100 flex items-center justify-center text-sm">📖</span>
                    <span className="text-xs font-bold text-sky-700 uppercase tracking-wide">Theory</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Field label="Full Marks" hint="e.g. 100">
                      <input type="number" value={form.full_marks || ''}
                        onChange={e => setForm(p => ({ ...p, full_marks: Number(e.target.value) }))}
                        placeholder="100" className={`${inp} py-2 text-center font-bold`} />
                    </Field>
                    <Field label="Pass Marks" hint="e.g. 35">
                      <input type="number" value={form.pass_marks || ''}
                        onChange={e => setForm(p => ({ ...p, pass_marks: Number(e.target.value) }))}
                        placeholder="35" className={`${inp} py-2 text-center font-bold`} />
                    </Field>
                  </div>
                </div>
                <div className="rounded-2xl border-2 border-violet-100 bg-white/70 p-3.5 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded-xl bg-violet-100 flex items-center justify-center text-sm">🧪</span>
                    <span className="text-xs font-bold text-violet-700 uppercase tracking-wide">Practical</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Field label="Full Marks" hint="e.g. 50">
                      <input type="number" value={form.practical_marks || ''}
                        onChange={e => setForm(p => ({ ...p, practical_marks: Number(e.target.value) }))}
                        placeholder="50" className={`${inp} py-2 text-center font-bold`} />
                    </Field>
                    <Field label="Pass Marks" hint="e.g. 17">
                      <input type="number" value={form.practical_pass_marks || ''}
                        onChange={e => setForm(p => ({ ...p, practical_pass_marks: Number(e.target.value) }))}
                        placeholder="17" className={`${inp} py-2 text-center font-bold`} />
                    </Field>
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between px-4 py-2.5 mt-3 bg-white/70 rounded-2xl border border-slate-100">
                <span className="text-xs text-slate-500 font-medium">Total Full Marks</span>
                <span className="text-sm font-extrabold text-slate-800">{(form.full_marks || 0) + (form.practical_marks || 0)}</span>
              </div>
            </div>

            <ToggleRow checked={form.publish}
              onChange={v => setForm(p => ({ ...p, publish: v }))}
              title="📣 Publish Subject" sub="Make visible to students and staff" />
          </div>
        </Modal>
      )}

      {/* Bulk Add Modal */}
      {showBulkAdd && (
        <Modal wide theme={theme} emoji="📚" title="Add Multiple Subjects"
          subtitle="Type subject names, one per line"
          onClose={() => setShowBulkAdd(false)}
          footer={
            <ModalFooter theme={theme} onCancel={() => setShowBulkAdd(false)} onSubmit={handleBulkAdd}
              saving={bulkSaving}
              submitLabel={`✨ Create ${bulkText.split('\n').filter(l => l.trim().length > 0).length || 0} Subject(s)`} />
          }>
          <div className="space-y-4">
            <Field label="Subject Names" required
              hint="One subject per line. Add a comma after the name for its code (e.g. English, ENG)">
              <textarea value={bulkText} onChange={e => setBulkText(e.target.value)} rows={8}
                className={`${inp} font-mono resize-none`}
                placeholder={'English, ENG\nMathematics, MATH\nScience, SCI\nSocial Studies, SST\nNepali, NEP\nComputer, ICT'} />
            </Field>
            <div className="flex items-center justify-between flex-wrap gap-2">
              <Badge tone="sky">📝 {bulkText.split('\n').filter(l => l.trim().length > 0).length} subject(s) detected</Badge>
              <span className="text-[11px] text-slate-400">Max 50 per batch</span>
            </div>

            <div className={SOFT_CARD}>
              <GroupLabel emoji="⚙️">Default Values (applied to all)</GroupLabel>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                <div className="rounded-2xl border-2 border-sky-100 bg-white/70 p-3 space-y-2">
                  <span className="text-[10px] font-bold text-sky-700 uppercase tracking-wide">📖 Theory</span>
                  <div className="grid grid-cols-2 gap-2">
                    <Field label="FM" hint="Full marks">
                      <input type="number" value={bulkDefaults.full_marks || ''}
                        onChange={e => setBulkDefaults(p => ({ ...p, full_marks: Number(e.target.value) }))}
                        className={`${inp} py-1.5 text-xs text-center font-bold`} />
                    </Field>
                    <Field label="PM" hint="Pass marks">
                      <input type="number" value={bulkDefaults.pass_marks || ''}
                        onChange={e => setBulkDefaults(p => ({ ...p, pass_marks: Number(e.target.value) }))}
                        className={`${inp} py-1.5 text-xs text-center font-bold`} />
                    </Field>
                  </div>
                </div>
                <div className="rounded-2xl border-2 border-violet-100 bg-white/70 p-3 space-y-2">
                  <span className="text-[10px] font-bold text-violet-700 uppercase tracking-wide">🧪 Practical</span>
                  <div className="grid grid-cols-2 gap-2">
                    <Field label="FM" hint="Full marks">
                      <input type="number" value={bulkDefaults.practical_marks || ''}
                        onChange={e => setBulkDefaults(p => ({ ...p, practical_marks: Number(e.target.value) }))}
                        className={`${inp} py-1.5 text-xs text-center font-bold`} />
                    </Field>
                    <Field label="PM" hint="Pass marks">
                      <input type="number" value={bulkDefaults.practical_pass_marks || ''}
                        onChange={e => setBulkDefaults(p => ({ ...p, practical_pass_marks: Number(e.target.value) }))}
                        className={`${inp} py-1.5 text-xs text-center font-bold`} />
                    </Field>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 mt-3">
                <Field label="Category">
                  <select value={bulkDefaults.category} onChange={e => setBulkDefaults(p => ({ ...p, category: e.target.value }))} className={inp}>
                    <option value="A">A - Core</option>
                    <option value="B">B - Language</option>
                    <option value="C">C - Science</option>
                    <option value="D">D - Elective</option>
                    <option value="E">E - Other</option>
                  </select>
                </Field>
                <div className="flex items-end">
                  <ToggleRow checked={bulkDefaults.publish}
                    onChange={v => setBulkDefaults(p => ({ ...p, publish: v }))}
                    title={bulkDefaults.publish ? 'Published' : 'Draft'}
                    sub="Applies to every new subject" />
                </div>
              </div>
            </div>

            <NoticeBar tone="sky" emoji="💡">Defaults are only used for subjects created from this batch — existing subjects are untouched.</NoticeBar>
          </div>
        </Modal>
      )}
    </div>
  );
}
