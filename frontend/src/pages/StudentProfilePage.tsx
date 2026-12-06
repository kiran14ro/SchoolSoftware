import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useParams, Link } from 'react-router-dom';
import { students, attendanceApi, examApi } from '../api';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import { adToBs, formatBsDisplayShort } from '../utils/nepaliDate';
import toast from 'react-hot-toast';
import type { Student, Attendance, MarksEntry, AcademicYear, StudentFacilities } from '../types';
import { FacilitiesSummary } from '../components/StudentFacilitiesCards';
import {
  THEMES, Theme, StatCard, TabCards, TabMeta, Panel, SectionTitle,
  Th, Tr, LoadingState, EmptyState, Badge, Money, Field, Modal, Chips, GroupLabel,
} from '../components/CuteUI';

const theme: Theme = THEMES.sky;

const TABS: TabMeta[] = [
  { key: 'personal', label: 'Personal', desc: 'Identity & documents', emoji: '👤' },
  { key: 'academic', label: 'Academic', desc: 'Class & enrollment', emoji: '📚' },
  { key: 'guardian', label: 'Guardian', desc: 'Parents & guardian', emoji: '👨‍👩‍👧' },
  { key: 'facilities', label: 'Facilities', desc: 'Bus, hostel & concessions', emoji: '🎒' },
  { key: 'attendance', label: 'Attendance', desc: 'Daily presence', emoji: '✅' },
  { key: 'marks', label: 'Marks', desc: 'Exam results', emoji: '📝' },
  { key: 'fee', label: 'Fee Ledger', desc: 'Invoices & dues', emoji: '💰' },
  { key: 'payments', label: 'Payments', desc: 'Receipts', emoji: '💳' },
  { key: 'documents', label: 'Documents', desc: 'Identity cards', emoji: '📄' },
];

const GENDER_EMOJI: Record<string, string> = { M: '👦', F: '👧', MALE: '👦', FEMALE: '👧', O: '🧒' };

const fullNameOf = (s: Student | null) =>
  s ? (s.full_name || `${s.first_name} ${s.middle_name || ''} ${s.last_name}`.replace(/\s+/g, ' ').trim()) : '';

const initialsOf = (s: Student) =>
  `${s.first_name?.[0] || ''}${s.last_name?.[0] || ''}`.toUpperCase() || '🙂';

export default function StudentProfilePage() {
  const { id } = useParams();
  const { currentYear } = useActiveAcademicYear();
  const [student, setStudent] = useState<Student | null>(null);
  const [facilities, setFacilities] = useState<StudentFacilities | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('personal');

  useEffect(() => {
    if (!id) return;
    students.get(Number(id))
      .then(r => setStudent(r.data))
      .catch(() => toast.error('Failed to load student'))
      .finally(() => setLoading(false));
  }, [id]);

  // Fetched on its own rather than folded into the student record: it lives in
  // six other modules, and only the Facilities tab needs it. A failure leaves the
  // rest of the profile working and shows an empty card on that one tab.
  useEffect(() => {
    if (!id) return;
    let live = true;
    students.facilities(Number(id))
      .then(r => { if (live) setFacilities(r.data); })
      .catch(() => { if (live) setFacilities(null); });
    return () => { live = false; };
  }, [id, currentYear?.id]);

  if (loading) return (
    <div className="animate-fadeIn">
      <LoadingState theme={theme} label="Loading student profile…" />
    </div>
  );

  if (!student) return (
    <div className="animate-fadeIn">
      <EmptyState theme={theme} emoji="🙈" title="Student not found"
        hint="This student may have been removed. Head back to the student list to pick someone else."
        actionLabel="Back to Students" onAction={() => { window.location.href = '/students'; }} />
    </div>
  );

  const name = fullNameOf(student);
  const classLabel = `${student.class_room_name || '-'}${student.section_name ? ` · ${student.section_name}` : ''}`;
  const attendTotal = student.total_school_days ?? null;
  const attendRate = attendTotal && student.days_present != null
    ? Math.round(((student.days_present) / attendTotal) * 100) : null;

  return (
    <div className="animate-fadeIn space-y-3.5">
      <Link to="/students"
        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white/80 backdrop-blur-md border border-white rounded-2xl text-xs font-bold text-sky-600 shadow-sm hover:bg-sky-50 hover:shadow-md transition-all">
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" /></svg>
        Back to Students
      </Link>

      {/* profile hero */}
      <div className={`relative overflow-hidden bg-gradient-to-br ${theme.grad} rounded-3xl p-4 ${theme.glow}`}>
        <div className="absolute -top-14 -right-10 w-48 h-48 bg-white/10 rounded-full blur-2xl" />
        <div className="absolute -bottom-12 -left-8 w-40 h-40 bg-white/10 rounded-full blur-2xl" />
        <div className="absolute top-6 right-32 text-2xl opacity-40 animate-pulse">✨</div>
        <div className="absolute bottom-4 right-52 text-xl opacity-30">💫</div>
        <div className="relative z-10 flex items-center gap-4 flex-wrap">
          <div className="w-16 h-16 rounded-2xl bg-white/20 border border-white/30 backdrop-blur-sm flex items-center justify-center text-2xl font-extrabold text-white shadow-lg shrink-0">
            {initialsOf(student)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-extrabold text-white font-heading truncate">{name}</h1>
              <span className="text-xl leading-none">{GENDER_EMOJI[student.gender] || '🧒'}</span>
              <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border border-white/25 backdrop-blur-md ${student.is_active ? 'bg-white/20 text-white' : 'bg-rose-500/30 text-rose-50'}`}>
                {student.is_active ? '● Active' : '○ Inactive'}
              </span>
            </div>
            <p className="text-white/85 text-sm mt-0.5 truncate">
              {student.nepali_name ? `${student.nepali_name} · ` : ''}Adm No: {student.admission_no || '-'}
            </p>
            <div className="flex flex-wrap gap-1.5 mt-2">
              {([
                { icon: '🏫', label: classLabel },
                { icon: '🎫', label: `Roll ${student.roll_no || '-'}` },
                { icon: '👶', label: student.date_of_birth || '—' },
                { icon: '📞', label: student.phone || '—' },
                { icon: '🩸', label: student.blood_group || '—' },
              ]).map(b => (
                <span key={b.label}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white/15 backdrop-blur-md border border-white/25 text-white">
                  <span>{b.icon}</span>{b.label || '—'}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <StatCard dense theme={theme} emoji="🏫" label="Class" value={student.class_room_name || '—'}
          tint="bg-sky-400" hint={student.section_name || undefined} />
        <StatCard dense theme={theme} emoji="✅" label="Attendance" value={attendRate == null ? '—' : `${attendRate}%`}
          tint="bg-emerald-400" hint={attendTotal ? `${student.days_present ?? 0}/${attendTotal} days` : undefined} />
        <StatCard dense theme={theme} emoji="🎁" label="Scholarship"
          value={student.is_scholarship ? `${student.scholarship_percent || 'Yes'}%` : 'None'}
          tint="bg-amber-400" />
        <StatCard dense theme={theme} emoji="🚌" label="Bus" value={student.is_bus_holder ? 'Bus Holder' : '—'}
          tint="bg-violet-400" />
      </div>

      <TabCards dense theme={theme} cols="grid-cols-2 sm:grid-cols-4" tabs={TABS} active={tab} onChange={setTab} />

      <Panel className="p-4 sm:p-5">
        {tab === 'personal' && <PersonalTab student={student} />}
        {tab === 'academic' && <AcademicTab student={student} />}
        {tab === 'guardian' && <GuardianTab student={student} />}
        {tab === 'attendance' && <AttendanceTab studentId={student.id} />}
        {tab === 'marks' && <MarksTab studentId={student.id} />}
        {tab === 'fee' && <FeeTab studentId={student.id} currentYear={currentYear} />}
        {tab === 'facilities' && <FacilitiesTab student={student} data={facilities} />}
{tab === 'payments' && <PaymentsTab studentId={student.id} currentYear={currentYear} />}
        {tab === 'documents' && <DocumentsTab student={student} />}
      </Panel>
    </div>
  );
}

/* ------------------------- shared bits ------------------------- */

function InfoRow({ label, value }: { label: string; value: any }) {
  return (
    <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-slate-50/70 hover:bg-sky-50/60 transition-colors">
      <span className="text-[11px] font-semibold text-slate-500">{label}</span>
      <span className="text-xs font-bold text-slate-700 text-right truncate">{value || '-'}</span>
    </div>
  );
}

function InfoCard({ emoji, title, children }: { emoji: string; title: string; children: ReactNode }) {
  return (
    <div>
      <SectionTitle emoji={emoji} title={title} />
      <div className="space-y-1.5 mt-2.5">{children}</div>
    </div>
  );
}

/* ============================ TABS ============================ */

function PersonalTab({ student }: { student: Student }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
      <InfoCard emoji="🧒" title="Personal Details">
        <InfoRow label="Full Name" value={`${student.first_name} ${student.middle_name || ''} ${student.last_name}`} />
        <InfoRow label="Nepali Name" value={student.nepali_name} />
        <InfoRow label="Date of Birth" value={student.date_of_birth} />
        <InfoRow label="Gender" value={student.gender} />
        <InfoRow label="Blood Group" value={student.blood_group} />
        <InfoRow label="Birth Place" value={student.birth_place} />
        <InfoRow label="Nationality" value={student.nationality} />
        <InfoRow label="Religion" value={student.religion} />
        <InfoRow label="Caste" value={student.caste_setting_name || student.caste_setting || '-'} />
      </InfoCard>

      <InfoCard emoji="📞" title="Contact & Address">
        <InfoRow label="Phone" value={student.phone} />
        <InfoRow label="Email" value={student.email} />
        <InfoRow label="Address" value={student.address} />
        <InfoRow label="Province" value={student.perm_province} />
        <InfoRow label="District" value={student.perm_district} />
        <InfoRow label="Municipality" value={student.perm_municipality} />
        <InfoRow label="Ward No" value={student.perm_ward_no} />
      </InfoCard>

      <InfoCard emoji="🎫" title="Admission Info">
        <InfoRow label="Admission No" value={student.admission_no} />
        <InfoRow label="Roll No" value={student.roll_no} />
        <InfoRow label="Symbol No" value={student.symbol_no} />
        <InfoRow label="Registration No" value={student.registration_no} />
        <InfoRow label="Admission Date (BS)" value={student.admission_date_bs} />
        <InfoRow label="Previous School" value={student.previous_school} />
      </InfoCard>

      <InfoCard emoji="👨‍👩‍👧" title="Parent Info">
        <InfoRow label="Father Name" value={student.father_name} />
        <InfoRow label="Father Phone" value={student.father_phone} />
        <InfoRow label="Father Occupation" value={student.father_occupation} />
        <InfoRow label="Mother Name" value={student.mother_name} />
        <InfoRow label="Mother Phone" value={student.mother_phone} />
        <InfoRow label="Mother Occupation" value={student.mother_occupation} />
      </InfoCard>
    </div>
  );
}

function AcademicTab({ student }: { student: Student }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
      <InfoCard emoji="📚" title="Current Enrollment">
        <InfoRow label="Class" value={student.class_room_name} />
        <InfoRow label="Section" value={student.section_name} />
        <InfoRow label="Student Type" value={student.student_type_name} />
        <InfoRow label="Batch" value={student.batch_name} />
        <InfoRow label="Group" value={student.group_name} />
      </InfoCard>

      <InfoCard emoji="✨" title="Additional Info">
        <InfoRow label="Scholarship" value={student.is_scholarship ? `${student.scholarship_percent || 'Yes'}%` : 'No'} />
        <InfoRow label="Bus Holder" value={student.is_bus_holder ? 'Yes' : 'No'} />
      </InfoCard>
    </div>
  );
}

function GuardianTab({ student }: { student: Student }) {
  return (
    <div className="space-y-3">
      <SectionTitle emoji="👨‍👩‍👧" title="Guardian Information" sub="Parents and the primary guardian on record" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <InfoCard emoji="👨" title="Father">
          <InfoRow label="Father Name" value={student.father_name} />
          <InfoRow label="Father Phone" value={student.father_phone} />
          <InfoRow label="Father Occupation" value={student.father_occupation} />
        </InfoCard>

        <InfoCard emoji="👩" title="Mother">
          <InfoRow label="Mother Name" value={student.mother_name} />
          <InfoRow label="Mother Phone" value={student.mother_phone} />
          <InfoRow label="Mother Occupation" value={student.mother_occupation} />
        </InfoCard>

        <InfoCard emoji="🛡️" title="Guardian">
          <InfoRow label="Guardian Name" value={student.guardian_name} />
          <InfoRow label="Guardian Relation" value={student.guardian_relation} />
          <InfoRow label="Guardian Phone" value={student.guardian_phone} />
        </InfoCard>
      </div>
    </div>
  );
}

/* ========================= ATTENDANCE ========================= */

function AttendanceTab({ studentId }: { studentId: number }) {
  const [data, setData] = useState<Attendance[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    attendanceApi.list({ student: studentId, page_size: 50 })
      .then(r => setData(r.data.results || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [studentId]);

  if (loading) return <LoadingState theme={theme} label="Loading attendance…" />;
  if (data.length === 0) return (
    <EmptyState theme={theme} emoji="✅" title="No attendance records found"
      hint="Attendance will appear here once recorded." />
  );

  const present = data.filter(a => a.status === 'Present').length;
  const absent = data.filter(a => a.status === 'Absent').length;
  const late = data.filter(a => a.status === 'Late').length;
  const total = data.length;

  const pill = (s: string) => s === 'Present'
    ? <Badge tone="emerald">✅ Present</Badge>
    : s === 'Absent' ? <Badge tone="rose">❌ Absent</Badge> : <Badge tone="amber">⏰ {s}</Badge>;

  return (
    <div className="space-y-3.5">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <StatCard dense theme={theme} emoji="✅" label="Present" value={present} tint="bg-emerald-400" />
        <StatCard dense theme={theme} emoji="❌" label="Absent" value={absent} tint="bg-rose-400" />
        <StatCard dense theme={theme} emoji="⏰" label="Late" value={late} tint="bg-amber-400" />
        <StatCard dense theme={theme} emoji="📊" label="Rate" value={total > 0 ? Math.round((present / total) * 100) : 0} tint="bg-sky-400" hint="of last 50 records" />
      </div>

      <SectionTitle emoji="📋" title="Attendance Records" sub={`${data.length} entries`} />
      <div className="overflow-x-auto">
        <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Student Profile</caption>
          <thead className="border-b border-slate-100 bg-slate-50/60">
            <tr>
              <Th>Date</Th>
              <Th>Status</Th>
              <Th className="hidden sm:table-cell">Check In</Th>
              <Th>Remarks</Th>
            </tr>
          </thead>
          <tbody>
            {data.map(a => (
              <Tr key={a.id} theme={theme}>
                <td className="px-3 py-2.5 text-xs font-semibold text-slate-700 whitespace-nowrap">{a.date}</td>
                <td className="px-3 py-2.5">{pill(a.status)}</td>
                <td className="px-3 py-2.5 text-xs text-slate-500 hidden sm:table-cell">{a.check_in || '-'}</td>
                <td className="px-3 py-2.5 text-xs text-slate-500">{a.remarks || '-'}</td>
              </Tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ============================ MARKS ============================ */

function MarksTab({ studentId }: { studentId: number }) {
  const [data, setData] = useState<MarksEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    examApi.marks.list({ student: studentId, page_size: 50 })
      .then(r => setData(r.data.results || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [studentId]);

  if (loading) return <LoadingState theme={theme} label="Loading marks…" />;
  if (data.length === 0) return (
    <EmptyState theme={theme} emoji="📝" title="No marks records found"
      hint="Marks will appear here once published." />
  );

  return (
    <div className="space-y-3">
      <SectionTitle emoji="📝" title="Exam Results" sub={`${data.length} subject entries`} />
      <div className="overflow-x-auto">
        <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Student Profile</caption>
          <thead className="border-b border-slate-100 bg-slate-50/60">
            <tr>
              <Th>Subject</Th>
              <Th className="hidden lg:table-cell">Exam</Th>
              <Th align="right">Theory</Th>
              <Th align="right" className="hidden sm:table-cell">Practical</Th>
              <Th align="right">Total</Th>
              <Th>Grade</Th>
            </tr>
          </thead>
          <tbody>
            {data.map(m => (
              <Tr key={m.id} theme={theme}>
                <td className="px-3 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-sm">📖</span>
                    <span className="text-xs font-bold text-slate-700">{m.subject_name || m.subject}</span>
                  </div>
                </td>
                <td className="px-3 py-2.5 text-xs text-slate-500 hidden lg:table-cell">{m.exam}</td>
                <td className="px-3 py-2.5 text-right text-xs text-slate-600">{m.theory_marks ?? '-'}</td>
                <td className="px-3 py-2.5 text-right text-xs text-slate-600 hidden sm:table-cell">{m.practical_marks || '-'}</td>
                <td className="px-3 py-2.5 text-right text-xs font-bold text-slate-800">{m.total_marks ?? '-'}</td>
                <td className="px-3 py-2.5"><Badge tone="indigo">🏅 {m.grade || '-'}</Badge></td>
              </Tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ========================= FEE LEDGER ========================== */

function FeeTab({ studentId, currentYear }: { studentId: number; currentYear: AcademicYear | null }) {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [yearList, setYearList] = useState<any[]>([]);
  const [filterYear, setFilterYear] = useState('');

  useEffect(() => {
    loadYears();
  }, []);

  useEffect(() => {
    loadInvoices();
  }, [filterYear]);

  const loadYears = async () => {
    try {
      const yrRes = await fetch(`/api/students/academic-years/`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('access_token') || ''}` }
      }).then(r => r.json());
      const yrs = yrRes.results || [];
      setYearList(yrs);
      if (currentYear) {
        setFilterYear(String(currentYear.id));
      } else {
        const current = yrs.find((y: any) => y.is_current);
        if (current) setFilterYear(String(current.id));
      }
    } catch (err: any) {}
  };

  const loadInvoices = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ student: String(studentId), page_size: '500' });
      if (filterYear) params.set('academic_year', filterYear);
      const res = await fetch(`/api/fees/invoices/?${params}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('access_token') || ''}` }
      }).then(r => r.json());
      setInvoices(res.results || []);
    } catch (err: any) {}
    setLoading(false);
  };

  if (loading) return <LoadingState theme={theme} label="Loading invoices…" />;

  const totalInvoice = invoices.reduce((s: number, inv: any) => s + (Number(inv.total_amount) || 0), 0);
  const totalPaid = invoices.reduce((s: number, inv: any) => s + (Number(inv.amount_paid) || 0), 0);
  const totalDue = invoices.reduce((s: number, inv: any) => s + (Number(inv.balance) || 0), 0);

  return (
    <div className="space-y-3.5">
      <SectionTitle emoji="💰" title="Fee Ledger" sub="Invoices raised for this student" />

      <Chips theme={theme} value={filterYear} onChange={setFilterYear} items={[
        { key: '', label: '📅 All Sessions' },
        ...yearList.map((y: any) => ({ key: String(y.id), label: `📅 ${y.name}` })),
      ]} />

      {invoices.length === 0 ? (
        <EmptyState theme={theme} emoji="🧾" title="No invoices found"
          hint={filterYear ? 'No invoices exist for this session — try another session.' : 'Invoices will appear here once fees are generated.'} />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <StatCard dense theme={theme} emoji="🧾" label="Total Invoiced" value={`Rs. ${totalInvoice.toLocaleString()}`} tint="bg-sky-400" />
            <StatCard dense theme={theme} emoji="💰" label="Total Paid" value={`Rs. ${totalPaid.toLocaleString()}`} tint="bg-emerald-400" />
            <StatCard dense theme={theme} emoji="⚠️" label="Total Due" value={`Rs. ${totalDue.toLocaleString()}`} tint="bg-rose-400" />
          </div>

          <div className="overflow-x-auto">
            <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Student Profile</caption>
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  <Th className="w-10">#</Th>
                  <Th>Invoice No</Th>
                  <Th className="hidden lg:table-cell">Session</Th>
                  <Th>Status</Th>
                  <Th align="right">Total</Th>
                  <Th align="right" className="hidden sm:table-cell">Paid</Th>
                  <Th align="right">Due</Th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv: any, i: number) => {
                  const due = Number(inv.balance) || 0;
                  const unpaid = inv.status === 'unpaid' || inv.status === 'overdue';
                  return (
                    <Tr key={inv.id} theme={theme}>
                      <td className="px-3 py-2.5 text-[11px] text-slate-400">{i + 1}</td>
                      <td className="px-3 py-2.5">
                        <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-lg bg-sky-50 text-sky-700">{inv.invoice_no}</span>
                      </td>
                      <td className="px-3 py-2.5 hidden lg:table-cell"><Badge tone="sky">📅 {inv.academic_year_name || '-'}</Badge></td>
                      <td className="px-3 py-2.5">
                        {unpaid
                          ? <Badge tone="rose">⚠️ {(inv.status === 'partial' ? 'paid' : inv.status)}</Badge>
                          : <Badge tone="emerald">✅ {(inv.status === 'partial' ? 'paid' : inv.status)}</Badge>}
                      </td>
                      <td className="px-3 py-2.5 text-right"><Money value={Number(inv.total_amount) || 0} /></td>
                      <td className="px-3 py-2.5 text-right hidden sm:table-cell"><Money value={Number(inv.amount_paid) || 0} tone="emerald" /></td>
                      <td className="px-3 py-2.5 text-right"><Money value={due} tone={due > 0 ? 'rose' : 'emerald'} strong /></td>
                    </Tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

/* ========================== PAYMENTS =========================== */

function PaymentsTab({ studentId, currentYear }: { studentId: number; currentYear: AcademicYear | null }) {
  const [payments, setPayments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [yearList, setYearList] = useState<any[]>([]);
  const [filterYear, setFilterYear] = useState('');
  const [previewPayment, setPreviewPayment] = useState<any | null>(null);

  useEffect(() => {
    loadData();
  }, [studentId]);

  useEffect(() => {
    filterPayments();
  }, [filterYear]);

  const loadData = async () => {
    setLoading(true);
    try {
      const yrRes = await fetch(`/api/students/academic-years/`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('access_token') || ''}` }
      }).then(r => r.json());
      const yrs = yrRes.results || [];
      setYearList(yrs);
      if (currentYear) {
        setFilterYear(String(currentYear.id));
      } else {
        const current = yrs.find((y: any) => y.is_current);
        if (current) setFilterYear(String(current.id));
      }
    } catch (err: any) {}
    setLoading(false);
  };

  const filterPayments = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ student: String(studentId), page_size: '500' });
      if (filterYear) params.set('academic_year', filterYear);
      const res = await fetch(`/api/payments/?${params}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('access_token') || ''}` }
      }).then(r => r.json());
      setPayments(res.results || []);
    } catch (err: any) {}
    setLoading(false);
  };

  if (loading) return <LoadingState theme={theme} label="Loading receipts…" />;

  const totalAmount = payments.reduce((s: number, p: any) => s + (Number(p.amount) || 0), 0);

  return (
    <div className="space-y-3.5">
      <SectionTitle emoji="💳" title="Fee Receipts" sub={`${payments.length} receipts collected`} />

      <Chips theme={theme} value={filterYear} onChange={setFilterYear} items={[
        { key: '', label: '📅 All Sessions' },
        ...yearList.map((y: any) => ({ key: String(y.id), label: `📅 ${y.name}` })),
      ]} />

      {payments.length === 0 ? (
        <EmptyState theme={theme} emoji="🧾" title="No receipts found"
          hint={filterYear ? 'No payments were received for this session.' : 'Receipts appear here as soon as a payment is recorded.'} />
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Student Profile</caption>
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  <Th className="w-10">#</Th>
                  <Th>Receipt No</Th>
                  <Th>Date</Th>
                  <Th className="hidden lg:table-cell">Session</Th>
                  <Th className="hidden sm:table-cell">Mode</Th>
                  <Th align="right">Amount</Th>
                  <Th align="right">Receipt</Th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p: any, i: number) => (
                  <Tr key={p.id} theme={theme}>
                    <td className="px-3 py-2.5 text-[11px] text-slate-400">{i + 1}</td>
                    <td className="px-3 py-2.5">
                      <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-lg bg-sky-50 text-sky-700">{p.receipt_no || p.payment_no}</span>
                    </td>
                    <td className="px-3 py-2.5 text-xs font-semibold text-slate-700 whitespace-nowrap">
                      {formatBsDisplayShort(p.date_bs || adToBs(p.date)) || p.date}
                    </td>
                    <td className="px-3 py-2.5 hidden lg:table-cell"><Badge tone="sky">📅 {p.academic_year_name || '-'}</Badge></td>
                    <td className="px-3 py-2.5 text-xs text-slate-500 capitalize hidden sm:table-cell">{p.payment_mode}</td>
                    <td className="px-3 py-2.5 text-right"><Money value={Number(p.amount) || 0} tone="emerald" strong /></td>
                    <td className="px-3 py-2.5 text-right">
                      <button onClick={() => setPreviewPayment(p)}
                        className="px-3 py-1.5 text-xs font-bold text-sky-600 bg-sky-50 hover:bg-sky-100 rounded-xl transition-colors">🧾 View</button>
                    </td>
                  </Tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between gap-3 px-4 py-2.5 bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200/70 rounded-2xl">
            <span className="text-xs font-bold text-emerald-700">💚 Total Receipts: {payments.length}</span>
            <span className="flex items-center gap-2 text-xs">
              <span className="font-semibold text-emerald-600">Total Paid</span>
              <Money value={totalAmount} tone="emerald" strong />
            </span>
          </div>
        </>
      )}

      {/* Receipt Preview Modal */}
      {previewPayment && (
        <Modal theme={theme} emoji="🧾" title="Fee Receipt" subtitle={previewPayment.receipt_no || previewPayment.payment_no}
          onClose={() => setPreviewPayment(null)}
          footer={
            <div className="flex justify-end">
              <button onClick={() => setPreviewPayment(null)}
                className="px-5 py-2 text-sm font-bold bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-xl shadow-lg shadow-sky-200/50 hover:shadow-xl transition-all">Close</button>
            </div>
          }>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <Field label="Receipt No">
                <div className="px-3 py-2 rounded-xl bg-sky-50 border border-sky-100 text-xs font-bold font-mono text-sky-700 truncate">
                  {previewPayment.receipt_no || previewPayment.payment_no}
                </div>
              </Field>
              <Field label="Date">
                <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-100 text-xs font-bold text-slate-700 truncate">
                  {formatBsDisplayShort(previewPayment.date_bs || adToBs(previewPayment.date)) || previewPayment.date}
                </div>
              </Field>
              <Field label="Session">
                <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-100 text-xs font-bold text-slate-700 truncate">
                  {previewPayment.academic_year_name}
                </div>
              </Field>
              <Field label="Mode">
                <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-100 text-xs font-bold text-slate-700 capitalize truncate">
                  {previewPayment.payment_mode}
                </div>
              </Field>
            </div>
            <div className="rounded-2xl bg-gradient-to-r from-sky-50 to-indigo-50 border border-sky-200/70 p-4 flex items-center justify-between">
              <div>
                <GroupLabel emoji="💰">Amount Paid</GroupLabel>
                <p className="text-[11px] text-slate-400 mt-0.5">Thank you for your payment! 🙏</p>
              </div>
              <Money value={Number(previewPayment.amount) || 0} tone="emerald" strong />
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ========================= FACILITIES ========================= */

/**
 * Read-only on purpose. A bus seat belongs to Transport, a bed to Hostel and a
 * concession to the fee engine, so this tab reports what those modules say and
 * links to each one. Editing here would mean a second place where the same fact
 * can be changed, and the two would eventually disagree.
 */
function FacilitiesTab({ student, data }: { student: Student; data: StudentFacilities | null }) {
  if (!data) return (
    <Panel>
      <EmptyState theme={theme} emoji="🎒" title="Facilities unavailable"
        hint={`Could not read the facility records for ${fullNameOf(student)}. Everything else on this profile still works — try the Facilities tab again shortly.`} />
    </Panel>
  );
  return (
    <div className="space-y-3">
      <FacilitiesSummary data={data} />
      <p className="px-1 text-[11px] text-slate-400">
        Figures are resolved live from Transport, Hostel, the fee engine and Library — the same
        numbers used to bill this student, so nothing here is a separately kept copy.
      </p>
    </div>
  );
}

/* ========================= DOCUMENTS =========================== */

function DocumentsTab({ student }: { student: Student }) {
  const doc = (emoji: string, title: string, value: string) => (
    <div className="flex items-center gap-3 p-4 rounded-2xl bg-white/80 border border-slate-100 hover:border-sky-200 hover:shadow-md transition-all">
      <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-xl shrink-0">{emoji}</div>
      <div className="min-w-0">
        <p className="text-xs font-bold text-slate-700">{title}</p>
        <p className="text-[11px] text-slate-400 font-mono truncate">{value}</p>
      </div>
    </div>
  );

  return (
    <div className="space-y-3">
      <SectionTitle emoji="📄" title="Student Information" sub="Identity numbers used on school documents" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {doc('🎫', 'Admission No', student.admission_no || 'N/A')}
        {doc('📘', 'Registration No', student.registration_no || 'N/A')}
        {doc('🔢', 'Symbol No', student.symbol_no || 'N/A')}
        {doc('📇', 'EMIS Code', student.emis_code || 'N/A')}
      </div>
    </div>
  );
}
