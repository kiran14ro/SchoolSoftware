import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import GenericCRUDPage from '../components/GenericCRUDPage';
import { Modal, ModalFooter } from '../components/CuteUI';
import NepaliDateField from '../components/NepaliDateField';
import { hrApi, payrollApi } from '../api';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import { adToBs } from '../utils/nepaliDate';
import type { Employee, SalaryStructure } from '../types';
import { salarySetupConfig } from './configs/salaryConfigs';

/*
 * Salary Setup keeps the same cute datatable as /finance/allowance, but a pay
 * package has three jobs an allowance catalogue does not: it belongs to a
 * session, it can be carried into the next one, and every active teacher must
 * have one or payroll silently skips them. Those are the extra buttons here.
 */

const TEMPLATE_FIELDS = [
  ['basic_salary', 'Basic Salary'],
  ['house_rent', 'House Rent'],
  ['dearness_allowance', 'DA'],
  ['transport_allowance', 'Transport'],
  ['medical_allowance', 'Medical'],
  ['education_allowance', 'Education'],
  ['bonus_percent', 'Bonus %'],
  ['pf_deduct_percent', 'PF %'],
  ['ssf_deduct_percent', 'SSF %'],
  ['cit_deduct_percent', 'CIT %'],
  ['tax_deduct_percent', 'Tax %'],
] as const;

const EMPTY_TEMPLATE: Record<string, number> = {
  basic_salary: 0, house_rent: 0, dearness_allowance: 0, transport_allowance: 0,
  medical_allowance: 0, education_allowance: 0, bonus_percent: 0,
  pf_deduct_percent: 0, ssf_deduct_percent: 0, cit_deduct_percent: 0,
  tax_deduct_percent: 0,
};

type MultiRow = {
  employee: number;
  name: string;
  code: string;
} & Record<string, any>;

const labelCls = 'mb-1 block text-[10px] font-extrabold uppercase tracking-wide text-slate-500';
const inputCls = 'w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 outline-none transition-colors focus:border-rose-300 focus:ring-2 focus:ring-rose-100';
const toolBtn = 'inline-flex items-center gap-1.5 rounded-full border border-rose-100 bg-white/90 px-3 py-2 text-xs font-extrabold text-rose-700 shadow-sm transition-all hover:-translate-y-0.5 hover:bg-white';
const money = (v: number) => `Rs. ${Number(v || 0).toLocaleString(undefined, {
  minimumFractionDigits: 2, maximumFractionDigits: 2,
})}`;

export default function SalarySetupPage() {
  const { currentYear, allYears } = useActiveAcademicYear();
  const [rows, setRows] = useState<SalaryStructure[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [filters, setFilters] = useState<Record<string, any>>({});
  const [refreshToken, setRefreshToken] = useState(0);

  const [rollOpen, setRollOpen] = useState(false);
  const [rollFrom, setRollFrom] = useState(0);
  const [rollTo, setRollTo] = useState(0);
  const [rollPct, setRollPct] = useState('');
  const [rollOverwrite, setRollOverwrite] = useState(false);
  const [rollBusy, setRollBusy] = useState(false);

  const [fillOpen, setFillOpen] = useState(false);
  const [fillForm, setFillForm] = useState<Record<string, any>>({ ...EMPTY_TEMPLATE });
  const [picked, setPicked] = useState<number[]>([]);
  const [fillBusy, setFillBusy] = useState(false);

  // The Add button opens a batch form: one session/date, many teachers, with
  // each teacher's own figures in the same modal.
  const [multiOpen, setMultiOpen] = useState(false);
  const [multiYear, setMultiYear] = useState(0);
  const [multiDate, setMultiDate] = useState({ ad: '', bs: '' });
  const [multiRows, setMultiRows] = useState<MultiRow[]>([]);
  const [multiSearch, setMultiSearch] = useState('');
  const [multiFillPayslips, setMultiFillPayslips] = useState(true);
  const [existingIds, setExistingIds] = useState<Set<number>>(new Set());
  const [multiBusy, setMultiBusy] = useState(false);

  useEffect(() => {
    hrApi.employees.list({ page_size: 500, is_active: true })
      .then(res => setEmployees(res.data.results || []))
      .catch(() => setEmployees([]));
  }, []);

  // The table's session filter is the authority. Rows also carry it, which is
  // the fallback before the first filter event arrives.
  const sessionId = Number(filters.academic_year || rows[0]?.academic_year || currentYear?.id || 0);
  const session = allYears.find(y => y.id === sessionId) || currentYear || null;

  const missing = useMemo(() => {
    const have = new Set(rows.map(s => Number(s.employee)));
    return employees.filter(e => !have.has(e.id));
  }, [rows, employees]);

  // Start a batch from the session's real average, not from zeros: it is the
  // closest thing to a house rate and avoids retyping agreed allowances.
  const templateFromRows = useMemo(() => {
    // Old rows can carry negative percentages or long decimals. An average is
    // only a starting point in an input with min=0/max=100, so keep it valid.
    const avg = (pick: (s: SalaryStructure) => number, max = Infinity) => {
      const raw = rows.reduce((sum, s) => sum + Number(pick(s) || 0), 0) / (rows.length || 1);
      const rounded = Math.round((Number.isFinite(raw) ? raw : 0) * 100) / 100;
      return Math.min(max, Math.max(0, rounded));
    };
    return {
      basic_salary: avg(s => s.basic_salary),
      house_rent: avg(s => s.house_rent),
      dearness_allowance: avg(s => s.dearness_allowance),
      transport_allowance: avg(s => s.transport_allowance),
      medical_allowance: avg(s => s.medical_allowance),
      education_allowance: avg(s => s.education_allowance),
      bonus_percent: avg(s => s.bonus_percent, 100),
      pf_deduct_percent: avg(s => s.pf_deduct_percent, 100),
      ssf_deduct_percent: avg(s => s.ssf_deduct_percent, 100),
      cit_deduct_percent: avg(s => s.cit_deduct_percent, 100),
      tax_deduct_percent: avg(s => s.tax_deduct_percent, 100),
    };
  }, [rows]);

  const multiSession = allYears.find(y => y.id === multiYear) || null;

  // Never offer a duplicate package: refresh the "already set up" ids whenever
  // the batch form's target session changes.
  useEffect(() => {
    if (!multiOpen || !multiYear) { setExistingIds(new Set()); return; }
    let alive = true;
    payrollApi.salaryStructures.list({ academic_year: multiYear, page_size: 500 })
      .then(res => {
        if (alive) setExistingIds(new Set((res.data.results || []).map((s: any) => Number(s.employee))));
      })
      .catch(() => { if (alive) setExistingIds(new Set()); });
    return () => { alive = false; };
  }, [multiOpen, multiYear]);

  const candidates = useMemo(() => {
    const q = multiSearch.trim().toLowerCase();
    return employees.filter(e => {
      if (existingIds.has(e.id)) return false;
      if (!q) return true;
      return [e.full_name, e.first_name, e.last_name, e.employee_code]
        .some(v => String(v || '').toLowerCase().includes(q));
    });
  }, [employees, existingIds, multiSearch]);

  const alreadyCount = employees.filter(e => existingIds.has(e.id)).length;

  const makeRow = (e: Employee): MultiRow => ({
    employee: e.id,
    name: e.full_name || `${e.first_name} ${e.last_name}`,
    code: e.employee_code,
    ...EMPTY_TEMPLATE,
    ...(rows.length ? templateFromRows : {}),
  });

  const openMulti = () => {
    const year = sessionId || currentYear?.id || 0;
    setMultiYear(year);
    setMultiDate({
      ad: session?.start_date || '',
      bs: session?.start_date_bs || (session?.start_date ? adToBs(session.start_date) : ''),
    });
    setMultiRows([]);
    setMultiSearch('');
    setMultiFillPayslips(true);
    setMultiOpen(true);
  };

  const rowPreview = (row: MultiRow) => {
    const basic = Number(row.basic_salary || 0);
    const gross = basic + TEMPLATE_FIELDS
      .filter(([key]) => ['house_rent', 'dearness_allowance', 'transport_allowance',
        'medical_allowance', 'education_allowance'].includes(key))
      .reduce((sum, [key]) => sum + Number(row[key] || 0), 0)
      + basic * Number(row.bonus_percent || 0) / 100;
    const ded = basic * (
      Number(row.pf_deduct_percent || 0) + Number(row.ssf_deduct_percent || 0)
      + Number(row.cit_deduct_percent || 0) + Number(row.tax_deduct_percent || 0)) / 100;
    return { gross, net: gross - ded };
  };

  const submitMulti = async () => {
    if (!multiYear) return toast.error('Pick a session 👀');
    if (!multiRows.length) return toast.error('Pick at least one teacher 👀');
    const bad = multiRows.find(r => !Number(r.basic_salary));
    if (bad) return toast.error(`Enter basic salary for ${bad.name} 👀`);
    setMultiBusy(true);
    const done = new Set<number>();
    const failed: string[] = [];
    for (const row of multiRows) {
      const payload: Record<string, any> = {
        employee: row.employee,
        academic_year: multiYear,
        effective_from: multiDate.ad || multiSession?.start_date,
        effective_from_bs: multiDate.bs || undefined,
        fill_payslips: multiFillPayslips ? 1 : 0,
      };
      // The model stores 2 decimal places — never let a long average or a
      // pasted figure reach DRF as 19856.145000 and fail the whole batch.
      TEMPLATE_FIELDS.forEach(([key]) => {
        payload[key] = Math.round((Number(row[key]) || 0) * 100) / 100;
      });
      try {
        await payrollApi.salaryStructures.create(payload);
        done.add(row.employee);
      } catch (err: any) {
        const d = err?.response?.data;
        const msg = d?.detail || d?.employee?.[0] || d?.non_field_errors?.[0]
          || String(Object.values(d || {})[0] || 'failed');
        failed.push(`${row.name} (${msg})`);
      }
    }
    setRefreshToken(n => n + 1);
    setMultiBusy(false);
    if (failed.length) {
      // A retry must not duplicate anyone who saved before the first failure.
      setMultiRows(prev => prev.filter(r => !done.has(r.employee)));
      toast.error(`${done.size} created, ${failed.length} failed — ${failed.join('; ')}`);
      return;
    }
    setMultiOpen(false);
    toast.success(`Created ${done.size} package${done.size === 1 ? '' : 's'} 🎉`);
  };

  const openFill = () => {
    setFillForm({
      ...EMPTY_TEMPLATE,
      ...(rows.length ? templateFromRows : {}),
      effective_from: session?.start_date || '',
      effective_from_bs: session?.start_date_bs
        || (session?.start_date ? adToBs(session.start_date) : ''),
    });
    // Nobody is pre-ticked: an average is a starting point, not an agreement.
    setPicked([]);
    setFillOpen(true);
  };

  const openRollover = () => {
    const from = sessionId || currentYear?.id || 0;
    setRollFrom(from);
    setRollTo(allYears.find(y => y.id !== from)?.id || 0);
    setRollPct('');
    setRollOverwrite(false);
    setRollOpen(true);
  };

  const submitRollover = async () => {
    if (!rollFrom || !rollTo) return toast.error('Pick both sessions 👀');
    if (rollFrom === rollTo) return toast.error('Pick two different sessions 👀');
    setRollBusy(true);
    try {
      const res = await payrollApi.salaryStructures.rollOver({
        from_academic_year: rollFrom,
        to_academic_year: rollTo,
        ...(rollPct.trim() && Number(rollPct) !== 0
          ? { basic_increment_percent: Number(rollPct) } : {}),
        ...(rollOverwrite ? { overwrite: true } : {}),
      });
      toast.success(res.data.detail);
      setRollOpen(false);
      setRefreshToken(n => n + 1);
    } catch (err: any) {
      const d = err?.response?.data;
      toast.error(d?.academic_year?.[0] || d?.to_academic_year?.[0] || d?.detail || 'Roll over failed');
    } finally { setRollBusy(false); }
  };

  const fillGross = Number(fillForm.basic_salary || 0)
    + Number(fillForm.house_rent || 0) + Number(fillForm.dearness_allowance || 0)
    + Number(fillForm.transport_allowance || 0) + Number(fillForm.medical_allowance || 0)
    + Number(fillForm.education_allowance || 0)
    + (Number(fillForm.basic_salary || 0) * Number(fillForm.bonus_percent || 0) / 100);
  const fillDed = Number(fillForm.basic_salary || 0) * (
    Number(fillForm.pf_deduct_percent || 0) + Number(fillForm.ssf_deduct_percent || 0)
    + Number(fillForm.cit_deduct_percent || 0) + Number(fillForm.tax_deduct_percent || 0)) / 100;

  const submitFill = async () => {
    if (!sessionId) return toast.error('No session is selected 👀');
    if (!picked.length) return toast.error('Pick at least one staff member 👀');
    if (!Number(fillForm.basic_salary)) return toast.error('Enter the basic salary 👀');
    setFillBusy(true);
    try {
      const payload: Record<string, any> & { basic_salary: number } = {
        academic_year: sessionId,
        basic_salary: Number(fillForm.basic_salary),
        effective_from: fillForm.effective_from || session?.start_date,
      };
      TEMPLATE_FIELDS.forEach(([key]) => {
        if (key !== 'basic_salary') payload[key] = Number(fillForm[key] || 0);
      });
      // Omitting employee_ids means "everyone still missing", which is the
      // common case and keeps the request small.
      if (picked.length !== missing.length) payload.employee_ids = picked;
      const res = await payrollApi.salaryStructures.createMissing(payload as any);
      toast.success(res.data.detail);
      setFillOpen(false);
      setRefreshToken(n => n + 1);
    } catch (err: any) {
      const d = err?.response?.data;
      toast.error(d?.basic_salary?.[0] || d?.academic_year?.[0] || d?.detail || 'Could not create the packages');
    } finally { setFillBusy(false); }
  };

  const config = {
    ...salarySetupConfig,
    // The primary Add button opens the batch form instead of the one-teacher
    // generic modal. Selecting a single teacher still works there.
    addLabel: 'Add Salary Setup',
    onAdd: openMulti,
    // Extra toolbar buttons: only this page supplies them, so every other
    // generic CRUD page keeps its original toolbar.
    toolbarExtra: (
      <>
        {missing.length > 0 && (
          <button type="button" onClick={openFill} className={toolBtn}
            title={`${missing.length} active staff have no package in ${session?.name || 'this session'}`}>
            ✨ Fill {missing.length} missing
          </button>
        )}
        <button type="button" onClick={openRollover} className={toolBtn}
          title="Copy this session's packages into another session">
          📦 New session / Roll over
        </button>
      </>
    ),
    selectable: true,
    bulkDelete: async (ids: number[]) => {
      await payrollApi.salaryStructures.bulkDelete(ids);
    },
    bulkLabel: 'salary packages',
    refreshToken,
    onData: (next: any[]) => setRows(next as SalaryStructure[]),
    onFilterChange: (next: Record<string, any>) => setFilters(next),
  };

  return (
    <>
      <GenericCRUDPage config={config} />

      {rollOpen && (
        <Modal title="New session?" emoji="📦" onClose={() => setRollOpen(false)}
          subtitle="Carry this session's pay packages into another session"
          footer={<ModalFooter onCancel={() => setRollOpen(false)} onSubmit={submitRollover}
            saving={rollBusy} submitLabel="Copy packages" />}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label>
              <span className={labelCls}>Copy from session</span>
              <select className={inputCls} value={rollFrom}
                onChange={e => {
                  const v = Number(e.target.value);
                  setRollFrom(v);
                  if (v === rollTo) setRollTo(0);
                }}>
                {allYears.map(y => <option key={y.id} value={y.id}>{y.name}</option>)}
              </select>
            </label>
            <label>
              <span className={labelCls}>Copy into session</span>
              <select className={inputCls} value={rollTo}
                onChange={e => setRollTo(Number(e.target.value))}>
                <option value={0}>— pick a session —</option>
                {allYears.filter(y => y.id !== rollFrom).map(y => (
                  <option key={y.id} value={y.id}>{y.name}</option>
                ))}
              </select>
            </label>
          </div>
          <label className="mt-3 block">
            <span className={labelCls}>Increase basic by (%)</span>
            <input type="number" min="0" max="100" step="0.01" className={inputCls}
              value={rollPct} onChange={e => setRollPct(e.target.value)}
              placeholder="Leave empty to keep the same figures" />
          </label>
          <label className="mt-3 flex items-center gap-2 text-xs font-bold text-slate-600">
            <input type="checkbox" className="accent-rose-500" checked={rollOverwrite}
              onChange={e => setRollOverwrite(e.target.checked)} />
            Overwrite packages already in the target session
          </label>
          <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-500">
            Only active packages are copied. Staff who already have a package in the target are
            skipped unless you tick overwrite. Payslips are not generated here — use Generate Salary.
          </p>
        </Modal>
      )}

      {multiOpen && (
        <Modal title="Add Salary Setup" emoji="💼" size="xl" bodyClassName="p-5"
          onClose={() => setMultiOpen(false)}
          subtitle={`${multiRows.length} teacher${multiRows.length === 1 ? '' : 's'} selected · ${multiSession?.name || 'no session'}`}
          footer={<ModalFooter onCancel={() => setMultiOpen(false)} onSubmit={submitMulti}
            saving={multiBusy}
            submitLabel={`Create ${multiRows.length} package${multiRows.length === 1 ? '' : 's'}`} />}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label>
              <span className={labelCls}>Session</span>
              <select className={inputCls} value={multiYear}
                onChange={e => {
                  const id = Number(e.target.value);
                  const y = allYears.find(x => x.id === id);
                  setMultiYear(id);
                  // Effective date follows the chosen session, not the one the
                  // table happens to be filtered by.
                  setMultiDate({
                    ad: y?.start_date || '',
                    bs: y?.start_date_bs || (y?.start_date ? adToBs(y.start_date) : ''),
                  });
                  setMultiRows([]);
                }}>
                <option value={0}>— pick a session —</option>
                {allYears.map(y => <option key={y.id} value={y.id}>{y.name}</option>)}
              </select>
            </label>
            <label>
              <span className={labelCls}>Effective From</span>
              <NepaliDateField value={multiDate.bs || ''}
                onChange={bs => setMultiDate(prev => ({ ...prev, bs }))}
                onAdChange={ad => setMultiDate(prev => ({ ...prev, ad }))} />
            </label>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-extrabold text-slate-700">Teachers to set up</p>
              <p className="text-[11px] text-slate-500">
                {candidates.length} available · {alreadyCount} already have a package here
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={!candidates.length}
                onClick={() => setMultiRows(candidates.map(makeRow))}
                className="rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-[11px] font-extrabold text-rose-600 hover:bg-rose-100 disabled:opacity-40">
                Select all ({candidates.length})
              </button>
              <button type="button" disabled={!multiRows.length}
                onClick={() => setMultiRows(prev => prev.map(r => ({ ...r, ...templateFromRows })))}
                className="rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-[11px] font-extrabold text-sky-600 hover:bg-sky-100 disabled:opacity-40">
                Use averages
              </button>
              <button type="button" disabled={!multiRows.length} onClick={() => setMultiRows([])}
                className="rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-extrabold text-slate-500 hover:bg-slate-50 disabled:opacity-40">
                Clear
              </button>
            </div>
          </div>
          <input type="search" value={multiSearch}
            onChange={e => setMultiSearch(e.target.value)}
            placeholder="Search teacher or code…" className={`${inputCls} mt-2`} />
          <div className="mt-2 max-h-40 overflow-y-auto rounded-2xl border border-slate-200">
            {candidates.length ? candidates.map(e => {
              const selected = multiRows.some(r => r.employee === e.id);
              return (
                <label key={e.id}
                  className="flex items-center gap-2 border-b border-slate-100 px-3 py-2 text-xs last:border-b-0 hover:bg-rose-50/40">
                  <input type="checkbox" className="accent-rose-500" checked={selected}
                    onChange={() => setMultiRows(prev => selected
                      ? prev.filter(r => r.employee !== e.id)
                      : [...prev, makeRow(e)])} />
                  <span className="font-bold text-slate-700">
                    {e.full_name || `${e.first_name} ${e.last_name}`}
                  </span>
                  <span className="ml-auto font-mono text-[10px] text-slate-400">{e.employee_code}</span>
                </label>
              );
            }) : (
              <p className="px-3 py-5 text-center text-xs text-slate-500">
                Everyone in this session is already set up. Pick another session above or use Edit on the table.
              </p>
            )}
          </div>

          <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200">
            <table className="cute-table w-full min-w-[1100px] border-collapse text-[11px]"><caption className="cute-caption">📋 Salary Setup</caption>
              <thead className="bg-slate-50 text-[10px] font-extrabold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="sticky left-0 z-10 min-w-[150px] bg-slate-50 px-2 py-2 text-left">Teacher</th>
                  {TEMPLATE_FIELDS.map(([key, label]) => (
                    <th key={key} className="px-1.5 py-2 text-right">{label}</th>
                  ))}
                  <th className="px-2 py-2 text-right">Net / person</th>
                </tr>
              </thead>
              <tbody>
                {multiRows.length === 0 ? (
                  <tr>
                    <td colSpan={TEMPLATE_FIELDS.length + 2}
                      className="px-3 py-6 text-center text-slate-500">
                      Pick teachers above — each one gets an editable row.
                    </td>
                  </tr>
                ) : multiRows.map(row => {
                  const preview = rowPreview(row);
                  return (
                    <tr key={row.employee} className="border-t border-slate-100">
                      <td className="sticky left-0 z-10 bg-white px-2 py-1.5">
                        <span className="block font-bold text-slate-700">{row.name}</span>
                        <span className="font-mono text-[10px] text-slate-400">{row.code}</span>
                      </td>
                      {TEMPLATE_FIELDS.map(([key]) => (
                        <td key={key} className="px-1 py-1">
                          <input type="number" min="0"
                            max={key.includes('percent') ? 100 : undefined} step="0.01"
                            aria-label={`${row.name} ${key}`}
                            className={`${inputCls} w-20 px-1.5 py-1 text-right`}
                            value={row[key] ?? 0}
                            onChange={e => setMultiRows(prev => prev.map(r => r.employee === row.employee
                              ? { ...r, [key]: Number(e.target.value) } : r))} />
                        </td>
                      ))}
                      <td className="whitespace-nowrap px-2 py-1 text-right font-mono font-bold text-emerald-700">
                        {money(preview.net)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <label className="mt-3 flex items-center gap-2 text-xs font-bold text-slate-600">
            <input type="checkbox" className="accent-rose-500" checked={multiFillPayslips}
              onChange={e => setMultiFillPayslips(e.target.checked)} />
            Generate payslips for the new packages
          </label>
          <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
            Each teacher keeps their own figures. Gross, deductions and net are calculated by the
            server; teachers who already have a package in the chosen session are never overwritten.
          </p>
        </Modal>
      )}

      {fillOpen && (
        <Modal title="Fill missing packages" emoji="✨" size="xl" onClose={() => setFillOpen(false)}
          subtitle={`${session?.name || 'This session'} · ${missing.length} staff still need a package`}
          footer={<ModalFooter onCancel={() => setFillOpen(false)} onSubmit={submitFill}
            saving={fillBusy} submitLabel={`Create ${picked.length} package${picked.length === 1 ? '' : 's'}`} />}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {TEMPLATE_FIELDS.map(([key, label]) => (
              <label key={key}>
                <span className={labelCls}>{label}</span>
                <input type="number" min="0" step="0.01" className={inputCls}
                  value={fillForm[key] ?? 0}
                  onChange={e => setFillForm(prev => ({ ...prev, [key]: Number(e.target.value) }))} />
              </label>
            ))}
            <label>
              <span className={labelCls}>Effective From</span>
              <NepaliDateField value={fillForm.effective_from_bs || ''}
                onChange={bs => setFillForm(prev => ({ ...prev, effective_from_bs: bs }))}
                onAdChange={ad => setFillForm(prev => ({ ...prev, effective_from: ad }))} />
            </label>
          </div>

          <div className="mt-4 flex items-center justify-between gap-2">
            <p className="text-xs font-extrabold text-slate-600">Staff to set up</p>
            <button type="button" onClick={() => setPicked(picked.length === missing.length
              ? [] : missing.map(e => e.id))}
              className="rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-[11px] font-extrabold text-rose-600 hover:bg-rose-100">
              {picked.length === missing.length ? 'Uncheck all' : 'Select all'}
            </button>
          </div>
          <div className="mt-2 max-h-48 overflow-y-auto rounded-2xl border border-slate-200">
            {missing.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-slate-500">
                Everyone already has a package in this session.
              </p>
            ) : missing.map(e => (
              <label key={e.id}
                className="flex items-center gap-2 border-b border-slate-100 px-3 py-2 text-xs last:border-b-0 hover:bg-rose-50/40">
                <input type="checkbox" className="accent-rose-500" checked={picked.includes(e.id)}
                  onChange={() => setPicked(prev => prev.includes(e.id)
                    ? prev.filter(id => id !== e.id) : [...prev, e.id])} />
                <span className="font-bold text-slate-700">
                  {e.full_name || `${e.first_name} ${e.last_name}`}
                </span>
                <span className="ml-auto font-mono text-[10px] text-slate-400">{e.employee_code}</span>
              </label>
            ))}
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2 rounded-2xl bg-gradient-to-r from-sky-50 to-indigo-50 p-3">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-wide text-slate-500">Gross / person</p>
              <p className="font-mono text-xs font-extrabold text-sky-700">{money(fillGross)}</p>
            </div>
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-wide text-slate-500">Deductions</p>
              <p className="font-mono text-xs font-extrabold text-rose-600">{money(fillDed)}</p>
            </div>
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-wide text-slate-500">Net / person</p>
              <p className="font-mono text-xs font-extrabold text-emerald-700">{money(fillGross - fillDed)}</p>
            </div>
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            Nobody already set up is overwritten. Payslips are generated for the new packages unless
            the server blocks them, so the staff member is not skipped at payroll time.
          </p>
        </Modal>
      )}
    </>
  );
}
