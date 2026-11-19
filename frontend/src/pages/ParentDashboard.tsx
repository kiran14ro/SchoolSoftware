import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { portalApi } from '../api';
import toast from 'react-hot-toast';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, Badge,
  LoadingState, EmptyState,
} from '../components/CuteUI';

/** Fields returned by GET /api/portal/dashboard/ (PortalStudentProfileSerializer). */
interface Child {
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
  is_scholarship?: boolean;
  is_bus_holder?: boolean;
  father_name?: string;
  mother_name?: string;
  photo?: string | null;
}

interface ParentStats {
  totalChildren: number;
  todayAttendance: number;
  pendingFees: number;
  totalPayments: number;
  classNames: string[];
}

export default function ParentDashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState<ParentStats | null>(null);
  const [children, setChildren] = useState<Child[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user?.role === 'PARENT') {
      fetchParentData();
    } else {
      setLoading(false);
    }
  }, [user?.id]);

  const fetchParentData = async () => {
    try {
      setLoading(true);
      // Real server-computed data. Nothing is generated in the browser.
      const res = await portalApi.dashboard();
      const data = res.data as {
        children?: Child[];
        stats?: {
          totalChildren?: number;
          todayAttendance?: number;
          pendingFees?: string | number;
          totalPayments?: string | number;
          classNames?: string[];
        };
      };

      setChildren(data.children || []);
      setStats({
        totalChildren: data.stats?.totalChildren ?? 0,
        todayAttendance: data.stats?.todayAttendance ?? 0,
        pendingFees: Number(data.stats?.pendingFees ?? 0),
        totalPayments: Number(data.stats?.totalPayments ?? 0),
        classNames: data.stats?.classNames ?? [],
      });
    } catch (error) {
      console.error('Error fetching parent data:', error);
      toast.error('Failed to load parent information');
      setChildren([]);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto">
        <Panel><LoadingState theme={THEMES.sky} label="Loading parent dashboard…" /></Panel>
      </div>
    );
  }

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader theme={THEMES.sky} dense emoji="👨‍👩‍👧‍👦" decor={['☁️', '✨', '💫']}
        title="Welcome, Parent!" subtitle="Here are your children's school updates 💙"
        badge={{ emoji: '🎒', value: stats?.totalChildren || 0, label: 'Children' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={THEMES.sky} emoji="👥" label="Total Children" tint="bg-sky-400"
          value={stats?.totalChildren || 0} hint="Children in your care" />
        <StatCard dense theme={THEMES.sky} emoji="✅" label="Today's Attendance" tint="bg-emerald-400"
          value={stats?.todayAttendance || 0} hint={`Out of ${stats?.totalChildren || 0}`} />
        <StatCard dense theme={THEMES.sky} emoji="💰" label="Pending Fees" tint="bg-amber-400"
          value={stats?.pendingFees || 0} hint="Amount due" />
        <StatCard dense theme={THEMES.sky} emoji="💵" label="Total Payments" tint="bg-indigo-400"
          value={stats?.totalPayments || 0} hint="Paid amount" />
        <StatCard dense theme={THEMES.sky} emoji="🏫" label="Classes" tint="bg-violet-400"
          value={stats?.classNames?.length || 0} hint="Different classes" />
      </div>

      <Panel className="p-4">
        <SectionTitle emoji="👨‍👩‍👧‍👦" title="Your Children"
          sub={`${children.length} ${children.length === 1 ? 'child' : 'children'} linked to your account`} />

        {children.length === 0 ? (
          <EmptyState theme={THEMES.sky} emoji="🧸" title="No children linked yet"
            hint="Once the school links a student to your account they will appear right here." />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mt-3">
            {children.map(child => (
              <div key={child.id}
                className="bg-white/80 backdrop-blur-md rounded-2xl border border-white shadow-[0_6px_20px_-8px_rgba(56,189,248,0.35)] p-4 hover:-translate-y-0.5 hover:shadow-lg transition-all duration-200">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 bg-gradient-to-br from-sky-400 to-indigo-400 rounded-2xl flex items-center justify-center text-white text-lg font-bold shadow-md shrink-0">
                    {child.first_name?.[0]}{child.last_name?.[0]}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-base font-bold text-slate-700 font-heading truncate">
                      {child.full_name || `${child.first_name} ${child.last_name}`}
                    </h3>
                    <p className="text-[11px] text-slate-400 truncate">Student ID: {child.admission_no}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <Badge tone={child.is_scholarship ? 'amber' : 'emerald'}>
                      {child.is_scholarship ? '🎓 Scholarship' : '✨ Regular'}
                    </Badge>
                    <p className="text-[11px] text-slate-400 mt-1.5">🚌 Bus: {child.is_bus_holder ? 'Yes' : 'No'}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 mt-3">
                  <div className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-sky-50/70">
                    <span className="text-xs">🏫</span>
                    <div className="min-w-0">
                      <p className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">Class</p>
                      <p className="text-[11px] font-bold text-slate-700 truncate">{child.current_class_name || 'Not assigned'}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-violet-50/70">
                    <span className="text-xs">🧩</span>
                    <div className="min-w-0">
                      <p className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">Section</p>
                      <p className="text-[11px] font-bold text-slate-700 truncate">{child.section_name || 'Not assigned'}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-indigo-50/70">
                    <span className="text-xs">📅</span>
                    <div className="min-w-0">
                      <p className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">Session</p>
                      <p className="text-[11px] font-bold text-slate-700 truncate">{child.academic_year_name || 'Not set'}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-cyan-50/70">
                    <span className="text-xs">🧑‍🤝‍🧑</span>
                    <div className="min-w-0">
                      <p className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">Father</p>
                      <p className="text-[11px] font-bold text-slate-700 truncate">{child.father_name || '—'}</p>
                    </div>
                  </div>
                  <div className="col-span-2 flex items-center gap-2 px-2.5 py-2 rounded-xl bg-sky-50/70">
                    <span className="text-xs">👩</span>
                    <div className="min-w-0">
                      <p className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">Mother</p>
                      <p className="text-[11px] font-bold text-slate-700 truncate">{child.mother_name || '—'}</p>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <Panel className="p-4">
        <SectionTitle emoji="⚡" title="Quick Actions" sub="Everything a parent needs in one tap" />
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 mt-3">
          <QuickAction title="View Profile" icon="👤" link="/students" color="bg-sky-50 hover:bg-sky-100 text-sky-700" />
          <QuickAction title="Fees" icon="💰" link="/invoices" color="bg-emerald-50 hover:bg-emerald-100 text-emerald-700" />
          <QuickAction title="Payments" icon="💵" link="/payments" color="bg-indigo-50 hover:bg-indigo-100 text-indigo-700" />
          <QuickAction title="Reports" icon="📈" link="/reports" color="bg-violet-50 hover:bg-violet-100 text-violet-700" />
          <QuickAction title="Attendance" icon="✅" link="/attendance" color="bg-sky-50 hover:bg-sky-100 text-sky-700" />
        </div>
      </Panel>
    </div>
  );
}

function QuickAction({
  title,
  icon,
  link,
  color,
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
