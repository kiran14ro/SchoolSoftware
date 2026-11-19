import { useEffect, useState } from 'react';
import { libraryApi } from '../../api';
import type { BookCopy, Book, LibraryLocation, LibraryRack, LibraryShelf } from '../../types';
import toast from 'react-hot-toast';
import DeleteConfirmModal from '../../components/DeleteConfirmModal';
import NepaliDateField from '../../components/NepaliDateField';
import { adToBs, formatBsDisplayShort } from '../../utils/nepaliDate';
import { Field, GroupLabel, RowActions, ToggleRow } from '../../components/CuteUI';
import {
  ChalkAddButton, ChalkChips, ChalkCard, ChalkEmpty, ChalkHeader, ChalkLoading,
  ChalkModal, ChalkModalFooter, ChalkPager, ChalkPill, ChalkSearch, ChalkStat,
  ChalkTable, ChalkTitle, chalkBtn, chalkBtnSolid, chalkInp as inp, chalkRow,
  chalkTd, chalkTh, chalkTileSm,
} from '../../components/ChalkUI';

/** Status chips, keyed by the value the API sends. */
const STATUS_TONE: Record<string, { tone: string; emoji: string }> = {
  available: { tone: 'emerald', emoji: '✅' },
  issued: { tone: 'amber', emoji: '📤' },
  overdue: { tone: 'rose', emoji: '⏰' },
  lost: { tone: 'slate', emoji: '❓' },
  damaged: { tone: 'rose', emoji: '💥' },
  reserved: { tone: 'violet', emoji: '🔖' },
};

const CONDITION_TONE: Record<string, { tone: string; emoji: string }> = {
  new: { tone: 'emerald', emoji: '✨' },
  good: { tone: 'sky', emoji: '👍' },
  fair: { tone: 'amber', emoji: '🙂' },
  poor: { tone: 'amber', emoji: '😐' },
  damaged: { tone: 'rose', emoji: '💔' },
};

const STATUS_FILTERS = [
  { key: 'all', label: '🌈 All Status' },
  { key: 'available', label: '✅ Available' },
  { key: 'issued', label: '📤 Issued' },
  { key: 'overdue', label: '⏰ Overdue' },
  { key: 'lost', label: '❓ Lost' },
  { key: 'damaged', label: '💥 Damaged' },
];
const CONDITION_FILTERS = [
  { key: 'all', label: '🌈 All Conditions' },
  { key: 'new', label: '✨ New' },
  { key: 'good', label: '👍 Good' },
  { key: 'fair', label: '🙂 Fair' },
  { key: 'poor', label: '😐 Poor' },
  { key: 'damaged', label: '💔 Damaged' },
];

/** The two little barcode buttons that hang off a copy row. */
const TOOL_BTN =
  'flex h-8 w-8 items-center justify-center rounded-full border border-dashed transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 active:scale-95';

export default function LibraryCopiesPage() {
  const [copies, setCopies] = useState<BookCopy[]>([]);
  const [copiesCount, setCopiesCount] = useState(0);
  const [books, setBooks] = useState<Book[]>([]);
  const [locations, setLocations] = useState<LibraryLocation[]>([]);
  const [racks, setRacks] = useState<LibraryRack[]>([]);
  const [shelves, setShelves] = useState<LibraryShelf[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiesPage, setCopiesPage] = useState(1);
  const copiesPageSize = 10;
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<BookCopy | null>(null);
  const [form, setForm] = useState<any>({});
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{ id: number; name: string } | null>(null);

  const [filterBook, setFilterBook] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterCondition, setFilterCondition] = useState('all');
  const [filterLocation, setFilterLocation] = useState('all');
  const [search, setSearch] = useState('');

  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkForm, setBulkForm] = useState({ book: 0, quantity: 1, prefix: '' });
  const [generating, setGenerating] = useState(false);

  const fetchCopies = (pageNum: number) => {
    setLoading(true);
    const params: Record<string, any> = { page: pageNum, page_size: copiesPageSize };
    if (filterBook !== 'all') params.book = Number(filterBook);
    if (filterStatus !== 'all') params.status = filterStatus;
    if (filterCondition !== 'all') params.condition = filterCondition;
    if (filterLocation !== 'all') params.location = Number(filterLocation);
    if (search) params.search = search;
    libraryApi.bookCopies.list(params)
      .then(res => { setCopies(res.data.results || []); setCopiesCount(res.data.count || 0); })
      .catch(() => toast.error('Failed to load copies'))
      .finally(() => setLoading(false));
  };

  const fetchReferences = () => {
    Promise.allSettled([
      libraryApi.books.list({ page_size: 500 }),
      libraryApi.locations.list({ page_size: 200 }),
      libraryApi.racks.list({ page_size: 500 }),
      libraryApi.shelves.list({ page_size: 1000 }),
    ]).then(([bookRes, locRes, rackRes, shelfRes]) => {
      if (bookRes.status === 'fulfilled') setBooks(bookRes.value.data.results || []);
      if (locRes.status === 'fulfilled') setLocations(locRes.value.data.results || []);
      if (rackRes.status === 'fulfilled') setRacks(rackRes.value.data.results || []);
      if (shelfRes.status === 'fulfilled') setShelves(shelfRes.value.data.results || []);
    }).catch(() => {});
  };

  useEffect(() => { fetchReferences(); }, []);

  useEffect(() => {
    setCopiesPage(1);
    fetchCopies(1);
  }, [search, filterBook, filterStatus, filterCondition, filterLocation]);

  const fetchAllForCrud = () => {
    fetchCopies(copiesPage);
    fetchReferences();
  };

  const openCreate = () => {
    setEditing(null);
    setForm({
      book: 0, accession_number: '', barcode: '', purchase_price: 0,
      purchase_date: '', purchase_date_bs: '', condition: 'good', status: 'available',
      location: null, rack: null, shelf: null, acquisition_type: 'purchase',
      notes: '', is_active: true,
    });
    setShowModal(true);
  };

  const openEdit = (item: BookCopy) => {
    setEditing(item);
    setForm({
      book: item.book, accession_number: item.accession_number, barcode: item.barcode,
      purchase_price: item.purchase_price || 0, purchase_date: item.purchase_date || '',
      purchase_date_bs: item.purchase_date ? adToBs(item.purchase_date) : '',
      condition: item.condition || 'good', status: item.status || 'available',
      location: item.location, rack: item.rack, shelf: item.shelf,
      acquisition_type: item.acquisition_type || 'purchase',
      notes: item.notes || '', is_active: item.is_active,
    });
    setShowModal(true);
  };

  const handleSubmit = async () => {
    if (!form.book) { toast.error('Book is required'); return; }
    setSaving(true);
    try {
      const payload = {
        ...form,
        book: Number(form.book),
        location: form.location ? Number(form.location) : null,
        rack: form.rack ? Number(form.rack) : null,
        shelf: form.shelf ? Number(form.shelf) : null,
        purchase_price: Number(form.purchase_price) || 0,
      };
      if (editing) {
        await libraryApi.bookCopies.update(editing.id, payload);
        toast.success('Copy updated');
      } else {
        await libraryApi.bookCopies.create(payload);
        toast.success('Copy created');
      }
      setShowModal(false);
      fetchAllForCrud();
    } catch (err: any) {
      const msg = err?.response?.data ? Object.values(err.response.data).flat().join(', ') : 'Failed to save';
      toast.error(msg);
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    try {
      await libraryApi.bookCopies.delete(confirmDelete.id);
      toast.success('Copy deleted');
      fetchAllForCrud();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to delete');
    }
    setConfirmDelete(null);
  };

  const generateBarcode = async (copyId?: number) => {
    try {
      if (copyId) {
        await libraryApi.bookCopies.update(copyId, {});
        toast.success('Barcode generated');
      }
      fetchAllForCrud();
    } catch { toast.error('Failed to generate barcode'); }
  };

  const handleBulkGenerate = async () => {
    if (!bulkForm.book) { toast.error('Select a book'); return; }
    if (bulkForm.quantity < 1) { toast.error('Quantity must be at least 1'); return; }
    setGenerating(true);
    try {
      for (let i = 0; i < bulkForm.quantity; i++) {
        await libraryApi.bookCopies.create({
          book: bulkForm.book,
          accession_number: bulkForm.prefix ? `${bulkForm.prefix}-${String(i + 1).padStart(3, '0')}` : '',
          barcode: '',
          condition: 'new',
          status: 'available',
          acquisition_type: 'purchase',
          is_active: true,
        });
      }
      toast.success(`${bulkForm.quantity} copies generated`);
      setShowBulkModal(false);
      fetchAllForCrud();
    } catch (err: any) {
      const msg = err?.response?.data ? Object.values(err.response.data).flat().join(', ') : 'Failed to generate copies';
      toast.error(msg);
    } finally { setGenerating(false); }
  };

  const printBarcodeLabel = (copy: BookCopy) => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    printWindow.document.write(`
      <html><head><title>Barcode Label - ${copy.accession_number}</title>
      <style>body{font-family:Arial,sans-serif;padding:20px;text-align:center;}
      .label{border:1px solid #333;padding:10px;margin:10px auto;max-width:300px;}
      .barcode{font-family:monospace;font-size:16px;margin:5px 0;}
      .title{font-size:11px;font-weight:bold;margin-bottom:4px;}
      .info{font-size:10px;color:#555;}</style></head><body>
      <div class="label"><div class="title">${copy.book_title || 'Book'}</div>
      <div class="barcode">${copy.barcode || copy.accession_number || 'N/A'}</div>
      <div class="info">Accession: ${copy.accession_number || 'N/A'}</div>
      <div class="info">Condition: ${copy.condition || 'N/A'}</div></div>
      <script>window.onload=function(){window.print();};</script></body></html>
    `);
    printWindow.document.close();
  };

  const getLocationName = (id: number | null) => {
    if (!id) return '-';
    return locations.find(l => l.id === id)?.name || '-';
  };

  const getRackName = (id: number | null) => {
    if (!id) return '-';
    return racks.find(r => r.id === id)?.code || '-';
  };

  const getShelfName = (id: number | null) => {
    if (!id) return '-';
    return shelves.find(s => s.id === id)?.code || '-';
  };

  const filtered = copies.filter(c => {
    const matchSearch = !search ||
      (c.accession_number || '').toLowerCase().includes(search.toLowerCase()) ||
      (c.barcode || '').toLowerCase().includes(search.toLowerCase()) ||
      (c.book_title || '').toLowerCase().includes(search.toLowerCase());
    const matchBook = filterBook === 'all' || c.book === Number(filterBook);
    const matchStatus = filterStatus === 'all' || c.status === filterStatus;
    const matchCondition = filterCondition === 'all' || c.condition === filterCondition;
    const matchLocation = filterLocation === 'all' || c.location === Number(filterLocation);
    return matchSearch && matchBook && matchStatus && matchCondition && matchLocation;
  });

  const statusCounts = {
    available: copies.filter(c => c.status === 'available').length,
    issued: copies.filter(c => c.status === 'issued').length,
    overdue: copies.filter(c => c.status === 'overdue').length,
    lost: copies.filter(c => c.status === 'lost').length,
    damaged: copies.filter(c => c.status === 'damaged').length,
  };

  const filteredRacks = form.location ? racks.filter(r => r.location === Number(form.location)) : racks;
  const filteredShelves = form.rack ? shelves.filter(s => s.rack === Number(form.rack)) : [];

  const goToPage = (p: number) => {
    setCopiesPage(p);
    fetchCopies(p);
  };

  return (
    <div className="chalk-canvas animate-fadeIn space-y-4 p-4 sm:p-6">

      {/* --------------------- chalk header --------------------- */}
      <ChalkHeader dense emoji="📄" title="Book Copies"
        subtitle="Accession records, barcodes and shelf spots"
        badge={{ emoji: '📦', value: loading ? '—' : copies.length, label: 'Copies' }} />

      {/* --------------------- pastel stats --------------------- */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <ChalkStat dense emoji="✅" label="Available" value={loading ? '—' : statusCounts.available} tint="bg-emerald-400" hint="on the shelf" />
        <ChalkStat dense emoji="📤" label="Issued" value={loading ? '—' : statusCounts.issued} tint="bg-amber-400" hint="with a reader" />
        <ChalkStat dense emoji="⏰" label="Overdue" value={loading ? '—' : statusCounts.overdue} tint="bg-rose-400" hint="past the due date" />
        <ChalkStat dense emoji="❓" label="Lost" value={loading ? '—' : statusCounts.lost} tint="bg-slate-400" hint="not found" />
        <ChalkStat dense emoji="💥" label="Damaged" value={loading ? '—' : statusCounts.damaged} tint="bg-orange-400" hint="needs repair" />
      </div>

      {/* --------------------- filters --------------------- */}
      <ChalkCard className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="min-w-[220px] flex-1">
            <ChalkSearch value={search} onChange={setSearch} placeholder="Accession #, barcode or title…" />
          </div>
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            <select value={filterBook} onChange={e => setFilterBook(e.target.value)}
              className={`${inp} w-auto min-w-[140px] flex-1 sm:flex-none`}>
              <option value="all">📚 All Books</option>
              {books.map(b => <option key={b.id} value={b.id}>{b.title}</option>)}
            </select>
            <select value={filterLocation} onChange={e => setFilterLocation(e.target.value)}
              className={`${inp} w-auto min-w-[140px] flex-1 sm:flex-none`}>
              <option value="all">🗺️ All Locations</option>
              {locations.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="space-y-1.5">
            <GroupLabel emoji="🎯">Status</GroupLabel>
            <ChalkChips value={filterStatus} onChange={setFilterStatus}
              items={STATUS_FILTERS.map(s => ({ key: s.key, label: s.label, count: s.key === 'all' ? copies.length : (statusCounts as any)[s.key] }))} />
          </div>
          <div className="space-y-1.5">
            <GroupLabel emoji="🧪">Condition</GroupLabel>
            <ChalkChips value={filterCondition} onChange={setFilterCondition}
              items={CONDITION_FILTERS.map(s => ({ key: s.key, label: s.label, count: s.key === 'all' ? copies.length : copies.filter(c => c.condition === s.key).length }))} />
          </div>
        </div>
      </ChalkCard>

      {/* --------------------- copy register --------------------- */}
      <ChalkCard>
        <ChalkTitle emoji="📦" title="Copy Register" sub={`${copiesCount} ${copiesCount === 1 ? 'copy' : 'copies'} on record`}
          right={
            <div className="flex items-center gap-2">
              <button onClick={() => setShowBulkModal(true)} className={chalkBtn}>
                🧪 Bulk Generate
              </button>
              <ChalkAddButton onClick={openCreate} label="Add Copy" />
            </div>
          } />

        <div className="mt-3">
          {loading ? (
            <ChalkLoading label="Loading copies…" sub="Counting every spine on the shelf" />
          ) : filtered.length === 0 ? (
            <ChalkEmpty emoji="📦" title="No copies found"
              hint="Add your first book copy to get started."
              actionLabel="Add Copy" onAction={openCreate} />
          ) : (
            <ChalkTable>
              <table className="w-full text-sm">
                <thead className="bg-[#f3f0fe]">
                  <tr>
                    <th className={chalkTh}>Accession #</th>
                    <th className={`${chalkTh} hidden xl:table-cell`}>Barcode</th>
                    <th className={chalkTh}>Book Title</th>
                    <th className={chalkTh}>Status</th>
                    <th className={`${chalkTh} hidden lg:table-cell`}>Condition</th>
                    <th className={`${chalkTh} hidden md:table-cell`}>Location</th>
                    <th className={`${chalkTh} hidden 2xl:table-cell`}>Rack / Shelf</th>
                    <th className={`${chalkTh} hidden lg:table-cell`}>Purchase Date</th>
                    <th className={`${chalkTh} text-right`} />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(c => {
                    const st = STATUS_TONE[c.status || 'available'] || STATUS_TONE.available;
                    const cd = CONDITION_TONE[c.condition || 'good'] || CONDITION_TONE.good;
                    return (
                      <tr key={c.id} className={chalkRow}>
                        <td className={chalkTd}>
                          <span className="rounded-lg border border-dashed border-violet-200 bg-violet-50/70 px-2 py-0.5 font-mono text-[11px] font-bold text-violet-700">
                            {c.accession_number || '—'}
                          </span>
                        </td>
                        <td className={`${chalkTd} hidden font-mono text-slate-400 xl:table-cell`}>{c.barcode || '—'}</td>
                        <td className={chalkTd}>
                          <div className="flex items-center gap-2.5">
                            <span className={`${chalkTileSm} h-8 w-8 bg-gradient-to-br from-sky-100 to-violet-100 text-sm`}>📕</span>
                            <span className="max-w-[200px] truncate font-bold text-slate-700">{c.book_title || '—'}</span>
                          </div>
                        </td>
                        <td className={chalkTd}>
                          <ChalkPill tone={st.tone} emoji={st.emoji}>{c.status || 'available'}</ChalkPill>
                        </td>
                        <td className={`${chalkTd} hidden capitalize lg:table-cell`}>
                          <ChalkPill tone={cd.tone} emoji={cd.emoji}>{c.condition || 'good'}</ChalkPill>
                        </td>
                        <td className={`${chalkTd} hidden text-slate-500 md:table-cell`}>{getLocationName(c.location)}</td>
                        <td className={`${chalkTd} hidden text-slate-500 2xl:table-cell`}>
                          {getRackName(c.rack)} / {getShelfName(c.shelf)}
                        </td>
                        <td className={`${chalkTd} hidden text-slate-400 lg:table-cell`}>
                          {formatBsDisplayShort(adToBs(c.purchase_date)) || c.purchase_date || '—'}
                        </td>
                        <td className={`${chalkTd} text-right`}>
                          <RowActions
                            extra={
                              <>
                                <button onClick={() => generateBarcode(c.id)} title="Generate Barcode" aria-label="Generate Barcode"
                                  className={`${TOOL_BTN} border-teal-200 bg-teal-50/80 text-teal-600 hover:-translate-y-0.5 hover:bg-teal-50`}>
                                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M3.75 4.875c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5A1.125 1.125 0 0 1 3.75 9.375v-4.5ZM3.75 14.625c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5a1.125 1.125 0 0 1-1.125-1.125v-4.5ZM13.5 4.875c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5a1.125 1.125 0 0 1-1.125-1.125v-4.5ZM13.5 14.625c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5a1.125 1.125 0 0 1-1.125-1.125v-4.5ZM7.5 4.875c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5A1.125 1.125 0 0 1 6.375 9.375v-4.5ZM7.5 14.625c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5a1.125 1.125 0 0 1-1.125-1.125v-4.5Z" /></svg>
                                </button>
                                <button onClick={() => printBarcodeLabel(c)} title="Print Label" aria-label="Print Label"
                                  className={`${TOOL_BTN} border-violet-200 bg-violet-50/80 text-violet-600 hover:-translate-y-0.5 hover:bg-violet-50`}>
                                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M6.72 13.829c-.24.03-.48.062-.72.096m.72-.096a42.415 42.415 0 0 1 10.56 0m-10.56 0L6.34 18m10.94-4.171c.24.03.48.062.72.096m-.72-.096L17.66 18m0 0 .229 2.523a1.125 1.125 0 0 1-1.12 1.227H7.231c-.662 0-1.18-.568-1.12-1.227L6.34 18m11.318 0h1.091A2.25 2.25 0 0 0 21 15.75V9.456c0-1.081-.768-2.015-1.837-2.175a48.055 48.055 0 0 0-1.913-.247M6.34 18H5.25A2.25 2.25 0 0 1 3 15.75V9.456c0-1.081.768-2.015 1.837-2.175a48.041 48.041 0 0 1 1.913-.247m10.5 0a48.536 48.536 0 0 0-10.5 0m10.5 0V3.375c0-.621-.504-1.125-1.125-1.125h-8.25c-.621 0-1.125.504-1.125 1.125v3.659M18 10.5h.008v.008H18V10.5Zm-3 0h.008v.008H15V10.5Z" /></svg>
                                </button>
                              </>
                            }
                            onEdit={() => openEdit(c)}
                            onDelete={() => setConfirmDelete({ id: c.id, name: c.accession_number || `Copy #${c.id}` })} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </ChalkTable>
          )}
        </div>
      </ChalkCard>

      {/* --------------------- pagination --------------------- */}
      <ChalkPager page={copiesPage} pageSize={copiesPageSize} total={copiesCount} onPage={goToPage} unit="copies" />

      {/* --------------------- create / edit --------------------- */}
      {showModal && (
        <ChalkModal wide emoji={editing ? '✏️' : '✨'}
          title={editing ? 'Edit Book Copy' : 'Add New Book Copy'}
          subtitle="Accession, condition and shelf details"
          onClose={() => setShowModal(false)}
          footer={<ChalkModalFooter onCancel={() => setShowModal(false)} onSubmit={handleSubmit} saving={saving}
            submitLabel={editing ? '💾 Update Copy' : '✨ Create Copy'} />}>
          <div className="space-y-4">
            <div className="rounded-[1.4rem] border border-dashed border-violet-200 bg-violet-50/40 p-4">
              <GroupLabel emoji="📕">Which book is this copy of?</GroupLabel>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Field label="Book" required>
                    <select value={form.book || ''} onChange={e => setForm({ ...form, book: Number(e.target.value) })} className={inp}>
                      <option value="">Select Book</option>
                      {books.map(b => <option key={b.id} value={b.id}>{b.title} ({b.code || b.isbn})</option>)}
                    </select>
                  </Field>
                </div>
                <Field label="Accession Number" hint="Auto-generated if empty">
                  <input type="text" value={form.accession_number || ''} onChange={e => setForm({ ...form, accession_number: e.target.value })} className={inp} />
                </Field>
                <Field label="Barcode" hint="Auto-generated if empty">
                  <input type="text" value={form.barcode || ''} onChange={e => setForm({ ...form, barcode: e.target.value })} className={inp} />
                </Field>
                <Field label="Status">
                  <select value={form.status || 'available'} onChange={e => setForm({ ...form, status: e.target.value })} className={inp}>
                    <option value="available">Available</option>
                    <option value="issued">Issued</option>
                    <option value="overdue">Overdue</option>
                    <option value="lost">Lost</option>
                    <option value="damaged">Damaged</option>
                  </select>
                </Field>
                <Field label="Condition">
                  <select value={form.condition || 'good'} onChange={e => setForm({ ...form, condition: e.target.value })} className={inp}>
                    <option value="new">New</option>
                    <option value="good">Good</option>
                    <option value="fair">Fair</option>
                    <option value="poor">Poor</option>
                    <option value="damaged">Damaged</option>
                  </select>
                </Field>
                <Field label="Purchase Price (Rs.)">
                  <input type="number" value={form.purchase_price || 0} min={0} onChange={e => setForm({ ...form, purchase_price: Number(e.target.value) })} className={inp} />
                </Field>
                <Field label="Purchase Date">
                  <NepaliDateField value={form.purchase_date_bs || ''} onChange={v => setForm({ ...form, purchase_date_bs: v })} onAdChange={v => setForm({ ...form, purchase_date: v })} />
                </Field>
                <Field label="Acquisition Type">
                  <select value={form.acquisition_type || 'purchase'} onChange={e => setForm({ ...form, acquisition_type: e.target.value })} className={inp}>
                    <option value="purchase">Purchase</option>
                    <option value="donation">Donation</option>
                    <option value="transfer">Transfer</option>
                    <option value="other">Other</option>
                  </select>
                </Field>
              </div>
            </div>

            <div className="rounded-[1.4rem] border border-dashed border-sky-200 bg-sky-50/50 p-4">
              <GroupLabel emoji="🗺️">Where does it live?</GroupLabel>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Field label="Location">
                  <select value={form.location || ''} onChange={e => setForm({ ...form, location: e.target.value ? Number(e.target.value) : null, rack: null, shelf: null })} className={inp}>
                    <option value="">None</option>
                    {locations.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
                  </select>
                </Field>
                <Field label="Rack">
                  <select value={form.rack || ''} onChange={e => setForm({ ...form, rack: e.target.value ? Number(e.target.value) : null, shelf: null })} className={`${inp} ${!form.location ? 'cursor-not-allowed bg-slate-100 text-slate-400' : ''}`} disabled={!form.location}>
                    <option value="">None</option>
                    {filteredRacks.map(r => <option key={r.id} value={r.id}>{r.code} {r.label ? `- ${r.label}` : ''}</option>)}
                  </select>
                </Field>
                <Field label="Shelf">
                  <select value={form.shelf || ''} onChange={e => setForm({ ...form, shelf: e.target.value ? Number(e.target.value) : null })} className={`${inp} ${!form.rack ? 'cursor-not-allowed bg-slate-100 text-slate-400' : ''}`} disabled={!form.rack}>
                    <option value="">None</option>
                    {filteredShelves.map(s => <option key={s.id} value={s.id}>{s.code} {s.label ? `- ${s.label}` : ''}</option>)}
                  </select>
                </Field>
              </div>
            </div>

            <div className="rounded-[1.4rem] border border-dashed border-amber-200 bg-amber-50/50 p-4">
              <Field label="Notes">
                <textarea value={form.notes || ''} onChange={e => setForm({ ...form, notes: e.target.value })} rows={2} className={`${inp} resize-none`} placeholder="Optional notes" />
              </Field>
              <div className="mt-3">
                <ToggleRow checked={form.is_active ?? true} onChange={v => setForm({ ...form, is_active: v })} title="Active" sub="Retired copies stay visible but flagged" />
              </div>
            </div>
          </div>
        </ChalkModal>
      )}

      {/* --------------------- bulk generate --------------------- */}
      {showBulkModal && (
        <ChalkModal emoji="🧪" title="Bulk Generate Copies"
          subtitle="Spin up several copies at once"
          onClose={() => setShowBulkModal(false)}
          footer={
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button onClick={() => setShowBulkModal(false)} className={chalkBtn}>Cancel</button>
              <button onClick={handleBulkGenerate} disabled={generating} className={chalkBtnSolid}>
                {generating ? 'Generating…' : `✨ Generate ${bulkForm.quantity} Copies`}
              </button>
            </div>
          }>
          <div className="rounded-[1.4rem] border border-dashed border-violet-200 bg-violet-50/40 p-4">
            <div className="space-y-3">
              <Field label="Book" required>
                <select value={bulkForm.book || ''} onChange={e => setBulkForm({ ...bulkForm, book: Number(e.target.value) })} className={inp}>
                  <option value="">Select Book</option>
                  {books.map(b => <option key={b.id} value={b.id}>{b.title} ({b.code || b.isbn})</option>)}
                </select>
              </Field>
              <Field label="Quantity">
                <input type="number" value={bulkForm.quantity} min={1} max={100} onChange={e => setBulkForm({ ...bulkForm, quantity: Number(e.target.value) })} className={inp} />
              </Field>
              <Field label="Accession Prefix" hint="Optional — generates PREFIX-001, PREFIX-002, …">
                <input type="text" value={bulkForm.prefix} onChange={e => setBulkForm({ ...bulkForm, prefix: e.target.value.toUpperCase().replace(/\s+/g, '-') })} className={inp} placeholder="Leave blank to auto-generate" />
              </Field>
              <p className="rounded-2xl border border-dashed border-sky-200 bg-sky-50/60 px-3 py-2 text-[10px] text-slate-500">
                ℹ️ Each copy is created with <b className="text-emerald-600">new</b> condition and{' '}
                <b className="text-emerald-600">available</b> status. Barcodes and accession numbers are
                auto-generated.
              </p>
            </div>
          </div>
        </ChalkModal>
      )}

      <DeleteConfirmModal open={!!confirmDelete} name={confirmDelete?.name || ''} label="book copy" onConfirm={handleDelete} onCancel={() => setConfirmDelete(null)} />
    </div>
  );
}
