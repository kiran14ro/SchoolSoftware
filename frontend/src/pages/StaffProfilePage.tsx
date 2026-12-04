import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { hrApi, attendanceApi } from '../api';
import { mediaUrl } from '../utils/constants';
import type {
  StaffProfile, Employee, Attendance, Department, Designation,
  StaffType, EmploymentType,
} from '../types';
import {
  THEMES, type Theme, themeInputCls, StatCard, TabCards, Panel, SectionTitle,
  Th, Tr, LoadingState, EmptyState, Badge, Money, Field, GroupLabel,
  Modal, ModalFooter, NoticeBar, ACTION_GHOST, EditIcon,
} from '../components/CuteUI';
import type { TabMeta as TabCardMeta } from '../components/CuteUI';
import SearchableSelect from '../components/SearchableSelect';
import NepaliDateField from '../components/NepaliDateField';
import { adToBs, getTodayAd } from '../utils/nepaliDate';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);
/** Matches the directory route registered in App.tsx. */
const DIRECTORY_ROUTE = '/staff/directory';

const TABS: TabCardMeta[] = [
  { key: 'overview', label: 'Overview', desc: 'Personal & bank', emoji: '👤' },
  { key: 'employment', label: 'Employment', desc: 'Post & contracts', emoji: '💼' },
  { key: 'attendance', label: 'Attendance', desc: 'Daily presence', emoji: '✅' },
  { key: 'leave', label: 'Leave', desc: 'Balances & apps', emoji: '🌴' },
  { key: 'payroll', label: 'Payroll', desc: 'Salary & payslips', emoji: '💰' },
  { key: 'documents', label: 'Documents', desc: 'Files & expiry', emoji: '📄' },
  { key: 'qualifications', label: 'Qualifications', desc: 'Degrees & boards', emoji: '🎓' },
  { key: 'training', label: 'Training', desc: 'Workshops & courses', emoji: '🧑‍🏫' },
  { key: 'performance', label: 'Performance', desc: 'Reviews & scores', emoji: '🏅' },
  { key: 'assets', label: 'Assets', desc: 'Issued equipment', emoji: '💻' },
  { key: 'history', label: 'History', desc: 'Transfers & moves', emoji: '🕰️' },
];

const GENDER_EMOJI: Record<string, string> = { M: '👨', F: '👩', O: '🧑' };

const nameOf = (e?: Employee | null) =>
  e ? (e.full_name || `${e.first_name || ''} ${e.middle_name || ''} ${e.last_name || ''}`.replace(/\s+/g, ' ').trim() || '—') : '—';

const initialsOf = (e?: Employee | null) =>
  e ? `${e.first_name?.[0] || ''}${e.last_name?.[0] || ''}`.toUpperCase() || '🙂' : '🙂';

const statusOf = (e?: Employee | null) =>
  e ? (e.working_status || (e.is_active ? 'Active' : 'Exited')) : '—';

const statusTone = (s: string): 'slate' | 'sky' | 'emerald' | 'amber' | 'rose' | 'violet' | 'indigo' => {
  switch (s) {
    case 'Active': return 'emerald';
    case 'On Leave': return 'amber';
    case 'Notice Period': return 'sky';
    case 'Suspended': return 'rose';
    case 'Exited': return 'slate';
    default: return 'violet';
  }
};

const fmtDate = (d?: string | null) => (d ? String(d).slice(0, 10) : '');
const title = (s?: string | null) => (s ? String(s).replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) : '—');
/** StatCard only takes primitives, so money is flattened to a string first. */
const money = (v: number | string | null | undefined) => `Rs. ${Number(v || 0).toLocaleString()}`;

const escapeHtml = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

/* Small definition list used across the read-only tabs. */
function InfoBlock({ emoji, title: heading, rows, tone = 'sky' }: {
  emoji: string; title: string; rows: [string, unknown][]; tone?: 'sky' | 'amber' | 'emerald' | 'violet' | 'rose';
}) {
  const tones: Record<string, string> = {
    sky: 'border-sky-100 bg-sky-50/50',
    amber: 'border-amber-100 bg-amber-50/50',
    emerald: 'border-emerald-100 bg-emerald-50/50',
    violet: 'border-violet-100 bg-violet-50/50',
    rose: 'border-rose-100 bg-rose-50/50',
  };
  return (
    <div className={`rounded-2xl p-3.5 border ${tones[tone]}`}>
      <GroupLabel emoji={emoji}>{heading}</GroupLabel>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 mt-2.5">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-3 border-b border-white/70 last:border-0 py-1">
            <span className="text-xs text-slate-400 shrink-0">{label}:</span>
            <span className="text-xs font-semibold text-slate-700 text-right truncate">{value === undefined || value === null || value === '' ? '—' : String(value)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

export default function StaffProfilePage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();

  const staffId = Number(id ?? params.get('id') ?? 0) || 0;

  const [tab, setTab] = useState<string>(() => {
    const t = params.get('tab');
    return t && TABS.some(x => x.key === t) ? t : 'overview';
  });

  const [profile, setProfile] = useState<StaffProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [attLoading, setAttLoading] = useState(false);
  const [attLoaded, setAttLoaded] = useState(false);

  const [departments, setDepartments] = useState<Department[]>([]);
  const [designations, setDesignations] = useState<Designation[]>([]);
  const [staffTypes, setStaffTypes] = useState<StaffType[]>([]);
  const [employmentTypes, setEmploymentTypes] = useState<EmploymentType[]>([]);

  const [showEdit, setShowEdit] = useState(false);
  const [editForm, setEditForm] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState<'deactivate' | 'reactivate' | null>(null);
  const [exitDate, setExitDate] = useState(getTodayAd());
  const [busy, setBusy] = useState(false);

  /* ----------------------------- loaders ----------------------------- */

  const load = useCallback(() => {
    if (!staffId) { setLoading(false); setError('No staff id was supplied'); return; }
    setLoading(true);
    setError('');
    hrApi.employees.profile(staffId)
      .then(r => setProfile(r.data))
      .catch((err: any) => {
        setProfile(null);
        setError(err?.response?.data?.detail || 'Could not load this staff profile');
      })
      .finally(() => setLoading(false));
  }, [staffId]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const unwrap = <T,>(d: any): T[] => (Array.isArray(d) ? d : (d?.results || []));
    hrApi.departments.list({ page_size: 500 }).then(r => setDepartments(unwrap<Department>(r.data))).catch(() => { });
    hrApi.designations.list({ page_size: 500 }).then(r => setDesignations(unwrap<Designation>(r.data))).catch(() => { });
    hrApi.staffTypes.list({ page_size: 500 }).then(r => setStaffTypes(unwrap<StaffType>(r.data))).catch(() => { });
    hrApi.employmentTypes.list({ page_size: 500 }).then(r => setEmploymentTypes(unwrap<EmploymentType>(r.data))).catch(() => { });
  }, []);

  /* Staff attendance uses the same endpoint as the Attendance page, filtered to
     this employee (teacher = staff id, is_student = false). */
  useEffect(() => {
    if (tab !== 'attendance' || attLoaded || !staffId) return;
    setAttLoading(true);
    attendanceApi.list({ teacher: staffId, is_student: false, page_size: 200, ordering: '-date' })
      .then(r => {
        const data: any = r.data;
        setAttendance(Array.isArray(data) ? data : (data?.results || []));
        setAttLoaded(true);
      })
      .catch(() => { setAttendance([]); setAttLoaded(true); })
      .finally(() => setAttLoading(false));
  }, [tab, attLoaded, staffId]);

  /* ----------------------------- derived ----------------------------- */

  const emp = profile?.employee || null;
  const empRaw = useMemo(() => (emp ? ({ ...emp } as any as Record<string, any>) : null), [emp]);
  /* The backend says whether it withheld salary/bank fields. Inferring it from
   * empty arrays was wrong: an employee with no salary recorded yet looked
   * exactly like one the viewer is not allowed to see. */
  const canSalary = (profile as any)?.can_view_salary === true;
  const bankRestricted = !canSalary;
  const bankNotFilled = !!empRaw && empRaw.bank_name === undefined && empRaw.pan_no === undefined;

  const attendanceSummary = useMemo(() => {
    const acc: Record<string, number> = {};
    attendance.forEach(a => { acc[a.status || 'Unknown'] = (acc[a.status || 'Unknown'] || 0) + 1; });
    return acc;
  }, [attendance]);

  const currentSalary = useMemo(
    () => (profile?.salary_history || []).find(s => s.is_active) || (profile?.salary_history || [])[0] || null,
    [profile]
  );

  const tabCounts: Record<string, number | undefined> = {
    attendance: attendance.length || undefined,
    leave: profile?.leaves?.length || undefined,
    documents: profile?.documents?.length || undefined,
    qualifications: profile?.qualifications?.length || undefined,
    training: profile?.trainings?.length || undefined,
    performance: profile?.performances?.length || undefined,
    assets: profile?.assets?.length || undefined,
    history: profile?.transfers?.length || undefined,
    payroll: profile?.payslips?.length || undefined,
    employment: profile?.contracts?.length || undefined,
  };

  const tabs: TabCardMeta[] = TABS.map(t => ({ ...t, count: tabCounts[t.key] }));

  /* ----------------------------- actions ----------------------------- */

  const openEdit = () => {
    if (!emp) return;
    setEditForm({
      first_name: emp.first_name || '', middle_name: emp.middle_name || '', last_name: emp.last_name || '',
      phone: emp.phone || '', alt_phone: emp.alt_phone || '', email: emp.email || '',
      gender: emp.gender || 'M', joining_date: fmtDate(emp.joining_date),
      department: emp.department || 0, designation: emp.designation || 0, staff_type: emp.staff_type || 0,
      employment_type: emp.employment_type || '', shift: emp.shift || 'Day',
      work_location: emp.work_location || '', experience_years: emp.experience_years ?? 0,
      qualification: emp.qualification || '',
      address: emp.address || '', perm_province: emp.perm_province || '', perm_district: emp.perm_district || '',
      perm_municipality: emp.perm_municipality || '', perm_ward_no: emp.perm_ward_no || '',
      emergency_contact_name: emp.emergency_contact_name || '',
      emergency_contact_phone: emp.emergency_contact_phone || '',
    });
    setShowEdit(true);
  };

  const saveEdit = async () => {
    if (!emp) return;
    setSaving(true);
    try {
      const payload: Record<string, any> = { ...editForm };
      Object.keys(payload).forEach(k => {
        const v = payload[k];
        if (v === '' || v === null || v === undefined) delete payload[k];
        if (k.endsWith('_id')) delete payload[k];
      });
      await hrApi.employees.update(emp.id, payload as any);
      toast.success('Staff record updated 🎉');
      setShowEdit(false);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Could not save the changes');
    } finally {
      setSaving(false);
    }
  };

  const runConfirm = async () => {
    if (!emp || !confirm) return;
    setBusy(true);
    try {
      if (confirm === 'deactivate') {
        await hrApi.employees.deactivate(emp.id, exitDate || undefined);
        toast.success('Staff marked as exited 🚪');
      } else {
        await hrApi.employees.reactivate(emp.id);
        toast.success('Staff is active again 💚');
      }
      setConfirm(null);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'That action did not go through');
    } finally {
      setBusy(false);
    }
  };

  const printProfile = () => {
    if (!emp) return;
    const w = window.open('', '_blank', 'width=1000,height=800');
    if (!w) { toast.error('Please allow pop-ups to print'); return; }
    const row = (l: string, v: unknown) => `<tr><Th dense style="width:190px">${l}</th><td>${escapeHtml(v) || '—'}</td></tr>`;
    const contracts = (profile?.contracts || []).map(c => `
      <tr><td>${escapeHtml(c.contract_number)}</td><td>${escapeHtml(c.contract_type_name)}</td>
      <td>${escapeHtml(fmtDate(c.start_date))}</td><td>${escapeHtml(fmtDate(c.end_date))}</td>
      <td>${escapeHtml(c.is_renewed ? 'Renewed' : 'Active')}</td></tr>`).join('');
    w.document.write(
      `<!doctype html><html><head><title>Staff Profile</title><style>
  .cute-table{border-collapse:separate;border-spacing:0 6px}
  .cute-table th{background:transparent!important;border:0!important;padding:3px 6px!important;color:#fb7185;font-size:9px;letter-spacing:.08em;text-transform:uppercase}
  .cute-table td{background:rgba(255,255,255,.92);border:1px solid rgba(251,113,133,.18);padding:3px 6px!important}
  .cute-table tbody td:first-child{border-radius:9px 0 0 9px}
  .cute-table tbody td:last-child{border-radius:0 9px 9px 0}

       body{font-family:system-ui,Segoe UI,Roboto,sans-serif;padding:26px;color:#0f172a}
       h1{font-size:19px;margin:0 0 2px}h2{font-size:14px;margin:18px 0 6px;color:#0369a1}
       p.sub{font-size:11px;color:#64748b;margin:0 0 10px}
       table{width:100%;border-collapse:collapse;font-size:11px;margin-bottom:6px}
       th,td{border:1px solid #cbd5e1;padding:4px 6px;text-align:left}
       th{background:#f1f5f9}
       </style></head><body>
       <h1>${escapeHtml(nameOf(emp))}</h1>
       <p class="sub">Employee Code: ${escapeHtml(emp.employee_code)} · ${escapeHtml(emp.department_name)} · ${escapeHtml(emp.designation_name)}</p>
       <h2>Employment</h2><table class="cute-table">
       ${row('Department', emp.department_name)}${row('Designation', emp.designation_name)}
       ${row('Staff Type', emp.staff_type_name)}${row('Employment Type', emp.employment_type)}
       ${row('Shift', emp.shift)}${row('Joining Date', fmtDate(emp.joining_date))}
       ${row('Working Status', statusOf(emp))}${row('Phone', emp.phone)}${row('Email', emp.email)}</table>
       <h2>Permanent Address</h2><table class="cute-table">
       ${row('Province', emp.perm_province)}${row('District', emp.perm_district)}
       ${row('Municipality', emp.perm_municipality)}${row('Ward No', emp.perm_ward_no)}${row('Address', emp.address)}</table>
       <h2>Contracts</h2>
       ${contracts
          ? `<table class="cute-table"><thead><tr><Th dense>Number</th><Th dense>Type</th><Th dense>From</th><Th dense>To</th><Th dense>State</th></tr></thead><tbody>${contracts}</tbody></table>`
          : '<p class="sub">No contract records.</p>'}
       <p class="sub" style="margin-top:20px">Printed ${new Date().toLocaleString()}</p>
       </body></html>`
    );
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 350);
  };

  /* ------------------------------ states ----------------------------- */

  if (loading) {
    return (
      <div className="animate-fadeIn">
        <LoadingState theme={theme} label="Loading staff profile…" />
      </div>
    );
  }

  if (!profile || !emp) {
    return (
      <div className="animate-fadeIn space-y-2.5">
        <Panel className="p-4">
          <EmptyState theme={theme} emoji="🙈" title="Staff member not found"
            hint={error || 'This record may have been removed. Head back to the directory to pick someone else.'}
            actionLabel="← Back to Staff Directory" onAction={() => navigate(DIRECTORY_ROUTE)} />
        </Panel>
      </div>
    );
  }

  const leaveBalances = profile.leave_balances || [];
  const leaves = profile.leaves || [];
  const documents = profile.documents || [];
  const payrollRestricted = !canSalary;
  const editDesignations = designations.filter(d => !editForm.department || d.department === editForm.department);

  const setEdit = (k: string, v: any) => setEditForm(f => ({ ...f, [k]: v }));

  return (
    <div className="animate-fadeIn space-y-2.5">
      {/* ==================== HERO HEADER ==================== */}
      <div className={`relative overflow-hidden bg-gradient-to-br ${theme.grad} rounded-3xl p-4 ${theme.glow}`}>
        <div className="absolute -top-14 -right-10 w-48 h-48 bg-white/10 rounded-full blur-2xl" />
        <div className="absolute -bottom-12 -left-8 w-40 h-40 bg-white/10 rounded-full blur-2xl" />
        <div className="absolute top-6 right-32 text-2xl opacity-40 animate-pulse">✨</div>
        <div className="relative z-10 flex items-center gap-4 flex-wrap">
          {emp.photo ? (
            <img src={mediaUrl(emp.photo)} alt={nameOf(emp)}
              className="w-16 h-16 rounded-2xl object-cover ring-2 ring-white/60 shadow-lg shrink-0" />
          ) : (
            <div className="w-16 h-16 rounded-2xl bg-white/20 border border-white/30 backdrop-blur-sm flex items-center justify-center text-xl font-extrabold text-white shadow-lg shrink-0">
              {initialsOf(emp)}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-extrabold text-white font-heading truncate">{nameOf(emp)}</h1>
              <span className="text-xl leading-none">{GENDER_EMOJI[emp.gender] || '🧑'}</span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white/20 text-white border border-white/25 backdrop-blur-md">
                {statusOf(emp)}
              </span>
            </div>
            <p className="text-white/85 text-sm mt-0.5 truncate">
              <span className="font-mono">{emp.employee_code || 'No code'}</span> · {emp.designation_name || 'No designation'} · {emp.department_name || 'No department'}
            </p>
            <div className="flex flex-wrap gap-1.5 mt-2">
              {[
                { icon: '📞', label: emp.phone || '—' },
                { icon: '📧', label: emp.email || '—' },
                { icon: '📅', label: `Joined ${fmtDate(emp.joining_date) || '—'}` },
                { icon: '📑', label: emp.employment_type || '—' },
                emp.staff_type_name ? { icon: '🎫', label: emp.staff_type_name } : null,
              ].filter(Boolean).map((c, i) => (
                <span key={i}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white/15 backdrop-blur-md border border-white/25 text-white">
                  <span>{c!.icon}</span>{c!.label}
                </span>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button onClick={() => navigate(DIRECTORY_ROUTE)}
              className="px-3.5 py-2 bg-white/20 border border-white/30 text-white text-xs font-bold rounded-2xl hover:bg-white/30 transition-all flex items-center gap-1.5">
              ← Back
            </button>
            <button onClick={printProfile}
              className="px-3.5 py-2 bg-white/20 border border-white/30 text-white text-xs font-bold rounded-2xl hover:bg-white/30 transition-all flex items-center gap-1.5">
              🖨️ Print Profile
            </button>
            {emp.is_active ? (
              <button onClick={() => { setExitDate(getTodayAd()); setConfirm('deactivate'); }}
                className="px-3.5 py-2 bg-amber-500/90 text-white text-xs font-bold rounded-2xl hover:bg-amber-500 transition-all">
                🚪 Deactivate
              </button>
            ) : (
              <button onClick={() => setConfirm('reactivate')}
                className="px-3.5 py-2 bg-emerald-500/90 text-white text-xs font-bold rounded-2xl hover:bg-emerald-500 transition-all">
                ♻️ Reactivate
              </button>
            )}
            <button onClick={openEdit}
              className={`px-4 py-2 bg-gradient-to-r ${theme.btn} text-white text-xs font-bold rounded-2xl shadow-lg ${theme.btnShadow} hover:shadow-xl transition-all flex items-center gap-1.5`}>
              <EditIcon /> Edit
            </button>
          </div>
        </div>
      </div>

      {/* ==================== QUICK STATS ==================== */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        <StatCard dense theme={theme} emoji="💼" label="Employment" value={emp.employment_type || '—'} tint="bg-sky-400" />
        <StatCard dense theme={theme} emoji="📄" label="Documents" value={documents.length} tint="bg-indigo-400" />
        <StatCard dense theme={theme} emoji="🎓" label="Qualifications" value={(profile.qualifications || []).length} tint="bg-violet-400" />
        <StatCard dense theme={theme} emoji="🌴" label="Leave Applied" value={leaves.length} tint="bg-amber-400" />
        <StatCard dense theme={theme} emoji="💻" label="Assets" value={(profile.assets || []).length} tint="bg-emerald-400" />
        <StatCard dense theme={theme} emoji="🕰️" label="Transfers" value={(profile.transfers || []).length} tint="bg-rose-400" />
      </div>

      {/* ==================== TABS ==================== */}
      <TabCards dense theme={theme} cols="grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6"
        tabs={tabs} active={tab} onChange={setTab} />

      <Panel className="p-4 sm:p-5">
        {/* ---------------------- OVERVIEW ---------------------- */}
        {tab === 'overview' && (
          <div className="space-y-2.5 animate-fadeIn">
            <SectionTitle emoji="👤" title="Personal & Contact" sub={`Employee code ${emp.employee_code || '—'}`} />
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              <InfoBlock emoji="🆔" title="Basic Information" tone="sky" rows={[
                ['Full Name', nameOf(emp)],
                ['Nepali Name', emp.name_bs],
                ['Gender', emp.gender ? title(emp.gender) : ''],
                ['Date of Birth', fmtDate(emp.date_of_birth) || emp.date_of_birth_bs],
                ['Blood Group', emp.blood_group],
                ['Marital Status', title(emp.marital_status)],
                ['Nationality', emp.nationality],
                ['Religion', emp.religion],
                ['Citizenship No', emp.citizenship_no],
                ['Qualification', emp.qualification],
              ]} />
              <InfoBlock emoji="📞" title="Contact" tone="emerald" rows={[
                ['Phone', emp.phone],
                ['Alternate Phone', emp.alt_phone],
                ['Email', emp.email],
                ['Emergency Contact', emp.emergency_contact_name],
                ['Relation', emp.emergency_contact_relation],
                ['Emergency Phone', emp.emergency_contact_phone],
                ['Work Location', emp.work_location],
                ['Experience (years)', emp.experience_years],
                ['Reporting Manager', emp.reporting_manager_name],
                ['Login', emp.username],
              ]} />
            </div>

            <SectionTitle emoji="📍" title="Addresses" sub="Permanent and current" />
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              <InfoBlock emoji="🏠" title="Permanent Address" tone="amber" rows={[
                ['Province', title(emp.perm_province)],
                ['District', emp.perm_district],
                ['Municipality', emp.perm_municipality],
                ['Ward No', emp.perm_ward_no],
                ['Local Address', emp.address],
              ]} />
              <InfoBlock emoji="📌" title="Temporary Address" tone="violet" rows={[
                ['Province', title(emp.temp_province)],
                ['District', emp.temp_district],
                ['Municipality', emp.temp_municipality],
                ['Ward No', emp.temp_ward_no],
                ['Local Address', emp.temp_address],
              ]} />
            </div>

            <SectionTitle emoji="🏦" title="Bank & Statutory" sub="Visible to HR, Accountant and Admin only" />
            {bankRestricted ? (
              <NoticeBar tone="rose" emoji="🔒">
                Bank and PAN details are hidden for your role. Ask an administrator if you need them.
              </NoticeBar>
            ) : bankNotFilled ? (
              <NoticeBar tone="amber" emoji="📝">
                No bank or tax details have been recorded for this staff member yet.
              </NoticeBar>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                <InfoBlock emoji="🏦" title="Bank" tone="emerald" rows={[
                  ['Bank Name', empRaw?.bank_name],
                  ['Branch', empRaw?.bank_branch],
                  ['Account No', empRaw?.bank_account_no],
                  ['Account Holder', empRaw?.bank_account_holder],
                  ['Account Type', empRaw?.bank_account_type],
                ]} />
                <InfoBlock emoji="🧾" title="Tax & Social Security" tone="sky" rows={[
                  ['PAN No', empRaw?.pan_no],
                  ['PF No', empRaw?.pf_no],
                  ['SSF No', empRaw?.ssf_no],
                  ['CIT No', empRaw?.cit_no],
                ]} />
              </div>
            )}
          </div>
        )}

        {/* ---------------------- EMPLOYMENT ---------------------- */}
        {tab === 'employment' && (
          <div className="space-y-2.5 animate-fadeIn">
            <SectionTitle emoji="💼" title="Current Employment" />
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              <InfoBlock emoji="🏢" title="Post" tone="sky" rows={[
                ['Department', emp.department_name],
                ['Designation', emp.designation_name],
                ['Staff Type', emp.staff_type_name],
                ['Employment Type', emp.employment_type],
                ['Shift', emp.shift],
                ['Working Status', statusOf(emp)],
                ['Experience (years)', emp.experience_years],
              ]} />
              <InfoBlock emoji="📅" title="Timeline" tone="amber" rows={[
                ['Joining Date', fmtDate(emp.joining_date)],
                ['Probation Start', fmtDate(emp.probation_start_date)],
                ['Probation End', fmtDate(emp.probation_end_date)],
                ['Confirmation Date', fmtDate(emp.confirmation_date)],
                ['Contract Start', fmtDate(emp.contract_start_date)],
                ['Contract End', fmtDate(emp.contract_end_date)],
                ['Exit Date', fmtDate(emp.exit_date)],
              ]} />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              <InfoBlock emoji="🧭" title="Previous Experience" tone="violet" rows={[
                ['Previous Organization', emp.previous_organization],
                ['Previous Designation', emp.previous_designation],
                ['Teaching Level', emp.teaching_level],
                ['Subject Specialization', emp.subject_specialization],
                ['Branch', emp.branch_name],
              ]} />
              <InfoBlock emoji="🪪" title="Licence" tone="rose" rows={[
                ['Licence No', emp.license_no],
                ['Issued', fmtDate(emp.license_issue_date)],
                ['Expires', fmtDate(emp.license_expiry_date)],
                ['Subjects Mapped', emp.subject_count ?? 0],
              ]} />
            </div>

            <SectionTitle emoji="📝" title="Contract History" sub={`${(profile.contracts || []).length} contract record(s)`} />
            {!profile.contracts?.length ? (
              <EmptyState theme={theme} emoji="📝" title="No contracts on file"
                hint="Contract records appear here once a contract is registered for this staff member." />
            ) : (
              <div className="overflow-x-auto">
                <table className="cute-table w-full text-xs"><caption className="cute-caption">📋 Staff Profile</caption>
                  <thead className="border-b border-slate-100 bg-slate-50/60">
                    <tr>
                      <Th dense>Contract No</Th><Th dense>Type</Th><Th dense>From</Th><Th dense>To</Th>
                      <Th dense align="right">Salary</Th><Th dense>State</Th><Th dense>Terms</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {profile.contracts.map(c => (
                      <Tr key={c.id} theme={theme}>
                        <td className="px-2.5 py-1.5 text-xs font-mono text-slate-600">{c.contract_number || '—'}</td>
                        <td className="px-2.5 py-1.5"><Badge tone="indigo">{c.contract_type_name || '—'}</Badge></td>
                        <td className="px-2.5 py-1.5 text-xs text-slate-500">{fmtDate(c.start_date)}</td>
                        <td className="px-2.5 py-1.5 text-xs text-slate-500">{fmtDate(c.end_date)}</td>
                        <td className="px-2.5 py-1.5 text-right">
                          {c.salary === undefined || c.salary === null
                            ? <span className="text-[10px] text-slate-400">🔒 Restricted</span>
                            : <Money value={c.salary} tone="emerald" strong />}
                        </td>
                        <td className="px-2.5 py-1.5">
                          <Badge tone={c.is_renewed ? 'slate' : 'emerald'}>{c.is_renewed ? 'Renewed' : 'Active'}</Badge>
                          {typeof c.days_to_expiry === 'number' && !c.is_renewed && (
                            <p className="text-[10px] text-slate-400 mt-1">{c.days_to_expiry} days left</p>
                          )}
                        </td>
                        <td className="px-2.5 py-1.5 text-xs text-slate-500 max-w-[220px] truncate">{c.terms || '—'}</td>
                      </Tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ---------------------- ATTENDANCE ---------------------- */}
        {tab === 'attendance' && (
          <div className="space-y-2.5 animate-fadeIn">
            <SectionTitle emoji="✅" title="Attendance Record"
              sub="Fetched from the staff attendance register"
              right={!attLoading && attendance.length ? (
                <button onClick={() => window.print()}
                  className="px-3 py-2 bg-white border border-slate-200 text-slate-600 text-xs font-bold rounded-xl hover:bg-slate-50 transition-all">
                  🖨️ Print
                </button>
              ) : undefined} />

            {attLoading ? (
              <LoadingState theme={theme} label="Fetching attendance…" />
            ) : !attendance.length ? (
              <EmptyState theme={theme} emoji="📅" title="No attendance recorded"
                hint="Once this staff member is marked present, absent or on leave in the Attendance page, the record shows up here." />
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(attendanceSummary).map(([k, v]) => (
                    <Badge key={k} tone={k === 'Present' ? 'emerald' : k === 'Absent' ? 'rose' : k === 'Late' ? 'amber' : 'slate'}>
                      {k}: {v}
                    </Badge>
                  ))}
                </div>
                <div className="overflow-x-auto">
                  <table className="cute-table w-full text-xs"><caption className="cute-caption">📋 Staff Profile</caption>
                    <thead className="border-b border-slate-100 bg-slate-50/60">
                      <tr>
                        <Th dense>Date</Th><Th dense className="hidden md:table-cell">Date (BS)</Th>
                        <Th dense>Status</Th><Th dense className="hidden sm:table-cell">Check In</Th>
                        <Th dense className="hidden sm:table-cell">Check Out</Th><Th dense>Remarks</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {attendance.map(a => (
                        <Tr key={a.id} theme={theme}>
                          <td className="px-2.5 py-1.5 text-xs text-slate-600 whitespace-nowrap">{fmtDate(a.date)}</td>
                          <td className="px-2.5 py-1.5 text-xs text-slate-500 whitespace-nowrap hidden md:table-cell">{a.date_bs || '—'}</td>
                          <td className="px-2.5 py-1.5">
                            <Badge tone={a.status === 'Present' ? 'emerald' : a.status === 'Absent' ? 'rose' : a.status === 'Late' ? 'amber' : 'sky'}>
                              {a.status || '—'}
                            </Badge>
                          </td>
                          <td className="px-2.5 py-1.5 text-xs font-mono text-slate-500 hidden sm:table-cell">{a.check_in || '—'}</td>
                          <td className="px-2.5 py-1.5 text-xs font-mono text-slate-500 hidden sm:table-cell">{a.check_out || '—'}</td>
                          <td className="px-2.5 py-1.5 text-xs text-slate-500 max-w-[220px] truncate">{a.remarks || '—'}</td>
                        </Tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}

        {/* ---------------------- LEAVE ---------------------- */}
        {tab === 'leave' && (
          <div className="space-y-2.5 animate-fadeIn">
            <SectionTitle emoji="🌴" title="Leave Balances" sub="Entitled, used, pending and carried forward" />
            {!leaveBalances.length ? (
              <EmptyState theme={theme} emoji="🌴" title="No leave balance yet"
                hint="Leave balances are set up per academic year from the Leave Management page." />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {leaveBalances.map(lb => (
                  <div key={lb.id} className="rounded-2xl p-3.5 bg-gradient-to-br from-emerald-50/80 to-teal-50/50 border border-emerald-100">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold text-slate-700">{lb.leave_type_name || 'Leave'}</p>
                      <Badge tone="sky">{lb.remaining_days ?? 0} left</Badge>
                    </div>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1 mt-2.5">
                      {([
                        ['Entitled', lb.entitled_days],
                        ['Used', lb.used_days],
                        ['Remaining', lb.remaining_days],
                        ['Pending', lb.pending_days],
                        ['Carry forward', lb.carried_forward],
                        ['Year', (lb as any).academic_year_name || lb.year],
                      ] as [string, unknown][]).map(([l, v]) => (
                        <div key={l} className="flex justify-between gap-2 border-b border-white/70 py-0.5 last:border-0">
                          <span className="text-[11px] text-slate-400">{l}</span>
                          <span className="text-[11px] font-bold text-slate-700">{v === undefined || v === null ? '—' : String(v)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <SectionTitle emoji="🗂️" title="Leave Applications" sub={`${leaves.length} application(s)`} />
            {!leaves.length ? (
              <EmptyState theme={theme} emoji="🗓️" title="No leave applications"
                hint="Applications submitted for this staff member will be listed here." />
            ) : (
              <div className="overflow-x-auto">
                <table className="cute-table w-full text-xs"><caption className="cute-caption">📋 Staff Profile</caption>
                  <thead className="border-b border-slate-100 bg-slate-50/60">
                    <tr>
                      <Th dense>From</Th><Th dense>To</Th><Th dense align="right">Days</Th>
                      <Th dense>Status</Th><Th dense className="hidden md:table-cell">Reason</Th><Th dense>Remarks</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {leaves.map(l => (
                      <Tr key={l.id} theme={theme}>
                        <td className="px-2.5 py-1.5 text-xs text-slate-600 whitespace-nowrap">{fmtDate(l.start_date)}</td>
                        <td className="px-2.5 py-1.5 text-xs text-slate-600 whitespace-nowrap">{fmtDate(l.end_date)}</td>
                        <td className="px-2.5 py-1.5 text-right text-xs font-bold text-slate-600">{l.total_days ?? '—'}</td>
                        <td className="px-2.5 py-1.5">
                          <Badge tone={l.status === 'approved' ? 'emerald' : l.status === 'rejected' ? 'rose' : l.status === 'cancelled' ? 'slate' : 'amber'}>
                            {title(l.status)}
                          </Badge>
                        </td>
                        <td className="px-2.5 py-1.5 text-xs text-slate-500 max-w-[220px] truncate hidden md:table-cell">{l.reason || '—'}</td>
                        <td className="px-2.5 py-1.5 text-xs text-slate-500 max-w-[180px] truncate">{l.remarks || '—'}</td>
                      </Tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ---------------------- PAYROLL ---------------------- */}
        {tab === 'payroll' && (
          <div className="space-y-2.5 animate-fadeIn">
            {payrollRestricted ? (
              <>
                <NoticeBar tone="rose" emoji="🔒">
                  Salary structures and payslips are restricted. Ask an HR, Accountant or Admin user for access.
                </NoticeBar>
                <EmptyState theme={theme} emoji="🔒" title="Payroll data is restricted"
                  hint="The server hid the salary history and payslips for your role — nothing was lost, it is simply not shown." />
              </>
            ) : !profile?.salary_history?.length && !profile?.payslips?.length ? (
              /* Permitted, but nothing recorded yet - say that, not "restricted". */
              <EmptyState theme={theme} emoji="💸" title="No payroll recorded yet"
                hint="This staff member has no salary structure or payslips yet. Set one up under Payroll in the Staff menu." />
            ) : (
              <>
                <SectionTitle emoji="💰" title="Current Salary" sub={currentSalary ? `Effective from ${fmtDate(currentSalary.effective_from)}` : undefined} />
                {!currentSalary ? (
                  <EmptyState theme={theme} emoji="💸" title="No salary structure"
                    hint="Set a salary structure from the Payroll page and it will show up here." />
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                    <StatCard dense theme={theme} emoji="🏦" label="Basic" value={money(currentSalary.basic_salary)} tint="bg-sky-400" />
                    <StatCard dense theme={theme} emoji="🏠" label="House Rent" value={money(currentSalary.house_rent)} tint="bg-indigo-400" />
                    <StatCard dense theme={theme} emoji="🚌" label="Transport" value={money(currentSalary.transport_allowance)} tint="bg-violet-400" />
                    <StatCard dense theme={theme} emoji="🩺" label="Medical" value={money(currentSalary.medical_allowance)} tint="bg-emerald-400" />
                    <StatCard dense theme={theme} emoji="🎓" label="Education" value={money(currentSalary.education_allowance)} tint="bg-amber-400" />
                    <StatCard dense theme={theme} emoji="✨" label="Dearness" value={money(currentSalary.dearness_allowance)} tint="bg-rose-400" />
                    <StatCard dense theme={theme} emoji="📈" label="Gross" value={money(currentSalary.gross_salary)} tint="bg-sky-500" />
                    <StatCard dense theme={theme} emoji="➖" label="Deductions" value={money(currentSalary.total_deductions)} tint="bg-rose-400" />
                    <StatCard dense theme={theme} emoji="🎯" label="PF %" value={`${currentSalary.pf_deduct_percent ?? 0}%`} tint="bg-amber-400" />
                    <StatCard dense theme={theme} emoji="🏛️" label="SSF %" value={`${currentSalary.ssf_deduct_percent ?? 0}%`} tint="bg-indigo-400" />
                    <StatCard dense theme={theme} emoji="💼" label="CIT %" value={`${currentSalary.cit_deduct_percent ?? 0}%`} tint="bg-violet-400" />
                    <StatCard dense theme={theme} emoji="💵" label="Net" value={money(currentSalary.net_salary)} tint="bg-emerald-500" />
                  </div>
                )}

                <SectionTitle emoji="🕰️" title="Salary History" sub={`${(profile.salary_history || []).length} revision(s), newest first`} />
                {!profile.salary_history?.length ? (
                  <EmptyState theme={theme} emoji="📈" title="No salary revisions"
                    hint="Revisions appear here whenever the salary structure is changed." />
                ) : (
                  <div className="space-y-2.5">
                    {profile.salary_history.map((s, i) => (
                      <div key={s.id} className="flex items-start gap-3">
                        <div className="flex flex-col items-center shrink-0">
                          <span className={`w-8 h-8 rounded-xl flex items-center justify-center text-white text-[10px] font-bold shadow-md ${s.is_active ? 'bg-gradient-to-br from-emerald-500 to-teal-500' : 'bg-gradient-to-br from-slate-300 to-slate-400'}`}>
                            {i + 1}
                          </span>
                          {i < profile.salary_history.length - 1 && <span className="w-px flex-1 bg-slate-200 my-1" />}
                        </div>
                        <div className="flex-1 rounded-2xl p-3 border border-slate-100 bg-slate-50/50">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <p className="text-sm font-bold text-slate-700">
                              Effective {fmtDate(s.effective_from) || '—'}
                              {s.is_active && <span className="ml-2"><Badge tone="emerald">● Current</Badge></span>}
                            </p>
                            <div className="flex items-center gap-3">
                              <Money value={s.gross_salary} tone="slate" />
                              <Money value={s.net_salary} tone="emerald" strong />
                            </div>
                          </div>
                          <p className="text-[11px] text-slate-500 mt-1">
                            Basic {Number(s.basic_salary || 0).toLocaleString()} · Deductions {Number(s.total_deductions || 0).toLocaleString()}
                            {s.bonus_percent ? ` · Bonus ${s.bonus_percent}%` : ''}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <SectionTitle emoji="🧾" title="Payslips" sub={`${(profile.payslips || []).length} payslip(s)`} />
                {!profile.payslips?.length ? (
                  <EmptyState theme={theme} emoji="🧾" title="No payslips generated"
                    hint="Generate payslips for this staff member from the Payroll page to see them here." />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="cute-table w-full text-xs"><caption className="cute-caption">📋 Staff Profile</caption>
                      <thead className="border-b border-slate-100 bg-slate-50/60">
                        <tr>
                          <Th dense>Payslip No</Th><Th dense>Period</Th>
                          <Th dense align="right">Gross</Th><Th dense align="right">Deductions</Th><Th dense align="right">Net</Th>
                          <Th dense>Status</Th><Th dense className="hidden md:table-cell">Paid On</Th>
                        </tr>
                      </thead>
                      <tbody>
                        {profile.payslips.map(p => (
                          <Tr key={p.id} theme={theme}>
                            <td className="px-2.5 py-1.5 text-xs font-mono text-slate-600">{p.payslip_no || '—'}</td>
                            <td className="px-2.5 py-1.5 text-xs text-slate-600 whitespace-nowrap">{String(p.year)}-{String(p.month).padStart(2, '0')}</td>
                            <td className="px-2.5 py-1.5 text-right"><Money value={p.gross_pay} /></td>
                            <td className="px-2.5 py-1.5 text-right"><Money value={p.total_deductions} tone="rose" /></td>
                            <td className="px-2.5 py-1.5 text-right"><Money value={p.net_pay} tone="emerald" strong /></td>
                            <td className="px-2.5 py-1.5"><Badge tone={p.status === 'Paid' ? 'emerald' : 'amber'}>{title(p.status)}</Badge></td>
                            <td className="px-2.5 py-1.5 text-xs text-slate-500 whitespace-nowrap hidden md:table-cell">{fmtDate(p.payment_date)}</td>
                          </Tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* ---------------------- DOCUMENTS ---------------------- */}
        {tab === 'documents' && (
          <div className="space-y-2.5 animate-fadeIn">
            <SectionTitle emoji="📄" title="Staff Documents" sub={`${documents.length} document(s) on file`} />
            {!documents.length ? (
              <EmptyState theme={theme} emoji="📂" title="No documents uploaded"
                hint="Citizenship, licences and academic certificates uploaded for this staff member appear here." />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {documents.map(d => {
                  const expired = !!d.is_expired;
                  const soon = !!d.is_expiring_soon;
                  return (
                    <div key={d.id}
                      className={`rounded-2xl p-3.5 border ${expired ? 'border-rose-200 bg-rose-50/60' : soon ? 'border-amber-200 bg-amber-50/60' : 'border-slate-100 bg-white/70'}`}>
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-bold text-slate-700 truncate">{d.document_type_name || 'Document'}</p>
                        {expired ? <Badge tone="rose">Expired</Badge>
                          : soon ? <Badge tone="amber">Expiring</Badge>
                            : <Badge tone="emerald">Valid</Badge>}
                      </div>
                      <div className="mt-2 space-y-0.5">
                        <div className="flex justify-between gap-3 border-b border-white/70 py-0.5">
                          <span className="text-[11px] text-slate-400">Number</span>
                          <span className="text-[11px] font-semibold text-slate-700 font-mono">{d.document_number || '—'}</span>
                        </div>
                        <div className="flex justify-between gap-3 border-b border-white/70 py-0.5">
                          <span className="text-[11px] text-slate-400">Issued</span>
                          <span className="text-[11px] font-semibold text-slate-700">{fmtDate(d.issue_date)}</span>
                        </div>
                        <div className="flex justify-between gap-3 border-b border-white/70 py-0.5">
                          <span className="text-[11px] text-slate-400">Expires</span>
                          <span className="text-[11px] font-semibold text-slate-700">{fmtDate(d.expiry_date)}</span>
                        </div>
                        <div className="flex justify-between gap-3 py-0.5">
                          <span className="text-[11px] text-slate-400">Authority</span>
                          <span className="text-[11px] font-semibold text-slate-700 truncate">{d.issuing_authority || '—'}</span>
                        </div>
                      </div>
                      <div className="mt-2.5 flex items-center gap-2">
                        {d.file ? (
                          <a href={mediaUrl(d.file)} target="_blank" rel="noreferrer"
                            className="px-3 py-1.5 bg-white border border-sky-200 text-sky-600 text-xs font-bold rounded-xl hover:bg-sky-50 transition-all">
                            ⬇️ Download
                          </a>
                        ) : (
                          <span className="text-[10px] text-slate-400 font-semibold">No file attached</span>
                        )}
                        {d.remarks && <p className="text-[10px] text-slate-400 truncate">{d.remarks}</p>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ---------------------- QUALIFICATIONS ---------------------- */}
        {tab === 'qualifications' && (
          <div className="space-y-2.5 animate-fadeIn">
            <SectionTitle emoji="🎓" title="Qualifications" sub={`${(profile.qualifications || []).length} record(s)`} />
            {!profile.qualifications?.length ? (
              <EmptyState theme={theme} emoji="🎓" title="No qualifications recorded"
                hint="Degrees, boards and certifications entered against this staff member show up here." />
            ) : (
              <div className="overflow-x-auto">
                <table className="cute-table w-full text-xs"><caption className="cute-caption">📋 Staff Profile</caption>
                  <thead className="border-b border-slate-100 bg-slate-50/60">
                    <tr>
                      <Th dense>Qualification</Th><Th dense>Board / University</Th><Th dense className="hidden md:table-cell">Institution</Th>
                      <Th dense className="hidden lg:table-cell">Major Subject</Th><Th dense>Passed</Th><Th dense>Division / GPA</Th>
                      <Th dense className="hidden sm:table-cell">Certificate</Th><Th dense align="right">File</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {profile.qualifications.map(q => (
                      <Tr key={q.id} theme={theme}>
                        <td className="px-2.5 py-1.5 text-xs font-semibold text-slate-700">{q.qualification || '—'}</td>
                        <td className="px-2.5 py-1.5 text-xs text-slate-600">{q.board_university || '—'}</td>
                        <td className="px-2.5 py-1.5 text-xs text-slate-500 max-w-[180px] truncate hidden md:table-cell">{q.institution || '—'}</td>
                        <td className="px-2.5 py-1.5 text-xs text-slate-500 max-w-[160px] truncate hidden lg:table-cell">{q.major_subject || '—'}</td>
                        <td className="px-2.5 py-1.5 text-xs text-slate-500">{q.passed_year || '—'}</td>
                        <td className="px-2.5 py-1.5"><Badge tone="indigo">{q.division_gpa || '—'}</Badge></td>
                        <td className="px-2.5 py-1.5 text-xs font-mono text-slate-500 hidden sm:table-cell">{q.certificate_no || '—'}</td>
                        <td className="px-2.5 py-1.5 text-right">
                          {q.document
                            ? <a href={mediaUrl(q.document)} target="_blank" rel="noreferrer" className={ACTION_GHOST} title="Download">⬇️</a>
                            : <span className="text-[10px] text-slate-300">—</span>}
                        </td>
                      </Tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ---------------------- TRAINING ---------------------- */}
        {tab === 'training' && (
          <div className="space-y-2.5 animate-fadeIn">
            <SectionTitle emoji="🧑‍🏫" title="Training & Development" sub={`${(profile.trainings || []).length} record(s)`} />
            {!profile.trainings?.length ? (
              <EmptyState theme={theme} emoji="🧑‍🏫" title="No training recorded"
                hint="Workshops, refresher courses and certifications attended by this staff member appear here." />
            ) : (
              <div className="overflow-x-auto">
                <table className="cute-table w-full text-xs"><caption className="cute-caption">📋 Staff Profile</caption>
                  <thead className="border-b border-slate-100 bg-slate-50/60">
                    <tr>
                      <Th dense>Training</Th><Th dense>Type</Th><Th dense className="hidden md:table-cell">Organizer</Th>
                      <Th dense className="hidden lg:table-cell">Trainer</Th><Th dense>Dates</Th>
                      <Th dense align="right">Hours</Th><Th dense>Certificate</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {profile.trainings.map(t => (
                      <Tr key={t.id} theme={theme}>
                        <td className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 max-w-[200px] truncate">{t.name || '—'}</td>
                        <td className="px-2.5 py-1.5"><Badge tone="violet">{t.training_type_name || '—'}</Badge></td>
                        <td className="px-2.5 py-1.5 text-xs text-slate-500 max-w-[160px] truncate hidden md:table-cell">{t.organizer || '—'}</td>
                        <td className="px-2.5 py-1.5 text-xs text-slate-500 max-w-[140px] truncate hidden lg:table-cell">{t.trainer || '—'}</td>
                        <td className="px-2.5 py-1.5 text-xs text-slate-500 whitespace-nowrap">
                          {fmtDate(t.start_date)}{t.end_date ? ` → ${fmtDate(t.end_date)}` : ''}
                        </td>
                        <td className="px-2.5 py-1.5 text-right text-xs font-bold text-slate-600">{t.duration_hours ?? '—'}</td>
                        <td className="px-2.5 py-1.5 text-xs">
                          {t.certificate
                            ? <a href={mediaUrl(t.certificate)} target="_blank" rel="noreferrer"
                                className="px-2.5 py-1 bg-white border border-sky-200 text-sky-600 text-[10px] font-bold rounded-lg hover:bg-sky-50 transition-all">⬇️ View</a>
                            : <span className="text-slate-300">—</span>}
                        </td>
                      </Tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ---------------------- PERFORMANCE ---------------------- */}
        {tab === 'performance' && (
          <div className="space-y-2.5 animate-fadeIn">
            <SectionTitle emoji="🏅" title="Performance Reviews" sub={`${(profile.performances || []).length} evaluation(s)`} />
            {!profile.performances?.length ? (
              <EmptyState theme={theme} emoji="🏅" title="No evaluations yet"
                hint="Performance reviews scored against the configured criteria will appear here." />
            ) : (
              <div className="space-y-2.5">
                {profile.performances.map(p => (
                  <div key={p.id} className="rounded-2xl p-3.5 border border-violet-100 bg-violet-50/40">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 min-w-0">
                        <Badge tone="violet">{p.period || '—'}</Badge>
                        <p className="text-sm font-bold text-slate-700 truncate">{p.academic_year_name || 'No year'}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge tone="indigo">Overall {p.overall_score ?? 0}</Badge>
                        {p.next_evaluation_date && <Badge tone="sky">Next {fmtDate(p.next_evaluation_date)}</Badge>}
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1.5">
                      Evaluated by {p.evaluator_name || '—'}
                      {p.recommendations ? ` · ${p.recommendations}` : ''}
                    </p>
                    {p.scores && Object.keys(p.scores).length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {Object.entries(p.scores).map(([k, v]) => (
                          <Badge key={k} tone="slate">{title(k)}: {String(v)}</Badge>
                        ))}
                      </div>
                    )}
                    {p.remarks && <p className="text-xs text-slate-500 mt-2">{p.remarks}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ---------------------- ASSETS ---------------------- */}
        {tab === 'assets' && (
          <div className="space-y-2.5 animate-fadeIn">
            <SectionTitle emoji="💻" title="Assigned Assets" sub={`${(profile.assets || []).length} assignment(s)`} />
            {!profile.assets?.length ? (
              <EmptyState theme={theme} emoji="📦" title="No assets assigned"
                hint="Laptops, projectors or other equipment issued to this staff member appear here." />
            ) : (
              <div className="overflow-x-auto">
                <table className="cute-table w-full text-xs"><caption className="cute-caption">📋 Staff Profile</caption>
                  <thead className="border-b border-slate-100 bg-slate-50/60">
                    <tr>
                      <Th dense>Asset</Th><Th dense>Code</Th><Th dense>Assigned</Th>
                      <Th dense className="hidden md:table-cell">Condition</Th>
                      <Th dense className="hidden lg:table-cell">Expected Return</Th>
                      <Th dense>Returned</Th><Th dense>State</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {profile.assets.map(a => (
                      <Tr key={a.id} theme={theme}>
                        <td className="px-2.5 py-1.5 text-xs font-semibold text-slate-700">{a.asset_name || '—'}</td>
                        <td className="px-2.5 py-1.5 text-xs font-mono text-slate-500">{a.asset_code || '—'}</td>
                        <td className="px-2.5 py-1.5 text-xs text-slate-500 whitespace-nowrap">{fmtDate(a.assigned_date)}</td>
                        <td className="px-2.5 py-1.5 text-xs text-slate-500 hidden md:table-cell">{a.condition_on_assign || '—'}</td>
                        <td className="px-2.5 py-1.5 text-xs text-slate-500 whitespace-nowrap hidden lg:table-cell">{fmtDate(a.expected_return_date)}</td>
                        <td className="px-2.5 py-1.5 text-xs text-slate-500 whitespace-nowrap">{fmtDate(a.returned_date)}</td>
                        <td className="px-2.5 py-1.5">
                          {a.returned_date
                            ? <Badge tone="slate">Returned</Badge>
                            : <Badge tone="emerald">● With staff</Badge>}
                        </td>
                      </Tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ---------------------- HISTORY ---------------------- */}
        {tab === 'history' && (
          <div className="space-y-2.5 animate-fadeIn">
            <SectionTitle emoji="🕰️" title="Transfer History"
              sub="Every promotion, transfer and posting change — previous records are never rewritten" />
            {!profile.transfers?.length ? (
              <EmptyState theme={theme} emoji="🕰️" title="No transfers recorded"
                hint="Department or designation changes are appended here with their effective date and reason." />
            ) : (
              <div className="space-y-3">
                {profile.transfers.map((tr, i) => (
                  <div key={tr.id} className="flex items-start gap-3">
                    <div className="flex flex-col items-center shrink-0">
                      <span className="w-7 h-7 rounded-xl bg-gradient-to-br from-sky-500 to-indigo-500 flex items-center justify-center text-white text-xs shadow-md">
                        🔄
                      </span>
                      {i < profile.transfers!.length - 1 && <span className="w-px flex-1 bg-slate-200 my-1" />}
                    </div>
                    <div className="flex-1 rounded-2xl p-3.5 border border-sky-100 bg-sky-50/40">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          <Badge tone="indigo">{title(tr.transfer_type)}</Badge>
                          <span className="text-xs font-semibold text-slate-500">Effective {fmtDate(tr.effective_date) || '—'}</span>
                        </div>
                        {tr.effective_date_bs && <span className="text-[11px] text-slate-400 font-mono">{tr.effective_date_bs}</span>}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2.5">
                        <div className="rounded-xl p-2.5 bg-white/80 border border-slate-100">
                          <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">Previous</p>
                          <p className="text-xs font-bold text-slate-600 mt-0.5">{tr.previous_designation_name || '—'}</p>
                          <p className="text-[11px] text-slate-400">{tr.previous_department_name || 'No department'}</p>
                        </div>
                        <div className="rounded-xl p-2.5 bg-white/80 border border-emerald-100">
                          <p className="text-[10px] font-extrabold text-emerald-500 uppercase tracking-wider">New</p>
                          <p className="text-xs font-bold text-slate-700 mt-0.5">{tr.new_designation_name || '—'}</p>
                          <p className="text-[11px] text-slate-400">{tr.new_department_name || 'No department'}</p>
                        </div>
                      </div>

                      {tr.reason && <p className="text-xs text-slate-600 mt-2"><b>Reason:</b> {tr.reason}</p>}
                      {tr.remarks && <p className="text-[11px] text-slate-400 mt-1">{tr.remarks}</p>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Panel>

      {/* ==================== EDIT MODAL ==================== */}
      {showEdit && (
        <Modal wide theme={theme} emoji="✏️" title="Edit Staff Record"
          subtitle={`${nameOf(emp)} · ${emp.employee_code || 'no code'}`}
          onClose={() => setShowEdit(false)}
          footer={<ModalFooter theme={theme} onCancel={() => setShowEdit(false)} onSubmit={saveEdit} saving={saving} submitLabel="Update Staff" />}>
          <div className="space-y-2.5">
            <div className="p-4 rounded-2xl bg-gradient-to-br from-sky-50/80 to-indigo-50/50 border border-sky-100">
              <GroupLabel emoji="👤">Personal &amp; Contact</GroupLabel>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-3">
                {(['first_name', 'middle_name', 'last_name', 'phone', 'alt_phone', 'email',
                  'work_location', 'qualification', 'emergency_contact_name', 'emergency_contact_phone'] as const).map(k => (
                    <Field key={k} label={k.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())}>
                      <input className={inp} value={editForm[k] ?? ''} onChange={e => setEdit(k, e.target.value)} />
                    </Field>
                  ))}
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-50/80 to-teal-50/50 border border-emerald-100">
              <GroupLabel emoji="💼">Employment</GroupLabel>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-3">
                <Field label="Department">
                  <SearchableSelect className={inp} value={editForm.department || 0}
                    onChange={v => { setEdit('department', Number(v) || 0); setEdit('designation', 0); }}
                    options={[{ value: 0, label: 'Select department' }, ...departments.map(x => ({ value: x.id, label: x.name }))]} />
                </Field>
                <Field label="Designation">
                  <SearchableSelect className={inp} value={editForm.designation || 0} onChange={v => setEdit('designation', Number(v) || 0)}
                    options={[{ value: 0, label: editForm.department ? 'Select designation' : 'Pick a department first' },
                    ...editDesignations.map(x => ({ value: x.id, label: x.name }))]} />
                </Field>
                <Field label="Staff Type">
                  <SearchableSelect className={inp} value={editForm.staff_type || 0} onChange={v => setEdit('staff_type', Number(v) || 0)}
                    options={[{ value: 0, label: 'Select staff type' },
                    ...staffTypes.map(s => ({ value: s.id, label: `${s.category === 'Teaching' ? '🍎' : '🧰'} ${s.name}` }))]} />
                </Field>
                <Field label="Employment Type">
                  <SearchableSelect className={inp} value={editForm.employment_type || ''} onChange={v => setEdit('employment_type', v)}
                    options={[{ value: '', label: 'Select' },
                    ...(employmentTypes.length ? employmentTypes.map(t => ({ value: t.name, label: t.name })) :
                      ['Permanent', 'Probation', 'Contract', 'Part-Time', 'Full-Time', 'Temporary', 'Visiting'].map(t => ({ value: t, label: t })))]} />
                </Field>
                <Field label="Shift">
                  <SearchableSelect className={inp} value={editForm.shift || 'Day'} onChange={v => setEdit('shift', v)}
                    options={[{ value: 'Morning', label: '🌅 Morning' }, { value: 'Day', label: '🌞 Day' },
                    { value: 'Evening', label: '🌆 Evening' }, { value: 'Night', label: '🌙 Night' }]} />
                </Field>
                <Field label="Joining Date">
                  <NepaliDateField className={inp}
                    value={editForm.joining_date_bs || (editForm.joining_date ? adToBs(editForm.joining_date) : '')}
                    onChange={v => setEdit('joining_date_bs', v)}
                    onAdChange={v => setEdit('joining_date', v)} />
                </Field>
                <Field label="Experience (years)">
                  <input type="number" className={inp} value={editForm.experience_years ?? 0}
                    onChange={e => setEdit('experience_years', e.target.value)} />
                </Field>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-gradient-to-br from-amber-50/80 to-orange-50/50 border border-amber-100">
              <GroupLabel emoji="📍">Permanent Address</GroupLabel>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-3">
                {(['perm_province', 'perm_district', 'perm_municipality', 'perm_ward_no'] as const).map(k => (
                  <Field key={k} label={k.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())}>
                    <input className={inp} value={editForm[k] ?? ''} onChange={e => setEdit(k, e.target.value)} />
                  </Field>
                ))}
              </div>
              <div className="mt-3">
                <Field label="Local Address">
                  <textarea rows={2} className={inp} value={editForm.address || ''} onChange={e => setEdit('address', e.target.value)} />
                </Field>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* ==================== CONFIRM MODAL ==================== */}
      {confirm && (
        <Modal theme={theme} emoji={confirm === 'deactivate' ? '🚪' : '♻️'}
          title={confirm === 'deactivate' ? 'Mark as exited?' : 'Reactivate this staff member?'}
          subtitle={nameOf(emp)}
          onClose={() => setConfirm(null)}
          footer={
            <div className="flex justify-end gap-2">
              <button onClick={() => setConfirm(null)} className="px-4 py-2 text-sm font-semibold text-slate-500 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition-colors">Cancel</button>
              <button onClick={runConfirm} disabled={busy}
                className={`px-5 py-2 text-sm font-bold text-white rounded-xl shadow-lg transition-all disabled:opacity-50 ${
                  confirm === 'reactivate' ? `bg-gradient-to-r ${theme.btn}` : 'bg-gradient-to-r from-rose-500 to-rose-600 shadow-rose-200/50'}`}>
                {busy ? 'Working…' : 'Yes, continue'}
              </button>
            </div>
          }>
          <div className="space-y-3 text-sm text-slate-600">
            {confirm === 'deactivate' ? (
              <>
                <p>Set the last working date for <b>{nameOf(emp)}</b>.</p>
                <Field label="Last working date">
                  <NepaliDateField className={inp}
                    value={exitDate ? adToBs(exitDate) : ''}
                    onChange={() => {}}
                    onAdChange={v => setExitDate(v)} />
                </Field>
                <NoticeBar tone="amber" emoji="📦">Their history stays on this profile — nothing is erased.</NoticeBar>
              </>
            ) : (
              <NoticeBar tone="emerald" emoji="💚">
                <b>{nameOf(emp)}</b> becomes an active staff member again.
              </NoticeBar>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
