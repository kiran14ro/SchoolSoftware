import { useEffect, useState } from 'react';
import { apiError } from '../utils/apiError';
import api from '../api/client';
import { libraryApi, students } from '../api';
import { hrApi } from '../api';
import type { Publisher, Author, Book, BookIssueReturn, Student, Employee, PaginatedResponse } from '../types';
import NepaliDateField from '../components/NepaliDateField';
import SearchableSelect from '../components/SearchableSelect';
import toast from 'react-hot-toast';
import DeleteConfirmModal from '../components/DeleteConfirmModal';
import {
  THEMES, Theme, themeInputCls, PageHeader, StatCard, TabCards, Panel, SectionTitle,
  Th, Tr, LoadingState, EmptyState, AddButton, RowActions, Field, ToggleRow, GroupLabel,
  Modal, ModalFooter, Money,
} from '../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

type Tab = 'publishers' | 'authors' | 'books' | 'issues';
const TABS: { key: Tab; label: string; desc: string; emoji: string }[] = [
  { key: 'publishers', label: 'Publishers', desc: 'Who prints our books', emoji: '🏢' },
  { key: 'authors', label: 'Authors', desc: 'The creative minds', emoji: '✍️' },
  { key: 'books', label: 'Books', desc: 'Manage book inventory', emoji: '📚' },
  { key: 'issues', label: 'Book Issuance', desc: 'Issue and return tracking', emoji: '📤' },
];

const ISSUE_STATUS_STYLE: Record<string, string> = {
  returned: 'bg-emerald-50 text-emerald-700',
  overdue: 'bg-rose-50 text-rose-600',
  issued: 'bg-amber-50 text-amber-700',
};
const ISSUE_STATUS_EMOJI: Record<string, string> = {
  returned: '✅', overdue: '⏰', issued: '📤',
};
const issueStatusStyle = (s?: string) => ISSUE_STATUS_STYLE[(s || 'issued').toLowerCase()] || ISSUE_STATUS_STYLE.issued;
const issueStatusEmoji = (s?: string) => ISSUE_STATUS_EMOJI[(s || 'issued').toLowerCase()] || ISSUE_STATUS_EMOJI.issued;

const EMPTY_PUBLISHER = { name: '', address: '', phone: '' };
const EMPTY_AUTHOR = { name: '', email: '', phone: '' };
const EMPTY_BOOK = { title: '', isbn: '', code: '', author: 0, publisher: 0, category: '', edition: '', publication_year: '', total_copies: 1, available_copies: 1, price: 0, description: '', is_active: true };
const EMPTY_ISSUE = { book: 0, student: 0, employee: 0, issue_date: '', due_date: '' };

export default function LibraryPage() {
  const [tab, setTab] = useState<Tab>('publishers');

  const [publishers, setPublishers] = useState<Publisher[]>([]);
  const [authors, setAuthors] = useState<Author[]>([]);
  const [books, setBooks] = useState<Book[]>([]);
  const [issues, setIssues] = useState<BookIssueReturn[]>([]);
  const [allStudents, setAllStudents] = useState<Student[]>([]);
  const [allEmployees, setAllEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);

  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState<any>({});

  const [toastMsg, setToastMsg] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ id: number; name: string } | null>(null);
  const [returnFine, setReturnFine] = useState<{ issueId: number; fine: number } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToastMsg({ message, type });
    setTimeout(() => setToastMsg(null), 3000);
  };

  const fetchPublishers = () => libraryApi.publishers.list().then(r => setPublishers(r.data.results || [])).catch(() => {});
  const fetchAuthors = () => libraryApi.authors.list().then(r => setAuthors(r.data.results || [])).catch(() => {});
  const fetchBooks = () => libraryApi.books.list().then(r => setBooks(r.data.results || [])).catch(() => {});
  const fetchIssues = () => libraryApi.issues.list().then((r: any) => setIssues(r.data.results || [])).catch(() => {});
  const fetchStudents = () => students.list({ is_active: true }).then(r => setAllStudents(r.data.results || [])).catch(() => {});
  const fetchEmployees = () => hrApi.employees.list().then(r => setAllEmployees(r.data.results || [])).catch(() => {});

  useEffect(() => {
    setLoading(true);
    Promise.all([fetchPublishers(), fetchAuthors(), fetchBooks(), fetchIssues(), fetchStudents(), fetchEmployees()]).finally(() => setLoading(false));
  }, []);

  const openCreate = () => {
    setEditing(null);
    if (tab === 'publishers') setForm({ ...EMPTY_PUBLISHER });
    else if (tab === 'authors') setForm({ ...EMPTY_AUTHOR });
    else if (tab === 'books') setForm({ ...EMPTY_BOOK });
    else setForm({ ...EMPTY_ISSUE });
    setShowModal(true);
  };

  const openEdit = (item: any) => {
    setEditing(item);
    if (tab === 'publishers') setForm({ name: item.name, address: item.address || '', phone: item.phone || '' });
    else if (tab === 'authors') setForm({ name: item.name, email: item.email || '', phone: item.phone || '' });
    else if (tab === 'books') setForm({ ...item });
    else setForm({ book: item.book, student: item.student || 0, employee: item.employee || 0, issue_date: item.issue_date || '', due_date: item.due_date || '' });
    setShowModal(true);
  };

  const handleSubmit = async () => {
    if (tab === 'publishers' && !form.name) { toast.error('Name is required'); return; }
    if (tab === 'authors' && !form.name) { toast.error('Name is required'); return; }
    if (tab === 'books' && !form.title) { toast.error('Title is required'); return; }
    if (tab === 'books' && !form.isbn) { toast.error('ISBN is required'); return; }
    if (tab === 'books' && !form.publisher) { toast.error('Publisher is required'); return; }
    if (tab === 'books' && !form.author) { toast.error('Author is required'); return; }
    if (tab === 'issues' && !form.book) { toast.error('Book is required'); return; }
    if (tab === 'issues' && !form.student) { toast.error('Student is required'); return; }
    try {
      if (tab === 'publishers') {
        if (editing) await libraryApi.publishers.update(editing.id, form);
        else await libraryApi.publishers.create(form);
        await fetchPublishers();
        showToast(`Publisher ${editing ? 'updated' : 'created' }!`);
      } else if (tab === 'authors') {
        if (editing) await libraryApi.authors.update(editing.id, form);
        else await libraryApi.authors.create(form);
        await fetchAuthors();
        showToast(`Author ${editing ? 'updated' : 'created' }!`);
      } else if (tab === 'books') {
        if (editing) await libraryApi.books.update(editing.id, form);
        else await libraryApi.books.create(form);
        await fetchBooks();
        showToast(`Book ${editing ? 'updated' : 'created' }!`);
      } else {
        if (editing) await libraryApi.issues.update(editing.id, form);
        else await libraryApi.issues.create(form);
        await fetchIssues();
        showToast(`Book issue ${editing ? 'updated' : 'recorded' }!`);
      }
      setShowModal(false);
    } catch (err: any) {
      showToast(apiError(err, 'Error saving'), 'error');
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    try {
      if (tab === 'publishers') { await libraryApi.publishers.delete(confirmDelete.id); await fetchPublishers(); }
      else if (tab === 'authors') { await libraryApi.authors.delete(confirmDelete.id); await fetchAuthors(); }
      else if (tab === 'books') { await libraryApi.books.delete(confirmDelete.id); await fetchBooks(); }
      else if (tab === 'issues') { await libraryApi.issues.delete(confirmDelete.id); await fetchIssues(); }
      showToast('Deleted!');
    } catch (err: any) { showToast(err?.response?.data?.detail || 'Error deleting', 'error'); }
    setConfirmDelete(null);
  };

  const handleReturn = async (id: number) => {
    try {
      // Correct DRF action path is /library/issues/{pk}/return_book/
      await api.post(`/library/issues/${id}/return_book/`, { fine_amount: returnFine?.fine || 0 });
      await fetchIssues();
      showToast('Book returned!');
      setReturnFine(null);
    } catch (err: any) { showToast(err?.response?.data?.detail || 'Error returning book', 'error'); }
  };

  const setField = (key: string, val: any) => setForm((f: any) => ({ ...f, [key]: val }));

  const tabIcon = (t: Tab) => {
    if (t === 'publishers') return (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M3.75 21h16.5M4.5 3h15M5.25 3v18m13.5-18v18M9 6.75h1.5m-1.5 3h1.5m-1.5 3h1.5m3-6H15m-1.5 3H15m-1.5 3H15M9 21v-3.375c0-.621.504-1.125 1.125-1.125h3.75c.621 0 1.125.504 1.125 1.125V21" /></svg>
    );
    if (t === 'authors') return (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0 1 15.75 21H5.25A2.25 2.25 0 0 1 3 18.75V8.25A2.25 2.25 0 0 1 5.25 6H10" /></svg>
    );
    if (t === 'books') return (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M12 6.042A8.967 8.967 0 0 0 6 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 0 1 6 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 0 1 6-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0 0 18 18a8.967 8.967 0 0 0-6 2.292m0-14.25v14.25" /></svg>
    );
    return (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" /></svg>
    );
  };

  const counts: Record<Tab, number> = {
    publishers: publishers.length, authors: authors.length,
    books: books.length, issues: issues.length,
  };
  const activeCount = counts[tab];
  const getTabTitle = () => tab === 'publishers' ? 'Publisher' : tab === 'authors' ? 'Author' : tab === 'books' ? 'Book' : 'Book Issue';
  const tabMeta = TABS.find(t => t.key === tab) as (typeof TABS)[number];

  const totalCopies = books.reduce((s, b) => s + Number(b.total_copies || 0), 0);
  const totalAvailable = books.reduce((s, b) => s + Number(b.available_copies || 0), 0);
  const onLoan = issues.filter(i => (i.status || 'issued').toLowerCase() !== 'returned').length;

  const renderTable = () => {
    if (loading) return <Panel><LoadingState theme={theme} label="Loading records…" /></Panel>;

    if (tab === 'publishers') {
      if (!publishers.length) return (
        <Panel>
          <EmptyState theme={theme} emoji="🏢" title="No publishers found"
            hint="Add your first publisher to get started."
            actionLabel="Add Publisher" onAction={openCreate} />
        </Panel>
      );
      return (
        <Panel>
          <div className="overflow-x-auto">
            <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Library</caption>
              <thead className="border-b border-slate-100 bg-slate-50/60"><tr>
                <Th>Publisher</Th><Th>Address</Th><Th>Phone</Th><Th align="right" />
              </tr></thead>
              <tbody>{publishers.map(p => (
                <Tr key={p.id} theme={theme}>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-sm shrink-0">🏢</span>
                      <span className="font-bold text-slate-700">{p.name}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-xs text-slate-500 max-w-xs truncate">{p.address || '—'}</td>
                  <td className="px-3 py-2.5 text-xs text-slate-500">{p.phone || '—'}</td>
                  <td className="px-3 py-2.5">
                    <RowActions onEdit={() => openEdit(p)} onDelete={() => setConfirmDelete({ id: p.id, name: p.name })} />
                  </td>
                </Tr>
              ))}</tbody>
            </table>
          </div>
        </Panel>
      );
    }

    if (tab === 'authors') {
      if (!authors.length) return (
        <Panel>
          <EmptyState theme={theme} emoji="✍️" title="No authors found"
            hint="Add your first author to get started."
            actionLabel="Add Author" onAction={openCreate} />
        </Panel>
      );
      return (
        <Panel>
          <div className="overflow-x-auto">
            <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Library</caption>
              <thead className="border-b border-slate-100 bg-slate-50/60"><tr>
                <Th>Author</Th><Th>Email</Th><Th>Phone</Th><Th align="right" />
              </tr></thead>
              <tbody>{authors.map(a => (
                <Tr key={a.id} theme={theme}>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-100 to-indigo-100 flex items-center justify-center text-sm shrink-0">✍️</span>
                      <span className="font-bold text-slate-700">{a.name}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-xs text-slate-500">{a.email || '—'}</td>
                  <td className="px-3 py-2.5 text-xs text-slate-500">{a.phone || '—'}</td>
                  <td className="px-3 py-2.5">
                    <RowActions onEdit={() => openEdit(a)} onDelete={() => setConfirmDelete({ id: a.id, name: a.name })} />
                  </td>
                </Tr>
              ))}</tbody>
            </table>
          </div>
        </Panel>
      );
    }

    if (tab === 'books') {
      if (!books.length) return (
        <Panel>
          <EmptyState theme={theme} emoji="📚" title="No books found"
            hint="Add your first book to get started."
            actionLabel="Add Book" onAction={openCreate} />
        </Panel>
      );
      return (
        <Panel>
          <div className="overflow-x-auto">
            <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Library</caption>
              <thead className="border-b border-slate-100 bg-slate-50/60"><tr>
                <Th className="hidden lg:table-cell">ISBN</Th>
                <Th className="hidden xl:table-cell">Code</Th>
                <Th>Title</Th>
                <Th>Author</Th>
                <Th className="hidden 2xl:table-cell">Publisher</Th>
                <Th>Category</Th>
                <Th align="right">Total</Th>
                <Th align="right">Available</Th>
                <Th className="hidden xl:table-cell">Rack</Th>
                <Th align="right">Price</Th>
                <Th align="right" />
              </tr></thead>
              <tbody>{books.map(b => (
                <Tr key={b.id} theme={theme}>
                  <td className="px-3 py-2.5 hidden lg:table-cell"><span className="font-mono text-[11px] px-2 py-0.5 bg-slate-100 rounded-md text-slate-600">{b.isbn || '—'}</span></td>
                  <td className="px-3 py-2.5 hidden xl:table-cell"><span className="font-mono text-[11px] px-2 py-0.5 bg-slate-100 rounded-md text-slate-600">{b.code || '—'}</span></td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-sm shrink-0">📖</span>
                      <span className="font-bold text-slate-700 truncate max-w-[220px]">{b.title}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-xs text-slate-500 truncate max-w-[150px]">{b.author_name || '—'}</td>
                  <td className="px-3 py-2.5 text-xs text-slate-500 truncate max-w-[150px] hidden 2xl:table-cell">{b.publisher_name || '—'}</td>
                  <td className="px-3 py-2.5">
                    {b.category
                      ? <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-50 text-sky-700">🏷️ {b.category}</span>
                      : <span className="text-xs text-slate-300">—</span>}
                  </td>
                  <td className="px-3 py-2.5 text-right text-xs text-slate-500">{b.total_copies}</td>
                  <td className="px-3 py-2.5 text-right">
                    {b.available_copies === 0
                      ? <span className="text-xs font-bold text-rose-600">0</span>
                      : <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700">✅ {b.available_copies}</span>}
                  </td>
                  <td className="px-3 py-2.5 text-xs text-slate-500 hidden xl:table-cell">—</td>
                  <td className="px-3 py-2.5 text-right"><Money value={b.price || 0} /></td>
                  <td className="px-3 py-2.5">
                    <RowActions onEdit={() => openEdit(b)} onDelete={() => setConfirmDelete({ id: b.id, name: b.title })} />
                  </td>
                </Tr>
              ))}</tbody>
            </table>
          </div>
        </Panel>
      );
    }

    if (tab === 'issues') {
      if (!issues.length) return (
        <Panel>
          <EmptyState theme={theme} emoji="📤" title="No book issuances found"
            hint="Issue your first book to get started."
            actionLabel="Issue Book" onAction={openCreate} />
        </Panel>
      );
      return (
        <Panel>
          <div className="overflow-x-auto">
            <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Library</caption>
              <thead className="border-b border-slate-100 bg-slate-50/60"><tr>
                <Th>Book</Th>
                <Th>Issued To</Th>
                <Th>Issue Date</Th>
                <Th>Due Date</Th>
                <Th className="hidden xl:table-cell">Return Date</Th>
                <Th>Status</Th>
                <Th align="right">Fine</Th>
                <Th align="right" />
              </tr></thead>
              <tbody>{issues.map(i => (
                <Tr key={i.id} theme={theme}>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-100 to-orange-100 flex items-center justify-center text-sm shrink-0">📤</span>
                      <span className="font-bold text-slate-700 truncate max-w-[200px]">{i.book_title || '—'}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-xs text-slate-500">{i.student_name || i.employee_name || '—'}</td>
                  <td className="px-3 py-2.5 text-xs text-slate-500">{i.issue_date?.slice(0, 10) || '—'}</td>
                  <td className="px-3 py-2.5 text-xs text-slate-500">{i.due_date?.slice(0, 10) || '—'}</td>
                  <td className="px-3 py-2.5 text-xs text-slate-500 hidden xl:table-cell">{i.return_date?.slice(0, 10) || '—'}</td>
                  <td className="px-3 py-2.5">
                    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${issueStatusStyle(i.status)}`}>
                      {issueStatusEmoji(i.status)} {(i.status || 'issued').toLowerCase()}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    {i.fine_amount ? <Money value={i.fine_amount} tone="rose" strong /> : <span className="text-xs text-slate-300">—</span>}
                  </td>
                  <td className="px-3 py-2.5">
                    <RowActions
                      extra={
                        (i.status || 'issued').toLowerCase() === 'returned'
                          ? <span className="px-3 py-1.5 text-xs font-bold text-slate-300">✓ Returned</span>
                          : <button onClick={() => setReturnFine({ issueId: i.id, fine: 0 })} title="Return"
                            className="px-3 py-1.5 text-xs font-bold text-emerald-600 hover:bg-emerald-50 rounded-xl transition-colors">↩ Return</button>
                      }
                      onEdit={() => openEdit(i)}
                      onDelete={() => setConfirmDelete({ id: i.id, name: `#${i.id}` })} />
                  </td>
                </Tr>
              ))}</tbody>
            </table>
          </div>
        </Panel>
      );
    }
  };

  const renderForm = () => {
    if (tab === 'publishers') return (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="Name" required><input className={inp} value={form.name || ''} onChange={e => setField('name', e.target.value)} /></Field>
        <Field label="Address"><input className={inp} value={form.address || ''} onChange={e => setField('address', e.target.value)} /></Field>
        <Field label="Phone"><input className={inp} value={form.phone || ''} onChange={e => setField('phone', e.target.value)} /></Field>
      </div>
    );
    if (tab === 'authors') return (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="Name" required><input className={inp} value={form.name || ''} onChange={e => setField('name', e.target.value)} /></Field>
        <Field label="Email"><input type="email" className={inp} value={form.email || ''} onChange={e => setField('email', e.target.value)} /></Field>
        <Field label="Phone"><input className={inp} value={form.phone || ''} onChange={e => setField('phone', e.target.value)} /></Field>
      </div>
    );
    if (tab === 'books') return (
      <div className="space-y-4">
        <GroupLabel emoji="📖">Title, ISBN and edition details</GroupLabel>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Field label="Title" required><input className={inp} value={form.title || ''} onChange={e => setField('title', e.target.value)} /></Field>
          <Field label="ISBN" required><input className={inp} value={form.isbn || ''} onChange={e => setField('isbn', e.target.value)} /></Field>
          <Field label="Code"><input className={inp} value={form.code || ''} onChange={e => setField('code', e.target.value)} /></Field>
          <Field label="Author" required>
            <SearchableSelect className={inp} value={form.author || 0} onChange={(val) => setField('author', Number(val))}
              options={[{ value: 0, label: 'Select' }, ...authors.map(a => ({ value: a.id, label: a.name }))]} placeholder="Select author..." />
          </Field>
          <Field label="Publisher" required>
            <SearchableSelect className={inp} value={form.publisher || 0} onChange={(val) => setField('publisher', Number(val))}
              options={[{ value: 0, label: 'Select' }, ...publishers.map(p => ({ value: p.id, label: p.name }))]} placeholder="Select publisher..." />
          </Field>
          <Field label="Category"><input className={inp} value={form.category || ''} onChange={e => setField('category', e.target.value)} /></Field>
          <Field label="Edition"><input className={inp} value={form.edition || ''} onChange={e => setField('edition', e.target.value)} /></Field>
          <Field label="Publication Year"><input className={inp} value={form.publication_year || ''} onChange={e => setField('publication_year', e.target.value)} /></Field>
          <Field label="Rack No"><input className={inp} value={form.rack_no || ''} onChange={e => setField('rack_no', e.target.value)} /></Field>
          <Field label="Total Copies"><input type="number" className={inp} value={form.total_copies || 1} onChange={e => setField('total_copies', Number(e.target.value))} /></Field>
          <Field label="Available Copies"><input type="number" className={inp} value={form.available_copies || 1} onChange={e => setField('available_copies', Number(e.target.value))} /></Field>
          <Field label="Price (Rs.)"><input type="number" className={inp} value={form.price || 0} onChange={e => setField('price', Number(e.target.value))} /></Field>
        </div>
        <Field label="Description">
          <textarea rows={3} className={inp} value={form.description || ''} onChange={e => setField('description', e.target.value)} />
        </Field>
        <ToggleRow checked={!!form.is_active} onChange={v => setField('is_active', v)}
          title="Active" sub="This book shows up in the catalogue" />
      </div>
    );
    if (tab === 'issues') return (
      <div className="space-y-4">
        <GroupLabel emoji="📤">Who is borrowing which book?</GroupLabel>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Book" required>
            <SearchableSelect className={inp} value={form.book || 0} onChange={(val) => setField('book', Number(val))}
              options={[{ value: 0, label: 'Select' }, ...books.filter(b => b.is_active).map(b => ({ value: b.id, label: `${b.title} (${b.code})` }))]} placeholder="Select book..." />
          </Field>
          <Field label="Student" required>
            <SearchableSelect className={inp} value={form.student || 0} onChange={(val) => { setField('student', Number(val)); setField('employee', 0); }}
              options={[{ value: 0, label: 'None' }, ...allStudents.map(s => ({ value: s.id, label: `${s.full_name} (${s.admission_no})` }))]} placeholder="Select student..." />
          </Field>
          <Field label="Employee">
            <SearchableSelect className={inp} value={form.employee || 0} onChange={(val) => { setField('employee', Number(val)); setField('student', 0); }}
              options={[{ value: 0, label: 'None' }, ...allEmployees.map(e => ({ value: e.id, label: e.full_name || '' }))]} placeholder="Select employee..." />
          </Field>
          <NepaliDateField label="Issue Date" value={form.issue_date || ''} onChange={v => setField('issue_date', v)} />
          <NepaliDateField label="Due Date" value={form.due_date || ''} onChange={v => setField('due_date', v)} />
        </div>
      </div>
    );
  };

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={theme} emoji="📚" title="Library"
        subtitle="Books, authors, publishers and issue/return — one happy place 💙"
        badge={{ emoji: tabMeta.emoji, value: loading ? '—' : activeCount, label: tabMeta.label }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={theme} emoji="🏢" label="Publishers" value={loading ? '—' : publishers.length} tint="bg-sky-400" />
        <StatCard dense theme={theme} emoji="✍️" label="Authors" value={loading ? '—' : authors.length} tint="bg-indigo-400" />
        <StatCard dense theme={theme} emoji="📚" label="Book Titles" value={loading ? '—' : books.length} tint="bg-violet-400" />
        <StatCard dense theme={theme} emoji="📦" label="Total Copies" value={loading ? '—' : totalCopies} tint="bg-emerald-400" hint={`${totalAvailable} available`} />
        <StatCard dense theme={theme} emoji="📤" label="Out on Loan" value={loading ? '—' : onLoan} tint="bg-amber-400" />
      </div>

      <TabCards dense theme={theme} cols="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
        tabs={TABS.map(t => ({ ...t, count: counts[t.key] }))}
        active={tab} onChange={k => setTab(k as Tab)} />

      <div className="animate-fadeIn space-y-3">
        <SectionTitle emoji={tabMeta.emoji} title={tabMeta.label}
          sub={`${activeCount} ${activeCount === 1 ? 'record' : 'records'} on file`}
          right={
            <div className="flex items-center gap-2">
              <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-500 to-indigo-500 text-white flex items-center justify-center shadow-md shadow-sky-200/50 shrink-0">
                {tabIcon(tab)}
              </span>
              <AddButton theme={theme} onClick={openCreate} label={`Add ${getTabTitle()}`} />
            </div>
          } />

        {renderTable()}
      </div>

      {showModal && (
        <Modal wide={tab === 'books' || tab === 'issues'} theme={theme}
          emoji={editing ? '✏️' : '✨'}
          title={editing ? `Edit ${getTabTitle()}` : `Add New ${getTabTitle()}`}
          subtitle={`${tabMeta.emoji} ${tabMeta.desc}`}
          onClose={() => setShowModal(false)}
          footer={<ModalFooter theme={theme} onCancel={() => setShowModal(false)} onSubmit={handleSubmit} submitLabel={editing ? 'Save Changes' : 'Create'} />}>
          {renderForm()}
        </Modal>
      )}

      {returnFine && (
        <Modal theme={theme} emoji="✅" title="Return Book"
          subtitle="Confirm the return and record any fine"
          onClose={() => setReturnFine(null)}
          footer={<ModalFooter theme={theme} onCancel={() => setReturnFine(null)} onSubmit={() => handleReturn(returnFine.issueId)} submitLabel="Confirm Return" />}>
          <Field label="Fine Amount (Rs.)" hint="Leave 0 if there is nothing to collect.">
            <input type="number" min={0} className={inp} value={returnFine.fine} onChange={e => setReturnFine({ ...returnFine, fine: Number(e.target.value) })} />
          </Field>
        </Modal>
      )}

      <DeleteConfirmModal open={!!confirmDelete} name={confirmDelete?.name || ''} label="item" onConfirm={handleDelete} onCancel={() => setConfirmDelete(null)} />

      {toastMsg && (
        <div className={`fixed bottom-6 right-6 px-5 py-3 rounded-2xl shadow-lg text-sm font-medium animate-slideUp z-[100] ${toastMsg.type === 'success' ? 'bg-sky-50 text-[#075985] border border-sky-200' : 'bg-rose-50 text-rose-700 border border-rose-200' }`}>
          {toastMsg.message}
        </div>
      )}
    </div>
  );
}
