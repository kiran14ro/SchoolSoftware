import { useEffect, useState } from 'react';
import { libraryApi } from '../../api';
import type { LibraryCategory, PaginatedResponse } from '../../types';
import toast from 'react-hot-toast';
import DeleteConfirmModal from '../../components/DeleteConfirmModal';
import { Field, GroupLabel, RowActions, ToggleRow } from '../../components/CuteUI';
import { autoNepali } from '../../utils/nepaliTranslit';
import {
  CHALK_CYCLE, CHALK_TONES, ChalkAddButton, ChalkChips, ChalkCard, ChalkEmpty,
  ChalkFab, ChalkHeader, ChalkLoading, ChalkModal, ChalkModalFooter, ChalkPager,
  ChalkPill, ChalkSearch, ChalkStat, ChalkTitle, chalkInp as inp,
} from '../../components/ChalkUI';

const STATUS_ITEMS: { key: 'all' | 'active' | 'inactive'; label: string }[] = [
  { key: 'all', label: '🌈 All' },
  { key: 'active', label: '💚 Active' },
  { key: 'inactive', label: '⭕ Inactive' },
];

export default function LibraryCategoriesPage() {
  const [data, setData] = useState<PaginatedResponse<LibraryCategory> | null>(null);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<LibraryCategory | null>(null);
  const [form, setForm] = useState<any>({});
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{ id: number; name: string } | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const fetchData = (params: Record<string, any> = {}) => {
    setLoading(true);
    const p: Record<string, any> = { page: params.page || 1, page_size: pageSize };
    if (params.search) p.search = params.search;
    if (params.status && params.status !== 'all') p.is_active = params.status === 'active';
    libraryApi.categories.list(p)
      .then(res => setData(res.data))
      .catch((err: any) => {
        const msg = err?.response?.data?.detail || err?.response?.data?.message || 'Failed to load categories';
        toast.error(msg);
      })
      .finally(() => setLoading(false));
  };

  const openCreate = () => {
    setEditing(null);
    setForm({ name: '', nepali_name: '', description: '', parent: null, is_active: true });
    setShowModal(true);
  };

  const openEdit = (item: LibraryCategory) => {
    setEditing(item);
    setForm({
      name: item.name,
      nepali_name: item.nepali_name || '',
      description: item.description || '',
      parent: item.parent || null,
      is_active: item.is_active,
    });
    setShowModal(true);
  };

  const handleSubmit = async () => {
    if (!form.name?.trim()) { toast.error('Category name is required'); return; }
    setSaving(true);
    try {
      const payload = { ...form, parent: form.parent || null };
      if (editing) {
        await libraryApi.categories.update(editing.id, payload);
        toast.success('Category updated');
      } else {
        await libraryApi.categories.create(payload);
        toast.success('Category created');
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
      await libraryApi.categories.delete(confirmDelete.id);
      toast.success('Category deleted');
      fetchData();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to delete');
    }
    setConfirmDelete(null);
  };

  const toggleStatus = async (item: LibraryCategory) => {
    try {
      await libraryApi.categories.update(item.id, { is_active: !item.is_active });
      toast.success(`Category ${item.is_active ? 'deactivated' : 'activated'}`);
      fetchData();
    } catch { toast.error('Failed to update status'); }
  };

  const categories: LibraryCategory[] = data?.results || [];
  const filtered = categories.filter(c => {
    const matchSearch = !search || c.name.toLowerCase().includes(search.toLowerCase()) ||
      (c.nepali_name || '').includes(search) ||
      (c.description || '').toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === 'all' ||
      (statusFilter === 'active' && c.is_active) ||
      (statusFilter === 'inactive' && !c.is_active);
    return matchSearch && matchStatus;
  });

  const parentCategories = categories.filter(c => !c.parent);

  const getParentName = (parentId: number | null) => {
    if (!parentId) return null;
    const p = categories.find(c => c.id === parentId);
    return p?.name || null;
  };

  useEffect(() => {
    fetchData();
  }, []);

  const activeCount = categories.filter(c => c.is_active).length;
  const inactiveCount = categories.length - activeCount;
  const topLevelCount = parentCategories.length;
  const totalCount = data?.count || 0;

  return (
    <div className="chalk-canvas animate-fadeIn space-y-4 p-4 sm:p-6">

      {/* --------------------- chalk header --------------------- */}
      <ChalkHeader dense emoji="🏷️" title="Categories"
        subtitle="Classify every shelf with a happy little label 💙"
        badge={{ emoji: '📚', value: loading ? '—' : totalCount, label: 'Categories' }} />

      {/* --------------------- pastel stats --------------------- */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <ChalkStat dense emoji="📚" label="Total Categories" value={loading ? '—' : totalCount} tint="bg-sky-400" hint="on the shelf map" />
        <ChalkStat dense emoji="💚" label="Active" value={loading ? '—' : activeCount} tint="bg-emerald-400" hint="in the pickers" />
        <ChalkStat dense emoji="⭕" label="Inactive" value={loading ? '—' : inactiveCount} tint="bg-amber-400" hint="hidden from books" />
        <ChalkStat dense emoji="🌳" label="Top Level" value={loading ? '—' : topLevelCount} tint="bg-indigo-400" hint="no parent" />
        <ChalkStat dense emoji="👀" label="On this page" value={loading ? '—' : filtered.length} tint="bg-violet-400" hint="showing now" />
      </div>

      {/* --------------------- filters --------------------- */}
      <ChalkCard>
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-[200px] flex-1">
            <ChalkSearch value={search} onChange={setSearch} placeholder="Search categories…" />
          </div>
          <ChalkChips value={statusFilter} onChange={k => setStatusFilter(k as 'all' | 'active' | 'inactive')}
            items={STATUS_ITEMS.map(it => ({
              key: it.key, label: it.label,
              count: it.key === 'all' ? totalCount : it.key === 'active' ? activeCount : inactiveCount,
            }))} />
          <button onClick={() => { setSearch(''); setStatusFilter('all'); }}
            className="rounded-full border border-dashed border-slate-200 bg-white/80 px-3.5 py-1.5 text-[11px] font-extrabold text-slate-500 transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-700 active:translate-y-0 active:scale-95">
            🧹 Clear
          </button>
        </div>
      </ChalkCard>

      {/* --------------------- category grid --------------------- */}
      <ChalkCard>
        <ChalkTitle emoji="🗂️" title="Category Shelf"
          sub={`${filtered.length} categor${filtered.length === 1 ? 'y' : 'ies'} showing`}
          right={<ChalkAddButton onClick={openCreate} label="Add Category" />} />

        <div className="mt-3">
          {loading ? (
            <ChalkLoading label="Sorting categories…" sub="Lining up the shelf labels" />
          ) : filtered.length === 0 ? (
            search.trim() || statusFilter !== 'all' ? (
              <ChalkEmpty emoji="🔍" title="No categories found"
                hint="No categories match the current filters — try a different search or status."
                actionLabel="Clear filters"
                onAction={() => { setSearch(''); setStatusFilter('all'); }} />
            ) : (
              <ChalkEmpty emoji="🏷️" title="No categories yet"
                hint="Add your first category to get the shelves organised."
                actionLabel="Add Category" onAction={openCreate} />
            )
          ) : (
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3">
              {filtered.map((cat, i) => {
                const tone = CHALK_CYCLE[i % CHALK_CYCLE.length];
                const t = CHALK_TONES[tone];
                return (
                  <div key={cat.id}
                    className={`chalk-card group relative overflow-hidden p-4 transition-all duration-200 hover:-translate-y-1 ${cat.is_active ? '' : 'opacity-80'}`}>
                    <span className="absolute -right-6 -top-6 h-20 w-20 rounded-full bg-white/50 blur-xl" />
                    <div className="relative z-10 flex items-start gap-3">
                      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/90 bg-gradient-to-br ${t.grad} text-lg shadow-sm transition-transform duration-200 group-hover:-rotate-6 group-hover:scale-110`}>
                        🏷️
                      </span>
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate font-heading text-sm font-extrabold text-slate-700">{cat.name}</h3>
                        {cat.nepali_name && <p className="truncate text-[11px] text-slate-400">{cat.nepali_name}</p>}
                      </div>
                    </div>

                    {cat.description
                      ? <p className="relative z-10 mt-2.5 line-clamp-2 text-xs text-slate-500">{cat.description}</p>
                      : <p className="relative z-10 mt-2.5 text-xs italic text-slate-300">No description yet</p>}

                    <div className="relative z-10 mt-3 flex flex-wrap items-center gap-1.5">
                      {/* The switch a librarian actually flips, right on the card. */}
                      <ChalkPill tone={cat.is_active ? 'emerald' : 'slate'} emoji={cat.is_active ? '💚' : '⭕'}
                        title={cat.is_active ? 'Switch this category off' : 'Switch this category on'}
                        onClick={() => toggleStatus(cat)}>
                        {cat.is_active ? 'Active' : 'Inactive'}
                      </ChalkPill>
                      {cat.children_count != null && cat.children_count > 0 && (
                        <ChalkPill tone="violet" emoji="🧩">{cat.children_count} sub</ChalkPill>
                      )}
                      {getParentName(cat.parent) && (
                        <ChalkPill tone="sky" emoji="↳">{getParentName(cat.parent)}</ChalkPill>
                      )}
                    </div>

                    <div className="relative z-10 mt-3 flex justify-end">
                      <RowActions onEdit={() => openEdit(cat)}
                        onDelete={() => setConfirmDelete({ id: cat.id, name: cat.name })} />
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
        setPage(p); fetchData({ search, status: statusFilter, page: p });
      }} unit="categories" />

      {/* --------------------- create / edit --------------------- */}
      {showModal && (
        <ChalkModal emoji={editing ? '✏️' : '🏷️'}
          title={editing ? 'Edit Category' : 'Add New Category'}
          subtitle="Name, nest and switch it on"
          onClose={() => setShowModal(false)}
          footer={<ChalkModalFooter onCancel={() => setShowModal(false)} onSubmit={handleSubmit} saving={saving}
            submitLabel={editing ? '✅ Update' : '✅ Create'} />}>
          <div className="rounded-[1.4rem] border border-dashed border-violet-200 bg-violet-50/40 p-4">
            <GroupLabel emoji="🏷️">Category details</GroupLabel>
            <div className="mt-3 space-y-3.5">
              <Field label="Category Name" required>
                <input type="text" value={form.name || ''} onChange={e => setForm({ ...form, name: e.target.value, nepali_name: autoNepali(form.name || '', e.target.value, form.nepali_name || '') })}
                  className={inp} placeholder="e.g. Fiction" />
              </Field>
              <Field label="Nepali Name">
                <input type="text" value={form.nepali_name || ''} onChange={e => setForm({ ...form, nepali_name: e.target.value })}
                  className={inp} placeholder="e.g. कल्पना" />
              </Field>
              <Field label="Parent Category">
                <select value={form.parent || ''} onChange={e => setForm({ ...form, parent: e.target.value ? Number(e.target.value) : null })}
                  className={inp}>
                  <option value="">None (Top Level)</option>
                  {parentCategories.map(c => (
                    <option key={c.id} value={c.id}>{c.name}{c.nepali_name ? ` (${c.nepali_name})` : ''}</option>
                  ))}
                </select>
              </Field>
              <Field label="Description">
                <textarea value={form.description || ''} onChange={e => setForm({ ...form, description: e.target.value })}
                  className={`${inp} resize-none`} rows={2} placeholder="Optional description" />
              </Field>
              <ToggleRow checked={form.is_active ?? true} onChange={v => setForm({ ...form, is_active: v })}
                title="Active" sub="Show this category in the library" />
            </div>
          </div>
        </ChalkModal>
      )}

      <DeleteConfirmModal open={!!confirmDelete} name={confirmDelete?.name || ''} label="category" onConfirm={handleDelete} onCancel={() => setConfirmDelete(null)} />

      <ChalkFab onClick={openCreate} label="Add Category" />
    </div>
  );
}
