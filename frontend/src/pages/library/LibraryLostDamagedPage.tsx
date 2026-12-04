import { apiError } from '../../utils/apiError';
import { useEffect, useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import { libraryApi } from '../../api';
import type { LibraryLostBook, LibraryDamageRecord, BookCopy, LibraryMember } from '../../types';
import {
  THEMES, Theme, themeInputCls, PageHeader, StatCard, TabCards, Panel, SectionTitle,
  SearchInput, Th, Tr, LoadingState, EmptyState, AddButton, Field, GroupLabel,
  Modal, ModalFooter, Badge,
  ACTION_EDIT, ACTION_DELETE,
} from '../../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

type Tab = 'lost' | 'damaged';

const TABS: { key: Tab; label: string; desc: string; emoji: string }[] = [
  { key: 'lost', label: 'Lost Books', desc: 'Missing copies and follow-ups', emoji: '📦' },
  { key: 'damaged', label: 'Damaged Books', desc: 'Repairs and write-offs', emoji: '🔧' },
];

const LOST_STATUS_OPTIONS = [
  { label: 'All', value: '' },
  { label: 'Reported', value: 'reported' },
  { label: 'Investigating', value: 'investigating' },
  { label: 'Recovered', value: 'recovered' },
  { label: 'Settled', value: 'settled' },
];

const DAMAGE_STATUS_OPTIONS = [
  { label: 'All', value: '' },
  { label: 'Reported', value: 'reported' },
  { label: 'Inspecting', value: 'inspecting' },
  { label: 'Repairing', value: 'repairing' },
  { label: 'Repaired', value: 'repaired' },
  { label: 'Beyond Repair', value: 'beyond_repair' },
  { label: 'Written Off', value: 'written_off' },
];

const DAMAGE_TYPES = [
  { label: 'Torn Pages', value: 'torn_pages' },
  { label: 'Water Damage', value: 'water_damage' },
  { label: 'Broken Spine', value: 'broken_spine' },
  { label: 'Missing Pages', value: 'missing_pages' },
  { label: 'Cover Damage', value: 'cover_damage' },
  { label: 'Writing/Marks', value: 'writing_marks' },
  { label: 'Other', value: 'other' },
];

const STATUS_STYLES: Record<string, string> = {
  reported: 'bg-amber-50 text-amber-700',
  investigating: 'bg-sky-50 text-sky-700',
  recovered: 'bg-emerald-50 text-emerald-700',
  settled: 'bg-slate-100 text-slate-600',
  inspecting: 'bg-sky-50 text-sky-700',
  repairing: 'bg-amber-50 text-amber-700',
  repaired: 'bg-emerald-50 text-emerald-700',
  beyond_repair: 'bg-rose-50 text-rose-700',
  written_off: 'bg-slate-100 text-slate-600',
};
const STATUS_EMOJI: Record<string, string> = {
  reported: '🚩', investigating: '🔍', recovered: '🎉', settled: '✅',
  inspecting: '🔍', repairing: '🛠️', repaired: '✅', beyond_repair: '💔', written_off: '📄',
};

const fmt = (n: number) => 'Rs. ' + Number(n || 0).toLocaleString('en-IN');

export default function LibraryLostDamagedPage() {
  const [tab, setTab] = useState<Tab>('lost');

  const [lostBooks, setLostBooks] = useState<LibraryLostBook[]>([]);
  const [lostCount, setLostCount] = useState(0);
  const [damageRecords, setDamageRecords] = useState<LibraryDamageRecord[]>([]);
  const [damageCount, setDamageCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [lostPage, setLostPage] = useState(1);
  const [damagePage, setDamagePage] = useState(1);
  const pageSize = 10;
  const [lostStatusFilter, setLostStatusFilter] = useState('');
  const [damageStatusFilter, setDamageStatusFilter] = useState('');
  const [search, setSearch] = useState('');

  const [showLostForm, setShowLostForm] = useState(false);
  const [lostForm, setLostForm] = useState<any>({});
  const [savingLost, setSavingLost] = useState(false);

  const [showDamageForm, setShowDamageForm] = useState(false);
  const [damageForm, setDamageForm] = useState<any>({});
  const [savingDamage, setSavingDamage] = useState(false);

  const [copyResults, setCopyResults] = useState<BookCopy[]>([]);
  const [copyQuery, setCopyQuery] = useState('');
  const [selectedCopyInfo, setSelectedCopyInfo] = useState<BookCopy | null>(null);
  const [memberResults, setMemberResults] = useState<LibraryMember[]>([]);
  const [memberQuery, setMemberQuery] = useState('');
  const [selectedMemberInfo, setSelectedMemberInfo] = useState<LibraryMember | null>(null);

  const [showUpdateStatus, setShowUpdateStatus] = useState<{ type: 'lost' | 'damage'; item: any } | null>(null);
  const [newStatus, setNewStatus] = useState('');
  const [statusRemarks, setStatusRemarks] = useState('');
  const [updating, setUpdating] = useState(false);

  const fetchLost = (pageNum: number) => {
    const params: Record<string, any> = { page: pageNum, page_size: pageSize };
    if (lostStatusFilter) params.status = lostStatusFilter;
    if (search) params.search = search;
    return libraryApi.lostBooks.list(params).then(r => { setLostBooks(r.data.results || []); setLostCount(r.data.count || 0); });
  };

  const fetchDamage = (pageNum: number) => {
    const params: Record<string, any> = { page: pageNum, page_size: pageSize };
    if (damageStatusFilter) params.status = damageStatusFilter;
    if (search) params.search = search;
    return libraryApi.damageRecords.list(params).then(r => { setDamageRecords(r.data.results || []); setDamageCount(r.data.count || 0); });
  };

  const fetchAll = useCallback(() => {
    setLoading(true);
    Promise.all([fetchLost(lostPage), fetchDamage(damagePage)])
      .catch(() => toast.error('Failed to load records'))
      .finally(() => setLoading(false));
  }, [lostStatusFilter, damageStatusFilter, search, lostPage, damagePage]);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  useEffect(() => {
    if (!copyQuery) { setCopyResults([]); return; }
    const t = setTimeout(() => {
      libraryApi.bookCopies.list({ search: copyQuery, page_size: 10 })
        .then(r => setCopyResults(r.data.results || []))
        .catch(() => {});
    }, 300);
    return () => clearTimeout(t);
  }, [copyQuery]);

  useEffect(() => {
    if (!memberQuery) { setMemberResults([]); return; }
    const t = setTimeout(() => {
      libraryApi.members.list({ search: memberQuery, page_size: 10 })
        .then(r => setMemberResults(r.data.results || []))
        .catch(() => {});
    }, 300);
    return () => clearTimeout(t);
  }, [memberQuery]);

  const handleLostSubmit = async () => {
    if (!lostForm.copy) { toast.error('Please select a book copy'); return; }
    if (!lostForm.reason?.trim()) { toast.error('Reason is required'); return; }
    setSavingLost(true);
    try {
      await libraryApi.lostBooks.create({
        copy: lostForm.copy, member: lostForm.member || null,
        reason: lostForm.reason, replacement_cost: Number(lostForm.replacement_cost) || 0,
        remarks: lostForm.remarks || '',
      });
      toast.success('Lost book reported');
      setShowLostForm(false);
      setLostForm({}); setCopyQuery(''); setMemberQuery(''); setSelectedCopyInfo(null); setSelectedMemberInfo(null);
      fetchLost(lostPage);
    } catch (err: any) {
      toast.error(apiError(err, 'Failed to report'));
    } finally { setSavingLost(false); }
  };

  const handleDamageSubmit = async () => {
    if (!damageForm.copy) { toast.error('Please select a book copy'); return; }
    if (!damageForm.damage_type) { toast.error('Damage type is required'); return; }
    setSavingDamage(true);
    try {
      await libraryApi.damageRecords.create({
        copy: damageForm.copy, member: damageForm.member || null,
        damage_type: damageForm.damage_type,
        damage_description: damageForm.damage_description || '',
        estimated_repair_cost: Number(damageForm.estimated_repair_cost) || 0,
        remarks: damageForm.remarks || '',
      });
      toast.success('Damage reported');
      setShowDamageForm(false);
      setDamageForm({}); setCopyQuery(''); setMemberQuery(''); setSelectedCopyInfo(null); setSelectedMemberInfo(null);
      fetchDamage(damagePage);
    } catch (err: any) {
      toast.error(apiError(err, 'Failed to report'));
    } finally { setSavingDamage(false); }
  };

  const handleStatusUpdate = async () => {
    if (!showUpdateStatus || !newStatus) { toast.error('Select a status'); return; }
    setUpdating(true);
    try {
      const api = showUpdateStatus.type === 'lost' ? libraryApi.lostBooks : libraryApi.damageRecords;
      await api.update(showUpdateStatus.item.id, { status: newStatus, remarks: statusRemarks });
      toast.success('Status updated');
      setShowUpdateStatus(null);
      setNewStatus(''); setStatusRemarks('');
      fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to update');
    } finally { setUpdating(false); }
  };

  const renderCopySearch = (label: string, query: string, setQuery: (v: string) => void, selected: any, setSelected: (id: number, info?: BookCopy | null) => void) => (
    <Field label={label} required>
      <input type="text" placeholder="Search by accession number or barcode..." value={query}
        onChange={e => { setQuery(e.target.value); setSelected(0, null); }} className={inp} />
      {selected && selectedCopyInfo && selectedCopyInfo.id === selected && (
        <div className="mt-2 p-2.5 bg-emerald-50 rounded-2xl border border-emerald-200 text-sm text-emerald-700 font-semibold flex items-center gap-2">
          <span>✅</span>
          {selectedCopyInfo.accession_number || selectedCopyInfo.barcode} - {selectedCopyInfo.book_title || `Book #${selectedCopyInfo.book}`}
        </div>
      )}
      {copyResults.length > 0 && !selected && (
        <div className="mt-1 bg-white rounded-2xl border border-slate-200 shadow-lg max-h-40 overflow-y-auto">
          {copyResults.map(c => (
            <button key={c.id} onClick={() => { setSelected(c.id, c); setQuery(c.accession_number || c.barcode); setCopyResults([]); }}
              className="w-full text-left px-3 py-2.5 hover:bg-sky-50 transition-colors border-b border-slate-50 last:border-0 text-sm">
              <p className="font-semibold text-slate-800">{c.accession_number || c.barcode}</p>
              <p className="text-[10px] text-slate-400">{c.book_title || `Book #${c.book}`} | Status: {c.status} | Condition: {c.condition}</p>
            </button>
          ))}
        </div>
      )}
    </Field>
  );

  const renderMemberSearch = (query: string, setQuery: (v: string) => void, selected: any, setSelected: (id: number, info?: LibraryMember | null) => void) => (
    <Field label="Member (Optional)">
      <input type="text" placeholder="Search member..." value={query}
        onChange={e => { setQuery(e.target.value); setSelected(0, null); }} className={inp} />
      {selected && selectedMemberInfo && selectedMemberInfo.id === selected && (
        <div className="mt-2 p-2.5 bg-emerald-50 rounded-2xl border border-emerald-200 text-sm text-emerald-700 font-semibold flex items-center gap-2">
          <span>✅</span>
          {selectedMemberInfo.member_name || selectedMemberInfo.member_id} ({selectedMemberInfo.member_id})
        </div>
      )}
      {memberResults.length > 0 && !selected && (
        <div className="mt-1 bg-white rounded-2xl border border-slate-200 shadow-lg max-h-40 overflow-y-auto">
          {memberResults.map(m => (
            <button key={m.id} onClick={() => { setSelected(m.id, m); setQuery(m.member_name || m.member_id); setMemberResults([]); }}
              className="w-full text-left px-3 py-2.5 hover:bg-sky-50 transition-colors border-b border-slate-50 last:border-0 text-sm">
              <p className="font-semibold text-slate-800">{m.member_name || m.member_id}</p>
              <p className="text-[10px] text-slate-400">{m.member_id} | {m.member_type}</p>
            </button>
          ))}
        </div>
      )}
    </Field>
  );

  const statusOptions = tab === 'lost' ? LOST_STATUS_OPTIONS : DAMAGE_STATUS_OPTIONS;
  const activeStatus = tab === 'lost' ? lostStatusFilter : damageStatusFilter;
  const tabMeta = TABS.find(t => t.key === tab) as (typeof TABS)[number];

  const renderPagination = (page: number, count: number, fetcher: (n: number) => void, setter: (n: number) => void, noun: string) => {
    if (count <= pageSize) return null;
    const totalPages = Math.ceil(count / pageSize);
    let startPage = Math.max(1, page - 2);
    return (
      <div className="flex items-center justify-between">
        <p className="text-xs text-slate-500">
          Showing <span className="font-bold text-slate-700">{(page - 1) * pageSize + 1}</span>
          {' - '}
          <span className="font-bold text-slate-700">{Math.min(page * pageSize, count)}</span>
          {' of '}
          <span className="font-bold text-slate-700">{count}</span> {noun}
        </p>
        <div className="flex items-center gap-1.5">
          <button disabled={page <= 1} onClick={() => { setter(page - 1); fetcher(page - 1); }}
            className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition-colors">← Prev</button>
          {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
            const pageNum = startPage + i;
            if (pageNum > totalPages) return null;
            return (
              <button key={pageNum} onClick={() => { setter(pageNum); fetcher(pageNum); }}
                className={`w-8 h-8 rounded-xl text-xs font-bold transition-all ${pageNum === page ? `bg-gradient-to-r ${theme.btn} text-white shadow-md ${theme.btnShadow}` : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
                {pageNum}
              </button>
            );
          })}
          <button disabled={page >= totalPages} onClick={() => { setter(page + 1); fetcher(page + 1); }}
            className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition-colors">Next →</button>
        </div>
      </div>
    );
  };

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={theme} emoji="🧾" title="Lost & Damaged"
        subtitle="Track missing copies, repairs and write-offs"
        badge={{ emoji: tabMeta.emoji, value: loading ? '—' : (tab === 'lost' ? lostCount : damageCount), label: tabMeta.label }} />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <StatCard dense theme={theme} emoji="📦" label="Lost Reports" value={loading ? '—' : lostCount} tint="bg-rose-400" />
        <StatCard dense theme={theme} emoji="🔧" label="Damage Reports" value={loading ? '—' : damageCount} tint="bg-orange-400" />
        <StatCard dense theme={theme} emoji="💰" label="Lost Cost · Page"
          value={loading ? '—' : fmt(lostBooks.reduce((s, l) => s + (l.replacement_cost || 0), 0))} tint="bg-amber-400" />
        <StatCard dense theme={theme} emoji="🛠️" label="Repair Cost · Page"
          value={loading ? '—' : fmt(damageRecords.reduce((s, d) => s + (d.estimated_repair_cost || 0), 0))} tint="bg-sky-400" />
      </div>

      <TabCards dense theme={theme} cols="grid-cols-1 sm:grid-cols-2"
        tabs={[
          { ...TABS[0], count: lostCount },
          { ...TABS[1], count: damageCount },
        ]}
        active={tab} onChange={k => setTab(k as Tab)} />

      <Panel className="p-3.5">
        <div className="flex flex-col sm:flex-row gap-3 items-center">
          <SearchInput value={search} onChange={setSearch} placeholder="Search reports…" />
          <select value={activeStatus}
            onChange={e => tab === 'lost' ? setLostStatusFilter(e.target.value) : setDamageStatusFilter(e.target.value)}
            className={`${inp} w-full sm:w-48 flex-none`}>
            {statusOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
      </Panel>

      <div className="animate-fadeIn space-y-3">
        <SectionTitle emoji={tabMeta.emoji} title={tabMeta.label} sub={tabMeta.desc}
          right={
            <AddButton theme={theme}
              onClick={() => tab === 'lost' ? setShowLostForm(true) : setShowDamageForm(true)}
              label={`Report ${tab === 'lost' ? 'Lost' : 'Damage'}`} />
          } />

        <Panel>
          {loading ? (
            <LoadingState theme={theme} label="Loading records…" />
          ) : tab === 'lost' ? (
            lostBooks.length === 0 ? (
              <EmptyState theme={theme} emoji="📦" title="No lost books found"
                hint="Report a missing copy to start tracking it."
                actionLabel="Report Lost" onAction={() => setShowLostForm(true)} />
            ) : (
              <div className="overflow-x-auto">
                <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Lost & Damaged</caption>
                  <thead className="border-b border-slate-100 bg-slate-50/60"><tr>
                    <Th>Report ID</Th>
                    <Th>Book Copy</Th>
                    <Th className="hidden lg:table-cell">Member</Th>
                    <Th>Reason</Th>
                    <Th align="right">Cost</Th>
                    <Th>Status</Th>
                    <Th align="right" />
                  </tr></thead>
                  <tbody>{lostBooks.map(l => (
                    <Tr key={l.id} theme={theme}>
                      <td className="px-3 py-2.5"><span className="font-mono text-[11px] px-2 py-0.5 bg-rose-50 text-rose-600 rounded-md font-semibold">{l.report_id}</span></td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-rose-100 to-amber-100 flex items-center justify-center text-sm shrink-0">📦</span>
                          <span className="font-bold text-slate-700">{l.copy_accession || `Copy #${l.copy}`}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-slate-500 hidden lg:table-cell">{l.member_name || '—'}</td>
                      <td className="px-3 py-2.5 text-xs text-slate-500 max-w-[180px] truncate">{l.reason}</td>
                      <td className="px-3 py-2.5 text-right"><span className="text-xs font-bold text-rose-600">{fmt(l.replacement_cost)}</span></td>
                      <td className="px-3 py-2.5">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${STATUS_STYLES[l.status] || 'bg-slate-100 text-slate-600'}`}>
                          {STATUS_EMOJI[l.status] || '●'} {l.status}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex justify-end">
                          <button onClick={() => { setShowUpdateStatus({ type: 'lost', item: l }); setNewStatus(''); setStatusRemarks(''); }}
                            className={ACTION_EDIT}>Update</button>
                        </div>
                      </td>
                    </Tr>
                  ))}</tbody>
                </table>
              </div>
            )
          ) : damageRecords.length === 0 ? (
            <EmptyState theme={theme} emoji="🔧" title="No damage records found"
              hint="Log a damaged copy to start tracking repairs."
              actionLabel="Report Damage" onAction={() => setShowDamageForm(true)} />
          ) : (
            <div className="overflow-x-auto">
              <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Lost & Damaged</caption>
                <thead className="border-b border-slate-100 bg-slate-50/60"><tr>
                  <Th>Report ID</Th>
                  <Th>Book Copy</Th>
                  <Th className="hidden lg:table-cell">Member</Th>
                  <Th>Damage Type</Th>
                  <Th align="right">Est. Cost</Th>
                  <Th>Status</Th>
                  <Th align="right" />
                </tr></thead>
                <tbody>{damageRecords.map(d => (
                  <Tr key={d.id} theme={theme}>
                    <td className="px-3 py-2.5"><span className="font-mono text-[11px] px-2 py-0.5 bg-orange-50 text-orange-600 rounded-md font-semibold">{d.report_id}</span></td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-orange-100 to-amber-100 flex items-center justify-center text-sm shrink-0">🔧</span>
                        <span className="font-bold text-slate-700">{d.copy_accession || `Copy #${d.copy}`}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-500 hidden lg:table-cell">{d.member_name || '—'}</td>
                    <td className="px-3 py-2.5"><Badge tone="amber">{d.damage_type?.replace(/_/g, ' ')}</Badge></td>
                    <td className="px-3 py-2.5 text-right"><span className="text-xs font-bold text-rose-600">{fmt(d.estimated_repair_cost)}</span></td>
                    <td className="px-3 py-2.5">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${STATUS_STYLES[d.status] || 'bg-slate-100 text-slate-600'}`}>
                        {STATUS_EMOJI[d.status] || '●'} {d.status?.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex justify-end">
                        <button onClick={() => { setShowUpdateStatus({ type: 'damage', item: d }); setNewStatus(''); setStatusRemarks(''); }}
                          className={ACTION_EDIT}>Update</button>
                      </div>
                    </td>
                  </Tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </Panel>

        {tab === 'lost'
          ? renderPagination(lostPage, lostCount, fetchLost, setLostPage, 'reports')
          : renderPagination(damagePage, damageCount, fetchDamage, setDamagePage, 'reports')}
      </div>

      {showLostForm && (
        <Modal wide theme={theme} emoji="📦" title="Report Lost Book" subtitle="Tell us which copy went missing"
          onClose={() => setShowLostForm(false)}
          footer={<ModalFooter theme={theme} onCancel={() => setShowLostForm(false)} onSubmit={handleLostSubmit} saving={savingLost} submitLabel="Report Lost" />}>
          <div className="space-y-3.5">
            <GroupLabel emoji="🔍">Which copy is missing?</GroupLabel>
            {renderCopySearch('Book Copy *', copyQuery, setCopyQuery, lostForm.copy, (id, info) => { setLostForm({ ...lostForm, copy: id }); setSelectedCopyInfo(info || null); })}
            {renderMemberSearch(memberQuery, setMemberQuery, lostForm.member, (id, info) => { setLostForm({ ...lostForm, member: id }); setSelectedMemberInfo(info || null); })}
            <Field label="Reason" required>
              <textarea value={lostForm.reason || ''} onChange={e => setLostForm({ ...lostForm, reason: e.target.value })} rows={3} className={`${inp} resize-none`} placeholder="Describe why the book is lost" />
            </Field>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Replacement Cost (Rs.)">
                <input type="number" min={0} value={lostForm.replacement_cost || ''} onChange={e => setLostForm({ ...lostForm, replacement_cost: e.target.value })} className={inp} placeholder="0.00" />
              </Field>
              <Field label="Remarks">
                <input type="text" value={lostForm.remarks || ''} onChange={e => setLostForm({ ...lostForm, remarks: e.target.value })} className={inp} placeholder="Optional" />
              </Field>
            </div>
          </div>
        </Modal>
      )}

      {showDamageForm && (
        <Modal wide theme={THEMES.amber} emoji="🔧" title="Report Damaged Book" subtitle="Log the damage and repair cost"
          onClose={() => setShowDamageForm(false)}
          footer={<ModalFooter theme={THEMES.amber} onCancel={() => setShowDamageForm(false)} onSubmit={handleDamageSubmit} saving={savingDamage} submitLabel="Report Damage" />}>
          <div className="space-y-3.5">
            <GroupLabel emoji="🔍">Which copy is damaged?</GroupLabel>
            {renderCopySearch('Book Copy *', copyQuery, setCopyQuery, damageForm.copy, (id, info) => { setDamageForm({ ...damageForm, copy: id }); setSelectedCopyInfo(info || null); })}
            {renderMemberSearch(memberQuery, setMemberQuery, damageForm.member, (id, info) => { setDamageForm({ ...damageForm, member: id }); setSelectedMemberInfo(info || null); })}
            <Field label="Damage Type" required>
              <select value={damageForm.damage_type || ''} onChange={e => setDamageForm({ ...damageForm, damage_type: e.target.value })} className={inp}>
                <option value="">Select damage type</option>
                {DAMAGE_TYPES.map(dt => <option key={dt.value} value={dt.value}>{dt.label}</option>)}
              </select>
            </Field>
            <Field label="Damage Description">
              <textarea value={damageForm.damage_description || ''} onChange={e => setDamageForm({ ...damageForm, damage_description: e.target.value })} rows={3} className={`${inp} resize-none`} placeholder="Describe the damage" />
            </Field>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Estimated Repair Cost (Rs.)">
                <input type="number" min={0} value={damageForm.estimated_repair_cost || ''} onChange={e => setDamageForm({ ...damageForm, estimated_repair_cost: e.target.value })} className={themeInputCls(THEMES.amber)} placeholder="0.00" />
              </Field>
              <Field label="Remarks">
                <input type="text" value={damageForm.remarks || ''} onChange={e => setDamageForm({ ...damageForm, remarks: e.target.value })} className={themeInputCls(THEMES.amber)} placeholder="Optional" />
              </Field>
            </div>
          </div>
        </Modal>
      )}

      {showUpdateStatus && (
        <Modal theme={theme} emoji="🔄" title="Update Status"
          subtitle={showUpdateStatus.type === 'lost' ? 'Lost book report' : 'Damage report'}
          onClose={() => setShowUpdateStatus(null)}
          footer={<ModalFooter theme={theme} onCancel={() => setShowUpdateStatus(null)} onSubmit={handleStatusUpdate} saving={updating} submitLabel="Update Status" />}>
          <div className="space-y-3.5">
            <Field label="New Status" required>
              <select value={newStatus} onChange={e => setNewStatus(e.target.value)} className={inp}>
                <option value="">Select status</option>
                {showUpdateStatus.type === 'lost' ? (
                  <>
                    <option value="reported">Reported</option>
                    <option value="investigating">Investigating</option>
                    <option value="recovered">Recovered</option>
                    <option value="settled">Settled</option>
                  </>
                ) : (
                  <>
                    <option value="reported">Reported</option>
                    <option value="inspecting">Inspecting</option>
                    <option value="repairing">Repairing</option>
                    <option value="repaired">Repaired</option>
                    <option value="beyond_repair">Beyond Repair</option>
                    <option value="written_off">Written Off</option>
                  </>
                )}
              </select>
            </Field>
            <Field label="Remarks">
              <textarea value={statusRemarks} onChange={e => setStatusRemarks(e.target.value)} rows={3} className={`${inp} resize-none`} placeholder="Optional remarks" />
            </Field>
          </div>
        </Modal>
      )}
    </div>
  );
}
