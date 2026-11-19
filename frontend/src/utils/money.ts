/**
 * Centralized money math for the frontend — the ONLY place the UI may do
 * currency arithmetic, and ONLY for preview. The backend recomputes every
 * rupee authoritatively on submit; frontend totals are never trusted.
 *
 * Fee accounting uses exact whole rupees (HALF_UP), matching the backend
 * (apps/fees/money.py). Percentage math never uses raw floats for money.
 */

/** Round to exact whole rupees (HALF_UP). */
export function npr(value: number | string | null | undefined): number {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n);
}

/** Discount amount for gross at rate% — whole rupees. Throws on invalid rate. */
export function percentOf(gross: number, rate: number): number {
  const g = Number(gross ?? 0);
  const r = Number(rate ?? 0);
  if (!Number.isFinite(g) || g < 0) throw new Error('gross must be a non-negative number');
  if (!Number.isFinite(r)) throw new Error('discount rate must be finite');
  if (r < 0) throw new Error('discount rate cannot be negative');
  if (r > 100) throw new Error('discount rate cannot exceed 100%');
  return Math.round((g * r) / 100);
}

/** Net payable per charge: gross - discount + fine. Never negative due — use dueOf. */
export function netOf(gross: number, discount: number, fine: number): number {
  return npr(gross) - npr(discount) + npr(fine);
}

/** Remaining due per charge: max(0, net - paid). */
export function dueOf(gross: number, discount: number, fine: number, paid: number): number {
  return Math.max(netOf(gross, discount, fine) - npr(paid), 0);
}

/** Compact rate string: 10 -> "10", 7.5 -> "7.5". */
export function rateStr(rate: number | string | null | undefined): string {
  const n = Number(rate ?? 0);
  if (!Number.isFinite(n)) return '?';
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}

/**
 * Receipt discount cell: percentage shows BOTH rate and amount
 * ("10% (Rs.160)"), fixed shows amount only ("Rs.160"), zero shows "-".
 */
export function discountLabel(
  discountType: string | null | undefined,
  discountValue: number | string | null | undefined,
  discountAmount: number | string | null | undefined,
): string {
  const amt = npr(discountAmount);
  if (amt <= 0) return '-';
  if (String(discountType || '').toLowerCase() === 'percentage') {
    return `${rateStr(discountValue)}% (Rs.${amt.toLocaleString()})`;
  }
  return `Rs.${amt.toLocaleString()}`;
}

/**
 * Split a charge's concession into the part that belongs to its named benefit
 * (Scholarship, Sibling, ...) and the part keyed in at the counter for a single
 * payment.
 *
 * `discount` is the charge's TOTAL discount; `counterShare` is the portion of
 * it applied by THIS payment (backend snapshot `discount_applied_this_payment`).
 * The remainder is the benefit already sitting on the charge. A plain charge
 * with no counter share keeps everything under "Discount"; a named benefit with
 * no counter share keeps everything under its own label.
 */
export function concessionParts(
  discount: number | string | null | undefined,
  counterShare: number | string | null | undefined,
): { base: number; counter: number } {
  const total = Math.max(npr(discount), 0);
  const counter = Math.min(Math.max(npr(counterShare), 0), total);
  return { base: total - counter, counter };
}

/** Standard NPR display with 2 decimals. */
export function fmtNpr(value: number | string | null | undefined): string {
  return Number(value ?? 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}
