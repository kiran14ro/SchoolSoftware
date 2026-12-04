import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { portalApi } from '../api';
import { useAuth } from '../context/AuthContext';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, Badge,
  LoadingState, EmptyState,
} from '../components/CuteUI';

const theme = THEMES.emerald;

interface StaffData {
  employee: {
    id: number;
    employee_code: string;
    name: string;
    designation: string;
    department: string;
    staff_type: string;
    joining_date: string;
    phone: string;
    email: string;
    photo: string | null;
  } | null;
  attendance: {
    today: string | null;
    check_in: string | null;
    check_out: string | null;
    month_present: number;
    month_total: number;
    percentage: number;
  };
  pending_leaves: number;
  leaves: {
    id: number;
    leave_type: string;
    start_date: string;
    end_date: string;
    total_days: number;
    status: string;
    reason: string;
  }[];
  payslips: {
    id: number;
    payslip_no: string;
    month: number;
    year: number;
    net_pay: string;
    status: string;
  }[];
  library_issues: {
    id: number;
    book: string;
    issue_date: string;
    due_date: string;
    status: string;
  }[];
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export default function StaffDashboard() {
  const { user } = useAuth();
  const [data, setData] = useState<StaffData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        const res = await portalApi.staffDashboard();
        if (alive) setData(res.data as StaffData);
      } catch (err: any) {
        if (alive) {
          console.error('Staff dashboard error:', err);
          toast.error(err?.response?.data?.detail || 'Failed to load staff dashboard');
        }
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  if (loading) {
    return <div className="max-w-4xl mx-auto"><Panel><LoadingState theme={theme} label="Loading staff dashboard…" /></Panel></div>;
  }

  if (!data || !data.employee) {
    return (
      <div className="max-w-2xl mx-auto">
        <Panel>
          <EmptyState theme={theme} emoji="🧑‍💼" title="Staff profile not linked"
            hint="Your login is not connected to an employee record yet. Please contact the school administrator." />
        </Panel>
      </div>
    );
  }

  const employee = data.employee;
  const attendance = data.attendance;

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader theme={theme} dense emoji="🧑‍💼" decor={['🌿', '✨', '💫']}
        title={`Namaste, ${employee.name || user?.full_name || 'Staff'}!`}
        subtitle="Your attendance, leave and salary information"
        badge={{ emoji: '🪪', value: employee.employee_code, label: 'Employee' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={theme} emoji="🪪" label="Employee Code" tint="bg-emerald-400"
          value={employee.employee_code} hint={employee.designation || 'Staff'} />
        <StatCard dense theme={theme} emoji="✅" label="Present This Month" tint="bg-sky-400"
          value={attendance.month_present} hint={`${attendance.month_total} working days`} />
        <StatCard dense theme={theme} emoji="📊" label="Attendance %" tint="bg-indigo-400"
          value={`${attendance.percentage}%`} hint="This month" />
        <StatCard dense theme={theme} emoji="📝" label="Pending Leaves" tint="bg-amber-400"
          value={data.pending_leaves} hint="Awaiting approval" />
        <StatCard dense theme={theme} emoji="💰" label="Payslips" tint="bg-violet-400"
          value={data.payslips.length} hint="Recent slips" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <Panel className="p-4">
          <SectionTitle emoji="👤" title="My Profile" sub="Employee details on record" />
          <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-xl bg-slate-50 px-3 py-2">
              <p className="text-[10px] font-bold uppercase text-slate-400">Department</p>
              <p className="mt-0.5 font-bold text-slate-700">{employee.department || '—'}</p>
            </div>
            <div className="rounded-xl bg-slate-50 px-3 py-2">
              <p className="text-[10px] font-bold uppercase text-slate-400">Designation</p>
              <p className="mt-0.5 font-bold text-slate-700">{employee.designation || '—'}</p>
            </div>
            <div className="rounded-xl bg-slate-50 px-3 py-2">
              <p className="text-[10px] font-bold uppercase text-slate-400">Phone</p>
              <p className="mt-0.5 font-bold text-slate-700">{employee.phone || '—'}</p>
            </div>
            <div className="rounded-xl bg-slate-50 px-3 py-2">
              <p className="text-[10px] font-bold uppercase text-slate-400">Joined</p>
              <p className="mt-0.5 font-bold text-slate-700">{employee.joining_date || '—'}</p>
            </div>
          </div>
          <div className="mt-3 rounded-xl bg-emerald-50 px-3 py-2.5">
            <p className="text-[11px] font-bold text-emerald-700">
              Today's attendance: {attendance.today || 'Not marked'}
            </p>
            {(attendance.check_in || attendance.check_out) && (
              <p className="mt-0.5 text-[11px] text-emerald-600">
                In: {attendance.check_in || '—'} · Out: {attendance.check_out || '—'}
              </p>
            )}
          </div>
        </Panel>

        <Panel className="p-4">
          <SectionTitle emoji="📝" title="My Leave Requests" sub="Latest five requests" />
          {data.leaves.length === 0 ? (
            <EmptyState theme={theme} emoji="🌴" title="No leave requests" hint="Leave you apply for will appear here." />
          ) : (
            <div className="mt-3 space-y-2">
              {data.leaves.map(leave => (
                <div key={leave.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 px-3 py-2.5">
                  <div>
                    <p className="text-sm font-bold text-slate-700">{leave.leave_type}</p>
                    <p className="text-[11px] text-slate-400">
                      {leave.start_date} → {leave.end_date} · {leave.total_days} day(s)
                    </p>
                  </div>
                  <Badge tone={leave.status === 'approved' ? 'emerald' : leave.status === 'rejected' ? 'rose' : 'amber'}>
                    {leave.status}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <Panel className="p-4">
          <SectionTitle emoji="💰" title="Recent Payslips" sub="Your own salary records only" />
          {data.payslips.length === 0 ? (
            <EmptyState theme={theme} emoji="🧾" title="No payslips yet" hint="Salary slips generated by the accountant will appear here." />
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="cute-table w-full text-left text-xs"><caption className="cute-caption">📋 Staff Dashboard</caption>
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
                      <td className="py-2"><Badge tone={slip.status === 'Paid' ? 'emerald' : 'amber'}>{slip.status}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel className="p-4">
          <SectionTitle emoji="📚" title="Library Books" sub="Books currently issued to you" />
          {data.library_issues.length === 0 ? (
            <EmptyState theme={theme} emoji="📖" title="No books issued" hint="Visit the library to borrow a book." />
          ) : (
            <div className="mt-3 space-y-2">
              {data.library_issues.map(issue => (
                <div key={issue.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 px-3 py-2.5">
                  <div>
                    <p className="text-sm font-bold text-slate-700">{issue.book}</p>
                    <p className="text-[11px] text-slate-400">Due {issue.due_date}</p>
                  </div>
                  <Badge tone={issue.status === 'overdue' ? 'rose' : 'sky'}>{issue.status}</Badge>
                </div>
              ))}
            </div>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <Link to="/library/opac" className="rounded-xl bg-white px-3 py-2 text-xs font-bold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50">
              Browse Library
            </Link>
            <Link to="/ai-chat" className="rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-3 py-2 text-xs font-bold text-white shadow-sm hover:shadow-md">
              Ask AI Assistant
            </Link>
          </div>
        </Panel>
      </div>
    </div>
  );
}
