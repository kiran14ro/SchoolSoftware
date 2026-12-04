import NepaliDateImport from 'nepali-date-converter';

type NepaliDateCtor = new (a?: any, b?: number, c?: number) => any;

/* The package ships CommonJS. Depending on the bundler the default import is
   either the class itself or the CJS namespace, so resolve the constructor. */
function resolveCtor(): NepaliDateCtor {
  const mod = NepaliDateImport as any;
  if (typeof mod === 'function') return mod as NepaliDateCtor;
  if (typeof mod?.default === 'function') return mod.default as NepaliDateCtor;
  if (typeof mod?.default?.default === 'function')
    return mod.default.default as NepaliDateCtor;
  throw new Error('nepali-date-converter: cannot resolve constructor');
}

function newNepaliDate(a?: any, b?: number, c?: number): any {
  const Ctor = resolveCtor() as any;
  /* Only forward defined args so the no-arg "today" constructor keeps working. */
  if (a === undefined) return new Ctor();
  if (b === undefined) return new Ctor(a);
  return new Ctor(a, b, c);
}

/* v3 dropped the static fromAD() helper; the constructor takes a JS Date.
   Older builds still expose fromAD, so support both. */
function toNepaliFromAd(adDate: Date): any {
  const ctor = resolveCtor() as any;
  return typeof ctor.fromAD === 'function'
    ? ctor.fromAD(adDate)
    : new ctor(adDate);
}

const BS_MONTH_NAMES = ['बैशाख', 'जेठ', 'असार', 'श्रावण', 'भाद्र', 'आश्विन', 'कार्तिक', 'मंसिर', 'पौष', 'माघ', 'फाल्गुण', 'चैत्र'];
const BS_DAY_NAMES = ['आइत', 'सोम', 'मंगल', 'बुध', 'बिहि', 'शुक्र', 'शनि'];
const BS_DAYS_IN_MONTH = [30, 31, 31, 31, 30, 30, 30, 30, 30, 30, 30, 30];

const BS_MONTHS_ENGLISH = ['Baisakh', 'Jestha', 'Ashadh', 'Shrawan', 'Bhadra', 'Ashwin', 'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra'];

export function getLocalDateString(date?: Date): string {
  const d = date || new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function getLocalMonthString(date?: Date): string {
  const d = date || new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function getTodayBs(): string {
  try {
    const now = new Date();
    const bs = toNepaliFromAd(now);
    const y = bs.getYear();
    const m = String(bs.getMonth() + 1).padStart(2, '0');
    const day = String(bs.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  } catch {
    return '';
  }
}

export function getTodayAd(): string {
  return getLocalDateString(new Date());
}

export function getCurrentBsDateObject(): { year: number; month: number; day: number } {
  try {
    const today = newNepaliDate();
    return { year: today.getYear(), month: today.getMonth(), day: today.getDate() };
  } catch {
    // Only reachable if the date package itself is unavailable - fall back to a
    // real BS date rather than a stale year, so a broken import shows the wrong
    // month rather than quietly putting the school several years in the past.
    const y = new Date().getFullYear() + 57;
    return { year: y, month: 0, day: 1 };
  }
}

export function getCurrentBsFormatted(): string {
  try {
    return newNepaliDate().format('YYYY-MM-DD');
  } catch {
    return getTodayBs();
  }
}

/**
 * The current Bikram Sambat year and month, as the payroll calendar counts them.
 *
 * `month` is 1-based (Baisakh = 1) to match how payslips are stored and how the
 * backend validates a period - getCurrentBsDateObject's month is 0-based, so it
 * is not interchangeable with this one.
 */
export function getBsYearMonth(): { year: number; month: number } {
  const d = getCurrentBsDateObject();
  return { year: d.year, month: d.month + 1 };
}

/** The BS year a payroll screen should open on. */
export function getCurrentBsYear(): number {
  return getBsYearMonth().year;
}

/**
 * BS years to offer in a year picker: `back` years behind this one, `forward`
 * ahead of it. A school's year runs Baisakh to Chaitra, so the list is built
 * around the BS year rather than the Gregorian one - otherwise the picker opens
 * on a year the school is not even in.
 */
export function bsYearOptions(back = 5, forward = 2): number[] {
  const y = getCurrentBsYear();
  return Array.from({ length: back + forward + 1 }, (_, i) => y - back + i);
}

export function getCurrentAdFormatted(): string {
  return getLocalDateString(new Date());
}

export function bsToAd(bsDate: string): string {
  if (!bsDate) return '';
  try {
    const parts = bsDate.split('-').map(Number);
    const [y, m, d] = parts;
    if (!y || !m || !d) return '';
    const ad = newNepaliDate(y, m - 1, d).toJsDate();
    const yyyy = ad.getFullYear();
    const mm = String(ad.getMonth() + 1).padStart(2, '0');
    const dd = String(ad.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  } catch {
    return '';
  }
}

export function adToBs(adDate: string): string {
  if (!adDate) return '';
  try {
    const d = new Date(adDate + 'T00:00:00');
    if (isNaN(d.getTime())) return '';
    const bs = toNepaliFromAd(d);
    const y = bs.getYear();
    const m = String(bs.getMonth() + 1).padStart(2, '0');
    const day = String(bs.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  } catch {
    return '';
  }
}

export function formatBsDisplay(bsDate: string): string {
  if (!bsDate) return '-';
  try {
    const parts = bsDate.split('-').map(Number);
    const [y, m, d] = parts;
    if (!y || !m || !d) return bsDate;
    const date = newNepaliDate(y, m - 1, d);
    return date.format('DD MMMM YYYY');
  } catch {
    return bsDate;
  }
}

export function getBsMonthName(monthIndex: number): string {
  return BS_MONTH_NAMES[monthIndex] || '';
}

export function getBsDayNames(): string[] {
  return [...BS_DAY_NAMES];
}

export function getBsDaysInMonth(year: number, month: number): number {
  // BS months are 29-32 days and the length changes every year, so it must be
  // measured from the calendar rather than a fixed table. The old hardcoded
  // array hid the 31st/32nd of several months and offered days that do not
  // exist, which produced invalid dates in every picker.
  try {
    const start = newNepaliDate(year, month, 1).toJsDate().getTime();
    const next = (month === 11
      ? newNepaliDate(year + 1, 0, 1)
      : newNepaliDate(year, month + 1, 1)
    ).toJsDate().getTime();
    const days = Math.round((next - start) / (1000 * 60 * 60 * 24));
    if (days >= 29 && days <= 32) return days;
  } catch {
    /* fall back to the table below */
  }
  return BS_DAYS_IN_MONTH[month] || 30;
}

export function getBsFirstDayOfMonth(year: number, month: number): number {
  try {
    const date = newNepaliDate(year, month, 1);
    const day = date.getDay();
    return day === 0 ? 6 : day - 1;
  } catch {
    return 0;
  }
}

export function isBsDateSelectable(date: { year: number; month: number; day: number }, minDate?: string): boolean {
  if (!minDate) return true;
  try {
    const min = newNepaliDate(minDate);
    const current = newNepaliDate(date.year, date.month, date.day);
    return current.toJsDate().getTime() >= min.toJsDate().getTime();
  } catch {
    return true;
  }
}

export function isBsDateInRange(date: { year: number; month: number; day: number }, maxDate?: string): boolean {
  if (!maxDate) return true;
  try {
    const max = newNepaliDate(maxDate);
    const current = newNepaliDate(date.year, date.month, date.day);
    return current.toJsDate().getTime() <= max.toJsDate().getTime();
  } catch {
    return true;
  }
}

export function isBsToday(date: { year: number; month: number; day: number }): boolean {
  try {
    const today = newNepaliDate();
    return date.year === today.getYear() && date.month === today.getMonth() && date.day === today.getDate();
  } catch {
    return false;
  }
}

export function formatBsDateForInput(date: { year: number; month: number; day: number }): string {
  return `${date.year}-${String(date.month + 1).padStart(2, '0')}-${String(date.day).padStart(2, '0')}`;
}

export function parseBsDate(dateStr: string): { year: number; month: number; day: number } | null {
  if (!dateStr) return null;
  try {
    const parts = dateStr.split('-').map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return null;
    return { year: parts[0], month: parts[1] - 1, day: parts[2] };
  } catch {
    return null;
  }
}

export function isValidBsDate(dateStr: string): boolean {
  if (!dateStr) return false;
  try {
    const parts = dateStr.split('-').map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return false;
    const [y, m, d] = parts;
    if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
    const nepaliDate = newNepaliDate(y, m - 1, d);
    const result = nepaliDate.toJsDate();
    return !isNaN(result.getTime());
  } catch {
    return false;
  }
}

export function bsToJsDate(bsDate: string): Date | null {
  if (!bsDate) return null;
  try {
    const parts = bsDate.split('-').map(Number);
    const [y, m, d] = parts;
    if (!y || !m || !d) return null;
    return newNepaliDate(y, m - 1, d).toJsDate();
  } catch {
    return null;
  }
}

export function formatBsDisplayShort(bsDate: string): string {
  if (!bsDate) return '-';
  try {
    const parts = bsDate.split('-').map(Number);
    const [y, m, d] = parts;
    if (!y || !m || !d) return bsDate;
    return `${BS_MONTH_NAMES[m - 1] || ''} ${d}, ${y}`;
  } catch {
    return bsDate;
  }
}

export function compareBsDates(a: string, b: string): number {
  try {
    const dateA = bsToJsDate(a);
    const dateB = bsToJsDate(b);
    if (!dateA || !dateB) return 0;
    return dateA.getTime() - dateB.getTime();
  } catch {
    return 0;
  }
}

export function isBsDateBefore(date: string, compareDate: string): boolean {
  return compareBsDates(date, compareDate) < 0;
}

export function isBsDateAfter(date: string, compareDate: string): boolean {
  return compareBsDates(date, compareDate) > 0;
}

export { BS_MONTH_NAMES, BS_DAY_NAMES, BS_MONTHS_ENGLISH };

/* ---------- Nepali-digit display helpers (Digital Bell) ---------- */

const NP_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];

export function toNpDigits(s: string | number): string {
  return String(s).replace(/[0-9]/g, (d) => NP_DIGITS[Number(d)]);
}

export const BS_MONTHS_NE = [
  'बैशाख', 'जेठ', 'असार', 'साउन', 'भदौ', 'असोज',
  'कात्तिक', 'मंसिर', 'पुस', 'माघ', 'फागुन', 'चैत',
];

export const BS_DAYS_FULL_NE = [
  'आइतबार', 'सोमबार', 'मङ्गलबार', 'बुधबार', 'बिहीबार', 'शुक्रबार', 'शनिबार',
];

/** JS Date (AD) -> "मङ्गलबार, ३० भदौ २०८३" */
export function formatBsFull(date: Date): string {
  try {
    const bs = toNepaliFromAd(date);
    const dayName = BS_DAYS_FULL_NE[date.getDay()] || '';
    return `${dayName}, ${toNpDigits(bs.getDate())} ${BS_MONTHS_NE[bs.getMonth()]} ${toNpDigits(bs.getYear())}`;
  } catch {
    return '';
  }
}

/** JS Date (AD) -> "३० भदौ २०८३" */
export function formatBsShort(date: Date): string {
  try {
    const bs = toNepaliFromAd(date);
    return `${toNpDigits(bs.getDate())} ${BS_MONTHS_NE[bs.getMonth()]} ${toNpDigits(bs.getYear())}`;
  } catch {
    return '';
  }
}

/** Clock in Nepali digits: "१०:३९:४२ AM" */
export function formatNpTime(date: Date, withSec = true): string {
  let h = date.getHours();
  const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  const p = (n: number) => String(n).padStart(2, '0');
  const t = withSec
    ? `${p(h)}:${p(date.getMinutes())}:${p(date.getSeconds())}`
    : `${p(h)}:${p(date.getMinutes())}`;
  return `${toNpDigits(t)} ${ap}`;
}

/** AD "YYYY-MM-DD" -> "३० भदौ २०८३" */
export function formatAdStrBs(ad?: string | null): string {
  if (!ad) return '—';
  const d = new Date(ad + 'T00:00:00');
  if (isNaN(d.getTime())) return ad;
  return formatBsShort(d);
}

/** ISO timestamp -> "३० भदौ २०८३, १०:३९ AM" */
export function formatIsoBsTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return `${formatBsShort(d)}, ${formatNpTime(d, false)}`;
}

/** ISO timestamp -> Nepali-digit time only */
export function formatIsoNpTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return formatNpTime(d, false);
}

/** "HH:MM[:SS]" 24h -> Nepali-digit 12h */
export function formatBellTimeNp(t?: string | null): string {
  if (!t) return '—';
  const [h = '0', m = '0'] = t.split(':');
  let hh = Number(h);
  const ap = hh >= 12 ? 'PM' : 'AM';
  hh = hh % 12 || 12;
  return toNpDigits(`${String(hh).padStart(2, '0')}:${String(m).padStart(2, '0')} ${ap}`);
}

/** seconds -> Nepali-digit countdown */
export function formatCountdownNp(sec: number | null | undefined): string {
  if (sec === null || sec === undefined) return '—';
  const p = (n: number) => String(n).padStart(2, '0');
  return toNpDigits(`${p(Math.floor(sec / 3600))}:${p(Math.floor((sec % 3600) / 60))}:${p(sec % 60)}`);
}

/** Sunday-first weekday index -> Nepali day name */
export function weekdayNp(wd: number): string {
  return BS_DAYS_FULL_NE[((wd % 7) + 7) % 7] || '';
}
