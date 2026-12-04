import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import SearchableSelect from '../components/SearchableSelect';
import NepaliDateField from '../components/NepaliDateField';
import { hrApi } from '../api';
import { mediaUrl } from '../utils/constants';
import { adToBs, getTodayAd, getTodayBs } from '../utils/nepaliDate';
import type {
  Employee, Department, Designation, StaffType, EmploymentType, StaffDashboard,
} from '../types';
import {
  THEMES, type Theme, themeInputCls, PageHeader, StatCard, Panel, SectionTitle,
  SearchInput, Th, Tr, LoadingState, EmptyState, Badge, AddButton,
  RowActions, Field, ToggleRow, GroupLabel, Modal, ModalFooter, NoticeBar,
  ACTION_GHOST, ACTION_EDIT,
} from '../components/CuteUI';
import { getLocalDateString } from '../utils/nepaliDate';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);
const SOFT_CARD = 'p-4 rounded-2xl bg-gradient-to-br from-sky-50/80 to-indigo-50/50 border border-sky-100';

/** Form groups that start expanded in the registration modal. */
const DEFAULT_OPEN = new Set(['basic', 'employment']);

/**
 * Directory table columns.
 *
 * `on` marks the ones that stay by default - the identifying and decision-making
 * fields. The rest are available from the ⚙️ Columns picker, because a school
 * office scanning a list of 200 people rarely needs phone and email on screen;
 * they are still in the CSV export and print output either way.
 */
type ColKey = 'gender' | 'department' | 'designation' | 'staffType' | 'employment' | 'phone' | 'email' | 'joining';
const COLUMNS: { key: ColKey; label: string; emoji: string; on: boolean }[] = [
  { key: 'gender', label: 'Gender', emoji: '🚻', on: false },
  { key: 'department', label: 'Department', emoji: '🏢', on: true },
  { key: 'designation', label: 'Designation', emoji: '🏷️', on: true },
  { key: 'staffType', label: 'Staff Type', emoji: '🎫', on: true },
  { key: 'employment', label: 'Employment', emoji: '📑', on: false },
  { key: 'phone', label: 'Phone', emoji: '📞', on: false },
  { key: 'email', label: 'Email', emoji: '✉️', on: false },
  { key: 'joining', label: 'Joined', emoji: '📅', on: true },
];
const DEFAULT_COLS = new Set(COLUMNS.filter(c => c.on).map(c => c.key));
const ALL_SECTIONS: Record<string, true> = {
  basic: true, contact: true, address: true,
  tempAddress: true, employment: true, bank: true,
};

/** Matches the routes registered for the Staff Management module in App.tsx. */
const DIRECTORY_ROUTE = '/staff/directory';
const profileHref = (id: number, tab?: string) =>
  `/staff/profile/${id}${tab ? `?tab=${tab}` : ''}`;

const PAGE_SIZES = [10, 25, 50, 100];

const GENDERS = [
  { value: 'M', label: '👨 Male' },
  { value: 'F', label: '👩 Female' },
  { value: 'O', label: '🧑 Other' },
];

const SHIFTS = [
  { value: 'Morning', label: '🌅 Morning' },
  { value: 'Day', label: '🌞 Day' },
  { value: 'Evening', label: '🌆 Evening' },
  { value: 'Night', label: '🌙 Night' },
];

const WORKING_STATUSES = ['Active', 'On Leave', 'Notice Period', 'Suspended', 'Exited'];

const PROVINCES = [
  { value: '1', label: 'Koshi' }, { value: '2', label: 'Madhesh' },
  { value: '3', label: 'Bagmati' }, { value: '4', label: 'Gandaki' },
  { value: '5', label: 'Lumbini' }, { value: '6', label: 'Karnali' },
  { value: '7', label: 'Sudurpashchim' },
];

const AVATAR_GRADS = [
  'from-sky-600 to-teal-500', 'from-violet-500 to-indigo-500', 'from-emerald-500 to-teal-500',
  'from-amber-400 to-orange-500', 'from-rose-400 to-sky-500', 'from-cyan-500 to-sky-500',
  'from-indigo-500 to-sky-600', 'from-sky-400 to-violet-500',
];

const GENDER_EMOJI: Record<string, string> = { M: '👨', F: '👩', O: '🧑' };

/**
 * Avatar for a directory row.
 *
 * Staff photos are uploaded from phones and can be several megabytes - one
 * employee had a 3 MB JPEG being decoded into a 28px tile, which left the row
 * showing alt text until it finished. Load lazily, decode off the main thread,
 * and fall back to initials if the file is missing or fails.
 */
function StaffAvatar({ employee, grad }: { employee: any; grad: string }) {
  const [failed, setFailed] = useState(false);
  const shell = 'w-7 h-7 rounded-xl object-cover ring-2 ring-white shadow-sm shrink-0';
  const tile = `w-7 h-7 rounded-xl bg-gradient-to-br ${grad} flex items-center justify-center text-white text-[9px] font-bold shadow-sm ring-2 ring-white shrink-0`;

  if (!employee.photo || failed) {
    return <div className={tile}>{(employee.first_name?.[0] || '') + (employee.last_name?.[0] || '')}</div>;
  }
  return (
    <img
      src={mediaUrl(employee.photo)}
      alt=""
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className={shell}
    />
  );
}
const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];

const MARITAL = ['Unmarried', 'Married', 'Divorced', 'Widowed'];

const EMPTY_FORM: Record<string, any> = {
  first_name: '', middle_name: '', last_name: '', name_bs: '',
  // The model keeps the AD value in a DateField and the BS string alongside it,
  // so both halves are sent: `date_of_birth` feeds reports, `date_of_birth_bs`
  // is what the Nepali calendar shows.
  date_of_birth: '', date_of_birth_bs: '',
  joining_date: '', joining_date_bs: '',
  gender: 'M', blood_group: '', marital_status: 'Unmarried',
  nationality: 'Nepalese', religion: '', citizenship_no: '',
  phone: '', alt_phone: '', email: '',
  emergency_contact_name: '', emergency_contact_relation: '', emergency_contact_phone: '',
  address: '', perm_province: '', perm_district: '', perm_municipality: '', perm_ward_no: '',
  temp_province: '', temp_district: '', temp_municipality: '', temp_ward_no: '', temp_address: '',
  department: 0, designation: 0, staff_type: 0, employment_type: 'Permanent', shift: 'Day',
  work_location: '', qualification: '', experience_years: 0,
  bank_name: '', bank_branch: '', bank_account_no: '', bank_account_holder: '',
  bank_account_type: '', pan_no: '', ssf_no: '', cit_no: '',
};

const SORTABLE: Record<string, string> = {
  code: 'employee_code',
  name: 'first_name',
  joining: 'joining_date',
};

const nameOf = (e: Employee) =>
  e.full_name || `${e.first_name || ''} ${e.middle_name || ''} ${e.last_name || ''}`.replace(/\s+/g, ' ').trim() || '—';

const initialsOf = (e: Employee) =>
  `${e.first_name?.[0] || ''}${e.last_name?.[0] || ''}`.toUpperCase() || '🙂';

const statusOf = (e: Employee) => e.working_status || (e.is_active ? 'Active' : 'Exited');

const unwrap = <T,>(d: any): T[] => (Array.isArray(d) ? d : (d?.results || []));

const csvCell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;

const escapeHtml = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

/* ------------------------------------------------------------------ */

function MoreMenu({ items }: { items: { key: string; label: string; icon: string; onClick: () => void }[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen(o => !o)} title="More actions" className={ACTION_GHOST}>⋯</button>
      {open && (
        <div className="absolute right-0 z-30 mt-1 w-56 bg-white/95 backdrop-blur-md border border-slate-100 rounded-2xl shadow-xl py-1.5 animate-slideDown">
          {items.map(it => (
            <button key={it.key}
              onClick={() => { setOpen(false); it.onClick(); }}
              className="w-full text-left px-3 py-2 text-[9px] font-semibold text-slate-600 hover:bg-sky-50 hover:text-sky-700 transition-colors flex items-center gap-2">
              <span className="w-4 text-center">{it.icon}</span>{it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

type Pending = { kind: 'deactivate' | 'reactivate' | 'delete'; emp: Employee } | null;

/* ------------------------------------------------------------------ */

export default function StaffDirectoryPage() {
  const navigate = useNavigate();

  const [rows, setRows] = useState<Employee[]>([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [dash, setDash] = useState<StaffDashboard | null>(null);

  const [departments, setDepartments] = useState<Department[]>([]);
  const [designations, setDesignations] = useState<Designation[]>([]);
  const [staffTypes, setStaffTypes] = useState<StaffType[]>([]);
  const [employmentTypes, setEmploymentTypes] = useState<EmploymentType[]>([]);

  const [search, setSearch] = useState('');
  const [fDept, setFDept] = useState(0);
  const [fDesig, setFDesig] = useState(0);
  const [fStaffType, setFStaffType] = useState(0);
  const [fEmpType, setFEmpType] = useState('');
  const [fGender, setFGender] = useState('');
  const [fStatus, setFStatus] = useState('');
  const [includeExited, setIncludeExited] = useState(false);
  const [ordering, setOrdering] = useState('');

  const [page, setPage] = useState(1);
  // 10 by default so the whole page - header, stats, filters, table and
  // pagination - fits a laptop screen without the main pane scrolling.
  // Measured: chrome ~386px + 10 rows @ ~30px = ~690px, inside an ~800px viewport.
  // 25 rows would need ~1140px and force a scrollbar. Still selectable.
  const [pageSize, setPageSize] = useState(10);

  const [showForm, setShowForm] = useState(false);
  const [editMode, setEditMode] = useState(false);
  // Which form groups are unfolded. Only the two that are needed to save a
  // record start open; the rest are one click away.
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({});
  // Which optional table columns are shown. Defaults to the important ones.
  const [visibleCols, setVisibleCols] = useState<Set<ColKey>>(DEFAULT_COLS);
  const [colPickerOpen, setColPickerOpen] = useState(false);
  const show = (k: ColKey) => visibleCols.has(k);
  const toggleCol = (k: ColKey) => setVisibleCols(prev => {
    const next = new Set(prev);
    if (next.has(k)) next.delete(k); else next.add(k);
    return next;
  });
  const [editId, setEditId] = useState(0);
  const [form, setForm] = useState<Record<string, any>>(EMPTY_FORM);
  const [sameAsPermanent, setSameAsPermanent] = useState(false);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [pending, setPending] = useState<Pending>(null);
  const [exitDate, setExitDate] = useState(getTodayAd());
  const [busy, setBusy] = useState(false);

  const hasFilters = !!(search.trim() || fDept || fDesig || fStaffType || fEmpType || fGender || fStatus || includeExited);

  /* ----------------------------- lookups ----------------------------- */

  useEffect(() => {
    hrApi.departments.list({ page_size: 500 }).then(r => setDepartments(unwrap<Department>(r.data))).catch(() => { });
    hrApi.designations.list({ page_size: 500 }).then(r => setDesignations(unwrap<Designation>(r.data))).catch(() => { });
    hrApi.staffTypes.list({ page_size: 500 }).then(r => setStaffTypes(unwrap<StaffType>(r.data))).catch(() => { });
    hrApi.employmentTypes.list({ page_size: 500 }).then(r => setEmploymentTypes(unwrap<EmploymentType>(r.data))).catch(() => { });
    hrApi.dashboard().then(r => setDash(r.data)).catch(() => setDash(null));
  }, []);

  const desigOptions = useMemo(
    () => designations.filter(d => !fDept || d.department === fDept),
    [designations, fDept]
  );

  const formDesigs = useMemo(
    () => designations.filter(d => !form.department || d.department === form.department),
    [designations, form.department]
  );

  /* ------------------------------ loading ---------------------------- */

  const buildParams = useCallback((targetPage: number) => {
    const p: Record<string, any> = { page: targetPage, page_size: pageSize };
    if (search.trim()) p.search = search.trim();
    if (fDept) p.department = fDept;
    if (fDesig) p.designation = fDesig;
    if (fStaffType) p.staff_type = fStaffType;
    if (fEmpType) p.employment_type = fEmpType;
    if (fGender) p.gender = fGender;
    if (fStatus) p.working_status = fStatus;
    if (includeExited || fStatus === 'Exited') p.include_exited = 1;
    if (ordering) p.ordering = ordering;
    return p;
  }, [search, fDept, fDesig, fStaffType, fEmpType, fGender, fStatus, includeExited, ordering, pageSize]);

  const load = useCallback(async (targetPage = 1) => {
    setLoading(true);
    try {
      const res = await hrApi.employees.list(buildParams(targetPage));
      const data: any = res.data;
      const list: Employee[] = Array.isArray(data) ? data : (data?.results || []);
      setRows(list);
      setCount(Array.isArray(data) ? data.length : (data?.count ?? list.length));
    } catch {
      toast.error('Could not load the staff list');
    } finally {
      setLoading(false);
    }
  }, [buildParams]);

  // Every filter change reloads page 1 (debounced so typing stays smooth).
  useEffect(() => {
    const t = setTimeout(() => {
      setPage(1);
      load(1);
    }, 300);
    return () => clearTimeout(t);
  }, [load]);

  // Page changes are immediate — the debounced effect above already covers page 1.
  useEffect(() => {
    if (page <= 1) return;
    load(page);
  }, [page, load]);

  const totalPages = Math.max(1, Math.ceil(count / pageSize));

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const resetFilters = () => {
    setSearch(''); setFDept(0); setFDesig(0); setFStaffType(0);
    setFEmpType(''); setFGender(''); setFStatus(''); setIncludeExited(false);
  };

  const toggleSort = (key: string) => {
    const field = SORTABLE[key];
    if (!field) return;
    setOrdering(prev => (prev === field ? `-${field}` : field));
    setPage(1);
  };

  const sortMark = (key: string) => {
    const field = SORTABLE[key];
    if (ordering === field) return '↑';
    if (ordering === `-${field}`) return '↓';
    return '';
  };

  /* ------------------------------ form ------------------------------- */

  const setField = (key: string, val: any) => {
    setForm(f => ({ ...f, [key]: val }));
    setErrors(e => ({ ...e, [key]: '' }));
  };

  /**
   * New staff join today unless told otherwise, so the form opens on the current
   * date instead of making the user reach for the calendar. Computed here rather
   * than baked into EMPTY_FORM so a tab left open overnight still gets today.
   */
  const openCreate = () => {
    setForm({
      ...EMPTY_FORM,
      joining_date: getTodayAd(),
      joining_date_bs: getTodayBs(),
      date_of_birth: getTodayAd(),
      date_of_birth_bs: getTodayBs(),
    });
    setSameAsPermanent(false);
    setPhotoFile(null);
    setPhotoPreview(null);
    setEditMode(false);
    setEditId(0);
    setErrors({});
    setShowForm(true);
  };

  /**
   * Records created before the Nepali-calendar fields existed carry only the AD
   * date, so the BS half is derived here. Otherwise the picker would open blank
   * for exactly the staff an HR user is most likely to be editing.
   */
  const withBsDates = (src: Record<string, any>) => {
    const next = { ...EMPTY_FORM, ...src };
    (['date_of_birth', 'joining_date'] as const).forEach(k => {
      if (!next[`${k}_bs`] && next[k]) next[`${k}_bs`] = adToBs(next[k]);
    });
    return next;
  };

  const openEdit = async (e: Employee) => {
    setErrors({});
    setSameAsPermanent(false);
    setEditMode(true);
    setEditId(e.id);
    setPhotoFile(null);
    setPhotoPreview(e.photo ? mediaUrl(e.photo) : null);
    setShowForm(true);
    try {
      const res = await hrApi.employees.get(e.id);
      const d: any = res.data || {};
      setForm({
        ...withBsDates(d),
        department: d.department || 0,
        designation: d.designation || 0,
        staff_type: d.staff_type || 0,
      });
    } catch {
      setForm(withBsDates(e as any));
    }
  };

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!String(form.first_name || '').trim()) errs.first_name = 'Required';
    if (!String(form.last_name || '').trim()) errs.last_name = 'Required';
    if (!form.gender) errs.gender = 'Required';
    if (!String(form.phone || '').trim()) errs.phone = 'Required';
    if (!form.joining_date) errs.joining_date = 'Required';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;
    setSaving(true);
    try {
      const payload: Record<string, any> = { ...form };

      // The backend generates the code when it is omitted — never send a blank one.
      if (!String(payload.employee_code || '').trim()) delete payload.employee_code;

      if (sameAsPermanent) {
        payload.temp_province = payload.perm_province || '';
        payload.temp_district = payload.perm_district || '';
        payload.temp_municipality = payload.perm_municipality || '';
        payload.temp_ward_no = payload.perm_ward_no || '';
        payload.temp_address = payload.address || '';
      }

      Object.keys(payload).forEach(k => {
        const v = payload[k];
        if (v === '' || v === null || v === undefined) delete payload[k];
        if (k.endsWith('_id')) delete payload[k];
      });

      // The form represents "no department / designation / staff type" as 0,
      // but the API treats an id as a real reference: sending 0 comes back as
      // 400 `Invalid pk "0" - object does not exist.` and the WHOLE save is
      // rejected - which also meant the photo upload below never ran. These
      // three FKs are all null=True, so an unset value must be omitted.
      ['department', 'designation', 'staff_type'].forEach(k => {
        if (payload[k] === 0 || payload[k] === '0') delete payload[k];
      });

      delete payload.id;
      delete payload.photo;

      let savedId = editId;
      if (editMode) {
        await hrApi.employees.update(editId, payload as any);
        toast.success('Staff updated 🎉');
      } else {
        const res = await hrApi.employees.create(payload as any);
        savedId = (res.data as any)?.id || 0;
        toast.success('Staff added to the directory 🎉');
      }

      if (photoFile && savedId) {
        try { await hrApi.employees.uploadPhoto(savedId, photoFile); }
        catch { toast.error('Saved, but the photo could not be uploaded'); }
      }

      setShowForm(false);
      load(page);
    } catch (err: any) {
      const apiErrors: Record<string, string> = {};
      if (err?.response?.data && typeof err.response.data === 'object') {
        Object.entries(err.response.data).forEach(([k, v]: [string, any]) => {
          if (k !== 'detail') apiErrors[k] = Array.isArray(v) ? v[0] : String(v);
        });
      }
      if (Object.keys(apiErrors).length) setErrors(apiErrors);
      else toast.error(err?.response?.data?.detail || 'Could not save this staff record');
    } finally {
      setSaving(false);
    }
  };

  /* ------------------------- row actions ----------------------------- */

  const confirmAction = async () => {
    if (!pending) return;
    const { kind, emp } = pending;
    setBusy(true);
    try {
      if (kind === 'deactivate') {
        await hrApi.employees.deactivate(emp.id, exitDate || undefined);
        toast.success(`${nameOf(emp)} marked as exited 🚪`);
      } else if (kind === 'reactivate') {
        await hrApi.employees.reactivate(emp.id);
        toast.success(`${nameOf(emp)} is active again 💚`);
      } else {
        await hrApi.employees.remove(emp.id);
        toast.success(`${nameOf(emp)} was deactivated 🗑️`);
      }
      setPending(null);
      load(page);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'That action did not go through');
    } finally {
      setBusy(false);
    }
  };

  /* ------------------------- export / print -------------------------- */

  const exportCsv = () => {
    if (!rows.length) { toast.error('Nothing to export on this page'); return; }
    const head = ['Employee Code', 'Name', 'Gender', 'Department', 'Designation', 'Staff Type',
      'Employment Type', 'Phone', 'Email', 'Joining Date', 'Status'];
    const lines = rows.map(r => [
      r.employee_code, nameOf(r), r.gender, r.department_name, r.designation_name,
      r.staff_type_name, r.employment_type, r.phone, r.email, r.joining_date, statusOf(r),
    ]);
    const csv = [head, ...lines].map(row => row.map(csvCell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8;' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `staff-directory_${getLocalDateString()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${rows.length} row(s) 📄`);
  };

  const openPrintWindow = (title: string, bodyHtml: string) => {
    const w = window.open('', '_blank', 'width=1100,height=800');
    if (!w) { toast.error('Please allow pop-ups to print'); return; }
    w.document.write(
      `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>
  .cute-table{border-collapse:separate;border-spacing:0 6px}
  .cute-table th{background:transparent!important;border:0!important;padding:3px 6px!important;color:#fb7185;font-size:9px;letter-spacing:.08em;text-transform:uppercase}
  .cute-table td{background:rgba(255,255,255,.92);border:1px solid rgba(251,113,133,.18);padding:3px 6px!important}
  .cute-table tbody td:first-child{border-radius:9px 0 0 9px}
  .cute-table tbody td:last-child{border-radius:0 9px 9px 0}
` +
      `@page{margin:1.4cm}` +
      `*{box-sizing:border-box}` +
      `body{font-family:'Segoe UI',system-ui,sans-serif;padding:28px 34px;color:#1e293b;background:#fff;margin:0}` +
      `/* Header band - the colour has to be declared or the whole rule is dropped */` +
      `.head{display:flex;align-items:center;gap:14px;padding:16px 20px;border-radius:16px;` +
      `background:linear-gradient(135deg,#e0f2fe,#ede9fe);border:2px solid #c7d2fe;margin-bottom:18px}` +
      `.head-logo{font-size:34px;line-height:1}` +
      `.head-main{flex:1;min-width:0}` +
      `.head h1{font-size:22px;margin:0 0 3px;color:#3730a3;font-weight:800;letter-spacing:-.2px}` +
      `.head p{font-size:11px;margin:0;color:#64748b}` +
      `.head-chip{font-size:10px;font-weight:800;color:#4338ca;background:#fff;border:1px solid #c7d2fe;` +
      `border-radius:999px;padding:5px 12px;white-space:nowrap}` +
      `/* Column headers with icons */` +
      `table{width:100%;border-collapse:separate;border-spacing:0;font-size:10.5px;margin-top:4px;` +
      `border:1px solid #e0e7ff;border-radius:12px;overflow:hidden}` +
      `th{background:linear-gradient(135deg,#e0f2fe,#ede9fe);color:#3730a3;font-weight:800;padding:8px 9px;` +
      `text-align:left;border-bottom:2px solid #c7d2fe;white-space:nowrap;font-size:10px}` +
      `td{padding:6px 9px;border-bottom:1px solid #f1f5f9;vertical-align:middle}` +
      `tbody tr:nth-child(even) td{background:#fafbff}` +
      `tbody tr:last-child td{border-bottom:none}` +
      `.mono{font-family:Consolas,monospace;font-size:10px;color:#475569}` +
      `.who{font-weight:700;color:#0f172a}` +
      `.sub{display:block;font-size:9px;color:#94a3b8;font-weight:500;margin-top:1px}` +
      `.dash{color:#cbd5e1}` +
      /* Status pills */
      `.pill{display:inline-block;padding:3px 9px;border-radius:999px;font-size:9.5px;font-weight:800;white-space:nowrap;border:1px solid}` +
      `.pill-active{background:#dcfce7;color:#15803d;border-color:#bbf7d0}` +
      `.pill-leave{background:#fef9c3;color:#a16207;border-color:#fde68a}` +
      `.pill-notice{background:#e0f2fe;color:#0369a1;border-color:#bae6fd}` +
      `.pill-suspend{background:#ffe4e6;color:#be123c;border-color:#fecdd3}` +
      `.pill-exited{background:#f1f5f9;color:#64748b;border-color:#e2e8f0}` +
      /* Profile page blocks */
      `.card{border:1px solid #e0e7ff;border-radius:14px;padding:14px 16px;margin-bottom:14px;background:#fdfdff}` +
      `.card-h{display:flex;align-items:center;gap:7px;font-size:12.5px;font-weight:800;color:#4338ca;` +
      `margin:0 0 10px;padding-bottom:8px;border-bottom:2px dashed #e0e7ff}` +
      `.rows{display:grid;grid-template-columns:1fr 1fr;gap:7px 20px;font-size:11px}` +
      `.rows.one{grid-template-columns:1fr}` +
      `.k{font-size:9.5px;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:.3px}` +
      `.v{font-weight:600;color:#1e293b;margin-top:1px}` +
      /* Hero on profile */
      `.hero{display:flex;align-items:center;gap:16px;padding:18px 20px;border-radius:16px;margin-bottom:16px;` +
      `background:linear-gradient(135deg,#e0f2fe,#fce7f3);border:2px solid #e0e7ff}` +
      `.hero-av{width:64px;height:64px;border-radius:20px;object-fit:cover;border:3px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,.12)}` +
      `.hero-av-fb{width:64px;height:64px;border-radius:20px;display:flex;align-items:center;justify-content:center;` +
      `font-size:26px;background:#fff;border:3px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,.12)}` +
      `.hero h1{font-size:21px;margin:0 0 4px;color:#3730a3;font-weight:800}` +
      `.hero .meta{font-size:10.5px;color:#64748b;margin:2px 0}` +
      `hr{border:none;border-top:1px dashed #cbd5e1;margin:16px 0}` +
      `.sign{display:flex;justify-content:space-between;margin-top:34px;font-size:10.5px;color:#475569}` +
      `.sign div{text-align:center;min-width:150px}` +
      `.sign .line{margin-top:26px;border-top:1px solid #94a3b8;padding-top:4px}` +
      `.foot{text-align:center;margin-top:20px;padding-top:10px;border-top:1px solid #e2e8f0;font-size:9.5px;color:#94a3b8}` +
      `</style></head><body>${bodyHtml}</body></html>`
    );
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 350);
  };

  /** Status text -> pill class. Keep in sync with WORKING_STATUSES. */
  const pillClass = (s: string) => {
    switch (s) {
      case 'Active': return 'pill-active';
      case 'On Leave': return 'pill-leave';
      case 'Notice Period': return 'pill-notice';
      case 'Suspended': return 'pill-suspend';
      case 'Exited': return 'pill-exited';
      default: return 'pill-active';
    }
  };

  const printRows = () => {
    if (!rows.length) { toast.error('Nothing to print on this page'); return; }
    // Icons travel with the label so the printed grid reads at a glance.
    const head = [
      { i: '🔢', l: 'Code' }, { i: '👤', l: 'Staff' }, { i: '🚻', l: 'Gender' },
      { i: '🏢', l: 'Department' }, { i: '🏷️', l: 'Designation' }, { i: '🎫', l: 'Staff Type' },
      { i: '📑', l: 'Employment' }, { i: '📞', l: 'Phone' }, { i: '✉️', l: 'Email' },
      { i: '📅', l: 'Joined' }, { i: '🟢', l: 'Status' },
    ];
    const dash = (v: unknown) => `<span class="dash">—</span>`;
    const cell = (v: unknown) => (v ? escapeHtml(v) : dash(''));

    const body = rows.map(r => `<tr>
      <td class="mono">${cell(r.employee_code)}</td>
      <td><span class="who">${GENDER_EMOJI[r.gender || ''] || '🧑'} ${escapeHtml(nameOf(r))}</span>${
        r.working_status && r.working_status !== 'Active'
          ? `<span class="sub">${escapeHtml(r.working_status)}</span>` : ''}</td>
      <td>${cell(r.gender)}</td>
      <td>${cell(r.department_name)}</td>
      <td>${cell(r.designation_name)}</td>
      <td>${cell(r.staff_type_name || r.designation_name)}</td>
      <td>${cell(r.employment_type)}</td>
      <td class="mono">${cell(r.phone)}</td>
      <td>${cell(r.email)}</td>
      <td class="mono">${cell(r.joining_date)}</td>
      <td><span class="pill ${pillClass(statusOf(r))}">${escapeHtml(statusOf(r))}</span></td>
    </tr>`).join('');

    openPrintWindow(
      'Staff Directory',
      `<div class="head">
         <span class="head-logo">👥</span>
         <div class="head-main">
           <h1>Staff Directory</h1>
           <p>🗂️ Everyone who keeps the school running · 🖨️ printed ${new Date().toLocaleString()}</p>
         </div>
         <span class="head-chip">📊 ${rows.length} row${rows.length === 1 ? '' : 's'}</span>
       </div>
       <table class="cute-table">
         <thead><tr>${head.map(h => `<th>${h.i} ${h.l}</th>`).join('')}</tr></thead>
         <tbody>${body}</tbody>
       </table>
       <div class="foot">🏫 Generated by School Software ERP · Staff Directory</div>`
    );
  };

  const printProfile = (e: Employee) => {
    const st = statusOf(e);
    const item = (icon: string, key: string, v: unknown) =>
      `<div><div class="k">${icon} ${key}</div><div class="v">${
        v ? escapeHtml(v) : '<span class="dash">—</span>'}</div></div>`;
    const row = (...items: string[]) => items.join('');

    const avatar = e.photo
      ? `<img class="hero-av" src="${escapeHtml(mediaUrl(e.photo))}" alt=""/>`
      : `<div class="hero-av-fb">${GENDER_EMOJI[e.gender || ''] || '🧑'}</div>`;

    openPrintWindow(
      `Staff Profile — ${nameOf(e)}`,
      `<div class="hero">
         ${avatar}
         <div>
           <h1>👤 ${escapeHtml(nameOf(e))}</h1>
           <div class="meta">🔢 Employee Code: <b>${escapeHtml(e.employee_code || '—')}</b></div>
           <div class="meta">🏷️ ${escapeHtml(e.designation_name || '—')} · ${escapeHtml(e.department_name || '—')}</div>
           <div class="meta"><span class="pill ${pillClass(st)}">🟢 ${escapeHtml(st)}</span></div>
         </div>
       </div>

       <div class="card">
         <div class="card-h">💼 Employment</div>
         <div class="rows">
           ${row(item('🏢', 'Department', e.department_name), item('🏷️', 'Designation', e.designation_name))}
           ${row(item('🎫', 'Staff Type', e.staff_type_name), item('📑', 'Employment Type', e.employment_type))}
           ${row(item('🕐', 'Shift', e.shift), item('📅', 'Joining Date', e.joining_date))}
         </div>
       </div>

       <div class="card">
         <div class="card-h">📞 Contact</div>
         <div class="rows">
           ${row(item('📱', 'Phone', e.phone), item('📱', 'Alternate Phone', e.alt_phone))}
           ${row(item('✉️', 'Email', e.email), item('🆔', 'Citizenship No', e.citizenship_no))}
         </div>
       </div>

       <div class="card">
         <div class="card-h">🏠 Permanent Address</div>
         <div class="rows">
           ${row(item('🗺️', 'Province', e.perm_province), item('📍', 'District', e.perm_district))}
           ${row(item('🏘️', 'Municipality', e.perm_municipality), item('🔢', 'Ward No', e.perm_ward_no))}
         </div>
         <div class="rows one" style="margin-top:7px">${item('📍', 'Local Address', e.address)}</div>
       </div>

       <div class="sign">
         <div class="line">✍️ Prepared by</div>
         <div class="line">👁️ Verified by</div>
         <div class="line">🏫 Principal</div>
       </div>
       <div class="foot">🏫 Generated by School Software ERP · Staff Profile · 🖨️ ${new Date().toLocaleString()}</div>`
    );
  };

  /* ------------------------------ helpers ---------------------------- */

  const inputField = (label: string, key: string, type = 'text', required = false): ReactNode => (    <div>
      <Field label={label} required={required} dense>
        <input type={type} className={`${cinp} ${errors[key] ? 'border-rose-300 bg-rose-50' : ''}`}
          value={form[key] ?? ''} onChange={e => setField(key, e.target.value)} />
      </Field>
      {errors[key] && <p className="text-[9px] text-rose-500 mt-1 font-semibold">⚠️ {errors[key]}</p>}
    </div>
  );

  /**
   * Nepali-calendar date input.
   *
   * `key` is the AD field the backend stores (a real DateField), so reports and
   * birthday lookups keep working. The picker also hands back the BS string,
   * which goes into the matching `<key>_bs` field so the value can be printed
   * and read back in Nepali without another conversion.
   */
  const dateField = (label: string, key: string, required = false): ReactNode => {
    const bsKey = `${key}_bs`;
    return (
      <div>
        <Field label={label} required={required} dense>
          <NepaliDateField
            className={cinp}
            value={form[bsKey] || ''}
            error={errors[key]}
            onChange={v => { setField(bsKey, v); setErrors(e => ({ ...e, [key]: '' })); }}
            onAdChange={v => setField(key, v)}
          />
        </Field>
        {form[bsKey] && form[key] && (
          <p className="text-[9px] text-slate-400 mt-1 font-medium">🗓️ {form[key]}</p>
        )}
      </div>
    );
  };

  const sortBtn = (key: string, label: string, extra = '') => (
    <button onClick={() => toggleSort(key)}
      className={`inline-flex items-center gap-1 uppercase tracking-wider hover:text-sky-600 transition-colors ${extra}`}>
      {label}<span className="text-[9px] text-sky-500">{sortMark(key)}</span>
    </button>
  );

  /* ------------------------------------------------------------------ *
   * Collapsible form section.
   *
   * The registration form has ~40 fields across 6 groups. Rendering all of
   * them expanded made the modal taller than the viewport, so it always
   * scrolled, and the eye had no idea which group a field belonged to.
   * Folding each group keeps the common case short and shows how much of
   * each group is already filled in.
   * ------------------------------------------------------------------ */
  const isSectionOpen = (key: string) => openSections[key] ?? DEFAULT_OPEN.has(key);
  const isAllOpen = Object.keys(ALL_SECTIONS).every(k => isSectionOpen(k));

  /** Tighter variant of the shared input for the dense registration form. */
  const cinp = `${inp} !min-h-[36px] !py-1.5 !text-[11px]`;

  const section = (key: string, emoji: string, title: string, fields: string[], body: ReactNode) => {
    const open = isSectionOpen(key);
    const filled = fields.filter(f => {
      const v = (form as any)[f];
      return v !== undefined && v !== null && v !== '' && v !== 0;
    }).length;
    const total = fields.length;
    return (
      <div key={key} className="rounded-2xl border border-sky-100 bg-gradient-to-br from-sky-50/70 to-indigo-50/40 overflow-hidden">
        <button type="button" onClick={() => setOpenSections(s => ({ ...s, [key]: !open }))}
          className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-white/60 transition-colors">
          <span className="w-8 h-8 rounded-xl bg-white/80 border border-sky-100 flex items-center justify-center text-base shrink-0 shadow-sm">
            {emoji}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[11px] font-bold text-slate-700 font-heading">{title}</span>
            <span className="block text-[9px] text-slate-400 font-medium">
              {filled} of {total} filled
              {total > 0 && (
                <span className="ml-2 inline-block w-16 h-1 rounded-full bg-slate-200 align-middle overflow-hidden">
                  <span className="block h-full rounded-full bg-gradient-to-r from-sky-400 to-indigo-400 transition-all duration-300"
                    style={{ width: `${Math.round((filled / total) * 100)}%` }} />
                </span>
              )}
            </span>
          </span>
          {total > 0 && filled < total && (
            <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-600 text-[9px] font-bold border border-amber-100 shrink-0">
              {total - filled} left
            </span>
          )}
          <span className={`text-slate-400 text-[9px] transition-transform duration-200 shrink-0 ${open ? 'rotate-180' : ''}`}>
            ▾
          </span>
        </button>
        {open && <div className="px-3.5 pb-3.5 pt-1 animate-fadeIn">{body}</div>}
      </div>
    );
  };

  const d = dash;

  return (
    <div className="animate-fadeIn space-y-2.5">
      {/* ==================== HEADER ==================== */}
      <PageHeader dense theme={theme} emoji="👥" title="Staff Directory"
        subtitle="Everyone who keeps the school running — search, filter and export in seconds 💙"
        decor={['🧑‍🏫', '✨', '💫']}
        badge={{ emoji: '🗂️', value: loading && !count ? '—' : count, label: 'Staff' }} />

      {/* ==================== STATS ==================== */}
      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
        <StatCard dense theme={theme} emoji="👥" label="Total Staff" value={d ? d.total_staff : '—'} tint="bg-sky-400" />
        <StatCard dense theme={theme} emoji="💚" label="Active" value={d ? d.active_staff : '—'} tint="bg-emerald-400"
          hint={d ? `${d.inactive_staff} inactive` : undefined} />
        <StatCard dense theme={theme} emoji="🍎" label="Teaching" value={d ? d.teaching_staff : '—'} tint="bg-indigo-400" />
        <StatCard dense theme={theme} emoji="🧰" label="Non-Teaching" value={d ? d.non_teaching_staff : '—'} tint="bg-violet-400" />
        <StatCard dense theme={theme} emoji="🌴" label="On Leave Today" value={d ? d.on_leave_today : '—'} tint="bg-amber-400"
          hint={d ? `${d.present_today} present` : undefined} />
      </div>

      {includeExited && (
        <NoticeBar tone="amber" emoji="🗄️">
          Exited staff are included in this list — untick <b>Include Exited</b> to hide them again.
        </NoticeBar>
      )}
      {/* ==================== FILTERS ====================
          One compact row: search takes the slack, the six selects share the rest
          evenly, and Include Exited / Clear are small pills that line up with the
          inputs instead of sitting on their own line. */}
      <Panel className="p-2">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 items-end gap-1.5">
          <div className="col-span-2 sm:col-span-3 lg:col-span-2">
            <Field label="🔍 Search" dense>
              <SearchInput value={search} onChange={setSearch} placeholder="Name, code, phone, email…" />
            </Field>
          </div>
          <Field label="🏢 Dept" dense>
            <SearchableSelect className={cinp} value={fDept}
              onChange={v => { setFDept(Number(v) || 0); setFDesig(0); }}
              options={[{ value: 0, label: 'All' }, ...departments.map(d0 => ({ value: d0.id, label: d0.name }))]} />
          </Field>
          <Field label="🏷️ Designation" dense>
            <SearchableSelect className={cinp} value={fDesig} onChange={v => setFDesig(Number(v) || 0)}
              options={[{ value: 0, label: 'All' }, ...desigOptions.map(d0 => ({ value: d0.id, label: d0.name }))]} />
          </Field>
          <Field label="🎫 Type" dense>
            <SearchableSelect className={cinp} value={fStaffType} onChange={v => setFStaffType(Number(v) || 0)}
              options={[{ value: 0, label: 'All' },
              ...staffTypes.map(s => ({ value: s.id, label: `${s.category === 'Teaching' ? '🍎' : '🧰'} ${s.name}` }))]} />
          </Field>
          <Field label="📑 Employ." dense>
            <SearchableSelect className={cinp} value={fEmpType} onChange={v => setFEmpType(String(v ?? ''))}
              options={[{ value: '', label: 'All' },
              ...(employmentTypes.length ? employmentTypes.map(t => ({ value: t.name, label: t.name })) :
                ['Permanent', 'Probation', 'Contract', 'Part-Time', 'Full-Time', 'Temporary', 'Visiting'].map(t => ({ value: t, label: t })))]} />
          </Field>
          <Field label="🚻 Gender" dense>
            <SearchableSelect className={cinp} value={fGender} onChange={v => setFGender(String(v ?? ''))}
              options={[{ value: '', label: 'All' }, ...GENDERS]} />
          </Field>
          <Field label="🟢 Status" dense>
            <SearchableSelect className={cinp} value={fStatus} onChange={v => setFStatus(String(v ?? ''))}
              options={[{ value: '', label: 'All' }, ...WORKING_STATUSES.map(s => ({ value: s, label: s }))]} />
          </Field>
          <Field label="📄 Rows" dense>
            <SearchableSelect className={cinp} value={pageSize} onChange={v => setPageSize(Number(v) || 25)}
              options={PAGE_SIZES.map(n => ({ value: n, label: `${n}` }))} />
          </Field>
          <button onClick={() => setIncludeExited(v => !v)}
            className={`mb-[1px] inline-flex items-center gap-1.5 h-[30px] px-2.5 rounded-full text-[9px] font-bold border transition-all ${
              includeExited
                ? 'bg-amber-50 border-amber-200 text-amber-700'
                : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'}`}
            title="Show staff who have left">
            <span className={`w-3.5 h-3.5 rounded-full flex items-center justify-center text-[9px] font-black transition-colors ${includeExited ? 'bg-amber-500 text-white' : 'bg-slate-200 text-transparent'}`}>✓</span>
            🗄️ Exited
          </button>
        </div>

        {hasFilters && (
          <div className="mt-1.5 flex items-center gap-1.5">
            <button onClick={resetFilters}
              className="mb-[1px] inline-flex items-center gap-1 h-[30px] px-2.5 rounded-full bg-white text-slate-500 text-[9px] font-bold border border-slate-200 hover:bg-slate-50 hover:text-slate-700 transition-all">
              🧹 Clear
            </button>
          </div>
        )}
      </Panel>

      {/* ==================== TABLE ==================== */}
      <div className="space-y-2.5">
        <SectionTitle emoji="🗂️" title="Staff List"
          sub={`${rows.length} row(s) on this page · ${count} matching the current filters`}
          right={
            <div className="flex items-center gap-2">
              {/* Column visibility - keeps the table readable while nothing is lost,
                  since CSV and print always export every field. */}
              <div className="relative">
                <button onClick={() => setColPickerOpen(o => !o)} title="Choose columns"
                  className="px-3 py-1.5 bg-white/80 backdrop-blur-md border border-slate-200 text-slate-600 hover:bg-slate-50 text-[12px] font-bold rounded-2xl transition-all flex items-center gap-1.5">
                  ⚙️ Columns
                  <span className="px-1.5 py-0.5 rounded-full bg-sky-100 text-sky-600 text-[9px] font-extrabold">
                    {visibleCols.size}
                  </span>
                </button>
                {colPickerOpen && (
                  <>
                    <div className="fixed inset-0 z-20" onClick={() => setColPickerOpen(false)} />
                    <div className="absolute right-0 top-full mt-1.5 z-30 w-56 bg-white rounded-2xl border border-slate-100 shadow-2xl p-1.5 animate-fadeIn">
                      <p className="px-2.5 py-1.5 text-[9px] font-extrabold text-slate-400 uppercase tracking-wider">
                        Show columns
                      </p>
                      {COLUMNS.map(c => (
                        <button key={c.key} onClick={() => toggleCol(c.key)}
                          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl hover:bg-sky-50 transition-colors text-left">
                          <span className={`w-4 h-4 rounded-md border-2 flex items-center justify-center shrink-0 transition-colors ${show(c.key) ? 'bg-sky-500 border-sky-500' : 'border-slate-300'}`}>
                            {show(c.key) && <span className="text-white text-[9px] font-black leading-none">✓</span>}
                          </span>
                          <span className="text-[11px] text-slate-600 font-semibold">
                            {c.emoji} {c.label}
                          </span>
                        </button>
                      ))}
                      <div className="flex gap-1.5 px-1.5 pt-1.5 mt-1 border-t border-slate-100">
                        <button onClick={() => setVisibleCols(new Set(DEFAULT_COLS))}
                          className="flex-1 px-2 py-1.5 rounded-xl bg-slate-50 text-slate-500 text-[9px] font-bold hover:bg-slate-100 transition-colors">
                          Reset
                        </button>
                        <button onClick={() => setVisibleCols(new Set(COLUMNS.map(c => c.key)))}
                          className="flex-1 px-2 py-1.5 rounded-xl bg-sky-50 text-sky-600 text-[9px] font-bold hover:bg-sky-100 transition-colors">
                          Show all
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
              <button onClick={printRows} disabled={!rows.length}
                className="px-3 py-1.5 bg-white/80 backdrop-blur-md border border-slate-200 text-slate-600 hover:bg-slate-50 text-[12px] font-bold rounded-2xl transition-all disabled:opacity-50 flex items-center gap-1.5">
                🖨️ Print
              </button>
              <button onClick={exportCsv} disabled={!rows.length}
                className="px-3 py-1.5 bg-white/80 backdrop-blur-md border border-emerald-100 text-emerald-600 hover:bg-emerald-50 hover:border-emerald-200 text-[12px] font-bold rounded-2xl transition-all disabled:opacity-50 flex items-center gap-1.5">
                📄 Export CSV
              </button>
              <AddButton theme={theme} onClick={openCreate} label="Add Staff" />
            </div>
          } />

        <Panel>
          {loading ? (
            <LoadingState theme={theme} label="Gathering the team…" />
          ) : !rows.length ? (
            hasFilters ? (
              <EmptyState theme={theme} emoji="🔍" title="No staff match these filters"
                hint="Try a broader search, or clear a filter or two to widen the net."
                actionLabel="🧹 Clear Filters" onAction={resetFilters} />
            ) : (
              <EmptyState theme={theme} emoji="🧑‍🏫" title="No staff yet"
                hint="Add your first team member — it only takes a minute and the code is generated for you."
                actionLabel="Add Staff" onAction={openCreate} />
            )
          ) : (
            <div className="overflow-x-auto">
              <table className="cute-table w-full text-[9px]"><caption className="cute-caption">📋 Staff Directory</caption>
                <thead className="border-b border-slate-100 bg-slate-50/60">
                  <tr>
                    <Th dense className="w-10">S.N.</Th>
                    <Th dense>{sortBtn('name', 'Staff')}</Th>
                    <Th dense>{sortBtn('code', 'Code')}</Th>
                    {show('gender') && <Th dense>Gender</Th>}
                    {show('department') && <Th dense>Department</Th>}
                    {show('designation') && <Th dense>Designation</Th>}
                    {show('staffType') && <Th dense>Staff Type</Th>}
                    {show('employment') && <Th dense>Employment</Th>}
                    {show('phone') && <Th dense>Phone</Th>}
                    {show('email') && <Th dense>Email</Th>}
                    {show('joining') && <Th dense>{sortBtn('joining', 'Joined')}</Th>}
                    <Th dense align="right">Actions</Th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((e, idx) => (
                    <Tr key={e.id} theme={theme} onClick={() => navigate(profileHref(e.id))}>
                      <td className="px-2.5 py-1.5 text-[10px] text-slate-400">{(page - 1) * pageSize + idx + 1}</td>
                      <td className="px-2.5 py-1.5">
                        <div className="flex items-center gap-2 min-w-[150px]">
                          <StaffAvatar employee={e} grad={AVATAR_GRADS[idx % AVATAR_GRADS.length]} />
                          <div className="min-w-0">
                            <p className="font-bold text-slate-700 truncate flex items-center gap-1.5 text-[12px]">
                              <span>{GENDER_EMOJI[e.gender] || '🧑'}</span>{nameOf(e)}
                            </p>
                            {/* Status column was removed as redundant, but anyone
                                who is not Active still needs to see it - so it
                                moves under the name, where there is room. */}
                            {e.working_status && e.working_status !== 'Active' && (
                              <p className="text-[10px] text-slate-500 font-bold truncate">
                                {e.working_status}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-2.5 py-1.5 text-[10px] text-slate-500 font-mono whitespace-nowrap">{e.employee_code || '—'}</td>
                      {show('gender') && (
                        <td className="px-2.5 py-1.5">
                          <Badge tone={e.gender === 'F' ? 'rose' : e.gender === 'M' ? 'indigo' : 'slate'}>{e.gender || '—'}</Badge>
                        </td>
                      )}
                      {show('department') && <td className="px-2.5 py-1.5 text-[11px] text-slate-600 truncate max-w-[150px]">{e.department_name || '—'}</td>}
                      {show('designation') && <td className="px-2.5 py-1.5 text-[11px] text-slate-600 truncate max-w-[160px]">{e.designation_name || '—'}</td>}
                      {show('staffType') && (
                        <td className="px-2.5 py-1.5">
                          {e.staff_type_name ? (
                            <Badge tone={e.staff_type_category === 'Teaching' ? 'violet' : 'slate'}>
                              {e.staff_type_category === 'Teaching' ? '🍎' : '🧰'} {e.staff_type_name}
                            </Badge>
                          ) : e.designation_name ? (
                            /* No staff_type on the record yet. Rather than a bare
                               dash, fall back to the designation so the column still
                               says something useful - muted, to mark it as inferred. */
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-50 border border-slate-200 text-slate-500 text-[9px] font-bold"
                              title="Staff type not set yet - showing the designation">
                              {e.designation_name}
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-300">—</span>
                          )}
                        </td>
                      )}
                      {show('employment') && (
                        <td className="px-2.5 py-1.5">
                          {e.employment_type ? <Badge tone="sky">{e.employment_type}</Badge> : <span className="text-[11px] text-slate-300">—</span>}
                        </td>
                      )}
                      {show('phone') && <td className="px-2.5 py-1.5 text-[10px] text-slate-500 font-mono">{e.phone || '—'}</td>}
                      {show('email') && <td className="px-2.5 py-1.5 text-[9px] text-slate-500 truncate max-w-[180px]">{e.email || '—'}</td>}
                      {show('joining') && <td className="px-2.5 py-1.5 text-[11px] text-slate-500 whitespace-nowrap">{e.joining_date || '—'}</td>}
                      <td className="px-2.5 py-1.5" onClick={ev => ev.stopPropagation()}>
                        <RowActions
                          extra={
                            <>
                              <button onClick={() => navigate(profileHref(e.id))} title="View Profile" className={ACTION_EDIT}>
                                👁️ <span>Profile</span>
                              </button>
                              <MoreMenu items={[
                                { key: 'att', label: 'Attendance', icon: '✅', onClick: () => navigate(profileHref(e.id, 'attendance')) },
                                { key: 'leave', label: 'Leave', icon: '🌴', onClick: () => navigate(profileHref(e.id, 'leave')) },
                                { key: 'docs', label: 'Documents', icon: '📄', onClick: () => navigate(profileHref(e.id, 'documents')) },
                                { key: 'salary', label: 'Salary', icon: '💰', onClick: () => navigate(profileHref(e.id, 'payroll')) },
                                { key: 'perf', label: 'Performance', icon: '🏅', onClick: () => navigate(profileHref(e.id, 'performance')) },
                                { key: 'print', label: 'Print Profile', icon: '🖨️', onClick: () => printProfile(e) },
                              ]} />
                            </>
                          }
                          onEdit={() => openEdit(e)}
                          onDelete={() => { setExitDate(getTodayAd()); setPending({ kind: 'delete', emp: e }); }}
                        />
                        <div className="flex justify-end mt-1.5">
                          {e.is_active ? (
                            <button onClick={() => { setExitDate(getTodayAd()); setPending({ kind: 'deactivate', emp: e }); }}
                              className="text-[9px] font-bold text-amber-500 hover:text-amber-700 hover:underline">
                              🚪 Mark as exited
                            </button>
                          ) : (
                            <button onClick={() => setPending({ kind: 'reactivate', emp: e })}
                              className="text-[9px] font-bold text-emerald-500 hover:text-emerald-700 hover:underline">
                              ♻️ Reactivate
                            </button>
                          )}
                        </div>
                      </td>
                    </Tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        {/* ==================== PAGINATION ==================== */}
        {count > 0 && (
          <Panel className="px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[9px] text-slate-500">
                📖 Showing <span className="font-bold text-slate-700">{count === 0 ? 0 : (page - 1) * pageSize + 1}</span>
                {' - '}
                <span className="font-bold text-slate-700">{Math.min(page * pageSize, count)}</span>
                {' of '}
                <span className="font-bold text-slate-700">{count}</span> staff
              </p>
              <div className="flex items-center gap-1.5">
                <button disabled={page <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}
                  className="px-3.5 py-1.5 rounded-xl text-[9px] font-bold bg-white border border-slate-200 hover:bg-sky-50 hover:text-sky-600 disabled:opacity-40 transition-all">
                  ← Prev
                </button>
                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                  let start = Math.max(1, page - 2);
                  if (start + 4 > totalPages) start = Math.max(1, totalPages - 4);
                  const n = start + i;
                  if (n > totalPages) return null;
                  return (
                    <button key={n} onClick={() => setPage(n)}
                      className={`w-8 h-8 rounded-xl text-[9px] font-bold transition-all ${n === page
                        ? `bg-gradient-to-r ${theme.btn} text-white shadow-md ${theme.btnShadow}`
                        : 'bg-white border border-slate-200 text-slate-600 hover:bg-sky-50 hover:text-sky-600'}`}>
                      {n}
                    </button>
                  );
                })}
                <button disabled={page >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                  className="px-3.5 py-1.5 rounded-xl text-[9px] font-bold bg-white border border-slate-200 hover:bg-sky-50 hover:text-sky-600 disabled:opacity-40 transition-all">
                  Next →
                </button>
              </div>
            </div>
          </Panel>
        )}
      </div>

      {/* ==================== CREATE / EDIT MODAL ==================== */}
      {showForm && (
        <Modal size="xl" bodyClassName="p-4" theme={theme} emoji={editMode ? '✏️' : '✨'}
          title={editMode ? 'Edit Staff Record' : 'Register New Staff'}
          subtitle={editMode ? `${nameOf(form as unknown as Employee)} · saving keeps every linked record intact` : 'The employee code is generated automatically by the server'}
          onClose={() => setShowForm(false)}
          footer={<ModalFooter theme={theme} onCancel={() => setShowForm(false)} onSubmit={handleSubmit}
            saving={saving} submitLabel={editMode ? 'Update Staff' : 'Create Staff'} />}>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[9px] text-slate-400 font-medium">
                💡 Only Basic Information and Employment are needed to save — open the rest as required.
              </p>
              <button type="button"
                onClick={() => setOpenSections(
                  Object.keys(ALL_SECTIONS).reduce((acc, k) => ({ ...acc, [k]: !isAllOpen }), {}))}
                className="px-3 py-1.5 rounded-full bg-white border border-slate-200 text-slate-500 text-[9px] font-bold hover:bg-slate-50 hover:text-slate-700 transition-colors shrink-0">
                {isAllOpen ? '➖ Collapse all' : '➕ Expand all'}
              </button>
            </div>

            {/* Two groups per row from the `lg` breakpoint (1024px) up, not `xl`
                (1280px): below `xl` this collapsed to a single column, which
                stacked all six groups and forced a scrollbar on the very screen
                size the two-column layout exists for. */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 items-start">

            {/* BASIC */}
            {section('basic', '🆔', 'Basic Information',
              ['first_name', 'middle_name', 'last_name', 'name_bs', 'date_of_birth', 'gender',
                'blood_group', 'marital_status', 'nationality', 'religion', 'citizenship_no',
                'joining_date'], (<>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2">
                {inputField('First Name', 'first_name', 'text', true)}
                {inputField('Middle Name', 'middle_name')}
                {inputField('Last Name', 'last_name', 'text', true)}
                {inputField('Name (Nepali)', 'name_bs')}
                {dateField('Date of Birth', 'date_of_birth')}
                {dateField('Joining Date', 'joining_date', true)}
                <Field label="Gender" required dense>
                  <SearchableSelect className={cinp} value={form.gender || 'M'} onChange={v => setField('gender', v)}
                    options={GENDERS} />
                </Field>
                <Field label="Blood Group" dense>
                  <SearchableSelect className={cinp} value={form.blood_group || ''} onChange={v => setField('blood_group', v)}
                    options={[{ value: '', label: 'Select' }, ...BLOOD_GROUPS.map(b => ({ value: b, label: b }))]} />
                </Field>
                <Field label="Marital Status" dense>
                  <SearchableSelect className={cinp} value={form.marital_status || ''} onChange={v => setField('marital_status', v)}
                    options={[{ value: '', label: 'Select' }, ...MARITAL.map(m => ({ value: m, label: m }))]} />
                </Field>
                {inputField('Nationality', 'nationality')}
                {inputField('Religion', 'religion')}
                {inputField('Citizenship No', 'citizenship_no')}
              </div>
              <div className="mt-2.5">
                <Field label="🖼️ Photo" hint="Uploaded after the record is saved" dense>
                  <div className="flex items-center gap-3">
                    {photoPreview ? (
                      <img src={photoPreview} alt="preview" className="w-10 h-10 rounded-xl object-cover ring-2 ring-white shadow-sm" />
                    ) : (
                      <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-base">🙂</div>
                    )}
                    <input type="file" accept="image/*"
                      onChange={e => {
                        const f = e.target.files?.[0] || null;
                        setPhotoFile(f);
                        if (f) setPhotoPreview(URL.createObjectURL(f));
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-[9px] text-slate-500 file:mr-2 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:text-[9px] file:font-bold file:bg-sky-50 file:text-sky-600 hover:file:bg-sky-100 cursor-pointer" />
                  </div>
                </Field>
              </div>
            </>))}

            {/* CONTACT */}
            {section('contact', '📞', 'Contact',
              ['phone', 'alt_phone', 'email', 'emergency_contact_name',
                'emergency_contact_relation', 'emergency_contact_phone'], (<>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2">
                {inputField('Phone', 'phone', 'tel', true)}
                {inputField('Alternate Phone', 'alt_phone', 'tel')}
                {inputField('Email', 'email', 'email')}
                {inputField('Emergency Contact', 'emergency_contact_name')}
                {inputField('Relation', 'emergency_contact_relation')}
                {inputField('Emergency Phone', 'emergency_contact_phone', 'tel')}
              </div>
            </>))}

            {/* PERMANENT ADDRESS */}
            {section('address', '🏠', 'Permanent Address',
              ['perm_province', 'perm_district', 'perm_municipality', 'perm_ward_no', 'address'], (<>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2">
                <Field label="Province" dense>
                  <SearchableSelect className={cinp} value={form.perm_province || ''} onChange={v => setField('perm_province', v)}
                    options={[{ value: '', label: 'Select' }, ...PROVINCES]} />
                </Field>
                {inputField('District', 'perm_district')}
                {inputField('Municipality', 'perm_municipality')}
                {inputField('Ward No', 'perm_ward_no')}
              </div>
              <div className="mt-3">
                <Field label="Local Address" dense>
                  <textarea rows={2} className={cinp} value={form.address || ''}
                    onChange={e => setField('address', e.target.value)} placeholder="Street / tole / landmark" />
                </Field>
              </div>
            </>))}

            {/* TEMPORARY ADDRESS */}
            {section('tempAddress', '📍', 'Temporary Address',
              ['temp_province', 'temp_district', 'temp_municipality', 'temp_ward_no', 'temp_address'], (<>
              <div className="mt-2.5">
                <ToggleRow checked={sameAsPermanent} onChange={setSameAsPermanent}
                  title="🏠 Same as Permanent" sub="Copy the permanent address on save" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2.5">
                <Field label="Province" dense>
                  <SearchableSelect disabled={sameAsPermanent} className={cinp} value={form.temp_province || ''}
                    onChange={v => setField('temp_province', v)}
                    options={[{ value: '', label: 'Select' }, ...PROVINCES]} />
                </Field>
                {inputField('District', 'temp_district')}
                {inputField('Municipality', 'temp_municipality')}
                {inputField('Ward No', 'temp_ward_no')}
              </div>
              <div className="mt-3">
                <Field label="Local Address" dense>
                  <textarea rows={2} className={cinp} value={form.temp_address || ''} disabled={sameAsPermanent}
                    onChange={e => setField('temp_address', e.target.value)}
                    placeholder="Current staying address" />
                </Field>
              </div>
            </>))}

            {/* EMPLOYMENT */}
            {section('employment', '💼', 'Employment',
              ['department', 'designation', 'staff_type', 'employment_type', 'shift',
                'work_location', 'experience_years', 'qualification'], (<>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2">
                <Field label="Department" dense>
                  <SearchableSelect className={cinp} value={form.department || 0}
                    onChange={v => { setField('department', Number(v) || 0); setField('designation', 0); }}
                    options={[{ value: 0, label: 'Select department' }, ...departments.map(d0 => ({ value: d0.id, label: d0.name }))]} />
                </Field>
                <Field label="Designation" dense>
                  <SearchableSelect className={cinp} value={form.designation || 0} onChange={v => setField('designation', Number(v) || 0)}
                    options={[{ value: 0, label: form.department ? 'Select designation' : 'Pick a department first' },
                    ...formDesigs.map(d0 => ({ value: d0.id, label: d0.name }))]} />
                </Field>
                <Field label="Staff Type" dense>
                  <SearchableSelect className={cinp} value={form.staff_type || 0} onChange={v => setField('staff_type', Number(v) || 0)}
                    options={[{ value: 0, label: 'Select staff type' },
                    ...staffTypes.map(s => ({ value: s.id, label: `${s.category === 'Teaching' ? '🍎' : '🧰'} ${s.name}` }))]} />
                </Field>
                <Field label="Employment Type" dense>
                  <SearchableSelect className={cinp} value={form.employment_type || ''} onChange={v => setField('employment_type', v)}
                    options={[{ value: '', label: 'Select' },
                    ...(employmentTypes.length ? employmentTypes.map(t => ({ value: t.name, label: t.name })) :
                      ['Permanent', 'Probation', 'Contract', 'Part-Time', 'Full-Time', 'Temporary', 'Visiting'].map(t => ({ value: t, label: t })))]} />
                </Field>
                <Field label="Shift" dense>
                  <SearchableSelect className={cinp} value={form.shift || 'Day'} onChange={v => setField('shift', v)} options={SHIFTS} />
                </Field>
                {inputField('Work Location', 'work_location')}
                {inputField('Experience (years)', 'experience_years', 'number')}
              </div>
              <div className="mt-3">
                <Field label="Qualification" dense>
                  <textarea rows={2} className={cinp} value={form.qualification || ''}
                    onChange={e => setField('qualification', e.target.value)} placeholder="Highest qualification and summary" />
                </Field>
              </div>
            </>))}

            {/* BANK */}
            {section('bank', '🏦', 'Bank & Statutory Details',
              ['bank_name', 'bank_branch', 'bank_account_no', 'bank_account_holder',
                'bank_account_type', 'pan_no', 'pf_no', 'ssf_no', 'cit_no'], (<>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2">
                {inputField('Bank Name', 'bank_name')}
                {inputField('Bank Branch', 'bank_branch')}
                {inputField('Account Number', 'bank_account_no')}
                {inputField('Account Holder', 'bank_account_holder')}
                <Field label="Account Type" dense>
                  <SearchableSelect className={cinp} value={form.bank_account_type || ''} onChange={v => setField('bank_account_type', v)}
                    options={[{ value: '', label: 'Select' }, { value: 'Savings', label: 'Savings' },
                    { value: 'Current', label: 'Current' }, { value: 'Salary', label: 'Salary' }]} />
                </Field>
                {inputField('PAN No', 'pan_no')}
                {inputField('PF No', 'pf_no')}
                {inputField('SSF No', 'ssf_no')}
                {inputField('CIT No', 'cit_no')}
              </div>
              <p className="text-[9px] text-emerald-600/80 mt-2.5 font-semibold">
                🔒 Bank and tax numbers are only visible to HR, Accountant and Admin roles.
              </p>
            </>))}
            </div>
          </div>
        </Modal>
      )}

      {/* ==================== CONFIRM MODALS ==================== */}
      {pending && (
        <Modal theme={theme}
          emoji={pending.kind === 'delete' ? '🗑️' : pending.kind === 'deactivate' ? '🚪' : '♻️'}
          title={
            pending.kind === 'delete' ? 'Remove staff record?'
              : pending.kind === 'deactivate' ? 'Mark as exited?'
                : 'Reactivate this staff member?'
          }
          subtitle={nameOf(pending.emp)}
          onClose={() => setPending(null)}
          footer={
            <div className="flex justify-end gap-2">
              <button onClick={() => setPending(null)} className="px-4 py-2 text-[12px] font-semibold text-slate-500 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition-colors">Cancel</button>
              <button onClick={confirmAction} disabled={busy}
                className={`px-5 py-2 text-[12px] font-bold text-white rounded-xl shadow-lg transition-all disabled:opacity-50 ${
                  pending.kind === 'reactivate'
                    ? `bg-gradient-to-r ${theme.btn} shadow-sky-200/50`
                    : 'bg-gradient-to-r from-rose-500 to-rose-600 shadow-rose-200/50'}`}>
                {busy ? 'Working…' : 'Yes, continue'}
              </button>
            </div>
          }>
          <div className="space-y-3 text-[12px] text-slate-600">
            {pending.kind === 'delete' && (
              <>
                <NoticeBar tone="rose" emoji="⚠️">
                  Staff records are never hard-deleted. This only <b>deactivates</b> the record so attendance,
                  payroll, leave and document history stay intact.
                </NoticeBar>
                <p>
                  <b>{nameOf(pending.emp)}</b> ({pending.emp.employee_code || 'no code'}) will stop appearing in the
                  active list. Reactivate them any time to bring the record back.
                </p>
              </>
            )}
            {pending.kind === 'deactivate' && (
              <>
                <p>Set the last working date for <b>{nameOf(pending.emp)}</b>. Leave the field on today to use the current date.</p>
                <Field label="Last working date">
                  <NepaliDateField className={inp}
                    value={exitDate ? adToBs(exitDate) : ''}
                    onChange={() => {}}
                    onAdChange={v => setExitDate(v)} />
                </Field>
                <NoticeBar tone="amber" emoji="📦">
                  Their history stays on the profile — nothing is erased.
                </NoticeBar>
              </>
            )}
            {pending.kind === 'reactivate' && (
              <NoticeBar tone="emerald" emoji="💚">
                <b>{nameOf(pending.emp)}</b> becomes an active staff member again and shows up in the active lists.
              </NoticeBar>
            )}
          </div>
        </Modal>
      )}

      {/* ==================== MOBILE FAB ==================== */}
      <button onClick={openCreate} aria-label="Add Staff"
        className={`md:hidden fixed bottom-6 right-6 w-14 h-14 rounded-full bg-gradient-to-br ${theme.btn} text-white shadow-xl flex items-center justify-center hover:scale-110 active:scale-95 transition-all z-40`}>
        <span className="text-2xl leading-none">＋</span>
      </button>
    </div>
  );
}
