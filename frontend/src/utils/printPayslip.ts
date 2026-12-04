import { amountInWords } from './numberToWords';
import type {
  BatchPayslip, BatchPayslipMonth, BatchSlipsDetail, Payslip, PayslipDeductionLine,
  PaymentBatch, StaffSubjectAllocation,
} from '../types';
import type { PrintSchoolProfile } from './printCompactReceipt';

const BS_MONTHS = ['Baisakh', 'Jestha', 'Ashadh', 'Shrawan', 'Bhadra', 'Ashwin', 'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra'];

const MODE_LABEL: Record<string, string> = {
  cash: 'Cash',
  cheque: 'Cheque',
  bank_transfer: 'Bank Transfer',
  mobile_wallet: 'Mobile Wallet',
  other: 'Other',
};

const n = (v: unknown) => {
  const num = Number(v ?? 0);
  return Number.isFinite(num) ? num : 0;
};

const money = (v: unknown) => n(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const esc = (s: unknown) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const monthName = (m: number) => BS_MONTHS[Math.min(Math.max(n(m), 1), 12) - 1] || `Month ${m}`;

/** One employee's whole year on a single slip. */
interface StaffSlip {
  employee_code: string;
  employee_name: string;
  designation: string;
  department: string;
  staff_type: string;
  phone: string;
  /** Subjects this person is allocated to. Reference only - never a pay split. */
  subjects: StaffSubjectAllocation[];
  /** The months this batch settles for this person, oldest first. */
  months: BatchPayslipMonth[];
}

/**
 * How the page names the release a run came from.
 *
 * A batch slip prints one batch number. A statement printed off the payslips tab
 * has no single run behind it - a teacher's months often come from four different
 * ones - so the caller supplies its own caption rather than printing a batch
 * number that does not exist.
 */
export interface PayslipCaption {
  /** Replaces the `Batch:` cell in the footer. */
  footNote?: string;
  /** Replaces the run reference shown under the letterhead title. */
  subtitle?: string;
}

const lineItems = (source: Record<string, number>) =>
  Object.entries(source || {})
    .map(([label, value]) => ({ label: label.trim() || 'Item', amount: n(value) }))
    .filter((r) => r.label);

/** Human label for a deduction category / source code. */
const CATEGORY_LABEL: Record<string, string> = {
  statutory: 'Statutory',
  absent: 'Absence',
  unpaid_leave: 'Unpaid Leave',
  late: 'Late Arrival',
  loan_installment: 'Loan Instalment',
  salary_advance: 'Salary Advance',
  fine: 'Fine',
  insurance: 'Insurance',
  welfare: 'Welfare',
  other: 'Other',
  manual: 'Manual',
};

const SOURCE_LABEL: Record<string, string> = {
  statutory: 'Statutory',
  recurring: 'Recurring',
  automatic: 'Automatic',
  loan: 'Loan',
  advance: 'Advance',
  manual: 'Manual',
};

const label4 = (map: Record<string, string>, code?: string): string => {
  const key = (code || '').trim().toLowerCase();
  if (!key) return '';
  return map[key] || code!;
};

/**
 * Split the headings into the two sides of the slip.
 *
 * Walked once per staff member across their whole year so that a heading seen
 * only in `deductions` lands in the deductions column and a heading seen only in
 * `allowances` lands in the earnings column.
 */
const classifyHeadings = (months: BatchPayslipMonth[]) => {
  const inAllow = new Set<string>();
  const inDeduct = new Set<string>();
  months.forEach((s) => {
    Object.keys(s.allowances || {}).forEach((k) => inAllow.add(k.trim() || 'Item'));
    Object.keys(s.deductions || {}).forEach((k) => inDeduct.add(k.trim() || 'Item'));
  });
  return { earnings: [...inAllow], deductions: [...inDeduct].filter(d => !inAllow.has(d)) };
};

/**
 * The amount of one heading in one month, or undefined when it is not there.
 *
 * Undefined rather than zero on purpose. A joining date, a mid-year promotion
 * and a loan that stops after three instalments all leave months where a heading
 * is simply absent, and "-" says that while "0.00" reads as a claim and starts
 * an argument on the signing table.
 */
const amountFor = (month: BatchPayslipMonth, label: string, side: 'allowances' | 'deductions') =>
  lineItems(month[side]).find(r => r.label === label)?.amount;

/** One amount per month for one heading, in month order. */
const seriesFor = (months: BatchPayslipMonth[], label: string, side: 'allowances' | 'deductions') =>
  months.map(s => amountFor(s, label, side));

/**
 * A salary slip covers the months one batch settles, one month per column.
 *
 * A school often pays several months together - a backlog release, a joining
 * date that slipped - so they land in one batch, and that batch gets one page
 * per staff member with every month across the top. It used to print the whole
 * BS year instead and shade the settled months, on the theory that a teacher
 * wants their year against their name. In practice that put months already paid
 * on an earlier run onto this run's slip, so the page's total was for the year
 * while the batch figure at the top covered one release, and the two did not
 * agree. A slip is a receipt: it says what this payment was.
 */
/**
 * One salary slip per staff member, laid out to stay on a single A4.
 *
 * A six-month slip carries more than a page of content, and stacked it broke
 * across two sheets - which is unusable, because a payslip a teacher signs and
 * takes home is one page or it is a report. The two savings below are the ones
 * that cost nothing to read:
 *
 *   - deductions and the detail behind them sit side by side. Both are short,
 *     both are about the same money, and together they cost about as much height
 *     as the taller of the two.
 *   - the detail table's month-and-amount column moved under its reason. Six
 *     identical amounts in a column of their own only made the table taller; the
 *     same figures are already printed, per heading, in the grid directly above.
 *
 * Everything else was tightened by a point or two of type and padding rather
 * than removed: letterhead, period strip, month-by-month ledger, earnings grid,
 * net in words, signatures and footer all stay.
 */
const buildSlip = (
  staff: StaffSlip,
  detail: BatchSlipsDetail,
  school?: PrintSchoolProfile | null,
  caption?: PayslipCaption,
) => {
  const batch = detail.batch;
  const schoolName = school?.name || 'School';
  const months = staff.months;

  const totalBasic = months.reduce((t, s) => t + n(s.basic_salary), 0);
  const totalAllowance = months.reduce((t, s) => t + n(s.total_allowances), 0);
  const totalGross = months.reduce((t, s) => t + n(s.gross_pay), 0);
  const totalDeduct = months.reduce((t, s) => t + n(s.total_deductions), 0);
  const totalNet = months.reduce((t, s) => t + n(s.net_pay), 0);

  const { earnings, deductions } = classifyHeadings(months);

  // Anything the itemised lines do not account for is real money, so it gets its
  // own row rather than being folded away. `_build` rolls bonus into
  // `total_allowances` without ever naming it, which is exactly that case. The
  // gap is computed per month, not on the year, because one bonus month should
  // not print the year's gap in all six columns.
  const residualOf = (side: 'allowances' | 'deductions', labels: string[], stored: number) =>
    months.map(s => Math.round((n(s[side === 'allowances' ? 'total_allowances' : 'total_deductions'])
      - labels.reduce((t, h) => t + n(amountFor(s, h, side)), 0)) * 100) / 100);

  const allowResidual = residualOf('allowances', earnings, totalAllowance);
  const deductResidual = residualOf('deductions', deductions, totalDeduct);

  const earnRows = [
    { label: 'Basic Salary', series: months.map(s => n(s.basic_salary)) as (number | undefined)[] },
    ...earnings.map(h => ({ label: h, series: seriesFor(months, h, 'allowances') })),
    ...(allowResidual.some(v => v !== 0)
      ? [{ label: 'Bonus / Other', series: allowResidual }]
      : []),
  ];
  const deductRows = [
    ...deductions.map(h => ({ label: h, series: seriesFor(months, h, 'deductions') })),
    ...(deductResidual.some(v => v !== 0)
      ? [{ label: 'Other Deductions', series: deductResidual }]
      : []),
  ];

  const first = months[0];
  const last = months[months.length - 1];
  const paidCount = months.filter((s) => s.status === 'Paid').length;
  const periodCovered = months.length === 1
    ? `${monthName(first.month)} ${first.year} BS`
    : `${monthName(first.month)} ${first.year} - ${monthName(last.month)} ${last.year} BS (${months.length} months)`;

  const allPaid = paidCount === months.length;

  /**
   * Month-by-month, one line per month: what was grossed, what was held back,
   * what actually went into the bank account, and when.
   *
   * The heading grid answers "which heading", this answers "which month" - and
   * the second question is the one a teacher actually asks. Without it a
   * one-month slip is a single column of figures with no month named on it, and
   * a five-month slip has to be read column by column to find out what they
   * were paid in Kartik.
   */
  const monthLedger = months.map((s) => `
    <tr>
      <td class="lbl strong-month">${esc(monthName(s.month))} ${s.year} BS</td>
      <td class="num">${money(s.gross_pay)}</td>
      <td class="num neg">${money(s.total_deductions)}</td>
      <td class="num net">${money(s.net_pay)}</td>
      <td class="ctr">${s.status === 'Paid' ? '<span class="pill ok">Paid</span>'
        : `<span class="pill wait">${esc(s.status || 'Pending')}</span>`}</td>
      <td class="ctr">${esc(s.payment_date_bs || '-')}</td>
      <td class="mono ctr">${esc(s.transaction_id || '-')}</td>
    </tr>`).join('');

  /**
   * Every deduction heading, named, with why it was taken and in which months.
   *
   * The grid above already shows the amount per month per heading; this says
   * what the heading *is* - a Provident Fund contribution is not the same
   * promise as a loan instalment, and a teacher signing the page has no way to
   * tell them apart from the figures alone. A pending line is printed and
   * flagged rather than hidden: money that is going to be taken should be
   * visible before it is taken.
   */
  const detailByLabel = new Map<string, {
    category: string; source: string; reason: string;
    months: { name: string; amount: number }[]; total: number;
    pending: boolean; origin: string;
  }>();
  months.forEach((s) => {
    (s.deduction_details || []).forEach((d: PayslipDeductionLine) => {
      const label = (d.label || 'Deduction').trim();
      const amount = n(d.amount);
      if (amount <= 0) return;
      let row = detailByLabel.get(label);
      if (!row) {
        row = { category: '', source: '', reason: '', months: [], total: 0, pending: false, origin: '' };
        detailByLabel.set(label, row);
      }
      // Keep the first non-empty description we meet - the labels repeat across
      // months, so later months rarely add anything the first one lacked.
      row.category ||= label4(CATEGORY_LABEL, d.category);
      row.source ||= label4(SOURCE_LABEL, d.source);
      row.reason ||= d.reason || '';
      row.origin ||= d.origin || '';
      if (d.status && d.status !== 'Applied' && d.status !== 'Approved') row.pending = true;
      row.months.push({ name: monthName(s.month), amount });
      row.total = Math.round((row.total + amount) * 100) / 100;
    });
  });

  /**
   * One row per heading: what it is, why it was taken, when, and whether it is
   * actually off the salary yet.
   *
   * The months go under the reason rather than in a column of their own. A run of
   * six identical amounts only made the table taller - the arithmetic is already
   * printed in the deductions grid directly above - and the extra column was what
   * pushed the slip onto a second page.
   */
  const detailRows = [...detailByLabel.entries()].map(([label, row]) => `
    <tr>
      <th class="rowhead red">${esc(label)}</th>
      <td class="ctr">${esc(row.category || '-')}</td>
      <td class="why">
        ${esc(row.reason || (row.source ? `Applied as ${row.source.toLowerCase()}` : '-'))}
        <span class="when">${esc(row.months.map(m => `${m.name} ${money(m.amount)}`).join(' · '))}</span>
      </td>
      <td class="num tot">${money(row.total)}</td>
      <td class="ctr">${row.pending ? '<span class="pill wait">Pending</span>' : '<span class="pill ok">Applied</span>'}</td>
    </tr>`).join('');

  /** The month header row - one cell per month this batch pays. */
  const monthHead = months.map((s) => `
    <th class="mhead" title="${s.status}">${esc(monthName(s.month))}</th>
  `).join('');

  /** One figure per month, a dash where the heading does not apply. */
  const cells = (series: (number | undefined)[]) =>
    series.map((v) => {
      const missing = v === undefined;
      return `<td class="num${missing ? ' nil' : ''}">${
        missing ? '&#8211;' : money(v as number)}</td>`;
    }).join('');

  /**
   * The year total for one heading.
   *
   * The dashed left border marks a row that is not present in every month, so
   * the total is a sum of what was actually there rather than a clean twelve
   * times the same figure - which is what a reader assumes from a solid border
   * and what an auditor will not let pass.
   */
  const totalCell = (series: (number | undefined)[]) => `
    <td class="num tot${series.some(v => v === undefined) ? ' part' : ''}">${
      money(series.reduce((t: number, v) => t + n(v), 0))}</td>`;

  return `
    <div class="slip">
      <div class="letterhead">
        ${school?.logo
          ? `<img src="${school.logo}" alt="" class="logo-big"/>`
          : `<div class="logo-big logo-text">${esc(schoolName.charAt(0))}</div>`}
        <div class="lh-text">
          <div class="school-name">${esc(schoolName)}</div>
          <div class="school-sub">${esc(school?.address || '')}${school?.phone ? ` &nbsp;|&nbsp; ${esc(school.phone)}` : ''}${school?.email ? ` &nbsp;|&nbsp; ${esc(school.email)}` : ''}</div>
        </div>
        <div class="lh-right">
          <div class="slip-title">SALARY PAYSLIP</div>
          <div class="slip-sub">${months.length} month${months.length === 1 ? '' : 's'} &bull; ${esc(caption?.subtitle || batch.batch_no || '')}</div>
          <span class="paid-badge">${allPaid ? 'Paid' : `${paidCount}/${months.length} Paid`}</span>
        </div>
      </div>

      <div class="meta-bar">
        <div class="meta-col"><strong>PERIOD COVERED (BS)</strong><span>${esc(periodCovered)}</span></div>
        <div class="meta-col"><strong>PAID ON (BS)</strong><span>${esc(first.payment_date_bs || '-')}</span></div>
        <div class="meta-col"><strong>PAID ON (AD)</strong><span>${esc(first.payment_date || '-')}</span></div>
        <div class="meta-col"><strong>MODE</strong><span>${esc(MODE_LABEL[first.payment_mode] || first.payment_mode || '-')}</span></div>
      </div>

      <div class="staff-bar">
        <span><strong>Name:</strong> ${esc(staff.employee_name)}</span>
        <span><strong>Code:</strong> ${esc(staff.employee_code)}</span>
        <span><strong>Designation:</strong> ${esc(staff.designation || '-')}</span>
        <span><strong>Department:</strong> ${esc(staff.department || '-')}</span>
        <span><strong>Type:</strong> ${esc(staff.staff_type || '-')}</span>
        ${staff.phone ? `<span><strong>Contact:</strong> ${esc(staff.phone)}</span>` : ''}
      </div>

      ${staff.subjects.length ? `
      <div class="subjects">
        <span class="subj-label">SUBJECTS ALLOCATED</span>
        <span class="subj-items">${staff.subjects.map(s => `
          <span class="subj-chip">${esc(s.subject || '-')}${s.class_room ? ` <i>${esc(s.class_room)}</i>` : ''}</span>`).join('')}
        </span>
        <span class="subj-note">Teaching allocation only &mdash; salary is a single figure per person and is not split by subject.</span>
      </div>` : ''}

      <div class="period-strip">
        <div class="ps-head">
          <div class="ps-label">SALARY FOR</div>
          <div class="ps-period">${esc(periodCovered)}</div>
        </div>
        <div class="ps-figs">
          <div class="ps-fig"><span>Gross Salary</span><b>Rs. ${money(totalGross)}</b></div>
          <div class="ps-fig"><span>Deducted</span><b class="red">Rs. ${money(totalDeduct)}</b></div>
          <div class="ps-fig em"><span>Net Salary</span><b>Rs. ${money(totalNet)}</b></div>
          <div class="ps-fig"><span>Months Paid</span><b>${months.length}</b></div>
        </div>
      </div>

      <div class="col-title detail-title">
        MONTH BY MONTH &mdash; WHICH MONTH, HOW MUCH GROSSED, HOW MUCH HELD BACK, HOW MUCH PAID
      </div>
      <table class="cute-table grid-table month-table">
        <thead>
          <tr>
            <th class="lbl-h">Month (BS)</th>
            <th class="tot-h">Gross</th>
            <th class="tot-h">Deducted</th>
            <th class="tot-h">Net Paid</th>
            <th class="ctr-h">Status</th>
            <th class="ctr-h">Paid On (BS)</th>
            <th class="ctr-h">Reference</th>
          </tr>
        </thead>
        <tbody>${monthLedger}</tbody>
        <tfoot>
          <tr class="tfoot-row">
            <td class="lbl">TOTAL &mdash; ${months.length} MONTH${months.length === 1 ? '' : 'S'}</td>
            <td class="num">${money(totalGross)}</td>
            <td class="num">${money(totalDeduct)}</td>
            <td class="num">${money(totalNet)}</td>
            <td colspan="4"></td>
          </tr>
        </tfoot>
      </table>

      <div class="col-title detail-title">
        EARNINGS &mdash; EVERY MONTH ACROSS, EVERY HEADING DOWN &mdash; ${esc(periodCovered)}
      </div>
      <table class="cute-table grid-table">
        <thead>
          <tr>
            <th class="rowhead">Head</th>
            ${monthHead}
            <th class="tot-h">Total</th>
          </tr>
        </thead>
        <tbody>
          ${earnRows.map(r => `
            <tr>
              <th class="rowhead">${esc(r.label)}</th>
              ${cells(r.series)}
              ${totalCell(r.series)}
            </tr>`).join('')}
        </tbody>
        <tfoot>
          <tr class="tfoot-row">
            <td class="lbl">GROSS PAY</td>
            ${months.map(s => `<td class="num">${money(s.gross_pay)}</td>`).join('')}
            <td class="num">${money(totalGross)}</td>
          </tr>
        </tfoot>
      </table>

      <div class="two-col">
        <div class="pair-col">
          <div class="col-title detail-title">
            DEDUCTIONS &mdash; EVERY MONTH ACROSS, EVERY HEADING DOWN
          </div>
          <table class="cute-table grid-table">
            <thead>
              <tr>
                <th class="rowhead">Head</th>
                ${monthHead}
                <th class="tot-h">Total</th>
              </tr>
            </thead>
            <tbody>
              ${deductRows.length ? deductRows.map(r => `
                <tr>
                  <th class="rowhead red">${esc(r.label)}</th>
                  ${cells(r.series)}
                  ${totalCell(r.series)}
                </tr>`).join('') : `
                <tr><th class="rowhead">None</th>
                  ${months.map(() => '<td class="num nil">&#8211;</td>').join('')}
                  <td class="num">0.00</td></tr>`}
            </tbody>
            <tfoot>
              <tr class="tfoot-row">
                <td class="lbl">TOTAL DEDUCTED</td>
                ${months.map(s => `<td class="num">${money(s.total_deductions)}</td>`).join('')}
                <td class="num">${money(totalDeduct)}</td>
              </tr>
              <tr class="tfoot-row net-row-foot">
                <td class="lbl">NET PAYABLE</td>
                ${months.map(s => `<td class="num">${money(s.net_pay)}</td>`).join('')}
                <td class="num">${money(totalNet)}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        ${detailRows ? `
        <div class="pair-col">
          <div class="col-title detail-title">
            DEDUCTION DETAIL &mdash; WHAT KIND, WHY, AND IN WHICH MONTH
          </div>
          <table class="cute-table grid-table detail-table">
            <thead>
              <tr>
                <th class="lbl-h">Head</th>
                <th class="ctr-h">Type</th>
                <th class="lbl-h">Reason / Basis</th>
                <th class="tot-h">Total</th>
                <th class="ctr-h">State</th>
              </tr>
            </thead>
            <tbody>${detailRows}</tbody>
            <tfoot>
              <tr class="tfoot-row">
                <td class="lbl">TOTAL DEDUCTED</td>
                <td colspan="2"></td>
                <td class="num">${money(totalDeduct)}</td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>` : ''}
      </div>

      <div class="net-row">
        <div class="net-label">NET PAYABLE &mdash; ${months.length} MONTH${months.length === 1 ? '' : 'S'}</div>
        <div class="net-words">${esc(amountInWords(totalNet))}</div>
        <div class="net-amount">Rs. ${money(totalNet)}</div>
      </div>

      <div class="foot-row">
        <div class="foot-cell"><strong>${caption?.footNote !== undefined ? esc(caption.footNote) : `Batch: ${esc(batch.batch_no || '-')}`}</strong></div>
        <div class="foot-cell"><strong>Paid months:</strong> ${months.map(s => esc(monthName(s.month))).join(', ') || '-'}</div>
        <div class="foot-cell"><strong>Ref:</strong> ${esc(first.transaction_id || '-')}</div>
        <div class="foot-cell"><strong>Released by:</strong> ${esc(batch.created_by_name || '-')}</div>
      </div>
      ${first.remarks ? `<div class="remark"><strong>Remarks:</strong> ${esc(first.remarks)}</div>` : ''}

      <div class="sigs">
        <div class="sig"><div class="sig-line"></div><div class="sig-label">Employee Signature</div></div>
        <div class="sig">
          ${school?.accountant_signature ? `<img src="${school.accountant_signature}" class="sig-img"/>` : '<div class="sig-line"></div>'}
          <div class="sig-label">Accountant</div>
          ${school?.accountant_name ? `<div class="sig-name">${esc(school.accountant_name)}</div>` : ''}
        </div>
        <div class="sig"><div class="sig-line"></div><div class="sig-label">Principal / Authorised Signatory</div></div>
      </div>

      <div class="footer">
        <div class="footer-line"></div>
        <div class="footer-text">${esc(schoolName)} &bull; ${esc(staff.employee_name)} (${esc(staff.employee_code)}) &bull; ${esc(periodCovered)} &bull; This is a computer generated salary slip.</div>
      </div>
    </div>
  `;
};

/**
 * One row per payslip, so the same month cannot be printed twice.
 *
 * `buildSlip` adds up every row it is given - the totals, the NET PAYABLE, the
 * heading grid's column count - so a duplicated month silently inflates all of
 * them. Keyed on the payslip, not the month, because a cancelled slip and its
 * replacement are two real records and both belong on the page.
 */
const dedupeMonths = (months: BatchPayslipMonth[]): BatchPayslipMonth[] => {
  const seen = new Map<string, BatchPayslipMonth>();
  months.forEach(m => {
    const key = m.payslip_id ? `p${m.payslip_id}` : `${m.year}-${m.month}`;
    if (!seen.has(key)) seen.set(key, m);
  });
  return [...seen.values()].sort((a, b) => (a.year - b.year) || (a.month - b.month));
};

/**
 * Group a run's slips by staff member, oldest month first.
 *
 * One page per person, one column per month this batch settles for them. All of
 * a person's slips are collected rather than pushing them in one at a time: only
 * the first survived that way, so a five-month batch printed as "1 month".
 */
const groupByStaff = (slips: BatchPayslip[]): StaffSlip[] => {
  const byStaff = new Map<string, StaffSlip>();
  slips.forEach((s) => {
    const key = s.employee_code || String(s.payslip_id);
    let entry = byStaff.get(key);
    if (!entry) {
      entry = {
        employee_code: s.employee_code,
        employee_name: s.employee_name,
        designation: s.designation,
        department: s.department,
        staff_type: s.staff_type,
        phone: s.phone,
        // Teaching allocation, for the slip's reference line only.
        subjects: [...(s.subjects || [])],
        months: [],
      };
      byStaff.set(key, entry);
    }
    entry.months.push({ ...s });
  });
  return [...byStaff.values()].map(entry => ({
    ...entry,
    months: dedupeMonths(entry.months),
  }));
};

/**
 * Print one salary slip per staff member for a run.
 *
 * Same shape as `printCompactReceipt`: a throwaway window, hand-written HTML,
 * and the browser print dialog opens by itself. Returns false if the popup was
 * blocked, so the caller can warn instead of losing the slips.
 *
 * `claimed` is a window the caller already opened from inside the click handler.
 * Popup blockers only allow an opening during a user gesture, and the caller has
 * just spent several seconds awaiting the payment and the payslip fetch - so it
 * claims the window first and hands it over here rather than losing the slips to
 * the blocker.
 */
export const printPayslips = (
  detail: BatchSlipsDetail,
  school?: PrintSchoolProfile | null,
  claimed?: Window | null,
  caption?: PayslipCaption,
) => {
  if (!detail?.slips?.length) return false;

  const staff = groupByStaff(detail.slips);
  const html = `<!DOCTYPE html>
<html lang="ne">
<head>
<meta charset="UTF-8">
<title>Salary Slips - ${esc(detail.batch?.batch_no || 'Payroll')}</title>
<style>
  @page { size: A4 portrait; margin: 6mm !important; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { margin: 0 !important; padding: 0 !important; width: 100%; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    font-size: 8pt; color: #0f172a; line-height: 1.2;
    padding: 2mm !important; background: #ffffff;
  }
  @media print {
    html, body { margin: 0 !important; padding: 0 !important; }
    .noprint { display: none !important; }
    .slip { margin: 0 !important; box-shadow: none !important; }
    .slip + .slip { break-before: page; page-break-before: always; }
  }
  /* Two short blocks side by side, so a run of slips stays on one A4. */
  .two-col {
    display: grid; grid-template-columns: 1fr 1fr; gap: 2mm;
    align-items: start; margin-top: 1.5mm;
  }
  .two-col .pair-col { min-width: 0; }
  .two-col .detail-title { margin-top: 0; border-radius: 3pt 3pt 0 0; }
  .two-col .detail-title + .grid-table { border-top-left-radius: 0; border-top-right-radius: 0; }
  /* In half width the detail table's own columns need to be stated, or the
     fixed layout gives "Reason / Basis" whatever is left and it wraps to nothing. */
  .two-col .detail-table th.rowhead { width: 24%; }
  .two-col .detail-table .num.tot { width: 16%; }
  .detail-table td.when { display: block; font-size: 4.9pt; color: #94a3b8; line-height: 1.25; margin-top: 0.5pt; }

  .slip {
    border: 1.5pt solid #312e81; border-radius: 5pt; padding: 2.5mm 3mm;
    background: #ffffff; page-break-inside: avoid; break-inside: avoid;
    width: 100%; margin: 0 !important; box-shadow: 0 1pt 3pt rgba(0,0,0,0.08);
  }

  /* Letterhead */
  .letterhead {
    display: flex; align-items: center; gap: 7pt;
    padding: 3pt 6pt; border-radius: 4pt; color: #ffffff;
    background: linear-gradient(135deg, #312e81 0%, #4338ca 55%, #6366f1 100%);
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
    box-shadow: 0 2pt 6pt rgba(67,56,202,0.3);
  }
  .logo-big {
    width: 44pt; height: 44pt; border-radius: 5pt; object-fit: contain;
    background: rgba(255,255,255,0.22); border: 1.5pt solid rgba(255,255,255,0.55);
    padding: 2pt; flex-shrink: 0;
  }
  .logo-text {
    display: flex; align-items: center; justify-content: center;
    font-size: 26pt; font-weight: 900; color: #ffffff; line-height: 1;
  }
  .lh-text { flex: 1; min-width: 0; }
  .school-name { font-size: 14.5pt; font-weight: 900; letter-spacing: 0.3pt; line-height: 1.05; }
  .school-sub { font-size: 6.4pt; color: #c7d2fe; margin-top: 1pt; }
  .lh-right { text-align: right; flex-shrink: 0; }
  .slip-title { font-size: 9.5pt; font-weight: 900; letter-spacing: 1.1pt; }
  .slip-sub { font-size: 6pt; color: #a5b4fc; font-weight: 800; margin: 1pt 0 1.5pt; }
  .paid-badge {
    display: inline-block; background: linear-gradient(135deg, #059669, #10b981); color: #fff;
    padding: 2pt 8pt; border-radius: 8pt; font-weight: 900; font-size: 7.5pt; letter-spacing: 0.8pt;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }

  /* Meta bar */
  .meta-bar {
    display: grid; grid-template-columns: 2.4fr 1fr 1fr 1.1fr;
    background: linear-gradient(135deg, #eef2ff, #e0e7ff); border: 0.8pt solid #a5b4fc; border-radius: 3pt;
    margin-top: 1.5mm; font-size: 6.5pt; -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  .meta-col { padding: 2.5pt 5pt; border-right: 0.8pt solid #c7d2fe; min-width: 0; }
  .meta-col:last-child { border-right: none; }
  .meta-col strong { display: block; font-size: 5pt; color: #6366f1; font-weight: 800; letter-spacing: 0.4pt; }
  .meta-col span { font-weight: 800; color: #312e81; font-size: 6.8pt; white-space: nowrap; }

  /* Staff bar - one row, every field whole.

     This used to be a flex row that wrapped, which meant a long name
     pushed Contact down onto a second line and the slip read as though it had
     run out of space. Columns sized to their content, free to shrink when the
     name is long, and divided by a dotted rule instead of a gap: the strip now
     always stays on one line and every field stays readable. */
  .staff-bar {
    display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, auto); justify-content: space-between;
    margin-top: 1.5mm; overflow: hidden;
    border: 0.8pt solid #c7d2fe; border-left: 3pt solid #6366f1; border-radius: 3pt;
    font-size: 5.9pt; -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  .staff-bar > span {
    padding: 3pt 5pt; min-width: 0;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    border-right: 0.4pt dotted #c7d2fe;
  }
  .staff-bar > span:last-child { border-right: none; }
  .staff-bar strong { color: #6366f1; font-size: 5pt; text-transform: uppercase; font-weight: 800; }

  /* Subjects the person is allocated to. Reference only - the salary is one
     figure for the whole person, so nothing here implies a split.

     Kept on one line like the other strips, and the note is allowed to go first
     rather than pushing the chips off the edge. A teacher with a dozen subjects
     used to wrap this to three rows and cost the slip most of its page. */
  .subjects {
    display: flex; align-items: baseline; gap: 5pt; flex-wrap: nowrap; overflow: hidden;
    padding: 3pt 5pt; margin-top: 1mm; border: 0.5pt dashed #c7d2fe; border-radius: 3pt;
    font-size: 6pt; -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  .subj-label { font-size: 5.5pt; text-transform: uppercase; letter-spacing: 0.4pt; font-weight: 800; color: #6366f1; white-space: nowrap; flex: none; }
  .subj-items { display: flex; gap: 3pt; flex-wrap: nowrap; min-width: 0; overflow: hidden; }
  .subj-chip {
    padding: 1pt 4pt; border-radius: 999px; background: #eef2ff; border: 0.4pt solid #c7d2fe;
    color: #312e81; font-weight: 700; font-size: 5.8pt; white-space: nowrap; flex: none;
  }
  .subj-chip i { font-style: normal; color: #6366f1; font-weight: 600; }
  .subj-note { font-size: 5pt; color: #94a3b8; font-style: italic; white-space: nowrap; flex: none; margin-left: auto; }

  /* Month-by-month and deduction-detail tables */
  .month-table .lbl-h, .detail-table .lbl-h {
    text-align: left; width: auto; background: #f1f5f9; padding: 2.5pt 3pt;
    font-weight: 800; font-size: 5.5pt; text-transform: uppercase; letter-spacing: 0.2pt;
    color: #475569; border-bottom: 0.8pt solid #cbd5e1; border-left: 0.4pt solid #e2e8f0;
  }
  .month-table .ctr-h, .detail-table .ctr-h {
    text-align: center; background: #f1f5f9; padding: 2.5pt 3pt; width: auto;
    font-weight: 800; font-size: 5.5pt; text-transform: uppercase; letter-spacing: 0.2pt;
    color: #475569; border-bottom: 0.8pt solid #cbd5e1; border-left: 0.4pt solid #e2e8f0;
  }
  .month-table th.rowhead, .month-table td.lbl { width: 17%; }
  .detail-table th.rowhead { width: 18%; }
  .month-table tbody td, .detail-table tbody td {
    padding: 1.6pt 2.5pt; border-bottom: 0.4pt solid #e0e7ff; border-left: 0.4pt solid #f1f5f9;
  }
  .detail-table tbody td { text-align: left; font-size: 5.4pt; color: #475569; }
  .detail-table tbody td.why { color: #64748b; word-break: break-word; }
  .month-table tbody td.strong-month { font-weight: 800; color: #1e293b; }
  .month-table tbody td.neg { color: #dc2626; }
  .month-table tbody td.net { font-weight: 800; color: #047857; }
  .month-table tbody td.ctr, .detail-table tbody td.ctr { text-align: center; }
  .pill {
    display: inline-block; padding: 0.5pt 4pt; border-radius: 999px;
    font-size: 5pt; font-weight: 800; text-transform: uppercase; letter-spacing: 0.2pt;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  .pill.ok { background: #d1fae5; color: #047857; }
  .pill.wait { background: #fef3c7; color: #b45309; }

  /* Two-column breakdown */
  .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 3mm; margin-top: 1.5mm; }
  .col-title {
    background: linear-gradient(135deg, #312e81, #4338ca); color: #fff; padding: 1.5pt 4pt;
    border-radius: 3pt 3pt 0 0; font-size: 5.6pt; font-weight: 800; letter-spacing: 0.5pt;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  .detail-title { border-radius: 3pt; margin-top: 1.5mm; }

  /* "Salary for <month>" strip - the answer to "which month is this for?" */
  .period-strip {
    display: flex; align-items: stretch; gap: 8pt; margin-top: 1.5mm;
    border: 0.8pt solid #a5b4fc; border-radius: 3pt; overflow: hidden;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  /* Sized by its own text instead of a fixed 88pt, and never wrapping: the period
     "Baisakh 2083 - Ashwin 2083 BS (6 months)" used to fold onto two lines inside
     a fixed box and push the four figures out of line with each other. */
  .ps-head {
    flex: none; padding: 3pt 6pt; background: linear-gradient(135deg, #312e81, #4338ca);
    color: #fff; display: flex; flex-direction: column; justify-content: center;
    white-space: nowrap;
  }
  .ps-label { font-size: 5pt; font-weight: 800; letter-spacing: 0.6pt; color: #c7d2fe; }
  .ps-period { font-size: 6.6pt; font-weight: 900; line-height: 1.15; margin-top: 1pt; }
  .ps-figs { flex: 1; display: flex; flex-wrap: nowrap; background: #f8fafc; }
  .ps-fig {
    flex: 1 1 0; min-width: 0; padding: 3pt 6pt; display: flex; flex-direction: column;
    border-left: 0.6pt solid #e0e7ff;
  }
  .ps-fig span { font-size: 5.5pt; color: #64748b; font-weight: 700; text-transform: uppercase; letter-spacing: 0.2pt; white-space: nowrap; }
  .ps-fig b { font-size: 7.6pt; font-weight: 900; color: #1e293b; font-family: 'Consolas', 'Monaco', monospace; margin-top: 1pt; white-space: nowrap; }
  .ps-fig b i { font-style: normal; }
  .ps-fig.em b, .ps-fig b .em { color: #047857; }

  /* The grid: headings down the left, months across the top. */
  .grid-table {
    width: 100%; border-collapse: collapse; font-size: 5.6pt; line-height: 1.15;
    table-layout: fixed; border: 0.5pt solid #c7d2fe;
  }
  .grid-table thead th {
    background: #f1f5f9; padding: 1.8pt 2.5pt; text-align: right;
    font-weight: 800; font-size: 5.5pt; text-transform: uppercase; letter-spacing: 0.2pt;
    color: #475569; border-bottom: 0.8pt solid #cbd5e1; border-left: 0.4pt solid #e2e8f0;
  }
  .grid-table thead th.mhead { width: auto; }
  .grid-table th.rowhead, .grid-table td.lbl {
    text-align: left; font-weight: 600; width: 24%;
    padding: 2pt 5pt; border-bottom: 0.4pt solid #e0e7ff;
    word-break: break-word; hyphens: auto;
  }
  .grid-table tbody tr:nth-child(even) th.rowhead,
  .grid-table tbody tr:nth-child(even) td {
    background: #f5f3ff; -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  .grid-table tbody td {
    padding: 2pt 3pt; border-bottom: 0.4pt solid #e0e7ff; border-left: 0.4pt solid #f1f5f9;
  }
  .grid-table thead .rowhead, .grid-table thead .tot-h { width: 24%; }
  .grid-table thead .tot-h { text-align: right; background: #e0e7ff; color: #312e81; }
  .grid-table tbody td.num {
    text-align: right; font-variant-numeric: tabular-nums;
    font-family: 'Consolas', 'Monaco', monospace; font-weight: 700;
  }
  .grid-table td.num.nil { color: #cbd5e1; font-weight: 400; }
  .grid-table tbody td.num.tot {
    background: #f8fafc; border-left: 0.8pt solid #c7d2fe; color: #312e81;
  }
  .grid-table tbody td.num.tot.part { border-left-style: dashed; }
  .num { text-align: right; }
  .mono { font-family: 'Consolas', 'Monaco', monospace; font-size: 6pt; }
  .red { color: #dc2626; }
  .strong { font-weight: 900; color: #047857; }
  .tfoot-row td {
    padding: 2pt 4pt; border-top: 1.5pt solid #4338ca;
    background: linear-gradient(135deg, #eef2ff, #e0e7ff); font-weight: 900; color: #312e81;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  .tfoot-row.net-row-foot td {
    border-top: 0.8pt solid #059669; color: #047857;
    background: linear-gradient(135deg, #ecfdf5, #d1fae5);
  }

  /* Net payable */
  .net-row {
    display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 8pt;
    margin-top: 1.5mm; padding: 3pt 7pt; border: 1pt solid #059669; border-radius: 4pt;
    background: linear-gradient(135deg, #ecfdf5, #d1fae5);
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  .net-label { font-size: 6.4pt; font-weight: 900; color: #047857; letter-spacing: 0.5pt; }
  .net-words { font-size: 6pt; font-style: italic; color: #065f46; text-align: right; }
  .net-amount { font-size: 11.5pt; font-weight: 900; color: #059669; font-family: 'Consolas', 'Monaco', monospace; }

  /* Same one-row treatment as the staff strip - "Paid months" grows with the
     length of the period, and a six-month run was enough to wrap this onto two
     lines and put the signature block a row lower than intended. */
  .foot-row {
    display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, auto); justify-content: space-between;
    margin-top: 1mm; font-size: 5.6pt; color: #475569; gap: 0;
  }
  .foot-cell { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .foot-cell strong { color: #6366f1; text-transform: uppercase; font-weight: 800; }
  .remark { margin-top: 0.8mm; font-size: 5.6pt; color: #475569; }

  /* Signatures */
  .sigs { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8pt; margin-top: 2mm; }
  .sig { text-align: center; }
  .sig-line { border-bottom: 1.5pt solid #94a3b8; height: 11pt; margin-bottom: 2pt; }
  .sig-img { max-height: 13pt; max-width: 55pt; object-fit: contain; margin-bottom: 1pt; }
  .sig-label { font-size: 5.2pt; font-weight: 800; color: #6366f1; text-transform: uppercase; letter-spacing: 0.3pt; }
  .sig-name { font-size: 6pt; font-weight: 800; color: #312e81; }

  /* Footer */
  .footer { text-align: center; margin-top: 1mm; padding-top: 1pt; }
  .footer-line { height: 1.5pt; background: linear-gradient(90deg, transparent, #6366f1, transparent); margin-bottom: 1pt; }
  .footer-text { font-size: 6pt; font-weight: 800; color: #4338ca; }
</style>
</head>
<body>
  <div class="noprint" style="margin-bottom:14px;display:flex;gap:8px;align-items:center">
    <button onclick="window.print()" style="padding:8px 18px;border-radius:999px;border:0;background:#0ea5e9;color:#fff;font-weight:700;cursor:pointer">Print</button>
    <button onclick="window.close()" style="padding:8px 18px;border-radius:999px;border:0;background:#e2e8f0;color:#334155;font-weight:700;cursor:pointer">Close</button>
    <span style="font-size:11px;color:#64748b">Cancel ma print bhaina &mdash; yo window yahilekhai bascha, feri print garna milcha.</span>
  </div>
  ${staff.map((s) => buildSlip(s, detail, school, caption)).join('')}
  <script>
    window.onload = function() {
      window.focus();
      window.print();
    };
  </script>
</body>
</html>`;

  const win = claimed && !claimed.closed
    ? claimed
    : window.open('', '_blank', 'width=950,height=850');
  if (!win) return false;
  win.document.open();
  win.document.write(html);
  win.document.close();
  return true;
};

/* ---------------------------------------------------------------------------
   One staff member, every month, one page - printed from the payslips list.

   A batch slip answers "what did this release pay". This answers the other
   question the same page is asked at the signing table: "kati month samma ko
   salary payeko, sabai dekhna". The markup is the batch printer's, unchanged -
   month-by-month ledger, earnings and deductions heading by heading, net in
   words, signatures - so a statement and a payslip read the same, and a figure
   cannot be formatted two different ways on the two documents.
--------------------------------------------------------------------------- */

/** The staff details a slip's header names, which the payslip list omits. */
export interface StatementStaff {
  employee_code: string;
  employee_name: string;
  designation: string;
  department: string;
  staff_type: string;
  phone: string;
}

/**
 * The deduction detail behind a month's total, for the detail table.
 *
 * Three layers, most trustworthy first: the itemised lines the payroll engine
 * wrote, then the lines still awaiting approval (printed and flagged, so money
 * that is going to be taken is visible before it is taken), then the headings
 * stored in the payslip's own JSON for slips old enough to predate the engine.
 * The last layer carries `origin: 'payslip'`, which the printer shows - a reader
 * deserves to know the split came from stored headings rather than from a line
 * someone entered.
 */
const deductionDetailsOf = (s: Payslip): PayslipDeductionLine[] => {
  const out: PayslipDeductionLine[] = [];
  (s.deduction_lines || []).forEach(l => out.push({
    label: l.label,
    amount: n(l.amount),
    category: l.category || '',
    source: l.source || '',
    reason: l.reason || '',
    status: l.status || 'Applied',
    origin: 'line',
  }));
  (s.pending_deductions || []).forEach(l => out.push({
    label: l.label,
    amount: n(l.amount),
    category: '',
    source: l.source || '',
    reason: l.reason || '',
    status: 'Pending',
    origin: 'line',
  }));
  if (!out.length) {
    lineItems(s.deductions).forEach(r => out.push({
      label: r.label,
      amount: r.amount,
      category: '',
      source: '',
      reason: '',
      status: 'Applied',
      origin: 'payslip',
    }));
  }
  return out;
};

/**
 * Print one page covering every month a staff member has a payslip for.
 *
 * Cancelled slips are left out: they are not money that moved, and a total that
 * included them would not match the bank. Returns false when there is nothing to
 * print or the popup was blocked, so the caller can say so rather than looking
 * like it worked.
 */
export const printEmployeeStatement = (
  staff: StatementStaff,
  slips: Payslip[],
  school?: PrintSchoolProfile | null,
  claimed?: Window | null,
) => {
  const months = slips
    .filter(s => (s.status || '').toLowerCase() !== 'cancelled')
    .sort((a, b) => (a.year - b.year) || (a.month - b.month));
  if (!months.length) return false;

  const paid = months.filter(s => (s.status || '').toLowerCase() === 'paid');
  const lastPaid = paid[paid.length - 1] || months[months.length - 1];

  const first = months[0];
  const last = months[months.length - 1];
  const span = `${monthName(first.month)} ${first.year} - ${monthName(last.month)} ${last.year} BS`;

  const batchLike = {
    batch_no: '',
    payment_date: lastPaid.payment_date,
    payment_date_bs: lastPaid.payment_date_bs || '',
    payment_mode: lastPaid.payment_mode || '',
    transaction_id: lastPaid.transaction_id || '',
    remarks: '',
    created_by_name: '',
    total_amount: months.reduce((t, s) => t + n(s.net_pay), 0),
  } as unknown as PaymentBatch;

  const detail: BatchSlipsDetail = {
    batch: batchLike,
    slips: months.map(s => ({
      payslip_id: s.id,
      payslip_no: s.payslip_no,
      year: s.year,
      month: s.month,
      basic_salary: n(s.basic_salary),
      allowances: (s.allowances || {}) as Record<string, number>,
      deductions: (s.deductions || {}) as Record<string, number>,
      deduction_details: deductionDetailsOf(s),
      total_allowances: n(s.total_allowances),
      total_deductions: n(s.total_deductions),
      gross_pay: n(s.gross_pay),
      net_pay: n(s.net_pay),
      status: s.status || '',
      payment_date: s.payment_date,
      payment_date_bs: s.payment_date_bs || '',
      payment_mode: s.payment_mode || '',
      transaction_id: s.transaction_id || '',
      remarks: s.remarks || '',
      employee_code: staff.employee_code,
      employee_name: staff.employee_name,
      designation: staff.designation,
      department: staff.department,
      staff_type: staff.staff_type,
      phone: staff.phone,
      subjects: [],
    })),
  };

  return printPayslips(detail, school, claimed, {
    subtitle: span,
    footNote: paid.length
      ? `${paid.length} of ${months.length} month(s) settled`
      : 'Nothing settled yet',
  });
};