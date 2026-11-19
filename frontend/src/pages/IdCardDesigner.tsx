import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { students as studentsApi, classrooms as classroomsApi, sections as sectionsApi, schoolSetup } from '../api';
import { API_URL } from '../utils/constants';
import {
  THEMES as UI, PageHeader, Panel, SectionTitle, SearchInput, Badge,
  EmptyState, LoadingState, themeInputCls,
} from '../components/CuteUI';

const inp = themeInputCls(UI.sky);

type ThemeKey = 'blue' | 'green' | 'purple' | 'red' | 'slate' | 'indigo';

const THEMES: Record<ThemeKey, { accent: string; light: string; headerBg: string; from: string; to: string }> = {
  blue:   { accent: '#2563eb', light: '#dbeafe', headerBg: 'bg-gradient-to-r from-[#075985] to-[#075985]',   from: 'from-[#075985]',   to: 'to-[#075985]' },
  green:  { accent: '#059669', light: '#d1fae5', headerBg: 'bg-gradient-to-r from-emerald-600 to-emerald-700', from: 'from-emerald-600', to: 'to-emerald-700' },
  purple: { accent: '#9333ea', light: '#ede9fe', headerBg: 'bg-gradient-to-r from-purple-600 to-purple-700', from: 'from-purple-600', to: 'to-purple-700' },
  red:    { accent: '#dc2626', light: '#fee2e2', headerBg: 'bg-gradient-to-r from-red-600 to-red-700',     from: 'from-red-600',    to: 'to-red-700' },
  slate:  { accent: '#475569', light: '#e2e8f0', headerBg: 'bg-gradient-to-r from-slate-600 to-slate-700',  from: 'from-slate-600',  to: 'to-slate-700' },
  indigo: { accent: '#4f46e5', light: '#e0e7ff', headerBg: 'bg-gradient-to-r from-[#075985] to-[#075985]', from: 'from-[#075985]', to: 'to-[#075985]' },
};

function IdCardFront({ student, school, t }: { student: any; school: any; t: typeof THEMES.blue }) {
  const photoUrl = student?.photo ? (student.photo.startsWith('http') ? student.photo : `${API_URL.replace('/api', '')}${student.photo}`) : null;
  const logoUrl = school?.logo ? (school.logo.startsWith('http') ? school.logo : `${API_URL.replace('/api', '')}${school.logo}`) : null;

  return (
    <div className="w-full h-full flex flex-col relative">
      <div className={`${t.headerBg} px-3 py-2 flex items-center gap-2.5 relative overflow-hidden`}>
        <div className="absolute -top-4 -right-4 w-16 h-16 bg-white/10 rounded-full blur-xl" />
        <div className="w-10 h-10 bg-white/20 rounded-lg flex items-center justify-center backdrop-blur-sm border border-white/20 overflow-hidden flex-shrink-0">
          {logoUrl ? <img src={logoUrl} alt="" className="w-full h-full object-contain" /> : (
            <svg className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M4.26 10.147a60.438 60.438 0 0 0-.491 6.347A48.62 48.62 0 0 1 12 20.904a48.62 48.62 0 0 1 8.232-4.41 60.46 60.46 0 0 0-.491-6.347m-15.482 0a50.636 50.636 0 0 0-2.658-.813A59.906 59.906 0 0 1 12 3.493a59.903 59.903 0 0 1 10.399 5.84c-.896.248-1.783.52-2.658.814m-15.482 0A50.717 50.717 0 0 1 12 13.489a50.702 50.702 0 0 1 7.74-3.342" /></svg>
          )}
        </div>
        <div className="flex-1 min-w-0 relative z-10">
          <p className="text-white font-bold text-[13px] leading-tight truncate drop-shadow-sm">{school?.name || 'School Name'}</p>
          <p className="text-white/70 text-[8px] truncate">{school?.address || 'School Address'}</p>
        </div>
        <div className="bg-white/20 backdrop-blur-sm px-2 py-0.5 rounded-md border border-white/20 flex-shrink-0">
          <p className="text-white text-[7px] font-bold uppercase tracking-wider">ID Card</p>
        </div>
      </div>

      <div className="flex-1 flex bg-white">
        <div className="w-[100px] flex-shrink-0 flex flex-col items-center justify-center p-2 border-r border-dashed" style={{ borderColor: t.light }}>
          {photoUrl ? (
            <img src={photoUrl} alt="" className="w-[72px] h-[84px] rounded-lg object-cover border-2 shadow-sm" style={{ borderColor: t.accent }} />
          ) : (
            <div className="w-[72px] h-[84px] rounded-lg flex items-center justify-center text-2xl font-black text-white shadow-lg" style={{ background: `linear-gradient(135deg, ${t.accent}, ${t.accent}cc)` }}>
              {student.first_name?.[0]}{student.last_name?.[0]}
            </div>
          )}
          <p className="text-[7px] text-gray-400 mt-1 text-center">Photo</p>
        </div>

        <div className="flex-1 p-2.5 flex flex-col justify-between">
          <div className="space-y-1">
            <h4 className="font-extrabold text-gray-900 text-[13px] leading-tight truncate">{student.full_name || `${student.first_name} ${student.last_name}`}</h4>
            {student.nepali_name && <p className="text-[9px] text-gray-500 truncate" style={{ fontFamily: 'Noto Sans Devanagari, sans-serif' }}>{student.nepali_name}</p>}
            <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 mt-1.5">
              <InfoRow label="Adm No" value={student.admission_no} color={t.accent} />
              <InfoRow label="Roll No" value={student.roll_no || '-'} color={t.accent} />
              <InfoRow label="Class" value={student.class_room_name || '-'} color={t.accent} />
              <InfoRow label="Section" value={student.section_name || '-'} color={t.accent} />
              <InfoRow label="Gender" value={student.gender === 'M' ? 'Male' : student.gender === 'F' ? 'Female' : '-'} color={t.accent} />
              <InfoRow label="Blood" value={student.blood_group || '-'} color={t.accent} />
            </div>
          </div>
          <div className="flex items-center gap-1 mt-1 pt-1 border-t" style={{ borderColor: t.light }}>
            <svg className="w-2.5 h-2.5 flex-shrink-0" style={{ color: t.accent }} fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 0 0 2.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 0 1-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 0 0-1.091-.852H4.5A2.25 2.25 0 0 0 2.25 4.5v2.25Z" /></svg>
            <span className="text-[8px] text-gray-500 truncate">{school?.phone || 'N/A'}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function IdCardBack({ student, school, t }: { student: any; school: any; t: typeof THEMES.blue }) {
  return (
    <div className="w-full h-full flex flex-col bg-white">
      <div className={`${t.headerBg} px-3 py-1.5 flex items-center justify-between`}>
        <p className="text-white font-bold text-[10px]">{school?.name || 'School Name'}</p>
        <p className="text-white/80 text-[7px]">ID Card - Back</p>
      </div>
      <div className="flex-1 p-3 space-y-2">
        <div className="space-y-1">
          <p className="text-[9px] font-bold text-gray-700 uppercase tracking-wider">Guardian Information</p>
          <div className="grid grid-cols-2 gap-x-4 gap-y-0.5">
            <InfoRow label="Father" value={student.father_name || '-'} color={t.accent} />
            <InfoRow label="Father Phone" value={student.father_phone || '-'} color={t.accent} />
            <InfoRow label="Mother" value={student.mother_name || '-'} color={t.accent} />
            <InfoRow label="Guardian" value={student.guardian_name || '-'} color={t.accent} />
          </div>
        </div>
        <div className="space-y-1">
          <p className="text-[9px] font-bold text-gray-700 uppercase tracking-wider">Address</p>
          <p className="text-[9px] text-gray-600">{student.address || `${student.perm_municipality || ''}, ${student.perm_district || ''}`.replace(/^,\s*/, '') || '-'}</p>
        </div>
        <div className="flex items-center justify-between pt-1 border-t" style={{ borderColor: t.light }}>
          <div className="text-[7px] text-gray-400 space-y-0.5">
            <p>Emergency: {student.guardian_phone || student.father_phone || '-'}</p>
            {student.phone && <p>Student: {student.phone}</p>}
          </div>
          <div className="text-right">
            <p className="text-[7px] text-gray-400">Valid for academic year</p>
            <p className="text-[8px] font-semibold" style={{ color: t.accent }}>{school?.academic_year_name || '2081/2082'}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function InfoRow({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="flex items-baseline gap-1">
      <span className="text-[7px] text-gray-400 uppercase tracking-wider font-medium">{label}</span>
      <span className="text-[9px] font-semibold text-gray-800 truncate">{value}</span>
    </div>
  );
}

export default function IdCardDesigner() {
  const [school, setSchool] = useState<any>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [students, setStudents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [sectionFilter, setSectionFilter] = useState('');
  const [classes, setClasses] = useState<any[]>([]);
  const [sections, setSections] = useState<any[]>([]);
  const [theme, setTheme] = useState<ThemeKey>('blue');
  const [showFront, setShowFront] = useState(true);
  const cardRef = useRef<HTMLDivElement>(null);
  const frontRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    schoolSetup.getProfile().then(r => setSchool(r.data)).catch(() => {});
    Promise.all([
      studentsApi.list({ page_size: 200 }).catch(() => ({ data: { results: [] } })),
      classroomsApi.list({ page_size: 100 }).catch(() => ({ data: { results: [] } })),
      sectionsApi.list({ page_size: 100 }).catch(() => ({ data: { results: [] } })),
    ]).then(([sRes, cRes, secRes]: any) => {
      setStudents(sRes.data.results || []);
      setClasses(cRes.data.results || []);
      setSections(secRes.data.results || []);
      setLoading(false);
    });
  }, []);

  const filtered = useMemo(() => {
    let list = students;
    if (search) list = list.filter(s => (s.full_name || `${s.first_name} ${s.last_name}`).toLowerCase().includes(search.toLowerCase()) || s.admission_no?.toLowerCase().includes(search.toLowerCase()));
    if (classFilter) list = list.filter(s => String(s.current_class) === classFilter);
    if (sectionFilter) list = list.filter(s => String(s.section) === sectionFilter);
    return list;
  }, [students, search, classFilter, sectionFilter]);

  const student = useMemo(() => students.find(s => s.id === selectedId) || filtered[0], [students, selectedId, filtered]);
  const t = THEMES[theme];

  const selectedStudents = useMemo(() => students.filter(s => selectedIds.has(s.id)), [students, selectedIds]);

  const toggleSelect = useCallback((id: number) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }, []);

  const toggleSelectAll = useCallback(() => {
    setSelectedIds(prev => {
      if (prev.size === filtered.length) return new Set();
      return new Set(filtered.map(s => s.id));
    });
  }, [filtered]);

  const isAllSelected = filtered.length > 0 && filtered.every(s => selectedIds.has(s.id));
  const isPartial = filtered.some(s => selectedIds.has(s.id)) && !isAllSelected;

  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const openPrintIframe = (html: string) => {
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
  };

  const getParentStyles = () => Array.from(document.querySelectorAll('style, link[rel="stylesheet"][href]')).map(el => el.outerHTML).join('');

  const PRINT_STYLE = `<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=Noto+Sans+Devanagari:wght@400;600;700&display=swap" rel="stylesheet">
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
.print-student{display:inline-flex;align-items:center;gap:6px;font-size:10px;font-weight:700;color:#334155;background:#f8fafc;border:1px solid #e2e8f0;padding:4px 12px;border-radius:999px;margin-bottom:12px}
.print-cards{display:flex;gap:16px;justify-content:center;align-items:flex-start}
.print-pane{display:flex;flex-direction:column;align-items:center;gap:6px}
.pane-tag{font-size:7px;font-weight:800;letter-spacing:1px;text-transform:uppercase;color:#64748b;background:#f1f5f9;border:1px solid #e2e8f0;padding:2px 9px;border-radius:999px}
.id-card{width:3.375in;height:2.125in;border-radius:9px;overflow:hidden;box-shadow:0 3px 12px rgba(15,23,42,.12);border:1px solid #e2e8f0;background:#fff;flex-shrink:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.print-foot{display:flex;justify-content:space-between;align-items:center;font-size:8px;color:#94a3b8;margin-top:12px;padding-top:8px;border-top:1px dashed #cbd5e1}
@media print{body{background:#fff;margin:0;padding:6mm}.print-sheet{page-break-after:auto}.id-card{box-shadow:none}}
@page{size:A4 portrait;margin:8mm}
</style>`;

  const makeCardSheet = (frontHtml: string, backHtml: string, name: string) => `
<div class="print-sheet">
  <div class="print-head">
    <div class="head-logo">🎓</div>
    <div class="head-text">
      <h1>${school?.name || 'School Name'}</h1>
      <p>${[school?.address, school?.phone].filter(Boolean).join(' • ') || 'Student Identity Card'}</p>
    </div>
    <div class="head-badge">🪪 Student ID Card</div>
  </div>
  <div class="print-student">👤 ${name}</div>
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
    <span>Valid Academic Year: ${school?.academic_year_name || '—'}</span>
    <span>Issued: ${new Date().toLocaleDateString()}</span>
  </div>
</div>`;

  const docShell = (title: string, content: string) => `<!DOCTYPE html><html><head><title>${title}</title>${getParentStyles()}${PRINT_STYLE}</head><body>${content}</body></html>`;

  const buildCardsHtml = (list: any[]) => {
    if (!school) return '';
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
      flushSync(() => { frontRoot.render(<IdCardFront student={s} school={school} t={t} />); });
      const backDiv = document.createElement('div');
      backDiv.style.width = '337.5px';
      backDiv.style.height = '212.5px';
      backDiv.style.overflow = 'hidden';
      backDiv.style.background = 'white';
      container.appendChild(backDiv);
      const backRoot = createRoot(backDiv);
      flushSync(() => { backRoot.render(<IdCardBack student={s} school={school} t={t} />); });
      cards.push({ front: frontDiv.innerHTML, back: backDiv.innerHTML });
      frontRoot.unmount();
      backRoot.unmount();
    }
    document.body.removeChild(container);
    return cards.map((c, i) => makeCardSheet(c.front, c.back, list[i].full_name || `${list[i].first_name} ${list[i].last_name}`)).join('');
  };

  const printCard = useCallback(() => {
    if (!student) return;
    const frontHtml = frontRef.current?.innerHTML || '';
    const backHtml = backRef.current?.innerHTML || '';
    const name = student.full_name || `${student.first_name} ${student.last_name}`;
    openPrintIframe(docShell(`ID Card - ${name}`, makeCardSheet(frontHtml, backHtml, name)));
  }, [student, school, t]);

  const printAllCards = useCallback(() => {
    if (filtered.length === 0) return;
    const cardsHtml = buildCardsHtml(filtered);
    openPrintIframe(docShell(`ID Cards - All ${filtered.length}`, cardsHtml));
  }, [filtered, school, t]);

  const printSelectedCards = useCallback(() => {
    if (selectedStudents.length === 0) return;
    const cardsHtml = buildCardsHtml(selectedStudents);
    openPrintIframe(docShell(`ID Cards - ${selectedStudents.length} Selected`, cardsHtml));
  }, [selectedStudents, school, t]);

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={UI.sky} emoji="🪪" title="Student ID Card"
        subtitle="Design and print student identification cards"
        badge={{ emoji: '🪪', value: filtered.length, label: 'Students' }} />

      <div className="flex flex-wrap items-center justify-end gap-2">
        <button onClick={() => setShowFront(f => !f)}
          className="px-4 py-2 bg-white/80 backdrop-blur-md border border-white text-sky-700 text-xs font-bold rounded-full shadow-md shadow-sky-100/50 hover:shadow-lg hover:-translate-y-0.5 active:scale-95 transition-all">
          🔄 {showFront ? 'Show Back' : 'Show Front'}
        </button>
        {selectedIds.size > 0 ? (
          <button onClick={printSelectedCards}
            className="px-4 py-2 bg-gradient-to-r from-sky-500 to-indigo-500 text-white text-xs font-bold rounded-full shadow-lg shadow-sky-200/50 hover:shadow-xl hover:scale-105 active:scale-95 transition-all">
            🖨️ Print Selected ({selectedIds.size})
          </button>
        ) : (
          <>
            <button onClick={printCard} disabled={!student}
              className="px-4 py-2 bg-white/80 backdrop-blur-md border border-white text-sky-700 text-xs font-bold rounded-full shadow-md shadow-sky-100/50 hover:shadow-lg hover:-translate-y-0.5 active:scale-95 transition-all disabled:opacity-40">
              🖨️ Print Card
            </button>
            <button onClick={printAllCards} disabled={filtered.length === 0}
              className="px-4 py-2 bg-gradient-to-r from-sky-500 to-indigo-500 text-white text-xs font-bold rounded-full shadow-lg shadow-sky-200/50 hover:shadow-xl hover:scale-105 active:scale-95 transition-all disabled:opacity-40">
              🖨️ Print All ({filtered.length})
            </button>
          </>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
        <div className="space-y-3.5">
          <Panel className="p-3.5">
            <div className="space-y-3">
              <SearchInput value={search} onChange={setSearch} placeholder="Search students…" />
              <div className="grid grid-cols-2 gap-2">
                <select value={classFilter} onChange={e => { setClassFilter(e.target.value); setSectionFilter(''); }} className={inp}>
                  <option value="">All Classes</option>
                  {classes.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <select value={sectionFilter} onChange={e => setSectionFilter(e.target.value)} className={inp}>
                  <option value="">All Sections</option>
                  {sections.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
            </div>
          </Panel>

          <Panel>
            <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-slate-700 font-heading">🎒 Students ({filtered.length})</h3>
              {selectedIds.size > 0 && <Badge tone="sky">✔️ {selectedIds.size} selected</Badge>}
            </div>
            <div className="px-4 py-2.5 border-b border-slate-100 flex items-center gap-2">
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
                <LoadingState theme={UI.sky} label="Loading students…" />
              ) : filtered.length === 0 ? (
                <EmptyState theme={UI.sky} emoji="🎒" title="No students found"
                  hint="Try a different search, class or section." />
              ) : filtered.map(s => {
                const active = student?.id === s.id;
                const checked = selectedIds.has(s.id);
                const photo = s.photo ? (s.photo.startsWith('http') ? s.photo : `${API_URL.replace('/api', '')}${s.photo}`) : null;
                return (
                  <div key={s.id}
                    className={`flex items-center gap-3 px-4 py-2.5 transition-all ${active ? 'bg-sky-50 border-l-4 border-sky-500' : 'hover:bg-sky-50/50'}`}>
                    <button onClick={() => toggleSelect(s.id)} className="flex-shrink-0">
                      <div className={`w-5 h-5 rounded-md border-2 flex items-center justify-center transition-all ${checked ? 'bg-sky-500 border-sky-500' : 'border-slate-300 hover:border-sky-400'}`}>
                        {checked && <span className="text-white text-xs font-black leading-none">✓</span>}
                      </div>
                    </button>
                    <button onClick={() => setSelectedId(s.id)} className="flex-1 flex items-center gap-3 text-left min-w-0">
                      {photo ? (
                        <img src={photo} alt="" className="w-10 h-10 rounded-2xl object-cover ring-2 ring-white shadow-md flex-shrink-0" />
                      ) : (
                        <div className={`w-10 h-10 rounded-2xl flex items-center justify-center text-sm font-bold text-white bg-gradient-to-br ${t.from} ${t.to} shadow-md ring-2 ring-white flex-shrink-0`}>
                          {s.first_name?.[0]}{s.last_name?.[0]}
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <p className={`text-sm font-bold truncate ${active ? 'text-sky-700' : 'text-slate-700'}`}>{s.full_name || `${s.first_name} ${s.last_name}`}</p>
                        <p className="text-[10px] text-slate-400 font-mono truncate">{s.admission_no} · {s.class_room_name}{s.section_name ? `-${s.section_name}` : ''}</p>
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          </Panel>
        </div>

        <div className="lg:col-span-2 space-y-3.5">
          <Panel className="p-3.5">
            <SectionTitle emoji="🎨" title="Card Theme" sub="Pick a colour scheme for the card" />
            <div className="mt-3 flex gap-2 flex-wrap">
              {(Object.keys(THEMES) as ThemeKey[]).map(key => (
                <button key={key} onClick={() => setTheme(key)}
                  className={`w-9 h-9 rounded-xl transition-all shadow-sm ${theme === key ? 'ring-2 ring-offset-2 ring-sky-400 scale-110' : 'hover:scale-105'}`}
                  style={{ background: THEMES[key].accent }} title={key} />
              ))}
            </div>
          </Panel>

          <Panel className="bg-gradient-to-br from-sky-50/70 to-indigo-50/50 p-5 flex flex-col items-center min-h-[340px]">
            <div className="self-start mb-4">
              <SectionTitle emoji="🖼️" title={`Card Preview — ${showFront ? 'Front' : 'Back'}`}
                sub={student ? `${student.full_name || `${student.first_name} ${student.last_name}`} · ${student.admission_no}` : 'No student selected'} />
            </div>
            {student ? (
              <div ref={cardRef} className="w-[337.5px] h-[212.5px] rounded-2xl overflow-hidden shadow-2xl ring-4 ring-white relative bg-white">
                {showFront ? <IdCardFront student={student} school={school} t={t} /> : <IdCardBack student={student} school={school} t={t} />}
              </div>
            ) : (
              <div className="flex-1 flex items-center justify-center w-full">
                <EmptyState theme={UI.sky} emoji="🪪" title="Select a student to preview"
                  hint="Pick a student from the list on the left to see their ID card." />
              </div>
            )}
            {student && (
              <div className="mt-4 flex items-center gap-3 flex-wrap justify-center text-[10px] text-slate-400 font-medium">
                <Badge tone="slate">📐 3.375&quot; × 2.125&quot; (CR-80)</Badge>
                <Badge tone="sky">🏫 {student.class_room_name}{student.section_name ? ` - ${student.section_name}` : ''}</Badge>
                <Badge tone="violet">🆔 {student.admission_no}</Badge>
              </div>
            )}
          </Panel>
        </div>
      </div>

      {student && (
        <>
          <div ref={frontRef} className="fixed -left-[9999px] top-0 w-[337.5px] h-[212.5px] overflow-hidden bg-white">
            <IdCardFront student={student} school={school} t={t} />
          </div>
          <div ref={backRef} className="fixed -left-[9999px] top-0 w-[337.5px] h-[212.5px] overflow-hidden bg-white">
            <IdCardBack student={student} school={school} t={t} />
          </div>
        </>
      )}
    </div>
  );
}
