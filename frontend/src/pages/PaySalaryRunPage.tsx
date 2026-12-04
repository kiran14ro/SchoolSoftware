import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { payrollApi, schoolSetup } from '../api';
import type {
  OutstandingCell, OutstandingReport, OutstandingRow,
  PaySalaryResult, PaymentMode, SchoolProfile,
} from '../types';
import NepaliDateField from '../components/NepaliDateField';
import TeacherLedgerModal from '../components/TeacherLedgerModal';
import { adToBs, getTodayAd, getTodayBs, getBsYearMonth, bsYearOptions } from '../utils/nepaliDate';
import { printPayslips } from '../utils/printPayslip';
import { THEMES, Theme, LoadingState, Field, themeInputCls } from '../components/CuteUI';
import { chalkBtn, chalkBtnSolid, chalkInp as inp, ChalkCard, ChalkTitle } from '../components/ChalkUI';

const theme: Theme = THEMES.sky;

const MONTHS = [
  { value: 1, label: 'Jan', bs: 'Baisakh' }, { value: 2, label: 'Feb', bs: 'Jestha' },
  { value: 3, label: 'Mar', bs: 'Ashad' }, { value: 4, label: 'Apr', bs: 'Shrawan' },
  { value: 5, label: 'May', bs: 'Bhadra' }, { value: 6, label: 'Jun', bs: 'Ashwin' },
  { value: 7, label: 'Jul', bs: 'Kartik' }, { value: 8, label: 'Aug', bs: 'Mangsir' },
  { value: 9, label: 'Sep', bs: 'Poush' }, { value: 10, label: 'Oct', bs: 'Magh' },
  { value: 11, label: 'Nov', bs: 'Falgun' }, { value: 12, label: 'Dec', bs: 'Chaitra' },
];
const monthBs = (m: number) => MONTHS.find(x => x.value === Number(m))?.bs || String(m);

const MODES: { value: PaymentMode; label: string; emoji: string }[] = [
  { value: 'cash', label: 'Cash', emoji: '💵' },
  { value: 'cheque', label: 'Cheque', emoji: '📄' },
  { value: 'bank_transfer', label: 'Bank', emoji: '🏦' },
  { value: 'mobile_wallet', label: 'Wallet', emoji: '📱' },
  { value: 'other', label: 'Other', emoji: '🧾' },
];

const npr = (v: unknown) => `Rs. ${Math.round(Number(v || 0)).toLocaleString()}`;

/**
 * Bulk salary payment, as a staff-by-month grid.
 *
 * Salary in a school is rarely one month at a time - a teacher can be owed
 * three months while another is owed none. So the grid shows every month at
 * once and the accountant ticks the individual cells to settle, exactly like
 * the batch table in a printed payroll register.
 *
 * The important part is what happens underneath: one click becomes a
 * `PaymentBatch` holding the run as a whole, plus one `PaymentTransaction` per
 * ticked cell. The books get a single tidy entry, the ledger keeps the
 * per-teacher, per-month record, and a month already paid is refused by the
 * server rather than merely greyed out in the browser.
 */
export default function PaySalaryRunPage() {
  const navigate = useNavigate();
  // Salary runs on the BS calendar - Baisakh..Chaitra - so the year and the
  // "which month has happened yet" test both come from the Nepali date, not
  // from the Gregorian one.
  const { month: bsMonth, year: bsYear } = getBsYearMonth();
  const [year, setYear] = useState(bsYear);

  const [report, setReport] = useState<OutstandingReport | null>(null);
  // Kept in sync with `report` so a reload can be read back immediately - the
  // payslip ids of a freshly generated month are needed the moment the
  // generation request resolves, before React has re-rendered.
  const reportRef = useRef<OutstandingReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [dept, setDept] = useState('all');
  const [allowAdvance, setAllowAdvance] = useState(false);

  // Ticked payslip ids, keyed by staff-month so a per-cell tick is one click.
  const [picked, setPicked] = useState<number[]>([]);

  /**
   * Ticked months that have no payslip yet, keyed "employeeId-month".
   *
   * The payment endpoint only accepts payslip ids, so a ⌛ cell cannot be sent
   * as-is. Remembering the intent here and generating the slips at submit time
   * is what lets an un-generated month be ticked like any other cell instead of
   * sending the accountant off to run payroll separately first.
   */
  const [pendingNotrun, setPendingNotrun] = useState<string[]>([]);

  // Membership tests, not lists. Every cell asks whether its month is ticked,
  // so the grid asked a growing linear list a few hundred times per render and
  // the scan got slower with every tick — exactly when the accountant is
  // working fastest. `picked`/`pendingNotrun` stay arrays (order matters when
  // sending ids, and the setters below are written against them); these are the
  // same contents, indexed.
  const pickedSet = useMemo(() => new Set(picked), [picked]);
  const pendingSet = useMemo(() => new Set(pendingNotrun), [pendingNotrun]);

  // Someone the accountant clicked a ⌛ cell on, so payroll can be run for the
  // months that slipped past without a payslip ever being generated.
  const [generateFor, setGenerateFor] = useState<{
    employee_id: number; name: string; months: number[];
  } | null>(null);

  const [mode, setMode] = useState<PaymentMode>('bank_transfer');
  const [dateBs, setDateBs] = useState(getTodayBs());
  const [dateAd, setDateAd] = useState(getTodayAd());
  const [txn, setTxn] = useState('');
  const [remarks, setRemarks] = useState('');
  const [busy, setBusy] = useState(false);
  const [reprinting, setReprinting] = useState(false);
  const [result, setResult] = useState<PaySalaryResult | null>(null);
  const [showPay, setShowPay] = useState(false);
  const [ledgerFor, setLedgerFor] = useState<number | null>(null);
  // Letterhead for the printed payslips. Fetched lazily on the first payment
  // rather than on mount, because most visits to this page never print anything
  // and the profile is not needed to draw the grid.
  const schoolRef = useRef<SchoolProfile | null>(null);

  const load = useCallback(async (y: number, adv: boolean) => {
    setLoading(true);
    try {
      const r = await payrollApi.outstanding(y, undefined, { allowAdvance: adv });
      reportRef.current = r.data;
      setReport(r.data);
      return r.data;
    } catch {
      reportRef.current = null;
      setReport(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { setPicked([]); setResult(null); load(year, allowAdvance); }, [year, allowAdvance, load]);

  const months = report?.months || [];

  const departments = useMemo(() => {
    const s = new Set<string>();
    (report?.rows || []).forEach(r => { if (r.department) s.add(r.department); });
    return ['all', ...[...s].sort()];
  }, [report]);

  const rows = useMemo(() => {
    let out = report?.rows || [];
    if (dept !== 'all') out = out.filter(r => r.department === dept);
    const q = search.trim().toLowerCase();
    if (q) out = out.filter(r =>
      r.name.toLowerCase().includes(q) ||
      r.employee_code.toLowerCase().includes(q) ||
      r.department.toLowerCase().includes(q));
    return out;
  }, [report, dept, search]);

  /* ------------------------------------------------------------------
     Months open one by one, per teacher.

     Paying a backlog month by month only makes sense in order - a school
     releases Baisakh for everyone, then Jestha, and so on - but the grid used to
     let any month be ticked at any time, so a run could go to the bank with
     somebody's Jestha in it and their Baisakh nowhere.

     Each teacher walks forward on their own:
       - their first month that still needs doing is always open, which is how
         somebody whose Baisakh-Shrawan are long settled gets to Ashwin without
         walking back over the paid ones;
       - the month after that opens only once the one before it is ticked.

     Deliberately not shared across the grid - ticking one person's Baisakh has
     nothing to say about anybody else's, and a school paying in order usually
     means paying in order *for that person*.
  ------------------------------------------------------------------ */

  /** A cell the user can act on: a real due slip, or a month payroll never ran. */
  const isActionable = (c?: OutstandingCell | null) =>
    !!c && (c.state === 'due' || c.state === 'notrun');

  /** A ticked cell, whichever of the two kinds it is. */
  const isTicked = (r: OutstandingRow, m: number) => {
    const c = r.cells[String(m)];
    if (!isActionable(c)) return false;
    return c!.state === 'notrun'
      ? pendingSet.has(`${r.employee_id}-${m}`)
      : !!c!.payslip_id && pickedSet.has(c!.payslip_id);
  };

  /**
   * The months this teacher may tick right now.
   *
   * Ordered list of the months they are actually owed; the first is always open,
   * and each later one waits on the one before it. Months already paid or taken
   * by an advance are dropped from the list rather than blocking it, so a gap in
   * the grid never becomes a wall.
   */
  const openMonths = useMemo(() => {
    const out = new Map<number, Set<number>>();
    rows.forEach(r => {
      const owed = months.filter(m => isActionable(r.cells[String(m)]));
      const open = new Set<number>();
      owed.forEach((m, i) => {
        if (i === 0 || isTicked(r, owed[i - 1])) open.add(m);
      });
      out.set(r.employee_id, open);
    });
    return out;
  }, [rows, months, pickedSet, pendingSet]);

  /** Can this teacher tick this month yet? */
  const isOpen = (r: OutstandingRow, m: number) => !!openMonths.get(r.employee_id)?.has(m);

  /** A month column nobody can act on yet, so its header should read as shut. */
  const columnOpen = useMemo(() => {
    const out = new Map<number, boolean>();
    months.forEach(m => {
      out.set(m, rows.some(r => isOpen(r, m)));
    });
    return out;
  }, [rows, months, openMonths]);

  /** True while any month further along is still shut. */
  const hasLockedMonths = useMemo(
    () => months.some(m => !columnOpen.get(m)),
    [months, columnOpen],
  );

  const cellPick = (c: OutstandingCell | undefined) => {
    if (!c || c.state !== 'due' || !c.payslip_id) return;
    const id = c.payslip_id;
    setPicked(p => (pickedSet.has(id) ? p.filter(x => x !== id) : [...p, id]));
  };

  /** Tick a month that has no payslip yet - remembered until submit. */
  const togglePending = (employeeId: number, month: number) => {
    const k = `${employeeId}-${month}`;
    setPendingNotrun(p => (pendingSet.has(k) ? p.filter(x => x !== k) : [...p, k]));
  };

  /**
   * Row-level: pay everything this teacher is owed, or clear the row.
   *
   * Covers ticked ⌛ months as well as existing slips, so a row checkbox means
   * "everything outstanding for this person" rather than only the parts that
   * happen to have been generated already.
   *
   * Only reaches as far as the grid is currently open. A row that ticked all six
   * months at once would jump the frontier by months in a single click, which is
   * the exact thing the in-order rule exists to stop.
   */
  const toggleRow = (r: OutstandingRow) => {
    const ids: number[] = [];
    const pks: string[] = [];
    months.forEach(m => {
      const c = r.cells[String(m)];
      if (!isActionable(c) || !isOpen(r, m)) return;
      if (c!.state === 'due' && c.payslip_id) ids.push(c.payslip_id);
      else if (c!.state === 'notrun') pks.push(`${r.employee_id}-${m}`);
    });
    const allOn = ids.length + pks.length > 0
      && ids.every(id => pickedSet.has(id))
      && pks.every(k => pendingSet.has(k));
    setPicked(p => allOn ? p.filter(id => !ids.includes(id)) : [...new Set([...p, ...ids])]);
    setPendingNotrun(p => allOn ? p.filter(k => !pks.includes(k)) : [...new Set([...p, ...pks])]);
  };

  /** Column-level: pay one month for everybody it is open for. */
  const toggleMonth = (m: number) => {
    const ids: number[] = [];
    const pks: string[] = [];
    (report?.rows || []).forEach(r => {
      if (!isOpen(r, m)) return;
      const c = r.cells[String(m)];
      if (c?.state === 'due' && c.payslip_id) ids.push(c.payslip_id);
      else if (c?.state === 'notrun') pks.push(`${r.employee_id}-${m}`);
    });
    if (!ids.length && !pks.length) return toast.error(`${monthBs(m)} अहिले कसैलाई खुल्लो छैन 🔒`);
    const allOn = ids.length + pks.length > 0
      && ids.every(id => pickedSet.has(id))
      && pks.every(k => pendingSet.has(k));
    setPicked(p => allOn ? p.filter(id => !ids.includes(id)) : [...new Set([...p, ...ids])]);
    setPendingNotrun(p => allOn ? p.filter(k => !pks.includes(k)) : [...new Set([...p, ...pks])]);
  };

  const grand = useMemo(() => {
    let total = 0;
    const perMonth: Record<number, number> = {};
    const byEmployee: Record<number, number> = {};
    const picks = new Set(picked);
    const pendings = new Set(pendingNotrun);
    (report?.rows || []).forEach(r => {
      months.forEach(m => {
        const c = r.cells[String(m)];
        if (c?.state === 'due' && c.payslip_id && picks.has(c.payslip_id)) {
          total += Number(c.net || 0);
          perMonth[m] = (perMonth[m] || 0) + Number(c.net || 0);
          byEmployee[r.employee_id] = (byEmployee[r.employee_id] || 0) + Number(c.net || 0);
        } else if (c?.state === 'notrun' && pendings.has(`${r.employee_id}-${m}`)) {
          // A ticked ⌛ month counts toward the total straight away - the slip
          // is generated at submit time, so delaying the amount would make the
          // figure jump around as the accountant ticks.
          total += Number(c.net || 0);
          perMonth[m] = (perMonth[m] || 0) + Number(c.net || 0);
          byEmployee[r.employee_id] = (byEmployee[r.employee_id] || 0) + Number(c.net || 0);
        }
      });
    });
    return { total, perMonth, byEmployee };
  }, [report, months, picked, pendingNotrun]);

  /** How many ticked items will be sent - existing slips plus pending months. */
  const pickedCount = picked.length + pendingNotrun.length;

  /**
   * Months that have already happened but were never run through payroll. The
   * grid has to account for these, otherwise the Total column quietly reports
   * a third of what the school actually owes for the year.
   */
  const { colNotrun, totals } = useMemo(() => {
    const perMonth: Record<number, number> = {};
    let notrun = 0, due = 0, paid = 0, advance = 0;
    (report?.rows || []).forEach(r => {
      due += Number(r.due_total) || 0;
      paid += Number(r.paid_total) || 0;
      advance += Number(r.advance_total) || 0;
      notrun += Number(r.notrun_total) || 0;
      months.forEach(m => {
        const c = r.cells[String(m)];
        if (c?.state === 'notrun') perMonth[m] = (perMonth[m] || 0) + (Number(c.net) || 0);
      });
    });
    return { colNotrun: perMonth, totals: { notrun, due, paid, advance } };
  }, [report, months]);

  const pickedStaff = Object.keys(grand.byEmployee).length;

  /** Every due payslip id currently in view, after the search/department filter. */
  const allDueIds = useMemo(() => {
    const ids: number[] = [];
    rows.forEach(r => months.forEach(m => {
      const c = r.cells[String(m)];
      if (c?.state === 'due' && c.payslip_id) ids.push(c.payslip_id);
    }));
    return ids;
  }, [rows, months]);

  const allPicked = allDueIds.length > 0 && allDueIds.every(id => pickedSet.has(id));

  /** Every ⌛ month currently in view, as "employeeId-month" keys. */
  const allNotrunKeys = useMemo(() => {
    const keys: string[] = [];
    rows.forEach(r => months.forEach(m => {
      if (r.cells[String(m)]?.state === 'notrun') keys.push(`${r.employee_id}-${m}`);
    }));
    return keys;
  }, [rows, months]);

  /** Run payroll for the months a person is owed but nothing was generated. */
  const runMissing = async () => {
    if (!generateFor) return;
    setBusy(true);
    try {
      const r = await payrollApi.generate(year, generateFor.months, false, [generateFor.employee_id]);
      const d = r.data as any;
      toast.success(
        `${generateFor.name} — ${d.created_count} month(s) generated`
        + (d.skipped?.length ? `, ${d.skipped.length} already had payslips` : ''),
      );
      setGenerateFor(null);
      await load(year, allowAdvance);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Payroll run failed');
    } finally { setBusy(false); }
  };

  /**
   * Tick every month anybody is owed, in order.
   *
   * "In order" is real, not decoration: each row is walked month by month and a
   * later month is only taken once the month before it is in the list, exactly as
   * the one-by-one rule would have allowed. So the frontier and the result can
   * never disagree.
   *
   * Compare by membership, not by length: a search or department filter means
   * `ids` can be shorter than what is already ticked, so a length check would
   * clear the wrong thing or refuse to clear anything at all.
   */
  const pickAllDue = () => {
    if (!allDueIds.length && !allNotrunKeys.length) return toast.error('Nothing is due to tick 👀');
    const allOn = allDueIds.every(id => pickedSet.has(id))
      && allNotrunKeys.every(k => pendingSet.has(k));

    if (allOn) {
      setPicked(p => p.filter(id => !allDueIds.includes(id)));
      setPendingNotrun(p => p.filter(k => !allNotrunKeys.includes(k)));
      return;
    }

    const due: number[] = [];
    const pend: string[] = [];
    const nowTicked = new Set<string>();

    rows.forEach(r => {
      const owed = months.filter(m => isActionable(r.cells[String(m)]));
      owed.forEach((m, i) => {
        // First owed month is the entry point; after that the month before has
        // to be settled already or have just been added by this same pass.
        if (i > 0 && !isTicked(r, owed[i - 1]) && !nowTicked.has(`${r.employee_id}-${owed[i - 1]}`)) return;
        const c = r.cells[String(m)];
        if (c?.state === 'due' && c.payslip_id) due.push(c.payslip_id);
        else if (c?.state === 'notrun') pend.push(`${r.employee_id}-${m}`);
        nowTicked.add(`${r.employee_id}-${m}`);
      });
    });
    setPicked(p => [...new Set([...p, ...due])]);
    setPendingNotrun(p => [...new Set([...p, ...pend])]);
  };

  /**
   * Turn every ticked ⌛ month into a real payslip, so the whole tick list can
   * go to the payment endpoint in one request.
   *
   * Grouped per employee rather than per month because `generate` takes a
   * person plus a month list, and each person is paid from their own structure.
   * A slip that already exists comes back as `skipped` - the matching entry from
   * the reload is picked up by id instead, so re-ticking a month that turns out
   * to be generated already still gets paid rather than dropped.
   */
  const materializePending = async () => {
    const byEmp = new Map<number, number[]>();
    (report?.rows || []).forEach(r => {
      months.forEach(m => {
        if (r.cells[String(m)]?.state === 'notrun' && pendingNotrun.includes(`${r.employee_id}-${m}`)) {
          const list = byEmp.get(r.employee_id) || [];
          list.push(m);
          byEmp.set(r.employee_id, list);
        }
      });
    });
    if (!byEmp.size) return { ids: [...picked], failed: 0 };

    let created = 0, failed = 0;
    for (const [empId, ms] of byEmp) {
      try {
        const r = await payrollApi.generate(year, ms, false, [empId]);
        created += (r.data as any).created_count || 0;
      } catch {
        failed += 1;
      }
    }

    // Reload so the freshly created slips appear as ordinary `due` cells, then
    // collect their ids by matching the employee and month we asked for.
    await load(year, allowAdvance);
    const wanted = new Map<string, number>();
    byEmp.forEach((ms, empId) => ms.forEach(m => wanted.set(`${empId}-${m}`, 0)));
    (reportRef.current?.rows || []).forEach(r => {
      months.forEach(m => {
        const c = r.cells[String(m)];
        if (c?.payslip_id && wanted.has(`${r.employee_id}-${m}`)) {
          wanted.set(`${r.employee_id}-${m}`, c.payslip_id!);
        }
      });
    });
    const fresh = [...wanted.values()].filter(id => id > 0);
    return { ids: [...new Set([...picked, ...fresh])], failed, created };
  };

  /**
   * Claim the print window while the click is still the current gesture.
   *
   * A browser only lets `window.open` through on the turn of a user gesture. The
   * payment POST plus the payslip fetch is several seconds of `await`, and a
   * popup opened after that is blocked - which is why the fee receipt prints and
   * the payslip used not to. Opening an empty window up front and filling it when
   * the figures land is the fix; a fee receipt never needed it because it already
   * had every number in hand.
   */
  const claimPrintWindow = () => {
    const w = window.open('', '_blank', 'width=950,height=850');
    if (!w) return null;
    w.document.write(`<!doctype html><html><head><title>Salary Slips</title>
      <style>body{font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;
      height:100vh;margin:0;background:#fffdf7;color:#64748b;font-size:13px}</style></head>
      <body>Preparing your payslips…</body></html>`);
    w.document.close();
    return w;
  };

  /**
   * Fetch the full payslip figures for a run and hand them to the printer.
   *
   * The payment response only carries payslip ids and net amounts - enough for
   * the banner, not enough for a payslip, because the earnings breakdown lives
   * on the slips themselves. One request per run, then every month prints from
   * it. The school profile is cached in a ref so a second run in the same
   * session does not ask for the letterhead again.
   */
  const printRunSlips = async (batchId: number, fromReprint = false, claimed?: Window | null) => {
    if (fromReprint) setReprinting(true);
    try {
      const [slipsRes, schoolRes] = await Promise.allSettled([
        payrollApi.paymentBatches.slips(batchId),
        schoolRef.current
          ? Promise.resolve({ data: schoolRef.current })
          : schoolSetup.getProfile(),
      ]);

      const school = schoolRes.status === 'fulfilled' ? schoolRes.value.data : null;
      if (school) schoolRef.current = school;

      if (slipsRes.status === 'rejected') {
        // Do not leave an empty window hanging with "Preparing…" on it.
        if (claimed && !claimed.closed) claimed.close();
        toast.error('Payslip print garna sakeu — payment cha taira cha, /payroll/batches bata feri print garun.');
        return;
      }
      const printed = printPayslips(slipsRes.value.data, school ? {
        name: school.name,
        address: school.address,
        phone: school.phone,
        email: school.email,
        logo: (school as any).logo,
        accountant_signature: (school as any).accountant_signature,
        accountant_name: (school as any).accountant_name,
      } : null, claimed);
      if (!printed) toast.error('Browser le print block garyo — popup allow garun, ma /payroll/batches bata print garna milcha.');
    } finally {
      if (fromReprint) setReprinting(false);
    }
  };

  const submit = async () => {
    if (!picked.length && !pendingNotrun.length) return toast.error('Tick the months you are paying 👀');
    setBusy(true);
    // Claimed here, on the click, before any await - see claimPrintWindow.
    const printWin = claimPrintWindow();
    let printed = false;
    try {
      // A ticked ⌛ month has no payslip id yet, so it has to be generated
      // before the payment call can accept it.
      const { ids, failed, created } = await materializePending();
      if (failed) toast.error(`${failed} staff ko payslip generate baina — tyo month chhada paid.`);
      if (!ids.length) {
        if (!failed) toast.error('Tick garayeko month ko payslip banaaina 👀');
        if (printWin && !printWin.closed) printWin.close();
        return;
      }
      const r = await payrollApi.paySalary({
        ids, payment_date: dateAd, payment_date_bs: dateBs, payment_mode: mode,
        ...(txn.trim() ? { transaction_id: txn.trim() } : {}),
        ...(remarks.trim() ? { remarks: remarks.trim() } : {}),
        ...(allowAdvance ? { allow_advance: true } : {}),
      });
      setResult(r.data);
      setPicked([]);
      setPendingNotrun([]);
      await load(year, allowAdvance);
      if (r.data.paid_count === 0) {
        toast.error(r.data.detail || 'Nothing was paid');
        if (printWin && !printWin.closed) printWin.close();
      } else {
        setShowPay(false);
        toast.success(
          `${r.data.batch_no} — ${r.data.paid_count} month(s) for ${r.data.employee_count} staff paid 💸`
          + (created ? ` (${created} payslip generate bhayeko)` : ''),
        );
        // The slips are what the teacher actually takes home, so they come out
        // of the printer straight away, the same way a fee receipt does.
        if (r.data.batch_id) {
          await printRunSlips(r.data.batch_id, false, printWin);
          printed = true;
        }
      }
    } catch (err: any) {
      if (printWin && !printWin.closed) printWin.close();
      const d = err?.response?.data;
      toast.error(d?.ids?.[0] || d?.payment_mode?.[0] || d?.payment_date?.[0] || d?.detail || 'Payment failed');
    } finally {
      // Nothing was paid, so nothing is coming to fill that window.
      if (!printed && printWin && !printWin.closed) printWin.close();
      setBusy(false);
    }
  };

  const totalDue = report?.total_due || 0;

  /** The six figures across the top, each on its own pastel of the chalk box. */
  const statCards = [
    { emoji: '⏳', label: 'Outstanding', value: loading ? '-' : npr(totalDue), hint: 'on a payslip',
      card: 'border-amber-200/80 bg-amber-50/80', ink: 'text-amber-600' },
    { emoji: '⌛', label: 'Never Run', value: loading ? '-' : npr(totals.notrun), hint: 'payroll skipped',
      card: 'border-slate-200 bg-slate-50/80', ink: 'text-slate-500' },
    { emoji: '📒', label: 'Year Liability', value: loading ? '-' : npr(totalDue + totals.notrun), hint: 'both together',
      card: 'border-sky-200/80 bg-sky-50/80', ink: 'text-sky-600' },
    { emoji: '✅', label: 'Already Paid', value: loading ? '-' : npr(report?.total_paid), hint: 'settled this year',
      card: 'border-emerald-200/80 bg-emerald-50/80', ink: 'text-emerald-600' },
    { emoji: '💵', label: 'Advance Out', value: loading ? '-' : npr(report?.total_advance), hint: 'to recover',
      card: 'border-violet-200/80 bg-violet-50/80', ink: 'text-violet-600' },
    { emoji: '💰', label: 'Paying Now', value: npr(grand.total),
      hint: pickedCount ? `${pickedStaff} staff` : 'tick the grid',
      card: 'border-rose-200/80 bg-rose-50/70', ink: 'text-rose-500' },
  ];

  return (
    <div className="chalk-canvas animate-fadeIn space-y-4 p-4 sm:p-6">

      {/* --------------------- chalk header --------------------- */}
      <div className="relative overflow-hidden rounded-[2rem] border border-white/80 bg-gradient-to-br from-sky-100/90 via-violet-100/90 to-rose-100/90 px-5 py-5 shadow-[0_18px_40px_-28px_rgba(139,92,246,0.95)] sm:px-6">
        <div className="absolute -top-16 -right-12 h-52 w-52 rounded-full bg-white/50 blur-2xl" />
        <div className="absolute -bottom-20 left-16 h-44 w-44 rounded-full bg-amber-100/70 blur-2xl" />
        <div className="absolute top-4 right-7 text-2xl opacity-60 animate-twinkle">✨</div>
        <div className="absolute bottom-3 right-28 text-lg opacity-50">💫</div>
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-[1.4rem] border border-white/90 bg-white/70 text-4xl shadow-[0_10px_24px_-14px_rgba(139,92,246,0.95)] backdrop-blur-sm">
              💸
            </div>
            <div className="min-w-0">
              <h1 className="font-heading text-2xl font-extrabold text-slate-700">
                Pay Salary <span className="text-base">🌸</span>
              </h1>
              <p className="mt-0.5 max-w-xl text-sm font-medium text-slate-500">
                Settle any number of staff-months in one run — a batch for the books, a record for each teacher
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-[1.4rem] border border-dashed border-white bg-white/70 px-4 py-2.5 backdrop-blur-sm">
            <span className="text-2xl">⏳</span>
            <div>
              <p className="font-heading text-xl font-extrabold leading-none text-violet-700">
                {loading ? '-' : rows.filter(r => Number(r.due_total) > 0).length}
              </p>
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Staff owed</p>
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap justify-end gap-2">
        <button onClick={() => navigate('/payroll/register')} className={chalkBtn}>
          📚 Salary register
        </button>
        <button onClick={() => navigate('/payroll/batches')} className={chalkBtn}>
          🧾 Payment batches
        </button>
      </div>

      {/* --------------------- pastel stats --------------------- */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {statCards.map(s => (
          <div key={s.label}
            className={`group relative overflow-hidden rounded-[1.4rem] border p-3.5 ${s.card} shadow-[0_10px_26px_-22px_rgba(129,116,178,0.95)] transition-all duration-200 hover:-translate-y-1 hover:shadow-[0_16px_30px_-20px_rgba(129,116,178,1)]`}>
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-2xl border border-white/90 bg-white/70 text-lg shadow-sm transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-6">
                {s.emoji}
              </span>
              <div className="min-w-0">
                <p className={`font-heading text-lg font-extrabold leading-none ${s.ink}`}>{s.value}</p>
                <p className="mt-0.5 truncate text-[11px] font-semibold text-slate-500">{s.label}</p>
                {s.hint && <p className="truncate text-[10px] text-slate-400">{s.hint}</p>}
              </div>
            </div>
          </div>
        ))}
      </div>

      {result && (
        <div className="flex flex-wrap items-center gap-2 rounded-[1.5rem] border border-dashed border-emerald-300 bg-gradient-to-r from-emerald-50 to-teal-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <span className="text-base">🎉</span>
          <span>
            <b>{result.batch_no}</b> — {result.paid_count} salary month(s) for {result.employee_count} staff,{' '}
            <b>{npr(result.total_net)}</b> on {result.payment_date_bs} BS ({result.payment_date})
            {result.transaction_id && <> · ref {result.transaction_id}</>}.
            {result.skipped.length > 0 && <> ⚠️ {result.skipped.length} skipped (already settled).</>}
            {/* Name the ledger entries. A release whose vouchers cannot be found
                afterwards is one nobody can reconcile against the payslips. */}
            {result.vouchers?.length ? (
              <>
                {' '}
                📒 {result.vouchers.map(v => (
                  <span key={v.voucher_no} className="mr-2">
                    <b>{v.voucher_no}</b>
                    {v.status !== 'Posted' && (
                      <span className="ml-1 text-amber-700">({v.status.toLowerCase()})</span>
                    )}
                  </span>
                ))}
              </>
            ) : null}
            {result.batch_id && (
              <>
                {' '}
                <button
                  onClick={() => printRunSlips(result.batch_id!, true)}
                  disabled={reprinting}
                  className={chalkBtn}
                >
                  {reprinting ? '⏳ Opening…' : '🖨️ Print slips'}
                </button>
              </>
            )}
          </span>
        </div>
      )}

      {/* --------------------- filter bar --------------------- */}
      <ChalkCard>
        {/* Three filters, one row, each in a `Field` so each carries the same
            label above the same-height control. Before, the Year select had a
            label and the search and department selects did not, so the row was
            aligned with `items-end` plus a hand-tuned margin: the search box
            sat a full line-height higher than the two selects beside it, and
            "All departments" wrapped onto a line of its own on a normal
            laptop. Giving all three the same wrapper removes both the
            misalignment and the magic number. */}
        <div className="flex flex-wrap items-end gap-2.5">
          <div className="w-[112px] shrink-0">
            <Field label="Year (BS)">
              <select className={inp} value={year} onChange={e => setYear(Number(e.target.value))}>
                {bsYearOptions().map(y => <option key={y} value={y}>{y}</option>)}
              </select>
            </Field>
          </div>

          <div className="min-w-[180px] flex-1">
            <Field label="Search staff or code">
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-300">🔍</span>
                <input value={search} onChange={e => setSearch(e.target.value)}
                  placeholder="Name or employee code"
                  className={`${inp} pl-9`} />
                {search && (
                  <button onClick={() => setSearch('')} aria-label="Clear search"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-xs leading-none text-slate-300 transition-colors hover:text-rose-400">
                    ✕
                  </button>
                )}
              </div>
            </Field>
          </div>

          <div className="w-[176px] shrink-0">
            <Field label="Department">
              <select className={inp} value={dept} onChange={e => setDept(e.target.value)}
                disabled={departments.length <= 2}>
                {departments.map(d => <option key={d} value={d}>{d === 'all' ? 'All departments' : d}</option>)}
              </select>
            </Field>
          </div>

          <label className="ml-auto flex shrink-0 cursor-pointer select-none items-center gap-2 rounded-full border border-dashed border-amber-200 bg-amber-50/70 px-3 py-2 transition-all hover:border-amber-300 hover:bg-amber-50">
            <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-md border-2 transition-all duration-200 ${
              allowAdvance ? 'border-amber-400 bg-amber-400' : 'border-slate-300 bg-white'}`}>
              {allowAdvance && <span className="text-[10px] font-black leading-none text-white">✓</span>}
            </span>
            <input type="checkbox" className="sr-only" checked={allowAdvance}
              onChange={e => setAllowAdvance(e.target.checked)} />
            <span className="whitespace-nowrap text-[11px] font-bold text-amber-700">Allow advance</span>
          </label>
        </div>
        {(report?.added_for_advance.length ?? 0) > 0 && (
          <p className="mt-2 rounded-2xl border border-dashed border-violet-200 bg-violet-50/60 px-3 py-2 text-[10px] text-violet-600">
            💵 {report!.added_for_advance.map(monthBs).join(', ')} {year} dekhauncha kina bhane tyo month ko salary agadi
            diyo cha (advance). Advance recover bhayo bhanda tyo month lock thauga.
          </p>
        )}
        {!allowAdvance && (report?.future_months.length ?? 0) > 0 && (
          <p className="mt-2 text-[10px] text-slate-400">
            🔒 {report!.future_months.map(monthBs).join(', ')} {year} {report!.future_months.length === 1 ? 'has' : 'have'} not
            happened yet, so {report!.future_months.length === 1 ? 'it is' : 'they are'} locked. Paying early is an
            advance, not a salary run.
          </p>
        )}
        <p className="mt-2 rounded-2xl border border-dashed border-sky-200 bg-sky-50/50 px-3 py-2 text-[10px] text-slate-500">
          📅 Aaj <b className="text-slate-600">{monthBs(bsMonth)}</b> ({bsMonth}/{year} BS) ho.
          {allowAdvance ? (
            <> Advance salary on: <b className="text-amber-600">{monthBs(bsMonth)} samma dekhesakeu future months pani
              unlock cha ({months.length} months)</b> — tara yesto payment advance ho, salary run hoina.</>
          ) : report?.future_months.length ? (
            <> Yo month samma matra hisab milcha. Pichhadi {report.future_months.length} month
              ({report.future_months.map(monthBs).join(', ')}) abailekha lock cha.</>
          ) : (
            <> Yo month samma matra hisab milcha.</>
          )}
        </p>
      </ChalkCard>

      <ChalkCard>
        <ChalkTitle emoji="🧮" title="Salary grid"
          sub="Tick the months to settle. Each tick is one teacher-month, each row is one teacher, each column one month." />

        <div className="mt-3 mb-4 flex flex-wrap items-center gap-2">
          {/* The same primary pill the pay dialog uses, rather than a
              hand-written twin a point smaller. Its "off" state is the shared
              dashed secondary, so it reads as a toggle and not a third button. */}
          <button onClick={pickAllDue} className={allPicked ? chalkBtn : chalkBtnSolid}>
            {allPicked ? '☐ Clear all ticks' : '☑️ Tick everything owed'}
          </button>
          {pickedCount > 0 && (
            <span className="rounded-full border border-dashed border-emerald-200 bg-emerald-50/70 px-3.5 py-1.5 text-[11px] font-bold text-slate-500">
              {pickedCount} month(s) · {pickedStaff} staff · <b className="text-emerald-600">{npr(grand.total)}</b>
              {pendingNotrun.length > 0 && (
                <span className="text-violet-500"> ({pendingNotrun.length} ⌛ payslip pay garera bancha)</span>
              )}
            </span>
          )}
        </div>

        {loading ? <LoadingState theme={theme} label="Working out who is owed…" />
          : !report || rows.length === 0 ? (
            <div className="py-10 text-center">
              <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-[1.75rem] border border-white bg-gradient-to-br from-sky-100 via-violet-100 to-rose-100 text-4xl shadow-inner">🐣</div>
              <p className="mt-3 text-sm font-bold text-slate-600">Nothing owed for {year} 👀</p>
              <p className="mt-1 text-xs text-slate-400">Nothing is waiting to be paid in this year.</p>
              <button onClick={() => navigate('/payroll/bulk')} className={`${chalkBtn} mt-4`}>
                ✨ Generate payslips
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-[1.5rem] border border-dashed border-violet-200/80 bg-white/70 shadow-inner">
              <table className="cute-table w-full text-xs"><caption className="cute-caption">📋 Salary grid</caption>
                <thead>
                  <tr className="bg-[#f3f0fe]">
                    <th className="sticky left-0 z-10 min-w-[190px] rounded-l-[1.5rem] bg-[#f3f0fe] px-3 py-2 text-left text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                      Staff
                    </th>
                    {months.map(m => {
                      const ids: number[] = [];
                      let pend = 0, pendOn = 0;
                      rows.forEach(r => {
                        const c = r.cells[String(m)];
                        if (c?.state === 'due' && c.payslip_id) ids.push(c.payslip_id);
                        else if (c?.state === 'notrun') {
                          pend += 1;
                          if (pendingSet.has(`${r.employee_id}-${m}`)) pendOn += 1;
                        }
                      });
                      const all = ids.length + pend;
                      const onCount = ids.filter(i => pickedSet.has(i)).length + pendOn;
                      const allOn = all > 0 && onCount === all;
                      /* A header only reads as shut when nobody can use it. The
                         row locks move around independently, so one person being
                         blocked on Jestha must not grey out a column the rest of
                         the staff are ready for. */
                      const colOpen = columnOpen.get(m) !== false;
                      return (
                        <th key={m} className={`min-w-[76px] px-1 py-2 text-center font-bold ${
                          colOpen ? '' : 'bg-slate-50/60'}`}>
                          <button onClick={() => toggleMonth(m)}
                            title={colOpen
                              ? `Pay ${monthBs(m)} for everyone who has it open`
                              : `${monthBs(m)} बन्द छ — पहिले बाँकी month हटाउनुहोस्।`}
                            className={`group mx-auto flex w-full flex-col items-center gap-0.5 rounded-2xl px-1 py-1 transition-all duration-200 ${
                              colOpen ? 'hover:-translate-y-0.5 hover:bg-white/80' : 'cursor-not-allowed opacity-60'}`}>
                            <span className={`text-[11px] font-extrabold ${
                              colOpen ? 'text-slate-600 group-hover:text-violet-700' : 'text-slate-400'}`}>
                              {!colOpen && '🔒 '}{monthBs(m)}
                            </span>
                            <span className="text-[9px] font-normal text-slate-400">{MONTHS[m - 1]?.label}</span>
                            <span className={`rounded-full px-1.5 text-[9px] font-extrabold ${
                              allOn ? 'bg-emerald-100 text-emerald-700'
                                : onCount > 0 ? 'bg-amber-100 text-amber-700'
                                  : 'text-slate-300'}`}>
                              {allOn ? `☑ ${onCount}` : onCount > 0 ? `◐ ${onCount}/${all}` : (all || '')}
                            </span>
                          </button>
                        </th>
                      );
                    })}
                    <th className="min-w-[96px] border-l border-dashed border-violet-200 px-3 py-2 text-right text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                      Total
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(r => {
                    /* The row checkbox and toggleRow both act on the months that are open for
                       this teacher right now. Counting the locked ones as well left the
                       box permanently unchecked even when the user had ticked every
                       month they were allowed to, and a second click appeared to do
                       nothing. */
                    const rOpen = months.filter(m => isOpen(r, m) && isActionable(r.cells[String(m)]));
                    const ids = rOpen.map(m => r.cells[String(m)])
                      .filter(c => c?.state === 'due' && c.payslip_id).map(c => c!.payslip_id!) as number[];
                    const rpend = rOpen.filter(m => r.cells[String(m)]?.state === 'notrun');
                    const rpendOn = rpend.filter(m => pendingSet.has(`${r.employee_id}-${m}`));
                    const rowTotal = ids.length + rpend.length;
                    const rowAllOn = rowTotal > 0
                      && ids.every(id => pickedSet.has(id))
                      && rpendOn.length === rpend.length;
                    const rowLocked = months.some(m => isActionable(r.cells[String(m)]) && !isOpen(r, m));
                    return (
                      <tr key={r.employee_id}
                        className="border-b border-dashed border-violet-100 transition-colors duration-150 hover:bg-violet-50/40">
                        <td className="px-3 py-1.5 sticky left-0 bg-white z-10">
                          <div className="flex items-center gap-2">
                            <input type="checkbox" checked={rowAllOn} disabled={!rowTotal}
                              onChange={() => toggleRow(r)}
                              title={rowLocked
                                ? 'Tick every month that is open for this teacher — the rest open as you go'
                                : 'Pay every month this teacher is owed'}
                              className="h-3.5 w-3.5 shrink-0 cursor-pointer accent-emerald-500 disabled:opacity-25" />
                            <div className="min-w-0">
                              <button onClick={() => setLedgerFor(r.employee_id)}
                                title="Open this teacher's salary ledger — every month, every amount"
                                className="group block max-w-full text-left">
                                <span className="block truncate font-bold text-slate-700 transition-colors group-hover:text-violet-600">
                                  {r.name} <span className="text-[9px] text-slate-300 group-hover:text-violet-400">📒</span>
                                </span>
                                <span className="block text-[9px] text-slate-400">{r.employee_code}{r.department ? ` · ${r.department}` : ''}</span>
                              </button>
                              {/* The ledger used to be reachable only by working
                                  out that the name was a link. Most people read
                                  this grid as a table and never try. An explicit
                                  button is the difference between the answer being
                                  findable and the answer existing.

                                  It was a 9px chip tucked under the name, a row
                                  high next to a 12px name - invisible on a busy
                                  row. Now it is the same size as every other
                                  button on the page, so the eye finds it. */}
                              <button onClick={() => setLedgerFor(r.employee_id)}
                                title={`${r.name} को सबै month, हरेक रकम र कसले तिर्यो`}
                                className={`${chalkBtn} mt-1 !px-2.5 !py-1 !text-[10px]`}>
                                📒 View Bill
                              </button>
                            </div>
                          </div>
                        </td>

                        {months.map(m => {
                          const c = r.cells[String(m)];
                          const st = c?.state || 'missing';
                          const on = c?.payslip_id ? pickedSet.has(c.payslip_id) : false;
                          const open = isOpen(r, m);
                          /* A locked cell still shows its amount - the figure is
                             true either way - but it cannot be ticked, and it
                             names the month this teacher has to do first.
                             Greying it out with no explanation is what made
                             people think the month was already paid. */
                          const owed = months.filter(mm => isActionable(r.cells[String(mm)]));
                          const gate = owed.find(mm => !isTicked(r, mm));
                          const lockTitle = `🔒 ${monthBs(m)} ${year} बन्द छ — पहिले यसै शिक्षकको ${
                            gate ? monthBs(gate) : 'बाँकी month'} छान्नुहोस्।`;

                          if (st === 'due') {
                            return (
                              <td key={m} className="px-1 py-1.5 text-center">
                                <button onClick={() => open && cellPick(c)} disabled={!open}
                                  title={open ? `Pay ${r.name} - ${monthBs(m)} ${year}` : lockTitle}
                                  className={`chalk-cell ${
                                    on
                                      ? 'border-emerald-300 bg-emerald-400 text-white shadow-[0_8px_16px_-10px_rgba(52,211,153,0.95)]'
                                      : open
                                        ? 'border-dashed border-amber-300 bg-amber-50/80 text-amber-700 hover:border-amber-400 hover:bg-amber-100'
                                        : 'cursor-not-allowed border-dashed border-slate-200 bg-slate-50/70 text-slate-300'}`}>
                                  {on ? '☑' : open ? '☐' : '🔒'} {Math.round(Number(c!.net) || 0).toLocaleString()}
                                </button>
                              </td>
                            );
                          }
                          return (
                            <td key={m} className="px-1 py-1.5 text-center">
                              {st === 'advance' ? (
                                <span title={`Advance given against this month's salary — Rs ${Math.round(Number(c!.advance_pending || c!.net) || 0).toLocaleString()} still to recover`}
                                  className="block w-full rounded-xl border border-rose-200 bg-rose-50/80 py-1 text-[10px] font-bold text-rose-600">
                                  💵 {Math.round(Number(c!.advance_pending || c!.net) || 0).toLocaleString()}
                                </span>
                              ) : st === 'paid' ? (
                                <span className="block w-full rounded-xl border border-emerald-100 bg-emerald-50/70 py-1 text-[10px] font-bold text-emerald-600">
                                  ✓ Paid
                                </span>
                              ) : st === 'notrun' ? (
                                (() => {
                                  const pk = `${r.employee_id}-${m}`;
                                  const on = pendingSet.has(pk);
                                  return (
                                    <button
                                      onClick={() => open && togglePending(r.employee_id, m)}
                                      disabled={!open}
                                      onContextMenu={e => {
                                        e.preventDefault();
                                        setGenerateFor({
                                          employee_id: r.employee_id, name: r.name,
                                          months: months.filter(mm => r.cells[String(mm)]?.state === 'notrun'),
                                        });
                                      }}
                                      title={
                                        open
                                          ? `${monthBs(m)} ${year} has passed but payroll was never run for ${r.name}.`
                                            + `\nThis is what the current salary structure would pay - a projection, not a bill.`
                                            + `\nTick to include it in this run (the slip is generated on pay).`
                                            + `\nRight-click to generate without paying.`
                                          : lockTitle
                                      }
                                      className={`chalk-cell ${
                                        on
                                          ? 'border-violet-400 bg-violet-400 text-white shadow-[0_8px_16px_-10px_rgba(167,139,250,0.95)]'
                                          : open
                                            ? 'border-dashed border-violet-300 bg-violet-50/70 text-violet-500 hover:border-violet-400 hover:bg-violet-100 hover:text-violet-700'
                                            : 'cursor-not-allowed border-dashed border-slate-200 bg-slate-50/70 text-slate-300'}`}>
                                      {on ? '☑' : open ? '☐' : '🔒'} ⌛ {Math.round(Number(c!.net) || 0).toLocaleString()}
                                    </button>
                                  );
                                })()
                              ) : st === 'future' ? (
                                <span className="block w-full rounded-xl bg-slate-50 py-1 text-[10px] text-slate-300">🔒</span>
                              ) : st === 'cancelled' ? (
                                <span className="block w-full rounded-xl bg-rose-50/70 py-1 text-[10px] text-rose-300">✕</span>
                              ) : (
                                <span title="No salary structure on file, so there is nothing to quote for this month"
                                  className="block w-full py-1 text-[10px] text-slate-200">—</span>
                              )}
                            </td>
                          );
                        })}

                        <td className="border-l border-dashed border-violet-200 bg-amber-50/30 px-3 py-1.5 text-right">
                          {(() => {
                            const due = Number(r.due_total) || 0;
                            const notrun = Number(r.notrun_total) || 0;
                            const liable = due + notrun;
                            if (liable <= 0) return <span className="text-[10px] text-slate-300">settled</span>;
                            return (
                              <span title={`${Math.round(due).toLocaleString()} already on a payslip, waiting to be paid`
                                + (notrun > 0 ? `\n${Math.round(notrun).toLocaleString()} for months payroll never ran` : '')}>
                                <span className="font-extrabold text-amber-600">
                                  {Math.round(liable).toLocaleString()}
                                </span>
                                {notrun > 0 && (
                                  <span className="block text-[9px] font-bold text-slate-400">
                                    {Math.round(due).toLocaleString()} due + {Math.round(notrun).toLocaleString()} not run
                                  </span>
                                )}
                              </span>
                            );
                          })()}
                        </td>
                      </tr>
                    );
                  })}

                  <tr className="border-t-2 border-dashed border-emerald-200 bg-emerald-50 font-bold">
                    <td className="sticky left-0 z-10 rounded-bl-[1.5rem] bg-emerald-50 px-3 py-2 text-[10px] font-extrabold uppercase tracking-wider text-emerald-600">
                      Picking now
                    </td>
                    {months.map(m => (
                      <td key={m} className="px-1 py-2 text-center text-[10px] text-emerald-700">
                        {grand.perMonth[m] ? Math.round(grand.perMonth[m]).toLocaleString() : ''}
                      </td>
                    ))}
                    <td className="border-l border-dashed border-emerald-200 px-3 py-2 text-right text-emerald-700">
                      {Math.round(grand.total).toLocaleString()}
                    </td>
                  </tr>
                  <tr className="border-t border-dashed border-violet-200 bg-violet-50/70 text-slate-500">
                    <td className="sticky left-0 z-10 bg-violet-50 px-3 py-1.5 text-[10px] font-semibold">
                      Not run yet
                    </td>
                    {months.map(m => (
                      <td key={m} className="px-1 py-1.5 text-center text-[10px]">
                        {colNotrun[m] ? Math.round(colNotrun[m]).toLocaleString() : ''}
                      </td>
                    ))}
                    <td className="border-l border-dashed border-violet-200 px-3 py-1.5 text-right font-bold text-slate-500">
                      {Math.round(totals.notrun).toLocaleString()}
                    </td>
                  </tr>
                  <tr className="border-t border-dashed border-amber-200 bg-amber-50/70 text-slate-500">
                    <td className="sticky left-0 z-10 rounded-br-[1.5rem] bg-amber-50 px-3 py-1.5 text-[10px] font-semibold">
                      Year liability
                    </td>
                    {months.map(m => (
                      <td key={m} className="px-1 py-1.5 text-center text-[10px] font-bold">
                        {Math.round((colNotrun[m] || 0) + (grand.perMonth[m] || 0)).toLocaleString() || ''}
                      </td>
                    ))}
                    <td className="border-l border-dashed border-amber-200 px-3 py-1.5 text-right font-extrabold text-amber-600">
                      {Math.round(totals.notrun + grand.total).toLocaleString()}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

        <p className="mt-3 rounded-2xl border border-dashed border-sky-200 bg-sky-50/50 px-3.5 py-2.5 text-[10px] text-slate-400">
          🔒 <b className="text-slate-500">Months open one by one</b> — each teacher starts at their own first
          unpaid month and the month after it only opens once the one before is ticked, so nobody&rsquo;s
          Baisakh can be skipped over to reach Ashwin. Already-paid months are passed through, not blocked on,
          and ticking one person&rsquo;s month opens nothing for anybody else.
          {hasLockedMonths && (
            <>
              <br />
              Hover any greyed 🔒 cell to see which month to do first for that teacher.
            </>
          )}
          <br />
          📒 <b className="text-slate-500">View Bill</b> on any row opens that teacher&rsquo;s ledger — every month, every amount, which batch paid it.
          ✓ Paid months are locked by the server too, not just greyed out here — a month cannot be paid twice even if
          someone goes straight to the API.
          <br />
          ⌛ A ⌛ amount is a month with no payslip yet, so it is what the current salary
          structure <i>would</i> pay — a projection, not a bill. <b>Tick it like any other
          cell</b> and the payslip is generated automatically when you pay. Right-click a ⌛ cell
          to generate without paying, or use <b>Generate &amp; tick all</b> for the whole school.
          The Total column adds these to the outstanding figure, because the school owes them either way.
        </p>
      </ChalkCard>

      {generateFor && (
        <ChalkCard className="border-sky-300/80">
          <ChalkTitle emoji="⌛" title={`Run payroll for ${generateFor.name}`}
            sub={`${generateFor.months.map(monthBs).join(', ')} ${year} — these months passed with no payslip`} />
          <div className="mt-3 flex flex-wrap items-center gap-3 rounded-2xl border border-dashed border-sky-200 bg-sky-50/60 px-4 py-3">
            <p className="text-sm text-slate-600">
              This creates the missing payslips so {generateFor.months.length} month(s) become
              ordinary <b>due</b> cells you can tick and pay like any other. It writes nothing to the bank —
              it only prepares the slips.
            </p>
            <div className="ml-auto flex items-center gap-2">
              <button onClick={() => setGenerateFor(null)} disabled={busy} className={chalkBtn}>
                Cancel
              </button>
              <button onClick={runMissing} disabled={busy} className={chalkBtnSolid}>
                {busy
                  ? <><span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" /> Running…</>
                  : <>⌛ Generate {generateFor.months.length} month(s)</>}
              </button>
            </div>
          </div>
        </ChalkCard>
      )}

      <TeacherLedgerModal employeeId={ledgerFor} onClose={() => setLedgerFor(null)}
        onChanged={() => load(year, allowAdvance)} />

      {pickedCount > 0 && !showPay && (
        <ChalkCard className="border-emerald-300/80">
          <div className="flex flex-wrap items-center gap-4 rounded-[1.5rem] border border-dashed border-emerald-200 bg-gradient-to-r from-emerald-50 via-teal-50 to-sky-50 px-4 py-3.5">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-500/80">Ready to pay</p>
              <p className="chalk-underline font-heading text-2xl font-extrabold text-emerald-600">{npr(grand.total)}</p>
              <p className="text-[11px] text-slate-500">
                {pickedCount} salary month(s) · {pickedStaff} staff
                {pendingNotrun.length > 0 && (
                  <span className="text-violet-500"> · {pendingNotrun.length} payslip pay garera bancha</span>
                )}
              </p>
            </div>
            <div className="ml-auto flex items-center gap-2">
              <button onClick={() => navigate('/payroll')} className={chalkBtn}>
                ← Back
              </button>
              <button onClick={() => setShowPay(true)} className={chalkBtnSolid}>
                Review &amp; Pay →
              </button>
            </div>
          </div>
        </ChalkCard>
      )}

      {showPay && pickedCount > 0 && (
        <ChalkCard className="border-emerald-300/80">
          <ChalkTitle emoji="💳" title="Confirm the payment"
            sub="One date, one mode, one reference across everything ticked" />

          <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-5">
            {MODES.map(m => (
              <button key={m.value} onClick={() => setMode(m.value)}
                className={`flex min-h-[58px] flex-col items-center justify-center gap-0.5 rounded-[1.25rem] border px-2 py-2 text-[11px] font-bold transition-all duration-200 ${
                  mode === m.value
                    ? 'border-emerald-300 bg-gradient-to-br from-emerald-50 to-teal-50 text-emerald-700 shadow-[0_12px_24px_-16px_rgba(45,212,153,0.95)] ring-2 ring-emerald-200/70'
                    : 'border-dashed border-violet-200 bg-white/70 text-slate-500 hover:-translate-y-0.5 hover:border-violet-300 hover:bg-violet-50/60'}`}>
                <span className="text-xl leading-none">{m.emoji}</span>
                {m.label}
              </button>
            ))}
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <NepaliDateField label="Payment date (BS)" value={dateBs}
              onChange={setDateBs} onAdChange={setDateAd} />
            <Field label="Reference"
              hint={mode === 'cheque' || mode === 'bank_transfer' ? 'Cheque or transfer ref' : 'Optional'}>
              <input className={inp} value={txn} onChange={e => setTxn(e.target.value)}
                placeholder={mode === 'cash' ? 'e.g. Cash voucher 042' : 'e.g. 4019283746'} />
            </Field>
          </div>

          <div className="mt-3">
            <Field label="Remarks">
              <textarea className={`${inp} min-h-[60px]`} value={remarks}
                onChange={e => setRemarks(e.target.value)}
                placeholder="e.g. Three months released together" />
            </Field>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-[1.5rem] border border-dashed border-emerald-200 bg-emerald-50/60 px-4 py-3">
            <div className="text-sm">
              <span className="text-slate-500">Paying </span>
              <b className="text-slate-700">{pickedCount} month(s)</b>
              <span className="text-slate-500"> to </span>
              <b className="text-slate-700">{pickedStaff} staff</b>
              <span className="text-slate-500"> = </span>
              <b className="font-heading text-lg text-emerald-600">{npr(grand.total)}</b>
            </div>
            <div className="ml-auto flex items-center gap-2">
              <button onClick={() => setShowPay(false)} disabled={busy} className={chalkBtn}>
                ← Back to grid
              </button>
              <button onClick={submit} disabled={busy} className={chalkBtnSolid}>
                {busy
                  ? <><span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" /> Paying…</>
                  : <>💸 Approve &amp; Pay {npr(grand.total)}</>}
              </button>
            </div>
          </div>
        </ChalkCard>
      )}
    </div>
  );
}
