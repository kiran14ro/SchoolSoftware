import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { portalApi } from '../api';
import { useAuth } from '../context/AuthContext';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, Badge,
  LoadingState, EmptyState,
} from '../components/CuteUI';

const theme = THEMES.sky;

interface StudentProfile {
  id: number;
  admission_no: string;
  roll_no?: string;
  first_name: string;
  middle_name?: string;
  last_name: string;
  full_name?: string;
  current_class_name?: string;
  section_name?: string;
  academic_year_name?: string;
  father_name?: string;
  mother_name?: string;
  guardian_name?: string;
  guardian_phone?: string;
  photo?: string | null;
}

interface PortalStats {
  totalChildren: number;
  todayAttendance: number;
  pendingFees: number;
  totalPayments: number;
  classNames: string[];
}

interface AttendanceRow {
  id: number;
  date: string;
  status: string;
  check_in?: string | null;
  check_out?: string | null;
  remarks?: string;
}

interface ExamRow {
  id: number;
  exam_name: string;
  subject_name: string;
  total_marks: string | number;
  grade: string;
  grade_point: string | number;
}

interface ProgressRow {
  exam_name: string;
  percentage: string;
  grade: string;
  gpa: string;
  rank: number | null;
}

const STATUS_TONE: Record<string, 'emerald' | 'amber' | 'rose' | 'slate'> = {
  Present: 'emerald',
  Late: 'amber',
  Absent: 'rose',
};

export default function StudentDashboard() {
  const { user } = useAuth();
  const [student, setStudent] = useState<StudentProfile | null>(null);
  const [stats, setStats] = useState<PortalStats | null>(null);
  const [attendance, setAttendance] = useState<AttendanceRow[]>([]);
  const [results, setResults] = useState<ExamRow[]>([]);
  const [progress, setProgress] = useState<ProgressRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        const dashboard = await portalApi.dashboard();
        const data = dashboard.data as {
          children?: StudentProfile[];
          stats?: Partial<PortalStats> & { pendingFees?: string | number; totalPayments?: string | number };
        };

        const profile = data.children?.[0] || null;
        if (alive) {
          setStudent(profile);
          setStats({
            totalChildren: data.stats?.totalChildren ?? 0,
            todayAttendance: data.stats?.todayAttendance ?? 0,
            pendingFees: Number(data.stats?.pendingFees ?? 0),
            totalPayments: Number(data.stats?.totalPayments ?? 0),
            classNames: data.stats?.classNames ?? [],
          });
        }

        const [attendanceRes, resultsRes, progressRes] = await Promise.allSettled([
          portalApi.attendance(),
          portalApi.examResults(),
          portalApi.progress(),
        ]);
        if (!alive) return;
        if (attendanceRes.status === 'fulfilled') setAttendance((attendanceRes.value.data || []).slice(0, 10));
        if (resultsRes.status === 'fulfilled') setResults((resultsRes.value.data || []).slice(0, 10));
        if (progressRes.status === 'fulfilled') setProgress((progressRes.value.data || []).slice(0, 5));
      } catch (err: any) {
        if (alive) {
          console.error('Student dashboard error:', err);
          toast.error(err?.response?.data?.detail || 'Failed to load student dashboard');
        }
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  if (loading) {
    return <div className="max-w-4xl mx-auto"><Panel><LoadingState theme={theme} label="Loading student dashboard…" /></Panel></div>;
  }

  if (!student) {
    return (
      <div className="max-w-2xl mx-auto">
        <Panel>
          <EmptyState theme={theme} emoji="🎒" title="Student profile not found"
            hint="Your login is not linked to a student record yet. Please contact the school office." />
        </Panel>
      </div>
    );
  }

  const fullName = student.full_name || `${student.first_name} ${student.last_name}`.trim();

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader theme={theme} dense emoji="👋" decor={['☁️', '✨', '💫']}
        title={`Hello, ${student.first_name}!`}
        subtitle="Welcome to your student portal — here is your school summary"
        badge={{ emoji: '🎒', value: student.current_class_name || '—', label: 'Class' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={theme} emoji="✅" label="Today's Attendance" tint="bg-emerald-400"
          value={stats?.todayAttendance ? 'Present' : 'Not marked'} hint={new Date().toLocaleDateString()} />
        <StatCard dense theme={theme} emoji="💰" label="Pending Fees" tint="bg-amber-400"
          value={`Rs. ${Number(stats?.pendingFees || 0).toLocaleString()}`} hint="Amount due" />
        <StatCard dense theme={theme} emoji="💵" label="Total Paid" tint="bg-indigo-400"
          value={`Rs. ${Number(stats?.totalPayments || 0).toLocaleString()}`} hint="Payments recorded" />
        <StatCard dense theme={theme} emoji="📝" label="Exam Results" tint="bg-violet-400"
          value={results.length} hint="Recent marks" />
        <StatCard dense theme={theme} emoji="🏫" label="Class" tint="bg-sky-400"
          value={student.current_class_name || '—'} hint={student.section_name || 'No section'} />
      </div>

      <Panel className="p-4">
        <div className="flex items-center gap-4 flex-wrap">
          <div className="w-16 h-16 bg-gradient-to-br from-sky-400 to-indigo-400 rounded-2xl flex items-center justify-center text-white text-xl font-bold shadow-md shrink-0 overflow-hidden">
            {student.photo
              ? <img src={student.photo} alt={fullName} className="w-full h-full object-cover" />
              : <>{student.first_name?.[0]}{student.last_name?.[0]}</>}
          </div>
          <div className="flex-1 min-w-[180px]">
            <h2 className="text-lg font-extrabold text-slate-800 font-heading">{fullName}</h2>
            <div className="flex items-center gap-2 flex-wrap mt-1.5">
              <Badge tone="sky">🆔 {student.admission_no}</Badge>
              <Badge tone="indigo">🏫 {student.current_class_name || 'Not assigned'}</Badge>
              <Badge tone="violet">🧩 {student.section_name || 'No section'}</Badge>
              {student.roll_no && <Badge tone="teal">🔢 Roll {student.roll_no}</Badge>}
            </div>
          </div>
          <Badge tone="emerald">🎒 Student</Badge>
        </div>
      </Panel>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <Panel className="p-4">
          <SectionTitle emoji="✅" title="Recent Attendance" sub="Your last ten attendance records" />
          {attendance.length === 0 ? (
            <EmptyState theme={theme} emoji="📅" title="No attendance yet" hint="Attendance marked by your teacher will appear here." />
          ) : (
            <div className="mt-3 space-y-1.5">
              {attendance.map(row => (
                <div key={row.id} className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2">
                  <span className="text-xs font-medium text-slate-600">{row.date}</span>
                  <Badge tone={STATUS_TONE[row.status] || 'slate'}>{row.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </Panel>

        <Panel className="p-4">
          <SectionTitle emoji="📝" title="Exam Results" sub="Your latest subject marks" />
          {results.length === 0 ? (
            <EmptyState theme={theme} emoji="📄" title="No results published" hint="Marks entered by your teachers will appear here." />
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="cute-table w-full text-left text-xs"><caption className="cute-caption">📋 Student Dashboard</caption>
                <thead>
                  <tr className="text-[11px] uppercase tracking-wide text-slate-400">
                    <th className="pb-2 font-bold">Exam</th>
                    <th className="pb-2 font-bold">Subject</th>
                    <th className="pb-2 font-bold">Marks</th>
                    <th className="pb-2 font-bold">Grade</th>
                  </tr>
                </thead>
                <tbody>
                  {results.map(row => (
                    <tr key={row.id} className="border-t border-slate-100">
                      <td className="py-2 text-slate-600">{row.exam_name}</td>
                      <td className="py-2 font-medium text-slate-700">{row.subject_name}</td>
                      <td className="py-2 font-mono text-slate-700">{row.total_marks}</td>
                      <td className="py-2"><Badge tone="sky">{row.grade || '—'}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <Panel className="p-4">
          <SectionTitle emoji="📊" title="Progress Cards" sub="Overall performance by exam" />
          {progress.length === 0 ? (
            <EmptyState theme={theme} emoji="📈" title="No progress cards" hint="Progress cards published by the school will appear here." />
          ) : (
            <div className="mt-3 space-y-2">
              {progress.map((row, index) => (
                <div key={index} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 px-3 py-2.5">
                  <div>
                    <p className="text-sm font-bold text-slate-700">{row.exam_name}</p>
                    <p className="text-[11px] text-slate-400">GPA {row.gpa} · Rank {row.rank ?? '—'}</p>
                  </div>
                  <Badge tone="indigo">{row.percentage}% · {row.grade}</Badge>
                </div>
              ))}
            </div>
          )}
        </Panel>

        <Panel className="p-4">
          <SectionTitle emoji="⚡" title="Quick Links" sub="Jump to your school pages" />
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Link to="/attendance" className="rounded-xl bg-sky-50 px-3 py-3 text-center text-xs font-bold text-sky-700 hover:bg-sky-100">📅 Attendance</Link>
            <Link to="/examination" className="rounded-xl bg-violet-50 px-3 py-3 text-center text-xs font-bold text-violet-700 hover:bg-violet-100">📝 Examination</Link>
            <Link to="/cas" className="rounded-xl bg-emerald-50 px-3 py-3 text-center text-xs font-bold text-emerald-700 hover:bg-emerald-100">🧩 CAS</Link>
            <Link to="/library/opac" className="rounded-xl bg-amber-50 px-3 py-3 text-center text-xs font-bold text-amber-700 hover:bg-amber-100">📚 Library</Link>
            <Link to="/ai-chat" className="rounded-xl bg-indigo-50 px-3 py-3 text-center text-xs font-bold text-indigo-700 hover:bg-indigo-100 col-span-2">🤖 Ask AI Assistant</Link>
          </div>
        </Panel>
      </div>
    </div>
  );
}
