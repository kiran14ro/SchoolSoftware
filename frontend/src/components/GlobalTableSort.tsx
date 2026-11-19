import { useEffect } from 'react';

/**
 * One listener for every datatable in the app.
 *
 * Click any column header to sort its rows ascending, click again for
 * descending, and a third time to return to the original order. Tables that
 * already ship their own sort buttons (e.g. Marks Details) are left alone.
 *
 * Keeping this global means all 250+ tables get the same behaviour without
 * touching every page, and it works for tables rendered inside modals too.
 */
export default function GlobalTableSort() {
  useEffect(() => {
    const skipHeader = /action|edit|delete|⚙|select|checkbox|status icon/i;
    // Remember each table's first order so the third click can restore it.
    const originalRows = new WeakMap<HTMLTableElement, HTMLTableRowElement[]>();

    // "Rs. 1,234" / "59.1%" / "1,200" -> 1234 / 59.1 / 1200.
    // Anything else is compared as text (case-insensitive, natural order).
    const numeric = (value: string): number | null => {
      const cleaned = value.trim().replace(/[₨Rs.\s,]/g, '').replace(/[+%]/g, '');
      const unsigned = cleaned.replace(/^-/, '');
      if (!/^\d+(\.\d+)?$/.test(unsigned)) return null;
      const n = Number(unsigned);
      return Number.isFinite(n) ? (cleaned.startsWith('-') ? -n : n) : null;
    };

    const cellText = (row: HTMLTableRowElement, index: number) => {
      const cell = row.cells[index] as HTMLElement | undefined;
      return cell ? (cell.innerText || cell.textContent || '').trim() : '';
    };

    const onHeaderClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const th = target?.closest('th');
      if (!th) return;

      const table = th.closest('table');
      if (!table || table.dataset.sortDisabled === 'true') return;
      // Pages with their own explicit sort controls handle their own clicks.
      if (th.querySelector('button, input, select, a')) return;

      const label = (th.innerText || th.textContent || '').trim();
      if (!label || skipHeader.test(label)) return;

      const headRow = th.parentElement;
      const tbody = table.tBodies[0];
      if (!headRow || !tbody || tbody.rows.length < 2) return;

      const index = Array.from(headRow.children).indexOf(th);
      if (index < 0) return;

      const currentCol = table.dataset.sortCol;
      const currentDir = table.dataset.sortDir;

      // Third click on the same column: back to the original order.
      if (currentCol === String(index) && currentDir === 'desc') {
        (originalRows.get(table) || []).forEach(row => tbody.appendChild(row));
        delete table.dataset.sortCol;
        delete table.dataset.sortDir;
        table.querySelectorAll('.global-sort-indicator').forEach(el => el.remove());
        headRow.querySelectorAll('th').forEach(h => h.classList.remove('global-sorted'));
        return;
      }

      if (currentCol === undefined) originalRows.set(table, Array.from(tbody.rows));
      const dir = currentCol === String(index) && currentDir === 'asc' ? 'desc' : 'asc';
      table.dataset.sortCol = String(index);
      table.dataset.sortDir = dir;

      const rows = Array.from(tbody.rows);
      rows.sort((a, b) => {
        const av = cellText(a, index);
        const bv = cellText(b, index);
        const na = numeric(av);
        const nb = numeric(bv);
        let cmp: number;
        if (na !== null && nb !== null) cmp = na - nb;
        else if (!av && bv) cmp = 1; // blanks always last
        else if (av && !bv) cmp = -1;
        else cmp = av.localeCompare(bv, undefined, { numeric: true, sensitivity: 'base' });
        return dir === 'asc' ? cmp : -cmp;
      });
      rows.forEach(row => tbody.appendChild(row));

      // Show which column/direction is active (scoped to this table only).
      table.querySelectorAll('.global-sort-indicator').forEach(el => el.remove());
      headRow.querySelectorAll('th').forEach(h => h.classList.remove('global-sorted'));
      const arrow = document.createElement('span');
      arrow.className = 'global-sort-indicator';
      arrow.textContent = dir === 'asc' ? ' ▲' : ' ▼';
      th.appendChild(arrow);
      th.classList.add('global-sorted');
    };

    document.addEventListener('click', onHeaderClick);
    return () => document.removeEventListener('click', onHeaderClick);
  }, []);

  return null;
}
