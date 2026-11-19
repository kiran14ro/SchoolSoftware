import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { hrApi, schoolSetup } from '../../api';
import { API_URL } from '../../utils/constants';
import { useActiveAcademicYear } from '../../context/AcademicYearContext';
import type { Employee, HRSetting, SchoolProfile } from '../../types';
import {
  THEMES as UI, PageHeader, Panel, SectionTitle, SearchInput, Badge,
  EmptyState, LoadingState, themeInputCls,
} from '../../components/CuteUI';

const inp = themeInputCls(UI.sky);

type CardThemeKey =
  | 'blue' | 'indigo' | 'violet' | 'purple' | 'fuchsia' | 'pink' | 'rose'
  | 'red' | 'orange' | 'amber' | 'emerald' | 'teal' | 'cyan' | 'slate';

interface CardTheme {
  accent: string;
  light: string;
  headerBg: string;
  from: string;
  to: string;
}

/** 14 colour schemes — every swatch is a two-stop gradient, not a flat chip. */
const CARD_THEMES: Record<CardThemeKey, CardTheme> = {
  blue:    { accent: '#2563eb', light: '#dbeafe', headerBg: 'bg-gradient-to-r from-blue-600 to-blue-800',     from: 'from-blue-500',    to: 'to-blue-700' },
  indigo:  { accent: '#4f46e5', light: '#e0e7ff', headerBg: 'bg-gradient-to-r from-indigo-600 to-indigo-800', from: 'from-indigo-500',  to: 'to-indigo-700' },
  violet:  { accent: '#7c3aed', light: '#ede9fe', headerBg: 'bg-gradient-to-r from-violet-600 to-violet-800', from: 'from-violet-500',  to: 'to-violet-700' },
  purple:  { accent: '#9333ea', light: '#f3e8ff', headerBg: 'bg-gradient-to-r from-purple-600 to-purple-800', from: 'from-purple-500',  to: 'to-purple-700' },
  fuchsia: { accent: '#c026d3', light: '#fae8ff', headerBg: 'bg-gradient-to-r from-fuchsia-600 to-fuchsia-800', from: 'from-fuchsia-500', to: 'to-fuchsia-700' },
  pink:    { accent: '#db2777', light: '#fce7f3', headerBg: 'bg-gradient-to-r from-pink-600 to-pink-800',     from: 'from-pink-500',    to: 'to-pink-700' },
  rose:    { accent: '#e11d48', light: '#ffe4e6', headerBg: 'bg-gradient-to-r from-rose-600 to-rose-800',     from: 'from-rose-500',    to: 'to-rose-700' },
  red:     { accent: '#dc2626', light: '#fee2e2', headerBg: 'bg-gradient-to-r from-red-600 to-red-800',       from: 'from-red-500',     to: 'to-red-700' },
  orange:  { accent: '#ea580c', light: '#ffedd5', headerBg: 'bg-gradient-to-r from-orange-600 to-orange-800', from: 'from-orange-500',  to: 'to-orange-700' },
  amber:   { accent: '#d97706', light: '#fef3c7', headerBg: 'bg-gradient-to-r from-amber-500 to-amber-700',   from: 'from-amber-400',   to: 'to-amber-600' },
  emerald: { accent: '#059669', light: '#d1fae5', headerBg: 'bg-gradient-to-r from-emerald-600 to-emerald-800', from: 'from-emerald-500', to: 'to-emerald-700' },
  teal:    { accent: '#0d9488', light: '#ccfbf1', headerBg: 'bg-gradient-to-r from-teal-600 to-teal-800',     from: 'from-teal-500',    to: 'to-teal-700' },
  cyan:    { accent: '#0891b2', light: '#cffafe', headerBg: 'bg-gradient-to-r from-cyan-600 to-cyan-800',     from: 'from-cyan-500',    to: 'to-cyan-700' },
  slate:   { accent: '#475569', light: '#e2e8f0', headerBg: 'bg-gradient-to-r from-slate-600 to-slate-800',   from: 'from-slate-500',   to: 'to-slate-700' },
};

const DEFAULT_SETTINGS: Partial<HRSetting> = {
  staff_id_prefix: 'STF',
  staff_id_padding: 4,
  contract_expiry_alert_days: 30,
  document_expiry_alert_days: 30,
  license_expiry_alert_days: 30,
};

const displayName = (e?: Employee | null) =>
  (e?.full_name || `${e?.first_name || ''} ${e?.middle_name ? e.middle_name + ' ' : ''}${e?.last_name || ''}`.trim()) || '—';

const photoUrl = (e?: Employee | null) =>
  e?.photo ? (e.photo.startsWith('http') ? e.photo : `${API_URL.replace('/api', '')}${e.photo}`) : null;

const assetUrl = (path?: string | null) =>
  path ? (path.startsWith('http') ? path : `${API_URL.replace('/api', '')}${path}`) : null;

/** Deterministic QR-looking placeholder — a pattern block, not a scannable code. */
const QR_GRID: boolean[][] = (() => {
  let seed = 20250815;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const grid: boolean[][] = [];
  for (let r = 0; r < 7; r += 1) {
    const row: boolean[] = [];
    for (let c = 0; c < 7; c += 1) row.push(rnd() > 0.48);
    grid.push(row);
  }
  const finder = (r0: number, c0: number) => {
    for (let r = 0; r < 3; r += 1) {
      for (let c = 0; c < 3; c += 1) grid[r0 + r][c0 + c] = r === 1 || c === 1;
    }
  };
  finder(0, 0); finder(0, 4); finder(4, 0);
  return grid;
})();

function QrPlaceholder({ size = 34, accent }: { size?: number; accent: string }) {
  const cell = Math.floor(size / 7);
  return (
    <div className="flex flex-col items-center gap-0.5"
      style={{ width: cell * 7 + 6, height: cell * 7 + 6 }}
      title="QR code placeholder">
      <div className="p-[3px] bg-white rounded-sm border"
        style={{ borderColor: accent, display: 'grid', gridTemplateColumns: `repeat(7, ${cell}px)` }}>
        {QR_GRID.map((row, r) => row.map((on, c) => (
          <span key={`${r}-${c}`} style={{ width: cell, height: cell, background: on ? '#0f172a' : 'transparent' }} />
        )))}
      </div>
      <span className="text-[5px] uppercase tracking-wider" style={{ color: accent }}>QR</span>
    </div>
  );
}

function CardLine({ label, value }: { label: string; value?: string | null; accent?: string }) {
  return (
    <div className="flex items-baseline gap-1 min-w-0">
      <span className="text-[7px] text-gray-400 uppercase tracking-wider font-medium flex-shrink-0">{label}</span>
      <span className="text-[9px] font-semibold text-gray-800 truncate">{value && String(value).trim() ? value : '-'}</span>
    </div>
  );
}

/* ------------------------------ card ----------------------------- */

interface CardProps {
  staff: Employee;
  school: SchoolProfile | null;
  yearName: string;
  t: CardTheme;
}

function StaffCardFront({ staff, school, yearName, t }: CardProps) {
  const photo = photoUrl(staff);
  const logo = assetUrl(school?.logo);
  const validity = staff.contract_end_date || yearName;

  return (
    <div className="w-full h-full flex flex-col relative bg-white">
      <div className={`${t.headerBg} px-3 py-2 flex items-center gap-2 relative overflow-hidden`}>
        <div className="absolute -top-4 -right-4 w-16 h-16 bg-white/10 rounded-full blur-xl" />
        <div className="w-10 h-10 bg-white/20 rounded-lg flex items-center justify-center backdrop-blur-sm border border-white/20 overflow-hidden flex-shrink-0">
          {logo ? <img src={logo} alt="" className="w-full h-full object-contain" /> : <span className="text-lg">🏫</span>}
        </div>
        <div className="flex-1 min-w-0 relative z-10">
          <p className="text-white font-bold text-[13px] leading-tight truncate drop-shadow-sm">{school?.name || 'School Name'}</p>
          <p className="text-white/70 text-[8px] truncate">{school?.address || 'School Address'}</p>
        </div>
        <div className="bg-white/20 backdrop-blur-sm px-2 py-0.5 rounded-md border border-white/20 flex-shrink-0">
          <p className="text-white text-[7px] font-bold uppercase tracking-wider">Staff ID</p>
        </div>
      </div>

      <div className="flex-1 flex bg-white min-h-0">
        <div className="w-[104px] flex-shrink-0 flex flex-col items-center justify-center p-2 border-r border-dashed" style={{ borderColor: t.light }}>
          {photo ? (
            <img src={photo} alt="" className="w-[74px] h-[88px] rounded-lg object-cover border-2 shadow-sm" style={{ borderColor: t.accent }} />
          ) : (
            <div className="w-[74px] h-[88px] rounded-lg flex items-center justify-center text-2xl font-black text-white shadow-lg"
              style={{ background: `linear-gradient(135deg, ${t.accent}, ${t.accent}cc)` }}>
              {staff.first_name?.[0]}{staff.last_name?.[0]}
            </div>
          )}
          <p className="text-[7px] text-gray-400 mt-1 text-center">Photo</p>
        </div>

        <div className="flex-1 p-2.5 flex flex-col justify-between min-w-0">
          <div className="space-y-1">
            <h4 className="font-extrabold text-gray-900 text-[13px] leading-tight truncate">{displayName(staff)}</h4>
            <p className="text-[9px] truncate" style={{ color: t.accent }}>
              {staff.designation_name || 'Staff'}
              {staff.department_name ? ` · ${staff.department_name}` : ''}
            </p>
            <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 mt-1">
              <CardLine label="Code" value={staff.employee_code} accent={t.accent} />
              <CardLine label="Phone" value={staff.phone} accent={t.accent} />
              <CardLine label="Dept" value={staff.department_name} accent={t.accent} />
              <CardLine label="Type" value={staff.staff_type_name || staff.employment_type} accent={t.accent} />
            </div>
          </div>
          <div className="flex items-end justify-between gap-2 mt-1 pt-1 border-t" style={{ borderColor: t.light }}>
            <div className="min-w-0">
              <p className="text-[7px] text-gray-400 uppercase tracking-wider">Valid until</p>
              <p className="text-[9px] font-bold truncate" style={{ color: t.accent }}>{validity}</p>
            </div>
            <QrPlaceholder size={26} accent={t.accent} />
          </div>
        </div>
      </div>
    </div>
  );
}

function StaffCardBack({ staff, school, yearName, t }: CardProps) {
  const authority = school?.principal_name || 'Authorised Signatory';
  return (
    <div className="w-full h-full flex flex-col bg-white">
      <div className={`${t.headerBg} px-3 py-1.5 flex items-center justify-between`}>
        <p className="text-white font-bold text-[10px] truncate">{school?.name || 'School Name'}</p>
        <p className="text-white/80 text-[7px] flex-shrink-0">Staff ID Card - Back</p>
      </div>
      <div className="flex-1 p-3 space-y-2 min-h-0">
        <div className="space-y-1">
          <p className="text-[9px] font-bold text-gray-700 uppercase tracking-wider">Employment Details</p>
          <div className="grid grid-cols-2 gap-x-4 gap-y-0.5">
            <CardLine label="Code" value={staff.employee_code} accent={t.accent} />
            <CardLine label="Department" value={staff.department_name} accent={t.accent} />
            <CardLine label="Designation" value={staff.designation_name} accent={t.accent} />
            <CardLine label="Employment" value={staff.employment_type} accent={t.accent} />
            <CardLine label="Joined" value={staff.joining_date} accent={t.accent} />
            <CardLine label="Shift" value={staff.shift} accent={t.accent} />
          </div>
        </div>
        <div className="space-y-1">
          <p className="text-[9px] font-bold text-gray-700 uppercase tracking-wider">Contact</p>
          <p className="text-[9px] text-gray-600 truncate">{staff.phone || '-'} · {staff.email || '-'}</p>
          <p className="text-[8px] text-gray-500 truncate">{staff.address || [staff.perm_municipality, staff.perm_district].filter(Boolean).join(', ') || '-'}</p>
        </div>
        <div className="flex items-end justify-between gap-2 pt-1 border-t" style={{ borderColor: t.light }}>
          <div className="min-w-0">
            <p className="text-[7px] text-gray-400">Authorised by</p>
            <p className="text-[8px] font-semibold text-gray-700 truncate">{authority}</p>
            <p className="text-[7px] text-gray-400 truncate mt-0.5">{school?.phone || 'N/A'}</p>
          </div>
          <div className="text-right flex-shrink-0">
            <p className="text-[7px] text-gray-400">Valid for academic year</p>
            <p className="text-[8px] font-semibold" style={{ color: t.accent }}>{yearName}</p>
            <QrPlaceholder size={20} accent={t.accent} />
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------ page ----------------------------- */

export default function StaffIdCardPage() {
  const { currentYear } = useActiveAcademicYear();
  const yearName = currentYear?.name || '—';

  const [school, setSchool] = useState<SchoolProfile | null>(null);
  const [hrSettings, setHrSettings] = useState<Partial<HRSetting>>(DEFAULT_SETTINGS);
  const [staff, setStaff] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [theme, setTheme] = useState<CardThemeKey>('blue');
  const [showFront, setShowFront] = useState(true);

  const frontRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    schoolSetup.getProfile()
      .then(r => setSchool(r.data))
      .catch(() => {});
    hrApi.settings.get()
      .then(r => setHrSettings({ ...DEFAULT_SETTINGS, ...(r?.data || {}) }))
      .catch(() => {});
    hrApi.employees.list({ page_size: 200 })
      .then((res: any) => setStaff(Array.isArray(res?.data?.results) ? res.data.results : []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  /* filter option lists are derived from the loaded staff — never hardcoded */
  const departments = useMemo(
    () => Array.from(new Set(staff.map(e => (e.department_name || '').trim()).filter(Boolean))).sort(),
    [staff],
  );

  const staffTypes = useMemo(() => {
    const values = new Map<string, number>();
    for (const e of staff) {
      const label = (e.staff_type_name || e.staff_type_category || '').trim();
      if (label) values.set(label, (values.get(label) || 0) + 1);
    }
    return Array.from(values.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([name, count]) => ({ name, count }));
  }, [staff]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return staff.filter(e => {
      if (deptFilter && (e.department_name || '') !== deptFilter) return false;
      if (typeFilter && (e.staff_type_name || e.staff_type_category || '') !== typeFilter) return false;
      if (!q) return true;
      return [displayName(e), e.employee_code, e.department_name, e.designation_name, e.phone]
        .filter(Boolean).some(v => String(v).toLowerCase().includes(q));
    });
  }, [staff, search, deptFilter, typeFilter]);

  const current = useMemo(
    () => staff.find(e => e.id === selectedId) || filtered[0] || null,
    [staff, selectedId, filtered],
  );

  const selectedStaff = useMemo(() => filtered.filter(e => selectedIds.has(e.id)), [filtered, selectedIds]);
  const t = CARD_THEMES[theme];

  const toggleSelect = useCallback((id: number) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }, []);

  const toggleSelectAll = useCallback(() => {
    setSelectedIds(prev => {
      if (filtered.length > 0 && filtered.every(s => prev.has(s.id))) return new Set<number>();
      return new Set(filtered.map(s => s.id));
    });
  }, [filtered]);

  const isAllSelected = filtered.length > 0 && filtered.every(s => selectedIds.has(s.id));
  const isPartial = filtered.some(s => selectedIds.has(s.id)) && !isAllSelected;

  /* ------------------------- print machinery ------------------------
     Mirrors src/pages/IdCardDesigner.tsx: a hidden offscreen iframe is
     written into with document.write() and printed after a short delay,
     so no popup blocker can interfere.
  ------------------------------------------------------------------ */

  const openPrintIframe = useCallback((html: string) => {
    let iframe = iframeRef.current;
    if (!iframe) {
      iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.left = '-9999px';
      iframe.style.top = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = 'none';
      document.body.appendChild(iframe);
      iframeRef.current = iframe;
    }
    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc) return;
    doc.open();
    doc.write(html);
    doc.close();
    setTimeout(() => iframe?.contentWindow?.print(), 500);
  }, []);

  const getParentStyles = () =>
    Array.from(document.querySelectorAll('style, link[rel="stylesheet"][href]'))
      .map(el => el.outerHTML).join('');

  const PRINT_STYLE = `<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">
<style>
 *{margin:0;padding:0;box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
 body{background:#eef2f7;font-family:'Inter',sans-serif;padding:10mm}
 .print-sheet{page-break-after:always}
 .print-head{display:flex;align-items:center;gap:12px;padding-bottom:10px;margin-bottom:12px;border-bottom:2px solid #e2e8f0}
 .head-logo{width:44px;height:44px;border-radius:12px;background:linear-gradient(135deg,#f43f5e,#ec4899,#d946ef);box-shadow:0 4px 12px rgba(244,63,94,.35);display:flex;align-items:center;justify-content:center;font-size:22px;flex-shrink:0}
 .head-text{flex:1;min-width:0}
 .head-text h1{font-size:17px;font-weight:800;color:#0f172a;letter-spacing:-0.01em}
 .head-text p{font-size:9px;color:#64748b;margin-top:2px}
 .head-badge{font-size:8px;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;color:#be123c;background:#ffe4e6;border:1px solid #fecdd3;padding:5px 10px;border-radius:999px;flex-shrink:0}
 .print-staff{display:inline-flex;align-items:center;gap:6px;font-size:10px;font-weight:700;color:#334155;background:#f8fafc;border:1px solid #e2e8f0;padding:4px 12px;border-radius:999px;margin-bottom:12px}
 .print-cards{display:flex;gap:16px;justify-content:center;align-items:flex-start}
 .print-pane{display:flex;flex-direction:column;align-items:center;gap:6px}
 .pane-tag{font-size:7px;font-weight:800;letter-spacing:1px;text-transform:uppercase;color:#64748b;background:#f1f5f9;border:1px solid #e2e8f0;padding:2px 9px;border-radius:999px}
 .id-card{width:3.375in;height:2.125in;border-radius:9px;overflow:hidden;box-shadow:0 3px 12px rgba(15,23,42,.12);border:1px solid #e2e8f0;background:#fff;flex-shrink:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
 .print-foot{display:flex;justify-content:space-between;align-items:center;font-size:8px;color:#94a3b8;margin-top:12px;padding-top:8px;border-top:1px dashed #cbd5e1}
 @media print{body{background:#fff;margin:0;padding:6mm}.print-sheet{page-break-after:auto}.id-card{box-shadow:none}}
 @page{size:A4 portrait;margin:8mm}
 </style>`;

  const makeCardSheet = (frontHtml: string, backHtml: string, name: string, code: string) => `
<div class="print-sheet">
  <div class="print-head">
    <div class="head-logo">🪪</div>
    <div class="head-text">
      <h1>${school?.name || 'School Name'}</h1>
      <p>${[school?.address, school?.phone].filter(Boolean).join(' • ') || 'Staff Identity Card'}</p>
    </div>
    <div class="head-badge">🪪 Staff ID Card</div>
  </div>
  <div class="print-staff">👤 ${name} · ${code}</div>
  <div class="print-cards">
    <div class="print-pane">
      <div class="pane-tag">Front Side</div>
      <div class="id-card">${frontHtml}</div>
    </div>
    <div class="print-pane">
      <div class="pane-tag">Back Side</div>
      <div class="id-card">${backHtml}</div>
    </div>
  </div>
  <div class="print-foot">
    <span>Valid Academic Year: ${yearName}</span>
    <span>Issued: ${new Date().toLocaleDateString()}</span>
  </div>
</div>`;

  const docShell = (title: string, content: string) =>
    `<!DOCTYPE html><html><head><title>${title}</title>${getParentStyles()}${PRINT_STYLE}</head><body>${content}</body></html>`;

  const buildCardsHtml = useCallback((list: Employee[]) => {
    if (!list.length) return '';
    const container = document.createElement('div');
    container.style.position = 'fixed';
    container.style.left = '-9999px';
    container.style.top = '0';
    document.body.appendChild(container);

    const cards: { front: string; back: string }[] = [];
    for (const s of list) {
      const frontDiv = document.createElement('div');
      frontDiv.style.width = '337.5px';
      frontDiv.style.height = '212.5px';
      frontDiv.style.overflow = 'hidden';
      frontDiv.style.background = 'white';
      container.appendChild(frontDiv);
      const frontRoot = createRoot(frontDiv);
      flushSync(() => { frontRoot.render(<StaffCardFront staff={s} school={school} yearName={yearName} t={t} />); });

      const backDiv = document.createElement('div');
      backDiv.style.width = '337.5px';
      backDiv.style.height = '212.5px';
      backDiv.style.overflow = 'hidden';
      backDiv.style.background = 'white';
      container.appendChild(backDiv);
      const backRoot = createRoot(backDiv);
      flushSync(() => { backRoot.render(<StaffCardBack staff={s} school={school} yearName={yearName} t={t} />); });

      cards.push({ front: frontDiv.innerHTML, back: backDiv.innerHTML });
      frontRoot.unmount();
      backRoot.unmount();
    }
    document.body.removeChild(container);
    return cards
      .map((c, i) => makeCardSheet(c.front, c.back, displayName(list[i]), list[i].employee_code || '—'))
      .join('');
  }, [school, yearName, t]);

  const printSingle = useCallback(() => {
    if (!current) return;
    const frontHtml = frontRef.current?.innerHTML || '';
    const backHtml = backRef.current?.innerHTML || '';
    openPrintIframe(docShell(
      `Staff ID - ${displayName(current)}`,
      makeCardSheet(frontHtml, backHtml, displayName(current), current.employee_code || '—'),
    ));
  }, [current, school, yearName, t]);

  const printList = useCallback((list: Employee[], label: string) => {
    if (!list.length) return;
    const html = buildCardsHtml(list);
    if (!html) return;
    openPrintIframe(docShell(`Staff ID Cards - ${label}`, html));
  }, [buildCardsHtml]);

  const buttonCls = 'px-4 py-2 bg-white/80 backdrop-blur-md border border-white text-sky-700 text-xs font-bold rounded-full shadow-md shadow-sky-100/50 hover:shadow-lg hover:-translate-y-0.5 active:scale-95 transition-all disabled:opacity-40';
  const primaryCls = 'px-4 py-2 bg-gradient-to-r from-sky-500 to-indigo-500 text-white text-xs font-bold rounded-full shadow-lg shadow-sky-200/50 hover:shadow-xl hover:scale-105 active:scale-95 transition-all disabled:opacity-40';

  return (
    <div className="animate-fadeIn space-y-2.5">
      <PageHeader dense theme={UI.sky} emoji="🪪" title="Staff ID Card"
        subtitle="Design and print staff identification cards"
        badge={{ emoji: '🪪', value: filtered.length, label: 'Staff' }} />

      <div className="flex flex-wrap items-center justify-end gap-2">
        <button onClick={() => setShowFront(f => !f)} className={buttonCls}>
          🔄 {showFront ? 'Show Back' : 'Show Front'}
        </button>
        <button onClick={() => printList(selectedStaff, `${selectedStaff.length} Selected`)} disabled={selectedStaff.length === 0} className={primaryCls}>
          🖨️ Print Selected ({selectedStaff.length})
        </button>
        <button onClick={printSingle} disabled={!current} className={buttonCls}>
          🖨️ Print Single
        </button>
        <button onClick={() => printList(filtered, `All ${filtered.length}`)} disabled={filtered.length === 0} className={primaryCls}>
          🖨️ Print All ({filtered.length})
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
        <div className="space-y-2.5">
          <Panel className="p-2.5">
            <div className="space-y-3">
              <SearchInput value={search} onChange={setSearch} placeholder="Search staff…" />
              <div className="grid grid-cols-2 gap-2">
                <select value={deptFilter} onChange={e => setDeptFilter(e.target.value)} className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'}>
                  <option value="">All Departments</option>
                  {departments.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
                <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)} className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'}>
                  <option value="">All Staff Types</option>
                  {staffTypes.map(s => <option key={s.name} value={s.name}>{s.name} ({s.count})</option>)}
                </select>
              </div>
            </div>
          </Panel>

          <Panel>
            <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-slate-700 font-heading">🧑‍🏫 Staff ({filtered.length})</h3>
              {selectedIds.size > 0 && <Badge tone="sky">✔️ {selectedIds.size} selected</Badge>}
            </div>
            <div className="px-3.5 py-1.5 border-b border-slate-100 flex items-center gap-2">
              <button onClick={toggleSelectAll} className="flex items-center gap-2 text-xs font-bold text-slate-600 hover:text-sky-600 transition-colors">
                <div className={`w-4 h-4 rounded-md border-2 flex items-center justify-center transition-all ${isAllSelected ? 'bg-sky-500 border-sky-500' : isPartial ? 'bg-sky-200 border-sky-400' : 'border-slate-300 hover:border-sky-400'}`}>
                  {isAllSelected && <span className="text-white text-[10px] font-black leading-none">✓</span>}
                  {isPartial && !isAllSelected && <div className="w-2 h-0.5 bg-sky-500 rounded" />}
                </div>
                {isAllSelected ? 'Deselect All' : 'Select All'}
              </button>
            </div>
            <div className="max-h-[440px] overflow-y-auto divide-y divide-slate-50">
              {loading ? (
                <LoadingState theme={UI.sky} label="Loading staff…" />
              ) : filtered.length === 0 ? (
                <EmptyState theme={UI.sky} emoji="🧑‍🏫" title="No staff found"
                  hint="Try a different search, department or staff type." />
              ) : filtered.map(s => {
                const active = current?.id === s.id;
                const checked = selectedIds.has(s.id);
                const photo = photoUrl(s);
                return (
                  <div key={s.id}
                    className={`flex items-center gap-3 px-3.5 py-1.5 transition-all ${active ? 'bg-sky-50 border-l-4 border-sky-500' : 'hover:bg-sky-50/50'}`}>
                    <button onClick={() => toggleSelect(s.id)} className="flex-shrink-0">
                      <div className={`w-5 h-5 rounded-md border-2 flex items-center justify-center transition-all ${checked ? 'bg-sky-500 border-sky-500' : 'border-slate-300 hover:border-sky-400'}`}>
                        {checked && <span className="text-white text-xs font-black leading-none">✓</span>}
                      </div>
                    </button>
                    <button onClick={() => setSelectedId(s.id)} className="flex-1 flex items-center gap-3 text-left min-w-0">
                      {photo ? (
                        <img src={photo} alt="" className="w-8 h-8 rounded-xl object-cover ring-2 ring-white shadow-md flex-shrink-0" />
                      ) : (
                        <div className={`w-8 h-8 rounded-xl flex items-center justify-center text-sm font-bold text-white bg-gradient-to-br ${t.from} ${t.to} shadow-md ring-2 ring-white flex-shrink-0`}>
                          {s.first_name?.[0]}{s.last_name?.[0]}
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <p className={`text-sm font-bold truncate ${active ? 'text-sky-700' : 'text-slate-700'}`}>{displayName(s)}</p>
                        <p className="text-[10px] text-slate-400 font-mono truncate">
                          {s.employee_code}{s.department_name ? ` · ${s.department_name}` : ''}
                        </p>
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          </Panel>
        </div>

        <div className="lg:col-span-2 space-y-2.5">
          <Panel className="p-2.5">
            <SectionTitle emoji="🎨" title="Card Theme" sub="14 colour schemes — pick your favourite 🌈" />
            <div className="mt-3 grid grid-cols-7 gap-2">
              {(Object.keys(CARD_THEMES) as CardThemeKey[]).map(key => (
                <button key={key} onClick={() => setTheme(key)} title={key}
                  className="group flex flex-col items-center gap-1 rounded-2xl p-1 transition-all hover:bg-slate-50">
                  <span className={`h-8 w-8 rounded-xl bg-gradient-to-br shadow-sm transition-all ${
                    CARD_THEMES[key].from} ${CARD_THEMES[key].to} ${
                    theme === key ? 'ring-2 ring-offset-2 ring-sky-400 scale-110' : 'group-hover:scale-105'
                  }`} />
                  <span className={`text-[9px] font-bold capitalize ${theme === key ? 'text-sky-600' : 'text-slate-400'}`}>
                    {key}
                  </span>
                </button>
              ))}
            </div>
            <p className="mt-2 text-[10px] text-slate-400">
              🎯 Selected: <b className="capitalize" style={{ color: CARD_THEMES[theme].accent }}>{theme}</b>
              <span className="ml-1">· preview updates instantly</span>
            </p>
          </Panel>

          <Panel className="bg-gradient-to-br from-sky-50/70 to-indigo-50/50 p-5 flex flex-col items-center min-h-[340px]">
            <div className="self-start mb-4">
              <SectionTitle emoji="🖼️" title={`Card Preview — ${showFront ? 'Front' : 'Back'}`}
                sub={current ? `${displayName(current)} · ${current.employee_code}` : 'No staff selected'} />
            </div>
            {current ? (
              <div className="w-[337.5px] h-[212.5px] rounded-2xl overflow-hidden shadow-2xl ring-4 ring-white relative bg-white">
                {showFront
                  ? <StaffCardFront staff={current} school={school} yearName={yearName} t={t} />
                  : <StaffCardBack staff={current} school={school} yearName={yearName} t={t} />}
              </div>
            ) : (
              <div className="flex-1 flex items-center justify-center w-full">
                <EmptyState theme={UI.sky} emoji="🪪" title="Select a staff member to preview"
                  hint="Pick someone from the list on the left to see their ID card." />
              </div>
            )}
            {current && (
              <div className="mt-4 flex items-center gap-3 flex-wrap justify-center text-[10px] text-slate-400 font-medium">
                <Badge tone="slate">📐 3.375&quot; × 2.125&quot; (CR-80)</Badge>
                <Badge tone="sky">🏫 {current.department_name || 'No department'}</Badge>
                <Badge tone="violet">🆔 {current.employee_code}</Badge>
                <Badge tone="emerald">
                  🗓️ Valid: {current.contract_end_date || yearName}
                </Badge>
                <Badge tone="amber">
                  🔔 Contract alert: {hrSettings.contract_expiry_alert_days ?? 30}d
                </Badge>
                <Badge tone="indigo">
                  🏷️ {hrSettings.staff_id_prefix || 'STF'}{(hrSettings.staff_id_padding ?? 4)}
                </Badge>
              </div>
            )}
          </Panel>
        </div>
      </div>

      {current && (
        <>
          <div ref={frontRef} className="fixed -left-[9999px] top-0 w-[337.5px] h-[212.5px] overflow-hidden bg-white">
            <StaffCardFront staff={current} school={school} yearName={yearName} t={t} />
          </div>
          <div ref={backRef} className="fixed -left-[9999px] top-0 w-[337.5px] h-[212.5px] overflow-hidden bg-white">
            <StaffCardBack staff={current} school={school} yearName={yearName} t={t} />
          </div>
        </>
      )}
    </div>
  );
}
