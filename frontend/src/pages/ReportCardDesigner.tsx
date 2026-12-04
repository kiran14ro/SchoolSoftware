import { useState, useEffect, useMemo, useRef } from 'react';
import { students as studentsApi, classrooms as classroomsApi, sections as sectionsApi, schoolSetup, examApi } from '../api';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import { buildSignatureHtml } from '../utils/signatures';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, Field, Badge,
  EmptyState, LoadingState, themeInputCls,
} from '../components/CuteUI';

const inp = themeInputCls(THEMES.sky);

export default function ReportCardDesigner() {
  const { currentYear } = useActiveAcademicYear();
  const [school, setSchool] = useState<any>(null);
  const [students, setStudents] = useState<any[]>([]);
  const [exams, setExams] = useState<any[]>([]);
  const [grades, setGrades] = useState<any[]>([]);
  const [divisions, setDivisions] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [marks, setMarks] = useState<any[]>([]);
  const [classes, setClasses] = useState<any[]>([]);
  const [sections, setSections] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedExam, setSelectedExam] = useState<number>(0);
  const [selectedClass, setSelectedClass] = useState<number>(0);
  const [selectedSection, setSelectedSection] = useState('');
  const [selectedStudent, setSelectedStudent] = useState<number | null>(null);
  const [printAll, setPrintAll] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!currentYear?.id) return;
    const yearId = currentYear.id;
    Promise.all([
      schoolSetup.getProfile().catch(() => ({ data: null })),
      studentsApi.list({ academic_year: yearId, is_active: true, page_size: 1000 }).catch(() => ({ data: { results: [] } })),
      examApi.exams.list({ academic_year: yearId, page_size: 100 }).catch(() => ({ data: { results: [] } })),
      examApi.grades.list({ academic_year: yearId, page_size: 100 }).catch(() => ({ data: { results: [] } })),
      examApi.divisions.list({ academic_year: yearId, page_size: 100 }).catch(() => ({ data: { results: [] } })),
      examApi.subjects.list({ academic_year: yearId, page_size: 1000 }).catch(() => ({ data: { results: [] } })),
      classroomsApi.list({ page_size: 100 }).catch(() => ({ data: { results: [] } })),
      sectionsApi.list({ page_size: 100 }).catch(() => ({ data: { results: [] } })),
    ]).then(([sch, sRes, eRes, gRes, dRes, subRes, cRes, secRes]) => {
      setSchool(sch.data);
      setStudents(sRes.data.results || []);
      // Exam model sorts newest-first; the report-card dropdown should read
      // chronologically — First Terminal, Second, Third, Final Examination.
      const examList = [...(eRes.data.results || [])].sort((a: any, b: any) =>
        String(a.start_date || '').localeCompare(String(b.start_date || '')) ||
        (a.order || 0) - (b.order || 0) ||
        a.id - b.id,
      );
      setExams(examList);
      setGrades(gRes.data.results || []);
      setDivisions(dRes.data.results || []);
      setSubjects(subRes.data.results || []);
      setClasses(cRes.data.results || []);
      setSections(secRes.data.results || []);
      setLoading(false);
    });
  }, [currentYear?.id]);

  useEffect(() => {
    if (!selectedExam) { setMarks([]); return; }
    examApi.marks.list({ exam: selectedExam, page_size: 1000 }).then(r => setMarks(r.data.results || [])).catch(() => setMarks([]));
  }, [selectedExam]);

  const rollNumber = (s: any) => {
    const raw = String(s?.roll_no ?? '').trim();
    const n = Number(raw);
    return Number.isFinite(n) && raw !== '' ? n : 999999;
  };

  const filteredStudents = useMemo(() => {
    let list = students.filter(s => s.is_active);
    if (selectedClass) list = list.filter(s => s.current_class === selectedClass);
    if (selectedSection) list = list.filter(s => String(s.section) === selectedSection);
    return list.sort((a, b) => rollNumber(a) - rollNumber(b) || String(a.full_name || '').localeCompare(String(b.full_name || '')));
  }, [students, selectedClass, selectedSection]);

  // A student picked under another class/section must not stay selected.
  useEffect(() => {
    setSelectedStudent(null);
  }, [selectedClass, selectedSection]);

  const student = useMemo(() => students.find(s => s.id === selectedStudent) || filteredStudents[0], [students, selectedStudent, filteredStudents]);

  const getStudentMarks = (studentId: number) => marks.filter(m => m.student === studentId);

  /** One row per subject. Students with no marks still get a full card — every
   *  subject assigned to the class and exam appears with a "—" placeholder. */
  const getReportRows = (target: any) => {
    const sMarks = getStudentMarks(target?.id);
    const exam = exams.find(e => e.id === selectedExam);
    const classId = selectedClass || target?.current_class;
    const classSubjects = subjects.filter((s: any) =>
      (!classId || (s.class_rooms || []).includes(classId)) &&
      (!exam?.exam_type || (s.exam_types || []).includes(exam.exam_type))
    );
    const infoFor = (subjectId: number) => subjects.find((s: any) => s.id === subjectId);

    if (sMarks.length > 0) {
      return sMarks.map(m => {
        const info = infoFor(m.subject);
        const full = (Number(m.subject_full_marks || info?.full_marks || 0) || 0) +
                     (Number(m.subject_practical_marks || info?.practical_marks || 0) || 0);
        return {
          name: m.subject_name || info?.name || '-',
          full: full || 100,
          theory: Number(m.theory_marks) || 0,
          practical: Number(m.practical_marks) || 0,
          obtained: Number(m.total_marks) || 0,
          grade: m.grade || '-',
          gradePoint: m.grade_point || '-',
          remarks: m.remarks || '',
          empty: false,
        };
      });
    }

    return classSubjects.map((s: any) => ({
      name: s.name || '-',
      full: (Number(s.full_marks || 0) || 0) + (Number(s.practical_marks || 0) || 0) || 100,
      theory: 0,
      practical: 0,
      obtained: 0,
      grade: '-',
      gradePoint: '-',
      remarks: '',
      empty: true,
    }));
  };

  const getGrade = (percentage: number) => {
    const sorted = [...grades].sort((a, b) => b.min_percentage - a.min_percentage);
    return sorted.find(g => percentage >= g.min_percentage && percentage <= g.max_percentage) || { name: '-', grade_point: 0 };
  };

  const getDivision = (percentage: number) => {
    const sorted = [...divisions].sort((a, b) => b.min_percentage - a.min_percentage);
    return sorted.find(d => percentage >= d.min_percentage && percentage <= d.max_percentage) || { name: '-' };
  };

  const calcGPA = (studentMarks: any[]) => {
    if (studentMarks.length === 0) return 0;
    let totalPoints = 0;
    for (const m of studentMarks) {
      totalPoints += parseFloat(m.grade_point) || 0;
    }
    return studentMarks.length > 0 ? (totalPoints / studentMarks.length).toFixed(2) : '0.00';
  };

  const printReportCard = (forStudent?: any) => {
    const target = forStudent || student;
    if (!target) return;
    const rows = getReportRows(target);
    const hasMarks = rows.some(r => !r.empty);
    const totalObtained = rows.reduce((sum, r) => sum + Number(r.obtained || 0), 0);
    const totalFull = rows.reduce((sum, r) => sum + Number(r.full || 0), 0);
    const percentage = hasMarks && totalFull > 0 ? ((totalObtained / totalFull) * 100).toFixed(1) : '—';
    const exam = exams.find(e => e.id === selectedExam);
    const div = getDivision(parseFloat(percentage) || 0);
    const gpa = hasMarks ? calcGPA(getStudentMarks(target.id)) : '—';

    const printWindow = window.open('', '_blank', 'width=800,height=1000');
    if (!printWindow) return;
    printWindow.document.write(`<!DOCTYPE html><html><head><title>Report Card - ${target.full_name || target.first_name}</title>
<style>
  .cute-table{border-collapse:separate;border-spacing:0 6px}
  .cute-table th{background:transparent!important;border:0!important;padding:3px 6px!important;color:#fb7185;font-size:9px;letter-spacing:.08em;text-transform:uppercase}
  .cute-table td{background:rgba(255,255,255,.92);border:1px solid rgba(251,113,133,.18);padding:3px 6px!important}
  .cute-table tbody td:first-child{border-radius:9px 0 0 9px}
  .cute-table tbody td:last-child{border-radius:0 9px 9px 0}

*{margin:0;padding:0;box-sizing:border-box}
body{font-family:'Inter',sans-serif;background:#f1f5f9;display:flex;justify-content:center;padding:20px}
.report-card{width:210mm;min-height:297mm;background:#fff;padding:15mm;box-shadow:0 4px 20px rgba(0,0,0,.1)}
.header{text-align:center;border-bottom:3px solid #2563eb;padding-bottom:12px;margin-bottom:16px}
.header h1{font-size:20px;color:#1e40af;margin-bottom:2px}
.header p{font-size:10px;color:#64748b}
.header .subtitle{font-size:13px;font-weight:700;color:#334155;margin-top:6px}
.info-grid{display:grid;grid-template-columns:1fr 1fr;gap:6px 24px;margin-bottom:14px;padding:10px;background:#f8fafc;border-radius:8px;border:1px solid #e2e8f0}
.info-row{display:flex;gap:6px;font-size:10px}
.info-row .label{font-weight:600;color:#64748b;min-width:90px}
.info-row .value{font-weight:700;color:#1e293b}
table{width:100%;border-collapse:collapse;margin-bottom:14px;font-size:10px}
th{background:#2563eb;color:#fff;padding:6px 8px;text-align:left;font-weight:700;font-size:9px;text-transform:uppercase;letter-spacing:.5px}
td{padding:5px 8px;border-bottom:1px solid #e2e8f0}
tr:nth-child(even){background:#f8fafc}
.result-box{display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;margin-bottom:14px}
.result-item{text-align:center;padding:10px;border-radius:8px;border:2px solid #e2e8f0}
.result-item .big{font-size:18px;font-weight:900;color:#1e40af}
.result-item .small{font-size:9px;color:#64748b;margin-top:2px}
.note{margin:-4px 0 12px;padding:6px 10px;border-radius:6px;background:#fff7ed;border:1px solid #fed7aa;color:#9a3412;font-size:9px;font-style:italic}
tfoot td{background:#eff6ff;font-weight:800;border-top:2px solid #2563eb}
.footer{margin-top:16px;border-top:2px solid #e2e8f0;padding-top:12px;display:grid;grid-template-columns:1fr 1fr 1fr;gap:20px;font-size:9px;color:#475569}
.footer .sign{text-align:center}
.footer .line{border-top:1px solid #94a3b8;margin-top:30px;width:80%;margin-left:auto;margin-right:auto}
@media print{body{background:#fff;padding:0}.report-card{box-shadow:none;padding:10mm}}
@page{size:A4 portrait;margin:5mm}
</style></head><body>
<div class="report-card">
<div class="header">
<h1>${school?.name || 'School Name'}</h1>
<p>${school?.address || ''} ${school?.phone ? '| ' + school.phone : ''}</p>
<div class="subtitle">STUDENT REPORT CARD</div>
<p style="font-size:10px;color:#475569;margin-top:2px">${exam?.name || 'Exam'} | ${exam?.academic_year_name || ''}</p>
</div>
<div class="info-grid">
<div class="info-row"><span class="label">Student Name:</span><span class="value">${target.full_name || target.first_name + ' ' + target.last_name}</span></div>
<div class="info-row"><span class="label">Admission No:</span><span class="value">${target.admission_no || '-'}</span></div>
<div class="info-row"><span class="label">Class:</span><span class="value">${target.class_room_name || '-'}</span></div>
<div class="info-row"><span class="label">Section:</span><span class="value">${target.section_name || '-'}</span></div>
<div class="info-row"><span class="label">Roll No:</span><span class="value">${target.roll_no || '-'}</span></div>
<div class="info-row"><span class="label">Gender:</span><span class="value">${target.gender === 'M' ? 'Male' : target.gender === 'F' ? 'Female' : '-'}</span></div>
</div>
<table class="cute-table">
<thead><tr><th>#</th><th>Subject</th><th>Full</th><th>Theory</th><th>Practical</th><th>Obtained</th><th>Grade</th><th>GP</th><th>Remarks</th></tr></thead>
<tbody>
${rows.length > 0 ? rows.map((r, i) => `
  <tr>
    <td>${i + 1}</td>
    <td>${r.name}</td>
    <td>${r.full}</td>
    <td>${r.empty ? '—' : r.theory}</td>
    <td>${r.empty ? '—' : r.practical}</td>
    <td><strong>${r.empty ? '—' : r.obtained}</strong></td>
    <td>${r.empty ? '—' : r.grade}</td>
    <td>${r.empty ? '—' : r.gradePoint}</td>
    <td>${r.remarks || ''}</td>
  </tr>`).join('') : `<tr><td colspan="9" style="text-align:center;color:#94a3b8">No subjects mapped for this class and exam</td></tr>`}
</tbody>
<tfoot><tr><td colspan="2" style="text-align:right;font-weight:700">TOTAL</td><td>${totalFull}</td><td colspan="2"></td><td>${hasMarks ? totalObtained : '—'}</td><td colspan="3"></td></tr></tfoot>
</table>
${!hasMarks ? `<p class="note">Marks have not been recorded for this student in ${exam?.name || 'this exam'}. The card is issued with placeholder entries.</p>` : ''}
<div class="result-box">
<div class="result-item"><div class="big">${percentage}${hasMarks ? '%' : ''}</div><div class="small">Percentage</div></div>
<div class="result-item"><div class="big">${gpa}</div><div class="small">GPA</div></div>
<div class="result-item"><div class="big">${hasMarks ? (div.name || '-') : '—'}</div><div class="small">Division</div></div>
</div>
<div class="footer">
<div class="sign"><div class="line"></div>Class Teacher</div>
${buildSignatureHtml(school, 'vice_principal', 'Examiner', { blockClass: 'sign', lineClass: 'line', lineHeight: 0, nameStyle: 'font-size:10px;color:#475569;margin-top:4px;', imgHeight: 30 })}
${buildSignatureHtml(school, 'principal', 'Principal', { blockClass: 'sign', lineClass: 'line', lineHeight: 0, nameStyle: 'font-size:10px;color:#475569;margin-top:4px;', imgHeight: 30 })}
</div>
</div>
<script>window.onload=()=>window.print()</script>
</body></html>`);
    printWindow.document.close();
  };

  const printAllReportCards = () => {
    for (const s of filteredStudents) {
      setTimeout(() => printReportCard(s), 500);
    }
  };

  const grouped = useMemo(() => {
    const groups = new Map<string, any[]>();
    for (const s of filteredStudents) {
      const cls = s.class_room_name || 'Unknown';
      if (!groups.has(cls)) groups.set(cls, []);
      groups.get(cls)!.push(s);
    }
    return [...groups.entries()].map(([name, items]) => ({ name, items }));
  }, [filteredStudents]);

  return (
    <div className="animate-fadeIn space-y-3.5">
      {/* Header */}
      <PageHeader dense theme={THEMES.sky} emoji="📊" title="Report Card"
        subtitle="Generate and print student report cards"
        badge={{ emoji: '🎒', value: filteredStudents.length, label: 'Students' }} />

      <div className="flex flex-wrap items-center justify-end gap-2">
        <button onClick={() => { if (student) printReportCard(student); }} disabled={!student || !selectedExam}
          className="px-4 py-2 bg-white/80 backdrop-blur-md border border-white text-sky-700 text-xs font-bold rounded-full shadow-md shadow-sky-100/50 hover:shadow-lg hover:-translate-y-0.5 active:scale-95 transition-all disabled:opacity-40">
          🖨️ Print Single
        </button>
        <button onClick={printAllReportCards} disabled={filteredStudents.length === 0 || !selectedExam}
          className="px-4 py-2 bg-gradient-to-r from-sky-500 to-indigo-500 text-white text-xs font-bold rounded-full shadow-lg shadow-sky-200/50 hover:shadow-xl hover:scale-105 active:scale-95 transition-all disabled:opacity-40">
          🖨️ Print All ({filteredStudents.length})
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={THEMES.sky} emoji="🎒" label="Students" value={filteredStudents.length} tint="bg-sky-400" />
        <StatCard dense theme={THEMES.sky} emoji="📚" label="Subjects Marked" value={marks.length} tint="bg-emerald-400" />
        <StatCard dense theme={THEMES.sky} emoji="📋" label="Exams" value={exams.length} tint="bg-violet-400" />
        <StatCard dense theme={THEMES.sky} emoji="🏅" label="Grades" value={grades.length} tint="bg-amber-400" />
        <StatCard dense theme={THEMES.sky} emoji="🏆" label="Divisions" value={divisions.length} tint="bg-indigo-400" />
      </div>

      {/* Filters */}
      <Panel className="p-3.5">
        <div className="flex items-end gap-3 flex-wrap">
          <div className="w-full sm:w-auto sm:w-52">
            <Field label="📝 Exam" required>
              <select value={selectedExam} onChange={e => setSelectedExam(Number(e.target.value))}
                className={inp}>
                <option value={0}>-- Select Exam --</option>
                {exams.map((e: any) => <option key={e.id} value={e.id}>{e.name}</option>)}
              </select>
            </Field>
          </div>
          <div className="w-full sm:w-auto sm:w-44">
            <Field label="🏫 Class">
              <select value={selectedClass} onChange={e => { setSelectedClass(Number(e.target.value)); setSelectedSection(''); }}
                className={inp}>
                <option value={0}>All Classes</option>
                {classes.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
          </div>
          <div className="w-full sm:w-auto sm:w-44">
            <Field label="✂️ Section">
              <select value={selectedSection} onChange={e => setSelectedSection(e.target.value)}
                className={inp}>
                <option value="">All Sections</option>
                {sections.filter((s: any) => !selectedClass || s.class_rooms?.includes(selectedClass)).map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
          </div>
        </div>
      </Panel>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
        {/* Left: Student List */}
        <Panel>
          <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60">
            <SectionTitle emoji="👥" title="Students by Class"
              sub={`${grouped.length} class group${grouped.length === 1 ? '' : 's'}`} />
          </div>
          <div className="max-h-[520px] overflow-y-auto">
            {loading ? (
              <LoadingState theme={THEMES.sky} label="Loading students…" />
            ) : grouped.length === 0 ? (
              <EmptyState theme={THEMES.sky} emoji="🎒" title="No students found"
                hint="Adjust the exam, class or section filters above." />
            ) : grouped.map(group => (
              <div key={group.name}>
                <div className="px-4 py-2 bg-slate-50 border-b border-slate-100 sticky top-0 z-10">
                  <p className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">{group.name} ({group.items.length})</p>
                </div>
                {group.items.map(s => {
                  const active = student?.id === s.id;
                  const sMarks = getStudentMarks(s.id);
                  const hasData = sMarks.length > 0;
                  return (
                    <button key={s.id} onClick={() => setSelectedStudent(s.id)}
                      className={`w-full flex items-center gap-3 px-4 py-2.5 text-left transition-all border-b border-slate-50 ${active ? 'bg-sky-50 border-l-4 border-sky-500' : 'hover:bg-sky-50/50'}`}>
                      <div className={`w-8 h-8 rounded-xl flex items-center justify-center text-[10px] font-bold text-white shadow-md shrink-0 ${hasData ? 'bg-gradient-to-br from-emerald-500 to-teal-500' : 'bg-gradient-to-br from-slate-300 to-slate-400'}`}>
                        {s.roll_no || '-'}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className={`text-xs font-bold truncate ${active ? 'text-sky-700' : 'text-slate-700'}`}>{s.full_name || `${s.first_name} ${s.last_name}`}</p>
                        <p className="text-[10px] text-slate-400 font-mono truncate">{s.admission_no}{s.section_name ? ` · ${s.section_name}` : ''}</p>
                      </div>
                      {hasData && <Badge tone="emerald">{sMarks.length} subj</Badge>}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </Panel>

        {/* Right: Preview */}
        <div className="lg:col-span-2">
          <Panel className="bg-gradient-to-br from-sky-50/70 to-indigo-50/50 p-5 flex flex-col items-center min-h-[520px]">
            <div className="self-start mb-4">
              <SectionTitle emoji="🖼️" title="Report Card Preview"
                sub={student ? `${student.full_name || `${student.first_name} ${student.last_name}`} · ${student.class_room_name || ''}` : 'No student selected'} />
            </div>
            {student && selectedExam ? (
              <div ref={cardRef} className="w-full max-w-[600px] bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200">
                {/* Mini Report Card Preview */}
                <div className="bg-gradient-to-r from-[#075985] to-[#075985] px-6 py-4 text-center">
                  <h1 className="text-base font-black text-white">{school?.name || 'School Name'}</h1>
                  <p className="text-sky-200 text-[9px]">{school?.address || ''}</p>
                  <p className="text-white text-[11px] font-bold mt-1">STUDENT REPORT CARD</p>
                  <p className="text-sky-200 text-[9px]">{exams.find(e => e.id === selectedExam)?.name || ''}</p>
                </div>
                <div className="px-6 py-3 grid grid-cols-3 gap-3 bg-sky-50/50 text-[10px] border-b border-sky-100">
                  <div><span className="text-gray-400 font-bold">Name:</span> <span className="font-semibold text-gray-800">{student.full_name || `${student.first_name} ${student.last_name}`}</span></div>
                  <div><span className="text-gray-400 font-bold">Class:</span> <span className="font-semibold text-gray-800">{student.class_room_name} {student.section_name || ''}</span></div>
                  <div><span className="text-gray-400 font-bold">Roll:</span> <span className="font-semibold text-gray-800">{student.roll_no || '-'}</span></div>
                  <div><span className="text-gray-400 font-bold">Adm No:</span> <span className="font-semibold text-gray-800">{student.admission_no}</span></div>
                  <div><span className="text-gray-400 font-bold">Gender:</span> <span className="font-semibold text-gray-800">{student.gender === 'M' ? 'Male' : student.gender === 'F' ? 'Female' : '-'}</span></div>
                  <div><span className="text-gray-400 font-bold">Blood:</span> <span className="font-semibold text-gray-800">{student.blood_group || '-'}</span></div>
                </div>
                {getReportRows(student).every(r => r.empty) && (
                  <div className="mx-6 mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[10px] font-semibold text-amber-700">
                    ⚠️ Marks are not recorded for this exam — the report card will still be generated with subject rows and “—” placeholders.
                  </div>
                )}
                <div className="px-6 py-3">
                  <table className="cute-table w-full text-[10px]"><caption className="cute-caption">📋 Report Card</caption>
                    <thead>
                      <tr className="bg-[#075985] text-white">
                        <th className="py-1.5 px-2 text-left rounded-tl-lg">#</th>
                        <th className="py-1.5 px-2 text-left">Subject</th>
                        <th className="py-1.5 px-2 text-center">Full</th>
                        <th className="py-1.5 px-2 text-center">Obtained</th>
                        <th className="py-1.5 px-2 text-center">Grade</th>
                        <th className="py-1.5 px-2 text-center rounded-tr-lg">GP</th>
                      </tr>
                    </thead>
                    <tbody>
                      {getReportRows(student).map((r, i) => (
                        <tr key={i} className={i % 2 === 0 ? 'bg-gray-50' : 'bg-white'}>
                          <td className="py-1.5 px-2 text-gray-500">{i + 1}</td>
                          <td className="py-1.5 px-2 font-semibold text-gray-800">{r.name}</td>
                          <td className="py-1.5 px-2 text-center text-gray-600">{r.full}</td>
                          <td className="py-1.5 px-2 text-center font-bold text-gray-800">{r.empty ? '—' : r.obtained}</td>
                          <td className="py-1.5 px-2 text-center"><span className="px-1.5 py-0.5 bg-sky-100 text-[#075985] rounded font-bold">{r.empty ? '—' : r.grade}</span></td>
                          <td className="py-1.5 px-2 text-center font-semibold text-gray-700">{r.empty ? '—' : r.gradePoint}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {(() => {
                  const rows = getReportRows(student);
                  const hasMarks = rows.some(r => !r.empty);
                  const totalObtained = rows.reduce((sum, r) => sum + Number(r.obtained || 0), 0);
                  const totalFull = rows.reduce((sum, r) => sum + Number(r.full || 0), 0);
                  const pct = hasMarks && totalFull > 0 ? ((totalObtained / totalFull) * 100).toFixed(1) : '—';
                  const div = getDivision(parseFloat(pct) || 0);
                  const gpa = hasMarks ? calcGPA(getStudentMarks(student.id)) : '—';
                  return (
                    <div className="px-6 py-3 grid grid-cols-3 gap-3 border-t border-gray-200 bg-gray-50">
                      <div className="text-center p-2 bg-sky-50 rounded-lg border border-sky-200"><p className="text-lg font-black text-[#0284C7]">{pct}{hasMarks ? '%' : ''}</p><p className="text-[8px] text-[#0284C7] font-bold uppercase">Percentage</p></div>
                      <div className="text-center p-2 bg-purple-50 rounded-lg border border-purple-200"><p className="text-lg font-black text-purple-600">{gpa}</p><p className="text-[8px] text-purple-400 font-bold uppercase">GPA</p></div>
                      <div className="text-center p-2 bg-emerald-50 rounded-lg border border-emerald-200"><p className="text-lg font-black text-emerald-600">{hasMarks ? (div.name || '-') : '—'}</p><p className="text-[8px] text-emerald-400 font-bold uppercase">Division</p></div>
                    </div>
                  );
                })()}
                <div className="px-6 py-3 grid grid-cols-3 gap-4 text-[9px] text-gray-500 border-t border-gray-200">
                  <div className="text-center"><div className="border-t border-gray-300 mt-8 mb-1" />Class Teacher</div>
                  <div className="text-center"><div className="border-t border-gray-300 mt-8 mb-1" />Examiner</div>
                  <div className="text-center"><div className="border-t border-gray-300 mt-8 mb-1" />Principal</div>
                </div>
              </div>
            ) : (
              <div className="flex-1 flex items-center justify-center w-full">
                <EmptyState theme={THEMES.sky} emoji="📊"
                  title={!selectedExam ? 'Select an exam to preview' : 'Select a student'}
                  hint="Pick an exam and a student from the list to see their report card." />
              </div>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
