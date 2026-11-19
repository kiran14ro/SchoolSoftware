export const PAGE_SIZE = 50;
export const LARGE_PAGE_SIZE = 500;
export const CURRENCY_SYMBOL = 'NPR';
export const CURRENCY_LOCALE = 'en-NP';

export function formatCurrency(amount: number): string {
  return `${CURRENCY_SYMBOL} ${Number(amount || 0).toLocaleString(CURRENCY_LOCALE)}`;
}

export const BS_YEAR_RANGE = { min: 2000, max: 2100 };

export const API_URL = import.meta.env.VITE_API_URL || '/api';

export function mediaUrl(path?: string | null): string {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  const base = API_URL.replace(/\/api\/?$/, '');
  return `${base}${path.startsWith('/') ? '' : '/'}${path}`;
}
