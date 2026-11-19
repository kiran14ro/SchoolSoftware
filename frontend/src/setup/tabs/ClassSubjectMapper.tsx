import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import DeleteConfirmModal from '../../components/DeleteConfirmModal';
import { examApi, faculties, levels, programs } from '../../api';
import type { ClassRoom, ExamType, Faculty, Level, Program, Subject } from '../../types';
import {
  THEMES, type Theme, themeInputCls, Field, Modal, ModalFooter, SearchInput,
  Panel, Badge,
} from '../../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

/* ------------------------------------------------------------------ *
 * Cute pastel look, matching the rest of the setup screens: soft glass
 * filter bar, rounded row cards and pill badges. The `cute-table` CSS
 * supplies the row-card spacing; these classes only tune the text.
 * ------------------------------------------------------------------ */
const TH = 'text-[11px] font-extrabold text-slate-400 uppercase tracking-wider whitespace-nowrap';
const TH_LEFT = `${TH} text-left`;
const TH_CENTER = `${TH} text-center`;
const CELL = 'text-[13px] text-slate-700 align-middle';
const CELL_LEFT = `${CELL} text-left`;
const CELL_CENTER = `${CELL} text-center`;

const FILTER_SELECT =
  'h-10 w-full min-w-[160px] max-w-[230px] px-3 text-[13px] font-semibold text-slate-700 ' +
  'bg-white/90 border border-sky-100 rounded-2xl outline-none transition-all shadow-sm ' +
  'focus:border-sky-300 focus:ring-2 focus:ring-sky-400/30 hover:border-sky-200';

type Option = { v: string; l: string };

function FilterField({ label, emoji, value, onChange, placeholder, options }: {
  label: string; emoji: string; value: string; onChange: (v: string) => void;
  placeholder: string; options: Option[];
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
        <span className="grid h-5 w-5 place-items-center rounded-lg bg-gradient-to-br from-sky-100 to-indigo-100 text-[11px]">
          {emoji}
        </span>
        {label}
      </label>
      <select value={value} onChange={e => onChange(e.target.value)} className={FILTER_SELECT}>
        <option value="">{placeholder}</option>
        {options.map(o => <option key={o.v} value={o.v}>{o.l}</option>)}
      </select>
    </div>
  );
}

const apiError = (err: any) => {
  const data = err?.response?.data;
  if (!data) return 'Failed';
  if (typeof data === 'object' && !data.detail) {
    const first = Object.values(data)[0];
    return Array.isArray(first) ? first[0] : String(first);
  }
  return data.detail || 'Failed';
};

const num = (v: string) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/** "Lower Secondary (6-8)" -> [6, 8]. Fallback for classroom records that
 *  were loaded before the level field existed (no explicit level assigned). */
const levelRange = (name: string): [number, number] | null => {
  const m = name.match(/\((\d+)\s*[-–]\s*(\d+)\)/);
  return m ? [Number(m[1]), Number(m[2])] : null;
};

const CLASS_NUMBERS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5,
  six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12,
};
const classNumber = (c: ClassRoom) =>
  c.order && c.order > 0 ? c.order : CLASS_NUMBERS[c.name.trim().toLowerCase()] || 0;

const levelHasClass = (level: Level, c: ClassRoom) => {
  if (c.level != null) return String(c.level) === String(level.id);
  const range = levelRange(level.name);
  const n = classNumber(c);
  return !!range && n >= range[0] && n <= range[1];
};

export function ClassSubjectMapper({ classRooms, subjects, examTypes = [], onRefresh }: {
  classRooms: ClassRoom[];
  subjects: Subject[];
  examTypes?: ExamType[];
  onRefresh?: () => void;
}) {
  const [facultyId, setFacultyId] = useState('');
  const [levelId, setLevelId] = useState('');
  const [programId, setProgramId] = useState('');
  const [classId, setClassId] = useState(0);
  const [examTypeId, setExamTypeId] = useState(0);

  const [opts, setOpts] = useState<{ faculties: Faculty[]; levels: Level[]; programs: Program[] }>({
    faculties: [], levels: [], programs: [],
  });

  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);

  const [editing, setEditing] = useState<Subject | null>(null);
  const [editForm, setEditForm] = useState({
    code: '', name: '', full_marks: '50', pass_marks: '18',
    practical_marks: '0', practical_pass_marks: '0', credit_hours: '2.5',
    is_optional: false, has_practical: false, exam_types: [] as number[],
  });

  const [deleting, setDeleting] = useState<Subject | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [addMode, setAddMode] = useState<'existing' | 'new'>('existing');
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<number[]>([]);
  const [newForm, setNewForm] = useState({
    code: '', name: '', full_marks: '50', pass_marks: '18',
    practical_marks: '0', practical_pass_marks: '0', credit_hours: '2.5',
    is_optional: false, has_practical: false,
  });

  /* Faculty / Level / Program are independent lists - they decorate the filter
     bar the way the classic screen does, and Class + Exam Type drive the data. */
  useEffect(() => {
    let alive = true;
    Promise.all([
      faculties.list({ page_size: 500 }).catch(() => null),
      levels.list({ page_size: 500 }).catch(() => null),
      programs.list({ page_size: 500 }).catch(() => null),
    ]).then(([fa, le, pr]) => {
      if (!alive) return;
      const f = ((fa && fa.data.results) || []) as Faculty[];
      const l = ((le && le.data.results) || []) as Level[];
      const p = ((pr && pr.data.results) || []) as Program[];
      setOpts({ faculties: f, levels: l, programs: p });
      // Do not preselect a level/program: with real filtering a preselection
      // would silently hide classes (e.g. NEB + Primary has no matches).
    });
    return () => { alive = false; };
  }, []);

  // Faculty / Level / Program narrow the class picker; the class then drives
  // the subject list together with the exam type.
  const activeLevel = opts.levels.find(l => String(l.id) === levelId);
  const visibleClasses = useMemo(() => classRooms.filter(c =>
    (!facultyId || String(c.faculty ?? '') === facultyId || c.faculty == null) &&
    (!levelId || (activeLevel && c.level == null
      ? levelHasClass(activeLevel, c)
      : activeLevel
        ? levelHasClass(activeLevel, c)
        : String(c.level ?? '') === levelId || c.level == null)) &&
    // A class with no program assigned is legacy data — treat it as belonging
    // to whichever program is selected instead of silently dropping it.
    (!programId || String(c.program ?? '') === programId || c.program == null)
  ), [classRooms, facultyId, levelId, programId, activeLevel]);

  // Drop a class that no longer matches the filters instead of showing rows
  // from a class the user can no longer see in the dropdown.
  useEffect(() => {
    if (classId && !visibleClasses.some(c => c.id === classId)) setClassId(0);
  }, [visibleClasses, classId]);

  // Nothing is preselected on purpose: picking a class alone must not show
  // anything. The table only fills in once an exam type is chosen too, since
  // a subject list only makes sense for one class *and* one exam type.
  const ready = classId > 0 && examTypeId > 0;

  const activeClass = classRooms.find(c => c.id === classId);
  const className = activeClass?.name || 'this class';
  const activeExam = examTypes.find(e => e.id === examTypeId);
  const examName = activeExam?.name || 'this exam';

  /** The screen's only filter: this class AND this exam type. */
  const matches = (s: Subject) =>
    (s.class_rooms || []).includes(classId) && (s.exam_types || []).includes(examTypeId);

  /** Subjects already in the class but not yet attached to the exam type - the
   *  gap the "assign all" shortcut below fills in one click. */
  const missingExamAssignment = useMemo(
    () => subjects.filter(s => (s.class_rooms || []).includes(classId) && !(s.exam_types || []).includes(examTypeId)),
    [subjects, classId, examTypeId],
  );

  const rows = useMemo(() => {
    if (!ready) return [];
    return subjects
      .filter(matches)
      .slice()
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.id - b.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subjects, classId, examTypeId, ready]);

  const available = useMemo(() => {
    if (!ready) return [];
    const q = search.trim().toLowerCase();
    return subjects
      .filter(s => !matches(s))
      .filter(s => !q || s.name.toLowerCase().includes(q) || (s.code || '').toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subjects, classId, examTypeId, search, ready]);

  /** "38 / 37" - an IN subject shows the TH subject it pairs with, like the classic screen. */
  const pairedId = (s: Subject) => {
    if (!/\bIN\b/i.test(s.name)) return '';
    const base = s.name.replace(/\s*IN\s*$/i, '').trim().toLowerCase();
    const parent = subjects.find(x =>
      x.id !== s.id &&
      /\bTH\b/i.test(x.name) &&
      x.name.replace(/\s*TH\s*$/i, '').trim().toLowerCase() === base);
    return parent ? String(parent.id) : '';
  };

  const subjectIdLabel = (s: Subject) => `${s.id} / ${pairedId(s)}`;

  const doRefresh = () => {
    setRefreshing(true);
    onRefresh?.();
    window.setTimeout(() => setRefreshing(false), 600);
  };

  const exportCsv = () => {
    if (!rows.length) { toast.error('Nothing to export yet'); return; }
    const head = ['S.N', 'Code', 'Subject Name', 'Theory-FM', 'Theory-PM', 'Practical-FM',
      'Practical-PM', 'Credit Hour', 'Isoptional', 'Subject Id'];
    const body = rows.map((s, i) => [
      i + 1, s.code, s.name, s.full_marks, s.pass_marks, s.practical_marks,
      s.practical_pass_marks, s.credit_hours, s.is_optional ? 'Yes' : 'No', subjectIdLabel(s),
    ]);
    const csv = [head, ...body]
      .map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `class-subject_${(className || 'class').replace(/\s+/g, '-')}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${rows.length} subject(s)`);
  };

  const openEdit = (s: Subject) => {
    setEditing(s);
    setEditForm({
      code: s.code || '', name: s.name || '',
      full_marks: String(s.full_marks ?? 0), pass_marks: String(s.pass_marks ?? 0),
      practical_marks: String(s.practical_marks ?? 0), practical_pass_marks: String(s.practical_pass_marks ?? 0),
      credit_hours: String(s.credit_hours ?? 0),
      is_optional: !!s.is_optional, has_practical: !!s.has_practical,
      exam_types: [...(s.exam_types || [])],
    });
  };

  const saveEdit = async () => {
    if (!editing) return;
    if (!editForm.name.trim()) { toast.error('Subject name is required'); return; }
    setSaving(true);
    try {
      await examApi.subjects.update(editing.id, {
        code: editForm.code.trim(),
        name: editForm.name.trim(),
        full_marks: num(editForm.full_marks),
        pass_marks: num(editForm.pass_marks),
        practical_marks: num(editForm.practical_marks),
        practical_pass_marks: num(editForm.practical_pass_marks),
        credit_hours: num(editForm.credit_hours),
        is_optional: editForm.is_optional,
        has_practical: editForm.has_practical || num(editForm.practical_marks) > 0,
        exam_types: editForm.exam_types,
      });
      toast.success(`Updated ${editForm.name.trim()}`);
      setEditing(null);
      onRefresh?.();
    } catch (err: any) {
      toast.error(apiError(err));
    }
    setSaving(false);
  };

  const confirmRemove = async () => {
    if (!deleting) return;
    setSaving(true);
    try {
      const next = (deleting.class_rooms || []).filter(id => id !== classId);
      await examApi.subjects.update(deleting.id, { class_rooms: next });
      toast.success(`${deleting.name} removed from ${className}`);
      setDeleting(null);
      onRefresh?.();
    } catch (err: any) {
      toast.error(apiError(err));
    }
    setSaving(false);
  };

  const togglePick = (id: number) =>
    setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id]));

  const addPicked = async () => {
    if (!ready) { toast.error('Pick a class and an exam type first'); return; }
    if (!picked.length) { toast.error('Select at least one subject'); return; }
    setSaving(true);
    try {
      for (const id of picked) {
        const s = subjects.find(x => x.id === id);
        if (!s) continue;
        // A subject is only visible on this screen once it belongs to BOTH the
        // class and the exam type, so patch the two M2M lists together.
        const nextClasses = Array.from(new Set([...(s.class_rooms || []), classId]));
        const nextExams = Array.from(new Set([...(s.exam_types || []), examTypeId]));
        await examApi.subjects.update(id, { class_rooms: nextClasses, exam_types: nextExams });
      }
      toast.success(`${picked.length} subject(s) added to ${className} · ${examName}`);
      setAddOpen(false);
      setPicked([]);
      setSearch('');
      onRefresh?.();
    } catch (err: any) {
      toast.error(apiError(err));
    }
    setSaving(false);
  };

  const createSubject = async () => {
    if (!ready) { toast.error('Pick a class and an exam type first'); return; }
    if (!newForm.name.trim()) { toast.error('Subject name is required'); return; }
    setSaving(true);
    try {
      await examApi.subjects.create({
        name: newForm.name.trim(),
        code: newForm.code.trim(),
        full_marks: num(newForm.full_marks),
        pass_marks: num(newForm.pass_marks),
        practical_marks: num(newForm.practical_marks),
        practical_pass_marks: num(newForm.practical_pass_marks),
        credit_hours: num(newForm.credit_hours),
        is_optional: newForm.is_optional,
        has_practical: newForm.has_practical || num(newForm.practical_marks) > 0,
        class_rooms: [classId],
        exam_types: [examTypeId],
        order: rows.length + 1,
      });
      toast.success(`${newForm.name.trim()} added to ${className} · ${examName}`);
      setAddOpen(false);
      setNewForm({
        code: '', name: '', full_marks: '50', pass_marks: '18',
        practical_marks: '0', practical_pass_marks: '0', credit_hours: '2.5',
        is_optional: false, has_practical: false,
      });
      onRefresh?.();
    } catch (err: any) {
      toast.error(apiError(err));
    }
    setSaving(false);
  };

  /** One-click gap filler: every subject this class already studies but that is
   *  not yet attached to the selected exam type gets attached, so the empty
   *  state does not force the user through Add Subject one by one. */
  const assignAllMissing = async () => {
    if (!ready || !missingExamAssignment.length) return;
    setSaving(true);
    try {
      for (const s of missingExamAssignment) {
        const nextExams = Array.from(new Set([...(s.exam_types || []), examTypeId]));
        await examApi.subjects.update(s.id, { exam_types: nextExams });
      }
      toast.success(`${missingExamAssignment.length} subject(s) assigned to ${examName}`);
      onRefresh?.();
    } catch (err: any) {
      toast.error(apiError(err));
    }
    setSaving(false);
  };

  return (
    <div className="animate-fadeIn space-y-3">
      {/* ------------------------------ filter bar ------------------------------ */}
      <Panel className="p-3.5 sm:p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
            🎀 <span className="text-slate-600">Find the right batch</span>
            <span className="ml-1 font-medium normal-case tracking-normal">· Faculty → Level → Program → Class → Exam</span>
          </p>
          <Badge tone="sky">🔗 Class–Subject Map</Badge>
        </div>
        <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
          <FilterField label="Faculty" emoji="👨‍🏫" value={facultyId} onChange={setFacultyId}
            placeholder="Select One"
            options={opts.faculties.map(f => ({ v: String(f.id), l: f.name }))} />
          <FilterField label="Level" emoji="📊" value={levelId} onChange={setLevelId}
            placeholder="Select One"
            options={opts.levels.map(l => ({ v: String(l.id), l: l.name }))} />
          <FilterField label="Program" emoji="🎓" value={programId} onChange={setProgramId}
            placeholder="Select One"
            options={opts.programs.map(p => ({ v: String(p.id), l: p.name }))} />
          <FilterField label="Class" emoji="🏛️" value={classId ? String(classId) : ''}
            onChange={v => setClassId(Number(v))} placeholder="Select One"
            options={visibleClasses.map(c => ({ v: String(c.id), l: c.name }))} />
          <FilterField label="Exam Type" emoji="📝" value={examTypeId ? String(examTypeId) : ''}
            onChange={v => setExamTypeId(Number(v))} placeholder="Select One"
            options={examTypes.map(e => ({ v: String(e.id), l: e.name }))} />

          <div className="ml-auto flex items-center gap-2">
            <button type="button" onClick={exportCsv} title="Export to CSV" aria-label="Export to CSV"
              className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-400 text-sm font-bold text-white shadow-md shadow-amber-200/60 hover:-translate-y-0.5 hover:shadow-lg active:scale-95 transition-all">
              📥
            </button>

            <button type="button" onClick={doRefresh} title="Reload subjects" aria-label="Reload subjects"
              className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-rose-400 to-pink-500 text-sm font-bold text-white shadow-md shadow-rose-200/60 hover:-translate-y-0.5 hover:shadow-lg active:scale-95 transition-all">
              <span className={refreshing ? 'animate-spin inline-block' : 'inline-block'}>🔄</span>
            </button>

            <button type="button"
              onClick={() => {
                if (!ready) { toast.error('Pick a class and an exam type first'); return; }
                setAddMode('existing'); setPicked([]); setSearch(''); setAddOpen(true);
              }}
              disabled={!ready}
              className="inline-flex h-10 items-center gap-1.5 rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-500 px-4 text-[13px] font-extrabold text-white shadow-lg shadow-sky-200/60 hover:-translate-y-0.5 hover:shadow-xl active:scale-95 transition-all disabled:cursor-not-allowed disabled:opacity-40">
              ➕ Add Subject
            </button>
          </div>
        </div>
      </Panel>

      {/* -------------------------------- table -------------------------------- */}
      <Panel className="p-2.5 sm:p-3.5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1">
          <p className="text-[11px] font-bold text-slate-400">
            📚 <span className="text-slate-600">Subjects for {ready ? `${className} · ${examName}` : 'your selection'}</span>
            <span className="ml-1 font-medium">· tap a header to sort ↕</span>
          </p>
          <span className="rounded-full bg-gradient-to-r from-sky-100 to-indigo-100 px-2.5 py-0.5 text-[10px] font-extrabold text-sky-700 ring-1 ring-white">
            {rows.length} subject{rows.length === 1 ? '' : 's'} ✨
          </span>
        </div>
        <div className="overflow-x-auto pb-1">
          <table className="cute-table w-full min-w-[980px] text-sm">
            <thead className="border-0 bg-transparent">
              <tr>
                <th className={TH_LEFT} style={{ minWidth: 54 }}>#</th>
                <th className={TH_LEFT} style={{ minWidth: 76 }}>Code</th>
                <th className={TH_LEFT}>Subject Name</th>
                <th className={TH_LEFT} style={{ minWidth: 92 }}>Theory-FM</th>
                <th className={TH_LEFT} style={{ minWidth: 94 }}>Theory-PM</th>
                <th className={TH_LEFT} style={{ minWidth: 104 }}>Practical-FM</th>
                <th className={TH_LEFT} style={{ minWidth: 106 }}>Practical-PM</th>
                <th className={TH_LEFT} style={{ minWidth: 92 }}>Credit Hour</th>
                <th className={TH_CENTER} style={{ minWidth: 92 }}>Isoptional</th>
                <th className={TH_CENTER} style={{ minWidth: 104 }}>Subject Id</th>
                <th className={TH_CENTER} style={{ minWidth: 96 }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td className="!bg-transparent !shadow-none" colSpan={11}>
                    <div className="flex flex-col items-center justify-center gap-3 rounded-3xl bg-gradient-to-br from-sky-50/90 via-indigo-50/80 to-violet-50/70 px-4 py-10 text-center ring-1 ring-white">
                      <span className="grid h-14 w-14 place-items-center rounded-3xl bg-white text-3xl shadow-sm">🔗</span>
                      <div>
                        <p className="text-sm font-extrabold text-slate-700">
                          {!visibleClasses.length
                            ? 'No classes match these filters'
                            : !classId
                              ? 'Pick a class to begin'
                              : !examTypeId
                                ? 'Now pick an Exam Type'
                                : missingExamAssignment.length > 0
                                  ? `${missingExamAssignment.length} subject(s) still need ${examName}`
                                  : `Nothing mapped to ${className} for ${examName} yet`}
                        </p>
                        <p className="mt-1 max-w-lg text-xs text-slate-400">
                          {!visibleClasses.length
                            ? 'Try clearing the Faculty / Level / Program filter.'
                            : !classId
                              ? 'Subjects appear only for a class AND an exam type.'
                              : !examTypeId
                                ? 'A subject list only makes sense for one exam type.'
                                : missingExamAssignment.length > 0
                                  ? 'These subjects belong to the class but are not assigned to this exam yet.'
                                  : 'Use “Add Subject” above to assign some.'}
                        </p>
                      </div>
                      {missingExamAssignment.length > 0 && (
                        <button type="button" onClick={assignAllMissing} disabled={saving}
                          className="inline-flex items-center gap-1.5 rounded-2xl bg-gradient-to-r from-emerald-400 to-teal-500 px-4 py-2 text-[12px] font-extrabold text-white shadow-lg shadow-emerald-200/60 hover:-translate-y-0.5 hover:shadow-xl active:scale-95 transition-all disabled:opacity-50">
                          ✨ Assign all {missingExamAssignment.length} to {examName}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : rows.map((s, i) => (
                <tr key={s.id}>
                  <td className={CELL_LEFT}>
                    <span className="grid h-7 min-w-[28px] place-items-center rounded-lg bg-gradient-to-br from-slate-100 to-sky-50 px-1.5 font-mono text-[11px] font-extrabold text-slate-600 ring-1 ring-white">{i + 1}</span>
                  </td>
                  <td className={CELL_LEFT}>
                    <span className="rounded-lg bg-indigo-50 px-2 py-0.5 font-mono text-[11px] font-extrabold text-indigo-600 ring-1 ring-white">{s.code || '—'}</span>
                  </td>
                  <td className={CELL_LEFT}>
                    <div className="flex items-center gap-2.5">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-sky-100 via-indigo-100 to-violet-100 text-[11px] font-extrabold text-slate-600 shadow-sm ring-2 ring-white">
                        {(s.name || '?').charAt(0)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-extrabold text-slate-700">{s.name}</p>
                        <p className="truncate text-[10px] font-medium text-slate-400">
                          {s.has_practical ? '🧪 Practical' : '📖 Theory'} · {s.credit_hours} CH
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className={CELL_LEFT}><span className="rounded-lg bg-sky-50 px-2 py-0.5 text-[12px] font-extrabold text-sky-700 ring-1 ring-sky-100">{s.full_marks}</span></td>
                  <td className={CELL_LEFT}><span className="rounded-lg bg-emerald-50 px-2 py-0.5 text-[12px] font-extrabold text-emerald-700 ring-1 ring-emerald-100">{s.pass_marks}</span></td>
                  <td className={CELL_LEFT}><span className="rounded-lg bg-violet-50 px-2 py-0.5 text-[12px] font-extrabold text-violet-700 ring-1 ring-violet-100">{s.practical_marks}</span></td>
                  <td className={CELL_LEFT}><span className="rounded-lg bg-violet-50 px-2 py-0.5 text-[12px] font-extrabold text-violet-700 ring-1 ring-violet-100">{s.practical_pass_marks}</span></td>
                  <td className={CELL_LEFT}><span className="rounded-lg bg-amber-50 px-2 py-0.5 text-[12px] font-extrabold text-amber-700 ring-1 ring-amber-100">⭐ {s.credit_hours}</span></td>
                  <td className={CELL_CENTER}>
                    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ring-1 ${s.is_optional ? 'bg-amber-50 text-amber-700 ring-amber-100' : 'bg-emerald-50 text-emerald-700 ring-emerald-100'}`}>
                      {s.is_optional ? '✨ Optional' : '📘 Core'}
                    </span>
                  </td>
                  <td className={CELL_CENTER}>
                    <span className="rounded-lg bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-600 ring-1 ring-white">{subjectIdLabel(s)}</span>
                  </td>
                  <td className={CELL_CENTER}>
                    <div className="flex items-center justify-center gap-2">
                      <button type="button" onClick={() => openEdit(s)} title={`Edit ${s.name}`} aria-label={`Edit ${s.name}`}
                        className="grid h-8 w-8 place-items-center rounded-xl bg-sky-50 text-sm text-sky-600 ring-1 ring-sky-100 transition-all hover:-translate-y-0.5 hover:bg-sky-100 hover:shadow-md active:scale-95">
                        ✏️
                      </button>
                      <button type="button" onClick={() => setDeleting(s)} title={`Remove ${s.name} from ${className}`} aria-label={`Remove ${s.name}`}
                        className="grid h-8 w-8 place-items-center rounded-xl bg-rose-50 text-sm text-rose-500 ring-1 ring-rose-100 transition-all hover:-translate-y-0.5 hover:bg-rose-100 hover:shadow-md active:scale-95">
                        🗑️
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="flex flex-wrap items-center gap-2 px-1">
        <Badge tone="sky">📚 {rows.length} subject{rows.length === 1 ? '' : 's'}</Badge>
        {ready && <Badge tone="indigo">🏛️ {className}</Badge>}
        {ready && <Badge tone="emerald">📝 {examName}</Badge>}
        {!ready && <Badge tone="amber">👆 Pick a Class and an Exam Type to load subjects</Badge>}
        <span className="text-[11px] text-slate-400">Faculty / Level / Program narrow the picker — Class and Exam Type drive the list.</span>
      </div>

      {/* ------------------------------ edit modal ------------------------------ */}
      {editing && (
        <Modal emoji="✏️" title="Edit Subject" subtitle={`${editing.name} · ${className}`} theme={theme}
          onClose={() => setEditing(null)}
          footer={<ModalFooter onCancel={() => setEditing(null)} onSubmit={saveEdit} saving={saving} submitLabel="Save Changes" theme={theme} />}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Subject Name" required>
              <input className={inp} value={editForm.name} onChange={e => setEditForm(f => ({ ...f, name: e.target.value }))} />
            </Field>
            <Field label="Code">
              <input className={inp} value={editForm.code} placeholder="02001" onChange={e => setEditForm(f => ({ ...f, code: e.target.value }))} />
            </Field>
            <Field label="Theory Full Marks">
              <input type="number" className={inp} value={editForm.full_marks} onChange={e => setEditForm(f => ({ ...f, full_marks: e.target.value }))} />
            </Field>
            <Field label="Theory Pass Marks">
              <input type="number" className={inp} value={editForm.pass_marks} onChange={e => setEditForm(f => ({ ...f, pass_marks: e.target.value }))} />
            </Field>
            <Field label="Practical Full Marks">
              <input type="number" className={inp} value={editForm.practical_marks} onChange={e => setEditForm(f => ({ ...f, practical_marks: e.target.value }))} />
            </Field>
            <Field label="Practical Pass Marks">
              <input type="number" className={inp} value={editForm.practical_pass_marks} onChange={e => setEditForm(f => ({ ...f, practical_pass_marks: e.target.value }))} />
            </Field>
            <Field label="Credit Hour">
              <input type="number" step="0.5" className={inp} value={editForm.credit_hours} onChange={e => setEditForm(f => ({ ...f, credit_hours: e.target.value }))} />
            </Field>
            <div className="flex flex-col gap-2 justify-end pb-1">
              <label className="flex items-center gap-2 text-[13px] text-slate-600 cursor-pointer">
                <input type="checkbox" className="w-4 h-4 accent-sky-500" checked={editForm.is_optional}
                  onChange={e => setEditForm(f => ({ ...f, is_optional: e.target.checked }))} />
                Is optional (elective)
              </label>
              <label className="flex items-center gap-2 text-[13px] text-slate-600 cursor-pointer">
                <input type="checkbox" className="w-4 h-4 accent-sky-500" checked={editForm.has_practical}
                  onChange={e => setEditForm(f => ({ ...f, has_practical: e.target.checked }))} />
                Has practical component
              </label>
            </div>
            <div className="sm:col-span-2 border-t border-slate-100 pt-3">
              <Field label="Exam Types" hint="The subject only shows on this screen for a ticked exam type.">
                <div className="flex flex-wrap gap-x-5 gap-y-2 pt-1">
                  {examTypes.map(et => (
                    <label key={et.id} className="flex items-center gap-2 text-[13px] text-slate-600 cursor-pointer">
                      <input type="checkbox" className="w-4 h-4 accent-sky-500"
                        checked={editForm.exam_types.includes(et.id)}
                        onChange={e => setEditForm(f => ({
                          ...f,
                          exam_types: e.target.checked
                            ? [...f.exam_types, et.id]
                            : f.exam_types.filter(x => x !== et.id),
                        }))} />
                      {et.name}
                    </label>
                  ))}
                  {examTypes.length === 0 && (
                    <span className="text-[12px] text-slate-400">No exam types defined yet.</span>
                  )}
                </div>
              </Field>
            </div>
          </div>
        </Modal>
      )}

      {/* ------------------------------- add modal ------------------------------ */}
      {addOpen && (
        <Modal emoji="➕" title="Add Subject" subtitle={`to ${className}`} theme={theme}
          onClose={() => setAddOpen(false)}
          footer={
            <div className="flex items-center justify-between gap-3">
              <span className="text-[12px] text-slate-500">
                {addMode === 'existing'
                  ? `${picked.length} of ${available.length} unmapped subject(s) selected`
                  : 'New subject is created and mapped to this class'}
              </span>
              <div className="flex gap-2">
                <button onClick={() => setAddOpen(false)}
                  className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-500 hover:bg-slate-50 transition-colors">
                  Cancel
                </button>
                <button onClick={addMode === 'existing' ? addPicked : createSubject} disabled={saving}
                  className="rounded-full bg-gradient-to-r from-sky-500 to-indigo-500 px-5 py-2 text-sm font-extrabold text-white shadow-md shadow-sky-200/60 hover:-translate-y-0.5 hover:shadow-lg active:scale-95 disabled:opacity-50 transition-all">
                  {saving ? 'Saving…' : addMode === 'existing' ? 'Add to Class' : 'Create Subject'}
                </button>
              </div>
            </div>
          }>
          <div className="mb-4 flex gap-2">
            <button onClick={() => setAddMode('existing')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all ${addMode === 'existing' ? 'bg-sky-500 text-white shadow-md shadow-sky-200/60' : 'bg-white text-slate-500 border border-slate-200 hover:bg-slate-50'}`}>
              Existing subject
            </button>
            <button onClick={() => setAddMode('new')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all ${addMode === 'new' ? 'bg-sky-500 text-white shadow-md shadow-sky-200/60' : 'bg-white text-slate-500 border border-slate-200 hover:bg-slate-50'}`}>
              New subject
            </button>
          </div>

          {addMode === 'existing' ? (
            <div className="space-y-3">
              <SearchInput value={search} onChange={setSearch} placeholder="Search subject or code…" />
              <div className="max-h-72 space-y-1.5 overflow-y-auto rounded-2xl bg-sky-50/40 p-2 ring-1 ring-sky-100">
                {available.length === 0 ? (
                  <p className="p-4 text-center text-[13px] text-slate-400">
                    🎉 Every subject is already mapped to {className}.
                  </p>
                ) : available.map(s => (
                  <label key={s.id}
                    className="flex cursor-pointer items-center gap-2.5 rounded-xl bg-white px-3 py-2 shadow-sm ring-1 ring-white transition-all hover:-translate-y-0.5 hover:bg-sky-50 hover:shadow-md">
                    <input type="checkbox" className="h-4 w-4 accent-sky-500" checked={picked.includes(s.id)}
                      onChange={() => togglePick(s.id)} />
                    <span className="truncate text-[13px] font-semibold text-slate-700">{s.name}</span>
                    {s.is_optional && <span className="rounded-full bg-amber-50 px-1.5 py-px text-[10px] font-extrabold text-amber-600 ring-1 ring-amber-200">✨ OPT</span>}
                    <span className="ml-auto shrink-0 font-mono text-[11px] text-slate-400">{s.code}</span>
                  </label>
                ))}
              </div>
              {available.length > 0 && (
                <button onClick={() => setPicked(picked.length === available.length ? [] : available.map(s => s.id))}
                  className="text-[12px] font-bold text-sky-600 hover:text-sky-700">
                  {picked.length === available.length ? 'Clear selection' : 'Select all'}
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Subject Name" required>
                <input className={inp} value={newForm.name} placeholder="Com. Nepali TH" onChange={e => setNewForm(f => ({ ...f, name: e.target.value }))} />
              </Field>
              <Field label="Code">
                <input className={inp} value={newForm.code} placeholder="02001" onChange={e => setNewForm(f => ({ ...f, code: e.target.value }))} />
              </Field>
              <Field label="Theory Full Marks">
                <input type="number" className={inp} value={newForm.full_marks} onChange={e => setNewForm(f => ({ ...f, full_marks: e.target.value }))} />
              </Field>
              <Field label="Theory Pass Marks">
                <input type="number" className={inp} value={newForm.pass_marks} onChange={e => setNewForm(f => ({ ...f, pass_marks: e.target.value }))} />
              </Field>
              <Field label="Practical Full Marks">
                <input type="number" className={inp} value={newForm.practical_marks} onChange={e => setNewForm(f => ({ ...f, practical_marks: e.target.value }))} />
              </Field>
              <Field label="Practical Pass Marks">
                <input type="number" className={inp} value={newForm.practical_pass_marks} onChange={e => setNewForm(f => ({ ...f, practical_pass_marks: e.target.value }))} />
              </Field>
              <Field label="Credit Hour">
                <input type="number" step="0.5" className={inp} value={newForm.credit_hours} onChange={e => setNewForm(f => ({ ...f, credit_hours: e.target.value }))} />
              </Field>
              <div className="flex flex-col gap-2 justify-end pb-1">
                <label className="flex items-center gap-2 text-[13px] text-slate-600 cursor-pointer">
                  <input type="checkbox" className="w-4 h-4 accent-sky-500" checked={newForm.is_optional}
                    onChange={e => setNewForm(f => ({ ...f, is_optional: e.target.checked }))} />
                  Is optional (elective)
                </label>
                <label className="flex items-center gap-2 text-[13px] text-slate-600 cursor-pointer">
                  <input type="checkbox" className="w-4 h-4 accent-sky-500" checked={newForm.has_practical}
                    onChange={e => setNewForm(f => ({ ...f, has_practical: e.target.checked }))} />
                  Has practical component
                </label>
              </div>
            </div>
          )}
        </Modal>
      )}

      <DeleteConfirmModal
        open={!!deleting}
        deleting={saving}
        name={deleting?.name || ''}
        label="Subject"
        warning={`This only unmaps the subject from ${className} — it stays in Subject Setup and can be added back any time.`}
        onConfirm={confirmRemove}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}

export default ClassSubjectMapper;
