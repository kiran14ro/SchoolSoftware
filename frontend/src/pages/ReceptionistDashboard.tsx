import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { portalApi } from '../api';
import { useAuth } from '../context/AuthContext';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, Badge,
  LoadingState, EmptyState,
} from '../components/CuteUI';

const theme = THEMES.amber;

interface ReceptionData {
  stats: {
    total_students: number;
    new_students_this_month: number;
    pending_applications: number;
    applications_today: number;
    today_collection: string;
    today_receipts: number;
    month_collection: string;
    total_classes: number;
    total_sections: number;
  };
  students_by_class: { current_class__name: string | null; count: number }[];
  recent_students: {
    id: number;
    admission_no: string;
    full_name: string;
    class_name: string;
    admission_date: string | null;
    photo: string | null;
  }[];
  recent_applications: {
    id: number;
    application_no: string;
    full_name: string;
    class_name: string;
    status: string;
    applied_date: string;
  }[];
}

const STATUS_TONE: Record<string, 'amber' | 'sky' | 'emerald' | 'rose' | 'slate'> = {
  pending: 'amber',
  reviewing: 'sky',
  accepted: 'emerald',
  rejected: 'rose',
  waitlisted: 'slate',
};

export default function ReceptionistDashboard() {
  const { user } = useAuth();
  const [data, setData] = useState<ReceptionData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        const res = await portalApi.receptionistDashboard();
        if (alive) setData(res.data as ReceptionData);
      } catch (err: any) {
        if (alive) {
          console.error('Receptionist dashboard error:', err);
          toast.error(err?.response?.data?.detail || 'Failed to load reception dashboard');
        }
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  if (loading) {
    return <div className="max-w-4xl mx-auto"><Panel><LoadingState theme={theme} label="Loading reception dashboard…" /></Panel></div>;
  }

  if (!data) {
    return (
      <div className="max-w-2xl mx-auto">
        <Panel>
          <EmptyState theme={theme} emoji="🛎️" title="Reception data unavailable"
            hint="Please refresh the page or contact the administrator if the problem continues." />
        </Panel>
      </div>
    );
  }

  const stats = data.stats;

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader theme={theme} dense emoji="🛎️" decor={['📋', '☎️', '✨']}
        title={`Namaste, ${user?.full_name || user?.username || 'Reception'}!`}
        subtitle="Admissions, enquiries and front-desk collection at a glance"
        badge={{ emoji: '🎒', value: stats.total_students, label: 'Students' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={theme} emoji="🎒" label="Total Students" tint="bg-sky-400"
          value={stats.total_students} hint="Active students" />
        <StatCard dense theme={theme} emoji="🆕" label="New This Month" tint="bg-emerald-400"
          value={stats.new_students_this_month} hint="Admissions" />
        <StatCard dense theme={theme} emoji="📋" label="Pending Applications" tint="bg-amber-400"
          value={stats.pending_applications} hint={`${stats.applications_today} today`} />
        <StatCard dense theme={theme} emoji="💵" label="Today's Collection" tint="bg-indigo-400"
          value={`Rs. ${Number(stats.today_collection || 0).toLocaleString()}`} hint={`${stats.today_receipts} receipts`} />
        <StatCard dense theme={theme} emoji="🏫" label="Classes / Sections" tint="bg-violet-400"
          value={`${stats.total_classes} / ${stats.total_sections}`} hint="School structure" />
      </div>

      <div className="flex flex-wrap gap-2">
        <Link to="/students" className="rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-4 py-2 text-xs font-bold text-white shadow-sm hover:shadow-md">
          🎒 Student Directory
        </Link>
        <Link to="/students/add" className="rounded-xl bg-white px-4 py-2 text-xs font-bold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50">
          ➕ New Admission
        </Link>
        <Link to="/ai-chat" className="rounded-xl bg-white px-4 py-2 text-xs font-bold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50">
          🤖 AI Assistant
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <Panel className="p-4">
          <SectionTitle emoji="🆕" title="Recent Admissions" sub="Latest students added to the school" />
          {data.recent_students.length === 0 ? (
            <EmptyState theme={theme} emoji="🎒" title="No students yet" hint="Newly admitted students will appear here." />
          ) : (
            <div className="mt-3 space-y-2">
              {data.recent_students.map(student => (
                <Link key={student.id} to={`/students/${student.id}/profile`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 px-3 py-2.5 hover:bg-slate-50">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-700 truncate">{student.full_name}</p>
                    <p className="text-[11px] text-slate-400">
                      {student.admission_no} · {student.class_name || 'No class'}
                    </p>
                  </div>
                  <span className="shrink-0 text-[11px] text-slate-400">
                    {student.admission_date || '—'}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </Panel>

        <Panel className="p-4">
          <SectionTitle emoji="📋" title="Recent Applications" sub="Admission applications awaiting action" />
          {data.recent_applications.length === 0 ? (
            <EmptyState theme={theme} emoji="📋" title="No applications" hint="New admission applications will appear here." />
          ) : (
            <div className="mt-3 space-y-2">
              {data.recent_applications.map(app => (
                <div key={app.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-700 truncate">{app.full_name}</p>
                    <p className="text-[11px] text-slate-400">
                      {app.application_no} · {app.class_name || '—'} · {app.applied_date}
                    </p>
                  </div>
                  <Badge tone={STATUS_TONE[app.status] || 'slate'}>{app.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      <Panel className="p-4">
        <SectionTitle emoji="🏫" title="Students by Class" sub="Current strength across classes" />
        {data.students_by_class.length === 0 ? (
          <EmptyState theme={theme} emoji="🏫" title="No class data" hint="Students assigned to classes will be summarised here." />
        ) : (
          <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2">
            {data.students_by_class.map((row, index) => (
              <div key={index} className="rounded-xl bg-amber-50/70 px-3 py-2.5 text-center">
                <p className="text-lg font-black text-amber-700">{row.count}</p>
                <p className="text-[11px] font-bold text-amber-600">{row.current_class__name || 'Unassigned'}</p>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}
