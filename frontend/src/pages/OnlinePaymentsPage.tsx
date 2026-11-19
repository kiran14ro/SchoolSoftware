import { useState } from 'react';
import toast from 'react-hot-toast';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, Th, Tr, Badge, Money,
} from '../components/CuteUI';

const methods = [
  { name: 'eSewa', color: 'from-sky-400 to-indigo-600', letter: 'eS', desc: 'Digital Wallet' },
  { name: 'Khalti', color: 'from-indigo-400 to-violet-600', letter: 'Kh', desc: 'Digital Wallet' },
  { name: 'Fonepay', color: 'from-rose-400 to-sky-500', letter: 'FP', desc: 'QR Payment' },
  { name: 'IME Pay', color: 'from-sky-400 to-teal-600', letter: 'IM', desc: 'Mobile Wallet' },
  { name: 'ConnectIPS', color: 'from-emerald-400 to-teal-600', letter: 'CI', desc: 'Bank Transfer' },
  { name: 'QR Payment', color: 'from-slate-500 to-slate-700', letter: 'QR', desc: 'Scan & Pay' },
  { name: 'Cash', color: 'from-emerald-400 to-sky-500', letter: 'Ca', desc: 'Cash Payment' },
  { name: 'Bank Transfer', color: 'from-sky-500 to-indigo-600', letter: 'BT', desc: 'NEFT/RTGS' },
  { name: 'Cheque', color: 'from-amber-400 to-orange-500', letter: 'Ch', desc: 'Cheque Payment' },
];

const mockTransactions = [
  { id: 1, method: 'eSewa', amount: 15000, student: 'Ram Bahadur', date: '2083-03-15', status: 'Success' },
  { id: 2, method: 'Khalti', amount: 12000, student: 'Sita Devi', date: '2083-03-14', status: 'Success' },
  { id: 3, method: 'Bank Transfer', amount: 45000, student: 'Hari Prasad', date: '2083-03-13', status: 'Pending' },
  { id: 4, method: 'Cash', amount: 8500, student: 'Gita Sharma', date: '2083-03-12', status: 'Success' },
  { id: 5, method: 'eSewa', amount: 10000, student: 'Krishna Das', date: '2083-03-11', status: 'Failed' },
];

const STATUS_TONE: Record<string, 'emerald' | 'amber' | 'rose'> = {
  Success: 'emerald',
  Pending: 'amber',
  Failed: 'rose',
};

export default function OnlinePaymentsPage() {
  const [selected, setSelected] = useState<string | null>(null);

  const stats = [
    { emoji: '💳', label: 'Total Online Payments', value: 'Rs. 2,45,000', tint: 'bg-sky-400' },
    { emoji: '📆', label: 'This Month', value: 'Rs. 68,000', tint: 'bg-indigo-400' },
    { emoji: '🎯', label: 'Success Rate', value: '94.2%', tint: 'bg-emerald-400' },
    { emoji: '⏳', label: 'Pending', value: 'Rs. 12,500', tint: 'bg-amber-400' },
  ];

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={THEMES.sky} emoji="💳" title="Online Payments"
        subtitle="Payment gateways & transactions — quick, clean and happy 💙"
        badge={{ emoji: '🔌', value: methods.length, label: 'Gateways' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        {stats.map(s => (
          <StatCard key={s.label} dense theme={THEMES.sky} emoji={s.emoji} label={s.label} value={s.value} tint={s.tint} />
        ))}
        <StatCard dense theme={THEMES.sky} emoji="🧾" label="Recent Txns" value={mockTransactions.length} tint="bg-violet-400" />
      </div>

      <div className="animate-fadeIn space-y-3.5">
        <SectionTitle emoji="🏦" title="Payment Methods"
          sub="Tap a gateway to make it the active collection channel" />

        <Panel>
          <div className="p-4 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {methods.map(m => {
              const on = selected === m.name;
              return (
                <button key={m.name} onClick={() => { setSelected(m.name); toast.success(`${m.name} selected`); }}
                  className={`relative overflow-hidden rounded-2xl border p-4 text-center transition-all duration-200 ${
                    on
                      ? 'bg-white border-sky-200 shadow-lg shadow-sky-100/50'
                      : 'bg-white/60 hover:bg-white border-transparent hover:border-slate-100 hover:shadow-md'}`}>
                  {on && <div className="absolute top-0 right-0 w-16 h-16 bg-sky-50 rounded-full blur-2xl opacity-70" />}
                  <div className={`relative w-12 h-12 bg-gradient-to-br ${m.color} rounded-2xl flex items-center justify-center mx-auto mb-2.5 text-white font-bold text-xs shadow-lg group-hover:scale-110 transition-transform`}>
                    {m.letter}
                  </div>
                  <p className="font-bold text-slate-700 text-sm truncate">{m.name}</p>
                  <p className="text-[11px] text-slate-400 mt-0.5 truncate">{m.desc}</p>
                  {on && <span className="absolute bottom-0 left-4 right-4 h-1 bg-gradient-to-r from-sky-400 to-indigo-400 rounded-full" />}
                </button>
              );
            })}
          </div>
        </Panel>
      </div>

      <Panel>
        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between gap-3 flex-wrap">
          <SectionTitle emoji="🧾" title="Recent Transactions"
            sub={`${mockTransactions.length} latest gateway events`} />
          <Badge tone="sky">Live feed</Badge>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-100 bg-slate-50/60">
              <tr>
                <Th className="w-12">#</Th>
                <Th>Method</Th>
                <Th>Student</Th>
                <Th align="right">Amount</Th>
                <Th>Date</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {mockTransactions.map((t, idx) => (
                <Tr key={t.id} theme={THEMES.sky}>
                  <td className="px-3 py-2.5">
                    <span className="w-8 h-8 rounded-xl flex items-center justify-center text-[11px] font-extrabold bg-gradient-to-br from-sky-100 to-indigo-100 text-sky-600">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 text-sky-600 flex items-center justify-center text-[10px] font-extrabold shrink-0">
                        {t.method.slice(0, 2).toUpperCase()}
                      </span>
                      <span className="font-bold text-slate-700 truncate">{t.method}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-100 to-indigo-100 text-violet-600 flex items-center justify-center text-xs font-bold shrink-0">
                        {t.student.charAt(0)}
                      </span>
                      <span className="text-slate-600 text-xs font-semibold truncate">{t.student}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-right"><Money value={t.amount} tone="emerald" strong /></td>
                  <td className="px-3 py-2.5 text-xs text-slate-500 font-mono whitespace-nowrap">{t.date}</td>
                  <td className="px-3 py-2.5"><Badge tone={STATUS_TONE[t.status] || 'slate'}>{t.status}</Badge></td>
                </Tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
