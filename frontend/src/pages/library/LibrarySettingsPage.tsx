import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { libraryApi } from '../../api';
import type { LibrarySetting } from '../../types';
import {
  THEMES, type Theme, themeInputCls, PageHeader, StatCard, TabCards, Panel, SectionTitle,
  LoadingState, Field, ToggleRow,
} from '../../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);
const SOFT_CARD = 'p-4 rounded-2xl bg-gradient-to-br from-sky-50/80 to-indigo-50/50 border border-sky-100';

type SettingsTab = 'general' | 'circulation' | 'fine' | 'barcode' | 'membership' | 'notifications' | 'opac';

const TABS: { key: SettingsTab; label: string; emoji: string; desc: string }[] = [
  { key: 'general', label: 'General', emoji: '⚙️', desc: 'Library name, code and address' },
  { key: 'circulation', label: 'Circulation', emoji: '🔄', desc: 'Loan days, books and renewals' },
  { key: 'fine', label: 'Fine', emoji: '💰', desc: 'Fine rates and caps' },
  { key: 'barcode', label: 'Barcode', emoji: '📊', desc: 'Prefix, separator and labels' },
  { key: 'membership', label: 'Membership', emoji: '👥', desc: 'Rules per member type' },
  { key: 'notifications', label: 'Notifications', emoji: '🔔', desc: 'Reminder timings' },
  { key: 'opac', label: 'OPAC', emoji: '🌐', desc: 'Public catalogue options' },
];

interface MembershipRuleForm {
  member_type: string;
  max_books: number;
  loan_days: number;
  renewal_limit: number;
  fine_per_day: number;
  grace_period_days: number;
  max_fine: number;
  reservation_limit: number;
}

const MEMBER_TYPES = ['student', 'teacher', 'staff'];

export default function LibrarySettingsPage() {
  const [tab, setTab] = useState<SettingsTab>('general');
  const [settings, setSettings] = useState<LibrarySetting | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // General form
  const [generalForm, setGeneralForm] = useState({
    library_name: '', library_code: '', address: '', contact: '',
  });

  // Circulation form
  const [circulationForm, setCirculationForm] = useState({
    default_loan_days: 14, default_max_books: 3, default_renewal_limit: 2, default_grace_period: 3,
  });

  // Fine form
  const [fineForm, setFineForm] = useState({
    default_fine_per_day: 1, default_max_fine: 100, post_fine_to_fee_ledger: false, auto_mark_overdue: true,
  });

  // Barcode form
  const [barcodeForm, setBarcodeForm] = useState({
    barcode_prefix: 'LIB', barcode_separator: '-', enable_qr_code: true, barcode_label_size: '38x25mm',
  });

  // Membership form
  const [membershipRules, setMembershipRules] = useState<MembershipRuleForm[]>(
    MEMBER_TYPES.map((t) => ({
      member_type: t, max_books: t === 'student' ? 2 : 5, loan_days: t === 'student' ? 14 : 30,
      renewal_limit: 2, fine_per_day: 1, grace_period_days: 3, max_fine: 100, reservation_limit: 2,
    }))
  );

  // Notifications form
  const [notifForm, setNotifForm] = useState({
    due_reminder_days: 2, overdue_reminder_days: 7, reservation_expiry_days: 3,
  });

  // OPAC form
  const [opacForm, setOpacForm] = useState({
    enable_opac: true, opac_show_availability: true, opac_show_location: true, opac_allow_reservation: true,
  });

  useEffect(() => {
    setLoading(true);
    libraryApi.settings.get()
      .then((res) => {
        const s = res.data;
        setSettings(s);
        setGeneralForm({ library_name: s.library_name, library_code: s.library_code, address: s.address, contact: s.contact });
        setCirculationForm({ default_loan_days: s.default_loan_days, default_max_books: s.default_max_books, default_renewal_limit: s.default_renewal_limit, default_grace_period: s.default_grace_period });
        setFineForm({ default_fine_per_day: s.default_fine_per_day, default_max_fine: s.default_max_fine, post_fine_to_fee_ledger: s.post_fine_to_fee_ledger, auto_mark_overdue: s.auto_mark_overdue });
        setBarcodeForm({ barcode_prefix: s.barcode_prefix, barcode_separator: s.barcode_separator, enable_qr_code: s.enable_qr_code, barcode_label_size: s.barcode_label_size });
        setNotifForm({ due_reminder_days: s.due_reminder_days, overdue_reminder_days: s.overdue_reminder_days, reservation_expiry_days: s.reservation_expiry_days });
        setOpacForm({ enable_opac: s.enable_opac, opac_show_availability: s.opac_show_availability, opac_show_location: s.opac_show_location, opac_allow_reservation: s.opac_allow_reservation });
      })
      .catch(() => toast.error('Failed to load settings'))
      .finally(() => setLoading(false));
  }, []);

  const saveSettings = async (data: Partial<LibrarySetting>) => {
    setSaving(true);
    try {
      const res = await libraryApi.settings.update(data);
      setSettings(res.data);
      toast.success('Settings saved');
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const SaveButton = ({ onClick }: { onClick: () => void }) => (
    <div className="flex justify-end pt-4 border-t border-slate-100 mt-6">
      <button
        onClick={onClick}
        disabled={saving}
        className={`px-6 py-2.5 bg-gradient-to-r ${theme.btn} text-white rounded-2xl text-sm font-bold shadow-lg ${theme.btnShadow} hover:shadow-xl hover:scale-105 transition-all disabled:opacity-50`}
      >
        {saving ? 'Saving...' : '💾 Save Changes'}
      </button>
    </div>
  );

  if (loading) {
    return (
      <div className="animate-fadeIn space-y-3.5">
        <PageHeader dense theme={theme} emoji="⚙️" title="Library Settings"
          subtitle="Configure library rules, fines, barcode formats, and more 💙"
          badge={{ emoji: '⏳', value: '—', label: 'Loading' }} />
        <Panel><LoadingState theme={theme} label="Loading settings…" /></Panel>
      </div>
    );
  }

  return (
    <div className="animate-fadeIn space-y-3.5">
      {/* ==================== HEADER ==================== */}
      <PageHeader dense theme={theme} emoji="⚙️" title="Library Settings"
        subtitle="Configure library rules, fines, barcode formats, and more 💙"
        decor={['🔧', '✨', '💫']}
        badge={{ emoji: settings?.library_name ? '✅' : '📚', value: settings?.library_name || 'Library', label: 'Settings' }} />

      {/* ==================== STATS ==================== */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={theme} emoji="⚙️" label="Sections" value={TABS.length} tint="bg-sky-400" />
        <StatCard dense theme={theme} emoji="📚" label="Library" value={generalForm.library_name || '—'} tint="bg-indigo-400" />
        <StatCard dense theme={theme} emoji="🔢" label="Code" value={generalForm.library_code || '—'} tint="bg-violet-400" />
        <StatCard dense theme={theme} emoji="📆" label="Default Loan" value={`${circulationForm.default_loan_days}d`} tint="bg-emerald-400" />
        <StatCard dense theme={theme} emoji="💰" label="Fine / Day" value={`Rs. ${fineForm.default_fine_per_day}`} tint="bg-amber-400" />
      </div>

      {/* ==================== TABS ==================== */}
      <TabCards dense theme={theme} cols="grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7"
        tabs={TABS}
        active={tab}
        onChange={k => setTab(k as SettingsTab)} />

      {/* ==================== CONTENT ==================== */}
      <Panel className="p-4">
        {tab === 'general' && (
          <div className="space-y-4">
            <SectionTitle emoji="🏛️" title="General Settings" sub="How your library identifies itself" />
            <div className={SOFT_CARD}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <Field label="Library Name">
                    <input
                      value={generalForm.library_name}
                      onChange={(e) => setGeneralForm({ ...generalForm, library_name: e.target.value })}
                      className={inp}
                    />
                  </Field>
                </div>
                <Field label="Library Code">
                  <input
                    value={generalForm.library_code}
                    onChange={(e) => setGeneralForm({ ...generalForm, library_code: e.target.value })}
                    className={inp}
                  />
                </Field>
                <Field label="Contact">
                  <input
                    value={generalForm.contact}
                    onChange={(e) => setGeneralForm({ ...generalForm, contact: e.target.value })}
                    className={inp}
                  />
                </Field>
                <div className="sm:col-span-2">
                  <Field label="Address">
                    <textarea
                      value={generalForm.address}
                      onChange={(e) => setGeneralForm({ ...generalForm, address: e.target.value })}
                      rows={3}
                      className={`${inp} resize-none`}
                    />
                  </Field>
                </div>
              </div>
            </div>
            <SaveButton onClick={() => saveSettings(generalForm)} />
          </div>
        )}

        {tab === 'circulation' && (
          <div className="space-y-4">
            <SectionTitle emoji="🔄" title="Circulation Settings" sub="Loan period, limits and grace days" />
            <div className={SOFT_CARD}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  { label: 'Default Loan Days', key: 'default_loan_days' as const, min: 1 },
                  { label: 'Max Books Per Member', key: 'default_max_books' as const, min: 1 },
                  { label: 'Renewal Limit', key: 'default_renewal_limit' as const, min: 0 },
                  { label: 'Grace Period (days)', key: 'default_grace_period' as const, min: 0 },
                ].map((f) => (
                  <Field key={f.key} label={f.label}>
                    <input
                      type="number"
                      min={f.min}
                      value={circulationForm[f.key]}
                      onChange={(e) => setCirculationForm({ ...circulationForm, [f.key]: Number(e.target.value) })}
                      className={inp}
                    />
                  </Field>
                ))}
              </div>
            </div>
            <SaveButton onClick={() => saveSettings(circulationForm)} />
          </div>
        )}

        {tab === 'fine' && (
          <div className="space-y-4">
            <SectionTitle emoji="💰" title="Fine Settings" sub="Rates, caps and automatic behaviour" />
            <div className={SOFT_CARD}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Fine Per Day (Rs.)">
                  <input
                    type="number"
                    min={0}
                    value={fineForm.default_fine_per_day}
                    onChange={(e) => setFineForm({ ...fineForm, default_fine_per_day: Number(e.target.value) })}
                    className={inp}
                  />
                </Field>
                <Field label="Maximum Fine (Rs.)">
                  <input
                    type="number"
                    min={0}
                    value={fineForm.default_max_fine}
                    onChange={(e) => setFineForm({ ...fineForm, default_max_fine: Number(e.target.value) })}
                    className={inp}
                  />
                </Field>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-3">
                <ToggleRow
                  checked={fineForm.auto_mark_overdue}
                  onChange={(v) => setFineForm({ ...fineForm, auto_mark_overdue: v })}
                  title="Auto-mark overdue books"
                  sub="Flip issues to overdue once the due date passes"
                />
                <ToggleRow
                  checked={fineForm.post_fine_to_fee_ledger}
                  onChange={(v) => setFineForm({ ...fineForm, post_fine_to_fee_ledger: v })}
                  title="Post fine to fee ledger"
                  sub="Push collected fines to the student fee ledger"
                />
              </div>
            </div>
            <SaveButton onClick={() => saveSettings(fineForm)} />
          </div>
        )}

        {tab === 'barcode' && (
          <div className="space-y-4">
            <SectionTitle emoji="📊" title="Barcode Settings" sub="Prefix, separator and label format" />
            <div className={SOFT_CARD}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Barcode Prefix">
                  <input
                    value={barcodeForm.barcode_prefix}
                    onChange={(e) => setBarcodeForm({ ...barcodeForm, barcode_prefix: e.target.value })}
                    className={inp}
                  />
                </Field>
                <Field label="Separator">
                  <input
                    value={barcodeForm.barcode_separator}
                    onChange={(e) => setBarcodeForm({ ...barcodeForm, barcode_separator: e.target.value })}
                    className={inp}
                  />
                </Field>
                <Field label="Label Size">
                  <select
                    value={barcodeForm.barcode_label_size}
                    onChange={(e) => setBarcodeForm({ ...barcodeForm, barcode_label_size: e.target.value })}
                    className={inp}
                  >
                    <option value="38x25mm">38 x 25 mm</option>
                    <option value="50x30mm">50 x 30 mm</option>
                    <option value="100x50mm">100 x 50 mm</option>
                  </select>
                </Field>
              </div>
              <div className="mt-3">
                <ToggleRow
                  checked={barcodeForm.enable_qr_code}
                  onChange={(v) => setBarcodeForm({ ...barcodeForm, enable_qr_code: v })}
                  title="Enable QR code generation"
                  sub="Print a QR code alongside every barcode"
                />
              </div>
            </div>
            <p className="text-xs text-slate-400 font-mono">
              Sample: {barcodeForm.barcode_prefix}{barcodeForm.barcode_separator}001
            </p>
            <SaveButton onClick={() => saveSettings(barcodeForm)} />
          </div>
        )}

        {tab === 'membership' && (
          <div className="space-y-4">
            <SectionTitle emoji="👥" title="Membership Rules" sub="Different limits for every kind of member" />
            <div className="space-y-3">
              {membershipRules.map((rule, idx) => (
                <div key={rule.member_type} className={SOFT_CARD}>
                  <p className="text-sm font-bold text-slate-700 capitalize mb-3">
                    {rule.member_type === 'student' ? '🎒' : rule.member_type === 'teacher' ? '👩‍🏫' : '🧑‍💼'} {rule.member_type}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {[
                      { label: 'Max Books', key: 'max_books' as const },
                      { label: 'Loan Days', key: 'loan_days' as const },
                      { label: 'Renewal Limit', key: 'renewal_limit' as const },
                      { label: 'Fine/Day (Rs.)', key: 'fine_per_day' as const },
                      { label: 'Grace Period', key: 'grace_period_days' as const },
                      { label: 'Max Fine (Rs.)', key: 'max_fine' as const },
                      { label: 'Reservation Limit', key: 'reservation_limit' as const },
                    ].map((f) => (
                      <Field key={f.key} label={f.label}>
                        <input
                          type="number"
                          min={0}
                          value={rule[f.key]}
                          onChange={(e) => {
                            const updated = [...membershipRules];
                            updated[idx] = { ...updated[idx], [f.key]: Number(e.target.value) };
                            setMembershipRules(updated);
                          }}
                          className={inp}
                        />
                      </Field>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <SaveButton onClick={() => saveSettings({} as any)} />
          </div>
        )}

        {tab === 'notifications' && (
          <div className="space-y-4">
            <SectionTitle emoji="🔔" title="Notification Settings" sub="When should we nudge readers?" />
            <div className={SOFT_CARD}>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Field label="Due Reminder (days before)">
                  <input
                    type="number"
                    min={0}
                    value={notifForm.due_reminder_days}
                    onChange={(e) => setNotifForm({ ...notifForm, due_reminder_days: Number(e.target.value) })}
                    className={inp}
                  />
                </Field>
                <Field label="Overdue Reminder (days after)">
                  <input
                    type="number"
                    min={0}
                    value={notifForm.overdue_reminder_days}
                    onChange={(e) => setNotifForm({ ...notifForm, overdue_reminder_days: Number(e.target.value) })}
                    className={inp}
                  />
                </Field>
                <Field label="Reservation Expiry (days)">
                  <input
                    type="number"
                    min={0}
                    value={notifForm.reservation_expiry_days}
                    onChange={(e) => setNotifForm({ ...notifForm, reservation_expiry_days: Number(e.target.value) })}
                    className={inp}
                  />
                </Field>
              </div>
            </div>
            <SaveButton onClick={() => saveSettings(notifForm)} />
          </div>
        )}

        {tab === 'opac' && (
          <div className="space-y-4">
            <SectionTitle emoji="🌐" title="OPAC (Public Access) Settings" sub="What the public catalogue shows" />
            <div className={SOFT_CARD}>
              <div className="space-y-2.5">
                {[
                  { label: 'Enable OPAC (public catalogue access)', key: 'enable_opac' as const },
                  { label: 'Show book availability to public', key: 'opac_show_availability' as const },
                  { label: 'Show location/rack details', key: 'opac_show_location' as const },
                  { label: 'Allow online reservations', key: 'opac_allow_reservation' as const },
                ].map((f) => (
                  <ToggleRow
                    key={f.key}
                    checked={opacForm[f.key]}
                    onChange={(v) => setOpacForm({ ...opacForm, [f.key]: v })}
                    title={f.label}
                  />
                ))}
              </div>
            </div>
            <SaveButton onClick={() => saveSettings(opacForm)} />
          </div>
        )}
      </Panel>
    </div>
  );
}
