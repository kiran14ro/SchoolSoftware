import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { invoices } from '../api';
import { API_URL } from '../utils/constants';
import { useAuth } from '../context/AuthContext';
import type { Invoice } from '../types';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, Th, Tr,
  LoadingState, EmptyState, Badge, Money, GroupLabel, themeInputCls,
} from '../components/CuteUI';

const STATUS_TONE: Record<string, 'emerald' | 'amber' | 'rose'> = {
  paid: 'emerald',
  partial: 'amber',
  unpaid: 'rose',
  overdue: 'rose',
};

export default function InvoiceDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [loading, setLoading] = useState(true);

  // Waiving money off is an accounts job. The API enforces this too; hiding the
  // button just stops offering a teacher an action that will be refused.
  const canWaive = user?.role === 'ADMIN' || user?.role === 'ACCOUNTANT';
  const [waiveFor, setWaiveFor] = useState<any | null>(null);
  const [waiveAmount, setWaiveAmount] = useState('');
  const [waiveReason, setWaiveReason] = useState('');
  const [waiving, setWaiving] = useState(false);

  const load = () => invoices.get(Number(id)).then(res => setInvoice(res.data));

  useEffect(() => {
    if (id) {
      load().finally(() => setLoading(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const downloadPdf = async () => {
    if (!invoice) return;
    try {
      const token = localStorage.getItem('access_token');
      const res = await fetch(`${API_URL}/fees/invoices/${invoice.id}/pdf/`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('PDF unavailable');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `${invoice.invoice_no}.pdf`; a.click();
      URL.revokeObjectURL(url);
    } catch { toast.error('Could not download this invoice PDF'); }
  };

  const openWaiver = (item: any) => {
    setWaiveFor(item);
    setWaiveAmount('');
    setWaiveReason('');
  };

  const submitWaiver = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!waiveFor) return;
    if (!waiveReason.trim()) {
      toast.error('A reason is required for a waiver');
      return;
    }
    setWaiving(true);
    try {
      const res = await invoices.waiveFine({
        invoice_id: invoice!.id,
        item_id: waiveFor.id,
        // Blank means "waive whatever is left", which is the common case.
        ...(waiveAmount.trim() ? { amount: waiveAmount.trim() } : {}),
        reason: waiveReason.trim(),
      });
      toast.success(`Waived NPR ${Number(res.data.fine_waived).toLocaleString()}`);
      setWaiveFor(null);
      await load();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Could not waive the fine');
    } finally {
      setWaiving(false);
    }
  };

  if (loading) return (
    <div className="animate-fadeIn space-y-3.5 max-w-5xl mx-auto">
      <PageHeader dense theme={THEMES.sky} emoji="🧾" title="Invoice"
        subtitle="Fetching the invoice details…" />
      <Panel><LoadingState theme={THEMES.sky} label="Loading invoice..." /></Panel>
    </div>
  );

  if (!invoice) return (
    <div className="animate-fadeIn space-y-3.5 max-w-5xl mx-auto">
      <PageHeader dense theme={THEMES.sky} emoji="🧾" title="Invoice"
        subtitle="We couldn't find that invoice 😢" />
      <Panel>
        <EmptyState theme={THEMES.sky} emoji="🔍" title="Invoice not found"
          hint="The invoice may have been removed or the link is incorrect." />
        <div className="p-4 flex justify-center">
          <Link to="/invoices"
            className="px-4 py-2.5 bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-2xl text-sm font-bold shadow-lg shadow-sky-200/50 hover:shadow-xl hover:scale-105 active:scale-95 transition-all">
            ← Back to Invoices
          </Link>
        </div>
      </Panel>
    </div>
  );

  const tone = STATUS_TONE[invoice.status] || 'rose';
  // Summed from the lines rather than read off the invoice: a waiver is stored
  // per line, and the invoice-level figure is a snapshot that a waiver made after
  // generation will not reflect. Reading the snapshot would print a total that
  // disagrees with the line table printed directly above it.
  const fineWaivedTotal = invoice.items.reduce(
    (s: number, it: any) => s + Number(it.fine_waived || 0), 0);
  // The detail serializer sends money fields as STRINGS and has no `balance`
  // field — adding them raw concatenates strings ("31000" + "0.00" → NaN).
  const money = (v: any) => Number(v || 0);
  const grandTotal = money(invoice.total_amount) + money(invoice.previous_due)
    + money(invoice.fine) - fineWaivedTotal - money(invoice.discount);
  // Compute the balance locally: the detail endpoint does not expose one, and
  // the model-level balance would exclude previous_due anyway.
  const balanceDue = Math.max(0, grandTotal - money(invoice.amount_paid));

  return (
    <div className="animate-fadeIn space-y-3.5 max-w-5xl mx-auto">
      <PageHeader dense theme={THEMES.sky} emoji="🧾" title={`Invoice #${invoice.invoice_no}`}
        subtitle={`${invoice.student_name || 'Student'} · ${invoice.issue_date}`}
        badge={{ emoji: tone === 'emerald' ? '✅' : tone === 'amber' ? '🟡' : '🔴', value: invoice.status?.toUpperCase() || '—', label: 'Status' }} />

      <div className="flex flex-wrap items-center justify-end gap-2">
        <Link to="/invoices"
          className="px-4 py-2.5 bg-white/80 border border-sky-200 text-sky-700 text-sm font-bold rounded-2xl shadow-sm hover:bg-sky-50 transition-all flex items-center gap-2">
          <span>←</span> Back
        </Link>
        <button onClick={downloadPdf}
          className="px-4 py-2.5 bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-2xl text-sm font-bold shadow-lg shadow-sky-200/50 hover:shadow-xl hover:scale-105 active:scale-95 transition-all flex items-center gap-2">
          <span>⬇️</span> PDF
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={THEMES.sky} emoji="🧮" label="Subtotal" value={`Rs. ${Number(invoice.total_amount).toLocaleString()}`} tint="bg-sky-400" />
        <StatCard dense theme={THEMES.sky} emoji="🎁" label="Discount" value={`Rs. ${Number(invoice.discount || 0).toLocaleString()}`} tint="bg-amber-400" />
        <StatCard dense theme={THEMES.sky} emoji="⚠️" label="Fine + Prev Due" value={`Rs. ${(Number(invoice.fine || 0) + Number(invoice.previous_due || 0)).toLocaleString()}`} tint="bg-rose-400" />
        <StatCard dense theme={THEMES.sky} emoji="💰" label="Grand Total" value={`Rs. ${grandTotal.toLocaleString()}`} tint="bg-emerald-400" />
        <StatCard dense theme={THEMES.sky} emoji="💳" label="Balance Due" value={`Rs. ${balanceDue.toLocaleString()}`} tint="bg-violet-400" />
      </div>

      <Panel>
        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between gap-3 flex-wrap">
          <SectionTitle emoji="🧾" title={invoice.invoice_no} sub={`Invoice · Issued ${invoice.issue_date}${invoice.issue_date_bs ? ` · BS ${invoice.issue_date_bs}` : ''}`} />
          <Badge tone={tone}>{invoice.status}</Badge>
        </div>

        <div className="p-4 grid grid-cols-1 md:grid-cols-3 gap-4 border-b border-slate-100">
          <div>
            <GroupLabel emoji="👤">Student Details</GroupLabel>
            <div className="mt-2 space-y-2">
              <div>
                <p className="text-sm font-bold text-slate-800">{invoice.student_name}</p>
                <p className="text-[11px] text-slate-400">Admission: {invoice.student_admission}</p>
              </div>
              <div><Badge tone="sky">📚 {invoice.class_name}</Badge></div>
            </div>
          </div>

          <div>
            <GroupLabel emoji="🎓">Academic Year</GroupLabel>
            <p className="mt-2 text-sm font-bold text-slate-800">{invoice.academic_year_name}</p>
          </div>

          <div>
            <GroupLabel emoji="⏰">Due Date</GroupLabel>
            <p className="mt-2 text-sm font-bold text-slate-800">{invoice.due_date}</p>
            {invoice.due_date_bs && <p className="text-[11px] text-slate-400 mt-0.5">BS: {invoice.due_date_bs}</p>}
          </div>
        </div>

        <div className="p-4">
          <SectionTitle emoji="📚" title="Fee Breakdown" sub={`${invoice.items?.length || 0} charge${invoice.items?.length === 1 ? '' : 's'} on this invoice`} />
          <div className="mt-3 overflow-x-auto">
            <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Invoice</caption>
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  <Th className="w-12">#</Th>
                  <Th>Fee Head</Th>
                  <Th>Month</Th>
                  <Th align="right">Amount (Rs.)</Th>
                  <Th align="right">Discount / Fine</Th>
                  <Th align="right">Waive</Th>
                </tr>
              </thead>
              <tbody>
                {invoice.items.map((item: any, idx) => {
                  const fine = Number(item.fine || 0);
                  const waived = Number(item.fine_waived || 0);
                  const canWaiveThis = canWaive && fine - waived > 0;
                  return (
                  <Tr key={item.id} theme={THEMES.sky}>
                    <td className="px-3 py-2.5">
                      <span className="w-8 h-8 rounded-xl flex items-center justify-center text-[11px] font-extrabold bg-gradient-to-br from-sky-100 to-indigo-100 text-sky-600">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <p className="font-bold text-slate-700">{item.fee_head_name}</p>
                      {item.benefit_type && item.benefit_type !== 'plain' && (
                        <Badge tone="violet">
                          {item.benefit_label || item.benefit_type}
                        </Badge>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-500">{item.month || '-' }</td>
                    <td className="px-3 py-2.5 text-right"><Money value={item.amount} tone="slate" strong /></td>
                    <td className="px-3 py-2.5 text-right">
                      {Number(item.discount) > 0 && (
                        <p className="text-emerald-600 text-xs font-bold">- <Money value={item.discount} tone="emerald" /></p>
                      )}
                      {fine > 0 && (
                        <p className="text-rose-600 text-xs font-bold">+ <Money value={fine - waived} tone="rose" /></p>
                      )}
                      {waived > 0 && (
                        <p className="text-[10px] font-semibold text-emerald-600">
                          {waived === fine ? 'fine fully waived' : `${waived.toLocaleString()} of fine waived`}
                        </p>
                      )}
                      {!Number(item.discount) && !fine && (
                        <span className="text-xs text-slate-300">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {canWaiveThis ? (
                        <button onClick={() => openWaiver(item)}
                          className="px-2.5 py-1 rounded-lg text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 transition">
                          🎫 Waive
                        </button>
                      ) : waived > 0 ? (
                        <span className="text-[10px] font-bold text-slate-400">Waived</span>
                      ) : null}
                    </td>
                  </Tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="px-4 py-4 bg-slate-50/60 border-t border-slate-100">
          <div className="flex justify-end">
            <div className="w-full max-w-xs space-y-2">
              <div className="flex justify-between text-sm items-center">
                <span className="text-slate-500">Subtotal</span>
                <Money value={invoice.total_amount} tone="slate" />
              </div>
              {invoice.discount > 0 && (
                <div className="flex justify-between text-sm items-center">
                  <span className="text-slate-500">Discount</span>
                  <span className="flex items-center gap-1"><span className="text-emerald-600 text-xs font-bold">-</span><Money value={invoice.discount} tone="emerald" /></span>
                </div>
              )}
              {invoice.fine > 0 && (
                <div className="flex justify-between text-sm items-center">
                  <span className="text-slate-500">Fine</span>
                  <span className="flex items-center gap-1"><span className="text-rose-600 text-xs font-bold">+</span><Money value={invoice.fine} tone="rose" /></span>
                </div>
              )}
              {fineWaivedTotal > 0 && (
                <div className="flex justify-between text-sm items-center">
                  <span className="text-slate-500">Fine Waiver</span>
                  <span className="flex items-center gap-1"><span className="text-emerald-600 text-xs font-bold">-</span><Money value={fineWaivedTotal} tone="emerald" /></span>
                </div>
              )}
              {invoice.previous_due > 0 && (
                <div className="flex justify-between text-sm items-center">
                  <span className="text-slate-500">Previous Due</span>
                  <span className="flex items-center gap-1"><span className="text-amber-600 text-xs font-bold">+</span><Money value={invoice.previous_due} tone="amber" /></span>
                </div>
              )}
              <div className="border-t border-slate-200 pt-2 flex justify-between items-center">
                <span className="font-bold text-slate-700 text-sm">Grand Total</span>
                <Money value={grandTotal} tone="emerald" strong />
              </div>
              <div className="flex justify-between text-sm items-center">
                <span className="text-slate-500">Paid</span>
                <Money value={invoice.amount_paid} tone="emerald" />
              </div>
              <div className="border-t border-slate-200 pt-2 flex justify-between items-center">
                <span className={`font-bold text-sm ${balanceDue > 0 ? 'text-rose-600' : 'text-emerald-600' }`}>Balance Due</span>
                <span className={`text-base font-extrabold font-mono ${balanceDue > 0 ? 'text-rose-600' : 'text-emerald-600' }`}>
                  Rs. {balanceDue.toLocaleString()}
                </span>
              </div>
            </div>
          </div>
        </div>
      </Panel>

      {waiveFor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm"
          onClick={() => !waiving && setWaiveFor(null)}>
          <form onSubmit={submitWaiver}
            onClick={e => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-3xl shadow-2xl p-5 space-y-3 animate-fadeIn">
            <h3 className="text-sm font-bold text-slate-800">🎫 Waive fine — {waiveFor.fee_head_name}</h3>
            <p className="text-[11px] text-slate-500">
              {waiveFor.month || 'No month'} · invoice #{invoice?.invoice_no}
            </p>

            <div className="rounded-2xl bg-amber-50 border border-amber-200 px-3 py-2.5">
              <p className="text-[10px] font-bold text-amber-800 leading-relaxed">
                A waiver is not a discount. Nothing is being given off the fee — the
                penalty is simply not being enforced, and the receipt will say
                "Fine Waiver" so nobody reads it as a concession.
              </p>
            </div>

            <label className="block">
              <span className="text-[10px] font-bold text-slate-500">
                Amount to waive (blank = the whole remaining fine)
              </span>
              <input type="number" min="0" step="0.01" value={waiveAmount}
                placeholder={`${(Number(waiveFor.fine || 0) - Number(waiveFor.fine_waived || 0)).toFixed(2)}`}
                onChange={e => setWaiveAmount(e.target.value)}
                className={themeInputCls(THEMES.sky)} />
            </label>

            <label className="block">
              <span className="text-[10px] font-bold text-slate-500">Reason *</span>
              <textarea value={waiveReason} rows={3} required
                placeholder="Why is the fine being waived?"
                onChange={e => setWaiveReason(e.target.value)}
                className={themeInputCls(THEMES.sky)} />
            </label>

            <div className="flex items-center justify-end gap-2">
              <button type="button" disabled={waiving}
                onClick={() => setWaiveFor(null)}
                className="px-3.5 py-2 rounded-2xl text-[11px] font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 disabled:opacity-50">
                Cancel
              </button>
              <button type="submit" disabled={waiving}
                className="px-3.5 py-2 rounded-2xl text-[11px] font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50">
                {waiving ? 'Saving…' : 'Waive fine'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
