import { useMemo, useState } from 'react';
import {
  THEMES, type Theme, Panel, SectionTitle, Th, Tr, SearchInput,
  EmptyState, LoadingState, AddButton, RowActions,
} from './CuteUI';

/**
 * The playful datatable used on /finance/allowance, extracted so every setup
 * record list can share the exact same markup and CSS classes. The visuals
 * live under `.expense-cute-page` in index.css — keeping the class is what
 * makes these tables look identical to the allowance table.
 */
export type CuteColumn<T = any> = {
  key: string;
  label: string;
  type?: 'text' | 'code' | 'status' | 'badge' | 'number' | 'currency' | 'date';
  align?: 'left' | 'right' | 'center';
  /** Emoji shown in the avatar bubble of the first column. */
  emoji?: string;
  /** Custom cell renderer. */
  render?: (value: any, row: T) => React.ReactNode;
  /** Gradient/text colours for a badge cell. */
  chipClass?: string;
};

export default function CuteDataTable<T extends { id: number | string }>({
  title, subtitle, icon = '📋', rows, columns, theme = THEMES.sky,
  searchPlaceholder, searchKeys, addLabel, onAdd, onEdit, onDelete,
  extraActions, emptyHint, loading, hideTotal, totalKey, badgeEmoji = '✨', toolbarExtra,
  filtersAbove, selectable, selectedIds, onSelectRow, onSelectAll,
}: {
  title: string;
  subtitle?: string;
  icon?: string;
  rows: T[];
  columns: CuteColumn<T>[];
  theme?: Theme;
  searchPlaceholder?: string;
  searchKeys?: string[];
  addLabel?: string;
  onAdd?: () => void;
  onEdit?: (row: T) => void;
  onDelete?: (row: T) => void;
  extraActions?: (row: T) => React.ReactNode;
  emptyHint?: string;
  loading?: boolean;
  hideTotal?: boolean;
  totalKey?: string;
  badgeEmoji?: string;
  toolbarExtra?: React.ReactNode;
  /** Chips/filters rendered between the title toolbar and the table. */
  filtersAbove?: React.ReactNode;
  /** Optional checkbox column (used by bulk-delete setup lists). */
  selectable?: boolean;
  selectedIds?: Set<number | string>;
  onSelectRow?: (row: T, checked: boolean) => void;
  onSelectAll?: (rows: T[], checked: boolean) => void;
}) {
  const [search, setSearch] = useState('');
  const keys = useMemo(() => searchKeys || columns.slice(0, 3).map(c => c.key), [searchKeys, columns]);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(row => keys.some(k => String((row as any)[k] ?? '').toLowerCase().includes(q)));
  }, [rows, keys, search]);

  const total = totalKey
    ? filtered.reduce((sum, row) => sum + Number((row as any)[totalKey] || 0), 0)
    : 0;
  const hasActions = !!onEdit || !!onDelete || !!extraActions;

  return (
    <div className="expense-cute-page animate-fadeIn space-y-3.5">
      <SectionTitle emoji={icon} title={title}
        sub={subtitle || `Showing ${filtered.length} of ${rows.length} record${rows.length === 1 ? '' : 's'}`}
        right={
          <div className="flex items-center gap-2 flex-wrap">
            {toolbarExtra}
            <SearchInput value={search} onChange={setSearch}
              placeholder={searchPlaceholder || `Search ${title.toLowerCase()}…`} />
            {onAdd && <AddButton theme={theme} onClick={onAdd} label={addLabel || 'Add New'} />}
          </div>
        } />

      {filtersAbove}

      {loading ? (
        <Panel><LoadingState theme={theme} label="Loading data…" /></Panel>
      ) : filtered.length === 0 ? (
        <Panel>
          <EmptyState theme={theme} emoji={search ? '🔍' : icon}
            title={search ? 'No matching records' : `No ${title.toLowerCase()} yet`}
            hint={search ? 'Try a different search term or clear the search.'
              : emptyHint || 'Click "Add New" to create your first entry.'}
            actionLabel={!search && onAdd ? (addLabel || 'Add New') : undefined}
            onAction={!search ? onAdd : undefined} />
        </Panel>
      ) : (
        <Panel className="cute-panel">
          <div className="cute-ribbon flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <div className="flex items-center gap-3">
              <span className="text-3xl drop-shadow-sm">{icon}</span>
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-rose-400">{title}</p>
                <p className="text-sm font-bold text-slate-700">
                  {filtered.length} cute little {filtered.length === 1 ? 'entry' : 'entries'}
                  {search && <span className="ml-1 text-xs font-medium text-slate-400">· searching “{search}”</span>}
                </p>
              </div>
            </div>
            {!hideTotal && totalKey && (
              <div className="cute-total rounded-2xl px-4 py-2">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-rose-400">Total shown</span>
                <span className="ml-2 font-mono text-sm font-extrabold text-rose-600">
                  Rs. {total.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            )}
          </div>
          <div className="cute-table-wrap overflow-x-auto px-3 pb-4">
            <table className="cute-table w-full text-sm">
              <thead className="cute-thead">
                <tr>
                  {selectable && (
                    <Th className="w-10 text-center text-rose-400">
                      <input type="checkbox" aria-label="Select all"
                        checked={!!filtered.length && filtered.every(r => selectedIds?.has(r.id))}
                        onChange={e => onSelectAll?.(filtered, e.target.checked)}
                        className="w-3.5 h-3.5 accent-rose-500" />
                    </Th>
                  )}
                  <Th className="w-14 text-center text-rose-400">#</Th>
                  {columns.map(col => (
                    <Th key={col.key} align={col.align === 'right' ? 'right' : 'left'}>{col.label}</Th>
                  ))}
                  {hasActions && <Th align="right" className="pr-5 text-rose-400">Actions</Th>}
                </tr>
              </thead>
              <tbody>
                {filtered.map((row, idx) => (
                  <Tr key={row.id ?? idx} theme={theme}>
                    {selectable && (
                      <td className="px-3 py-3 text-center">
                        <input type="checkbox" aria-label={`Select ${String((row as any).name || row.id)}`}
                          checked={!!selectedIds?.has(row.id)}
                          onChange={e => onSelectRow?.(row, e.target.checked)}
                          className="w-3.5 h-3.5 accent-rose-500" />
                      </td>
                    )}
                    <td className="pl-4 pr-1 py-3 text-center">
                      <span className="cute-index inline-flex h-8 w-8 items-center justify-center rounded-full text-[11px] font-extrabold text-rose-600 shadow-sm">{idx + 1}</span>
                    </td>
                    {columns.map((col, ci) => {
                      const val: any = (row as any)[col.key];
                      if (ci === 0 && !col.type) {
                        return (
                          <td key={col.key} className="pl-4 pr-2 py-3">
                            <div className="flex items-center gap-2.5">
                              <span className={`cute-avatar inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-base shadow-sm ${col.chipClass || 'from-rose-100 to-orange-100 text-rose-700'}`}>
                                {col.emoji || badgeEmoji}
                              </span>
                              <span className="font-bold text-slate-700 truncate max-w-[220px]">
                                {col.render ? col.render(val, row) : (val ?? '—')}
                              </span>
                            </div>
                          </td>
                        );
                      }
                      if (col.render) {
                        return <td key={col.key} className="px-3 py-3"><span className="cute-soft inline-flex items-center rounded-xl px-2.5 py-1 text-[11px] font-bold text-slate-600 shadow-sm">{col.render(val, row)}</span></td>;
                      }
                      if (col.type === 'code') {
                        return <td key={col.key} className="px-3 py-3"><span className="cute-soft inline-flex rounded-lg px-2 py-1 font-mono text-[11px] font-bold text-slate-600 shadow-sm">{val || '—'}</span></td>;
                      }
                      if (col.type === 'status') {
                        const active = val === 'active' || val === true || val === 'yes';
                        return (
                          <td key={col.key} className="px-3 py-3">
                            <span className={`cute-chip inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r px-3 py-1 text-[11px] font-extrabold shadow-sm ${active ? 'from-emerald-100 to-teal-100 text-emerald-700' : 'from-slate-100 to-slate-200 text-slate-600'}`}>
                              <span className="text-[13px] leading-none">{active ? '✨' : '💤'}</span>{active ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                        );
                      }
                      if (col.type === 'badge') {
                        return (
                          <td key={col.key} className="px-3 py-3">
                            <span className={`cute-chip inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r px-3 py-1 text-[11px] font-extrabold shadow-sm ${col.chipClass || 'from-slate-100 to-slate-200 text-slate-600'}`}>
                              <span className="text-sm leading-none">{badgeEmoji}</span>{val || '—'}
                            </span>
                          </td>
                        );
                      }
                      if (col.type === 'currency') {
                        return (
                          <td key={col.key} className="pr-5 py-3 text-right">
                            <span className="cute-money inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-mono text-xs font-extrabold text-emerald-700 shadow-sm">
                              <span className="text-sm">💸</span> Rs. {Number(val || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </span>
                          </td>
                        );
                      }
                      if (col.type === 'number') {
                        return <td key={col.key} className="px-3 py-3 text-right"><span className="cute-soft inline-flex items-center rounded-xl px-2.5 py-1 font-mono text-[11px] font-bold text-slate-600 shadow-sm">{val ?? '—'}</span></td>;
                      }
                      if (col.type === 'date') {
                        return (
                          <td key={col.key} className="px-3 py-3 whitespace-nowrap">
                            <span className="cute-date inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-[11px] font-bold text-slate-600 shadow-sm">
                              <span className="text-[13px] leading-none">📅</span>{val || '—'}
                            </span>
                          </td>
                        );
                      }
                      return (
                        <td key={col.key} className={`px-3 py-3 text-xs text-slate-600 ${col.align === 'right' ? 'text-right font-mono font-bold text-slate-700' : ''}`}>
                          {val ? <span className="inline-flex items-center gap-1.5 font-bold text-slate-700"><span className="text-sm leading-none">✍️</span>{String(val)}</span> : <span className="text-slate-300">—</span>}
                        </td>
                      );
                    })}
                    {hasActions && (
                      <td className="pl-2 pr-5 py-3">
                        <div className="cute-actions flex items-center justify-end gap-1.5 rounded-2xl px-2 py-1 shadow-sm">
                          <RowActions
                            extra={extraActions ? extraActions(row) : undefined}
                            onEdit={onEdit ? () => onEdit(row) : undefined}
                            onDelete={onDelete ? () => onDelete(row) : undefined} />
                        </div>
                      </td>
                    )}
                  </Tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </div>
  );
}
