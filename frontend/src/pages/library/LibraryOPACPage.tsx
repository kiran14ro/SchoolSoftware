import { useState, useEffect, useCallback, useRef } from 'react';
import toast from 'react-hot-toast';
import { libraryApi } from '../../api';
import type { Book, LibraryCategory, LibraryLanguage, Author } from '../../types';
import {
  THEMES, type Theme, themeInputCls, PageHeader, StatCard, Panel, SectionTitle,
  Th, Tr, LoadingState, EmptyState, Badge, ToggleRow, Modal,
  ACTION_EDIT, ACTION_DELETE,
} from '../../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

interface SearchFilters {
  available_only: boolean;
  category: string;
  language: string;
  author: string;
}

export default function LibraryOPACPage() {
  const [books, setBooks] = useState<Book[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [totalBooks, setTotalBooks] = useState(0);
  const [booksPage, setBooksPage] = useState(1);
  const booksPageSize = 10;
  const [filters, setFilters] = useState<SearchFilters>({
    available_only: false, category: '', language: '', author: '',
  });
  const [categories, setCategories] = useState<LibraryCategory[]>([]);
  const [languages, setLanguages] = useState<LibraryLanguage[]>([]);
  const [authors, setAuthors] = useState<Author[]>([]);
  const [selectedBook, setSelectedBook] = useState<Book | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    Promise.all([
      libraryApi.categories.list().then((r) => setCategories(r.data.results || [])),
      libraryApi.languages.list().then((r) => setLanguages(r.data.results || [])),
      libraryApi.authors.list().then((r) => setAuthors(r.data.results || [])),
    ]).catch(() => {});
    searchRef.current?.focus();
  }, []);

  const search = useCallback(async (pageNum: number = 1) => {
    if (!searchQuery.trim() && !filters.available_only && !filters.category && !filters.language && !filters.author) {
      setBooks([]);
      setHasSearched(false);
      return;
    }
    setLoading(true);
    setHasSearched(true);
    try {
      const params: Record<string, any> = { page: pageNum, page_size: booksPageSize };
      if (searchQuery.trim()) params.search = searchQuery.trim();
      if (filters.available_only) params.available_copies__gt = 0;
      if (filters.category) params.category = filters.category;
      if (filters.language) params.language = filters.language;
      if (filters.author) params.author = filters.author;
      const res = await libraryApi.books.list(params);
      setBooks(res.data.results || []);
      setTotalBooks(res.data.count || 0);
      setBooksPage(pageNum);
    } catch {
      toast.error('Search failed');
    } finally {
      setLoading(false);
    }
  }, [searchQuery, filters]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    search(1);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') search();
  };

  const reserveBook = async (bookId: number) => {
    try {
      await libraryApi.reservations.create({ book: bookId } as any);
      toast.success('Book reserved successfully');
      setSelectedBook(null);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Reservation failed');
    }
  };

  const getAvailabilityTone = (book: Book) => {
    if (book.available_copies > 0) return 'emerald' as const;
    if (book.issued_copies > 0) return 'amber' as const;
    return 'rose' as const;
  };

  const getAvailabilityText = (book: Book) => {
    if (book.available_copies > 0) return `${book.available_copies} of ${book.total_copies} available`;
    if (book.issued_copies > 0) return 'All copies issued';
    return 'Unavailable';
  };

  const availableNow = books.filter(b => b.available_copies > 0).length;

  return (
    <div className="animate-fadeIn space-y-3.5">
      {/* ==================== HEADER ==================== */}
      <PageHeader dense theme={theme} emoji="🔎" title="Library Catalogue"
        subtitle="The public online catalogue — search every title, author and ISBN 💙"
        decor={['📚', '✨', '💫']}
        badge={{ emoji: '📖', value: hasSearched ? totalBooks : '—', label: 'Titles' }} />

      {/* ==================== SEARCH ==================== */}
      <Panel className="p-4">
        <SectionTitle emoji="🔍" title="Search the Catalogue"
          sub="Title, author, ISBN, subject or keyword — press Enter to search" />
        <form onSubmit={handleSearch} className="mt-3 max-w-2xl">
          <div className="relative">
            <input
              ref={searchRef}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Search by title, author, ISBN, subject, or keyword..."
              className="w-full px-5 py-3.5 pl-12 rounded-2xl text-sm bg-white/95 text-slate-700 placeholder-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-400/40 shadow-lg transition-all"
            />
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 text-base">🔍</span>
          </div>
        </form>
      </Panel>

      {/* ==================== STATS ==================== */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={theme} emoji="📖" label="Results" value={loading ? '—' : hasSearched ? totalBooks : '—'} tint="bg-sky-400" />
        <StatCard dense theme={theme} emoji="✅" label="Available Now" value={loading ? '—' : availableNow} tint="bg-emerald-400" />
        <StatCard dense theme={theme} emoji="🗂️" label="Categories" value={categories.length} tint="bg-indigo-400" />
        <StatCard dense theme={theme} emoji="🌐" label="Languages" value={languages.length} tint="bg-violet-400" />
        <StatCard dense theme={theme} emoji="✍️" label="Authors" value={authors.length} tint="bg-amber-400" />
      </div>

      {/* ==================== BODY ==================== */}
      <div className="flex gap-3.5">
        {/* Filter Sidebar */}
        <div className="w-64 shrink-0 hidden lg:block">
          <Panel className="p-4 space-y-3.5">
            <SectionTitle emoji="🎛️" title="Filters" sub="Narrow down the shelves" />
            <ToggleRow checked={filters.available_only}
              onChange={(v) => setFilters({ ...filters, available_only: v })}
              title="Available only" sub="Hide books with no copies on shelf" />
            <div>
              <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">🗂️ Category</label>
              <select
                value={filters.category}
                onChange={(e) => setFilters({ ...filters, category: e.target.value })}
                className={inp}
              >
                <option value="">All categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">🌐 Language</label>
              <select
                value={filters.language}
                onChange={(e) => setFilters({ ...filters, language: e.target.value })}
                className={inp}
              >
                <option value="">All languages</option>
                {languages.map((l) => (
                  <option key={l.id} value={l.id}>{l.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">✍️ Author</label>
              <select
                value={filters.author}
                onChange={(e) => setFilters({ ...filters, author: e.target.value })}
                className={inp}
              >
                <option value="">All authors</option>
                {authors.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </div>
            <button
              onClick={() => search()}
              className={`w-full py-2.5 bg-gradient-to-r ${theme.btn} text-white rounded-2xl text-sm font-bold shadow-lg ${theme.btnShadow} hover:shadow-xl hover:scale-[1.02] transition-all`}
            >
              ✨ Apply Filters
            </button>
            <button
              onClick={() => { setFilters({ available_only: false, category: '', language: '', author: '' }); }}
              className="w-full py-2.5 bg-white text-slate-500 text-xs font-bold border border-slate-100 rounded-2xl hover:bg-slate-50 transition-all"
            >
              🧹 Reset Filters
            </button>
          </Panel>
        </div>

        {/* Results */}
        <div className="flex-1 space-y-2.5">
          <Panel>
            {loading ? (
              <LoadingState theme={theme} label="Searching the shelves…" />
            ) : !hasSearched ? (
              <EmptyState theme={theme} emoji="🔎" title="Search the Catalogue"
                hint="Enter a search term or apply filters to find books" />
            ) : books.length === 0 ? (
              <EmptyState theme={theme} emoji="📭" title="No books found"
                hint="No books matched your search — try a different keyword or loosen the filters." />
            ) : (
              <div className="p-3">
                <div className="overflow-x-auto">
                  <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Library Catalogue</caption>
                    <thead className="border-b border-slate-100 bg-slate-50/60">
                      <tr>
                        <Th className="w-16">Cover</Th>
                        <Th>Title</Th>
                        <Th className="hidden lg:table-cell">Author</Th>
                        <Th className="hidden xl:table-cell">Publisher</Th>
                        <Th className="hidden xl:table-cell">Category</Th>
                        <Th>Availability</Th>
                        <Th align="right">Actions</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {books.map((book) => (
                        <Tr key={book.id} theme={theme} onClick={() => setSelectedBook(book)}>
                          <td className="px-3 py-2.5">
                            <div className="w-10 h-14 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center overflow-hidden shrink-0">
                              {book.cover_image ? (
                                <img src={book.cover_image} alt={book.title} className="h-full w-full object-cover" />
                              ) : (
                                <span className="text-base">📕</span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-2.5">
                            <p className="font-bold text-slate-700 truncate max-w-[220px]">{book.title}</p>
                            {book.isbn && <p className="text-[11px] text-slate-400 font-mono">ISBN {book.isbn}</p>}
                          </td>
                          <td className="px-3 py-2.5 text-xs text-slate-500 hidden lg:table-cell">{book.author_name || 'Unknown author'}</td>
                          <td className="px-3 py-2.5 text-xs text-slate-500 hidden xl:table-cell">{book.publisher_name || '—'}</td>
                          <td className="px-3 py-2.5 hidden xl:table-cell">
                            {book.category_name ? <Badge tone="sky">{book.category_name}</Badge> : <span className="text-xs text-slate-300">—</span>}
                          </td>
                          <td className="px-3 py-2.5"><Badge tone={getAvailabilityTone(book)}>{getAvailabilityText(book)}</Badge></td>
                          <td className="px-3 py-2.5">
                            <button onClick={() => setSelectedBook(book)}
                              className={ACTION_EDIT}>
                              View
                            </button>
                          </td>
                        </Tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </Panel>

          {totalBooks > booksPageSize && (
            <Panel className="px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-500">
                  📖 Showing <span className="font-bold text-slate-700">{(booksPage - 1) * booksPageSize + 1}</span>
                  {' - '}
                  <span className="font-bold text-slate-700">{Math.min(booksPage * booksPageSize, totalBooks)}</span>
                  {' of '}
                  <span className="font-bold text-slate-700">{totalBooks}</span> books
                </p>
                <div className="flex items-center gap-1.5">
                  <button
                    disabled={booksPage <= 1}
                    onClick={() => search(booksPage - 1)}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 hover:bg-sky-50 hover:text-sky-600 disabled:opacity-40 transition-all"
                  >
                    ← Prev
                  </button>
                  {Array.from({ length: Math.min(5, Math.ceil(totalBooks / booksPageSize)) }, (_, i) => {
                    const totalPages = Math.ceil(totalBooks / booksPageSize);
                    let startPage = Math.max(1, booksPage - 2);
                    const pageNum = startPage + i;
                    if (pageNum > totalPages) return null;
                    return (
                      <button key={pageNum} onClick={() => search(pageNum)}
                        className={`w-8 h-8 rounded-xl text-xs font-bold transition-all ${
                          pageNum === booksPage
                            ? `bg-gradient-to-r ${theme.btn} text-white shadow-md ${theme.btnShadow}`
                            : 'bg-white border border-slate-200 text-slate-600 hover:bg-sky-50 hover:text-sky-600'
                        }`}>
                        {pageNum}
                      </button>
                    );
                  })}
                  <button
                    disabled={booksPage >= Math.ceil(totalBooks / booksPageSize)}
                    onClick={() => search(booksPage + 1)}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 hover:bg-sky-50 hover:text-sky-600 disabled:opacity-40 transition-all"
                  >
                    Next →
                  </button>
                </div>
              </div>
            </Panel>
          )}
        </div>
      </div>

      {/* ==================== BOOK DETAIL MODAL ==================== */}
      {selectedBook && (
        <Modal theme={theme} emoji="📕" title={selectedBook.title}
          subtitle={`${selectedBook.author_name || 'Unknown author'}${selectedBook.publisher_name ? ` · ${selectedBook.publisher_name}` : ''}`}
          onClose={() => setSelectedBook(null)}
          footer={
            <div className="flex justify-end gap-2">
              <button onClick={() => setSelectedBook(null)}
                className="px-4 py-2 text-sm font-semibold text-slate-500 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition-colors">Close</button>
              <button onClick={() => reserveBook(selectedBook.id)} disabled={selectedBook.available_copies === 0}
                className={`px-5 py-2 text-sm font-bold bg-gradient-to-r ${theme.btn} text-white rounded-xl shadow-lg ${theme.btnShadow} hover:shadow-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed`}>
                {selectedBook.available_copies > 0 ? '🔖 Reserve Book' : 'Unavailable'}
              </button>
            </div>
          }>
          <div className="space-y-3.5">
            {/* Cover */}
            <div className="w-full h-48 bg-gradient-to-br from-sky-50 to-indigo-100 rounded-2xl flex items-center justify-center overflow-hidden">
              {selectedBook.cover_image ? (
                <img src={selectedBook.cover_image} alt={selectedBook.title} className="h-full object-contain" />
              ) : (
                <span className="text-6xl">📕</span>
              )}
            </div>

            {/* Bibliographic Info */}
            <div className="rounded-2xl p-3.5 border border-sky-100 bg-sky-50/50 space-y-1.5">
              {selectedBook.subtitle && (
                <div className="flex justify-between gap-3 border-b border-white/70 last:border-0 py-1">
                  <span className="text-xs text-slate-400 shrink-0">Subtitle:</span>
                  <span className="text-xs font-semibold text-slate-700 text-right truncate">{selectedBook.subtitle}</span>
                </div>
              )}
              {selectedBook.author_name && (
                <div className="flex justify-between gap-3 border-b border-white/70 last:border-0 py-1">
                  <span className="text-xs text-slate-400 shrink-0">Author:</span>
                  <span className="text-xs font-semibold text-slate-700 text-right truncate">{selectedBook.author_name}</span>
                </div>
              )}
              {selectedBook.publisher_name && (
                <div className="flex justify-between gap-3 border-b border-white/70 last:border-0 py-1">
                  <span className="text-xs text-slate-400 shrink-0">Publisher:</span>
                  <span className="text-xs font-semibold text-slate-700 text-right truncate">{selectedBook.publisher_name}</span>
                </div>
              )}
              {selectedBook.isbn && (
                <div className="flex justify-between gap-3 border-b border-white/70 last:border-0 py-1">
                  <span className="text-xs text-slate-400 shrink-0">ISBN:</span>
                  <span className="text-xs font-semibold text-slate-700 font-mono">{selectedBook.isbn}</span>
                </div>
              )}
              {selectedBook.edition && (
                <div className="flex justify-between gap-3 border-b border-white/70 last:border-0 py-1">
                  <span className="text-xs text-slate-400 shrink-0">Edition:</span>
                  <span className="text-xs font-semibold text-slate-700">{selectedBook.edition}</span>
                </div>
              )}
              {selectedBook.publication_year && (
                <div className="flex justify-between gap-3 border-b border-white/70 last:border-0 py-1">
                  <span className="text-xs text-slate-400 shrink-0">Year:</span>
                  <span className="text-xs font-semibold text-slate-700">{selectedBook.publication_year}</span>
                </div>
              )}
              {selectedBook.language_name && (
                <div className="flex justify-between gap-3 border-b border-white/70 last:border-0 py-1">
                  <span className="text-xs text-slate-400 shrink-0">Language:</span>
                  <span className="text-xs font-semibold text-slate-700">{selectedBook.language_name}</span>
                </div>
              )}
              {selectedBook.category_name && (
                <div className="flex justify-between gap-3 border-b border-white/70 last:border-0 py-1">
                  <span className="text-xs text-slate-400 shrink-0">Category:</span>
                  <span className="text-xs font-semibold text-slate-700">{selectedBook.category_name}</span>
                </div>
              )}
              {selectedBook.subject_name && (
                <div className="flex justify-between gap-3 border-b border-white/70 last:border-0 py-1">
                  <span className="text-xs text-slate-400 shrink-0">Subject:</span>
                  <span className="text-xs font-semibold text-slate-700">{selectedBook.subject_name}</span>
                </div>
              )}
              {selectedBook.pages && (
                <div className="flex justify-between gap-3 border-b border-white/70 last:border-0 py-1">
                  <span className="text-xs text-slate-400 shrink-0">Pages:</span>
                  <span className="text-xs font-semibold text-slate-700">{selectedBook.pages}</span>
                </div>
              )}
              {selectedBook.dewey_decimal && (
                <div className="flex justify-between gap-3 border-b border-white/70 last:border-0 py-1">
                  <span className="text-xs text-slate-400 shrink-0">Dewey:</span>
                  <span className="text-xs font-semibold text-slate-700">{selectedBook.dewey_decimal}</span>
                </div>
              )}
            </div>

            {selectedBook.description && (
              <div className="rounded-2xl p-3.5 border border-indigo-100 bg-indigo-50/50">
                <p className="text-xs text-slate-400 font-semibold">Description</p>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">{selectedBook.description}</p>
              </div>
            )}

            {/* Availability */}
            <div className="p-3.5 bg-gradient-to-r from-emerald-50 to-teal-50 rounded-2xl border border-emerald-100">
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-sm font-bold text-slate-700">Availability</span>
                <Badge tone={getAvailabilityTone(selectedBook)}>{getAvailabilityText(selectedBook)}</Badge>
              </div>
              <div className="grid grid-cols-4 gap-2 text-center text-xs">
                <div className="bg-white rounded-xl p-2 shadow-sm">
                  <p className="text-[10px] text-slate-400">Total</p>
                  <p className="font-extrabold text-slate-700">{selectedBook.total_copies}</p>
                </div>
                <div className="bg-white rounded-xl p-2 shadow-sm">
                  <p className="text-[10px] text-slate-400">Available</p>
                  <p className="font-extrabold text-emerald-600">{selectedBook.available_copies}</p>
                </div>
                <div className="bg-white rounded-xl p-2 shadow-sm">
                  <p className="text-[10px] text-slate-400">Issued</p>
                  <p className="font-extrabold text-amber-600">{selectedBook.issued_copies}</p>
                </div>
                <div className="bg-white rounded-xl p-2 shadow-sm">
                  <p className="text-[10px] text-slate-400">Lost/Dmg</p>
                  <p className="font-extrabold text-rose-600">{(selectedBook.lost_copies || 0) + (selectedBook.damaged_copies || 0)}</p>
                </div>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
