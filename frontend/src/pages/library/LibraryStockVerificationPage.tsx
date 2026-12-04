import { useEffect, useState, useRef, useCallback } from 'react';
import toast from 'react-hot-toast';
import { libraryApi } from '../../api';
import type {
  LibraryStockVerification,
  LibraryStockItem,
  LibraryLocation,
  LibraryCategory,
  BookCopy,
} from '../../types';
import DeleteConfirmModal from '../../components/DeleteConfirmModal';
import {
  THEMES, type Theme, themeInputCls, PageHeader, StatCard, Panel, SectionTitle,
  Th, Tr, LoadingState, EmptyState, Badge, AddButton, Field, Modal, ModalFooter,
  ACTION_EDIT, ACTION_DELETE,
} from '../../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

type View = 'list' | 'detail';

const STATUS_TONES: Record<string, 'slate' | 'amber' | 'sky' | 'emerald' | 'rose'> = {
  draft: 'slate',
  in_progress: 'amber',
  completed: 'sky',
  approved: 'emerald',
  rejected: 'rose',
};

const STATUS_STYLES: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-600 ring-gray-200',
  in_progress: 'bg-amber-50 text-amber-700 ring-amber-200',
  completed: 'bg-sky-50 text-[#075985] ring-sky-200',
  approved: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  rejected: 'bg-rose-50 text-rose-700 ring-rose-200',
};

const SCAN_STATUS_OPTIONS = [
  { value: 'found', label: 'Found', color: 'bg-emerald-500' },
  { value: 'missing', label: 'Missing', color: 'bg-rose-500' },
  { value: 'extra', label: 'Extra', color: 'bg-amber-500' },
  { value: 'damaged', label: 'Damaged', color: 'bg-orange-500' },
] as const;

const SCANNED_TONES: Record<string, 'emerald' | 'rose' | 'amber' | 'slate'> = {
  found: 'emerald',
  missing: 'rose',
  extra: 'amber',
  damaged: 'amber',
};

export default function LibraryStockVerificationPage() {
  const [view, setView] = useState<View>('list');
  const [verifications, setVerifications] = useState<LibraryStockVerification[]>([]);
  const [verifPage, setVerifPage] = useState(1);
  const [verifTotal, setVerifTotal] = useState(0);
  const verifPageSize = 10;
  const [locations, setLocations] = useState<LibraryLocation[]>([]);
  const [categories, setCategories] = useState<LibraryCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<LibraryStockVerification | null>(null);
  const [items, setItems] = useState<LibraryStockItem[]>([]);
  const [itemsLoading, setItemsLoading] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({ title: '', location: '', category: '' });
  const [saving, setSaving] = useState(false);
  const [scanInput, setScanInput] = useState('');
  const [scanStatus, setScanStatus] = useState<string>('found');
  const [scanNotes, setScanNotes] = useState('');
  const [scanning, setScanning] = useState(false);
  const scanRef = useRef<HTMLInputElement>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ type: string; id: number; name: string } | null>(null);

  const fetchVerifications = useCallback(async (pageNum: number = 1) => {
    try {
      const res = await libraryApi.stockVerifications.list({ page: pageNum, page_size: verifPageSize });
      setVerifications(res.data.results || []);
      setVerifTotal(res.data.count || 0);
      setVerifPage(pageNum);
    } catch {
      toast.error('Failed to load verifications');
    }
  }, []);

  const fetchDropdowns = useCallback(async () => {
    try {
      const [locRes, catRes] = await Promise.all([
        libraryApi.locations.list(),
        libraryApi.categories.list(),
      ]);
      setLocations(locRes.data.results || []);
      setCategories(catRes.data.results || []);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    Promise.all([fetchVerifications(), fetchDropdowns()]).finally(() => setLoading(false));
  }, [fetchVerifications, fetchDropdowns]);

  const loadItems = async (verificationId: number) => {
    setItemsLoading(true);
    try {
      // Items are embedded in the verification detail. `stockItems` used to
      // point at /stock-verifications/, so this loaded verification rows
      // into the item table instead of the scanned copies.
      const res = await libraryApi.stockVerifications.get(verificationId);
      const rows: LibraryStockItem[] = (res.data as any).items || [];
      setItems(rows);
      if (res.data) setSelected((prev) => prev && prev.id === verificationId ? { ...prev, ...res.data } : prev);
      return rows;
    } catch {
      toast.error('Failed to load items');
      return [];
    } finally {
      setItemsLoading(false);
    }
  };

  const openDetail = async (v: LibraryStockVerification) => {
    setSelected(v);
    setView('detail');
    await loadItems(v.id);
  };

  const createVerification = async () => {
    if (!createForm.title.trim()) {
      toast.error('Title is required');
      return;
    }
    setSaving(true);
    try {
      await libraryApi.stockVerifications.create({
        title: createForm.title,
        location: createForm.location ? Number(createForm.location) : null,
        category: createForm.category ? Number(createForm.category) : null,
      } as any);
      toast.success('Verification created');
      setShowCreate(false);
      setCreateForm({ title: '', location: '', category: '' });
      fetchVerifications(1);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to create');
    } finally {
      setSaving(false);
    }
  };

  const startVerification = async (id: number) => {
    try {
      await libraryApi.startStockVerification(id);
      toast.success('Verification started');
      fetchVerifications(1);
      if (selected?.id === id) {
        setSelected({ ...selected!, status: 'in_progress' });
        loadItems(id);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to start');
    }
  };

  const scanItem = async () => {
    if (!selected || !scanInput.trim()) return;
    setScanning(true);
    try {
      const scanRes = await libraryApi.scanBook(scanInput.trim());
      const copy: BookCopy = scanRes.data;
      await libraryApi.scanStockItem(selected.id, {
        barcode: (copy as any).barcode || '',
        accession_number: (copy as any).accession_number || '',
        scanned_status: scanStatus,
        notes: scanNotes,
      });
      toast.success(`Marked as ${scanStatus}`);
      setScanInput('');
      setScanNotes('');
      await loadItems(selected.id);
      fetchVerifications(verifPage);
      scanRef.current?.focus();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Scan failed – copy not found');
    } finally {
      setScanning(false);
    }
  };

  const completeVerification = async () => {
    if (!selected) return;
    try {
      await libraryApi.completeStockVerification(selected.id);
      toast.success('Verification completed');
      fetchVerifications(1);
      setSelected({ ...selected, status: 'completed' });
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to complete');
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    try {
      if (confirmDelete.type === 'verification') {
        await libraryApi.stockVerifications.delete(confirmDelete.id);
      }
      toast.success(`${confirmDelete.type === 'verification' ? 'Verification' : 'Item'} deleted`);
      if (confirmDelete.type === 'verification') {
        fetchVerifications(verifPage);
      } else if (selected?.id === confirmDelete.id) {
        loadItems(selected.id);
      }
    } catch {
      toast.error('Failed to delete');
    } finally {
      setConfirmDelete(null);
    }
  };

  const expected = items.filter((i) => i.expected_status === 'available').length;
  const found = items.filter((i) => i.scanned_status === 'found').length;
  const missing = items.filter((i) => i.scanned_status === 'missing').length;
  const extra = items.filter((i) => i.scanned_status === 'extra').length;
  const damaged = items.filter((i) => i.scanned_status === 'damaged').length;

  return (
    <div className="animate-fadeIn space-y-3.5">
      {/* ==================== HEADER ==================== */}
      <PageHeader dense theme={theme} emoji="🧮" title="Stock Verification"
        subtitle="Manage physical stock counts and clear up every discrepancy 💙"
        decor={['📦', '✨', '💫']}
        badge={{ emoji: '🗂️', value: loading ? '—' : verifTotal, label: 'Verifications' }} />

      {/* ==================== STATS ==================== */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={theme} emoji="📋" label="Expected" value={expected} tint="bg-sky-400" />
        <StatCard dense theme={theme} emoji="✅" label="Found" value={found} tint="bg-emerald-400" />
        <StatCard dense theme={theme} emoji="❌" label="Missing" value={missing} tint="bg-rose-400" />
        <StatCard dense theme={theme} emoji="➕" label="Extra" value={extra} tint="bg-amber-400" />
        <StatCard dense theme={theme} emoji="💔" label="Damaged" value={damaged} tint="bg-violet-400" />
      </div>

      {view === 'list' ? (
        /* ==================== LIST ==================== */
        <div className="space-y-2.5">
          <SectionTitle emoji="🗂️" title="Verifications"
            sub={`Showing ${verifications.length} of ${verifTotal} verifications`}
            right={<AddButton theme={theme} onClick={() => setShowCreate(true)} label="New Verification" />} />

          <Panel>
            {loading ? (
              <LoadingState theme={theme} label="Loading verifications…" />
            ) : verifications.length === 0 ? (
              <EmptyState theme={theme} emoji="🧮" title="No verifications found"
                hint="Start your first stock count to compare the shelf against the records."
                actionLabel="Create First Verification" onAction={() => setShowCreate(true)} />
            ) : (
              <div className="overflow-x-auto">
                <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Stock Verification</caption>
                  <thead className="border-b border-slate-100 bg-slate-50/60">
                    <tr>
                      <Th>ID</Th>
                      <Th>Title</Th>
                      <Th>Status</Th>
                      <Th align="right">Expected</Th>
                      <Th align="right">Found</Th>
                      <Th align="right">Missing</Th>
                      <Th align="right">Extra</Th>
                      <Th align="right">Damaged</Th>
                      <Th align="right">Actions</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {verifications.map((v) => (
                      <Tr key={v.id} theme={theme}>
                        <td className="px-3 py-2.5 font-mono text-[11px] text-slate-500">{v.verification_id}</td>
                        <td className="px-3 py-2.5 font-bold text-slate-700">{v.title}</td>
                        <td className="px-3 py-2.5"><Badge tone={STATUS_TONES[v.status] || 'slate'}>{v.status.replace('_', ' ')}</Badge></td>
                        <td className="px-3 py-2.5 text-right text-xs text-slate-600">{v.total_expected}</td>
                        <td className="px-3 py-2.5 text-right"><span className="text-xs font-bold text-emerald-600">{v.total_found}</span></td>
                        <td className="px-3 py-2.5 text-right"><span className="text-xs font-bold text-rose-600">{v.total_missing}</span></td>
                        <td className="px-3 py-2.5 text-right"><span className="text-xs font-bold text-amber-600">{v.total_extra}</span></td>
                        <td className="px-3 py-2.5 text-right"><span className="text-xs font-bold text-orange-600">{v.total_damaged}</span></td>
                        <td className="px-3 py-2.5">
                          <div className="flex justify-end">
                            <button onClick={() => openDetail(v)}
                              className={ACTION_EDIT}>
                              👁️ View
                            </button>
                          </div>
                        </td>
                      </Tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          {verifTotal > verifPageSize && (
            <Panel className="px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-500">
                  📖 Showing <span className="font-bold text-slate-700">{(verifPage - 1) * verifPageSize + 1}</span>
                  {' - '}
                  <span className="font-bold text-slate-700">{Math.min(verifPage * verifPageSize, verifTotal)}</span>
                  {' of '}
                  <span className="font-bold text-slate-700">{verifTotal}</span> verifications
                </p>
                <div className="flex items-center gap-1.5">
                  <button
                    disabled={verifPage <= 1}
                    onClick={() => fetchVerifications(verifPage - 1)}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 hover:bg-sky-50 hover:text-sky-600 disabled:opacity-40 transition-all"
                  >
                    ← Prev
                  </button>
                  {Array.from({ length: Math.min(5, Math.ceil(verifTotal / verifPageSize)) }, (_, i) => {
                    const totalPages = Math.ceil(verifTotal / verifPageSize);
                    let startPage = Math.max(1, verifPage - 2);
                    const pageNum = startPage + i;
                    if (pageNum > totalPages) return null;
                    return (
                      <button key={pageNum} onClick={() => fetchVerifications(pageNum)}
                        className={`w-8 h-8 rounded-xl text-xs font-bold transition-all ${
                          pageNum === verifPage
                            ? `bg-gradient-to-r ${theme.btn} text-white shadow-md ${theme.btnShadow}`
                            : 'bg-white border border-slate-200 text-slate-600 hover:bg-sky-50 hover:text-sky-600'
                        }`}>
                        {pageNum}
                      </button>
                    );
                  })}
                  <button
                    disabled={verifPage >= Math.ceil(verifTotal / verifPageSize)}
                    onClick={() => fetchVerifications(verifPage + 1)}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 hover:bg-sky-50 hover:text-sky-600 disabled:opacity-40 transition-all"
                  >
                    Next →
                  </button>
                </div>
              </div>
            </Panel>
          )}
        </div>
      ) : selected && (
        /* ==================== DETAIL ==================== */
        <div className="animate-fadeIn space-y-3.5">
          <SectionTitle emoji="🔍" title={selected.title}
            sub={`${selected.verification_id} · ${selected.status.replace('_', ' ')}`}
            right={
              <div className="flex items-center gap-2">
                <button onClick={() => { setView('list'); setSelected(null); }}
                  className="px-3.5 py-2.5 bg-white/80 backdrop-blur-md border border-slate-100 text-slate-600 hover:bg-slate-50 text-xs font-bold rounded-2xl transition-all">
                  ← Back to List
                </button>
                <AddButton theme={theme} onClick={() => setShowCreate(true)} label="New Verification" />
              </div>
            } />

          {/* Scan Interface */}
          {selected.status === 'in_progress' && (
            <Panel className="p-4">
              <SectionTitle emoji="📷" title="Scan Book Barcode" sub="Scan each copy and mark what you find" />
              <div className="mt-3 flex flex-wrap gap-3 items-end">
                <div className="flex-1 min-w-[200px]">
                  <Field label="Barcode / Accession No.">
                    <input
                      ref={scanRef}
                      value={scanInput}
                      onChange={(e) => setScanInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && scanItem()}
                      placeholder="Scan or type barcode..."
                      className={inp}
                      autoFocus
                    />
                  </Field>
                </div>
                <div className="min-w-[140px]">
                  <Field label="Status">
                    <select
                      value={scanStatus}
                      onChange={(e) => setScanStatus(e.target.value)}
                      className={inp}
                    >
                      {SCAN_STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  </Field>
                </div>
                <div className="flex-1 min-w-[150px]">
                  <Field label="Notes">
                    <input
                      value={scanNotes}
                      onChange={(e) => setScanNotes(e.target.value)}
                      placeholder="Optional notes"
                      className={inp}
                    />
                  </Field>
                </div>
                <button
                  onClick={scanItem}
                  disabled={scanning || !scanInput.trim()}
                  className={`px-5 py-2.5 bg-gradient-to-r ${theme.btn} text-white rounded-2xl text-sm font-bold shadow-lg ${theme.btnShadow} hover:shadow-xl transition-all disabled:opacity-50`}
                >
                  {scanning ? 'Processing...' : '📤 Submit'}
                </button>
              </div>
            </Panel>
          )}

          {/* Action Buttons */}
          <div className="flex gap-2">
            {selected.status === 'draft' && (
              <button
                onClick={() => startVerification(selected.id)}
                className="px-4 py-2.5 bg-gradient-to-r from-amber-400 to-orange-400 text-white rounded-2xl text-sm font-bold shadow-md shadow-amber-200/50 hover:shadow-lg transition-all"
              >
                ▶️ Start Verification
              </button>
            )}
            {selected.status === 'in_progress' && (
              <button
                onClick={completeVerification}
                className="px-4 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-500 text-white rounded-2xl text-sm font-bold shadow-md shadow-emerald-200/50 hover:shadow-lg transition-all"
              >
                ✓ Complete Verification
              </button>
            )}
          </div>

          {/* Items Table */}
          <Panel>
            <div className="p-4">
              <SectionTitle emoji="📚" title="Verification Items" sub={`${items.length} item${items.length === 1 ? '' : 's'} on this count`} />
              <div className="mt-3">
                {itemsLoading ? (
                  <LoadingState theme={theme} label="Loading items…" />
                ) : items.length === 0 ? (
                  <EmptyState theme={theme} emoji="📭"
                    title={selected.status === 'in_progress' ? 'Start scanning books to populate this list' : 'No items yet'}
                    hint={selected.status === 'in_progress'
                      ? 'Scan each barcode above and it will show up here instantly.'
                      : 'Once the verification is started you can scan items in.'} />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Stock Verification</caption>
                      <thead className="border-b border-slate-100 bg-slate-50/60">
                        <tr>
                          <Th>Accession</Th>
                          <Th>Book Title</Th>
                          <Th className="hidden lg:table-cell">Barcode</Th>
                          <Th>Expected</Th>
                          <Th>Scanned</Th>
                          <Th className="hidden xl:table-cell">Notes</Th>
                        </tr>
                      </thead>
                      <tbody>
                        {items.map((item) => (
                          <Tr key={item.id} theme={theme}>
                            <td className="px-3 py-2.5 font-mono text-[11px] text-slate-500">{item.copy_accession}</td>
                            <td className="px-3 py-2.5 font-bold text-slate-700">{item.book_title}</td>
                            <td className="px-3 py-2.5 font-mono text-[11px] text-slate-500 hidden lg:table-cell">{item.copy_barcode}</td>
                            <td className="px-3 py-2.5"><Badge tone="emerald">{item.expected_status}</Badge></td>
                            <td className="px-3 py-2.5">
                              <Badge tone={SCANNED_TONES[item.scanned_status || ''] || 'slate'}>
                                {item.scanned_status || 'Not scanned'}
                              </Badge>
                            </td>
                            <td className="px-3 py-2.5 text-xs text-slate-500 hidden xl:table-cell">{item.notes}</td>
                          </Tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </Panel>
        </div>
      )}

      {/* ==================== CREATE MODAL ==================== */}
      {showCreate && (
        <Modal theme={theme} emoji="🧮" title="New Stock Verification"
          subtitle="Name the count, then scope it to a location or category"
          onClose={() => setShowCreate(false)}
          footer={<ModalFooter theme={theme} onCancel={() => setShowCreate(false)} onSubmit={createVerification} saving={saving}
            submitLabel="✅ Create" />}>
          <div className="space-y-4">
            <Field label="Title" required>
              <input
                value={createForm.title}
                onChange={(e) => setCreateForm({ ...createForm, title: e.target.value })}
                className={inp}
                placeholder="e.g. Annual Stock Count 2026"
              />
            </Field>
            <Field label="Location (optional)">
              <select
                value={createForm.location}
                onChange={(e) => setCreateForm({ ...createForm, location: e.target.value })}
                className={inp}
              >
                <option value="">All locations</option>
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>{l.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Category (optional)">
              <select
                value={createForm.category}
                onChange={(e) => setCreateForm({ ...createForm, category: e.target.value })}
                className={inp}
              >
                <option value="">All categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </Field>
          </div>
        </Modal>
      )}

      <DeleteConfirmModal
        open={!!confirmDelete}
        name={confirmDelete?.name || ''}
        label={confirmDelete?.type || 'item'}
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(null)}
      />

      {/* ==================== MOBILE FAB ==================== */}
      <button onClick={() => setShowCreate(true)} aria-label="New Verification"
        className={`md:hidden fixed bottom-6 right-6 w-14 h-14 rounded-full bg-gradient-to-br ${theme.btn} text-white shadow-xl flex items-center justify-center hover:scale-110 active:scale-95 transition-all z-40`}>
        <span className="text-2xl leading-none">＋</span>
      </button>
    </div>
  );
}
