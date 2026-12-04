import { useEffect, useState, type CSSProperties } from 'react';
import toast from 'react-hot-toast';
import { libraryApi } from '../../api';
import type { Book, BookCopy, Author, Publisher, LibraryCategory, LibrarySubject, LibraryLanguage, LibraryLocation, LibraryRack, LibraryShelf, PaginatedResponse } from '../../types';
import SearchableSelect from '../../components/SearchableSelect';
import DeleteConfirmModal from '../../components/DeleteConfirmModal';
import {
  THEMES, Theme, themeInputCls, PageHeader, StatCard, Panel, SectionTitle,
  SearchInput, Th, Tr, LoadingState, EmptyState, AddButton, Field,
  Modal, ModalFooter, StatusPill, Badge, Money,
  CardIconBtn, IconView, IconEdit, IconDuplicate, IconTrash,
} from '../../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

type ModalTab = 'basic' | 'classification' | 'location' | 'additional';
const MODAL_TABS: { key: ModalTab; label: string; icon: string }[] = [
  { key: 'basic', label: 'Basic Info', icon: '📖' },
  { key: 'classification', label: 'Classification', icon: '🏷️' },
  { key: 'location', label: 'Location', icon: '📍' },
  { key: 'additional', label: 'Additional', icon: '📝' },
];

const EMPTY_FORM: Record<string, any> = {
  title: '', subtitle: '', isbn: '', isbn_10: '', code: '', edition: '', volume: '',
  publication_year: '', pages: '', price: '', description: '', keywords: '',
  author_name: '', publisher_name: '', category_name: '', subject_name: '', language_name: '',
  location_name: '', rack_name: '', shelf_name: '',
  dewey_decimal: '', accession_prefix: '',
  total_copies: 1, available_copies: 1,
  cover_image: null, is_active: true,
};

/* Filter dropdowns must mirror `SearchInput` (same padding, same 38px height,
   same rounded-2xl) or the single-row filter bar looks ragged. `SearchableSelect`
   already ships `w-full` in its base classes, so width is controlled by the
   wrapper div instead — Tailwind resolves class conflicts by stylesheet order,
   not by the order they appear in the class attribute. */
const FILTER_CLS =
  'px-3 py-2 min-h-[38px] border border-slate-200 rounded-2xl text-sm bg-white/80 ' +
  'hover:border-sky-300 hover:bg-slate-50/50 active:bg-sky-50 outline-none ' +
  'focus:ring-2 focus:ring-sky-400/40 focus:border-sky-300';

const COPY_STATUS_STYLES: Record<string, string> = {
  available: 'bg-emerald-50 text-emerald-700',
  issued: 'bg-amber-50 text-amber-700',
  lost: 'bg-rose-50 text-rose-700',
};

/* Books rarely have a cover on file, so the placeholder needs to look like
   part of the design rather than a broken image. Each book id picks a
   different pastel wash so a full page of cards never looks repetitive. */
const CARD_GRADIENTS = [
  'from-sky-200 via-indigo-200 to-violet-200',
  'from-emerald-200 via-teal-200 to-sky-200',
  'from-amber-200 via-orange-200 to-rose-200',
  'from-violet-200 via-purple-200 to-fuchsia-200',
  'from-cyan-200 via-sky-200 to-indigo-200',
  'from-rose-200 via-pink-200 to-amber-200',
];

export default function LibraryBooksPage() {
  const [data, setData] = useState<PaginatedResponse<Book> | null>(null);
  const [authors, setAuthors] = useState<Author[]>([]);
  const [publishers, setPublishers] = useState<Publisher[]>([]);
  const [categories, setCategories] = useState<LibraryCategory[]>([]);
  const [subjects, setSubjects] = useState<LibrarySubject[]>([]);
  const [languages, setLanguages] = useState<LibraryLanguage[]>([]);
  const [locations, setLocations] = useState<LibraryLocation[]>([]);
  const [racks, setRacks] = useState<LibraryRack[]>([]);
  const [shelves, setShelves] = useState<LibraryShelf[]>([]);

  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState(0);
  const [filterAuthor, setFilterAuthor] = useState(0);
  const [filterLanguage, setFilterLanguage] = useState(0);
  const [filterStatus, setFilterStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const pageSize = 12;
  /** Cover URLs that 404'd — we fall back to the gradient placeholder. */
  const [brokenCovers, setBrokenCovers] = useState<Record<number, true>>({});

  const [showForm, setShowForm] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [editId, setEditId] = useState(0);
  const [form, setForm] = useState<Record<string, any>>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [modalTab, setModalTab] = useState<ModalTab>('basic');

  const [showDetail, setShowDetail] = useState(false);
  const [detailBook, setDetailBook] = useState<Book | null>(null);
  const [detailCopies, setDetailCopies] = useState<BookCopy[]>([]);

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteId, setDeleteId] = useState(0);
  const [deleteName, setDeleteName] = useState('');
  const [deleting, setDeleting] = useState(false);

  const load = (params: Record<string, any> = {}) => {
    setLoading(true);
    const p: Record<string, any> = { page: params.page || 1, page_size: pageSize };
    if (params.search) p.search = params.search;
    if (params.category) p.category = params.category;
    if (params.author) p.author = params.author;
    if (params.language) p.language = params.language;
    if (params.is_active !== undefined && params.is_active !== '') p.is_active = params.is_active;
    libraryApi.books.list(p)
      .then(res => setData(res.data))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    libraryApi.authors.list({ page_size: 500 }).then(r => setAuthors(r.data.results || [])).catch(() => {});
    libraryApi.publishers.list({ page_size: 500 }).then(r => setPublishers(r.data.results || [])).catch(() => {});
    libraryApi.categories.list({ page_size: 500 }).then(r => setCategories(r.data.results || [])).catch(() => {});
    libraryApi.subjects.list({ page_size: 500 }).then(r => setSubjects(r.data.results || [])).catch(() => {});
    libraryApi.languages.list({ page_size: 500 }).then(r => setLanguages(r.data.results || [])).catch(() => {});
    libraryApi.locations.list({ page_size: 500 }).then(r => setLocations(r.data.results || [])).catch(() => {});
    libraryApi.racks.list({ page_size: 500 }).then(r => setRacks(r.data.results || [])).catch(() => {});
    libraryApi.shelves.list({ page_size: 500 }).then(r => setShelves(r.data.results || [])).catch(() => {});
  }, []);

  useEffect(() => {
    setPage(1);
    const timeout = setTimeout(() => {
      load({ search, category: filterCategory, author: filterAuthor, language: filterLanguage, is_active: filterStatus, page: 1 });
    }, 300);
    return () => clearTimeout(timeout);
  }, [search, filterCategory, filterAuthor, filterLanguage, filterStatus]);

  const setField = (key: string, val: any) => {
    setForm(f => ({ ...f, [key]: val }));
    setErrors(e => ({ ...e, [key]: '' }));
  };

  const validate = (): boolean => {
    const e: Record<string, string> = {};
    if (!form.title.trim()) e.title = 'Title is required';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const openCreate = async () => {
    const nextCode = `Book${(data?.count || 0) + 1}`;
    setForm({ ...EMPTY_FORM, code: nextCode });
    setEditMode(false); setEditId(0); setErrors({}); setModalTab('basic'); setShowForm(true);
  };

  const openEdit = (b: Book) => {
    setForm({
      title: b.title || '', subtitle: b.subtitle || '', isbn: b.isbn || '', isbn_10: b.isbn_10 || '',
      code: b.code || '', edition: b.edition || '', volume: b.volume || '',
      publication_year: b.publication_year || '', pages: b.pages || '', price: b.price || '',
      description: b.description || '', keywords: b.keywords || '',
      author_name: b.author_name || '', publisher_name: b.publisher_name || '',
      category_name: b.category_name || '', subject_name: b.subject_name || '',
      language_name: b.language_name || '',
      location_name: b.location_name || '', rack_name: b.rack_name || '', shelf_name: b.shelf_name || '',
      dewey_decimal: b.dewey_decimal || '', accession_prefix: b.accession_prefix || '',
      total_copies: b.total_copies || 1, available_copies: b.available_copies || 1,
      cover_image: b.cover_image || '', is_active: b.is_active,
    });
    setEditMode(true); setEditId(b.id); setErrors({}); setModalTab('basic'); setShowForm(true);
  };

  const handleSubmit = async () => {
    if (!validate()) return;
    setSaving(true);
    try {
      const payload = { ...form };
      Object.keys(payload).forEach(k => { if (payload[k] === '' || payload[k] === 0) delete payload[k]; });
      if (!form.cover_image) payload.cover_image = null;
      if (editMode) await libraryApi.books.update(editId, payload);
      else await libraryApi.books.create(payload);
      toast.success(editMode ? 'Book updated' : 'Book created');
      setShowForm(false);
      load({ search, category: filterCategory, author: filterAuthor, language: filterLanguage, is_active: filterStatus, page });
    } catch (err: any) {
      if (err.response?.data) {
        const apiErrors: Record<string, string> = {};
        Object.entries(err.response.data).forEach(([k, v]: any) => { apiErrors[k] = Array.isArray(v) ? v[0] : v; });
        setErrors(apiErrors);
      } else { toast.error('Failed to save book'); }
    } finally { setSaving(false); }
  };

  const openDetail = async (b: Book) => {
    try {
      const res = await libraryApi.books.get(b.id);
      setDetailBook(res.data);
      if (res.data.copies) setDetailCopies(res.data.copies);
      else {
        libraryApi.bookCopies.list({ book: b.id }).then(r => setDetailCopies(r.data.results || [])).catch(() => setDetailCopies([]));
      }
    } catch { setDetailBook(b); setDetailCopies([]); }
    setShowDetail(true);
  };

  const openDelete = (id: number, name: string) => { setDeleteId(id); setDeleteName(name); setShowDeleteConfirm(true); };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await libraryApi.books.delete(deleteId);
      toast.success('Book deleted');
      setShowDeleteConfirm(false);
      load({ search, category: filterCategory, author: filterAuthor, language: filterLanguage, is_active: filterStatus, page });
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to delete book');
    } finally { setDeleting(false); }
  };

  const handleDuplicate = async (b: Book) => {
    try {
      const { id, created_at, copies, ...rest } = b as any;
      await libraryApi.books.create({ ...rest, title: `${rest.title} (Copy)`, is_active: true });
      toast.success('Book duplicated');
      load({ search, category: filterCategory, author: filterAuthor, language: filterLanguage, is_active: filterStatus, page });
    } catch { toast.error('Failed to duplicate book'); }
  };

  const handleExport = async () => {
    try {
      const res = await libraryApi.books.list({ page_size: 9999 });
      const books = res.data.results || [];
      const headers = ['Title', 'Author', 'Publisher', 'Category', 'ISBN', 'Code', 'Total Copies', 'Available', 'Price', 'Status'];
      const rows = books.map((b: Book) => [b.title, b.author_name || '', b.publisher_name || '', b.category_name || '', b.isbn, b.code, b.total_copies, b.available_copies, b.price, b.is_active ? 'Active' : 'Inactive']);
      const csv = [headers, ...rows].map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
      const blob = new Blob([csv], { type: 'text/csv' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'library-books.csv'; a.click();
      window.URL.revokeObjectURL(url);
      toast.success('Exported successfully');
    } catch { toast.error('Export failed'); }
  };

  const inputField = (label: string, key: string, type = 'text', required = false, disabled = false) => (
    <div>
      <label className="block text-[13px] font-semibold text-slate-600 mb-1.5">
        {label}{required && <span className="text-rose-500 ml-0.5">*</span>}
      </label>
      <input type={type} disabled={disabled}
        className={`${inp} ${disabled ? 'bg-slate-100 text-slate-500 cursor-not-allowed' : ''} ${errors[key] ? 'border-rose-300 bg-rose-50' : ''}`}
        value={form[key] || ''} onChange={e => setField(key, e.target.value)} />
      {errors[key] && <p className="text-rose-500 text-[10px] mt-1">{errors[key]}</p>}
    </div>
  );

  const totalBooks = data?.count || 0;
  const totalCopies = data?.results?.reduce((s, b) => s + (b.total_copies || 0), 0) || 0;
  const totalAvailable = data?.results?.reduce((s, b) => s + (b.available_copies || 0), 0) || 0;
  const totalIssued = totalCopies - totalAvailable;

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={theme} emoji="📖" title="Book Catalogue"
        subtitle="Every title, every ISBN, one happy shelf 💙"
        badge={{ emoji: '📚', value: loading ? '—' : totalBooks, label: 'Titles' }} />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <StatCard dense theme={theme} emoji="📚" label="Total Titles" value={loading ? '—' : totalBooks} tint="bg-sky-400" hint="whole catalogue" />
        <StatCard dense theme={theme} emoji="📦" label="Total Copies" value={loading ? '—' : totalCopies} tint="bg-indigo-400" hint="on this page" />
        <StatCard dense theme={theme} emoji="✅" label="Available" value={loading ? '—' : totalAvailable} tint="bg-emerald-400" hint="ready to issue" />
        <StatCard dense theme={theme} emoji="⏰" label="Issued" value={loading ? '—' : totalIssued} tint="bg-amber-400" hint="with members" />
      </div>

      <Panel className="px-3 py-2.5">
        {/* One single row, never wrapped: the search field flexes, everything
            else keeps its width. Narrow screens scroll horizontally instead of
            stacking the filters into two lines. */}
        <div className="flex items-center gap-2 flex-nowrap overflow-x-auto">
          <div className="flex-1 min-w-[170px] max-w-xs shrink">
            <SearchInput value={search} onChange={setSearch} placeholder="Title, author, ISBN, code…" />
          </div>
          <div className="w-44 shrink-0">
            <SearchableSelect className={FILTER_CLS} value={filterCategory} onChange={val => setFilterCategory(Number(val))} options={[{ value: 0, label: 'All Categories' }, ...categories.map(c => ({ value: c.id, label: c.name }))]} />
          </div>
          <div className="w-44 shrink-0">
            <SearchableSelect className={FILTER_CLS} value={filterAuthor} onChange={val => setFilterAuthor(Number(val))} options={[{ value: 0, label: 'All Authors' }, ...authors.map(a => ({ value: a.id, label: a.name }))]} />
          </div>
          <div className="w-[152px] shrink-0">
            <SearchableSelect className={FILTER_CLS} value={filterLanguage} onChange={val => setFilterLanguage(Number(val))} options={[{ value: 0, label: 'All Languages' }, ...languages.map(l => ({ value: l.id, label: l.name }))]} />
          </div>
          <button onClick={() => { setSearch(''); setFilterCategory(0); setFilterAuthor(0); setFilterLanguage(0); setFilterStatus(''); }}
            className="shrink-0 px-3.5 py-2 rounded-2xl bg-slate-100 text-slate-600 text-sm font-bold hover:bg-slate-200 transition-colors">Clear</button>
        </div>
      </Panel>

      <div className="animate-fadeIn space-y-3">
        <SectionTitle emoji="📚" title="Catalogue" sub={`${totalBooks} ${totalBooks === 1 ? 'title' : 'titles'} on file`}
          right={
            <div className="flex items-center gap-2">
              <button onClick={handleExport}
                className="px-3.5 py-2.5 rounded-2xl bg-white/70 border border-sky-200 text-sky-700 text-sm font-bold hover:bg-sky-50 transition-all flex items-center gap-2">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12m4.5 4.5V3" /></svg>
                <span className="hidden sm:inline">Export</span>
              </button>
              <AddButton theme={theme} onClick={openCreate} label="Add Book" />
            </div>
          } />

        <Panel className="p-3 sm:p-4">
          {loading ? (
            <LoadingState theme={theme} label="Loading books…" />
          ) : !data?.results.length ? (
            <EmptyState theme={theme} emoji="📚" title="No books found"
              hint="Add your first book to get started."
              actionLabel="Add Book" onAction={openCreate} />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {data.results.map((b, idx) => (
                <BookCard
                  key={b.id}
                  book={b}
                  coverBroken={!!brokenCovers[b.id]}
                  style={{ animationDelay: `${Math.min(idx, 11) * 45}ms`, animationFillMode: 'both' }}
                  onCoverError={() => setBrokenCovers(s => ({ ...s, [b.id]: true }))}
                  onView={() => openDetail(b)}
                  onEdit={() => openEdit(b)}
                  onDuplicate={() => handleDuplicate(b)}
                  onDelete={() => openDelete(b.id, b.title)} />
              ))}
            </div>
          )}
        </Panel>

        {data && data.count > pageSize && (
          <div className="flex items-center justify-between flex-wrap gap-3">
            <p className="text-xs text-slate-500">
              Showing <span className="font-bold text-slate-700">{(page - 1) * pageSize + 1}</span>
              {' - '}
              <span className="font-bold text-slate-700">{Math.min(page * pageSize, data.count)}</span>
              {' of '}
              <span className="font-bold text-slate-700">{data.count}</span> books
            </p>
            <div className="flex items-center gap-1.5 flex-wrap">
              <button disabled={page <= 1} onClick={() => { setPage(p => p - 1); load({ search, category: filterCategory, author: filterAuthor, language: filterLanguage, is_active: filterStatus, page: page - 1 }); }}
                className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition-colors">← Prev</button>
              {Array.from({ length: Math.min(5, Math.ceil(data.count / pageSize)) }, (_, i) => {
                const totalPages = Math.ceil(data.count / pageSize);
                let startPage = Math.max(1, page - 2);
                if (startPage + 4 > totalPages) startPage = Math.max(1, totalPages - 4);
                const pageNum = startPage + i;
                if (pageNum > totalPages) return null;
                return (
                  <button key={pageNum} onClick={() => { setPage(pageNum); load({ search, category: filterCategory, author: filterAuthor, language: filterLanguage, is_active: filterStatus, page: pageNum }); }}
                    className={`w-8 h-8 rounded-xl text-xs font-bold transition-all ${pageNum === page ? `bg-gradient-to-r ${theme.btn} text-white shadow-md ${theme.btnShadow}` : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'}`}>{pageNum}</button>
                );
              })}
              <button disabled={page >= Math.ceil(data.count / pageSize)} onClick={() => { setPage(p => p + 1); load({ search, category: filterCategory, author: filterAuthor, language: filterLanguage, is_active: filterStatus, page: page + 1 }); }}
                className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition-colors">Next →</button>
            </div>
          </div>
        )}
      </div>

      {showForm && (
        <Modal wide theme={theme} emoji={editMode ? '✏️' : '✨'}
          title={editMode ? 'Edit Book' : 'Add New Book'}
          subtitle="Fill in the book details below"
          onClose={() => setShowForm(false)}
          footer={
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <p className="text-[11px] font-semibold text-slate-400">Step {MODAL_TABS.findIndex(t => t.key === modalTab) + 1} of {MODAL_TABS.length}</p>
              <div className="flex items-center gap-2">
                {modalTab !== 'additional' && <button onClick={() => { const idx = MODAL_TABS.findIndex(t => t.key === modalTab); if (idx < MODAL_TABS.length - 1) setModalTab(MODAL_TABS[idx + 1].key); }}
                  className="px-3.5 py-2 text-sm font-bold text-sky-700 bg-sky-50 hover:bg-sky-100 rounded-xl transition-colors">Next →</button>}
                {modalTab !== 'basic' && <button onClick={() => { const idx = MODAL_TABS.findIndex(t => t.key === modalTab); if (idx > 0) setModalTab(MODAL_TABS[idx - 1].key); }}
                  className="px-3.5 py-2 text-sm font-semibold text-slate-500 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors">← Back</button>}
                <ModalFooter onCancel={() => setShowForm(false)} onSubmit={handleSubmit} saving={saving} submitLabel={editMode ? 'Update Book' : 'Create Book'} theme={theme} />
              </div>
            </div>
          }>
          <div className="space-y-4">
            <div className="flex gap-1.5 p-1 bg-slate-100/60 rounded-2xl">
              {MODAL_TABS.map(t => (
                <button key={t.key} onClick={() => setModalTab(t.key)}
                  className={`flex items-center gap-1.5 flex-1 justify-center px-2 py-2 rounded-xl text-xs font-bold transition-all ${modalTab === t.key ? `bg-white ${theme.text} shadow-md` : 'text-slate-500 hover:bg-white/60'}`}>
                  <span>{t.icon}</span> {t.label}
                </button>
              ))}
            </div>

            {modalTab === 'basic' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {inputField('Book Code *', 'code', 'text', true, true)}
                {inputField('Title *', 'title', 'text', true)}
                {inputField('Subtitle', 'subtitle')}
                {inputField('ISBN', 'isbn')}
                {inputField('ISBN-10', 'isbn_10')}
                {inputField('Edition', 'edition')}
                {inputField('Volume', 'volume')}
                {inputField('Publication Year', 'publication_year')}
                {inputField('Pages', 'pages', 'number')}
              </div>
            )}

            {modalTab === 'classification' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {inputField('Author', 'author_name')}
                {inputField('Publisher', 'publisher_name')}
                {inputField('Category', 'category_name')}
                {inputField('Subject', 'subject_name')}
                {inputField('Language', 'language_name')}
                {inputField('Dewey Decimal', 'dewey_decimal')}
              </div>
            )}

            {modalTab === 'location' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {inputField('Location', 'location_name')}
                {inputField('Rack', 'rack_name')}
                {inputField('Shelf', 'shelf_name')}
                {inputField('Accession Prefix', 'accession_prefix')}
                {inputField('Total Copies', 'total_copies', 'number')}
                {inputField('Available Copies', 'available_copies', 'number')}
              </div>
            )}

            {modalTab === 'additional' && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {inputField('Price (Rs.)', 'price', 'number')}
                  <Field label="Cover Image URL" hint="Link to a cover image">
                    <input type="text" value={form.cover_image || ''} onChange={e => setField('cover_image', e.target.value)} className={inp} placeholder="https://…/cover.jpg" />
                  </Field>
                  {form.cover_image && (
                    <div className="mt-2">
                      <img src={form.cover_image} alt="Cover preview" className="h-24 w-16 rounded-xl object-cover border border-slate-200 bg-slate-50"
                        onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                    </div>
                  )}
                </div>
                {inputField('Keywords', 'keywords')}
                <Field label="Description">
                  <textarea rows={3} className={inp} value={form.description || ''} onChange={e => setField('description', e.target.value)} placeholder="Book description" />
                </Field>
                <ToggleActive value={!!form.is_active} onChange={v => setField('is_active', v)} />
              </div>
            )}
          </div>
        </Modal>
      )}

      {showDetail && detailBook && (
        <Modal wide theme={theme} emoji="📖" title={detailBook.title} subtitle={detailBook.subtitle || detailBook.code || 'Book details'}
          onClose={() => setShowDetail(false)}>
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
              {[
                { label: 'Author', value: detailBook.author_name },
                { label: 'Publisher', value: detailBook.publisher_name },
                { label: 'Category', value: detailBook.category_name },
                { label: 'Subject', value: detailBook.subject_name },
                { label: 'Language', value: detailBook.language_name },
                { label: 'Edition', value: detailBook.edition },
                { label: 'Year', value: detailBook.publication_year },
                { label: 'Pages', value: detailBook.pages },
                { label: 'Price', value: detailBook.price ? `Rs. ${detailBook.price}` : null },
                { label: 'Dewey Decimal', value: detailBook.dewey_decimal },
                { label: 'Code', value: detailBook.code },
                { label: 'ISBN', value: detailBook.isbn },
                { label: 'Total Copies', value: detailBook.total_copies },
                { label: 'Available', value: detailBook.available_copies },
              ].filter(f => f.value).map(f => (
                <div key={f.label} className="bg-slate-50/70 rounded-xl p-2.5 border border-slate-100">
                  <p className="text-[10px] text-slate-400 font-semibold uppercase">{f.label}</p>
                  <p className="font-bold text-slate-700 mt-0.5 text-sm">{f.value}</p>
                </div>
              ))}
            </div>

            {detailBook.description && (
              <div className="bg-slate-50/70 rounded-xl p-3 border border-slate-100">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Description</p>
                <p className="text-slate-600 text-sm">{detailBook.description}</p>
              </div>
            )}

            <div>
              <SectionTitle emoji="📦" title={`Book Copies (${detailCopies.length})`} sub="Physical copies on record" />
              <div className="mt-2.5">
                {detailCopies.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-6">No copies recorded</p>
                ) : (
                  <div className="overflow-x-auto rounded-2xl border border-slate-100">
                    <table className="cute-table w-full text-xs"><caption className="cute-caption">📋 Book Catalogue</caption>
                      <thead className="border-b border-slate-100 bg-slate-50/60"><tr>
                        <Th>Accession #</Th>
                        <Th className="hidden sm:table-cell">Barcode</Th>
                        <Th>Condition</Th>
                        <Th>Status</Th>
                        <Th align="right" className="hidden md:table-cell">Price</Th>
                      </tr></thead>
                      <tbody>{detailCopies.map(c => (
                        <Tr key={c.id} theme={theme}>
                          <td className="px-3 py-2 font-mono text-slate-700">{c.accession_number}</td>
                          <td className="px-3 py-2 font-mono text-slate-500 hidden sm:table-cell">{c.barcode || '—'}</td>
                          <td className="px-3 py-2 capitalize text-slate-600">{c.condition || '—'}</td>
                          <td className="px-3 py-2">
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold ${COPY_STATUS_STYLES[c.status] || 'bg-slate-100 text-slate-600'}`}>{c.status}</span>
                          </td>
                          <td className="px-3 py-2 text-right text-slate-600 hidden md:table-cell">Rs. {c.purchase_price || '—'}</td>
                        </Tr>
                      ))}</tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        </Modal>
      )}

      <DeleteConfirmModal open={showDeleteConfirm} name={deleteName} label="Book" deleting={deleting} onConfirm={handleDelete} onCancel={() => setShowDeleteConfirm(false)} />
    </div>
  );
}

function ToggleActive({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 cursor-pointer p-3 rounded-2xl bg-slate-50 hover:bg-slate-100 transition-colors">
      <input type="checkbox" checked={value} onChange={e => onChange(e.target.checked)} className="w-4 h-4 accent-emerald-500" />
      <span className="text-sm font-semibold text-slate-700">Active Book</span>
    </label>
  );
}

/* ------------------------------------------------------------------
   BookCard — one title in the catalogue grid.

   Reads top-to-bottom like a shelf label: cover (or a pastel placeholder
   keyed off the book id), title + author, the facts that matter to a
   librarian (availability, shelf), then price and actions.
-------------------------------------------------------------------*/

function BookCard({ book, coverBroken, style, onCoverError, onView, onEdit, onDuplicate, onDelete }: {
  book: Book; coverBroken: boolean; style?: CSSProperties; onCoverError: () => void;
  onView: () => void; onEdit: () => void; onDuplicate: () => void; onDelete: () => void;
}) {
  const total = book.total_copies || 0;
  const available = book.available_copies || 0;
  const issued = Math.max(0, total - available);
  const ratio = total > 0 ? Math.min(1, available / total) : 0;

  const hasCover = !!book.cover_image && !coverBroken;
  const grad = CARD_GRADIENTS[book.id % CARD_GRADIENTS.length];

  const barTone = available === 0
    ? 'bg-rose-500'
    : ratio >= 0.75 ? 'bg-emerald-500'
    : ratio >= 0.4 ? 'bg-amber-500' : 'bg-orange-500';
  const textTone = available === 0
    ? 'text-rose-600'
    : ratio >= 0.75 ? 'text-emerald-600'
    : ratio >= 0.4 ? 'text-amber-600' : 'text-orange-600';

  return (
    <article style={style}
      className="group animate-fadeIn relative flex flex-col overflow-hidden rounded-2xl bg-white/85 backdrop-blur-md border border-white shadow-[0_6px_20px_-8px_rgba(56,189,248,0.35)] hover:-translate-y-1 hover:shadow-[0_20px_42px_-14px_rgba(56,189,248,0.5)] transition-all duration-300">

      {/* ---- cover ---- */}
      <button type="button" onClick={onView} title={book.title}
        className={`relative block h-32 w-full shrink-0 overflow-hidden bg-gradient-to-br ${grad} text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-400`}>
        {hasCover ? (
          <img src={book.cover_image as string} alt={book.title} loading="lazy" onError={onCoverError}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110" />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1 px-4">
            <span className="text-4xl drop-shadow-sm transition-transform duration-300 group-hover:scale-110">📖</span>
            <span className="text-[9px] font-extrabold uppercase tracking-[0.18em] text-slate-500/90 text-center line-clamp-1">
              {book.category_name || 'Uncategorised'}
            </span>
          </div>
        )}
        <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-900/60 via-slate-900/10 to-transparent" />

        {/* live/inactive marker, top-left */}
        <span className={`pointer-events-none absolute left-2.5 top-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold backdrop-blur-sm ${book.is_active ? 'bg-emerald-500/90 text-white' : 'bg-slate-500/85 text-white'}`}>
          {book.is_active ? '● Live' : '○ Archived'}
        </span>

        {/* shelf code, top-right */}
        {book.code && (
          <span className="pointer-events-none absolute right-2.5 top-2.5 max-w-[45%] truncate rounded-full bg-white/85 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-600 backdrop-blur-sm">
            {book.code}
          </span>
        )}

        {/* availability, bottom-right of the cover */}
        <span className={`pointer-events-none absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-extrabold shadow-md backdrop-blur-sm ${
          available === 0 ? 'bg-rose-500 text-white'
            : ratio >= 0.75 ? 'bg-emerald-500 text-white'
            : 'bg-amber-500 text-white'}`}>
          {available === 0 ? '⛔ All issued' : `✅ ${available} free`}
        </span>
      </button>

      {/* ---- body ---- */}
      <div className="flex flex-1 flex-col gap-2 p-3">
        <div>
          <h3 role="button" tabIndex={0} onClick={onView}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onView(); } }}
            className="text-[13px] font-extrabold leading-snug text-slate-800 line-clamp-2 transition-colors hover:text-sky-700 focus:outline-none focus-visible:text-sky-700 cursor-pointer font-heading">
            {book.title}
          </h3>
          <p className="mt-0.5 truncate text-[11px] text-slate-500">
            {book.author_name || <span className="text-slate-300">Unknown author</span>}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {book.category_name && <Badge tone="sky">{book.category_name}</Badge>}
          {book.language_name && <Badge tone="violet">{book.language_name}</Badge>}
          {book.edition && <span className="text-[10px] font-bold text-slate-400">{book.edition}</span>}
        </div>

        {/* availability bar — the one thing a librarian scans for first */}
        <div>
          <div className="flex items-baseline justify-between gap-2">
            <span className={`text-[11px] font-extrabold ${textTone}`}>
              {available} <span className="font-semibold text-slate-400">/ {total} available</span>
            </span>
            {issued > 0 && <span className="text-[10px] font-bold text-slate-400">{issued} out</span>}
          </div>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div className={`h-full rounded-full ${barTone} transition-all duration-500`} style={{ width: `${Math.max(ratio * 100, available > 0 ? 6 : 0)}%` }} />
          </div>
        </div>

        {/* shelf */}
        {(book.location_name || book.rack_name || book.shelf_name) && (
          <p className="truncate text-[10px] font-semibold text-slate-400">
            📍 {[book.location_name, book.rack_name, book.shelf_name].filter(Boolean).join(' · ')}
          </p>
        )}
      </div>

      {/* ---- footer ---- */}
      <div className="mt-auto flex items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/50 px-3 py-2">
        {book.price ? <Money value={book.price} tone={ratio >= 0.75 ? 'emerald' : 'slate'} strong /> : <span className="text-[11px] font-semibold text-slate-300">No price</span>}
        <div className="flex items-center gap-1.5">
          <CardIconBtn tone="view" onClick={onView} title="View details"><IconView /></CardIconBtn>
          <CardIconBtn tone="edit" onClick={onEdit} title="Edit book"><IconEdit /></CardIconBtn>
          <CardIconBtn tone="copy" onClick={onDuplicate} title="Duplicate book"><IconDuplicate /></CardIconBtn>
          <CardIconBtn tone="delete" onClick={onDelete} title="Delete book"><IconTrash /></CardIconBtn>
        </div>
      </div>
    </article>
  );
}

