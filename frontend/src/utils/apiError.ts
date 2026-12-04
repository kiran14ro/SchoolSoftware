/**
 * One readable message for any API failure.
 *
 * DRF returns a mix of shapes: `{detail: "..."}`, `{field: ["..."]}`,
 * `{field: {code: ["..."]}}` or a plain string. The old
 * `Object.values(data).flat().join(', ')` idiom printed `[object Object]` for
 * nested errors, which told the user nothing. This flattens every shape.
 */
export function apiError(err: any, fallback = 'Operation failed'): string {
  const d = err?.response?.data ?? err?.data;
  if (!d) return err?.message || fallback;
  if (typeof d === 'string') return d;
  if (Array.isArray(d)) return d.map((x) => apiError({ response: { data: x } }, String(x))).join(', ');
  if (typeof d.detail === 'string') return d.detail;
  const parts: string[] = [];
  for (const [key, value] of Object.entries(d)) {
    const flat = (v: any): string =>
      Array.isArray(v) ? v.map(flat).join(', ')
      : v && typeof v === 'object' ? Object.values(v).map(flat).join(', ')
      : String(v);
    if (value !== undefined && value !== null && value !== '') parts.push(`${key}: ${flat(value)}`);
  }
  return parts.join(' · ') || fallback;
}
