import CutePage from '../components/CutePage';
import type { CuteConfig } from '../components/CutePage';

const config: CuteConfig = {
  title: 'Advance Payments',
  subtitle: 'View advance fee payments from students',
  emoji: '⏩',
  gradient: 'from-emerald-500 to-teal-600',
  // CutePage's api client already has `/api` as its baseURL.
  endpoint: '/fees/advance-payments/',
  columns: [
    { key: 'id', label: 'ID', emoji: '#️⃣' },
    { key: 'student_name', label: 'Student', emoji: '👤' },
    { key: 'admission_no', label: 'Admission No', emoji: '🆔' },
    { key: 'class_name', label: 'Class', emoji: '📚' },
    { key: 'academic_year_name', label: 'Session', emoji: '📅' },
    { key: 'total_amount', label: 'Advanced', type: 'currency', align: 'right', emoji: '💰' },
    { key: 'amount_used', label: 'Used', type: 'currency', align: 'right', emoji: '✅' },
    { key: 'remaining_amount', label: 'Balance', type: 'currency', align: 'right', emoji: '💳' },
    { key: 'payment_method', label: 'Mode', emoji: '💳' },
    { key: 'date', label: 'Date', type: 'date', emoji: '📅' },
    { key: 'advance_month', label: 'Month', emoji: '📆' },
    { key: 'payment_no', label: 'Receipt', emoji: '📋' },
  ],
  fields: [],
  searchPlaceholder: 'Search student, admission no, or receipt...',
  searchKeys: ['student_name', 'admission_no', 'payment_no'],
  filters: [
    { name: 'academic_year', label: 'Session', options: [] },
    { name: 'payment_method', label: 'Mode', options: [
      { label: 'All', value: '' },
      { label: 'Cash', value: 'Cash' },
      { label: 'Bank', value: 'Bank' },
      { label: 'Cheque', value: 'Cheque' },
      { label: 'eSewa', value: 'eSewa' },
      { label: 'Khalti', value: 'Khalti' },
    ]},
  ],
  statsBuilder: (rows) => [
    { label: 'Total Advances', value: rows.length, color: 'text-primary', emoji: '⏩' },
    { label: 'Total Advanced', value: `NPR ${rows.reduce((s, r) => s + (Number(r.total_amount) || 0), 0).toLocaleString()}`, color: 'text-success', emoji: '💰' },
    { label: 'Total Used', value: `NPR ${rows.reduce((s, r) => s + (Number(r.amount_used) || 0), 0).toLocaleString()}`, color: 'text-warning', emoji: '✅' },
    { label: 'Balance', value: `NPR ${rows.reduce((s, r) => s + (Number(r.remaining_amount) || 0), 0).toLocaleString()}`, color: 'text-info', emoji: '💳' },
  ],
  rowEmoji: '⏩',
  canCreate: false,
  canEdit: false,
  canDelete: false,
  showStats: true,
  showChips: false,
};

export default function AdvancePaymentPage() {
  return <CutePage config={config} />;
}
