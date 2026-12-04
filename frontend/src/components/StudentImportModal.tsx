import { useRef, useState } from 'react';
import toast from 'react-hot-toast';
import * as XLSX from 'xlsx';
import { students } from '../api';
import type { StudentImportResult } from '../api';
import { THEMES, type Theme, Modal, NoticeBar, Badge } from './CuteUI';

const theme: Theme = THEMES.sky;

/** Header keys (after normalising the same way the backend does) that cover
 *  the name columns, so the preview can warn before the upload does. */
const FULL_NAME_KEYS = ['name', 'studentname', 'fullname', 'studentsname', 'studentfullname', 'नाम', 'विद्यार्थीनाम'];
const FIRST_KEYS = ['firstname', 'fname', 'givenname'];
const LAST_KEYS = ['lastname', 'lname', 'surname', 'familyname'];

const norm = (header: string) => header.toLowerCase().replace(/[^0-9a-z\u0900-\u097f]+/g, '');

type Preview = {
  file: File;
  fileName: string;
  headers: string[];
  rows: string[][];
  total: number;
  /** Required name columns the sheet does not have. */
  missing: string[];
};

const cellText = (value: unknown): string => {
  if (value == null) return '';
  if (value instanceof Date) {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
  }
  if (typeof value === 'number' && Number.isInteger(value)) return String(value);
  return String(value);
};

/**
 * Upload dialog for the Students page: pick a sheet, see what the importer
 * makes of it, check every row without saving, then import. The file itself
 * is sent to the server both times - the backend re-reads it, so what the
 * preview shows and what gets created can never disagree about the source.
 */
export default function StudentImportModal({ onClose, academicYear, yearLabel, onImported }: {
  onClose: () => void;
  /** Session the students land in; 0 means none is selected yet. */
  academicYear: number;
  yearLabel?: string;
  onImported: () => void;
}) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [reading, setReading] = useState(false);
  const [result, setResult] = useState<StudentImportResult | null>(null);
  const [updateExisting, setUpdateExisting] = useState(false);
  const [busy, setBusy] = useState<'validate' | 'import' | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const pickFile = async (file?: File | null) => {
    if (!file) return;
    setResult(null);
    if (!/\.(xlsx|xlsm)$/i.test(file.name)) {
      toast.error('Only .xlsx works — open the file and Save As → .xlsx, then try again');
      return;
    }
    setReading(true);
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const grid = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '', blankrows: false });
      if (!grid.length) {
        toast.error('That sheet is empty');
        return;
      }
      // The header is not always Excel row 1 — sheets often open with a
      // title line ("Grade 10 — 2082") above it, so scan the first rows for
      // the one that names the columns, the same way the backend does.
      let headerIdx = 0;
      for (let i = 0; i < Math.min(15, grid.length); i++) {
        const keys = grid[i].map(cell => norm(cellText(cell)));
        if (keys.some(key => FULL_NAME_KEYS.includes(key) || FIRST_KEYS.includes(key) || LAST_KEYS.includes(key))) {
          headerIdx = i;
          break;
        }
      }
      const headers = grid[headerIdx].map(cellText);
      const rows = grid
        .slice(headerIdx + 1)
        .filter(row => row.some(cell => cellText(cell) !== ''))
        .map(row => headers.map((_, col) => cellText(row[col])));

      const keys = headers.map(norm);
      const hasFullName = keys.some(key => FULL_NAME_KEYS.includes(key));
      const missing: string[] = [];
      if (!hasFullName && !keys.some(key => FIRST_KEYS.includes(key))) missing.push('First Name / Name');
      if (!hasFullName && !keys.some(key => LAST_KEYS.includes(key))) missing.push('Last Name / Name');

      setPreview({ file, fileName: file.name, headers, rows, total: rows.length, missing });
    } catch {
      toast.error('Could not read that file — is it really an Excel workbook?');
    } finally {
      setReading(false);
    }
  };

  const run = async (validateOnly: boolean) => {
    if (!preview || preview.missing.length || !academicYear) return;
    setBusy(validateOnly ? 'validate' : 'import');
    try {
      const res = await students.importExcel(preview.file, {
        academic_year: academicYear, validateOnly, updateExisting,
      });
      setResult(res.data);
      if (validateOnly) {
        if (res.data.errors.length) {
          toast(`${res.data.errors.length} row(s) need fixing — see the list below`, { icon: '🔍' });
        } else if (res.data.created === 0 && res.data.updated > 0) {
          toast(`${res.data.updated} existing student${res.data.updated === 1 ? '' : 's'} will be updated`, { icon: '♻️' });
        } else if (res.data.created === 0 && res.data.skipped > 0) {
          toast(`${res.data.skipped} row(s) already exist — nothing new to import`, { icon: '✅' });
        } else {
          toast.success('✅ Every row looks good — hit Import');
        }
      } else {
        if (res.data.created > 0 || res.data.updated > 0) {
          toast.success(`🎉 ${res.data.created} new · ${res.data.updated} updated student${(res.data.created + res.data.updated) === 1 ? '' : 's'}`);
        } else if (res.data.skipped > 0) {
          toast(`${res.data.skipped} student${res.data.skipped === 1 ? '' : 's'} already enrolled — nothing new to add`, { icon: '✅' });
        } else {
          toast.error('No rows were imported — check the sheet and errors below');
        }
        onImported();
      }
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      toast.error(typeof detail === 'string' ? detail : 'Import failed — check the file and try again');
    } finally {
      setBusy(null);
    }
  };

  const downloadTemplate = async () => {
    try {
      const res = await students.importTemplate();
      const url = URL.createObjectURL(res.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'student_import_template.xlsx';
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error('Could not download the template');
    }
  };

  const ready = !!preview && preview.missing.length === 0 && !!academicYear && !busy && !reading;
  const showColumns = preview?.headers.slice(0, 8) ?? [];
  const showRows = preview?.rows.slice(0, 5) ?? [];

  return (
    <Modal wide theme={theme} emoji="📥" title="Import students from Excel"
      subtitle={academicYear ? `Into session ${yearLabel || ''}`.trim() : 'Pick a session first'}
      onClose={onClose}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button onClick={downloadTemplate}
            className="px-3.5 py-2 text-sm font-bold text-sky-600 hover:bg-sky-100 rounded-xl transition-colors">
            ⤓ Download template
          </button>
          <div className="flex items-center gap-2">
            <button onClick={onClose}
              className="px-4 py-2 text-sm font-semibold text-slate-500 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition-colors">
              Cancel
            </button>
            <button onClick={() => run(true)} disabled={!ready}
              className="px-4 py-2 text-sm font-bold bg-white border border-slate-200 text-slate-600 hover:border-sky-300 hover:text-sky-600 rounded-xl transition-all disabled:opacity-40">
              {busy === 'validate' ? 'Checking…' : '✅ Validate'}
            </button>
            <button onClick={() => run(false)} disabled={!ready}
              className={`px-5 py-2 text-sm font-bold bg-gradient-to-r ${theme.btn} text-white rounded-xl shadow-lg ${theme.btnShadow} hover:shadow-xl transition-all disabled:opacity-40`}>
              {busy === 'import' ? 'Importing…' : '📥 Import'}
            </button>
          </div>
        </div>
      }>
      <div className="space-y-3.5">
        {!academicYear && (
          <NoticeBar tone="rose" emoji="🎯">
            Choose a session on the filter above first — imported students land in that session.
          </NoticeBar>
        )}

        <label className="block rounded-2xl border-2 border-dashed border-sky-200 bg-sky-50/50 p-6 text-center cursor-pointer transition-all hover:border-sky-400 hover:bg-sky-50">
          <input ref={inputRef} type="file" accept=".xlsx,.xlsm,.xls,.csv" className="hidden"
            onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; pickFile(file); }} />
          <span className="text-3xl">📄</span>
          <p className="mt-2 text-sm font-bold text-slate-700">
            {reading ? 'Reading your sheet…' : preview ? '🔄 Choose a different file' : 'Click to choose your Excel file'}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            .xlsx only · first sheet is read · first row must be the column headers
          </p>
        </label>

        {preview && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="sky">📎 {preview.fileName}</Badge>
              <Badge tone="violet">{preview.total} rows</Badge>
              <Badge tone="slate">{preview.headers.length} columns</Badge>
            </div>

            <label className="flex items-start gap-2.5 rounded-2xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 cursor-pointer hover:border-sky-300 transition-colors">
              <input type="checkbox" checked={updateExisting}
                onChange={e => { setUpdateExisting(e.target.checked); setResult(null); }}
                className="mt-0.5 h-4 w-4 accent-sky-500" />
              <span className="text-xs leading-snug text-slate-600">
                <b>Update students already in the system</b> — when an admission number already exists,
                refresh that student from this sheet instead of skipping the row. Off by default so
                re-uploading the same sheet is safe.
              </span>
            </label>

            {preview.missing.length > 0 ? (
              <NoticeBar tone="rose" emoji="🚫">
                Missing required column(s): {preview.missing.join(', ')} — or download the template to see the format.
              </NoticeBar>
            ) : (
              <NoticeBar tone="emerald" emoji="✅">
                Name columns found. Validate first if you want to see row-by-row problems before importing.
              </NoticeBar>
            )}

            {showColumns.length > 0 && (
              <div className="rounded-2xl border border-slate-100 bg-white p-3">
                <p className="mb-1.5 text-xs font-extrabold text-slate-600">Peek at the first rows</p>
                <div className="overflow-x-auto">
                  <table className="cute-table w-full text-[11px]"><caption className="cute-caption">📋 Import students from Excel</caption>
                    <thead>
                      <tr>
                        {showColumns.map((header, i) => (
                          <th key={i} className="whitespace-nowrap rounded-lg bg-slate-50 px-2 py-1 text-left font-bold text-slate-500">
                            {header || '—'}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {showRows.map((row, ri) => (
                        <tr key={ri}>
                          {showColumns.map((_, ci) => (
                            <td key={ci} className="max-w-[160px] truncate border-b border-slate-50 px-2 py-1 text-slate-600">
                              {row[ci]}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {(preview.headers.length > 8 || preview.rows.length > 5) && (
                  <p className="mt-1.5 text-[10px] text-slate-400">
                    Showing 8 of {preview.headers.length} columns and 5 of {preview.rows.length} rows.
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {result && (
          <div className="space-y-2.5">
            <NoticeBar
              tone={result.errors.length ? 'amber' : result.created === 0 && result.updated === 0 && result.skipped > 0 ? 'amber' : result.validate_only ? 'sky' : 'emerald'}
              emoji={result.errors.length ? '🔍' : result.created === 0 && result.updated > 0 ? '♻️' : result.created === 0 && result.skipped > 0 ? '♻️' : result.validate_only ? '🔍' : '🎉'}>
              {result.validate_only
                ? `${result.created} new row${result.created === 1 ? '' : 's'} ready · ${result.updated} update${result.updated === 1 ? '' : 's'} ready · ${result.skipped} duplicate admission number${result.skipped === 1 ? '' : 's'} skipped${result.errors.length ? ` · ${result.errors.length} need fixing` : ''}`
                : `${result.created} new student${result.created === 1 ? '' : 's'} imported · ${result.updated} updated · ${result.skipped} already enrolled (skipped)${result.errors.length ? ` · ${result.errors.length} failed` : ''}`}
            </NoticeBar>

            {result.created === 0 && result.updated === 0 && result.skipped > 0 && result.errors.length === 0 && (
              <NoticeBar tone="sky" emoji="📋">
                Every row matched an admission number that is already in the system — that is why nothing new was added.
                These {result.skipped} student{result.skipped === 1 ? '' : 's'} are already enrolled. Turn on
                “Update students already in the system” above to refresh their details from this sheet instead.
              </NoticeBar>
            )}

            {result.unmapped_columns.length > 0 && (
              <NoticeBar tone="amber" emoji="🙈">
                Skipped column{result.unmapped_columns.length === 1 ? '' : 's'} (no matching field in the system):{' '}
                {result.unmapped_columns.join(', ')}. Every other column was imported.
              </NoticeBar>
            )}

            {result.errors.length > 0 && (
              <div className="rounded-2xl border border-rose-100 bg-rose-50/60 p-3">
                <p className="mb-2 text-xs font-extrabold text-rose-600">Rows to fix in your sheet</p>
                <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
                  {result.errors.map(entry => (
                    <p key={`${entry.row}-${entry.error}`} className="text-[11px] leading-snug text-rose-700">
                      <b>Row {entry.row}</b>{entry.student ? ` · ${entry.student}` : ''} — {entry.error}
                    </p>
                  ))}
                </div>
              </div>
            )}

            {!result.validate_only && (
              <p className="text-[11px] text-slate-400">
                Admission numbers already in the system are skipped, so importing the same sheet again is safe.
                Fix the failed rows and import again for just those.
              </p>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
