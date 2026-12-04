import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { payments } from '../api';
import type { Payment, PaginatedResponse } from '../types';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, Th, Tr,
  LoadingState, EmptyState, Badge, Money,
} from '../components/CuteUI';

export default function PaymentsPage() {
  const [data, setData] = useState<PaginatedResponse<Payment> | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    payments.list()
      .then(res => setData(res.data))
      .finally(() => setLoading(false));
  }, []);

  const totalAmount = data?.results?.reduce((sum, p) => sum + Number(p.amount || 0), 0) || 0;
  const totalDiscount = data?.results?.reduce((sum, p) => sum + Number(p.discount || 0), 0) || 0;
  const avgPayment = data?.results?.length ? Math.round(totalAmount / data.results.length) : 0;

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={THEMES.sky} emoji="💳" title="Payments"
        subtitle="Every rupee received, listed with love 💙"
        badge={{ emoji: '🧾', value: data?.results?.length || 0, label: 'Transactions' }} />

      <div className="flex flex-wrap items-center justify-end gap-2">
        <Link to="/payments/record"
          className="px-4 py-2.5 bg-white/80 border border-sky-200 text-sky-700 text-sm font-bold rounded-2xl shadow-sm hover:bg-sky-50 transition-all flex items-center gap-2">
          <span>💵</span> Record Payment
        </Link>
        <Link to="/payments/bulk"
          className="px-4 py-2.5 bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-2xl text-sm font-bold shadow-lg shadow-sky-200/50 hover:shadow-xl hover:scale-105 active:scale-95 transition-all flex items-center gap-2">
          <span>📚</span> Bulk Payment
        </Link>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={THEMES.sky} emoji="💰" label="Total Received"
          value={`Rs. ${totalAmount.toLocaleString()}`} tint="bg-emerald-400" />
        <StatCard dense theme={THEMES.sky} emoji="🎁" label="Discounts"
          value={`Rs. ${totalDiscount.toLocaleString()}`} tint="bg-amber-400" />
        <StatCard dense theme={THEMES.sky} emoji="🧾" label="Transactions"
          value={data?.results?.length || 0} tint="bg-sky-400" />
        <StatCard dense theme={THEMES.sky} emoji="⚡" label="Avg Payment"
          value={`Rs. ${avgPayment.toLocaleString()}`} tint="bg-violet-400" />
        <StatCard dense theme={THEMES.sky} emoji="✅" label="Ledger"
          value={loading ? '—' : 'Live'} tint="bg-teal-400" />
      </div>

      <Panel>
        <div className="p-4">
          <SectionTitle emoji="📊" title="Payment Records"
            sub={data?.results ? `${data.results.length} payment${data.results.length === 1 ? '' : 's'} on record` : 'Loading your ledger…'} />
          <div className="mt-3">
            {loading ? (
              <LoadingState theme={THEMES.sky} label="Loading payments…" />
            ) : !data?.results.length ? (
              <EmptyState theme={THEMES.sky} emoji="💸" title="No payments found"
                hint="Record your first payment to get started." />
            ) : (
              <div className="overflow-x-auto -mx-4 -mb-4">
                <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Payments</caption>
                  <thead className="border-b border-slate-100 bg-slate-50/60">
                    <tr>
                      <Th className="w-12">#</Th>
                      <Th>Receipt</Th>
                      <Th>Student</Th>
                      <Th>Class</Th>
                      <Th>Date</Th>
                      <Th align="right">Amount</Th>
                      <Th>Mode</Th>
                      <Th align="right">Discount</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.results.map((p, idx) => (
                      <Tr key={p.id} theme={THEMES.sky}>
                        <td className="px-3 py-2.5">
                          <span className="w-8 h-8 rounded-xl flex items-center justify-center text-[11px] font-extrabold bg-gradient-to-br from-sky-100 to-indigo-100 text-sky-600">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="font-mono text-[11px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-100 px-2 py-0.5 rounded-lg">{p.payment_no}</span>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-100 to-indigo-100 text-violet-600 flex items-center justify-center text-xs font-bold shrink-0">
                              {p.student_name?.charAt(0)}
                            </span>
                            <span className="font-bold text-slate-700 truncate">{p.student_name}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5"><Badge tone="sky">{p.class_name || '—'}</Badge></td>
                        <td className="px-3 py-2.5 text-xs text-slate-500 whitespace-nowrap">{p.date}</td>
                        <td className="px-3 py-2.5 text-right"><Money value={p.amount} tone="emerald" strong /></td>
                        <td className="px-3 py-2.5"><Badge tone="emerald">{p.payment_mode}</Badge></td>
                        <td className="px-3 py-2.5 text-right">
                          {Number(p.discount) > 0
                            ? <Money value={p.discount} tone="amber" strong />
                            : <span className="text-xs text-slate-300 font-bold">—</span>}
                        </td>
                      </Tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </Panel>
    </div>
  );
}
