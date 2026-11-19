import { useEffect, useState, type CSSProperties } from 'react';
import toast from 'react-hot-toast';
import { libraryApi } from '../../api';
import type { Author, PaginatedResponse } from '../../types';
import DeleteConfirmModal from '../../components/DeleteConfirmModal';
import { autoNepali } from '../../utils/nepaliTranslit';
import {
  THEMES, type Theme, themeInputCls, PageHeader, StatCard, Panel, SectionTitle,
  SearchInput, Chips, LoadingState, EmptyState, StatusPill, Badge,
  AddButton, Field, GroupLabel, Modal, ModalFooter,
  CardIconBtn, IconEdit, IconTrash,
} from '../../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);
const SOFT_CARD = 'p-4 rounded-2xl bg-gradient-to-br from-sky-50/80 to-indigo-50/50 border border-sky-100';

const EMPTY_FORM = { name: '', nepali_name: '', biography: '', country: '', email: '', phone: '' };

const AVATAR_GRADS = [
  'from-sky-600 to-teal-500', 'from-violet-500 to-indigo-500', 'from-emerald-500 to-teal-500',
  'from-amber-400 to-orange-500', 'from-rose-400 to-sky-500', 'from-cyan-500 to-sky-500',
];

export default function LibraryAuthorsPage() {
  const [data, setData] = useState<PaginatedResponse<Author> | null>(null);
  const [booksCount, setBooksCount] = useState<Record<number, number>>({});
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  // Each row triggers one extra `books?author=` request for the counter, so a
  // huge page size turns into a request storm. 24 fills a 4-column grid and
  // keeps that fan-out sane.
  const pageSize = 24;

  const [showForm, setShowForm] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [editId, setEditId] = useState(0);
  const [form, setForm] = useState<Record<string, any>>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteId, setDeleteId] = useState(0);
  const [deleteName, setDeleteName] = useState('');
  const [deleting, setDeleting] = useState(false);

  const load = (params: Record<string, any> = {}) => {
    setLoading(true);
    const p: Record<string, any> = { page: params.page || 1, page_size: pageSize };
    if (params.search) p.search = params.search;
    if (params.is_active !== undefined && params.is_active !== '') p.is_active = params.is_active;
    libraryApi.authors.list(p)
      .then(res => {
        setData(res.data);
        // Reset first: the counters below are summed for the "Books Listed"
        // stat, so stale ids from a previous search would inflate it forever.
        setBooksCount({});
        res.data.results.forEach(a => {
          libraryApi.books.list({ author: a.id }).then(r => {
            setBooksCount(prev => ({ ...prev, [a.id]: r.data.count || 0 }));
          }).catch(() => {});
        });
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    setPage(1);
    const timeout = setTimeout(() => {
      load({ search, is_active: filterStatus, page: 1 });
    }, 300);
    return () => clearTimeout(timeout);
  }, [search, filterStatus]);

  const setField = (key: string, val: any) => {
    setForm(f => {
      const next = { ...f, [key]: val };
      if (key === 'name') next.nepali_name = autoNepali(f.name || '', val || '', f.nepali_name || '');
      return next;
    });
    setErrors(e => ({ ...e, [key]: '' }));
  };

  const validate = (): boolean => {
    const e: Record<string, string> = {};
    if (!form.name.trim()) e.name = 'Name is required';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const openCreate = () => {
    setForm({ ...EMPTY_FORM });
    setEditMode(false); setEditId(0); setErrors({}); setShowForm(true);
  };

  const openEdit = (a: Author) => {
    setForm({ name: a.name || '', nepali_name: a.nepali_name || '', biography: a.biography || '', country: a.country || '', email: a.email || '', phone: a.phone || '' });
    setEditMode(true); setEditId(a.id); setErrors({}); setShowForm(true);
  };

  const handleSubmit = async () => {
    if (!validate()) return;
    setSaving(true);
    try {
      const payload = { ...form };
      if (editMode) await libraryApi.authors.update(editId, payload);
      else await libraryApi.authors.create(payload);
      toast.success(editMode ? 'Author updated' : 'Author created');
      setShowForm(false);
      load({ search, is_active: filterStatus, page });
    } catch (err: any) {
      if (err.response?.data) {
        const apiErrors: Record<string, string> = {};
        Object.entries(err.response.data).forEach(([k, v]: any) => { apiErrors[k] = Array.isArray(v) ? v[0] : v; });
        setErrors(apiErrors);
      } else { toast.error('Failed to save author'); }
    } finally { setSaving(false); }
  };

  const openDelete = (id: number, name: string) => { setDeleteId(id); setDeleteName(name); setShowDeleteConfirm(true); };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await libraryApi.authors.delete(deleteId);
      toast.success('Author deleted');
      setShowDeleteConfirm(false);
      load({ search, is_active: filterStatus, page });
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to delete author');
    } finally { setDeleting(false); }
  };

  const inputField = (label: string, key: string, type = 'text', required = false) => (
    <div>
      <Field label={label} required={required}>
        <input type={type} className={`${inp} ${errors[key] ? 'border-rose-300 bg-rose-50' : ''}`}
          value={form[key] || ''} onChange={e => setField(key, e.target.value)} />
      </Field>
      {errors[key] && <p className="text-[10px] text-rose-500 mt-1 font-semibold">⚠️ {errors[key]}</p>}
    </div>
  );

  const totalAuthors = data?.count || 0;
  const activeAuthors = data?.results?.filter(a => a.is_active).length || 0;
  const inactiveAuthors = totalAuthors - activeAuthors;

  return (
    <div className="animate-fadeIn space-y-3.5">
      {/* ==================== HEADER ==================== */}
      <PageHeader dense theme={theme} emoji="✍️" title="Authors"
        subtitle="Pen pals of the library — profiles, bios and book counts 💙"
        decor={['🖋️', '✨', '💫']}
        badge={{ emoji: '✍️', value: loading ? '—' : totalAuthors, label: 'Authors' }} />

      {/* ==================== STATS ==================== */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={theme} emoji="✍️" label="Total Authors" value={loading ? '—' : totalAuthors} tint="bg-sky-400" hint="whole directory" />
        <StatCard dense theme={theme} emoji="💚" label="Active" value={loading ? '—' : activeAuthors} tint="bg-emerald-400" hint="on this page" />
        <StatCard dense theme={theme} emoji="⭕" label="Inactive" value={loading ? '—' : inactiveAuthors} tint="bg-amber-400" hint="on this page" />
        <StatCard dense theme={theme} emoji="📚" label="Books Listed" value={loading ? '—' : Object.values(booksCount).reduce((a, b) => a + b, 0)} tint="bg-violet-400" hint="by this page" />
        <StatCard dense theme={theme} emoji="🌍" label="Countries" value={loading ? '—' : new Set(data?.results.map(a => a.country).filter(Boolean) || []).size} tint="bg-indigo-400" hint="on this page" />
      </div>

      {/* ==================== FILTERS ==================== */}
      <Panel className="px-3 py-2.5">
        {/* Single row, never wraps — narrow screens scroll instead of stacking. */}
        <div className="flex items-center gap-2 flex-nowrap overflow-x-auto">
          <div className="flex-1 min-w-[200px] max-w-sm shrink">
            <SearchInput value={search} onChange={setSearch} placeholder="Search authors by name…" />
          </div>
          <div className="shrink-0">
            <Chips theme={theme} value={filterStatus} onChange={setFilterStatus}
              items={[{ key: '', label: '🌈 All', count: totalAuthors },
                { key: 'true', label: '💚 Active', count: activeAuthors },
                { key: 'false', label: '⭕ Inactive', count: inactiveAuthors }]} />
          </div>
          <button onClick={() => { setSearch(''); setFilterStatus(''); }}
            className="shrink-0 px-3.5 py-2 rounded-full bg-white text-slate-500 text-xs font-bold border border-slate-100 hover:bg-slate-50 hover:text-slate-700 transition-all">
            🧹 Clear
          </button>
        </div>
      </Panel>

      {/* ==================== AUTHOR LIST ==================== */}
      <div className="space-y-2.5">
        <SectionTitle emoji="📖" title="Author Directory"
          sub={`Showing ${data?.results.length || 0} of ${totalAuthors} authors`}
          right={<AddButton theme={theme} onClick={openCreate} label="Add Author" />} />

        <Panel className="p-3 sm:p-4">
          {loading ? (
            <LoadingState theme={theme} label="Finding authors…" />
          ) : !data?.results.length ? (
            search.trim() || filterStatus ? (
              <EmptyState theme={theme} emoji="🔍" title="No matching authors"
                hint="No authors match the current filters — try a different search or status."
                actionLabel="🧹 Clear Filters"
                onAction={() => { setSearch(''); setFilterStatus(''); }} />
            ) : (
              <EmptyState theme={theme} emoji="✍️" title="No authors yet"
                hint="Add your first author to give the shelves some famous names!"
                actionLabel="Add Author" onAction={openCreate} />
            )
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {data.results.map((a, idx) => (
                <AuthorCard key={a.id} author={a} books={booksCount[a.id] ?? 0}
                  style={{ animationDelay: `${Math.min(idx, 11) * 45}ms`, animationFillMode: 'both' }}
                  onEdit={() => openEdit(a)} onDelete={() => openDelete(a.id, a.name)} />
              ))}
            </div>
          )}
        </Panel>

        {/* ==================== PAGINATION ==================== */}
        {data && data.count > pageSize && (
          <Panel className="px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-500">
                📖 Showing <span className="font-bold text-slate-700">{(page - 1) * pageSize + 1}</span>
                {' - '}
                <span className="font-bold text-slate-700">{Math.min(page * pageSize, data.count)}</span>
                {' of '}
                <span className="font-bold text-slate-700">{data.count}</span> authors
              </p>
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  disabled={page <= 1}
                  onClick={() => { setPage(p => p - 1); load({ search, is_active: filterStatus, page: page - 1 }); }}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 hover:bg-sky-50 hover:text-sky-600 disabled:opacity-40 transition-all"
                >
                  ← Prev
                </button>
                {Array.from({ length: Math.min(5, Math.ceil(data.count / pageSize)) }, (_, i) => {
                  const totalPages = Math.ceil(data.count / pageSize);
                  let startPage = Math.max(1, page - 2);
                  if (startPage + 4 > totalPages) startPage = Math.max(1, totalPages - 4);
                  const pageNum = startPage + i;
                  if (pageNum > totalPages) return null;
                  return (
                    <button
                      key={pageNum}
                      onClick={() => { setPage(pageNum); load({ search, is_active: filterStatus, page: pageNum }); }}
                      className={`w-8 h-8 rounded-xl text-xs font-bold transition-all ${
                        pageNum === page
                          ? `bg-gradient-to-r ${theme.btn} text-white shadow-md ${theme.btnShadow}`
                          : 'bg-white border border-slate-200 text-slate-600 hover:bg-sky-50 hover:text-sky-600'
                      }`}
                    >
                      {pageNum}
                    </button>
                  );
                })}
                <button
                  disabled={page >= Math.ceil(data.count / pageSize)}
                  onClick={() => { setPage(p => p + 1); load({ search, is_active: filterStatus, page: page + 1 }); }}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 hover:bg-sky-50 hover:text-sky-600 disabled:opacity-40 transition-all"
                >
                  Next →
                </button>
              </div>
            </div>
          </Panel>
        )}
      </div>

      {/* ==================== CREATE / EDIT MODAL ==================== */}
      {showForm && (
        <Modal wide theme={theme} emoji={editMode ? '✏️' : '✨'}
          title={editMode ? 'Edit Author' : 'Add New Author'}
          subtitle="Fill in the author details below"
          onClose={() => setShowForm(false)}
          footer={<ModalFooter theme={theme} onCancel={() => setShowForm(false)} onSubmit={handleSubmit} saving={saving}
            submitLabel={editMode ? '✅ Update Author' : '✅ Create Author'} />}>
          <div className={SOFT_CARD}>
            <GroupLabel emoji="🖋️">Author Information</GroupLabel>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
              {inputField('Name', 'name', 'text', true)}
              {inputField('Nepali Name', 'nepali_name')}
              {inputField('Email', 'email', 'email')}
              {inputField('Phone', 'phone', 'tel')}
              {inputField('Country', 'country')}
            </div>
            <div className="mt-3">
              <Field label="Biography">
                <textarea className={`${inp} resize-none`} rows={3} value={form.biography || ''}
                  onChange={e => setField('biography', e.target.value)} placeholder="Brief biography of the author" />
              </Field>
            </div>
          </div>
        </Modal>
      )}

      <DeleteConfirmModal open={showDeleteConfirm} name={deleteName} label="Author" deleting={deleting} onConfirm={handleDelete} onCancel={() => setShowDeleteConfirm(false)} />

      {/* ==================== MOBILE FAB ==================== */}
      <button onClick={openCreate} aria-label="Add Author"
        className={`md:hidden fixed bottom-6 right-6 w-14 h-14 rounded-full bg-gradient-to-br ${theme.btn} text-white shadow-xl flex items-center justify-center hover:scale-110 active:scale-95 transition-all z-40`}>
        <span className="text-2xl leading-none">＋</span>
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------
   AuthorCard — one author in the directory grid.

   The avatar is the anchor (initials on a per-id gradient, so the wall
   of cards stays colourful), then the details a librarian actually looks
   for: native-script name, where they're from, how to reach them and
   how many books of theirs are on the shelf.
-------------------------------------------------------------------*/

/** "Rabindranath Tagore" -> "RT", "Plato" -> "P". */
const initialsOf = (name?: string) => {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
};

function AuthorCard({ author, books, style, onEdit, onDelete }: {
  author: Author; books: number; style?: CSSProperties; onEdit: () => void; onDelete: () => void;
}) {
  const grad = AVATAR_GRADS[author.id % AVATAR_GRADS.length];

  return (
    <article style={style}
      className="group animate-fadeIn relative flex flex-col overflow-hidden rounded-2xl bg-white/85 backdrop-blur-md border border-white shadow-[0_6px_20px_-8px_rgba(56,189,248,0.35)] hover:-translate-y-1 hover:shadow-[0_20px_42px_-14px_rgba(56,189,248,0.5)] transition-all duration-300">

      <div className="flex items-start gap-3 p-3.5">
        {/* avatar — doubles as the "click to edit" target on hover */}
        <div className={`w-14 h-14 shrink-0 rounded-2xl bg-gradient-to-br ${grad} flex items-center justify-center text-white text-lg font-extrabold shadow-lg ring-2 ring-white transition-transform duration-300 group-hover:scale-105`}>
          {initialsOf(author.name)}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-[13px] font-extrabold text-slate-800 leading-snug truncate font-heading">
                {author.name}
              </h3>
              {author.nepali_name
                ? <p className="text-[11px] text-slate-500 truncate">{author.nepali_name}</p>
                : author.email
                  ? <p className="text-[11px] text-slate-400 truncate">{author.email}</p>
                  : null}
            </div>
            <StatusPill active={author.is_active} />
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <Badge tone={books > 0 ? 'sky' : 'slate'}>📚 {books} {books === 1 ? 'book' : 'books'}</Badge>
            {author.country && <Badge tone="indigo">🌍 {author.country}</Badge>}
          </div>
        </div>
      </div>

      {/* bio — always reserves two lines so cards in a row line up */}
      <div className="px-3.5 pb-3 flex-1">
        {author.biography
          ? <p className="text-[11px] leading-relaxed text-slate-500 line-clamp-2">{author.biography}</p>
          : <p className="text-[11px] italic text-slate-300 line-clamp-2">No biography added yet.</p>}

        {(author.email || author.phone) && (
          <div className="mt-2 space-y-0.5">
            {author.email && (
              <p className="truncate text-[10px] font-semibold text-slate-400">
                ✉️ <a href={`mailto:${author.email}`} className="hover:text-sky-600 transition-colors">{author.email}</a>
              </p>
            )}
            {author.phone && <p className="truncate text-[10px] font-semibold text-slate-400">📞 {author.phone}</p>}
          </div>
        )}
      </div>

      <div className="mt-auto flex items-center justify-end gap-1.5 border-t border-slate-100 bg-slate-50/50 px-3 py-2">
        <CardIconBtn tone="edit" onClick={onEdit} title="Edit author"><IconEdit /></CardIconBtn>
        <CardIconBtn tone="delete" onClick={onDelete} title="Delete author"><IconTrash /></CardIconBtn>
      </div>
    </article>
  );
}
