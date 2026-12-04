import { amountInWords } from './numberToWords';
import { concessionParts } from './money';

const BS_MONTHS = ['Baisakh', 'Jestha', 'Ashadh', 'Shrawan', 'Bhadra', 'Ashwin', 'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra'];
const monthIdx = (m: string) => { const i = BS_MONTHS.indexOf(m); return i >= 0 ? i : 99; };

/** Escape student/school/remarks text before it becomes receipt HTML. */
const esc = (value: unknown): string => String(value ?? '').replace(/[&<>"']/g, ch => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[ch] as string));

/** Benefit code -> receipt wording. Mirrors the choices in fees/money.py. */
const BENEFIT_LABEL: Record<string, string> = {
  plain: 'Discount',
  scholarship: 'Scholarship',
  sibling: 'Sibling Discount',
  merit: 'Merit / Academic Scholarship',
  staff_child: 'Staff Child Concession',
  early_payment: 'Early Payment Discount',
  annual_payment: 'Annual Payment Discount',
  transport: 'Transport Concession',
  hostel: 'Hostel Concession',
  concession: 'Special Concession',
  waiver: 'Fee Waiver',
  fine_waiver: 'Fine Waiver',
};

export interface PrintReceiptData {
  school_name?: string;
  school_address?: string;
  school_phone?: string;
  school_email?: string;
  receipt_no?: string;
  payment_no?: string;
  date_bs?: string;
  payment_time?: string;
  created_at_time?: string;
  payment_mode?: string;
  student_name?: string;
  class_name?: string;
  section_name?: string;
  admission_no?: string;
  student_admission?: string;
  roll_no?: string;
  items?: Array<{
    fee_head?: string;
    fee_head_name?: string;
    month?: string;
    total?: number;
    gross?: number;
    gross_amount?: number;
    amount?: number;
    net?: number;
    net_payable?: number;
    fine?: number;
    fine_waived?: number;
    /** This payment's own (counter) discount share on the line. */
    counter_discount?: number;
    discount_applied_this_payment?: number;
    benefit_type?: string;
    benefit_label?: string;
    paid_now?: number;
    paid?: number;
    advance_amount?: number;
    remaining?: number;
    due?: number;
    due_after?: number;
  }>;
  total_fee?: number;
  discount?: number;
  fine?: number;
  fine_waived?: number;
  /** Reductions split by benefit, so the print names each one. */
  benefit_lines?: Array<{ benefit_type: string; label: string; total: number }>;
  total_payable?: number;
  received?: number;
  amount?: number;
  amount_in_words?: string;
  bill_remaining_due?: number;
  received_by_name?: string;
  remarks?: string;
  status?: string;
  receipt_footer?: string;
}

export interface PrintSchoolProfile {
  name?: string;
  address?: string;
  phone?: string;
  email?: string;
  logo?: string | null;
  accountant_signature?: string | null;
  accountant_name?: string;
  receipt_footer?: string;
}

/**
 * Open a printable fee receipt.
 *
 * Returns false when the browser blocked the popup, so a caller can tell the
 * cashier to allow popups instead of watching nothing happen. (It used to
 * return undefined either way, which left a blocked print looking identical to
 * a successful one.)
 *
 * `targetWindow` exists because of how browsers decide what counts as a user
 * gesture: a popup opened from inside a click handler is allowed, but the same
 * call after an `await`, or from a `setTimeout`, is treated as unsolicited and
 * blocked. Paying a fee needs the server round trip first, so the caller opens
 * the window synchronously on click and hands the reference in here to fill.
 */
export const printCompactReceipt = (
  data: PrintReceiptData,
  school?: PrintSchoolProfile | null,
  targetWindow?: Window | null,
): boolean => {
  if (!data) return false;
  const win = targetWindow || window.open('', '_blank', 'width=950,height=850');
  if (!win || win.closed) return false;

  const rawItems = data.items || [];

  // Group consecutive months for the same fee head into one row
  const groupItems = (items: typeof rawItems) => {
    const byHead = new Map<string, typeof rawItems>();
    for (const item of items) {
      const rawHead = item.fee_head;
      const head = (rawHead !== undefined && rawHead !== null && String(rawHead).trim() !== '' && !isNaN(Number(rawHead)))
        ? (item.fee_head_name || 'Fee')
        : (item.fee_head || item.fee_head_name || 'Fee');
      if (!byHead.has(head)) byHead.set(head, []);
      byHead.get(head)!.push(item);
    }
    const gVal = (x: typeof rawItems[0]) => Number(x.gross_amount ?? x.gross ?? x.total ?? x.amount ?? 0);
    const nVal = (x: typeof rawItems[0]) => {
      if (x.net_payable !== undefined && x.net_payable !== null) return Number(x.net_payable) || 0;
      if (x.net !== undefined && x.net !== null) return Number(x.net) || 0;
      const gross = gVal(x);
      const discount = Number((x as any).discount || 0) || 0;
      const netFine = Math.max(Number((x as any).fine || 0) - Number((x as any).fine_waived || 0), 0);
      return gross - discount + netFine;
    };
    const pVal = (x: typeof rawItems[0]) => Number(x.paid_now ?? x.paid ?? (Number(x.amount || 0) + Number(x.advance_amount || 0) + Number(x.fine || 0)));
    const rVal = (x: typeof rawItems[0]) => Number(x.remaining ?? x.due ?? x.due_after ?? 0);
    // `net` is the backend's per-line snapshot and already includes fine minus
    // waiver. Subtracting the fine again here made the Net column disagree with
    // Total Payable whenever a fine existed.

    const grouped: Array<{
      fee_head: string;
      monthLabel: string;
      gross: number;
      discount: number;
      discountPct: number | null;
      benefitType: string;
      benefitName: string;
      net: number;
      paid_now: number;
      remaining: number;
      count: number;
    }> = [];
    for (const [, headItems] of byHead) {
      const sorted = [...headItems].sort((a, b) => {
        const ma = monthIdx((a.month || '').trim());
        const mb = monthIdx((b.month || '').trim());
        return ma - mb;
      });
      let run: typeof headItems = [];
      const flush = () => {
        if (run.length === 0) return;
        const sum = (fn: (x: typeof rawItems[0]) => number) => run.reduce((s, x) => s + fn(x), 0);
        const discOf = (x: typeof rawItems[0]) => Number((x as any).discount || 0) || 0;
        const discTotal = sum(discOf);
        const discRows = run.filter((x) => discOf(x) > 0);
        const firstDisc = (discRows[0] as any) || null;
        const pctRates = [...new Set(discRows
          .filter((x: any) => String(x.discount_type || '').toLowerCase() === 'percentage')
          .map((x: any) => String(Number(x.discount_value || 0))))];
        const allPct = discRows.length > 0 && pctRates.length === 1
          && discRows.every((x: any) => String(x.discount_type || '').toLowerCase() === 'percentage');
        const row = {
          discount: discTotal,
          discountPct: allPct ? Number(pctRates[0]) : null,
          benefitType: String(firstDisc?.benefit_type || 'plain'),
          benefitName: (firstDisc?.benefit_label || '').trim() || BENEFIT_LABEL[String(firstDisc?.benefit_type || 'plain')] || (discTotal > 0 ? 'Discount' : ''),
        };
        const feeNet = Math.max(sum(nVal), 0);
        // Paid is the FULL amount applied by this transaction (cash + consumed
        // advance, including any fine cash). Stripping the fine out hid part of
        // the collection and made the total disagree with Amount Received.
        const feePaid = Math.max(sum(pVal), 0);
        if (run.length === 1) {
          grouped.push({
            fee_head: run[0].fee_head || run[0].fee_head_name || 'Fee',
            monthLabel: (run[0].month || '').trim() || '-',
            gross: sum(gVal),
            ...row,
            net: feeNet,
            paid_now: feePaid,
            remaining: sum(rVal),
            count: 1,
          });
        } else {
          const first = (run[0].month || '').trim();
          const last = (run[run.length - 1].month || '').trim();
          grouped.push({
            fee_head: run[0].fee_head || run[0].fee_head_name || 'Fee',
            monthLabel: `${first} – ${last} (${run.length})`,
            gross: sum(gVal),
            ...row,
            net: feeNet,
            paid_now: feePaid,
            remaining: sum(rVal),
            count: run.length,
          });
        }
        run = [];
      };
      for (const it of sorted) {
        const mi = monthIdx((it.month || '').trim());
        if (run.length === 0) { run.push(it); continue; }
        const prevMi = monthIdx((run[run.length - 1].month || '').trim());
        const bothBlank = !(it.month || '').trim() && !(run[run.length - 1].month || '').trim();
        if (bothBlank || (mi >= 0 && prevMi >= 0 && mi === prevMi + 1)) {
          run.push(it);
        } else {
          flush();
          run.push(it);
        }
      }
      flush();
    }
    return grouped.sort((a, b) => {
      const ma = monthIdx(a.monthLabel.split(' – ')[0].split(' (')[0]);
      const mb = monthIdx(b.monthLabel.split(' – ')[0].split(' (')[0]);
      return ma - mb;
    });
  };

  const groupedItems = groupItems(rawItems);

  const totalGross = groupedItems.reduce((s, i) => s + i.gross, 0);
  const totalDiscount = groupedItems.reduce((s, i) => s + i.discount, 0);
  const totalNet = groupedItems.reduce((s, i) => s + i.net, 0);
  const totalPaidNow = groupedItems.reduce((s, i) => s + i.paid_now, 0);
  const totalDue = groupedItems.reduce((s, i) => s + i.remaining, 0);

  const fineVal = Number(data.fine || 0);
  const fineWaivedVal = Number(data.fine_waived || 0);

  /**
   * One row per kind of reduction, derived from the lines themselves.
   *
   * Preferred over `benefit_lines` from the caller so the printed figures are
   * guaranteed to be the same ones as the line table above - a receipt whose
   * summary disagrees with its own itemised list is worse than no breakdown.
   *
   * Discount ra Scholarship xuttai — "Discount" sadhai aaphnai row ma
   * (named benefits jastai Scholarship chhuttai label le chininchan). A line can
   * carry BOTH: a named benefit already on the charge and a discount keyed in
   * at the counter for this payment. The backend snapshots the counter share
   * (`discount_applied_this_payment`), so each lands in its own row.
   */
  const forceDiscount = (item: any) => {
    const custom = String(item.benefit_label || '').trim();
    const t = String(item.benefit_type || '');
    return Boolean(custom) || (Boolean(BENEFIT_LABEL[t] && t !== 'plain'));
  };
  const counterShare = (item: any) => Number(
    (item as any).counter_discount ?? (item as any).discount_applied_this_payment ?? 0,
  ) || 0;
  const plainDiscount = rawItems.reduce((s, item) => {
    const { base, counter } = concessionParts((item as any).discount, counterShare(item));
    const plainBase = forceDiscount(item) ? 0 : base;
    return s + plainBase + counter;
  }, 0);
  const reductions = (() => {
    const byKey = new Map<string, { label: string; total: number }>();
    for (const item of rawItems) {
      const { base } = concessionParts((item as any).discount, counterShare(item));
      if (base <= 0) continue;
      if (!forceDiscount(item)) continue;
      const custom = String((item as any).benefit_label || '').trim();
      const type = String((item as any).benefit_type || 'plain');
      const key = custom ? `${type}:${custom}` : type;
      const entry = byKey.get(key) || { label: custom || BENEFIT_LABEL[type] || 'Discount', total: 0 };
      entry.total += base;
      byKey.set(key, entry);
    }
    return [...byKey.values()].sort((a, b) => b.total - a.total);
  })();
  const totalReduction = reductions.reduce((s, r) => s + r.total, 0) + plainDiscount;

  const receivedVal = Number(data.received ?? data.amount ?? totalPaidNow);
  const payableVal = Number(data.total_payable ?? (totalGross - totalReduction + fineVal - fineWaivedVal));
  // `!= null`, not truthiness. A fully settled bill legitimately reports a
  // remaining due of 0, and a truthiness test treated that 0 as "not supplied"
  // and fell back to re-deriving the shortfall as payable - received - which is
  // only the same figure for a full settlement and wrong for a part payment.
  const dueVal = data.bill_remaining_due != null
    ? Math.max(Number(data.bill_remaining_due) || 0, 0)
    : Math.max(payableVal - receivedVal, 0);

  const words = data.amount_in_words || amountInWords(receivedVal);

  const schoolName = data.school_name || school?.name || 'Little Angel school';
  const schoolAddr = data.school_address || school?.address || 'Dang Ghorahi Nepal';
  const schoolPhone = data.school_phone || school?.phone || '9847802270';
  const schoolEmail = school?.email || 'kiran.14r@gmail.com';
  const cashierName = data.received_by_name || 'admin';

  const buildCopy = (copyLabel: string) => `
    <div class="rcp-card">
      <div class="header">
        <div class="header-left">
          <div class="logo-box">
            ${school?.logo ? `<img src="${esc(school.logo)}" alt="Logo" class="logo-img"/>` : `<div class="logo-text">${esc(schoolName.charAt(0))}</div>`}
          </div>
          <div>
            <div class="school-name">${esc(schoolName)}</div>
            <div class="school-sub">${esc(schoolAddr)} &nbsp;|&nbsp; &#128222; ${esc(schoolPhone)}</div>
          </div>
        </div>
        <div class="header-right">
          <div class="rcp-title">STUDENT FEE RECEIPT</div>
          <div class="rcp-copy">${esc(copyLabel)}</div>
          <span class="paid-badge">${esc(String(data.status || 'Active').toLowerCase() === 'active' ? 'PAID' : String(data.status || 'Active').toUpperCase())}</span>
        </div>
      </div>

      <div class="meta-bar">
        <div class="meta-col"><strong>RECEIPT NO</strong><span>${esc(data.receipt_no || data.payment_no || 'N/A')}</span></div>
        <div class="meta-col"><strong>DATE (BS)</strong><span>${esc(data.date_bs || '-')}</span></div>
        <div class="meta-col"><strong>TIME</strong><span>${esc(data.payment_time || data.created_at_time || '-')}</span></div>
        <div class="meta-col"><strong>MODE</strong><span>${esc(data.payment_mode || 'Cash')}</span></div>
      </div>

      <div class="student-bar">
        <span><strong>Student:</strong> ${esc(data.student_name || '-')}</span>
        <span><strong>Class:</strong> ${esc(data.class_name || '-')}${data.section_name ? ' - ' + esc(data.section_name) : ''}</span>
        <span><strong>Adm:</strong> ${esc(data.admission_no || data.student_admission || '-')}</span>
        <span><strong>Roll:</strong> ${esc(data.roll_no || '-')}</span>
      </div>

      <table class="cute-table fee-table">
        <thead>
          <tr>
            <th style="width:20px; text-align:center;">#</th>
            <th>Fee Heading</th>
            <th>Month</th>
            <th class="right">Gross</th>
            <th class="right">Net</th>
            <th class="right">Paid This Time</th>
            <th class="right">Due</th>
          </tr>
        </thead>
        <tbody>
          ${groupedItems.length === 0 ? '<tr><td colspan="7" style="text-align:center; color:#94a3b8; padding:6px;">No fee items</td></tr>' : ''}
          ${groupedItems.map((item, i) => `
            <tr>
              <td style="text-align:center;" class="mono">${i + 1}</td>
              <td style="font-weight:600;">${esc(item.fee_head)}</td>
              <td style="color:#2563eb; font-weight:500;">${esc(item.monthLabel)}</td>
              <td class="num">Rs. ${item.gross.toFixed(2)}</td>
              <td class="num">Rs. ${item.net.toFixed(2)}</td>
              <td class="num green">Rs. ${item.paid_now.toFixed(2)}</td>
              <td class="num ${item.remaining > 0 ? 'red' : ''}">Rs. ${item.remaining.toFixed(2)}</td>
            </tr>
          `).join('')}
        </tbody>
        <tfoot>
          <tr class="tfoot-row">
            <td colSpan="3" style="text-align:right; font-weight:800; color:#1e40af; font-size:6.5pt; text-transform:uppercase;">TOTAL</td>
            <td class="num">Rs. ${totalGross.toFixed(2)}</td>
            <td class="num">Rs. ${totalNet.toFixed(2)}</td>
            <td class="num green">Rs. ${totalPaidNow.toFixed(2)}</td>
            <td class="num ${totalDue > 0 ? 'red' : ''}">Rs. ${totalDue.toFixed(2)}</td>
          </tr>
        </tfoot>
      </table>

      <div class="summary-row">
        <div class="words-box">
          <div class="words-label">AMOUNT IN WORDS</div>
          <div class="words-val">${esc(words)}</div>
          ${data.remarks ? `<div style="font-size:6pt; color:#475569; margin-top:2pt;"><strong>Remarks:</strong> ${esc(data.remarks)}</div>` : ''}
        </div>
        <div class="summary-box">
          <div class="sum-row"><span>Gross Fee</span><span>Rs. ${totalGross.toFixed(2)}</span></div>
          <div class="sum-row"><span>Discount</span><span class="green">- Rs. ${plainDiscount.toFixed(2)}</span></div>
          ${reductions.map(r => `<div class="sum-row"><span>${esc(r.label)}</span><span class="green">- Rs. ${r.total.toFixed(2)}</span></div>`).join('')}
          <div class="sum-row"><span>Fine</span><span class="red">+ Rs. ${fineVal.toFixed(2)}</span></div>
          ${fineWaivedVal > 0 ? `<div class="sum-row"><span>Fine Waiver</span><span class="green">- Rs. ${fineWaivedVal.toFixed(2)}</span></div>` : ''}
          <div class="sum-row bold-row"><span>Total Payable</span><span>Rs. ${payableVal.toFixed(2)}</span></div>
          <div class="sum-row received-row"><span>Amount Received</span><span>Rs. ${receivedVal.toFixed(2)}</span></div>
          ${dueVal > 0 ? `<div class="sum-row due-row"><span>This Bill Remaining Due</span><span class="red">Rs. ${dueVal.toFixed(2)}</span></div>` : ''}
        </div>
      </div>

      <div class="sigs">
        <div class="sig"><div class="sig-line"></div><div class="sig-label">Received By</div><div class="sig-name">${esc(cashierName)}</div></div>
        <div class="sig"><div class="sig-line"></div><div class="sig-label">Cashier</div></div>
        <div class="sig">
          ${school?.accountant_signature ? `<img src="${esc(school.accountant_signature)}" class="sig-img"/>` : '<div class="sig-line"></div>'}
          <div class="sig-label">Authorized Signature</div>
          ${school?.accountant_name ? `<div class="sig-name">${esc(school.accountant_name)}</div>` : ''}
        </div>
      </div>

      <div class="footer">
        <div class="footer-line"></div>
        <div class="footer-text">${esc(schoolName)} &bull; Receipt ${esc(data.receipt_no || data.payment_no || '')} &bull; ${esc(data.receipt_footer || 'Thank you!')}</div>
      </div>
    </div>
  `;

  const html = `<!DOCTYPE html>
<html lang="ne">
<head>
<meta charset="UTF-8">
<title>Receipt - ${esc(data.receipt_no || data.payment_no || 'Receipt')}</title>
<style>
  @page { size: A4 portrait; margin: 0 !important; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { margin: 0 !important; padding: 0 !important; width: 100%; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    font-size: 7.5pt;
    color: #0f172a;
    line-height: 1.2;
    padding: 3mm 3mm 3mm 3mm !important;
    background: #ffffff;
  }
  @media print {
    html, body { margin: 0 !important; padding: 0 !important; }
    .rcp-card { margin: 0 !important; }
  }
  .rcp-card {
    border: 1.5pt solid #312e81;
    border-radius: 5pt;
    padding: 3mm 4mm;
    background: #ffffff;
    page-break-inside: avoid;
    break-inside: avoid;
    width: 100%;
    margin: 0 !important;
    box-shadow: 0 1pt 3pt rgba(0,0,0,0.08);
  }
  .rcp-card + .rcp-card {
    margin-top: 2mm;
    border-top: 1.5pt dashed #6366f1;
    padding-top: 2mm;
  }

  /* Header */
  .header {
    display: flex; justify-content: space-between; align-items: center;
    background: linear-gradient(135deg, #312e81 0%, #4338ca 50%, #6366f1 100%);
    padding: 5pt 10pt; border-radius: 4pt; color: #ffffff;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
    box-shadow: 0 2pt 6pt rgba(67,56,202,0.3);
  }
  .header-left { display: flex; align-items: center; gap: 7pt; }
  .logo-box { width: 26pt; height: 26pt; background: rgba(255,255,255,0.25); border-radius: 4pt; display: flex; align-items: center; justify-content: center; overflow: hidden; flex-shrink: 0; backdrop-filter: blur(2pt); }
  .logo-img { width: 100%; height: 100%; object-fit: cover; }
  .logo-text { font-size: 14pt; font-weight: 900; color: #ffffff; }
  .school-name { font-size: 11pt; font-weight: 900; letter-spacing: 0.3pt; line-height: 1.1; text-shadow: 0 1pt 2pt rgba(0,0,0,0.2); }
  .school-sub { font-size: 6.5pt; color: #c7d2fe; }
  .header-right { text-align: right; }
  .rcp-title { font-size: 8.5pt; font-weight: 900; letter-spacing: 1.2pt; text-shadow: 0 1pt 2pt rgba(0,0,0,0.2); }
  .rcp-copy { font-size: 5.5pt; color: #a5b4fc; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5pt; }
  .paid-badge { background: linear-gradient(135deg, #059669, #10b981); color: #fff; padding: 2pt 7pt; border-radius: 8pt; font-weight: 900; font-size: 7pt; letter-spacing: 0.8pt; -webkit-print-color-adjust: exact; print-color-adjust: exact; box-shadow: 0 1pt 3pt rgba(16,185,129,0.4); }

  /* Meta bar */
  .meta-bar {
    display: grid; grid-template-columns: 1.5fr 1fr 0.8fr 0.8fr; gap: 0;
    background: linear-gradient(135deg, #eef2ff, #e0e7ff); border: 0.8pt solid #a5b4fc; border-radius: 3pt;
    margin-top: 1.5mm; font-size: 6.5pt; -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  .meta-col { padding: 2.5pt 5pt; border-right: 0.8pt solid #c7d2fe; }
  .meta-col:last-child { border-right: none; }
  .meta-col strong { display: block; font-size: 5pt; color: #6366f1; font-weight: 800; letter-spacing: 0.4pt; }
  .meta-col span { font-weight: 800; color: #312e81; font-size: 7pt; }

  /* Student bar */
  .student-bar {
    display: flex; gap: 12pt; flex-wrap: wrap;
    background: #ffffff;
    padding: 3pt 5pt; margin-top: 1.5mm;
    border: 0.8pt solid #c7d2fe; border-left: 3pt solid #6366f1;
    border-radius: 3pt; font-size: 6.5pt;
  }
  .student-bar strong { color: #6366f1; font-size: 5.5pt; text-transform: uppercase; font-weight: 800; }

  /* Fee table */
  .fee-table { width: 100%; border-collapse: collapse; font-size: 6.5pt; margin-top: 1.5mm; }
  .fee-table thead th {
    background: linear-gradient(135deg, #312e81, #4338ca); color: #ffffff; padding: 2.5pt 4pt;
    text-align: left; font-weight: 800; font-size: 6pt; text-transform: uppercase; letter-spacing: 0.3pt;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  .fee-table tbody td { padding: 2pt 4pt; border-bottom: 0.4pt solid #e0e7ff; vertical-align: middle; }
  .fee-sub { font-size: 5.5pt; font-weight: 600; color: #6366f1; margin-top: 0.5pt; }
  .fee-sub-scholar { color: #059669; }
  .fee-table tbody tr:nth-child(even) { background: #f5f3ff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .fee-table tbody tr:nth-child(odd) { background: #ffffff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .right { text-align: right; }
  .num { text-align: right; font-variant-numeric: tabular-nums; font-family: 'Consolas', 'Monaco', monospace; font-weight: 700; }
  .green { color: #059669; font-weight: 800; }
  .red { color: #dc2626; font-weight: 800; }
  .mono { font-family: 'Consolas', 'Monaco', monospace; }
  .tfoot-row td { padding: 3pt 4pt; border-top: 1.5pt solid #4338ca; background: linear-gradient(135deg, #eef2ff, #e0e7ff); font-weight: 800; -webkit-print-color-adjust: exact; print-color-adjust: exact; }

  /* Summary */
  .summary-row { display: grid; grid-template-columns: 1fr 200px; gap: 4pt; margin-top: 1.5mm; }
  .words-box { background: #f5f3ff; border: 0.8pt solid #c7d2fe; border-radius: 3pt; padding: 3pt 5pt; }
  .words-label { font-size: 5pt; font-weight: 800; color: #6366f1; text-transform: uppercase; letter-spacing: 0.4pt; }
  .words-val { font-size: 7pt; font-weight: 600; font-style: italic; color: #1e1b4b; margin-top: 1pt; line-height: 1.2; }

  .summary-box { background: #f5f3ff; border: 1pt solid #6366f1; border-radius: 3pt; padding: 3pt 5pt; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .sum-row { display: flex; justify-content: space-between; align-items: center; padding: 1.5pt 0; border-bottom: 0.3pt dashed #c7d2fe; font-size: 6.5pt; color: #334155; }
  .sum-row:last-child { border-bottom: none; }
  .sum-row.bold-row { font-weight: 900; font-size: 7.5pt; color: #312e81; border-top: 1.5pt solid #4338ca; border-bottom: 1pt solid #4338ca; margin-top: 1pt; padding-top: 2pt; background: #eef2ff; }
  .sum-row.received-row { font-weight: 900; font-size: 8pt; color: #059669; margin-top: 1pt; }
  .sum-row.due-row { font-weight: 900; font-size: 7pt; color: #dc2626; }
  .sum-note { display: flex; justify-content: space-between; align-items: center; padding: 0.5pt 0 0.5pt 9pt; font-size: 5.8pt; color: #64748b; font-style: italic; }
  .sum-note span:last-child { font-weight: 700; font-style: normal; color: #059669; }

  /* Signatures */
  .sigs { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8pt; margin-top: 2.5mm; padding: 0; }
  .sig { text-align: center; }
  .sig-line { border-bottom: 1.5pt solid #94a3b8; height: 12pt; margin-bottom: 2pt; }
  .sig-img { max-height: 14pt; max-width: 60pt; object-fit: contain; margin-bottom: 1pt; }
  .sig-label { font-size: 5.5pt; font-weight: 800; color: #6366f1; text-transform: uppercase; letter-spacing: 0.3pt; }
  .sig-name { font-size: 6.5pt; font-weight: 800; color: #312e81; }

  /* Footer */
  .footer { text-align: center; margin-top: 2mm; padding-top: 1.5pt; }
  .footer-line { height: 1.5pt; background: linear-gradient(90deg, transparent, #6366f1, transparent); margin-bottom: 1.5pt; }
  .footer-text { font-size: 6.5pt; font-weight: 800; color: #4338ca; }
</style>
</head>
<body>
  ${buildCopy('ORIGINAL - STUDENT COPY')}
  ${buildCopy('DUPLICATE - OFFICE COPY')}
  <script>
    window.onload = function() {
      window.print();
      setTimeout(function() { window.close(); }, 500);
    };
  </script>
</body>
</html>`;

  try {
    win.document.open();
    win.document.write(html);
    win.document.close();
    return true;
  } catch {
    // A target window can be closed by the browser (or the cashier) while the
    // receipt API is in flight. Writing into it then throws and used to abort
    // the whole print handler after the payment had already succeeded.
    try { if (!targetWindow) win.close(); } catch { /* already closed */ }
    return false;
  }
};
