import { useEffect, useState, useMemo } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import { invoices, payments, students, schoolSetup } from '../api';
import { adToBs } from '../utils/nepaliDate';
import type { SchoolProfile } from '../types';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, Th, Tr, TabCards,
  LoadingState, EmptyState, Badge, Money,
} from '../components/CuteUI';

const NEPAL_MONTHS = ['Baisakh','Jestha','Ashadh','Shrawan','Bhadra','Ashwin','Kartik','Mangsir','Poush','Magh','Falgun','Chaitra'];
const MONTH_COLORS: Record<string, string> = {
  Baisakh: 'from-sky-400 to-indigo-500', Jestha: 'from-indigo-400 to-violet-500', Ashadh: 'from-violet-400 to-purple-500',
  Shrawan: 'from-sky-500 to-sky-600', Bhadra: 'from-rose-400 to-rose-500', Ashwin: 'from-sky-500 to-orange-500',
  Kartik: 'from-amber-400 to-amber-500', Mangsir: 'from-yellow-400 to-amber-500', Poush: 'from-lime-400 to-emerald-500',
  Magh: 'from-emerald-400 to-emerald-500', Falgun: 'from-teal-400 to-teal-500', Chaitra: 'from-cyan-400 to-sky-500',
};
const MONTH_NP: Record<string, string> = {
  Baisakh: 'बैशाख', Jestha: 'जेठ', Ashadh: 'असार', Shrawan: 'श्रावण', Bhadra: 'भाद्र', Ashwin: 'आश्विन',
  Kartik: 'कार्तिक', Mangsir: 'मंसिर', Poush: 'पौष', Magh: 'माघ', Falgun: 'फाल्गुन', Chaitra: 'चैत्र',
};

interface StudentInfo {
  id: number; first_name: string; last_name: string; admission_no: string;
  current_class: number; class_room_name: string; section_name: string;
  father_name: string; phone: string; email: string; gender: string;
}

export default function StudentInvoiceDetailPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const pathParts = location.pathname.split('/');
  const id = pathParts[pathParts.length - 1];
  const [school, setSchool] = useState<SchoolProfile | null>(null);
  const [student, setStudent] = useState<StudentInfo | null>(null);
  const [studentInvoices, setStudentInvoices] = useState<any[]>([]);
  const [studentPayments, setStudentPayments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'overview' | 'invoices' | 'payments' | 'months'>('overview');
  const studentId = Number(id);
  const { currentYear } = useActiveAcademicYear();

  useEffect(() => {
    if (!studentId) { navigate('/finance/fee-invoice'); return; }
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const [schoolRes, stuRes, invRes, payRes] = await Promise.allSettled([
          schoolSetup.getProfile(), students.get(studentId),
          invoices.list({ student: studentId, academic_year: currentYear?.id, page_size: 100 }),
          payments.list({ student: studentId, academic_year: currentYear?.id, page_size: 100 }),
        ]);
        if (cancelled) return;
        if (schoolRes.status === 'fulfilled') setSchool(schoolRes.value.data);
        if (stuRes.status === 'fulfilled') setStudent(stuRes.value.data as any);
        if (invRes.status === 'fulfilled') setStudentInvoices(invRes.value.data.results || []);
        if (payRes.status === 'fulfilled') setStudentPayments(payRes.value.data.results || []);
      } catch (err: any) { /* ignore */ }
      if (!cancelled) setLoading(false);
    };
    load();
    return () => { cancelled = true; };
  }, [studentId, navigate, currentYear?.id]);

  const handleDeleteInvoice = async (inv: any) => {
    if (!confirm(`Delete invoice ${inv.invoice_no}?\nPaid: NPR ${Number(inv.amount_paid||0).toLocaleString()}\n\nThis cannot be undone.`)) return;
    try {
      await invoices.delete(inv.id);
      toast.success(`Invoice ${inv.invoice_no} deleted`);
      setStudentInvoices(prev => prev.filter(i => i.id !== inv.id));
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to delete invoice');
    }
  };

  const allItems = useMemo(() => {
    const items: any[] = [];
    for (const inv of studentInvoices) if (inv.items) items.push(...inv.items.map((it: any) => ({ ...it, invoice_no: inv.invoice_no })));
    return items;
  }, [studentInvoices]);

  const feeByHead = useMemo(() => {
    const map = new Map<string, { total: number; discount: number; fine: number; waived: number; paid: number; due: number; months: Set<string> }>();
    for (const item of allItems) {
      const name = item.fee_head_name || `Fee #${item.fee_head}`;
      const ex = map.get(name) || { total: 0, discount: 0, fine: 0, waived: 0, paid: 0, due: 0, months: new Set() };
      ex.total += Number(item.amount) || 0;
      ex.discount += Number(item.discount) || 0;
      ex.fine += Number(item.fine) || 0;
      ex.waived += Number(item.fine_waived || 0);
      ex.paid += Number(item.amount_paid) || 0;
      if (item.month) ex.months.add(item.month);
      map.set(name, ex);
    }
    return [...map.entries()].map(([name, d]) => ({ name, total: d.total, discount: d.discount, fine: d.fine, paid: d.paid, due: Math.max(0, d.total - d.discount + d.fine - d.waived - d.paid), net: Math.max(0, d.total - d.discount + d.fine - d.waived), months: [...d.months] }));
  }, [allItems]);

  const monthSummary = useMemo(() => {
    return NEPAL_MONTHS.map(m => {
      const mi = allItems.filter(i => i.month === m);
      const total = mi.reduce((s, i) => s + (Number(i.amount) || 0), 0);
      const discount = mi.reduce((s, i) => s + (Number(i.discount) || 0), 0);
      const fine = mi.reduce((s, i) => s + (Number(i.fine) || 0), 0);
      const waived = mi.reduce((s, i) => s + Number(i.fine_waived || 0), 0);
      const paid = mi.reduce((s, i) => s + (Number(i.amount_paid) || 0), 0);
      const byHead = new Map<string, { total: number; discount: number; fine: number; paid: number }>();
      for (const i of mi) {
        const h = i.fee_head_name || 'Fee';
        const ex = byHead.get(h) || { total: 0, discount: 0, fine: 0, paid: 0 };
        ex.total += Number(i.amount) || 0;
        ex.discount += Number(i.discount) || 0;
        ex.fine += Number(i.fine) || 0;
        ex.paid += Number(i.amount_paid) || 0;
        byHead.set(h, ex);
      }
      return { month: m, total, discount, fine, paid, due: Math.max(0, total - discount + fine - waived - paid), heads: [...byHead.entries()].map(([h, d]) => ({ name: h, ...d })) };
    });
  }, [allItems]);

  const totalInvoice = studentInvoices.reduce((s, i) => s + (Number(i.total_amount) || 0), 0);
  const totalPaid = studentInvoices.reduce((s, i) => s + (Number(i.amount_paid) || 0), 0);
  const totalBalance = studentInvoices.reduce((s, i) => s + (Number(i.balance) || 0), 0);
  // Gross matra dekhauda fine bhako bill ma Paid > Total dekhchha — tesaile
  // Net Payable (gross - discount + fine) nai main figure ho.
  const totalDiscount = allItems.reduce((s, i) => s + (Number(i.discount) || 0), 0);
  const totalFine = allItems.reduce((s, i) => s + (Number(i.fine) || 0), 0);
  const totalWaived = allItems.reduce((s, i) => s + Number(i.fine_waived || 0), 0);
  const netPayable = Math.max(0, totalInvoice - totalDiscount + totalFine - totalWaived);
  const paidPct = netPayable > 0 ? Math.min(100, Math.round((totalPaid / netPayable) * 100)) : 0;

  const invoicesByHead = useMemo(() => {
    const map = new Map<string, any[]>();
    for (const inv of studentInvoices) {
      if (!inv.items) continue;
      const heads = new Map<string, { items: any[]; total: number; discount: number; fine: number; waived: number; paid: number }>();
      for (const item of inv.items) {
        const h = item.fee_head_name || 'Fee';
        const ex = heads.get(h) || { items: [], total: 0, discount: 0, fine: 0, waived: 0, paid: 0 };
        ex.items.push(item);
        ex.total += Number(item.amount) || 0;
        ex.discount += Number(item.discount) || 0;
        ex.fine += Number(item.fine) || 0;
        ex.waived += Number(item.fine_waived || 0);
        ex.paid += Number(item.amount_paid) || 0;
        heads.set(h, ex);
      }
      for (const [h, d] of heads) {
        if (!map.has(h)) map.set(h, []);
        map.get(h)!.push({ invoice: inv, items: d.items, total: d.total, discount: d.discount, fine: d.fine, waived: d.waived, paid: d.paid, due: Math.max(0, d.total - d.discount + d.fine - d.waived - d.paid) });
      }
    }
    return [...map.entries()].map(([name, entries]) => ({ name, entries, total: entries.reduce((s, e) => s + e.total, 0), paid: entries.reduce((s, e) => s + e.paid, 0), due: entries.reduce((s, e) => s + e.due, 0), net: entries.reduce((s, e) => s + Math.max(0, e.total - e.discount + e.fine - e.waived), 0) }));
  }, [studentInvoices]);

  if (loading) return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={THEMES.sky} emoji="🧾" title="Student Invoices"
        subtitle="Loading student fee history…" />
      <Panel><LoadingState theme={THEMES.sky} label="Loading..." /></Panel>
    </div>
  );

  if (!student) return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={THEMES.sky} emoji="🧾" title="Student Invoices"
        subtitle="We couldn't find that student 😢" />
      <Panel>
        <EmptyState theme={THEMES.sky} emoji="❌" title="Student not found" hint="This student may have been removed." />
        <div className="p-4 flex justify-center">
          <button onClick={() => navigate('/finance/fee-invoice')}
            className="px-4 py-2.5 bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-2xl text-sm font-bold shadow-lg shadow-sky-200/50 hover:shadow-xl transition-all">
            ← Back
          </button>
        </div>
      </Panel>
    </div>
  );

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={THEMES.sky} emoji="🧾" title={`${student.first_name} ${student.last_name}`}
        subtitle={`${student.admission_no} · ${student.class_room_name}${student.section_name ? ` · ${student.section_name}` : ''} — ${currentYear?.name || 'current session'} fee history 💙`}
        badge={{ emoji: '💰', value: `Rs. ${netPayable.toLocaleString()}`, label: 'Net Bill' }} />

      <div className="flex flex-wrap items-center justify-end gap-3">
        <div className="text-right">
          <p className="text-xs font-bold text-slate-700">{student.father_name || '-' }</p>
          <p className="text-[10px] text-slate-400">{student.phone || student.email || '-' }</p>
        </div>
        <button onClick={() => navigate('/finance/fee-invoice')}
          className="px-4 py-2.5 bg-white/80 border border-sky-200 text-sky-700 text-sm font-bold rounded-2xl shadow-sm hover:bg-sky-50 transition-all flex items-center gap-2">
          <span>←</span> Back
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={THEMES.sky} emoji="🧮" label="Total Bill (Net)" value={`Rs. ${netPayable.toLocaleString()}`} tint="bg-sky-400" />
        <StatCard dense theme={THEMES.sky} emoji="✅" label="Paid" value={`Rs. ${totalPaid.toLocaleString()}`} tint="bg-emerald-400" hint={`${paidPct}% paid`} />
        <StatCard dense theme={THEMES.sky} emoji="⚠️" label="Balance Due" value={`Rs. ${totalBalance.toLocaleString()}`} tint="bg-rose-400" hint={totalBalance <= 0 ? 'Sabai clear ✓' : 'Tirna baki'} />
        <StatCard dense theme={THEMES.sky} emoji="🏷️" label="Discount" value={`− Rs. ${totalDiscount.toLocaleString()}`} tint="bg-amber-400" />
        <StatCard dense theme={THEMES.sky} emoji="🚨" label="Fine" value={`+ Rs. ${totalFine.toLocaleString()}`} tint="bg-rose-400" />
      </div>

      <Panel>
        <div className="p-4">
          <SectionTitle emoji="💰" title="Fee Head Summary"
            sub={`${feeByHead.length} fee head${feeByHead.length === 1 ? '' : 's'} · gross ${totalInvoice.toLocaleString()}${totalDiscount > 0 ? ` − ${totalDiscount.toLocaleString()}` : ''}${totalFine > 0 ? ` + ${totalFine.toLocaleString()}` : ''}`} />

          {feeByHead.length === 0 ? (
            <div className="mt-3">
              <EmptyState theme={THEMES.sky} emoji="💰" title="No fee heads yet" hint="Nothing has been billed for this student." />
            </div>
          ) : (
            <>
              <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {feeByHead.slice(0, 6).map(fh => {
                  const net = Math.max(0, fh.total - fh.discount + fh.fine);
                  const pct = net > 0 ? Math.min(100, Math.round((fh.paid / net) * 100)) : (fh.paid > 0 ? 100 : 0);
                  return (
                    <div key={fh.name} className="group relative overflow-hidden bg-white/80 backdrop-blur-md rounded-2xl border border-white p-3 hover:shadow-md transition">
                      <div className={`absolute -top-5 -right-5 w-14 h-14 rounded-full blur-xl opacity-20 ${
                        fh.due <= 0 ? 'bg-emerald-400' : fh.paid > 0 ? 'bg-amber-400' : 'bg-rose-400'}`} />
                      <div className="relative flex items-center justify-between gap-2 mb-1.5">
                        <span className="text-[10px] font-extrabold text-slate-600 truncate">{fh.name}</span>
                        <Badge tone={fh.due <= 0 ? 'emerald' : fh.paid > 0 ? 'amber' : 'rose'}>
                          {fh.due <= 0 ? '✓ Paid' : `${pct}%`}
                        </Badge>
                      </div>
                      <Money value={fh.net} tone="slate" strong />
                      <div className="relative mt-2 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div className={`h-full rounded-full transition-all ${fh.due <= 0 ? 'bg-gradient-to-r from-emerald-400 to-teal-400' : 'bg-gradient-to-r from-amber-400 to-orange-400'}`} style={{ width: `${pct}%` }} />
                      </div>
                      <div className="relative flex justify-between mt-1.5 text-[10px] font-bold">
                        <span className="text-emerald-600 font-mono">Paid: {fh.paid.toLocaleString()}</span>
                        <span className="text-rose-500 font-mono">Due: {fh.due.toLocaleString()}</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-3 overflow-x-auto -mx-4 -mb-4">
                <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Student Invoices</caption>
                  <thead className="border-b border-slate-100 bg-slate-50/60">
                    <tr>
                      <Th>Fee Head</Th>
                      <Th align="right">Net Bill</Th>
                      <Th align="right">Paid</Th>
                      <Th align="right">Due</Th>
                      <Th className="text-center">Status</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {feeByHead.map((fh) => (
                      <Tr key={fh.name} theme={THEMES.sky}>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-100 to-orange-100 text-amber-600 flex items-center justify-center text-xs shrink-0">💰</span>
                            <span className="font-bold text-slate-700 truncate">{fh.name}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right"><Money value={fh.net} tone="slate" strong /></td>
                        <td className="px-3 py-2.5 text-right"><Money value={fh.paid} tone="emerald" strong /></td>
                        <td className="px-3 py-2.5 text-right"><Money value={fh.due} tone="rose" strong /></td>
                        <td className="px-3 py-2.5 text-center">
                          <Badge tone={fh.due <= 0 ? 'emerald' : fh.paid > 0 ? 'amber' : 'rose'}>
                            {fh.due <= 0 ? '✓ Paid' : fh.paid > 0 ? '◐ Partial' : '✗ Unpaid' }
                          </Badge>
                        </td>
                      </Tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </Panel>

      <TabCards dense theme={THEMES.sky} cols="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
        tabs={[
          { key: 'months', label: 'Month-wise', desc: 'B.S. month cards', emoji: '📅', count: monthSummary.filter(m => m.total > 0).length },
          { key: 'invoices', label: 'By Category', desc: 'Grouped by fee head', emoji: '📋', count: invoicesByHead.length },
          { key: 'payments', label: 'Payments', desc: 'Every receipt received', emoji: '💰', count: studentPayments.length },
        ]}
        active={activeTab === 'overview' ? 'months' : activeTab} onChange={k => setActiveTab(k as any)} />

      {/* ===== OVERVIEW ===== */}
      {activeTab === 'overview' && (
        <Panel>
          <div className="p-4">
            <SectionTitle emoji="📊" title="Overview" sub="Pick a view above to explore this student's fees" />
            <div className="mt-3">
              <EmptyState theme={THEMES.sky} emoji="📊" title="Choose a tab to continue"
                hint="Month-wise, By Category and Payments each show a different slice of the same bill." />
            </div>
          </div>
        </Panel>
      )}

      {/* ===== MONTH-WISE ===== */}
      {activeTab === 'months' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {monthSummary.map(m => {
            const hasFee = m.total > 0;
            const net = Math.max(0, m.total - m.discount + m.fine);
            const pct = hasFee ? (net > 0 ? Math.min(100, Math.round((m.paid / net) * 100)) : (m.paid > 0 ? 100 : 0)) : 0;
            const status = !hasFee ? 'none' : m.due <= 0 ? 'paid' : m.paid > 0 ? 'partial' : 'unpaid';
            return (
              <div key={m.month}
                className={`relative overflow-hidden rounded-2xl border shadow-sm transition hover:shadow-md ${
                  hasFee
                    ? status === 'paid' ? 'border-emerald-200 bg-gradient-to-br from-white to-emerald-50/40'
                      : status === 'partial' ? 'border-amber-200 bg-gradient-to-br from-white to-amber-50/40'
                      : 'border-rose-200 bg-gradient-to-br from-white to-rose-50/40'
                    : 'border-slate-100 bg-white/70'}`}>
                <div className={`relative overflow-hidden px-4 py-3 bg-gradient-to-r ${hasFee ? MONTH_COLORS[m.month] || 'from-slate-400 to-slate-500' : 'from-slate-300 to-slate-400'}`}>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-[11px] font-bold">{m.month}</p>
                      <p className="text-[9px] text-white/70">{MONTH_NP[m.month]}</p>
                    </div>
                    {hasFee && <p className="text-lg font-bold">{pct}%</p>}
                  </div>
                </div>
                {hasFee ? (
                  <div className="p-4 space-y-2.5">
                    <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div className={`h-full rounded-full transition-all ${status === 'paid' ? 'bg-gradient-to-r from-emerald-400 to-teal-400' : status === 'partial' ? 'bg-gradient-to-r from-amber-400 to-orange-400' : 'bg-gradient-to-r from-rose-400 to-rose-500'}`} style={{ width: `${pct}%` }} />
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div>
                        <p className="text-[8px] text-slate-400 font-extrabold uppercase">Net Bill</p>
                        <p className="font-mono text-xs font-bold text-slate-800">{net.toLocaleString()}</p>
                      </div>
                      <div>
                        <p className="text-[8px] text-emerald-500 font-extrabold uppercase">Paid</p>
                        <p className="font-mono text-xs font-bold text-emerald-600">{m.paid.toLocaleString()}</p>
                      </div>
                      <div>
                        <p className="text-[8px] text-rose-500 font-extrabold uppercase">Due</p>
                        <p className="font-mono text-xs font-bold text-rose-600">{m.due.toLocaleString()}</p>
                      </div>
                    </div>
                    {m.heads.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1 border-t border-slate-100">
                        {m.heads.map(h => {
                          const hDue = Math.max(0, h.total - h.discount + h.fine - h.paid);
                          return (
                            <Badge key={h.name} tone={hDue <= 0 ? 'emerald' : h.paid > 0 ? 'amber' : 'slate'}>
                              {h.name}: {h.total.toLocaleString()}
                            </Badge>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-4 text-center">
                    <p className="text-[10px] text-slate-300 font-semibold">No Fee</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ===== INVOICES BY CATEGORY ===== */}
      {activeTab === 'invoices' && (
        <div className="space-y-3.5">
          {invoicesByHead.length === 0 ? (
            <Panel>
              <EmptyState theme={THEMES.sky} emoji="📋" title="No invoices found" hint="Nothing has been billed for this student yet." />
            </Panel>
          ) : invoicesByHead.map(cat => (
            <Panel key={cat.name}>
              <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-2xl bg-gradient-to-br from-amber-100 to-orange-100 text-amber-600 flex items-center justify-center text-sm">💰</span>
                  <div>
                    <p className="text-[12px] font-bold text-slate-800">{cat.name}</p>
                    <p className="text-[9px] text-slate-400">{cat.entries.length} invoice{cat.entries.length !== 1 ? 's' : ''}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Money value={cat.net} tone="slate" strong />
                  <Money value={cat.paid} tone="emerald" strong />
                  <Money value={cat.due} tone="rose" strong />
                </div>
              </div>
              <div className="divide-y divide-slate-50">
                {cat.entries.map((entry, eidx) => (
                  <div key={eidx} className="px-4 py-3 hover:bg-sky-50/30 transition">
                    <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Link to={`/invoices/${entry.invoice.id}`} title="Open invoice / waive fine / PDF"
                          className="font-mono text-[10px] font-extrabold bg-sky-50 text-sky-700 border border-sky-100 px-2 py-0.5 rounded-lg hover:bg-sky-100 hover:underline">
                          {entry.invoice.invoice_no}
                        </Link>
                        <span className="text-[9px] text-slate-400" title={entry.invoice.issue_date || ''}>{entry.invoice.issue_date ? (adToBs(String(entry.invoice.issue_date).slice(0,10)) || entry.invoice.issue_date) : ''}</span>
                        <Badge tone={entry.invoice.status === 'unpaid' || entry.invoice.status === 'overdue' ? 'rose' : entry.invoice.status === 'partial' ? 'amber' : 'emerald'}>
                          {(entry.invoice.status === 'partial' ? '◐ partial' : entry.invoice.status)}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10px] font-bold text-slate-700">Rs. {(entry.total - entry.discount + entry.fine).toLocaleString()}</span>
                        <span className="font-mono text-[10px] font-bold text-emerald-600">Rs. {entry.paid.toLocaleString()}</span>
                        <span className="font-mono text-[10px] font-bold text-rose-500">Rs. {entry.due.toLocaleString()}</span>
                        <button onClick={() => handleDeleteInvoice(entry.invoice)}
                          className="ml-1 px-2 py-1 rounded-lg text-[10px] font-bold text-rose-600 bg-rose-50 border border-rose-100 hover:bg-rose-100 transition"
                          title="Delete invoice (only if no payments/refunds)">Delete</button>
                      </div>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="cute-table w-full text-[10px]"><caption className="cute-caption">📋 Student Invoices</caption>
                        <thead className="border-b border-slate-100">
                          <tr>
                            <Th className="py-1.5">Month</Th>
                            <Th align="right" className="py-1.5">Billed</Th>
                            <Th align="right" className="py-1.5">Paid</Th>
                            <Th align="right" className="py-1.5">Due</Th>
                          </tr>
                        </thead>
                        <tbody>
                          {entry.items.map((item: any, idx: number) => {
                            const paid = Number(item.amount_paid || 0);
                            const iDue = Math.max(0, Number(item.amount || 0) - Number(item.discount || 0) + Number(item.fine || 0) - paid);
                            return (
                              <Tr key={idx} theme={THEMES.sky}>
                                <td className="py-1.5 px-3 text-slate-600 font-semibold">{item.month || '-' }</td>
                                <td className="py-1.5 px-3 text-right font-mono font-bold text-slate-800">{(paid + iDue).toLocaleString()}</td>
                                <td className="py-1.5 px-3 text-right font-mono font-bold text-emerald-600">{paid.toLocaleString()}</td>
                                <td className="py-1.5 px-3 text-right font-mono font-bold text-rose-500">{iDue.toLocaleString()}</td>
                              </Tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            </Panel>
          ))}
        </div>
      )}

      {/* ===== PAYMENTS ===== */}
      {activeTab === 'payments' && (
        <div className="space-y-2.5">
          {studentPayments.length === 0 ? (
            <Panel>
              <EmptyState theme={THEMES.sky} emoji="💰" title="No payments found" hint="No receipts have been recorded for this student." />
            </Panel>
          ) : studentPayments.map((pay) => {
            const modeGradients: Record<string, string> = { cash: 'from-emerald-400 to-teal-500', bank: 'from-sky-400 to-indigo-500', online: 'from-violet-400 to-purple-500', cheque: 'from-amber-400 to-orange-500' };
            const modeIcons: Record<string, string> = { cash: '💵', bank: '🏦', online: '💳', cheque: '📄' };
            const mode = pay.payment_mode || 'cash';
            return (
              <Panel key={pay.id}>
                <div className="flex items-stretch">
                  <div className={`w-1.5 bg-gradient-to-b ${modeGradients[mode] || 'from-slate-300 to-slate-400'}`} />
                  <div className="flex-1 p-4">
                    <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className={`w-10 h-10 bg-gradient-to-br ${modeGradients[mode] || 'from-slate-300 to-slate-400'} rounded-2xl text-white flex items-center justify-center text-lg shadow-md shrink-0`}>
                          {modeIcons[mode] || '💰' }
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] font-extrabold text-slate-700">{pay.payment_no}</span>
                            <Badge tone="slate">{mode}</Badge>
                          </div>
                          <p className="text-[9px] text-slate-400 mt-0.5">{pay.date_bs || pay.date}{pay.received_by_name ? ` · Received by ${pay.received_by_name}` : ''}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <Money value={pay.amount} tone="emerald" strong />
                        {Number(pay.discount || 0) > 0 && <p className="text-[9px] font-bold text-emerald-500 font-mono">Discount: − Rs. {Number(pay.discount).toLocaleString()}</p>}
                        {Number(pay.fine || 0) > 0 && <p className="text-[9px] font-bold text-rose-500 font-mono">Fine: + Rs. {Number(pay.fine).toLocaleString()}</p>}
                      </div>
                    </div>
                    {pay.items && pay.items.length > 0 && (
                      <div className="bg-slate-50/70 rounded-2xl p-3 border border-slate-100">
                        <p className="text-[8px] font-extrabold text-slate-400 uppercase tracking-wider mb-2">Fee Breakdown</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {pay.items.map((item: any, idx: number) => (
                            <div key={idx} className="flex items-center justify-between bg-white rounded-xl px-3 py-1.5 border border-slate-100">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="w-5 h-5 bg-gradient-to-br from-amber-100 to-orange-100 rounded-lg flex items-center justify-center text-[8px] shrink-0">💰</span>
                                <div className="min-w-0">
                                  <span className="text-[9px] font-semibold text-slate-700 truncate">{item.fee_head_name || 'Fee' }</span>
                                  {item.month && <span className="text-[8px] text-slate-400 ml-1">({item.month.slice(0, 3)})</span>}
                                </div>
                              </div>
                              <span className="font-mono text-[10px] font-bold text-slate-800">Rs. {Number(item.amount).toLocaleString()}</span>
                            </div>
                          ))}
                          {Number(pay.fine || 0) > 0 && (
                            <div className="flex items-center justify-between bg-rose-50/70 rounded-xl px-3 py-1.5 border border-rose-100">
                              <span className="text-[9px] font-bold text-rose-500">⚠️ Fine (lump)</span>
                              <span className="font-mono text-[10px] font-bold text-rose-600">+ Rs. {Number(pay.fine).toLocaleString()}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </Panel>
            );
          })}
        </div>
      )}
    </div>
  );
}
