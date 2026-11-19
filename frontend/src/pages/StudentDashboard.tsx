import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { students, invoices, payments, attendanceApi, examApi } from '../api';
import toast from 'react-hot-toast';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, Badge,
  LoadingState, EmptyState,
} from '../components/CuteUI';

interface StudentStats {
  totalStudents: number;
  todayAttendance: number;
  pendingFees: number;
  upcomingExams: number;
  libraryBooks: number;
  hostelCapacity: number;
}

export default function StudentDashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState<StudentStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [studentDetails, setStudentDetails] = useState<any>(null);

  useEffect(() => {
    if (user?.role === 'STUDENT') {
      fetchStudentStats();
    } else {
      setLoading(false);
    }
  }, [user?.id]);

  const fetchStudentStats = async () => {
    try {
      setLoading(true);
      // Fetch student-specific data
      const [studentRes, invoiceRes, attendanceRes, examsRes] = await Promise.all([
        user?.id ? students.get(user.id) : Promise.resolve({ data: null }),
        user?.id ? invoices.list({ student: user.id, page_size: 100 }) : Promise.resolve({ data: { results: [] } }),
        user?.id ? attendanceApi.list({ student: user.id, page_size: 100 }) : Promise.resolve({ data: { results: [] } }),
        user?.id ? examApi.exams.list({ student: user.id, page_size: 100 }) : Promise.resolve({ data: { results: [] } }),
      ]);

      const student = studentRes.data;
      setStudentDetails(student);

      const today = new Date().toISOString().split('T')[0];
      const todayAttendance = attendanceRes.data?.results?.filter(
        (att: any) => att.date === today
      ).length || 0;

      const pendingFees = invoiceRes.data?.results?.filter(
        (inv: any) => inv.status !== 'paid' && inv.status !== 'cancelled'
      ).reduce((sum: number, inv: any) => sum + (inv.total_amount || 0), 0) || 0;

      setStats({
        totalStudents: 1,
        todayAttendance,
        pendingFees,
        upcomingExams: examsRes.data?.results?.length || 0,
        libraryBooks: (student as any)?.library_access_count || 0,
        hostelCapacity: (student as any)?.hostel_capacity || 0,
      });
    } catch (error) {
      console.error('Error fetching student stats:', error);
      toast.error('Failed to load student statistics');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto">
        <Panel><LoadingState theme={THEMES.sky} label="Loading student dashboard…" /></Panel>
      </div>
    );
  }

  if (!studentDetails) {
    return (
      <div className="max-w-2xl mx-auto">
        <Panel>
          <EmptyState theme={THEMES.sky} emoji="🔍" title="Student profile not found"
            hint="Unable to load student information" />
        </Panel>
      </div>
    );
  }

  const schedule = [
    { time: '08:00', title: 'Morning Assembly', sub: 'All classes gathering', emoji: '🌅', tint: 'from-sky-400 to-indigo-400', tintText: 'text-sky-700', tintBg: 'bg-sky-50' },
    { time: '09:00', title: 'Class Starting', sub: 'Regular classes begin', emoji: '📚', tint: 'from-emerald-400 to-teal-400', tintText: 'text-emerald-700', tintBg: 'bg-emerald-50' },
    { time: '10:30', title: 'Break Time', sub: '15-minute break', emoji: '☕', tint: 'from-violet-400 to-indigo-400', tintText: 'text-violet-700', tintBg: 'bg-violet-50' },
  ];

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader theme={THEMES.sky} dense emoji="👋" decor={['☁️', '✨', '💫']}
        title={`Hello, ${studentDetails.first_name} ${studentDetails.last_name}!`}
        subtitle="Welcome to your student portal 💙"
        badge={{ emoji: '🎒', value: studentDetails.class_room_name || '—', label: 'Class' }} />

      <Panel className="p-4">
        <div className="flex items-center gap-4 flex-wrap">
          <div className="w-16 h-16 bg-gradient-to-br from-sky-400 to-indigo-400 rounded-2xl flex items-center justify-center text-white text-xl font-bold shadow-md shrink-0">
            {studentDetails.first_name?.[0]}{studentDetails.last_name?.[0]}
          </div>
          <div className="flex-1 min-w-[180px]">
            <h2 className="text-lg font-extrabold text-slate-800 font-heading">
              {studentDetails.first_name} {studentDetails.last_name}
            </h2>
            <div className="flex items-center gap-2 flex-wrap mt-1.5">
              <Badge tone="sky">🆔 {studentDetails.admission_no}</Badge>
              <Badge tone="indigo">🏫 {studentDetails.class_room_name || 'Not assigned'}</Badge>
              <Badge tone="violet">🧩 {studentDetails.section_name || 'Not assigned'}</Badge>
            </div>
          </div>
          <Badge tone="emerald">🎒 Student</Badge>
        </div>
      </Panel>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={THEMES.sky} emoji="✅" label="Attendance Today" tint="bg-emerald-400"
          value={stats?.todayAttendance || 0} hint="Today sessions" />
        <StatCard dense theme={THEMES.sky} emoji="💰" label="Pending Fees" tint="bg-amber-400"
          value={stats?.pendingFees || 0} hint="Amount due" />
        <StatCard dense theme={THEMES.sky} emoji="📝" label="Upcoming Exams" tint="bg-sky-400"
          value={stats?.upcomingExams || 0} hint="Scheduled exams" />
        <StatCard dense theme={THEMES.sky} emoji="📚" label="Library Books" tint="bg-violet-400"
          value={stats?.libraryBooks || 0} hint="Total checked out" />
        <StatCard dense theme={THEMES.sky} emoji="🏠" label="Hostel Capacity" tint="bg-indigo-400"
          value={stats?.hostelCapacity || 0} hint="Beds available" />
      </div>

      <Panel className="p-4">
        <SectionTitle emoji="⚡" title="Quick Actions" sub="Your school life, one tap away" />
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 mt-3">
          <QuickAction title="View Profile" icon="👤" link="/student-profile" color="bg-sky-50 hover:bg-sky-100 text-sky-700" />
          <QuickAction title="Fee Details" icon="💰" link="/fees" color="bg-emerald-50 hover:bg-emerald-100 text-emerald-700" />
          <QuickAction title="Exams" icon="📝" link="/exams" color="bg-indigo-50 hover:bg-indigo-100 text-indigo-700" />
          <QuickAction title="Attendance" icon="✅" link="/attendance" color="bg-sky-50 hover:bg-sky-100 text-sky-700" />
          <QuickAction title="Library" icon="📚" link="/library" color="bg-violet-50 hover:bg-violet-100 text-violet-700" />
        </div>
      </Panel>

      <Panel className="p-4">
        <SectionTitle emoji="🗓️" title="Today's Schedule" sub="A happy little rhythm for your day" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mt-3">
          {schedule.map(s => (
            <div key={s.time} className={`flex items-center gap-3 p-3 rounded-2xl ${s.tintBg} border border-white/80 shadow-sm hover:-translate-y-0.5 hover:shadow-md transition-all`}>
              <div className={`w-11 h-11 rounded-2xl bg-gradient-to-br ${s.tint} flex items-center justify-center text-base shadow-md shrink-0`}>
                <span>{s.emoji}</span>
              </div>
              <div className="min-w-0">
                <p className={`text-[11px] font-extrabold ${s.tintText}`}>{s.time}</p>
                <p className="text-[13px] font-bold text-slate-700 truncate">{s.title}</p>
                <p className="text-[11px] text-slate-400 truncate">{s.sub}</p>
              </div>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}

function QuickAction({
  title,
  icon,
  link,
  color
}: {
  title: string;
  icon: string;
  link: string;
  color: string;
}) {
  return (
    <a
      href={link}
      className={`p-3 rounded-2xl border border-white/80 transition-all duration-200 cursor-pointer flex items-center gap-2.5 shadow-sm hover:shadow-md hover:-translate-y-0.5 hover:scale-[1.02] active:scale-95 ${color}`}
    >
      <span className="w-8 h-8 rounded-xl bg-white/70 flex items-center justify-center text-base shadow-sm shrink-0">{icon}</span>
      <span className="text-xs font-bold truncate">{title}</span>
    </a>
  );
}
