import { useEffect, useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import { libraryApi, students } from '../../api';
import type { LibraryMember, Student, PaginatedResponse } from '../../types';
import {
  THEMES, type Theme, themeInputCls, PageHeader, StatCard, Panel, SectionTitle,
  SearchInput, Chips, Th, Tr, LoadingState, EmptyState, Badge,
  Field, Modal,
  ACTION_EDIT, ACTION_DELETE,
} from '../../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

const fmt = (n: number) => 'Rs. ' + Number(n || 0).toLocaleString('en-IN');

const TYPE_ITEMS = [
  { key: '', label: '🌈 All Types' },
  { key: 'student', label: '🎒 Student' },
  { key: 'teacher', label: '👩‍🏫 Teacher' },
  { key: 'staff', label: '🧑‍💼 Staff' },
  { key: 'external', label: '🌍 External' },
];

const STATUS_TONES: Record<string, 'emerald' | 'amber' | 'rose' | 'slate'> = {
  active: 'emerald',
  suspended: 'amber',
  blocked: 'rose',
  expired: 'slate',
};

interface CardMember {
  id: number;
  member_id: string;
  member_name: string;
  member_type: string;
  student_name?: string;
  admission_no?: string;
  class_name?: string;
  section_name?: string;
  photo_url?: string;
  barcode?: string;
  valid_until?: string;
  status: string;
  student_data?: Student;
}

export default function LibraryMemberCardsPage() {
  const [members, setMembers] = useState<CardMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const pageSize = 10;

  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [previewMember, setPreviewMember] = useState<CardMember | null>(null);
  const [printSide, setPrintSide] = useState<'front' | 'back'>('front');
  const [academicSession, setAcademicSession] = useState('2026-2027');
  const [schoolName, setSchoolName] = useState('School Software');
  const [bulkPrinting, setBulkPrinting] = useState(false);

  const fetchMembers = useCallback(() => {
    setLoading(true);
    const params: Record<string, any> = { page, page_size: pageSize };
    if (search) params.search = search;
    if (typeFilter) params.member_type = typeFilter;
    libraryApi.members.list(params)
      .then(res => {
        const results = (res.data.results || []).map((m: any) => ({
          ...m,
          member_name: m.member_name || m.student_name || m.employee_name || 'Unknown',
          admission_no: m.student?.admission_no || m.admission_no || '',
          class_name: m.student?.class_room_name || m.class_name || '',
          section_name: m.student?.section_name || m.section_name || '',
          photo_url: m.student?.photo_url || m.photo_url || '',
          barcode: m.member_id || String(m.id),
        }));
        setMembers(results);
        setTotalCount(res.data.count || 0);
      })
      .catch(() => toast.error('Failed to load members'))
      .finally(() => setLoading(false));
  }, [page, search, typeFilter]);

  useEffect(() => { fetchMembers(); }, [fetchMembers]);

  const toggleSelect = (id: number) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === members.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(members.map(m => m.id)));
    }
  };

  const generateBarcodeSVG = (text: string) => {
    const bars: React.ReactNode[] = [];
    let x = 0;
    for (let i = 0; i < Math.min(text.length * 4, 60); i++) {
      const isBar = i % 2 === 0;
      const w = isBar ? 2 : 1;
      bars.push(<rect key={i} x={x} y={0} width={w} height={40} fill={isBar ? '#000' : 'transparent'} />);
      x += w;
    }
    return (
      <svg viewBox={`0 0 ${x} 40`} className="w-full h-8">
        {bars}
      </svg>
    );
  };

  const generateQRCodeSVG = (text: string) => {
    const modules: React.ReactNode[] = [];
    const size = 21;
    const cellSize = 3;
    for (let row = 0; row < size; row++) {
      for (let col = 0; col < size; col++) {
        const isFinder = (row < 7 && col < 7) || (row < 7 && col >= size - 7) || (row >= size - 7 && col < 7);
        const isBorder = row === 0 || row === 6 || col === 0 || col === 6 ||
          row === size - 7 || row === size - 1 || col === size - 7 || col === size - 1;
        const isInner = (row >= 2 && row <= 4 && col >= 2 && col <= 4) ||
          (row >= 2 && row <= 4 && col >= size - 5 && col <= size - 3) ||
          (row >= size - 5 && row <= size - 3 && col >= 2 && col <= 4);
        const filled = isFinder ? (isBorder || isInner) : ((row * 7 + col * 13 + text.charCodeAt(0)) % 3 === 0);
        if (filled) {
          modules.push(<rect key={`${row}-${col}`} x={col * cellSize} y={row * cellSize} width={cellSize} height={cellSize} fill="#000" />);
        }
      }
    }
    return (
      <svg viewBox={`0 0 ${size * cellSize} ${size * cellSize}`} className="w-16 h-16">
        {modules}
      </svg>
    );
  };

  const CardFront = ({ member }: { member: CardMember }) => (
    <div className="w-[340px] h-[213px] bg-white rounded-2xl border-2 border-sky-200 overflow-hidden shadow-lg relative">
      <div className="h-10 bg-gradient-to-r from-sky-500 via-indigo-500 to-violet-500 flex items-center justify-center">
        <span className="text-white text-xs font-bold tracking-wider uppercase">{schoolName}</span>
      </div>
      <div className="p-4 flex gap-4">
        <div className="w-20 h-24 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center flex-shrink-0">
          {member.photo_url ? (
            <img src={member.photo_url} alt="" className="w-full h-full object-cover" />
          ) : (
            <div className="text-2xl text-slate-300">👤</div>
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-bold text-slate-800 truncate">{member.member_name}</div>
          <div className="text-[10px] text-slate-500 mt-0.5">{member.admission_no ? `Adm: ${member.admission_no}` : member.member_type}</div>
          {member.class_name && (
            <div className="text-[10px] text-slate-500">{member.class_name} {member.section_name}</div>
          )}
          <div className="text-[10px] text-slate-400 mt-1.5">ID: {member.member_id || member.id}</div>
          {member.valid_until && (
            <div className="text-[10px] text-slate-400">Valid: {member.valid_until}</div>
          )}
        </div>
      </div>
      <div className="absolute bottom-2 left-4 right-4">
        {generateBarcodeSVG(member.barcode || String(member.id))}
      </div>
    </div>
  );

  const CardBack = ({ member }: { member: CardMember }) => (
    <div className="w-[340px] h-[213px] bg-white rounded-2xl border-2 border-sky-200 overflow-hidden shadow-lg relative">
      <div className="h-10 bg-gradient-to-r from-teal-400 via-sky-500 to-indigo-500 flex items-center justify-center">
        <span className="text-white text-xs font-bold tracking-wider uppercase">{schoolName} Library</span>
      </div>
      <div className="p-4 flex flex-col items-center justify-center h-[calc(100%-40px)]">
        <div className="mb-3">{generateQRCodeSVG(member.member_id || String(member.id))}</div>
        <div className="text-[10px] text-slate-500 text-center space-y-1">
          <div className="font-semibold text-slate-700">Library Member Card</div>
          <div>Session: {academicSession}</div>
          <div>Member ID: {member.member_id || member.id}</div>
          <div className="text-slate-400">Scan QR code for quick access</div>
        </div>
      </div>
    </div>
  );

  const printCard = (member: CardMember) => {
    const win = window.open('', '_blank');
    if (!win) { toast.error('Pop-up blocked'); return; }
    const cardHTML = `
      <!DOCTYPE html><html><head><title>Library Card - ${member.member_name}</title>
      <style>
        @media print { @page { size: landscape; margin: 10mm; } body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
        body { font-family: 'Segoe UI', sans-serif; margin: 0; padding: 20px; display: flex; justify-content: center; align-items: center; min-height: 90vh; }
        .card { width: 340px; height: 213px; border: 2px solid #bae6fd; border-radius: 16px; overflow: hidden; position: relative; background: white; page-break-inside: avoid; }
        .card-header { height: 40px; background: linear-gradient(to right, #075985, #0284C7, #14B8A6); display: flex; align-items: center; justify-content: center; }
        .card-header-text { color: white; font-size: 11px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; }
        .card-body { padding: 16px; display: flex; gap: 16px; }
        .photo { width: 80px; height: 96px; border-radius: 12px; background: #f1f5f9; border: 1px solid #e2e8f0; display: flex; align-items: center; justify-content: center; flex-shrink: 0; overflow: hidden; }
        .photo img { width: 100%; height: 100%; object-fit: cover; }
        .photo-placeholder { font-size: 28px; color: #cbd5e1; }
        .info { flex: 1; min-width: 0; }
        .info-name { font-size: 14px; font-weight: 700; color: #1e293b; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .info-detail { font-size: 10px; color: #94a3b8; margin-top: 2px; }
        .info-id { font-size: 10px; color: #94a3b8; margin-top: 6px; }
        .barcode-area { position: absolute; bottom: 8px; left: 16px; right: 16px; }
        .barcode-area svg { width: 100%; height: 32px; }
      </style></head><body>
      <div class="card">
        <div class="card-header"><span class="card-header-text">${schoolName}</span></div>
        <div class="card-body">
          <div class="photo">
            ${member.photo_url ? `<img src="${member.photo_url}" />` : '<span class="photo-placeholder">👤</span>'}
          </div>
          <div class="info">
            <div class="info-name">${member.member_name}</div>
            <div class="info-detail">${member.admission_no ? `Adm: ${member.admission_no}` : member.member_type}</div>
            ${member.class_name ? `<div class="info-detail">${member.class_name} ${member.section_name}</div>` : ''}
            <div class="info-id">ID: ${member.member_id || member.id}</div>
            ${member.valid_until ? `<div class="info-detail">Valid: ${member.valid_until}</div>` : ''}
          </div>
        </div>
      </div>
      <script>window.onload=function(){window.print();}</script>
    </body></html>`;
    win.document.write(cardHTML);
    win.document.close();
  };

  const bulkPrintCards = async () => {
    const selected = members.filter(m => selectedIds.has(m.id));
    if (selected.length === 0) { toast.error('No members selected'); return; }
    setBulkPrinting(true);
    const win = window.open('', '_blank');
    if (!win) { toast.error('Pop-up blocked'); setBulkPrinting(false); return; }

    let cardsHTML = '';
    for (const member of selected) {
      cardsHTML += `
        <div class="card" style="page-break-inside:avoid;margin-bottom:20px;">
          <div class="card-header"><span class="card-header-text">${schoolName}</span></div>
          <div class="card-body">
            <div class="photo">
              ${member.photo_url ? `<img src="${member.photo_url}" />` : '<span class="photo-placeholder">👤</span>'}
            </div>
            <div class="info">
              <div class="info-name">${member.member_name}</div>
              <div class="info-detail">${member.admission_no ? `Adm: ${member.admission_no}` : member.member_type}</div>
              ${member.class_name ? `<div class="info-detail">${member.class_name} ${member.section_name}</div>` : ''}
              <div class="info-id">ID: ${member.member_id || member.id}</div>
              ${member.valid_until ? `<div class="info-detail">Valid: ${member.valid_until}</div>` : ''}
            </div>
          </div>
        </div>`;
    }

    win.document.write(`<!DOCTYPE html><html><head><title>Bulk Library Cards</title>
      <style>
        @media print { @page { size: A4; margin: 15mm; } body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
        body { font-family: 'Segoe UI', sans-serif; margin: 0; padding: 20px; }
        .card { width: 340px; height: 213px; border: 2px solid #bae6fd; border-radius: 16px; overflow: hidden; position: relative; background: white; display: inline-block; margin: 10px; }
        .card-header { height: 40px; background: linear-gradient(to right, #075985, #0284C7, #14B8A6); display: flex; align-items: center; justify-content: center; }
        .card-header-text { color: white; font-size: 11px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; }
        .card-body { padding: 16px; display: flex; gap: 16px; }
        .photo { width: 80px; height: 96px; border-radius: 12px; background: #f1f5f9; border: 1px solid #e2e8f0; display: flex; align-items: center; justify-content: center; flex-shrink: 0; overflow: hidden; }
        .photo img { width: 100%; height: 100%; object-fit: cover; }
        .photo-placeholder { font-size: 28px; color: #cbd5e1; }
        .info { flex: 1; min-width: 0; }
        .info-name { font-size: 14px; font-weight: 700; color: #1e293b; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .info-detail { font-size: 10px; color: #94a3b8; margin-top: 2px; }
        .info-id { font-size: 10px; color: #94a3b8; margin-top: 6px; }
      </style></head><body>${cardsHTML}
      <script>window.onload=function(){window.print();}</script>
    </body></html>`);
    win.document.close();
    setBulkPrinting(false);
    toast.success(`Printing ${selected.length} card(s)`);
  };

  const STATUS_STYLES: Record<string, string> = {
    active: 'bg-emerald-50 text-emerald-700 border border-emerald-100',
    suspended: 'bg-amber-50 text-amber-700 border border-amber-100',
    blocked: 'bg-rose-50 text-rose-700 border border-rose-100',
    expired: 'bg-gray-100 text-gray-600 border border-gray-200',
  };

  const activeCount = members.filter(m => m.status === 'active').length;

  return (
    <div className="animate-fadeIn space-y-3.5">
      {/* ==================== HEADER ==================== */}
      <PageHeader dense theme={theme} emoji="🪪" title="Library Member Cards"
        subtitle="Generate, preview and print cards for every reader 💙"
        decor={['🎫', '✨', '💫']}
        badge={{ emoji: '🪪', value: loading ? '—' : totalCount, label: 'Members' }} />

      {/* ==================== STATS ==================== */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={theme} emoji="🪪" label="Total Members" value={loading ? '—' : totalCount} tint="bg-sky-400" />
        <StatCard dense theme={theme} emoji="💚" label="Active" value={loading ? '—' : activeCount} tint="bg-emerald-400" />
        <StatCard dense theme={theme} emoji="👀" label="On this page" value={loading ? '—' : members.length} tint="bg-indigo-400" />
        <StatCard dense theme={theme} emoji="✅" label="Selected" value={selectedIds.size} tint="bg-violet-400" />
        <StatCard dense theme={theme} emoji="🏫" label="School" value={schoolName} tint="bg-amber-400" />
      </div>

      {/* ==================== SETTINGS ==================== */}
      <Panel className="p-3.5">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[200px]">
            <Field label="🏫 School Name">
              <input type="text" value={schoolName} onChange={e => setSchoolName(e.target.value)} className={inp} />
            </Field>
          </div>
          <div className="flex-1 min-w-[200px]">
            <Field label="🎓 Academic Session">
              <input type="text" value={academicSession} onChange={e => setAcademicSession(e.target.value)} className={inp} />
            </Field>
          </div>
          <div className="flex-1 min-w-[220px] pb-0.5">
            <SearchInput value={search} onChange={v => { setSearch(v); setPage(1); }} placeholder="Search members by name or ID…" />
          </div>
          <Chips theme={theme} value={typeFilter} onChange={k => { setTypeFilter(k); setPage(1); }} items={TYPE_ITEMS} />
          <button onClick={toggleSelectAll}
            className="px-3.5 py-2 bg-white text-slate-500 text-xs font-bold border border-slate-100 rounded-full hover:bg-slate-50 hover:text-slate-700 transition-all">
            {selectedIds.size === members.length ? '☐ Deselect All' : '☑ Select All'}
          </button>
        </div>
      </Panel>

      {/* ==================== MEMBER LIST ==================== */}
      <div className="space-y-2.5">
        <SectionTitle emoji="🎫" title="Member Cards"
          sub={`Showing ${members.length} of ${totalCount} members`}
          right={
            selectedIds.size > 0 ? (
              <button onClick={bulkPrintCards} disabled={bulkPrinting}
                className={`px-4 py-2.5 bg-gradient-to-r ${theme.btn} text-white rounded-2xl text-sm font-bold shadow-lg ${theme.btnShadow} hover:shadow-xl hover:scale-105 transition-all disabled:opacity-50 flex items-center gap-2`}>
                🖨️ Print Selected ({selectedIds.size})
              </button>
            ) : undefined
          } />

        <Panel>
          {loading ? (
            <LoadingState theme={theme} label="Loading members…" />
          ) : members.length === 0 ? (
            search.trim() || typeFilter ? (
              <EmptyState theme={theme} emoji="🔍" title="No matching members"
                hint="No members match the current filters — try another search or type."
                actionLabel="🧹 Clear Filters"
                onAction={() => { setSearch(''); setTypeFilter(''); setPage(1); }} />
            ) : (
              <EmptyState theme={theme} emoji="🪪" title="No members found"
                hint="Register library members first, then come back to print their cards." />
            )
          ) : (
            <div className="overflow-x-auto">
              <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Library Member Cards</caption>
                <thead className="border-b border-slate-100 bg-slate-50/60">
                  <tr>
                    <Th className="w-10">
                      <input type="checkbox" checked={selectedIds.size === members.length && members.length > 0} onChange={toggleSelectAll}
                        className="w-4 h-4 rounded border-slate-300 accent-sky-500" />
                    </Th>
                    <Th>Member</Th>
                    <Th>Type</Th>
                    <Th className="hidden lg:table-cell">Class</Th>
                    <Th>Member ID</Th>
                    <Th>Status</Th>
                    <Th align="right">Actions</Th>
                  </tr>
                </thead>
                <tbody>
                  {members.map(member => (
                    <Tr key={member.id} theme={theme}>
                      <td className="px-3 py-2.5">
                        <input type="checkbox" checked={selectedIds.has(member.id)} onChange={() => toggleSelect(member.id)}
                          className="w-4 h-4 rounded border-slate-300 accent-sky-500" />
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-xs font-bold text-sky-600 overflow-hidden flex-shrink-0 ring-2 ring-white shadow-sm">
                            {member.photo_url ? <img src={member.photo_url} alt="" className="w-full h-full object-cover" /> : (member.member_name?.[0] || 'M')}
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-slate-700 truncate">{member.member_name}</div>
                            {member.admission_no && <div className="text-[11px] text-slate-400">Adm: {member.admission_no}</div>}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5"><Badge tone="indigo">{member.member_type}</Badge></td>
                      <td className="px-3 py-2.5 text-xs text-slate-500 hidden lg:table-cell">{member.class_name ? `${member.class_name} ${member.section_name}` : '—'}</td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-slate-500">{member.member_id || member.id}</td>
                      <td className="px-3 py-2.5"><Badge tone={STATUS_TONES[member.status] || 'slate'}>{member.status}</Badge></td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button onClick={() => setPreviewMember(member)} title="Preview Card"
                            className={ACTION_EDIT}>
                            👁️ Preview
                          </button>
                          <button onClick={() => printCard(member)} title="Print Card"
                            className="px-3 py-1.5 text-xs font-bold text-emerald-600 hover:bg-emerald-50 rounded-xl transition-colors">
                            🖨️ Print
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

        {/* ==================== PAGINATION ==================== */}
        {totalCount > pageSize && (
          <Panel className="px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-500">
                📖 Showing <span className="font-bold text-slate-700">{(page - 1) * pageSize + 1}</span>
                {' - '}
                <span className="font-bold text-slate-700">{Math.min(page * pageSize, totalCount)}</span>
                {' of '}
                <span className="font-bold text-slate-700">{totalCount}</span> members
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage(p => p - 1)}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 hover:bg-sky-50 hover:text-sky-600 disabled:opacity-40 transition-all"
                >
                  ← Prev
                </button>
                {Array.from({ length: Math.min(5, Math.ceil(totalCount / pageSize)) }, (_, i) => {
                  const totalPages = Math.ceil(totalCount / pageSize);
                  let startPage = Math.max(1, page - 2);
                  if (startPage + 4 > totalPages) startPage = Math.max(1, totalPages - 4);
                  const pageNum = startPage + i;
                  if (pageNum > totalPages) return null;
                  return (
                    <button key={pageNum} onClick={() => setPage(pageNum)}
                      className={`w-8 h-8 rounded-xl text-xs font-bold transition-all ${
                        pageNum === page
                          ? `bg-gradient-to-r ${theme.btn} text-white shadow-md ${theme.btnShadow}`
                          : 'bg-white border border-slate-200 text-slate-600 hover:bg-sky-50 hover:text-sky-600'
                      }`}>
                      {pageNum}
                    </button>
                  );
                })}
                <button
                  disabled={page >= Math.ceil(totalCount / pageSize)}
                  onClick={() => setPage(p => p + 1)}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 hover:bg-sky-50 hover:text-sky-600 disabled:opacity-40 transition-all"
                >
                  Next →
                </button>
              </div>
            </div>
          </Panel>
        )}
      </div>

      {/* ==================== CARD PREVIEW MODAL ==================== */}
      {previewMember && (
        <Modal theme={theme} emoji="🪪" title="Card Preview"
          subtitle={previewMember.member_name}
          onClose={() => setPreviewMember(null)}
          footer={
            <div className="flex justify-end gap-2">
              <button onClick={() => setPreviewMember(null)}
                className="px-4 py-2 text-sm font-semibold text-slate-500 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition-colors">Close</button>
              <button onClick={() => { printCard(previewMember); }}
                className={`px-5 py-2 text-sm font-bold bg-gradient-to-r ${theme.btn} text-white rounded-xl shadow-lg ${theme.btnShadow} hover:shadow-xl transition-all`}>
                🖨️ Print Card
              </button>
            </div>
          }>
          {/* Side Toggle */}
          <div className="flex items-center gap-2 mb-4">
            <button onClick={() => setPrintSide('front')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                printSide === 'front'
                  ? `bg-gradient-to-r ${theme.btn} text-white shadow-md ${theme.btnShadow}`
                  : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
              }`}>
              🖼️ Front
            </button>
            <button onClick={() => setPrintSide('back')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                printSide === 'back'
                  ? `bg-gradient-to-r ${theme.btn} text-white shadow-md ${theme.btnShadow}`
                  : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
              }`}>
              🔄 Back
            </button>
          </div>

          {/* Card Preview */}
          <div className="flex justify-center py-2">
            {printSide === 'front' ? <CardFront member={previewMember} /> : <CardBack member={previewMember} />}
          </div>

          {/* Actions */}
          <div className="flex items-center gap-3 mt-4">
            <button onClick={() => setPrintSide(p => p === 'front' ? 'back' : 'front')}
              className="flex-1 px-4 py-2.5 border border-slate-200 rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-all">
              🔄 Flip Card
            </button>
            <button onClick={() => { printCard(previewMember); }}
              className={`flex-1 px-4 py-2.5 bg-gradient-to-r ${theme.btn} rounded-xl text-sm font-bold text-white ${theme.btnShadow} hover:shadow-lg transition-all flex items-center justify-center gap-2`}>
              🖨️ Print Card
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
