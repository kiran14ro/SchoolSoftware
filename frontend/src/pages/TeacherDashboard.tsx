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

interface SubjectRow {
  id: number;
  name: string;
  code?: string;
  class: string;
  classes: string[];
}

interface PayslipRow {
  id: number;
  payslip_no: string;
  month: number;
  year: number;
  net_pay: string;
  status: string;
}

interface ExamRow {
  id: number;
  name: string;
  start_date: string;
  end_date: string;
}

interface TeacherData {
  teacher: {
    name: string;
    employee_code: string;
    designation: string;
    department: string;
    photo: string | null;
  };
  subjects: SubjectRow[];
  total_subjects: number;
  total_students: number;
  total_classes: number;
  today_attendance: { present: number; absent: number; marked: number };
  pending_leaves: number;
  payslips: PayslipRow[];
  upcoming_exams: ExamRow[];
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export default function TeacherDashboard() {
  const { user } = useAuth();
  const [data, setData] = useState<TeacherData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        const res = await portalApi.teacherDashboard();
        if (alive) setData(res.data as TeacherData);
      } catch (err: any) {
        if (alive) {
          console.error('Teacher dashboard error:', err);
          toast.error(err?.response?.data?.detail || 'Failed to load teacher dashboard');
        }
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  if (loading) {
    return <div className="max-w-4xl mx-auto"><Panel><LoadingState theme={theme} label="Loading teacher dashboard…" /></Panel></div>;
  }

  if (!data) {
    return (
      <div className="max-w-2xl mx-auto">
        <Panel>
          <EmptyState theme={theme} emoji="🍎" title="Teacher profile not available"
            hint="Your account is not linked to a teacher record yet. Please contact the school administrator." />
        </Panel>
      </div>
    );
  }

  const attendance = data.today_attendance || { present: 0, absent: 0, marked: 0 };

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader theme={theme} dense emoji="👩‍🏫" decor={['📚', '✏️', '✨']}
        title={`Namaste, ${data.teacher.name || user?.full_name || 'Teacher'}!`}
        subtitle="Your classes, students and daily teaching summary"
        badge={{ emoji: '📚', value: data.total_subjects, label: 'Subjects' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={theme} emoji="📚" label="My Subjects" tint="bg-sky-400"
          value={data.total_subjects} hint="Assigned to you" />
        <StatCard dense theme={theme} emoji="🎒" label="My Students" tint="bg-indigo-400"
          value={data.total_students} hint={`${data.total_classes} classes`} />
        <StatCard dense theme={theme} emoji="✅" label="Present Today" tint="bg-emerald-400"
          value={attendance.present} hint={`${attendance.marked} marked`} />
        <StatCard dense theme={theme} emoji="📝" label="Pending Leaves" tint="bg-amber-400"
          value={data.pending_leaves} hint="Awaiting approval" />
        <StatCard dense theme={theme} emoji="💰" label="Payslips" tint="bg-violet-400"
          value={data.payslips.length} hint="Recent slips" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <Panel className="p-4">
          <SectionTitle emoji="📚" title="My Subjects" sub="Classes you are assigned to teach" />
          {data.subjects.length === 0 ? (
            <EmptyState theme={theme} emoji="📖" title="No subjects assigned"
              hint="The academic team has not assigned any subject to your account yet." />
          ) : (
            <div className="mt-3 space-y-2">
              {data.subjects.map(subject => (
                <div key={subject.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-700 truncate">{subject.name}</p>
                    <p className="text-[11px] text-slate-400 truncate">
                      {subject.code ? `${subject.code} • ` : ''}{subject.class || 'No class'}
                    </p>
                  </div>
                  <Link to="/attendance"
                    className="shrink-0 rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-sky-700 ring-1 ring-sky-100 hover:bg-sky-50">
                    Attendance
                  </Link>
                </div>
              ))}
            </div>
          )}
        </Panel>

        <Panel className="p-4">
          <SectionTitle emoji="✅" title="Today's Attendance" sub="Records you marked today" />
          <div className="mt-3 grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-emerald-50 px-3 py-3 text-center">
              <p className="text-2xl font-black text-emerald-600">{attendance.present}</p>
              <p className="text-[11px] font-bold text-emerald-700">Present</p>
            </div>
            <div className="rounded-xl bg-rose-50 px-3 py-3 text-center">
              <p className="text-2xl font-black text-rose-500">{attendance.absent}</p>
              <p className="text-[11px] font-bold text-rose-600">Absent</p>
            </div>
            <div className="rounded-xl bg-sky-50 px-3 py-3 text-center">
              <p className="text-2xl font-black text-sky-600">{attendance.marked}</p>
              <p className="text-[11px] font-bold text-sky-700">Marked</p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link to="/attendance" className="rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-3 py-2 text-xs font-bold text-white shadow-sm hover:shadow-md">
              Mark Attendance
            </Link>
            <Link to="/examination" className="rounded-xl bg-white px-3 py-2 text-xs font-bold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50">
              Enter Marks
            </Link>
            <Link to="/students" className="rounded-xl bg-white px-3 py-2 text-xs font-bold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50">
              My Students
            </Link>
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <Panel className="p-4">
          <SectionTitle emoji="📅" title="Upcoming Exams" sub="Exams for your classes" />
          {data.upcoming_exams.length === 0 ? (
            <EmptyState theme={theme} emoji="🗓️" title="No upcoming exams" hint="Scheduled exams will appear here." />
          ) : (
            <div className="mt-3 space-y-2">
              {data.upcoming_exams.map(exam => (
                <div key={exam.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 px-3 py-2.5">
                  <div>
                    <p className="text-sm font-bold text-slate-700">{exam.name}</p>
                    <p className="text-[11px] text-slate-400">{exam.start_date} → {exam.end_date}</p>
                  </div>
                  <Badge tone="sky">Exam</Badge>
                </div>
              ))}
            </div>
          )}
        </Panel>

        <Panel className="p-4">
          <SectionTitle emoji="💰" title="Recent Payslips" sub="Your own salary records only" />
          {data.payslips.length === 0 ? (
            <EmptyState theme={theme} emoji="🧾" title="No payslips yet" hint="Salary slips generated by the accountant will appear here." />
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="cute-table w-full text-left text-xs"><caption className="cute-caption">📋 Teacher Dashboard</caption>
                <thead>
                  <tr className="text-[11px] uppercase tracking-wide text-slate-400">
                    <th className="pb-2 font-bold">Period</th>
                    <th className="pb-2 font-bold">Net Pay</th>
                    <th className="pb-2 font-bold">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.payslips.map(slip => (
                    <tr key={slip.id} className="border-t border-slate-100">
                      <td className="py-2 font-medium text-slate-600">{MONTHS[slip.month - 1]} {slip.year}</td>
                      <td className="py-2 font-mono font-bold text-slate-700">Rs. {Number(slip.net_pay || 0).toLocaleString()}</td>
                      <td className="py-2">
                        <Badge tone={slip.status === 'Paid' ? 'emerald' : 'amber'}>{slip.status}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
