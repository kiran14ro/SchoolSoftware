import { useState } from 'react';
import toast from 'react-hot-toast';
import { libraryApi, students } from '../../api';
import type { LibraryMember, LibraryIssue, LibraryFine, Student } from '../../types';
import {
  THEMES, type Theme, themeInputCls, PageHeader, StatCard, Panel, SectionTitle,
  Th, Tr, Badge, EmptyState, LoadingState, Money,
} from '../../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

interface ClearanceData {
  member: LibraryMember;
  student: Student | null;
  currentIssues: LibraryIssue[];
  overdueIssues: LibraryIssue[];
  pendingFines: LibraryFine[];
  totalFineAmount: number;
  lostBooks: any[];
  damagedBooks: any[];
  activeReservations: any[];
  isCleared: boolean;
}

const fmt = (n: number) => 'Rs. ' + Number(n || 0).toLocaleString('en-IN');

export default function LibraryClearancePage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [clearanceData, setClearanceData] = useState<ClearanceData | null>(null);
  const [searchResults, setSearchResults] = useState<Student[]>([]);
  const [showResults, setShowResults] = useState(false);

  const searchStudent = async (query: string) => {
    setSearchQuery(query);
    if (query.length < 2) {
      setSearchResults([]);
      setShowResults(false);
      return;
    }
    try {
      const res = await students.list({ search: query, is_active: true });
      setSearchResults(res.data.results || []);
      setShowResults(true);
    } catch {
      setSearchResults([]);
    }
  };

  const checkClearance = async (admissionNo: string) => {
    setLoading(true);
    setClearanceData(null);
    setShowResults(false);
    try {
      const memberRes = await libraryApi.members.list({ search: admissionNo });
      const members = memberRes.data.results || [];
      if (members.length === 0) {
        toast.error('No library member found for this student');
        setLoading(false);
        return;
      }
      const member = members[0];

      const [issuesRes, finesRes, reservationsRes] = await Promise.all([
        libraryApi.issues.list({ member: member.id, status: 'issued' }).catch(() => ({ data: { results: [] } })),
        libraryApi.fines.list({ member: member.id, status: 'unpaid' }).catch(() => ({ data: { results: [] } })),
        libraryApi.reservations.list({ member: member.id, status: 'active' }).catch(() => ({ data: { results: [] } })),
      ]);

      const currentIssues: LibraryIssue[] = issuesRes.data.results || [];
      const overdueIssues = currentIssues.filter((i: any) => i.status === 'overdue' || (i.due_date && new Date(i.due_date) < new Date()));
      const pendingFines: LibraryFine[] = finesRes.data.results || [];
      const totalFineAmount = pendingFines.reduce((sum: number, f: any) => sum + Number(f.amount || 0) - Number(f.paid_amount || 0), 0);
      const activeReservations = reservationsRes.data.results || [];

      const studentRes = await students.list({ search: admissionNo });
      const studentList = studentRes.data.results || [];
      const student = studentList.length > 0 ? studentList[0] : null;

      const isCleared = currentIssues.length === 0 && overdueIssues.length === 0 && totalFineAmount === 0 && activeReservations.length === 0;

      setClearanceData({
        member,
        student,
        currentIssues,
        overdueIssues,
        pendingFines,
        totalFineAmount,
        lostBooks: [],
        damagedBooks: [],
        activeReservations,
        isCleared,
      });
    } catch {
      toast.error('Failed to check clearance status');
    } finally {
      setLoading(false);
    }
  };

  const printCertificate = () => {
    if (!clearanceData) return;
    const win = window.open('', '_blank');
    if (!win) { toast.error('Pop-up blocked'); return; }
    const d = clearanceData;
    const statusColor = d.isCleared ? '#16a34a' : '#dc2626';
    const statusText = d.isCleared ? 'CLEARED' : 'NOT CLEARED';
    win.document.write(`<!DOCTYPE html><html><head><title>Library Clearance Certificate</title>
      <style>
        @media print { @page { size: A4; margin: 20mm; } body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
        body { font-family: 'Segoe UI', Tahoma, sans-serif; margin: 0; padding: 40px; color: #333; }
        .certificate { max-width: 700px; margin: 0 auto; border: 3px solid #0284C7; border-radius: 16px; padding: 40px; position: relative; }
        .header { text-align: center; margin-bottom: 30px; border-bottom: 2px solid #e2e8f0; padding-bottom: 20px; }
        .school-name { font-size: 24px; font-weight: 700; color: #075985; margin: 0; }
        .subtitle { font-size: 12px; color: #64748b; margin-top: 4px; }
        .title { font-size: 18px; font-weight: 600; text-align: center; margin: 20px 0; color: #0284C7; text-transform: uppercase; letter-spacing: 2px; }
        .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin: 20px 0; }
        .info-item { font-size: 13px; }
        .info-label { font-weight: 600; color: #64748b; }
        .info-value { color: #1e293b; }
        .status-badge { text-align: center; padding: 12px; border-radius: 12px; margin: 20px 0; font-size: 16px; font-weight: 700; }
        .footer { margin-top: 40px; display: flex; justify-content: space-between; align-items: flex-end; font-size: 12px; }
        .signature-line { border-top: 1px solid #94a3b8; width: 180px; padding-top: 6px; text-align: center; color: #64748b; }
        .watermark { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%) rotate(-30deg); font-size: 80px; font-weight: 900; opacity: 0.04; color: #0284C7; pointer-events: none; }
      </style></head><body>
      <div class="certificate">
        <div class="watermark">LIBRARY</div>
        <div class="header">
          <div class="school-name">🏫 School Software</div>
          <div class="subtitle">Library Clearance Certificate</div>
        </div>
        <div class="title">Library Clearance Certificate</div>
        <div class="info-grid">
          <div class="info-item"><span class="info-label">Student Name:</span> <span class="info-value">${d.student?.full_name || d.member.member_name || 'N/A'}</span></div>
          <div class="info-item"><span class="info-label">Admission No:</span> <span class="info-value">${d.student?.admission_no || 'N/A'}</span></div>
          <div class="info-item"><span class="info-label">Class/Section:</span> <span class="info-value">${d.student?.class_room_name || 'N/A'} ${d.student?.section_name || ''}</span></div>
          <div class="info-item"><span class="info-label">Member ID:</span> <span class="info-value">${d.member.member_id || d.member.id}</span></div>
        </div>
        <div class="status-badge" style="background:${statusColor}15;color:${statusColor};border:2px solid ${statusColor}30;">
          ${statusText}
        </div>
        ${!d.isCleared ? `<div style="background:#fef2f2;border:1px solid #fecaca;border-radius:12px;padding:16px;margin:16px 0;">
          <h4 style="margin:0 0 8px;color:#dc2626;font-size:13px;">Issues to Resolve:</h4>
          <ul style="margin:0;padding-left:20px;font-size:12px;color:#991b1b;">
            ${d.currentIssues.length > 0 ? `<li>${d.currentIssues.length} book(s) currently borrowed</li>` : ''}
            ${d.overdueIssues.length > 0 ? `<li>${d.overdueIssues.length} overdue book(s)</li>` : ''}
            ${d.totalFineAmount > 0 ? `<li>Pending fine: ${fmt(d.totalFineAmount)}</li>` : ''}
            ${d.activeReservations.length > 0 ? `<li>${d.activeReservations.length} active reservation(s)</li>` : ''}
          </ul>
        </div>` : ''}
        <p style="font-size:12px;color:#64748b;margin-top:16px;">
          This is to certify that the above-mentioned student has ${d.isCleared ? 'cleared' : 'not cleared'} all library obligations
          as of ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}.
        </p>
        <div class="footer">
          <div class="signature-line">Librarian Signature</div>
          <div style="text-align:center;color:#94a3b8;font-size:11px;">Date: ${new Date().toLocaleDateString()}</div>
          <div class="signature-line">Principal Signature</div>
        </div>
      </div>
      <script>window.onload=function(){window.print();}</script>
    </body></html>`);
    win.document.close();
  };

  return (
    <div className="animate-fadeIn space-y-3.5">
      {/* ==================== HEADER ==================== */}
      <PageHeader dense theme={theme} emoji="✅" title="Library Clearance"
        subtitle="Check clearance before promotion, transfer or withdrawal 💙"
        decor={['📜', '✨', '💫']}
        badge={{ emoji: clearanceData ? (clearanceData.isCleared ? '🎉' : '⚠️') : '🔍', value: clearanceData ? (clearanceData.isCleared ? 'Cleared' : 'Pending') : '—', label: 'Status' }} />

      {/* ==================== SEARCH ==================== */}
      <Panel className="p-4">
        <SectionTitle emoji="🔍" title="Search Student"
          sub="Type an admission number or name, then press Enter" />
        <div className="relative max-w-xl mt-3">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-base">🔍</span>
          <input
            type="text"
            placeholder="Search by admission number or student name..."
            value={searchQuery}
            onChange={e => searchStudent(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && searchQuery) checkClearance(searchQuery); }}
            className={`w-full pl-10 pr-4 py-3 border border-slate-200 rounded-2xl text-sm bg-white focus:ring-2 outline-none transition-all ${theme.ring}`}
          />
          {showResults && searchResults.length > 0 && (
            <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-2xl shadow-xl z-20 max-h-60 overflow-y-auto animate-slideDown">
              {searchResults.slice(0, 10).map(s => (
                <button key={s.id} onClick={() => { setSearchQuery(s.admission_no || s.full_name); setShowResults(false); checkClearance(s.admission_no || String(s.id)); }}
                  className="w-full text-left px-4 py-3 hover:bg-sky-50 border-b border-slate-50 last:border-0 transition-colors">
                  <div className="text-sm font-bold text-slate-700">{s.full_name}</div>
                  <div className="text-xs text-slate-400">{s.admission_no} • {s.class_room_name} {s.section_name}</div>
                </button>
              ))}
            </div>
          )}
        </div>
        {loading && (
          <div className="mt-3"><Panel><LoadingState theme={theme} label="Checking clearance status…" /></Panel></div>
        )}
      </Panel>

      {/* ==================== RESULTS ==================== */}
      {clearanceData && (
        <div className="animate-fadeIn space-y-3.5">
          {/* Status Banner */}
          <div className={`rounded-2xl p-4 border ${clearanceData.isCleared
            ? 'bg-gradient-to-r from-emerald-50 to-teal-50 border-emerald-200'
            : 'bg-gradient-to-r from-rose-50 to-sky-50 border-rose-200'
          }`}>
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-3.5">
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center text-2xl ${clearanceData.isCleared ? 'bg-emerald-100' : 'bg-rose-100'}`}>
                  {clearanceData.isCleared ? '✅' : '❌'}
                </div>
                <div>
                  <h2 className={`text-lg font-extrabold font-heading ${clearanceData.isCleared ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {clearanceData.isCleared ? 'CLEARED' : 'NOT CLEARED'}
                  </h2>
                  <p className={`text-xs font-medium ${clearanceData.isCleared ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {clearanceData.student?.full_name || clearanceData.member.member_name}
                    {clearanceData.student && ` (${clearanceData.student.admission_no})`}
                  </p>
                </div>
              </div>
              <button onClick={printCertificate}
                className={`px-4 py-2.5 bg-white border border-slate-200 rounded-2xl text-sm font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-2 shadow-sm transition-all`}>
                🖨️ Print Certificate
              </button>
            </div>
          </div>

          {/* Student Info */}
          {clearanceData.student && (
            <Panel className="p-4">
              <SectionTitle emoji="🎒" title="Student Information" sub="Who we are checking today" />
              <div className="mt-3 grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                {[
                  { label: 'Name', value: clearanceData.student.full_name, icon: '👤' },
                  { label: 'Admission No', value: clearanceData.student.admission_no, icon: '🆔' },
                  { label: 'Class/Section', value: `${clearanceData.student.class_room_name} ${clearanceData.student.section_name}`, icon: '🏫' },
                  { label: 'Member ID', value: clearanceData.member.member_id || clearanceData.member.id, icon: '🎫' },
                ].map(item => (
                  <div key={item.label} className="flex items-start gap-2.5 p-2.5 rounded-2xl bg-white border border-slate-100 hover:border-sky-200 hover:shadow-md transition-all">
                    <span className="w-7 h-7 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-xs shrink-0">{item.icon}</span>
                    <div className="min-w-0">
                      <p className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">{item.label}</p>
                      <p className="text-sm font-bold text-slate-700 truncate">{item.value}</p>
                    </div>
                  </div>
                ))}
              </div>
            </Panel>
          )}

          {/* Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            <StatCard dense theme={theme} emoji="📚" label="Books Borrowed" value={clearanceData.currentIssues.length} tint="bg-sky-400" />
            <StatCard dense theme={theme} emoji="⏰" label="Overdue Books" value={clearanceData.overdueIssues.length} tint="bg-rose-400" />
            <StatCard dense theme={theme} emoji="💰" label="Pending Fines" value={fmt(clearanceData.totalFineAmount)} tint="bg-amber-400" />
            <StatCard dense theme={theme} emoji="🔖" label="Reservations" value={clearanceData.activeReservations.length} tint="bg-violet-400" />
            <StatCard dense theme={theme} emoji={clearanceData.isCleared ? '🎉' : '⚠️'} label="Overall"
              value={clearanceData.isCleared ? 'Cleared' : 'Pending'} tint={clearanceData.isCleared ? 'bg-emerald-400' : 'bg-rose-400'} />
          </div>

          {/* Currently Borrowed */}
          {clearanceData.currentIssues.length > 0 && (
            <Panel>
              <div className="p-4">
                <SectionTitle emoji="📚" title={`Currently Borrowed Books (${clearanceData.currentIssues.length})`}
                  sub="Everything still out with the member" />
                <div className="mt-3 overflow-x-auto">
                  <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Library Clearance</caption>
                    <thead className="border-b border-slate-100 bg-slate-50/60">
                      <tr>
                        <Th>Book Title</Th>
                        <Th>Issue Date</Th>
                        <Th>Due Date</Th>
                        <Th>Status</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {clearanceData.currentIssues.map((issue: any) => {
                        const isOverdue = issue.status === 'overdue' || (issue.due_date && new Date(issue.due_date) < new Date());
                        return (
                          <Tr key={issue.id} theme={theme}>
                            <td className="px-3 py-2.5 font-bold text-slate-700">{issue.book_title || issue.book_name || `Copy #${issue.book_copy}`}</td>
                            <td className="px-3 py-2.5 text-xs text-slate-500">{issue.issue_date}</td>
                            <td className="px-3 py-2.5 text-xs text-slate-500">{issue.due_date}</td>
                            <td className="px-3 py-2.5">
                              <Badge tone={isOverdue ? 'rose' : 'emerald'}>{isOverdue ? 'Overdue' : 'Issued'}</Badge>
                            </td>
                          </Tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </Panel>
          )}

          {/* Pending Fines */}
          {clearanceData.pendingFines.length > 0 && (
            <Panel>
              <div className="p-4">
                <SectionTitle emoji="💰" title={`Pending Fines (${clearanceData.pendingFines.length})`}
                  sub="Amounts to settle before clearing" />
                <div className="mt-3 overflow-x-auto">
                  <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Library Clearance</caption>
                    <thead className="border-b border-slate-100 bg-slate-50/60">
                      <tr>
                        <Th>Reason</Th>
                        <Th align="right">Amount</Th>
                        <Th align="right">Paid</Th>
                        <Th align="right">Balance</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {clearanceData.pendingFines.map((fine: any) => (
                        <Tr key={fine.id} theme={theme}>
                          <td className="px-3 py-2.5 font-semibold text-slate-700">{fine.reason || fine.fine_type || 'N/A'}</td>
                          <td className="px-3 py-2.5 text-right"><Money value={fine.amount} tone="slate" /></td>
                          <td className="px-3 py-2.5 text-right"><Money value={fine.paid_amount} tone="emerald" /></td>
                          <td className="px-3 py-2.5 text-right"><Money value={Number(fine.amount) - Number(fine.paid_amount || 0)} tone="rose" strong /></td>
                        </Tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </Panel>
          )}

          {/* Reservations */}
          {clearanceData.activeReservations.length > 0 && (
            <Panel>
              <div className="p-4">
                <SectionTitle emoji="🔖" title={`Active Reservations (${clearanceData.activeReservations.length})`}
                  sub="Holds waiting to be picked up" />
                <div className="mt-3 overflow-x-auto">
                  <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Library Clearance</caption>
                    <thead className="border-b border-slate-100 bg-slate-50/60">
                      <tr>
                        <Th>Book</Th>
                        <Th>Reserved On</Th>
                        <Th>Status</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {clearanceData.activeReservations.map((res: any) => (
                        <Tr key={res.id} theme={theme}>
                          <td className="px-3 py-2.5 font-bold text-slate-700">{res.book_title || res.book_name || `Copy #${res.book_copy}`}</td>
                          <td className="px-3 py-2.5 text-xs text-slate-500">{res.reservation_date || res.created_at}</td>
                          <td className="px-3 py-2.5"><Badge tone="amber">Active</Badge></td>
                        </Tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </Panel>
          )}

          {/* All Clear */}
          {clearanceData.isCleared && (
            <Panel className="p-4">
              <EmptyState theme={theme} emoji="🎉" title="All clear!"
                hint="All library obligations have been cleared. This student is eligible for promotion, transfer, or withdrawal." />
            </Panel>
          )}
        </div>
      )}

      {/* ==================== EMPTY STATE ==================== */}
      {!clearanceData && !loading && (
        <Panel className="p-4">
          <EmptyState theme={theme} emoji="📋" title="Library Clearance Check"
            hint="Search for a student by admission number or name to check their library clearance status. This is required before student promotion, transfer, or withdrawal." />
        </Panel>
      )}
    </div>
  );
}
