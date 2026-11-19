import { useEffect, useState } from 'react';
import { libraryApi } from '../../api';
import type { LibrarySubject, PaginatedResponse } from '../../types';
import toast from 'react-hot-toast';
import DeleteConfirmModal from '../../components/DeleteConfirmModal';
import { Field, GroupLabel, RowActions, ToggleRow } from '../../components/CuteUI';
import { autoNepali } from '../../utils/nepaliTranslit';
import {
  CHALK_CYCLE, CHALK_TONES, ChalkAddButton, ChalkCard, ChalkEmpty, ChalkFab,
  ChalkHeader, ChalkLoading, ChalkModal, ChalkModalFooter, ChalkPager, ChalkPill,
  ChalkSearch, ChalkStat, ChalkTitle, chalkInp as inp,
} from '../../components/ChalkUI';

export default function LibrarySubjectsPage() {
  const [data, setData] = useState<PaginatedResponse<LibrarySubject> | null>(null);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<LibrarySubject | null>(null);
  const [form, setForm] = useState<any>({});
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{ id: number; name: string } | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const fetchData = (params: Record<string, any> = {}) => {
    setLoading(true);
    const p: Record<string, any> = { page: params.page || 1, page_size: pageSize };
    if (params.search) p.search = params.search;
    libraryApi.subjects.list(p)
      .then(res => setData(res.data))
      .catch(() => toast.error('Failed to load subjects'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    setPage(1);
    const timeout = setTimeout(() => {
      fetchData({ search, page: 1 });
    }, 300);
    return () => clearTimeout(timeout);
  }, [search]);

  const openCreate = () => {
    setEditing(null);
    setForm({ name: '', nepali_name: '', code: '', description: '', is_active: true });
    setShowModal(true);
  };

  const openEdit = (item: LibrarySubject) => {
    setEditing(item);
    setForm({
      name: item.name,
      nepali_name: item.nepali_name || '',
      code: item.code || '',
      description: item.description || '',
      is_active: item.is_active,
    });
    setShowModal(true);
  };

  const handleSubmit = async () => {
    if (!form.name?.trim()) { toast.error('Subject name is required'); return; }
    setSaving(true);
    try {
      if (editing) {
        await libraryApi.subjects.update(editing.id, form);
        toast.success('Subject updated');
      } else {
        await libraryApi.subjects.create(form);
        toast.success('Subject created');
      }
      setShowModal(false);
      fetchData();
    } catch (err: any) {
      const msg = err?.response?.data ? Object.values(err.response.data).flat().join(', ') : 'Failed to save';
      toast.error(msg);
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    try {
      await libraryApi.subjects.delete(confirmDelete.id);
      toast.success('Subject deleted');
      fetchData();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to delete');
    }
    setConfirmDelete(null);
  };

  const subjects = data?.results || [];
  const filtered = subjects.filter(s => {
    if (!search) return true;
    const q = search.toLowerCase();
    return s.name.toLowerCase().includes(q) ||
      (s.nepali_name || '').includes(search) ||
      (s.code || '').toLowerCase().includes(q) ||
      (s.description || '').toLowerCase().includes(q);
  });

  const totalCount = data?.count || 0;
  const activeCount = subjects.filter(s => s.is_active).length;
  const codedCount = subjects.filter(s => s.code).length;

  return (
    <div className="chalk-canvas animate-fadeIn space-y-4 p-4 sm:p-6">

      {/* --------------------- chalk header --------------------- */}
      <ChalkHeader dense emoji="📚" title="Subjects"
        subtitle="Every topic on the shelves, neatly labelled 💙"
        badge={{ emoji: '📖', value: loading ? '—' : totalCount, label: 'Subjects' }} />

      {/* --------------------- pastel stats --------------------- */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <ChalkStat dense emoji="📚" label="Total Subjects" value={loading ? '—' : totalCount} tint="bg-sky-400" hint="on the map" />
        <ChalkStat dense emoji="💚" label="Active" value={loading ? '—' : activeCount} tint="bg-emerald-400" hint="in the pickers" />
        <ChalkStat dense emoji="⭕" label="Inactive" value={loading ? '—' : subjects.length - activeCount} tint="bg-amber-400" hint="hidden from books" />
        <ChalkStat dense emoji="🏷️" label="Coded" value={loading ? '—' : codedCount} tint="bg-indigo-400" hint="carry a short code" />
        <ChalkStat dense emoji="👀" label="On this page" value={loading ? '—' : filtered.length} tint="bg-violet-400" hint="showing now" />
      </div>

      {/* --------------------- filters --------------------- */}
      <ChalkCard>
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-[220px] flex-1">
            <ChalkSearch value={search} onChange={setSearch} placeholder="Search subjects by name, code, or description…" />
          </div>
          <button onClick={() => setSearch('')}
            className="rounded-full border border-dashed border-slate-200 bg-white/80 px-3.5 py-1.5 text-[11px] font-extrabold text-slate-500 transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-700 active:translate-y-0 active:scale-95">
            🧹 Clear
          </button>
        </div>
      </ChalkCard>

      {/* --------------------- subject grid --------------------- */}
      <ChalkCard>
        <ChalkTitle emoji="🗺️" title="Subject Map"
          sub={`${filtered.length} subject${filtered.length === 1 ? '' : 's'} showing`}
          right={<ChalkAddButton onClick={openCreate} label="Add Subject" />} />

        <div className="mt-3">
          {loading ? (
            <ChalkLoading label="Sorting subjects…" sub="Plotting every topic on the map" />
          ) : filtered.length === 0 ? (
            search.trim() ? (
              <ChalkEmpty emoji="🔍" title="No subjects found"
                hint="Try a different search — names, codes and descriptions all work."
                actionLabel="Clear search" onAction={() => setSearch('')} />
            ) : (
              <ChalkEmpty emoji="📚" title="No subjects yet"
                hint="Add your first subject to start mapping the shelves."
                actionLabel="Add Subject" onAction={openCreate} />
            )
          ) : (
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3">
              {filtered.map((sub, i) => {
                const t = CHALK_TONES[CHALK_CYCLE[i % CHALK_CYCLE.length]];
                return (
                  <div key={sub.id}
                    className={`chalk-card group relative overflow-hidden p-4 transition-all duration-200 hover:-translate-y-1 ${sub.is_active ? '' : 'opacity-80'}`}>
                    <span className="absolute -right-6 -top-6 h-20 w-20 rounded-full bg-white/50 blur-xl" />
                    <div className="relative z-10 flex items-start gap-3">
                      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/90 bg-gradient-to-br ${t.grad} text-lg shadow-sm transition-transform duration-200 group-hover:-rotate-6 group-hover:scale-110`}>
                        📖
                      </span>
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate font-heading text-sm font-extrabold text-slate-700">{sub.name}</h3>
                        {sub.nepali_name && <p className="truncate text-[11px] text-slate-400">{sub.nepali_name}</p>}
                      </div>
                    </div>

                    {sub.description
                      ? <p className="relative z-10 mt-2.5 line-clamp-2 text-xs text-slate-500">{sub.description}</p>
                      : <p className="relative z-10 mt-2.5 text-xs italic text-slate-300">No description yet</p>}

                    <div className="relative z-10 mt-3 flex flex-wrap items-center gap-1.5">
                      <ChalkPill tone={sub.is_active ? 'emerald' : 'slate'} emoji={sub.is_active ? '💚' : '⭕'}>
                        {sub.is_active ? 'Active' : 'Inactive'}
                      </ChalkPill>
                      {sub.code && <ChalkPill tone="sky" emoji="#">{sub.code}</ChalkPill>}
                    </div>

                    <div className="relative z-10 mt-3 flex justify-end">
                      <RowActions onEdit={() => openEdit(sub)}
                        onDelete={() => setConfirmDelete({ id: sub.id, name: sub.name })} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </ChalkCard>

      {/* --------------------- pagination --------------------- */}
      <ChalkPager page={page} pageSize={pageSize} total={totalCount} onPage={p => {
        setPage(p); fetchData({ search, page: p });
      }} unit="subjects" />

      {/* --------------------- create / edit --------------------- */}
      {showModal && (
        <ChalkModal emoji={editing ? '✏️' : '📚'}
          title={editing ? 'Edit Subject' : 'Add New Subject'}
          subtitle="Name, code and a short description"
          onClose={() => setShowModal(false)}
          footer={<ChalkModalFooter onCancel={() => setShowModal(false)} onSubmit={handleSubmit} saving={saving}
            submitLabel={editing ? '✅ Update' : '✅ Create'} />}>
          <div className="rounded-[1.4rem] border border-dashed border-violet-200 bg-violet-50/40 p-4">
            <GroupLabel emoji="📖">Subject details</GroupLabel>
            <div className="mt-3 space-y-3.5">
              <Field label="Subject Name" required>
                <input type="text" value={form.name || ''} onChange={e => setForm({ ...form, name: e.target.value, nepali_name: autoNepali(form.name || '', e.target.value, form.nepali_name || '') })}
                  className={inp} placeholder="e.g. Mathematics" />
              </Field>
              <Field label="Nepali Name">
                <input type="text" value={form.nepali_name || ''} onChange={e => setForm({ ...form, nepali_name: e.target.value })}
                  className={inp} placeholder="e.g. गणित" />
              </Field>
              <Field label="Code">
                <input type="text" value={form.code || ''} onChange={e => setForm({ ...form, code: e.target.value })}
                  className={inp} placeholder="e.g. MATH" />
              </Field>
              <Field label="Description">
                <textarea value={form.description || ''} onChange={e => setForm({ ...form, description: e.target.value })}
                  className={`${inp} resize-none`} rows={2} placeholder="Optional description" />
              </Field>
              <ToggleRow checked={form.is_active ?? true} onChange={v => setForm({ ...form, is_active: v })}
                title="Active" sub="Show this subject in the library" />
            </div>
          </div>
        </ChalkModal>
      )}

      <DeleteConfirmModal open={!!confirmDelete} name={confirmDelete?.name || ''} label="subject" onConfirm={handleDelete} onCancel={() => setConfirmDelete(null)} />

      <ChalkFab onClick={openCreate} label="Add Subject" />
    </div>
  );
}
