import type { AcademicYear } from '../types';

export interface SessionPick {
  yearId: number;
  notice: string;
}

/**
 * Data in this app is stored per academic year, which is not always the year
 * the middleware marks as current. Where the current year has none of a record
 * but another year does, show that year and say so instead of presenting an
 * empty page that looks like the data was lost.
 *
 * `countForYear` is called once per year; callers should catch their own API
 * failures and return 0 so one bad request cannot block the other years.
 */
export async function pickSessionWithData(
  years: AcademicYear[],
  currentYear: AcademicYear | null | undefined,
  countForYear: (yearId: number) => Promise<number>,
  noun: string,
): Promise<SessionPick | null> {
  if (!years.length || !currentYear) return null;
  const counts = await Promise.all(years.map(y => countForYear(y.id).catch(() => 0)));
  const currentIndex = years.findIndex(y => y.id === currentYear.id);
  if (currentIndex >= 0 && counts[currentIndex] > 0) return null;
  const candidates = years
    .map((y, i) => ({ year: y, count: counts[i] }))
    .filter(c => c.count > 0 && c.year.id !== currentYear.id)
    .sort((a, b) => b.year.id - a.year.id);
  if (!candidates.length) return null;
  const best = candidates[0];
  return {
    yearId: best.year.id,
    notice: `No ${noun} are recorded for ${currentYear.name}. Showing ${best.year.name} instead — ${best.count} found there.`,
  };
}
